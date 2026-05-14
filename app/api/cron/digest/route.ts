import { NextRequest, NextResponse } from 'next/server';
import { createAdminSupabaseClient } from '@/lib/supabase';
import { sendWeeklyDigest } from '@/lib/email';
import { sendWeeklyDigestSMS } from '@/lib/sms';
import { subDays, startOfDay } from 'date-fns';

export const runtime = 'nodejs';

export async function GET(req: NextRequest) {
  const authHeader = req.headers.get('authorization');
  if (authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const supabase = createAdminSupabaseClient();
  const weekAgo = startOfDay(subDays(new Date(), 7)).toISOString();

  // Get all users who want email digests
  const { data: profiles } = await supabase
    .from('profiles')
    .select('id, email, name, phone, notify_email, notify_sms')
    .eq('notify_email', true);

  if (!profiles?.length) {
    return NextResponse.json({ success: true, processed: 0 });
  }

  let processed = 0;
  const errors: string[] = [];

  for (const profile of profiles) {
    try {
      // Get last week's transactions for this user
      const { data: txns } = await supabase
        .from('transactions')
        .select('amount, is_credit, category')
        .eq('user_id', profile.id)
        .gte('txn_date', weekAgo);

      if (!txns?.length) continue;

      const totalIn = txns.filter(t => t.is_credit).reduce((s, t) => s + Number(t.amount), 0);
      const totalOut = txns.filter(t => !t.is_credit).reduce((s, t) => s + Number(t.amount), 0);
      const net = totalIn - totalOut;

      // Find top spending category
      const catMap = new Map<string, number>();
      for (const txn of txns.filter(t => !t.is_credit)) {
        catMap.set(txn.category, (catMap.get(txn.category) || 0) + Number(txn.amount));
      }
      const topCategory = Array.from(catMap.entries()).sort((a, b) => b[1] - a[1])[0]?.[0] || 'Other';

      if (profile.notify_email) {
        await sendWeeklyDigest(profile.id, profile.email, profile.name || 'there', {
          totalIn, totalOut, topCategory, txnCount: txns.length,
        });
      }

      if (profile.notify_sms && profile.phone) {
        await sendWeeklyDigestSMS(profile.id, profile.phone, { totalIn, totalOut, net });
      }

      processed++;
    } catch (err) {
      errors.push(`${profile.email}: ${err}`);
    }
  }

  return NextResponse.json({ success: true, processed, errors });
}
