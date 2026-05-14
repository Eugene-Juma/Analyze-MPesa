import { NextRequest } from 'next/server';
import { POST_register } from '@/lib/auth-handlers';

export const runtime = 'nodejs';

export async function POST(req: NextRequest) {
  return POST_register(req);
}
