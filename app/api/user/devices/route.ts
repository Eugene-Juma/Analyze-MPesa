import { NextRequest, NextResponse } from 'next/server';
import { getSessionFromRequest } from '@/lib/auth';
import { createAdminSupabaseClient } from '@/lib/supabase';

export const runtime = 'nodejs';

export async function GET(req: NextRequest) {
  const session = await getSessionFromRequest(req);
  if (!session) return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });

  const supabase = createAdminSupabaseClient();
  const { data } = await supabase
    .from('devices')
    .select('id, label, ip_address, is_trusted, last_seen_at, created_at')
    .eq('user_id', session.userId)
    .order('last_seen_at', { ascending: false });

  return NextResponse.json({ success: true, data: data || [] });
}

export async function DELETE(req: NextRequest) {
  const session = await getSessionFromRequest(req);
  if (!session) return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });

  const { searchParams } = new URL(req.url);
  const deviceId = searchParams.get('id');
  if (!deviceId) return NextResponse.json({ success: false, error: 'Device ID required' }, { status: 400 });

  const supabase = createAdminSupabaseClient();
  const { error } = await supabase
    .from('devices')
    .delete()
    .eq('id', deviceId)
    .eq('user_id', session.userId);

  if (error) return NextResponse.json({ success: false, error: 'Delete failed' }, { status: 500 });

  return NextResponse.json({ success: true });
}
