import { NextRequest, NextResponse } from 'next/server';
import { jwtVerify } from 'jose';

const JWT_SECRET = new TextEncoder().encode(
  process.env.JWT_SECRET || 'fallback-secret-change-me'
);

const PROTECTED = ['/dashboard', '/upload', '/analytics', '/audit', '/statements', '/settings', '/api/statements', '/api/audit', '/api/user', '/api/notify'];
const AUTH_ONLY = ['/login', '/register'];

async function getSession(req: NextRequest) {
  const token = req.cookies.get('mpesa_session')?.value
    || req.cookies.get('mpesa_refresh')?.value;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, JWT_SECRET);
    return payload;
  } catch {
    return null;
  }
}

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;

  // Cron protection
  if (pathname.startsWith('/api/cron/')) {
    const auth = req.headers.get('authorization');
    if (auth !== `Bearer ${process.env.CRON_SECRET}`) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    return NextResponse.next();
  }

  const isProtected = PROTECTED.some(r => pathname.startsWith(r));
  const isAuthOnly = AUTH_ONLY.some(r => pathname.startsWith(r));

  if (isProtected || isAuthOnly) {
    const session = await getSession(req);
    if (isProtected && !session) {
      const url = new URL('/login', req.url);
      url.searchParams.set('redirect', pathname);
      return NextResponse.redirect(url);
    }
    if (isAuthOnly && session) {
      return NextResponse.redirect(new URL('/dashboard', req.url));
    }
  }

  const res = NextResponse.next();
  res.headers.set('X-DNS-Prefetch-Control', 'off');
  res.headers.set('X-Frame-Options', 'DENY');
  res.headers.set('X-Content-Type-Options', 'nosniff');
  return res;
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico|public/).*)'],
};
