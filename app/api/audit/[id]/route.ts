import { NextRequest, NextResponse } from 'next/server';
import { getSessionFromRequest } from '@/lib/auth';
import { createAdminSupabaseClient, logAuditAction } from '@/lib/supabase';
import { runAudit } from '@/lib/audit-engine';
import { decryptTransactionFields } from '@/lib/encryption';
import { getIP } from '@/lib/rate-limit';

export const runtime = 'nodejs';

// GET /api/audit/[id] — get audit report for a statement
export async function GET(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  const session = await getSessionFromRequest(req);
  if (!session) {
    return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
  }

  const supabase = createAdminSupabaseClient();

  // Get the audit report (by statement_id or audit_id)
  const { data: report } = await supabase
    .from('audit_reports')
    .select('*')
    .eq('user_id', session.userId)
    .or(`id.eq.${params.id},statement_id.eq.${params.id}`)
    .order('created_at', { ascending: false })
    .limit(1)
    .single();

  if (!report) {
    return NextResponse.json({ success: false, error: 'Audit report not found' }, { status: 404 });
  }

  await logAuditAction({
    userId: session.userId,
    action: 'audit_report_viewed',
    resourceType: 'audit_report',
    resourceId: report.id,
    ipAddress: getIP(req),
  });

  return NextResponse.json({ success: true, data: report });
}

// POST /api/audit/[id] — re-run audit for a statement
export async function POST(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  const session = await getSessionFromRequest(req);
  if (!session) {
    return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
  }

  const supabase = createAdminSupabaseClient();

  // Verify ownership of the statement
  const { data: statement } = await supabase
    .from('statements')
    .select('id, status')
    .eq('id', params.id)
    .eq('user_id', session.userId)
    .single();

  if (!statement) {
    return NextResponse.json({ success: false, error: 'Statement not found' }, { status: 404 });
  }

  if (statement.status !== 'completed') {
    return NextResponse.json({ success: false, error: 'Statement has not been fully processed' }, { status: 422 });
  }

  // Fetch all transactions
  const { data: txnRows } = await supabase
    .from('transactions')
    .select('*')
    .eq('statement_id', params.id)
    .eq('user_id', session.userId)
    .order('txn_date', { ascending: true });

  if (!txnRows?.length) {
    return NextResponse.json({ success: false, error: 'No transactions found' }, { status: 404 });
  }

  // Decrypt parties for proper audit
  const transactions = txnRows.map(txn => {
    const { party } = decryptTransactionFields({ party_enc: txn.party_enc });
    return { ...txn, party };
  });

  // Run fresh audit
  const auditData = runAudit(transactions as any, params.id, session.userId);

  // Upsert audit report
  const { data: report, error } = await supabase
    .from('audit_reports')
    .upsert({ ...auditData, statement_id: params.id }, { onConflict: 'statement_id' })
    .select()
    .single();

  if (error) {
    return NextResponse.json({ success: false, error: 'Audit failed' }, { status: 500 });
  }

  await logAuditAction({
    userId: session.userId,
    action: 'audit_rerun',
    resourceType: 'statement',
    resourceId: params.id,
    ipAddress: getIP(req),
  });

  return NextResponse.json({ success: true, data: report });
}
