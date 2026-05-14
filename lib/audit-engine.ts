import type {
  Transaction,
  AuditReport,
  AuditSummary,
  Anomaly,
  TopParty,
  CategoryBreakdown,
  RecurringPayment,
  DailyBalance,
  MonthlySummary,
  TransactionCategory,
} from '@/types';
import { CATEGORY_CONFIG, getCategoryConfig } from './categorizer';
import { differenceInDays, format, parseISO, startOfDay, startOfMonth } from 'date-fns';

// =====================================================
// Main audit function — runs full analysis
// =====================================================
export function runAudit(
  transactions: Transaction[],
  statementId: string,
  userId: string
): Omit<AuditReport, 'id' | 'created_at'> {
  if (transactions.length === 0) {
    return createEmptyReport(statementId, userId);
  }

  const sorted = [...transactions].sort(
    (a, b) => new Date(a.txn_date).getTime() - new Date(b.txn_date).getTime()
  );

  const summary = computeSummary(sorted);
  const anomalies = detectAnomalies(sorted, summary);
  const topRecipients = computeTopParties(sorted, false);
  const topSenders = computeTopParties(sorted, true);
  const categoryBreakdown = computeCategoryBreakdown(sorted);
  const recurringPayments = detectRecurringPayments(sorted);
  const dailyBalances = computeDailyBalances(sorted);
  const monthlySummary = computeMonthlySummary(sorted);

  return {
    user_id: userId,
    statement_id: statementId,
    summary,
    anomalies,
    top_recipients: topRecipients,
    top_senders: topSenders,
    category_breakdown: categoryBreakdown,
    recurring_payments: recurringPayments,
    daily_balances: dailyBalances,
    monthly_summary: monthlySummary,
  };
}

// =====================================================
// Compute summary statistics
// =====================================================
function computeSummary(transactions: Transaction[]): AuditSummary {
  const credits = transactions.filter(t => t.is_credit);
  const debits = transactions.filter(t => !t.is_credit);

  const totalIn = credits.reduce((sum, t) => sum + Number(t.amount), 0);
  const totalOut = debits.reduce((sum, t) => sum + Number(t.amount), 0);

  const firstTxn = transactions[0];
  const lastTxn = transactions[transactions.length - 1];

  const openingBalance = firstTxn.is_credit
    ? Number(firstTxn.balance_after) - Number(firstTxn.amount)
    : Number(firstTxn.balance_after) + Number(firstTxn.amount);

  const closingBalance = Number(lastTxn.balance_after);

  const amounts = transactions.map(t => Number(t.amount));
  const avgAmount = amounts.reduce((s, a) => s + a, 0) / amounts.length;
  const largestCredit = Math.max(...credits.map(t => Number(t.amount)), 0);
  const largestDebit = Math.max(...debits.map(t => Number(t.amount)), 0);

  const periodDays = differenceInDays(
    new Date(lastTxn.txn_date),
    new Date(firstTxn.txn_date)
  ) + 1;

  // Completeness score: checks for gaps and data integrity
  const completenessScore = computeCompletenessScore(transactions, periodDays);

  return {
    total_in: round(totalIn),
    total_out: round(totalOut),
    net_change: round(totalIn - totalOut),
    opening_balance: round(openingBalance),
    closing_balance: round(closingBalance),
    transaction_count: transactions.length,
    credit_count: credits.length,
    debit_count: debits.length,
    avg_transaction_amount: round(avgAmount),
    largest_credit: round(largestCredit),
    largest_debit: round(largestDebit),
    period_days: periodDays,
    completeness_score: completenessScore,
  };
}

// =====================================================
// Detect anomalies and suspicious patterns
// =====================================================
function detectAnomalies(transactions: Transaction[], summary: AuditSummary): Anomaly[] {
  const anomalies: Anomaly[] = [];

  // 1. Duplicate transaction IDs
  const txnIds = transactions.map(t => t.txn_id);
  const duplicates = txnIds.filter((id, idx) => txnIds.indexOf(id) !== idx);
  if (duplicates.length > 0) {
    const dupTxns = transactions.filter(t => duplicates.includes(t.txn_id));
    anomalies.push({
      type: 'duplicate_transaction',
      title: 'Duplicate Transactions Detected',
      description: `Found ${duplicates.length} duplicate receipt number(s). These may indicate double-billing or data errors.`,
      severity: 'high',
      transaction_ids: dupTxns.map(t => t.id),
      metadata: { duplicate_ids: duplicates },
    });
  }

  // 2. Unusually large transactions (> 3 standard deviations from mean)
  const amounts = transactions.map(t => Number(t.amount));
  const mean = amounts.reduce((s, a) => s + a, 0) / amounts.length;
  const stdDev = Math.sqrt(amounts.reduce((s, a) => s + Math.pow(a - mean, 2), 0) / amounts.length);
  const largeThreshold = mean + 3 * stdDev;

  const largeTxns = transactions.filter(t => Number(t.amount) > largeThreshold && Number(t.amount) > 50000);
  if (largeTxns.length > 0) {
    largeTxns.forEach(txn => {
      anomalies.push({
        type: 'large_transaction',
        title: 'Unusually Large Transaction',
        description: `Transaction of KES ${Number(txn.amount).toLocaleString()} is significantly above your average (KES ${round(mean).toLocaleString()}).`,
        severity: Number(txn.amount) > 100000 ? 'high' : 'medium',
        transaction_ids: [txn.id],
        metadata: { amount: txn.amount, average: round(mean), threshold: round(largeThreshold) },
      });
    });
  }

  // 3. Odd-hour transactions (11 PM – 4 AM)
  const oddHourTxns = transactions.filter(t => {
    const hour = new Date(t.txn_date).getHours();
    return hour >= 23 || hour <= 4;
  });
  if (oddHourTxns.length > 3) {
    anomalies.push({
      type: 'odd_hours',
      title: 'Late Night Activity',
      description: `${oddHourTxns.length} transactions occurred between 11 PM and 4 AM. Review if these were authorized.`,
      severity: 'medium',
      transaction_ids: oddHourTxns.map(t => t.id),
      metadata: { count: oddHourTxns.length },
    });
  }

  // 4. Balance mismatch check (opening balance + credits - debits ≠ closing balance)
  const expectedClosing = summary.opening_balance + summary.total_in - summary.total_out;
  const balanceDiff = Math.abs(expectedClosing - summary.closing_balance);
  if (balanceDiff > 10) {
    anomalies.push({
      type: 'balance_mismatch',
      title: 'Balance Discrepancy Detected',
      description: `Expected closing balance (KES ${round(expectedClosing).toLocaleString()}) differs from actual (KES ${summary.closing_balance.toLocaleString()}) by KES ${round(balanceDiff).toLocaleString()}.`,
      severity: balanceDiff > 1000 ? 'high' : 'low',
      metadata: { expected: round(expectedClosing), actual: summary.closing_balance, difference: round(balanceDiff) },
    });
  }

  // 5. Rapid balance drain (> 50% balance lost in 24 hours)
  const dailyMap = new Map<string, { start: number; end: number }>();
  for (const txn of transactions) {
    const day = format(new Date(txn.txn_date), 'yyyy-MM-dd');
    if (!dailyMap.has(day)) {
      const prevBalance = txn.is_credit
        ? Number(txn.balance_after) - Number(txn.amount)
        : Number(txn.balance_after) + Number(txn.amount);
      dailyMap.set(day, { start: prevBalance, end: Number(txn.balance_after) });
    } else {
      dailyMap.get(day)!.end = Number(txn.balance_after);
    }
  }

  for (const [day, { start, end }] of dailyMap.entries()) {
    if (start > 1000 && end < start * 0.5) {
      anomalies.push({
        type: 'rapid_drain',
        title: 'Rapid Balance Drain',
        description: `On ${day}, your balance dropped from KES ${start.toLocaleString()} to KES ${end.toLocaleString()} — a ${round((1 - end / start) * 100)}% decrease in one day.`,
        severity: 'medium',
        metadata: { date: day, start_balance: start, end_balance: end },
      });
    }
  }

  return anomalies;
}

// =====================================================
// Top parties (recipients or senders)
// =====================================================
function computeTopParties(transactions: Transaction[], isCredit: boolean): TopParty[] {
  const filtered = transactions.filter(t => t.is_credit === isCredit);
  const partyMap = new Map<string, { total: number; count: number; category: TransactionCategory }>();

  for (const txn of filtered) {
    const key = txn.party || 'Unknown';
    if (!partyMap.has(key)) {
      partyMap.set(key, { total: 0, count: 0, category: txn.category as TransactionCategory });
    }
    const entry = partyMap.get(key)!;
    entry.total += Number(txn.amount);
    entry.count += 1;
  }

  return Array.from(partyMap.entries())
    .map(([party, data]) => ({
      party,
      total_amount: round(data.total),
      transaction_count: data.count,
      category: data.category,
    }))
    .sort((a, b) => b.total_amount - a.total_amount)
    .slice(0, 10);
}

// =====================================================
// Category breakdown (debits only — where money went)
// =====================================================
function computeCategoryBreakdown(transactions: Transaction[]): CategoryBreakdown[] {
  const debits = transactions.filter(t => !t.is_credit);
  const totalOut = debits.reduce((sum, t) => sum + Number(t.amount), 0);

  const categoryMap = new Map<TransactionCategory, { total: number; count: number }>();

  for (const txn of debits) {
    const cat = txn.category as TransactionCategory;
    if (!categoryMap.has(cat)) {
      categoryMap.set(cat, { total: 0, count: 0 });
    }
    const entry = categoryMap.get(cat)!;
    entry.total += Number(txn.amount);
    entry.count += 1;
  }

  return Array.from(categoryMap.entries())
    .map(([category, data]) => {
      const config = getCategoryConfig(category);
      return {
        category,
        label: config.label,
        total_amount: round(data.total),
        percentage: round((data.total / totalOut) * 100),
        transaction_count: data.count,
        color: config.color,
      };
    })
    .sort((a, b) => b.total_amount - a.total_amount);
}

// =====================================================
// Detect recurring payments
// =====================================================
function detectRecurringPayments(transactions: Transaction[]): RecurringPayment[] {
  const debits = transactions.filter(t => !t.is_credit);
  const partyMap = new Map<string, Transaction[]>();

  for (const txn of debits) {
    const key = `${txn.party}:${txn.txn_type}`;
    if (!partyMap.has(key)) partyMap.set(key, []);
    partyMap.get(key)!.push(txn);
  }

  const recurring: RecurringPayment[] = [];

  for (const [key, txns] of partyMap.entries()) {
    if (txns.length < 2) continue;

    const sorted = txns.sort((a, b) => new Date(a.txn_date).getTime() - new Date(b.txn_date).getTime());

    // Calculate average interval between payments
    const intervals: number[] = [];
    for (let i = 1; i < sorted.length; i++) {
      const days = differenceInDays(new Date(sorted[i].txn_date), new Date(sorted[i - 1].txn_date));
      intervals.push(days);
    }

    const avgInterval = intervals.reduce((s, d) => s + d, 0) / intervals.length;
    const stdDevInterval = Math.sqrt(
      intervals.reduce((s, d) => s + Math.pow(d - avgInterval, 2), 0) / intervals.length
    );

    // Consistent intervals (stdDev < 5 days) indicate recurring
    if (stdDevInterval < 5 && sorted.length >= 2) {
      let frequency: 'daily' | 'weekly' | 'monthly' = 'monthly';
      if (avgInterval <= 1.5) frequency = 'daily';
      else if (avgInterval <= 10) frequency = 'weekly';

      const avgAmount = txns.reduce((s, t) => s + Number(t.amount), 0) / txns.length;

      recurring.push({
        party: sorted[0].party,
        amount: round(avgAmount),
        frequency,
        occurrences: txns.length,
        last_date: sorted[sorted.length - 1].txn_date,
        total_paid: round(txns.reduce((s, t) => s + Number(t.amount), 0)),
        category: sorted[0].category as TransactionCategory,
      });
    }
  }

  return recurring.sort((a, b) => b.total_paid - a.total_paid).slice(0, 20);
}

// =====================================================
// Daily balance time series
// =====================================================
function computeDailyBalances(transactions: Transaction[]): DailyBalance[] {
  const dailyMap = new Map<string, { balance: number; in: number; out: number }>();

  for (const txn of transactions) {
    const day = format(startOfDay(new Date(txn.txn_date)), 'yyyy-MM-dd');
    if (!dailyMap.has(day)) {
      dailyMap.set(day, { balance: 0, in: 0, out: 0 });
    }
    const entry = dailyMap.get(day)!;
    entry.balance = Number(txn.balance_after);
    if (txn.is_credit) {
      entry.in += Number(txn.amount);
    } else {
      entry.out += Number(txn.amount);
    }
  }

  return Array.from(dailyMap.entries())
    .map(([date, data]) => ({
      date,
      balance: round(data.balance),
      total_in: round(data.in),
      total_out: round(data.out),
    }))
    .sort((a, b) => a.date.localeCompare(b.date));
}

// =====================================================
// Monthly summary
// =====================================================
function computeMonthlySummary(transactions: Transaction[]): MonthlySummary[] {
  const monthMap = new Map<string, { in: number; out: number; count: number }>();

  for (const txn of transactions) {
    const month = format(startOfMonth(new Date(txn.txn_date)), 'yyyy-MM');
    if (!monthMap.has(month)) {
      monthMap.set(month, { in: 0, out: 0, count: 0 });
    }
    const entry = monthMap.get(month)!;
    entry.count += 1;
    if (txn.is_credit) {
      entry.in += Number(txn.amount);
    } else {
      entry.out += Number(txn.amount);
    }
  }

  return Array.from(monthMap.entries())
    .map(([month, data]) => ({
      month,
      total_in: round(data.in),
      total_out: round(data.out),
      net: round(data.in - data.out),
      transaction_count: data.count,
    }))
    .sort((a, b) => a.month.localeCompare(b.month));
}

// =====================================================
// Completeness score (0-100)
// =====================================================
function computeCompletenessScore(transactions: Transaction[], periodDays: number): number {
  if (transactions.length === 0) return 0;

  let score = 100;

  // Deduct for missing balance fields
  const missingBalance = transactions.filter(t => !t.balance_after).length;
  score -= (missingBalance / transactions.length) * 20;

  // Deduct for missing party info
  const missingParty = transactions.filter(t => !t.party || t.party === 'Unknown').length;
  score -= (missingParty / transactions.length) * 10;

  // Deduct for days with no transactions (if long period)
  if (periodDays > 30) {
    const daysWithTxns = new Set(transactions.map(t => format(new Date(t.txn_date), 'yyyy-MM-dd'))).size;
    const coverageRatio = daysWithTxns / periodDays;
    if (coverageRatio < 0.5) score -= 15;
  }

  return Math.max(0, Math.min(100, Math.round(score)));
}

// =====================================================
// Helpers
// =====================================================
function round(n: number, decimals = 2): number {
  return Math.round(n * Math.pow(10, decimals)) / Math.pow(10, decimals);
}

function createEmptyReport(statementId: string, userId: string): Omit<AuditReport, 'id' | 'created_at'> {
  return {
    user_id: userId,
    statement_id: statementId,
    summary: {
      total_in: 0, total_out: 0, net_change: 0,
      opening_balance: 0, closing_balance: 0,
      transaction_count: 0, credit_count: 0, debit_count: 0,
      avg_transaction_amount: 0, largest_credit: 0, largest_debit: 0,
      period_days: 0, completeness_score: 0,
    },
    anomalies: [],
    top_recipients: [],
    top_senders: [],
    category_breakdown: [],
    recurring_payments: [],
    daily_balances: [],
    monthly_summary: [],
  };
}
