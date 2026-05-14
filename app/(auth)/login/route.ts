import { NextRequest } from 'next/server';
import { POST_login } from '@/lib/auth-handlers';

export const runtime = 'nodejs';

export async function POST(req: NextRequest) {
  return POST_login(req);
}
