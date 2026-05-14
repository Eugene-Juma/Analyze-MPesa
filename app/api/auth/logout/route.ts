import { NextRequest, NextResponse } from 'next/server';

export const runtime = 'nodejs';

export async function POST(req: NextRequest) {
  const response = NextResponse.json({ success: true });
  response.cookies.delete('mpesa_session');
  response.cookies.delete('mpesa_refresh');
  return response;
}
