// ============================================================
// Global TypeScript types for M-Pesa Statement Analyzer
// ============================================================

export interface User {
  id: string;
  email: string;
  name?: string;
  phone?: string;
  avatar_url?: string;
  is_verified: boolean;
  notify_email: boolean;
  notify_sms: boolean;
  large_txn_threshold: number;
  created_at: string;
  last_login?: string;
}

export interface Device {
  id: string;
  user_id: string;
  device_hash: string;
  label: string;
  user_agent?: string;
  ip_address?: string;
  is_trusted: boolean;
  last_seen_at: string;
  created_at: string;
}

export interface Statement {
  id: string;
  user_id: string;
  filename: string;
  file_path: string;
  file_size?: number;
  period_start?: string;
  period_end?: string;
  phone_number?: string;
  account_name?: string;
  total_transactions: number;
  total_in?: number;
  total_out?: number;
  closing_balance?: number;
  upload_at: string;
  processed_at?: string;
  status: 'pending' | 'processing' | 'completed' | 'failed';
  error_message?: string;
}

export interface Transaction {
  id: string;
  statement_id: string;
  user_id: string;
  txn_id: string;
  txn_date: string;
  txn_type: TransactionType;
  amount: number;
  balance_after: number;
  party: string;
  description: string;
  category: TransactionCategory;
  is_credit: boolean;
  raw_text?: string;
  created_at: string;
}

export type TransactionType =
  | 'send_money'
  | 'receive_money'
  | 'paybill'
  | 'buy_goods'
  | 'withdraw'
  | 'deposit'
  | 'airtime'
  | 'bank_transfer'
  | 'reversal'
  | 'charges'
  | 'other';

export type TransactionCategory =
  | 'food_restaurants'
  | 'transport'
  | 'utilities'
  | 'airtime_data'
  | 'banking'
  | 'healthcare'
  | 'shopping'
  | 'entertainment'
  | 'education'
  | 'person_to_person'
  | 'business'
  | 'government'
  | 'charges_fees'
  | 'other';

export interface AuditReport {
  id: string;
  user_id: string;
  statement_id: string;
  summary: AuditSummary;
  anomalies: Anomaly[];
  top_recipients: TopParty[];
  top_senders: TopParty[];
  category_breakdown: CategoryBreakdown[];
  recurring_payments: RecurringPayment[];
  daily_balances: DailyBalance[];
  monthly_summary: MonthlySummary[];
  created_at: string;
}

export interface AuditSummary {
  total_in: number;
  total_out: number;
  net_change: number;
  opening_balance: number;
  closing_balance: number;
  transaction_count: number;
  credit_count: number;
  debit_count: number;
  avg_transaction_amount: number;
  largest_credit: number;
  largest_debit: number;
  period_days: number;
  completeness_score: number;
}

export interface Anomaly {
  type: AnomalyType;
  title: string;
  description: string;
  severity: 'low' | 'medium' | 'high';
  transaction_ids?: string[];
  metadata?: Record<string, unknown>;
}

export type AnomalyType =
  | 'duplicate_transaction'
  | 'large_transaction'
  | 'odd_hours'
  | 'pattern_break'
  | 'balance_mismatch'
  | 'rapid_drain'
  | 'unusual_recipient';

export interface TopParty {
  party: string;
  total_amount: number;
  transaction_count: number;
  category: TransactionCategory;
}

export interface CategoryBreakdown {
  category: TransactionCategory;
  label: string;
  total_amount: number;
  percentage: number;
  transaction_count: number;
  color: string;
}

export interface RecurringPayment {
  party: string;
  amount: number;
  frequency: 'daily' | 'weekly' | 'monthly';
  occurrences: number;
  last_date: string;
  total_paid: number;
  category: TransactionCategory;
}

export interface DailyBalance {
  date: string;
  balance: number;
  total_in: number;
  total_out: number;
}

export interface MonthlySummary {
  month: string;
  total_in: number;
  total_out: number;
  net: number;
  transaction_count: number;
}

export interface Notification {
  id: string;
  user_id: string;
  type: 'email' | 'sms';
  subject?: string;
  body: string;
  status: 'pending' | 'sent' | 'failed';
  sent_at?: string;
  created_at: string;
}

export interface AuditLog {
  id: string;
  user_id?: string;
  action: string;
  resource_type?: string;
  resource_id?: string;
  ip_address?: string;
  device_hash?: string;
  metadata?: Record<string, unknown>;
  created_at: string;
}

// API response types
export interface ApiResponse<T = unknown> {
  success: boolean;
  data?: T;
  error?: string;
  message?: string;
}

export interface PaginatedResponse<T> {
  data: T[];
  total: number;
  page: number;
  per_page: number;
  total_pages: number;
}

// Session types
export interface SessionUser {
  id: string;
  email: string;
  name?: string;
  is_verified: boolean;
  device_hash: string;
}

// Chart data types
export interface ChartDataPoint {
  label: string;
  value: number;
  color?: string;
}

export interface TimeSeriesPoint {
  date: string;
  value: number;
  secondary?: number;
}
