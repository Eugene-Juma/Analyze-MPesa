import { NextRequest, NextResponse } from 'next/server';
import { getSessionFromRequest } from '@/lib/auth';
import { createAdminSupabaseClient } from '@/lib/supabase';
import { decryptTransactionFields } from '@/lib/encryption';

export const runtime = 'nodejs';

export async function GET(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  const session = await getSessionFromRequest(req);
  if (!session) {
    return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
  }

  const supabase = createAdminSupabaseClient();
  const { searchParams } = new URL(req.url);

  // Verify ownership
  const { data: statement } = await supabase
    .from('statements')
    .select('id, user_id, status')
    .eq('id', params.id)
    .eq('user_id', session.userId)
    .single();

  if (!statement) {
    return NextResponse.json({ success: false, error: 'Statement not found' }, { status: 404 });
  }

  // Build query with filters
  let query = supabase
    .from('transactions')
    .select('id, txn_date, txn_type, category, is_credit, amount, balance_after, txn_id_enc, party_enc, description_enc, created_at')
    .eq('statement_id', params.id)
    .eq('user_id', session.userId);

  // Apply filters
  const txnType = searchParams.get('type');
  const category = searchParams.get('category');
  const direction = searchParams.get('direction'); // 'credit' | 'debit'
  const dateFrom = searchParams.get('date_from');
  const dateTo = searchParams.get('date_to');
  const minAmount = searchParams.get('min_amount');
  const maxAmount = searchParams.get('max_amount');
  const page = parseInt(searchParams.get('page') || '1', 10);
  const perPage = Math.min(parseInt(searchParams.get('per_page') || '50', 10), 200);

  if (txnType) query = query.eq('txn_type', txnType);
  if (category) query = query.eq('category', category);
  if (direction === 'credit') query = query.eq('is_credit', true);
  if (direction === 'debit') query = query.eq('is_credit', false);
  if (dateFrom) query = query.gte('txn_date', dateFrom);
  if (dateTo) query = query.lte('txn_date', dateTo);
  if (minAmount) query = query.gte('amount', parseFloat(minAmount));
  if (maxAmount) query = query.lte('amount', parseFloat(maxAmount));

  // Sort
  const sortBy = searchParams.get('sort') || 'txn_date';
  const sortDir = searchParams.get('dir') === 'asc';
  query = query.order(sortBy as any, { ascending: sortDir });

  // Pagination
  const from = (page - 1) * perPage;
  const to = from + perPage - 1;
  query = query.range(from, to);

  const { data: transactions, error, count } = await query;

  if (error) {
    return NextResponse.json({ success: false, error: 'Failed to fetch transactions' }, { status: 500 });
  }

  // Decrypt sensitive fields
  const decrypted = (transactions || []).map(txn => {
    const { txn_id, party, description } = decryptTransactionFields({
      txn_id_enc: txn.txn_id_enc,
      party_enc: txn.party_enc,
      description_enc: txn.description_enc,
    });

    return {
      id: txn.id,
      txn_date: txn.txn_date,
      txn_type: txn.txn_type,
      category: txn.category,
      is_credit: txn.is_credit,
      amount: txn.amount,
      balance_after: txn.balance_after,
      txn_id,
      party,
      description,
    };
  });

  return NextResponse.json({
    success: true,
    data: decrypted,
    total: count ?? 0,
    page,
    per_page: perPage,
  });
}
