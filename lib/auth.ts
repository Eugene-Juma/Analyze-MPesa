import { createHash, randomBytes } from 'crypto';
import { SignJWT, jwtVerify } from 'jose';
import { cookies } from 'next/headers';
import { NextRequest } from 'next/server';
import { createAdminSupabaseClient, logAuditAction } from './supabase';
import { sendNewDeviceAlert } from './email';
import { sendNewDeviceSMS } from './sms';

const JWT_SECRET = new TextEncoder().encode(process.env.JWT_SECRET || 'fallback-secret-change-me');
const SESSION_COOKIE = 'mpesa_session';
const REFRESH_COOKIE = 'mpesa_refresh';

// =====================================================
// Session types
// =====================================================
export interface SessionPayload {
  userId: string;
  email: string;
  deviceHash: string;
  type: 'access' | 'refresh';
}

// =====================================================
// Generate device fingerprint from request
// =====================================================
export function getDeviceHash(req: NextRequest): string {
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim()
    || req.headers.get('x-real-ip')
    || req.ip
    || '0.0.0.0';
  const ua = req.headers.get('user-agent') || 'unknown';
  const lang = req.headers.get('accept-language') || '';

  return createHash('sha256')
    .update(`${ip}:${ua}:${lang}`)
    .digest('hex');
}

export function getDeviceHashFromHeaders(headers: Headers): string {
  const ip = headers.get('x-forwarded-for')?.split(',')[0]?.trim()
    || headers.get('x-real-ip')
    || '0.0.0.0';
  const ua = headers.get('user-agent') || 'unknown';
  const lang = headers.get('accept-language') || '';
  return createHash('sha256').update(`${ip}:${ua}:${lang}`).digest('hex');
}

export function getDeviceLabel(userAgent: string): string {
  const ua = userAgent.toLowerCase();
  if (ua.includes('iphone')) return 'iPhone';
  if (ua.includes('ipad')) return 'iPad';
  if (ua.includes('android') && ua.includes('mobile')) return 'Android Phone';
  if (ua.includes('android')) return 'Android Tablet';
  if (ua.includes('macintosh')) return 'Mac';
  if (ua.includes('windows')) return 'Windows PC';
  if (ua.includes('linux')) return 'Linux';
  return 'Unknown Device';
}

// =====================================================
// Create access token (15 min)
// =====================================================
export async function createAccessToken(payload: Omit<SessionPayload, 'type'>): Promise<string> {
  return new SignJWT({ ...payload, type: 'access' })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime('15m')
    .sign(JWT_SECRET);
}

// =====================================================
// Create refresh token (7 days)
// =====================================================
export async function createRefreshToken(payload: Omit<SessionPayload, 'type'>): Promise<string> {
  return new SignJWT({ ...payload, type: 'refresh' })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime('7d')
    .sign(JWT_SECRET);
}

// =====================================================
// Verify a token
// =====================================================
export async function verifyToken(token: string): Promise<SessionPayload | null> {
  try {
    const { payload } = await jwtVerify(token, JWT_SECRET);
    return payload as unknown as SessionPayload;
  } catch {
    return null;
  }
}

// =====================================================
// Set session cookies (httpOnly, secure, sameSite)
// =====================================================
export function setSessionCookies(accessToken: string, refreshToken: string) {
  const cookieStore = cookies();
  const isProduction = process.env.NODE_ENV === 'production';

  cookieStore.set(SESSION_COOKIE, accessToken, {
    httpOnly: true,
    secure: isProduction,
    sameSite: 'lax',
    maxAge: 60 * 15, // 15 minutes
    path: '/',
  });

  cookieStore.set(REFRESH_COOKIE, refreshToken, {
    httpOnly: true,
    secure: isProduction,
    sameSite: 'lax',
    maxAge: 60 * 60 * 24 * 7, // 7 days
    path: '/',
  });
}

// =====================================================
// Clear session cookies
// =====================================================
export function clearSessionCookies() {
  const cookieStore = cookies();
  cookieStore.delete(SESSION_COOKIE);
  cookieStore.delete(REFRESH_COOKIE);
}

// =====================================================
// Get current session from cookies
// =====================================================
export async function getSession(): Promise<SessionPayload | null> {
  const cookieStore = cookies();
  const accessToken = cookieStore.get(SESSION_COOKIE)?.value;

  if (accessToken) {
    const payload = await verifyToken(accessToken);
    if (payload?.type === 'access') return payload;
  }

  // Try refresh token
  const refreshToken = cookieStore.get(REFRESH_COOKIE)?.value;
  if (refreshToken) {
    const payload = await verifyToken(refreshToken);
    if (payload?.type === 'refresh') {
      // Issue new access token (handled in middleware)
      return { ...payload, type: 'access' };
    }
  }

  return null;
}

// =====================================================
// Get session from request (for middleware / API routes)
// =====================================================
export async function getSessionFromRequest(req: NextRequest): Promise<SessionPayload | null> {
  const accessToken = req.cookies.get(SESSION_COOKIE)?.value;
  if (accessToken) {
    const payload = await verifyToken(accessToken);
    if (payload?.type === 'access') return payload;
  }

  const refreshToken = req.cookies.get(REFRESH_COOKIE)?.value;
  if (refreshToken) {
    const payload = await verifyToken(refreshToken);
    if (payload?.type === 'refresh') return { ...payload, type: 'access' };
  }

  return null;
}

// =====================================================
// Register or verify device for user
// Returns: 'existing' | 'new' | 'blocked'
// =====================================================
export async function handleDevice(
  userId: string,
  email: string,
  phone: string | null,
  deviceHash: string,
  req: NextRequest
): Promise<'existing' | 'new'> {
  const supabase = createAdminSupabaseClient();
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || req.ip || '0.0.0.0';
  const ua = req.headers.get('user-agent') || 'unknown';
  const label = getDeviceLabel(ua);

  // Check if device is already known
  const { data: existingDevice } = await supabase
    .from('devices')
    .select('id, is_trusted')
    .eq('user_id', userId)
    .eq('device_hash', deviceHash)
    .single();

  if (existingDevice) {
    // Update last_seen
    await supabase
      .from('devices')
      .update({ last_seen_at: new Date().toISOString(), ip_address: ip })
      .eq('id', existingDevice.id);

    return 'existing';
  }

  // New device — register it
  await supabase.from('devices').insert({
    user_id: userId,
    device_hash: deviceHash,
    label,
    user_agent: ua,
    ip_address: ip,
    is_trusted: true,
    last_seen_at: new Date().toISOString(),
  });

  // Send new device alerts
  const timeStr = new Date().toLocaleString('en-KE', { timeZone: 'Africa/Nairobi' });
  await sendNewDeviceAlert(userId, email, { label, ip, time: timeStr });
  if (phone) {
    await sendNewDeviceSMS(userId, phone, { ip, time: timeStr });
  }

  await logAuditAction({
    userId,
    action: 'new_device_login',
    ipAddress: ip,
    deviceHash,
    metadata: { label, user_agent: ua },
  });

  return 'new';
}

// =====================================================
// Generate email verification token
// =====================================================
export function generateVerificationToken(): string {
  return randomBytes(32).toString('hex');
}

// =====================================================
// Hash password with bcrypt
// =====================================================
export async function hashPassword(password: string): Promise<string> {
  const bcrypt = await import('bcryptjs');
  return bcrypt.hash(password, 12);
}

// =====================================================
// Verify password against hash
// =====================================================
export async function verifyPassword(password: string, hash: string): Promise<boolean> {
  const bcrypt = await import('bcryptjs');
  return bcrypt.compare(password, hash);
}
