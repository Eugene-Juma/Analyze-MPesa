import { NextRequest, NextResponse } from 'next/server';
import { getSessionFromRequest } from '@/lib/auth';
import { createAdminSupabaseClient } from '@/lib/supabase';

export const runtime = 'nodejs';

export async function GET(req: NextRequest) {
  const session = await getSessionFromRequest(req);
  if (!session) return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });

  const supabase = createAdminSupabaseClient();
  const { data } = await supabase
    .from('notifications')
    .select('id, type, subject, body, status, sent_at, created_at')
    .eq('user_id', session.userId)
    .order('created_at', { ascending: false })
    .limit(50);

  return NextResponse.json({ success: true, data: data || [] });
}
