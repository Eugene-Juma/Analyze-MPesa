'use client';

import { useEffect, useState, useCallback } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  ArrowLeft, Download, RefreshCw, Search, Filter, ArrowUpRight, ArrowDownLeft,
  Shield, AlertTriangle, TrendingUp, TrendingDown, ChevronLeft, ChevronRight,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { formatKES, formatDate, getStatusColor, getStatusLabel, cn } from '@/lib/utils';
import { CATEGORY_CONFIG } from '@/lib/categorizer';
import type { Statement, Transaction, TransactionCategory } from '@/types';

const PAGE_SIZE = 50;

export default function StatementDetailPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [statement, setStatement] = useState<Statement | null>(null);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [filters, setFilters] = useState({ direction: '', category: '', type: '' });
  const [auditExists, setAuditExists] = useState(false);

  const loadTransactions = useCallback(async (p = 1) => {
    setLoading(true);
    const params = new URLSearchParams({ page: String(p), per_page: String(PAGE_SIZE) });
    if (filters.direction) params.set('direction', filters.direction);
    if (filters.category) params.set('category', filters.category);
    if (filters.type) params.set('type', filters.type);

    const res = await fetch(`/api/statements/${id}/transactions?${params}`, { credentials: 'include' });
    if (res.ok) {
      const data = await res.json();
      setTransactions(data.data || []);
      setTotal(data.total || 0);
    }
    setLoading(false);
  }, [id, filters]);

  useEffect(() => {
    async function load() {
      // Load statement info
      const stmtRes = await fetch('/api/statements', { credentials: 'include' });
      if (stmtRes.ok) {
        const { data } = await stmtRes.json();
        const stmt = data?.find((s: Statement) => s.id === id);
        setStatement(stmt || null);
      }

      // Check if audit report exists
      const auditRes = await fetch(`/api/audit/${id}`, { credentials: 'include' });
      setAuditExists(auditRes.ok);

      await loadTransactions(1);
    }
    load();
  }, [id, loadTransactions]);

  const exportCSV = async () => {
    try {
      const res = await fetch(`/api/statements/${id}/transactions?per_page=5000`, { credentials: 'include' });
      const { data } = await res.json();
      if (!data?.length) return;

      const headers = ['Date', 'Type', 'Category', 'Direction', 'Amount (KES)', 'Balance After', 'Party', 'Description', 'Receipt No'];
      const rows = data.map((t: Transaction) => [
        formatDate(t.txn_date),
        t.txn_type,
        t.category,
        t.is_credit ? 'Credit' : 'Debit',
        t.amount,
        t.balance_after,
        `"${t.party}"`,
        `"${t.description}"`,
        t.txn_id,
      ]);

      const csv = [headers, ...rows].map(r => r.join(',')).join('\n');
      const blob = new Blob([csv], { type: 'text/csv' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `mpesa_${id?.slice(0, 8)}.csv`;
      a.click();
      URL.revokeObjectURL(url);
      toast.success('Exported to CSV');
    } catch {
      toast.error('Export failed');
    }
  };

  const runAudit = async () => {
    const toastId = toast.loading('Running audit...');
    try {
      const res = await fetch(`/api/audit/${id}`, { method: 'POST', credentials: 'include' });
      if (res.ok) {
        toast.success('Audit complete!', { id: toastId });
        router.push(`/audit/${id}`);
      } else {
        toast.error('Audit failed', { id: toastId });
      }
    } catch {
      toast.error('Audit failed', { id: toastId });
    }
  };

  const filteredBySearch = transactions.filter(t => {
    if (!search) return true;
    const s = search.toLowerCase();
    return (
      t.party?.toLowerCase().includes(s) ||
      t.description?.toLowerCase().includes(s) ||
      t.txn_id?.toLowerCase().includes(s) ||
      String(t.amount).includes(s)
    );
  });

  const totalPages = Math.ceil(total / PAGE_SIZE);

  return (
    <div className="animate-fade-in max-w-6xl mx-auto">
      {/* Header */}
      <div className="flex items-center gap-4 mb-6">
        <Link href="/statements" className="text-slate-500 hover:text-white transition-colors">
          <ArrowLeft size={18} />
        </Link>
        <div className="flex-1">
          <h1 className="text-xl font-bold text-white">{statement?.filename || 'Statement'}</h1>
          <p className="text-slate-500 text-xs mt-0.5">
            {statement?.period_start && statement?.period_end
              ? `${statement.period_start} to ${statement.period_end}`
              : 'Period unknown'
            }
            {statement?.account_name && ` · ${statement.account_name}`}
            {statement?.phone_number && ` · ${statement.phone_number}`}
          </p>
        </div>
        <div className="flex gap-2">
          {auditExists && (
            <Link href={`/audit/${id}`} className="btn-secondary flex items-center gap-2 text-xs">
              <Shield size={13} />
              View Audit
            </Link>
          )}
          <button onClick={runAudit} className="btn-secondary flex items-center gap-2 text-xs">
            <RefreshCw size={13} />
            {auditExists ? 'Re-run Audit' : 'Run Audit'}
          </button>
          <button onClick={exportCSV} className="btn-secondary flex items-center gap-2 text-xs">
            <Download size={13} />
            Export CSV
          </button>
        </div>
      </div>

      {/* Stats */}
      {statement && (
        <div className="grid grid-cols-4 gap-4 mb-6">
          {[
            { label: 'Transactions', value: (statement.total_transactions || 0).toLocaleString(), color: '#0EA5E9' },
            { label: 'Total In', value: formatKES(statement.total_in || 0), color: '#00C896' },
            { label: 'Total Out', value: formatKES(statement.total_out || 0), color: '#FF6B35' },
            { label: 'Closing Balance', value: formatKES(statement.closing_balance || 0), color: '#7C3AED' },
          ].map(({ label, value, color }) => (
            <div key={label} className="stat-card">
              <div className="text-xs text-slate-500 mb-2 uppercase tracking-wider">{label}</div>
              <div className="text-lg font-bold" style={{ color }}>{value}</div>
            </div>
          ))}
        </div>
      )}

      {/* Filters bar */}
      <div className="card p-4 mb-4 flex gap-3 flex-wrap items-center">
        <div className="relative flex-1 min-w-48">
          <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
          <input
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Search party, description, receipt..."
            className="input pl-8 py-2 text-xs"
          />
        </div>

        <select
          value={filters.direction}
          onChange={e => { setFilters(f => ({ ...f, direction: e.target.value })); setPage(1); }}
          className="input w-auto text-xs py-2"
        >
          <option value="">All Directions</option>
          <option value="credit">Credits (In)</option>
          <option value="debit">Debits (Out)</option>
        </select>

        <select
          value={filters.category}
          onChange={e => { setFilters(f => ({ ...f, category: e.target.value })); setPage(1); }}
          className="input w-auto text-xs py-2"
        >
          <option value="">All Categories</option>
          {Object.entries(CATEGORY_CONFIG).map(([k, v]) => (
            <option key={k} value={k}>{v.emoji} {v.label}</option>
          ))}
        </select>

        {(filters.direction || filters.category) && (
          <button
            onClick={() => setFilters({ direction: '', category: '', type: '' })}
            className="text-xs text-red-400 hover:text-red-300 transition-colors"
          >
            Clear filters
          </button>
        )}
      </div>

      {/* Transaction table */}
      <div className="card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="data-table">
            <thead>
              <tr>
                <th>Date & Time</th>
                <th>Party</th>
                <th>Category</th>
                <th>Type</th>
                <th className="text-right">Amount</th>
                <th className="text-right">Balance</th>
                <th>Receipt No.</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                [...Array(10)].map((_, i) => (
                  <tr key={i}>
                    {[...Array(7)].map((_, j) => (
                      <td key={j}><div className="skeleton h-4 w-full" /></td>
                    ))}
                  </tr>
                ))
              ) : filteredBySearch.length === 0 ? (
                <tr>
                  <td colSpan={7} className="text-center py-12 text-slate-500">
                    No transactions found
                  </td>
                </tr>
              ) : (
                filteredBySearch.map(txn => {
                  const cat = CATEGORY_CONFIG[txn.category as TransactionCategory] || CATEGORY_CONFIG.other;
                  return (
                    <tr key={txn.id}>
                      <td className="text-xs text-slate-400 whitespace-nowrap">{formatDate(txn.txn_date)}</td>
                      <td>
                        <div className="max-w-[160px]">
                          <p className="text-white text-xs font-medium truncate">{txn.party || '—'}</p>
                          <p className="text-slate-500 text-xs truncate">{txn.description?.slice(0, 40)}</p>
                        </div>
                      </td>
                      <td>
                        <span className="badge badge-gray text-xs" style={{ color: cat.color, borderColor: `${cat.color}30` }}>
                          {cat.emoji} {cat.label}
                        </span>
                      </td>
                      <td>
                        <span className="text-xs text-slate-400 capitalize">{txn.txn_type?.replace(/_/g, ' ')}</span>
                      </td>
                      <td className="text-right">
                        <span className={cn('font-semibold text-sm', txn.is_credit ? 'text-brand-green' : 'text-red-400')}>
                          {txn.is_credit ? '+' : '-'}{formatKES(txn.amount)}
                        </span>
                      </td>
                      <td className="text-right text-slate-400 text-sm font-mono">
                        {txn.balance_after ? formatKES(txn.balance_after) : '—'}
                      </td>
                      <td className="text-xs text-slate-500 font-mono">{txn.txn_id?.slice(0, 12)}</td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        {totalPages > 1 && (
          <div className="flex items-center justify-between px-6 py-4 border-t border-brand-border">
            <p className="text-xs text-slate-500">
              Showing {((page - 1) * PAGE_SIZE) + 1}–{Math.min(page * PAGE_SIZE, total)} of {total.toLocaleString()} transactions
            </p>
            <div className="flex items-center gap-2">
              <button
                onClick={() => { setPage(p => p - 1); loadTransactions(page - 1); }}
                disabled={page === 1}
                className="p-1.5 rounded-lg border border-brand-border text-slate-400 hover:text-white disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
              >
                <ChevronLeft size={14} />
              </button>
              <span className="text-xs text-slate-400">Page {page} / {totalPages}</span>
              <button
                onClick={() => { setPage(p => p + 1); loadTransactions(page + 1); }}
                disabled={page === totalPages}
                className="p-1.5 rounded-lg border border-brand-border text-slate-400 hover:text-white disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
              >
                <ChevronRight size={14} />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
