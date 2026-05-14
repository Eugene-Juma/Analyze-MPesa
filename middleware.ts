import { NextRequest, NextResponse } from 'next/server';
import { getSessionFromRequest } from './lib/auth';
import { getLoginRateLimiter, getApiRateLimiter, checkRateLimit, rateLimitResponse, getIP } from './lib/rate-limit';

// =====================================================
// Protected routes (require authentication)
// =====================================================
const PROTECTED_ROUTES = [
  '/dashboard',
  '/upload',
  '/analytics',
  '/audit',
  '/statements',
  '/settings',
  '/api/statements',
  '/api/audit',
  '/api/user',
  '/api/notify',
];

// =====================================================
// Auth-only routes (redirect to dashboard if logged in)
// =====================================================
const AUTH_ROUTES = ['/login', '/register'];

// =====================================================
// Main middleware
// =====================================================
export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  const ip = getIP(req);

  // ─── Apply rate limiting to auth endpoints ───────
  if (pathname === '/api/auth/login' || pathname === '/api/auth/register') {
    const limiter = getLoginRateLimiter();
    const { blocked, reset } = await checkRateLimit(limiter, `${ip}:${pathname}`);
    if (blocked) return rateLimitResponse(reset);
  }

  // ─── Apply rate limiting to API routes ───────────
  if (pathname.startsWith('/api/') && !pathname.startsWith('/api/auth/')) {
    const session = await getSessionFromRequest(req);
    if (session) {
      const limiter = getApiRateLimiter();
      const { blocked, reset } = await checkRateLimit(limiter, session.userId);
      if (blocked) return rateLimitResponse(reset);
    }
  }

  // ─── Cron routes require secret header ───────────
  if (pathname.startsWith('/api/cron/')) {
    const authHeader = req.headers.get('authorization');
    const cronSecret = process.env.CRON_SECRET;
    if (!cronSecret || authHeader !== `Bearer ${cronSecret}`) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    return NextResponse.next();
  }

  // ─── Check auth for protected routes ─────────────
  const isProtected = PROTECTED_ROUTES.some(route => pathname.startsWith(route));
  const isAuthRoute = AUTH_ROUTES.some(route => pathname.startsWith(route));

  if (isProtected || isAuthRoute) {
    const session = await getSessionFromRequest(req);

    if (isProtected && !session) {
      const loginUrl = new URL('/login', req.url);
      loginUrl.searchParams.set('redirect', pathname);
      return NextResponse.redirect(loginUrl);
    }

    if (isAuthRoute && session) {
      return NextResponse.redirect(new URL('/dashboard', req.url));
    }
  }

  // ─── Security headers on all responses ───────────
  const response = NextResponse.next();
  response.headers.set('X-DNS-Prefetch-Control', 'off');
  response.headers.set('X-Download-Options', 'noopen');
  response.headers.set('X-Permitted-Cross-Domain-Policies', 'none');

  return response;
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|public/).*)',
  ],
};
