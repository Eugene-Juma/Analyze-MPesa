import { Ratelimit } from '@upstash/ratelimit';
import { Redis } from '@upstash/redis';
import { NextRequest, NextResponse } from 'next/server';

// =====================================================
// Redis client (falls back gracefully if not configured)
// =====================================================
function getRedis(): Redis | null {
  if (!process.env.UPSTASH_REDIS_REST_URL || !process.env.UPSTASH_REDIS_REST_TOKEN) {
    return null;
  }
  return new Redis({
    url: process.env.UPSTASH_REDIS_REST_URL,
    token: process.env.UPSTASH_REDIS_REST_TOKEN,
  });
}

// =====================================================
// Rate limiters for different endpoints
// =====================================================
export function getLoginRateLimiter(): Ratelimit | null {
  const redis = getRedis();
  if (!redis) return null;
  // 5 attempts per 15 minutes per IP
  return new Ratelimit({
    redis,
    limiter: Ratelimit.fixedWindow(5, '15 m'),
    analytics: true,
    prefix: 'rl:login',
  });
}

export function getApiRateLimiter(): Ratelimit | null {
  const redis = getRedis();
  if (!redis) return null;
  // 100 requests per minute per user
  return new Ratelimit({
    redis,
    limiter: Ratelimit.slidingWindow(100, '1 m'),
    analytics: true,
    prefix: 'rl:api',
  });
}

export function getUploadRateLimiter(): Ratelimit | null {
  const redis = getRedis();
  if (!redis) return null;
  // 10 uploads per day per user
  return new Ratelimit({
    redis,
    limiter: Ratelimit.fixedWindow(10, '24 h'),
    analytics: true,
    prefix: 'rl:upload',
  });
}

// =====================================================
// Check rate limit and return response if exceeded
// =====================================================
export async function checkRateLimit(
  limiter: Ratelimit | null,
  identifier: string
): Promise<{ blocked: boolean; reset?: number; remaining?: number }> {
  if (!limiter) return { blocked: false };

  try {
    const result = await limiter.limit(identifier);
    if (!result.success) {
      return {
        blocked: true,
        reset: result.reset,
        remaining: result.remaining,
      };
    }
    return { blocked: false, remaining: result.remaining };
  } catch {
    // If Redis is unavailable, fail open (don't block users)
    return { blocked: false };
  }
}

// =====================================================
// Rate limit response helper
// =====================================================
export function rateLimitResponse(reset?: number): NextResponse {
  const retryAfter = reset ? Math.ceil((reset - Date.now()) / 1000) : 60;
  return NextResponse.json(
    {
      success: false,
      error: 'Too many requests. Please try again later.',
    },
    {
      status: 429,
      headers: {
        'Retry-After': retryAfter.toString(),
        'X-RateLimit-Limit': '5',
        'X-RateLimit-Remaining': '0',
      },
    }
  );
}

// =====================================================
// Get IP from request
// =====================================================
export function getIP(req: NextRequest): string {
  return (
    req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
    req.headers.get('x-real-ip') ||
    req.ip ||
    '127.0.0.1'
  );
}
