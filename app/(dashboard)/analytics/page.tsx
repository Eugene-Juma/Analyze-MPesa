'use client';

import { useEffect, useState } from 'react';
import {
  AreaChart, Area, BarChart, Bar, PieChart, Pie, Cell,
  XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend,
} from 'recharts';
import { FileText, TrendingUp, TrendingDown, Activity, ArrowRight } from 'lucide-react';
import Link from 'next/link';
import { formatKES, formatDateShort } from '@/lib/utils';
import type { Statement, AuditReport } from '@/types';

const COLORS = ['#00C896', '#0EA5E9', '#7C3AED', '#FF6B35', '#F59E0B', '#EC4899', '#06B6D4', '#8B5CF6'];

function CustomTooltip({ active, payload, label, prefix = '' }: any) {
  if (!active || !payload?.length) return null;
  return (
    <div className="bg-brand-surface border border-brand-border rounded-xl px-4 py-3 shadow-xl text-sm">
      <p className="text-slate-400 text-xs mb-1">{label}</p>
      {payload.map((p: any, i: number) => (
        <p key={i} style={{ color: p.color }} className="font-semibold">
          {p.name}: {prefix}KES {Number(p.value).toLocaleString()}
        </p>
      ))}
    </div>
  );
}

export default function AnalyticsPage() {
  const [statements, setStatements] = useState<Statement[]>([]);
  const [auditReports, setAuditReports] = useState<AuditReport[]>([]);
  const [selected, setSelected] = useState<string>('all');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function load() {
      const res = await fetch('/api/statements', { credentials: 'include' });
      if (res.ok) {
        const { data } = await res.json();
        const completed = (data || []).filter((s: Statement) => s.status === 'completed');
        setStatements(completed);

        // Load audit reports for each statement
        const reports = await Promise.all(
          completed.map(async (s: Statement) => {
            const r = await fetch(`/api/audit/${s.id}`, { credentials: 'include' });
            if (r.ok) {
              const { data } = await r.json();
              return data;
            }
            return null;
          })
        );
        setAuditReports(reports.filter(Boolean));
      }
      setLoading(false);
    }
    load();
  }, []);

  // Aggregate or filter data based on selected statement
  const relevantReports = selected === 'all'
    ? auditReports
    : auditReports.filter(r => r.statement_id === selected);

  // Merge daily balances across all reports
  const allDailyBalances = relevantReports
    .flatMap(r => r.daily_balances || [])
    .sort((a, b) => a.date.localeCompare(b.date));

  // Aggregate category breakdown
  const catMap = new Map<string, { label: string; amount: number; color: string; count: number }>();
  for (const report of relevantReports) {
    for (const cat of report.category_breakdown || []) {
      if (!catMap.has(cat.category)) {
        catMap.set(cat.category, { label: cat.label, amount: 0, color: cat.color, count: 0 });
      }
      const entry = catMap.get(cat.category)!;
      entry.amount += cat.total_amount;
      entry.count += cat.transaction_count;
    }
  }
  const categoryData = Array.from(catMap.entries())
    .map(([, v]) => v)
    .sort((a, b) => b.amount - a.amount)
    .slice(0, 8);
  const totalOut = categoryData.reduce((s, c) => s + c.amount, 0);

  // Monthly aggregation
  const monthlyMap = new Map<string, { in: number; out: number; net: number }>();
  for (const report of relevantReports) {
    for (const m of report.monthly_summary || []) {
      if (!monthlyMap.has(m.month)) monthlyMap.set(m.month, { in: 0, out: 0, net: 0 });
      const e = monthlyMap.get(m.month)!;
      e.in += m.total_in;
      e.out += m.total_out;
      e.net += m.net;
    }
  }
  const monthlyData = Array.from(monthlyMap.entries())
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([month, v]) => ({
      month: month.slice(0, 7),
      'Money In': v.in,
      'Money Out': v.out,
      Net: v.net,
    }));

  // Summary
  const totalIn = relevantReports.reduce((s, r) => s + (r.summary?.total_in || 0), 0);
  const totalOutAll = relevantReports.reduce((s, r) => s + (r.summary?.total_out || 0), 0);
  const txnCount = relevantReports.reduce((s, r) => s + (r.summary?.transaction_count || 0), 0);

  if (!loading && statements.length === 0) {
    return (
      <div className="animate-fade-in max-w-4xl mx-auto">
        <h1 className="text-2xl font-bold text-white mb-8">Analytics</h1>
        <div className="card p-16 text-center">
          <Activity size={40} className="text-slate-500 mx-auto mb-4" />
          <p className="text-white font-semibold mb-2">No data to analyze yet</p>
          <p className="text-slate-500 text-sm mb-6">Upload an M-Pesa statement to see your financial analytics.</p>
          <Link href="/upload" className="btn-primary">Upload Statement</Link>
        </div>
      </div>
    );
  }

  return (
    <div className="animate-fade-in max-w-6xl mx-auto">
      <div className="flex items-center justify-between mb-8">
        <div>
          <h1 className="text-2xl font-bold text-white mb-1">Analytics</h1>
          <p className="text-slate-500 text-sm">Financial insights across your M-Pesa statements</p>
        </div>
        {statements.length > 1 && (
          <select
            value={selected}
            onChange={e => setSelected(e.target.value)}
            className="input w-auto text-xs py-2"
          >
            <option value="all">All Statements</option>
            {statements.map(s => (
              <option key={s.id} value={s.id}>{s.filename} ({s.period_start?.slice(0, 7) || 'Unknown'})</option>
            ))}
          </select>
        )}
      </div>

      {/* Summary stats */}
      <div className="grid grid-cols-3 gap-4 mb-8">
        {[
          { label: 'Total Money In', value: formatKES(totalIn), color: '#00C896', icon: TrendingUp },
          { label: 'Total Money Out', value: formatKES(totalOutAll), color: '#FF6B35', icon: TrendingDown },
          { label: 'Transactions', value: txnCount.toLocaleString(), color: '#0EA5E9', icon: Activity },
        ].map(({ label, value, color, icon: Icon }) => (
          <div key={label} className="stat-card">
            <div className="flex items-center gap-2 mb-3">
              <Icon size={14} style={{ color }} />
              <span className="text-xs text-slate-500 uppercase tracking-wider">{label}</span>
            </div>
            <div className="text-xl font-bold" style={{ color }}>{loading ? '—' : value}</div>
          </div>
        ))}
      </div>

      {/* Cash flow chart */}
      {allDailyBalances.length > 0 && (
        <div className="card p-6 mb-6">
          <h2 className="text-sm font-semibold text-white mb-6">Account Balance Over Time</h2>
          <ResponsiveContainer width="100%" height={220}>
            <AreaChart data={allDailyBalances}>
              <defs>
                <linearGradient id="balanceGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#00C896" stopOpacity={0.25} />
                  <stop offset="95%" stopColor="#00C896" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="#1a1a2e" />
              <XAxis dataKey="date" tick={{ fill: '#4a5568', fontSize: 11 }} tickLine={false} axisLine={false}
                tickFormatter={d => d.slice(5)} />
              <YAxis tick={{ fill: '#4a5568', fontSize: 11 }} tickLine={false} axisLine={false}
                tickFormatter={v => `${(v / 1000).toFixed(0)}k`} />
              <Tooltip content={<CustomTooltip />} />
              <Area type="monotone" dataKey="balance" name="Balance" stroke="#00C896" fill="url(#balanceGrad)" strokeWidth={2} dot={false} />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-6">
        {/* Monthly in/out */}
        {monthlyData.length > 0 && (
          <div className="card p-6">
            <h2 className="text-sm font-semibold text-white mb-6">Monthly Summary</h2>
            <ResponsiveContainer width="100%" height={200}>
              <BarChart data={monthlyData} barGap={4}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1a1a2e" vertical={false} />
                <XAxis dataKey="month" tick={{ fill: '#4a5568', fontSize: 11 }} tickLine={false} axisLine={false} />
                <YAxis tick={{ fill: '#4a5568', fontSize: 11 }} tickLine={false} axisLine={false}
                  tickFormatter={v => `${(v / 1000).toFixed(0)}k`} />
                <Tooltip content={<CustomTooltip />} />
                <Legend wrapperStyle={{ fontSize: 11, color: '#64748b' }} />
                <Bar dataKey="Money In" fill="#00C896" radius={[4, 4, 0, 0]} maxBarSize={30} />
                <Bar dataKey="Money Out" fill="#FF6B35" radius={[4, 4, 0, 0]} maxBarSize={30} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}

        {/* Category pie */}
        {categoryData.length > 0 && (
          <div className="card p-6">
            <h2 className="text-sm font-semibold text-white mb-6">Spending by Category</h2>
            <div className="flex items-center gap-6">
              <ResponsiveContainer width={160} height={160}>
                <PieChart>
                  <Pie data={categoryData} cx="50%" cy="50%" innerRadius={45} outerRadius={70}
                    dataKey="amount" nameKey="label" paddingAngle={2}>
                    {categoryData.map((entry, i) => (
                      <Cell key={i} fill={entry.color || COLORS[i % COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip formatter={(v: any) => [`KES ${Number(v).toLocaleString()}`, '']} />
                </PieChart>
              </ResponsiveContainer>
              <div className="flex-1 space-y-2">
                {categoryData.slice(0, 6).map((cat, i) => (
                  <div key={i} className="flex items-center gap-2">
                    <div className="w-2.5 h-2.5 rounded-full flex-shrink-0" style={{ background: cat.color || COLORS[i % COLORS.length] }} />
                    <span className="text-xs text-slate-400 flex-1 truncate">{cat.label}</span>
                    <span className="text-xs font-medium text-white">
                      {totalOut > 0 ? ((cat.amount / totalOut) * 100).toFixed(1) : 0}%
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Top recipients table */}
      {relevantReports[0]?.top_recipients?.length > 0 && (
        <div className="card overflow-hidden">
          <div className="p-6 border-b border-brand-border">
            <h2 className="text-sm font-semibold text-white">Top Recipients</h2>
          </div>
          <table className="data-table">
            <thead>
              <tr>
                <th>#</th>
                <th>Recipient</th>
                <th>Category</th>
                <th className="text-right">Transactions</th>
                <th className="text-right">Total Paid</th>
              </tr>
            </thead>
            <tbody>
              {(relevantReports[0]?.top_recipients || []).slice(0, 8).map((r: any, i: number) => (
                <tr key={i}>
                  <td className="text-brand-muted">{i + 1}</td>
                  <td className="text-white font-medium">{r.party}</td>
                  <td><span className="badge badge-gray text-xs">{r.category?.replace(/_/g, ' ')}</span></td>
                  <td className="text-right text-slate-400">{r.transaction_count}</td>
                  <td className="text-right text-red-400 font-medium">{formatKES(r.total_amount)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
