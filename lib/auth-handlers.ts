import { NextRequest, NextResponse } from 'next/server';
import { createAdminSupabaseClient, logAuditAction } from '@/lib/supabase';
import {
  hashPassword, verifyPassword, createAccessToken, createRefreshToken,
  setSessionCookies, clearSessionCookies, handleDevice, getDeviceHash,
  generateVerificationToken,
} from '@/lib/auth';
import { getIP } from '@/lib/rate-limit';
import { sendVerificationEmail } from '@/lib/email';
import { z } from 'zod';

// =====================================================
// POST /api/auth/register
// =====================================================
const registerSchema = z.object({
  email: z.string().email(),
  password: z.string().min(8).max(72),
  name: z.string().min(2).max(50),
  phone: z.string().optional(),
});

export async function POST_register(req: NextRequest): Promise<NextResponse> {
  try {
    const body = await req.json();
    const parsed = registerSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ success: false, error: 'Invalid input', details: parsed.error.flatten() }, { status: 400 });
    }

    const { email, password, name, phone } = parsed.data;
    const supabase = createAdminSupabaseClient();

    // Check if user already exists
    const { data: existingUser } = await supabase
      .from('profiles')
      .select('id')
      .eq('email', email.toLowerCase())
      .single();

    if (existingUser) {
      return NextResponse.json({ success: false, error: 'An account with this email already exists' }, { status: 409 });
    }

    // Create user in Supabase Auth
    const { data: authData, error: authError } = await supabase.auth.admin.createUser({
      email: email.toLowerCase(),
      password,
      email_confirm: false,
      user_metadata: { name, phone },
    });

    if (authError || !authData.user) {
      console.error('Auth error:', authError);
      return NextResponse.json({ success: false, error: 'Failed to create account' }, { status: 500 });
    }

    // Update profile with phone
    if (phone) {
      await supabase.from('profiles').update({ phone, name }).eq('id', authData.user.id);
    }

    // Generate email verification token and send
    const verificationToken = generateVerificationToken();
    const verificationUrl = `${process.env.NEXT_PUBLIC_APP_URL}/verify-email?token=${verificationToken}&userId=${authData.user.id}`;

    // Store token (expires in 24h) using Supabase auth OTP mechanism
    await supabase.auth.admin.generateLink({
      type: 'signup',
      email: email.toLowerCase(),
    });

    await sendVerificationEmail(authData.user.id, email, name, verificationUrl);

    await logAuditAction({
      userId: authData.user.id,
      action: 'user_registered',
      ipAddress: getIP(req),
      metadata: { email, name },
    });

    return NextResponse.json({
      success: true,
      message: 'Account created. Please check your email to verify your account.',
    }, { status: 201 });

  } catch (err) {
    console.error('Register error:', err);
    return NextResponse.json({ success: false, error: 'Internal server error' }, { status: 500 });
  }
}

// =====================================================
// POST /api/auth/login
// =====================================================
const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

export async function POST_login(req: NextRequest): Promise<NextResponse> {
  try {
    const body = await req.json();
    const parsed = loginSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ success: false, error: 'Invalid email or password' }, { status: 400 });
    }

    const { email, password } = parsed.data;
    const supabase = createAdminSupabaseClient();

    // Authenticate with Supabase
    const { data: authData, error: authError } = await supabase.auth.signInWithPassword({
      email: email.toLowerCase(),
      password,
    });

    if (authError || !authData.user) {
      await logAuditAction({
        action: 'login_failed',
        ipAddress: getIP(req),
        deviceHash: getDeviceHash(req),
        metadata: { email, reason: authError?.message },
      });
      return NextResponse.json({ success: false, error: 'Invalid email or password' }, { status: 401 });
    }

    // Get profile
    const { data: profile } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', authData.user.id)
      .single();

    if (!profile) {
      return NextResponse.json({ success: false, error: 'Account not found' }, { status: 404 });
    }

    // Handle device binding
    const deviceHash = getDeviceHash(req);
    await handleDevice(authData.user.id, email, profile.phone, deviceHash, req);

    // Create JWT tokens
    const tokenPayload = { userId: authData.user.id, email, deviceHash };
    const accessToken = await createAccessToken(tokenPayload);
    const refreshToken = await createRefreshToken(tokenPayload);

    // Update last login
    await supabase.from('profiles').update({ last_login: new Date().toISOString() }).eq('id', authData.user.id);

    await logAuditAction({
      userId: authData.user.id,
      action: 'login_success',
      ipAddress: getIP(req),
      deviceHash,
      metadata: { email },
    });

    const response = NextResponse.json({
      success: true,
      user: {
        id: profile.id,
        email: profile.email,
        name: profile.name,
        is_verified: profile.is_verified,
      },
    });

    // Set session cookies on the response
    const isProduction = process.env.NODE_ENV === 'production';
    response.cookies.set('mpesa_session', accessToken, {
      httpOnly: true, secure: isProduction, sameSite: 'lax', maxAge: 60 * 15, path: '/',
    });
    response.cookies.set('mpesa_refresh', refreshToken, {
      httpOnly: true, secure: isProduction, sameSite: 'lax', maxAge: 60 * 60 * 24 * 7, path: '/',
    });

    return response;

  } catch (err) {
    console.error('Login error:', err);
    return NextResponse.json({ success: false, error: 'Internal server error' }, { status: 500 });
  }
}

// =====================================================
// POST /api/auth/logout
// =====================================================
export async function POST_logout(req: NextRequest): Promise<NextResponse> {
  const response = NextResponse.json({ success: true });
  response.cookies.delete('mpesa_session');
  response.cookies.delete('mpesa_refresh');
  return response;
}

// =====================================================
// GET /api/auth/me
// =====================================================
export async function GET_me(req: NextRequest, userId: string): Promise<NextResponse> {
  try {
    const supabase = createAdminSupabaseClient();
    const { data: profile } = await supabase
      .from('profiles')
      .select('id, email, name, phone, is_verified, notify_email, notify_sms, large_txn_threshold, created_at, last_login')
      .eq('id', userId)
      .single();

    if (!profile) {
      return NextResponse.json({ success: false, error: 'Profile not found' }, { status: 404 });
    }

    return NextResponse.json({ success: true, data: profile });
  } catch (err) {
    return NextResponse.json({ success: false, error: 'Internal server error' }, { status: 500 });
  }
}
