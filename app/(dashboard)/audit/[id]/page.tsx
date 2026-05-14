'use client';

import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import {
  ArrowLeft, Shield, AlertTriangle, TrendingUp, TrendingDown,
  Activity, RefreshCw, CheckCircle2, Clock, Repeat, Users, Download,
} from 'lucide-react';
import {
  RadarChart, Radar, PolarGrid, PolarAngleAxis, ResponsiveContainer,
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Cell,
} from 'recharts';
import toast from 'react-hot-toast';
import { formatKES, formatDate, formatDateShort, getSeverityColor, cn } from '@/lib/utils';
import type { AuditReport } from '@/types';
import { CATEGORY_CONFIG } from '@/lib/categorizer';

function AnomalyCard({ anomaly }: { anomaly: any }) {
  const colorClass = getSeverityColor(anomaly.severity);
  return (
    <div className={`p-4 rounded-xl border ${colorClass} transition-all`}>
      <div className="flex items-start gap-3">
        <AlertTriangle size={15} className="flex-shrink-0 mt-0.5" />
        <div className="flex-1">
          <div className="flex items-center gap-2 mb-1">
            <span className="text-sm font-semibold">{anomaly.title}</span>
            <span className={`text-xs px-2 py-0.5 rounded-full border ${colorClass} opacity-70 capitalize`}>
              {anomaly.severity}
            </span>
          </div>
          <p className="text-xs opacity-80 leading-relaxed">{anomaly.description}</p>
        </div>
      </div>
    </div>
  );
}

function MetricRow({ label, value, sub, highlight }: { label: string; value: string; sub?: string; highlight?: string }) {
  return (
    <div className="flex items-center justify-between py-3 border-b border-brand-border last:border-b-0">
      <span className="text-xs text-slate-500">{label}</span>
      <div className="text-right">
        <span className={`text-sm font-semibold ${highlight || 'text-white'}`}>{value}</span>
        {sub && <p className="text-xs text-slate-500">{sub}</p>}
      </div>
    </div>
  );
}

export default function AuditReportPage() {
  const { id } = useParams<{ id: string }>();
  const [report, setReport] = useState<AuditReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [rerunning, setRerunning] = useState(false);

  useEffect(() => {
    async function load() {
      const res = await fetch(`/api/audit/${id}`, { credentials: 'include' });
      if (res.ok) {
        const { data } = await res.json();
        setReport(data);
      }
      setLoading(false);
    }
    load();
  }, [id]);

  const rerunAudit = async () => {
    setRerunning(true);
    const toastId = toast.loading('Re-running audit...');
    try {
      const res = await fetch(`/api/audit/${id}`, { method: 'POST', credentials: 'include' });
      if (res.ok) {
        const { data } = await res.json();
        setReport(data);
        toast.success('Audit updated!', { id: toastId });
      } else {
        toast.error('Audit failed', { id: toastId });
      }
    } catch {
      toast.error('Audit failed', { id: toastId });
    }
    setRerunning(false);
  };

  if (loading) {
    return (
      <div className="max-w-5xl mx-auto animate-fade-in">
        <div className="mb-6 skeleton h-8 w-48" />
        <div className="grid grid-cols-3 gap-4 mb-6">
          {[...Array(6)].map((_, i) => <div key={i} className="skeleton h-28" />)}
        </div>
      </div>
    );
  }

  if (!report) {
    return (
      <div className="max-w-5xl mx-auto animate-fade-in text-center py-20">
        <Shield size={40} className="text-slate-500 mx-auto mb-4" />
        <p className="text-white font-semibold mb-2">No audit report found</p>
        <p className="text-slate-500 text-sm mb-6">This statement hasn't been audited yet.</p>
        <button onClick={rerunAudit} className="btn-primary">Run Audit Now</button>
      </div>
    );
  }

  const { summary, anomalies, category_breakdown, recurring_payments, top_recipients, daily_balances, monthly_summary } = report;
  const highAnomalies = anomalies.filter(a => a.severity === 'high');
  const netChange = summary.total_in - summary.total_out;

  // Radar chart data for financial health overview
  const radarData = [
    { subject: 'Completeness', value: summary.completeness_score },
    { subject: 'In/Out Balance', value: Math.min(100, (summary.total_in / (summary.total_out || 1)) * 50) },
    { subject: 'Regularity', value: Math.max(0, 100 - anomalies.length * 15) },
    { subject: 'Transparency', value: summary.transaction_count > 0 ? 80 : 20 },
    { subject: 'Diversity', value: Math.min(100, category_breakdown.length * 12) },
  ];

  return (
    <div className="animate-fade-in max-w-6xl mx-auto">
      {/* Header */}
      <div className="flex items-center gap-4 mb-8">
        <Link href={`/statements/${id}`} className="text-slate-500 hover:text-white transition-colors">
          <ArrowLeft size={18} />
        </Link>
        <div className="flex-1">
          <div className="flex items-center gap-3">
            <h1 className="text-2xl font-bold text-white">Audit Report</h1>
            {highAnomalies.length > 0 ? (
              <span className="badge badge-red">
                <AlertTriangle size={11} />
                {highAnomalies.length} Issue{highAnomalies.length > 1 ? 's' : ''}
              </span>
            ) : (
              <span className="badge badge-green">
                <CheckCircle2 size={11} />
                Clean
              </span>
            )}
          </div>
          <p className="text-slate-500 text-xs mt-1">
            Generated {formatDate(report.created_at)} · {summary.transaction_count.toLocaleString()} transactions · {summary.period_days} days
          </p>
        </div>
        <div className="flex gap-2">
          <button onClick={rerunAudit} disabled={rerunning}
            className="btn-secondary flex items-center gap-2 text-xs disabled:opacity-50">
            <RefreshCw size={13} className={rerunning ? 'animate-spin' : ''} />
            Re-run
          </button>
        </div>
      </div>

      {/* Key metrics grid */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
        {[
          { label: 'Opening Balance', value: formatKES(summary.opening_balance), color: '#64748b', icon: Activity },
          { label: 'Total Money In', value: formatKES(summary.total_in), color: '#00C896', icon: TrendingUp },
          { label: 'Total Money Out', value: formatKES(summary.total_out), color: '#FF6B35', icon: TrendingDown },
          { label: 'Closing Balance', value: formatKES(summary.closing_balance), color: '#0EA5E9', icon: Activity },
        ].map(({ label, value, color, icon: Icon }) => (
          <div key={label} className="stat-card">
            <div className="flex items-center gap-2 mb-3">
              <Icon size={13} style={{ color }} />
              <span className="text-xs text-slate-500 uppercase tracking-wider">{label}</span>
            </div>
            <div className="text-xl font-bold" style={{ color }}>{value}</div>
          </div>
        ))}
      </div>

      {/* Net change highlight */}
      <div className={cn(
        'card p-6 mb-8 border',
        netChange >= 0 ? 'border-brand-green/20 bg-brand-green/5' : 'border-red-500/20 bg-red-500/5'
      )}>
        <div className="flex items-center justify-between">
          <div>
            <p className="text-xs text-slate-500 uppercase tracking-wider mb-1">Net Balance Change</p>
            <p className={`text-4xl font-bold ${netChange >= 0 ? 'text-brand-green' : 'text-red-400'}`}>
              {netChange >= 0 ? '+' : ''}{formatKES(netChange)}
            </p>
            <p className="text-xs text-slate-500 mt-2">
              {summary.credit_count} credits · {summary.debit_count} debits · avg {formatKES(summary.avg_transaction_amount)} per transaction
            </p>
          </div>
          <div className="text-right">
            <div className="text-xs text-slate-500 mb-1">Completeness Score</div>
            <div className="text-3xl font-bold text-white">{summary.completeness_score}<span className="text-lg text-slate-500">/100</span></div>
            <div className="progress-bar w-32 mt-2 ml-auto">
              <div className="progress-bar-fill" style={{ width: `${summary.completeness_score}%` }} />
            </div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-8">
        {/* Anomalies */}
        <div className="lg:col-span-2">
          <h2 className="text-sm font-semibold text-white mb-4 flex items-center gap-2">
            <AlertTriangle size={14} className="text-yellow-400" />
            Anomalies & Flags
            <span className="badge badge-gray ml-auto">{anomalies.length} found</span>
          </h2>
          {anomalies.length === 0 ? (
            <div className="card p-8 text-center">
              <CheckCircle2 size={28} className="text-brand-green mx-auto mb-3" />
              <p className="text-white font-medium text-sm">No anomalies detected</p>
              <p className="text-slate-500 text-xs mt-1">Your statement looks clean and consistent.</p>
            </div>
          ) : (
            <div className="space-y-3">
              {anomalies.map((a, i) => <AnomalyCard key={i} anomaly={a} />)}
            </div>
          )}
        </div>

        {/* Financial health radar */}
        <div className="card p-6">
          <h2 className="text-sm font-semibold text-white mb-4">Financial Health</h2>
          <ResponsiveContainer width="100%" height={180}>
            <RadarChart data={radarData}>
              <PolarGrid stroke="#1a1a2e" />
              <PolarAngleAxis dataKey="subject" tick={{ fill: '#4a5568', fontSize: 10 }} />
              <Radar name="Score" dataKey="value" stroke="#00C896" fill="#00C896" fillOpacity={0.2} />
            </RadarChart>
          </ResponsiveContainer>
          <div className="mt-4 space-y-2">
            {radarData.map(d => (
              <div key={d.subject} className="flex items-center gap-3">
                <span className="text-xs text-slate-500 w-24 flex-shrink-0">{d.subject}</span>
                <div className="flex-1 progress-bar h-1.5">
                  <div className="progress-bar-fill h-1.5" style={{ width: `${d.value}%` }} />
                </div>
                <span className="text-xs text-slate-400 w-8 text-right">{Math.round(d.value)}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Detailed breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-6">
        {/* Category breakdown bar */}
        {category_breakdown.length > 0 && (
          <div className="card p-6">
            <h2 className="text-sm font-semibold text-white mb-5">Spending Breakdown</h2>
            <div className="space-y-3">
              {category_breakdown.slice(0, 7).map((cat, i) => {
                const config = CATEGORY_CONFIG[cat.category as keyof typeof CATEGORY_CONFIG] || CATEGORY_CONFIG.other;
                return (
                  <div key={i}>
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-xs text-slate-400 flex items-center gap-1.5">
                        <span>{config.emoji}</span> {cat.label}
                        <span className="text-slate-600">({cat.transaction_count})</span>
                      </span>
                      <div className="flex items-center gap-2">
                        <span className="text-xs text-slate-500">{cat.percentage.toFixed(1)}%</span>
                        <span className="text-xs font-medium text-white">{formatKES(cat.total_amount)}</span>
                      </div>
                    </div>
                    <div className="h-1.5 bg-brand-border rounded-full overflow-hidden">
                      <div className="h-full rounded-full transition-all duration-500"
                        style={{ width: `${cat.percentage}%`, background: cat.color }} />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Recurring payments */}
        {recurring_payments.length > 0 && (
          <div className="card p-6">
            <h2 className="text-sm font-semibold text-white mb-5 flex items-center gap-2">
              <Repeat size={13} className="text-brand-blue" />
              Recurring Payments
            </h2>
            <div className="space-y-3">
              {recurring_payments.slice(0, 6).map((rp, i) => {
                const config = CATEGORY_CONFIG[rp.category as keyof typeof CATEGORY_CONFIG] || CATEGORY_CONFIG.other;
                return (
                  <div key={i} className="flex items-center gap-3 p-3 rounded-xl bg-brand-dark/50 border border-brand-border">
                    <span className="text-lg">{config.emoji}</span>
                    <div className="flex-1 min-w-0">
                      <p className="text-xs text-white font-medium truncate">{rp.party}</p>
                      <p className="text-xs text-slate-500 capitalize">{rp.frequency} · {rp.occurrences}×</p>
                    </div>
                    <div className="text-right flex-shrink-0">
                      <p className="text-xs font-semibold text-red-400">{formatKES(rp.amount)}</p>
                      <p className="text-xs text-slate-500">total {formatKES(rp.total_paid)}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Top recipients + senders */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-6">
        {[
          { title: 'Top Recipients (Money Out)', data: top_recipients, color: '#FF6B35', sign: '-' },
          { title: 'Top Senders (Money In)', data: report.top_senders, color: '#00C896', sign: '+' },
        ].map(({ title, data, color, sign }) => data?.length > 0 && (
          <div key={title} className="card overflow-hidden">
            <div className="p-4 border-b border-brand-border">
              <h2 className="text-sm font-semibold text-white">{title}</h2>
            </div>
            <table className="data-table">
              <thead>
                <tr>
                  <th>Party</th>
                  <th className="text-right">Txns</th>
                  <th className="text-right">Amount</th>
                </tr>
              </thead>
              <tbody>
                {data.slice(0, 5).map((r: any, i: number) => (
                  <tr key={i}>
                    <td>
                      <div className="flex items-center gap-2">
                        <div className="w-5 h-5 rounded-full flex items-center justify-center text-xs font-bold text-slate-600 bg-brand-border">
                          {i + 1}
                        </div>
                        <span className="text-xs text-white truncate max-w-[140px]">{r.party}</span>
                      </div>
                    </td>
                    <td className="text-right text-xs text-slate-400">{r.transaction_count}</td>
                    <td className="text-right text-xs font-semibold" style={{ color }}>
                      {sign}{formatKES(r.total_amount)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ))}
      </div>

      {/* Monthly trend */}
      {monthly_summary?.length > 0 && (
        <div className="card p-6">
          <h2 className="text-sm font-semibold text-white mb-5">Monthly Account Activity</h2>
          <div className="overflow-x-auto">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Month</th>
                  <th className="text-right">Transactions</th>
                  <th className="text-right">Money In</th>
                  <th className="text-right">Money Out</th>
                  <th className="text-right">Net</th>
                </tr>
              </thead>
              <tbody>
                {monthly_summary.map((m: any, i: number) => (
                  <tr key={i}>
                    <td className="text-white font-medium">{m.month}</td>
                    <td className="text-right text-slate-400">{m.transaction_count}</td>
                    <td className="text-right text-brand-green font-medium">+{formatKES(m.total_in)}</td>
                    <td className="text-right text-red-400 font-medium">-{formatKES(m.total_out)}</td>
                    <td className={cn('text-right font-bold', m.net >= 0 ? 'text-brand-green' : 'text-red-400')}>
                      {m.net >= 0 ? '+' : ''}{formatKES(m.net)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
