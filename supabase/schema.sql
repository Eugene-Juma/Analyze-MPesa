-- =====================================================
-- M-Pesa Statement Analyzer — Supabase Schema
-- Run this in your Supabase SQL Editor
-- =====================================================

-- Enable required extensions
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- =====================================================
-- USERS (extends Supabase auth.users)
-- =====================================================
CREATE TABLE public.profiles (
  id UUID REFERENCES auth.users(id) ON DELETE CASCADE PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  name TEXT,
  phone TEXT,
  avatar_url TEXT,
  is_verified BOOLEAN DEFAULT FALSE,
  notify_email BOOLEAN DEFAULT TRUE,
  notify_sms BOOLEAN DEFAULT FALSE,
  large_txn_threshold DECIMAL(15,2) DEFAULT 10000.00,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  last_login TIMESTAMPTZ
);

-- =====================================================
-- DEVICES (device binding — 1 device per user)
-- =====================================================
CREATE TABLE public.devices (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  user_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE NOT NULL,
  device_hash TEXT NOT NULL,
  label TEXT DEFAULT 'Unknown Device',
  user_agent TEXT,
  ip_address TEXT,
  is_trusted BOOLEAN DEFAULT TRUE,
  last_seen_at TIMESTAMPTZ DEFAULT NOW(),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(user_id, device_hash)
);

CREATE INDEX idx_devices_user_id ON public.devices(user_id);
CREATE INDEX idx_devices_hash ON public.devices(device_hash);

-- =====================================================
-- STATEMENTS
-- =====================================================
CREATE TABLE public.statements (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  user_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE NOT NULL,
  filename TEXT NOT NULL,
  file_path TEXT,
  file_size INTEGER,
  period_start DATE,
  period_end DATE,
  phone_number TEXT,
  account_name TEXT,
  total_transactions INTEGER DEFAULT 0,
  total_in DECIMAL(15,2) DEFAULT 0,
  total_out DECIMAL(15,2) DEFAULT 0,
  closing_balance DECIMAL(15,2),
  status TEXT DEFAULT 'pending' CHECK (status IN ('pending','processing','completed','failed')),
  error_message TEXT,
  upload_at TIMESTAMPTZ DEFAULT NOW(),
  processed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_statements_user_id ON public.statements(user_id);
CREATE INDEX idx_statements_status ON public.statements(status);
CREATE INDEX idx_statements_upload ON public.statements(upload_at DESC);

-- =====================================================
-- TRANSACTIONS (sensitive fields stored encrypted)
-- =====================================================
CREATE TABLE public.transactions (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  statement_id UUID REFERENCES public.statements(id) ON DELETE CASCADE NOT NULL,
  user_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE NOT NULL,
  -- Plaintext for indexing/filtering/sorting
  txn_date TIMESTAMPTZ NOT NULL,
  txn_type TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'other',
  is_credit BOOLEAN NOT NULL DEFAULT FALSE,
  amount DECIMAL(15,2) NOT NULL,
  balance_after DECIMAL(15,2),
  -- Encrypted fields (AES-256-GCM, stored as base64)
  txn_id_enc TEXT,          -- Receipt/transaction ID
  party_enc TEXT,            -- Sender/recipient name
  description_enc TEXT,      -- Full description
  -- Metadata
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_transactions_statement ON public.transactions(statement_id);
CREATE INDEX idx_transactions_user ON public.transactions(user_id);
CREATE INDEX idx_transactions_date ON public.transactions(txn_date DESC);
CREATE INDEX idx_transactions_type ON public.transactions(txn_type);
CREATE INDEX idx_transactions_category ON public.transactions(category);
CREATE INDEX idx_transactions_amount ON public.transactions(amount DESC);

-- =====================================================
-- AUDIT REPORTS
-- =====================================================
CREATE TABLE public.audit_reports (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  user_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE NOT NULL,
  statement_id UUID REFERENCES public.statements(id) ON DELETE CASCADE NOT NULL,
  summary JSONB NOT NULL DEFAULT '{}',
  anomalies JSONB NOT NULL DEFAULT '[]',
  top_recipients JSONB NOT NULL DEFAULT '[]',
  top_senders JSONB NOT NULL DEFAULT '[]',
  category_breakdown JSONB NOT NULL DEFAULT '[]',
  recurring_payments JSONB NOT NULL DEFAULT '[]',
  daily_balances JSONB NOT NULL DEFAULT '[]',
  monthly_summary JSONB NOT NULL DEFAULT '[]',
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_audit_reports_user ON public.audit_reports(user_id);
CREATE INDEX idx_audit_reports_statement ON public.audit_reports(statement_id);

-- =====================================================
-- NOTIFICATIONS
-- =====================================================
CREATE TABLE public.notifications (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  user_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('email','sms')),
  subject TEXT,
  body TEXT NOT NULL,
  status TEXT DEFAULT 'pending' CHECK (status IN ('pending','sent','failed')),
  sent_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_notifications_user ON public.notifications(user_id);
CREATE INDEX idx_notifications_status ON public.notifications(status);
CREATE INDEX idx_notifications_created ON public.notifications(created_at DESC);

-- =====================================================
-- AUDIT LOGS (security & compliance)
-- =====================================================
CREATE TABLE public.audit_logs (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  user_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  action TEXT NOT NULL,
  resource_type TEXT,
  resource_id TEXT,
  ip_address TEXT,
  device_hash TEXT,
  metadata JSONB DEFAULT '{}',
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_audit_logs_user ON public.audit_logs(user_id);
CREATE INDEX idx_audit_logs_action ON public.audit_logs(action);
CREATE INDEX idx_audit_logs_created ON public.audit_logs(created_at DESC);

-- Partition by time for retention management
CREATE INDEX idx_audit_logs_created_brin ON public.audit_logs USING BRIN(created_at);

-- =====================================================
-- ROW LEVEL SECURITY (RLS)
-- =====================================================

-- Enable RLS on all tables
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.devices ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.statements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;

-- Profiles: users can only see/edit their own profile
CREATE POLICY "profiles_select_own" ON public.profiles FOR SELECT USING (auth.uid() = id);
CREATE POLICY "profiles_insert_own" ON public.profiles FOR INSERT WITH CHECK (auth.uid() = id);
CREATE POLICY "profiles_update_own" ON public.profiles FOR UPDATE USING (auth.uid() = id);

-- Devices: users can only see/manage their own devices
CREATE POLICY "devices_select_own" ON public.devices FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "devices_insert_own" ON public.devices FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "devices_update_own" ON public.devices FOR UPDATE USING (auth.uid() = user_id);
CREATE POLICY "devices_delete_own" ON public.devices FOR DELETE USING (auth.uid() = user_id);

-- Statements: users can only see/manage their own statements
CREATE POLICY "statements_select_own" ON public.statements FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "statements_insert_own" ON public.statements FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "statements_update_own" ON public.statements FOR UPDATE USING (auth.uid() = user_id);
CREATE POLICY "statements_delete_own" ON public.statements FOR DELETE USING (auth.uid() = user_id);

-- Transactions: users can only see their own transactions
CREATE POLICY "transactions_select_own" ON public.transactions FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "transactions_insert_own" ON public.transactions FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "transactions_delete_own" ON public.transactions FOR DELETE USING (auth.uid() = user_id);

-- Audit reports: users can only see their own reports
CREATE POLICY "audit_reports_select_own" ON public.audit_reports FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "audit_reports_insert_own" ON public.audit_reports FOR INSERT WITH CHECK (auth.uid() = user_id);

-- Notifications: users can only see their own notifications
CREATE POLICY "notifications_select_own" ON public.notifications FOR SELECT USING (auth.uid() = user_id);

-- Audit logs: users can only see their own logs
CREATE POLICY "audit_logs_select_own" ON public.audit_logs FOR SELECT USING (auth.uid() = user_id);

-- =====================================================
-- FUNCTIONS & TRIGGERS
-- =====================================================

-- Auto-create profile on user signup
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO public.profiles (id, email, name, is_verified)
  VALUES (
    NEW.id,
    NEW.email,
    COALESCE(NEW.raw_user_meta_data->>'name', split_part(NEW.email, '@', 1)),
    CASE WHEN NEW.email_confirmed_at IS NOT NULL THEN TRUE ELSE FALSE END
  );
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

CREATE OR REPLACE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- Auto-update updated_at
CREATE OR REPLACE FUNCTION public.update_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER profiles_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at();

-- =====================================================
-- STORAGE BUCKETS
-- =====================================================

-- Create private storage bucket for M-Pesa PDFs
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'statements',
  'statements',
  FALSE,
  10485760,  -- 10MB limit
  ARRAY['application/pdf']
) ON CONFLICT (id) DO NOTHING;

-- Storage RLS: only authenticated users can access their own files
CREATE POLICY "statements_storage_select" ON storage.objects
  FOR SELECT USING (
    bucket_id = 'statements' AND
    auth.uid()::text = (storage.foldername(name))[1]
  );

CREATE POLICY "statements_storage_insert" ON storage.objects
  FOR INSERT WITH CHECK (
    bucket_id = 'statements' AND
    auth.uid()::text = (storage.foldername(name))[1]
  );

CREATE POLICY "statements_storage_delete" ON storage.objects
  FOR DELETE USING (
    bucket_id = 'statements' AND
    auth.uid()::text = (storage.foldername(name))[1]
  );

-- =====================================================
-- DATA RETENTION FUNCTION
-- =====================================================

-- Function to clean up old data (called by cron)
CREATE OR REPLACE FUNCTION public.cleanup_old_data()
RETURNS JSONB AS $$
DECLARE
  deleted_pdfs INTEGER := 0;
  deleted_logs INTEGER := 0;
BEGIN
  -- Mark PDFs older than 90 days for deletion (actual file deletion via API)
  UPDATE public.statements
  SET file_path = NULL
  WHERE upload_at < NOW() - INTERVAL '90 days'
    AND file_path IS NOT NULL;
  GET DIAGNOSTICS deleted_pdfs = ROW_COUNT;

  -- Delete audit logs older than 5 years
  DELETE FROM public.audit_logs
  WHERE created_at < NOW() - INTERVAL '5 years';
  GET DIAGNOSTICS deleted_logs = ROW_COUNT;

  RETURN jsonb_build_object(
    'pdfs_cleaned', deleted_pdfs,
    'logs_deleted', deleted_logs,
    'executed_at', NOW()
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;
