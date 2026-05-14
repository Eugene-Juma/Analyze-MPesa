import { NextRequest, NextResponse } from 'next/server';
import { createAdminSupabaseClient, logAuditAction } from '@/lib/supabase';
import { parseMpesaStatement } from '@/lib/mpesa-parser';
import { categorizeAll } from '@/lib/categorizer';
import { encryptTransactionFields } from '@/lib/encryption';
import { runAudit } from '@/lib/audit-engine';
import { sendProcessingCompleteEmail, sendAnomalyAlert } from '@/lib/email';
import { sendProcessingCompleteSMS } from '@/lib/sms';

export const runtime = 'nodejs';
export const maxDuration = 120;

export async function POST(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  // Verify internal secret
  const secret = req.headers.get('x-internal-secret');
  if (secret !== process.env.CRON_SECRET) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const statementId = params.id;
  const supabase = createAdminSupabaseClient();

  try {
    const { password } = await req.json();

    // Get statement record
    const { data: statement, error: stmtError } = await supabase
      .from('statements')
      .select('*, profiles(email, name, phone, notify_email, notify_sms, large_txn_threshold)')
      .eq('id', statementId)
      .single();

    if (stmtError || !statement) {
      return NextResponse.json({ error: 'Statement not found' }, { status: 404 });
    }

    // Mark as processing
    await supabase.from('statements').update({ status: 'processing' }).eq('id', statementId);

    // Download PDF from storage
    const { data: fileData, error: fileError } = await supabase.storage
      .from('statements')
      .download(statement.file_path);

    if (fileError || !fileData) {
      await supabase.from('statements').update({ status: 'failed', error_message: 'Could not retrieve PDF' }).eq('id', statementId);
      return NextResponse.json({ error: 'Failed to retrieve PDF' }, { status: 500 });
    }

    const pdfBuffer = Buffer.from(await fileData.arrayBuffer());

    // Parse the PDF
    let parsed;
    try {
      parsed = await parseMpesaStatement(pdfBuffer, password);
    } catch (parseErr: any) {
      const errMsg = parseErr?.message === 'INVALID_PASSWORD'
        ? 'Invalid statement password'
        : 'Failed to parse PDF';

      await supabase.from('statements').update({
        status: 'failed',
        error_message: errMsg,
      }).eq('id', statementId);

      return NextResponse.json({ error: errMsg }, { status: 422 });
    }

    if (parsed.transactions.length === 0) {
      await supabase.from('statements').update({
        status: 'failed',
        error_message: 'No transactions found in statement',
      }).eq('id', statementId);
      return NextResponse.json({ error: 'No transactions found' }, { status: 422 });
    }

    // Categorize transactions
    const categorized = categorizeAll(parsed.transactions);

    // Calculate totals
    const totalIn = categorized.filter(t => t.is_credit).reduce((s, t) => s + t.amount, 0);
    const totalOut = categorized.filter(t => !t.is_credit).reduce((s, t) => s + t.amount, 0);

    // Update statement metadata
    await supabase.from('statements').update({
      account_name: parsed.account_name,
      phone_number: parsed.phone_number,
      period_start: parsed.period_start,
      period_end: parsed.period_end,
      total_transactions: categorized.length,
      total_in: totalIn,
      total_out: totalOut,
      closing_balance: parsed.closing_balance,
    }).eq('id', statementId);

    // Insert transactions (in batches of 100)
    const txnRows = categorized.map(txn => {
      const encFields = encryptTransactionFields({
        txn_id: txn.txn_id,
        party: txn.party,
        description: txn.description,
      });

      return {
        statement_id: statementId,
        user_id: statement.user_id,
        txn_date: txn.txn_date,
        txn_type: txn.txn_type,
        category: txn.category,
        is_credit: txn.is_credit,
        amount: txn.amount,
        balance_after: txn.balance_after,
        ...encFields,
      };
    });

    // Batch insert
    const BATCH_SIZE = 100;
    for (let i = 0; i < txnRows.length; i += BATCH_SIZE) {
      const batch = txnRows.slice(i, i + BATCH_SIZE);
      const { error: insertError } = await supabase.from('transactions').insert(batch);
      if (insertError) {
        console.error('Transaction insert error:', insertError);
        throw new Error('Failed to insert transactions');
      }
    }

    // Fetch inserted transactions for audit
    const { data: insertedTxns } = await supabase
      .from('transactions')
      .select('*')
      .eq('statement_id', statementId)
      .order('txn_date', { ascending: true });

    // Run audit
    const auditData = runAudit(insertedTxns || [], statementId, statement.user_id);
    await supabase.from('audit_reports').insert(auditData);

    // Mark as completed
    await supabase.from('statements').update({
      status: 'completed',
      processed_at: new Date().toISOString(),
    }).eq('id', statementId);

    await logAuditAction({
      userId: statement.user_id,
      action: 'statement_processed',
      resourceType: 'statement',
      resourceId: statementId,
      metadata: { transactions: categorized.length, totalIn, totalOut },
    });

    // Send notifications
    const profile = statement.profiles as any;
    const periodStr = [parsed.period_start, parsed.period_end].filter(Boolean).join(' to ') || 'Unknown period';

    if (profile?.notify_email) {
      await sendProcessingCompleteEmail(
        statement.user_id,
        profile.email,
        profile.name || 'there',
        statementId,
        { transactions: categorized.length, totalIn, totalOut, period: periodStr }
      );
    }

    if (profile?.notify_sms && profile?.phone) {
      await sendProcessingCompleteSMS(statement.user_id, profile.phone, {
        transactions: categorized.length,
        totalIn,
        totalOut,
      });
    }

    // Send anomaly alerts for high-severity issues
    const highAnomalies = auditData.anomalies.filter(a => a.severity === 'high');
    for (const anomaly of highAnomalies.slice(0, 2)) {
      if (profile?.notify_email) {
        await sendAnomalyAlert(statement.user_id, profile.email, anomaly.title, anomaly.description, statementId);
      }
    }

    return NextResponse.json({
      success: true,
      data: {
        statementId,
        transactions: categorized.length,
        totalIn,
        totalOut,
      },
    });

  } catch (err: any) {
    console.error('Processing error:', err);
    await supabase.from('statements').update({
      status: 'failed',
      error_message: err?.message || 'Processing failed',
    }).eq('id', statementId);

    return NextResponse.json({ error: 'Processing failed' }, { status: 500 });
  }
}

export async function GET(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  // Get processing status
  const supabase = createAdminSupabaseClient();
  const { data } = await supabase
    .from('statements')
    .select('id, status, total_transactions, processed_at, error_message')
    .eq('id', params.id)
    .single();

  return NextResponse.json({ success: true, data });
}
