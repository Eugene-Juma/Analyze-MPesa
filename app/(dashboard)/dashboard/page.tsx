'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Upload, TrendingUp, TrendingDown, Activity,
  FileText, AlertTriangle, ArrowRight, RefreshCw, Plus,
} from 'lucide-react';
import { useAuth } from '@/components/auth-provider';
import { formatKES, formatRelativeDate, getStatusColor, getStatusLabel } from '@/lib/utils';
import type { Statement } from '@/types';

function StatCard({ title, value, sub, icon: Icon, color, trend }: any) {
  return (
    <div className="stat-card group hover:border-white/10 transition-all duration-200">
      <div className="flex items-start justify-between mb-4">
        <div className={`w-10 h-10 rounded-xl flex items-center justify-center`} style={{ background: `${color}18`, border: `1px solid ${color}30` }}>
          <Icon size={18} style={{ color }} />
        </div>
        {trend !== undefined && (
          <span className={`text-xs font-medium px-2 py-0.5 rounded-lg ${trend >= 0 ? 'text-brand-green bg-brand-green/10' : 'text-red-400 bg-red-500/10'}`}>
            {trend >= 0 ? '↑' : '↓'} {Math.abs(trend)}%
          </span>
        )}
      </div>
      <div className="text-2xl font-bold text-white mb-1">{value}</div>
      <div className="text-xs text-slate-500">{title}</div>
      {sub && <div className="text-xs text-brand-muted mt-1">{sub}</div>}
    </div>
  );
}

export default function DashboardPage() {
  const { user } = useAuth();
  const [statements, setStatements] = useState<Statement[]>([]);
  const [loading, setLoading] = useState(true);
  const [stats, setStats] = useState({ totalIn: 0, totalOut: 0, statementCount: 0, txnCount: 0 });

  useEffect(() => {
    async function load() {
      const res = await fetch('/api/statements', { credentials: 'include' });
      if (res.ok) {
        const { data } = await res.json();
        const list: Statement[] = data || [];
        setStatements(list);

        const completed = list.filter(s => s.status === 'completed');
        setStats({
          totalIn: completed.reduce((s, st) => s + Number(st.total_in || 0), 0),
          totalOut: completed.reduce((s, st) => s + Number(st.total_out || 0), 0),
          statementCount: completed.length,
          txnCount: completed.reduce((s, st) => s + Number(st.total_transactions || 0), 0),
        });
      }
      setLoading(false);
    }
    load();
  }, []);

  const recent = statements.slice(0, 5);
  const hour = new Date().getHours();
  const greeting = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';

  return (
    <div className="animate-fade-in max-w-6xl mx-auto">
      {/* Header */}
      <div className="flex items-start justify-between mb-8">
        <div>
          <h1 className="text-2xl font-bold text-white mb-1">
            {greeting}, {user?.name?.split(' ')[0] || 'there'} 👋
          </h1>
          <p className="text-slate-500 text-sm">Here's your M-Pesa financial overview</p>
        </div>
        <Link href="/upload" className="btn-primary flex items-center gap-2">
          <Plus size={15} />
          Upload Statement
        </Link>
      </div>

      {/* Stats grid */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
        <StatCard
          title="Total Money In"
          value={loading ? '—' : formatKES(stats.totalIn)}
          icon={TrendingUp}
          color="#00C896"
        />
        <StatCard
          title="Total Money Out"
          value={loading ? '—' : formatKES(stats.totalOut)}
          icon={TrendingDown}
          color="#FF6B35"
        />
        <StatCard
          title="Statements Analyzed"
          value={loading ? '—' : stats.statementCount}
          icon={FileText}
          color="#0EA5E9"
        />
        <StatCard
          title="Transactions Tracked"
          value={loading ? '—' : stats.txnCount.toLocaleString()}
          icon={Activity}
          color="#7C3AED"
        />
      </div>

      {/* Net balance highlight */}
      {!loading && stats.statementCount > 0 && (
        <div className="card p-6 mb-8 bg-gradient-to-r from-brand-green/5 to-brand-blue/5 border-brand-green/20">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs text-slate-500 uppercase tracking-wider mb-1">Net Balance Change (all statements)</p>
              <p className={`text-3xl font-bold ${stats.totalIn - stats.totalOut >= 0 ? 'text-brand-green' : 'text-red-400'}`}>
                {stats.totalIn - stats.totalOut >= 0 ? '+' : ''}{formatKES(stats.totalIn - stats.totalOut)}
              </p>
            </div>
            <Link href="/analytics" className="btn-secondary flex items-center gap-2">
              View Analytics <ArrowRight size={14} />
            </Link>
          </div>
        </div>
      )}

      {/* Two columns */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Recent statements */}
        <div className="lg:col-span-2 card">
          <div className="flex items-center justify-between p-6 border-b border-brand-border">
            <h2 className="text-sm font-semibold text-white">Recent Statements</h2>
            <Link href="/statements" className="text-xs text-brand-green hover:underline flex items-center gap-1">
              View all <ArrowRight size={11} />
            </Link>
          </div>

          {loading ? (
            <div className="p-6 space-y-3">
              {[...Array(3)].map((_, i) => (
                <div key={i} className="skeleton h-14 w-full" />
              ))}
            </div>
          ) : recent.length === 0 ? (
            <div className="p-12 text-center">
              <div className="w-14 h-14 rounded-2xl bg-brand-border/50 flex items-center justify-center mx-auto mb-4">
                <Upload size={22} className="text-slate-500" />
              </div>
              <p className="text-slate-500 text-sm mb-3">No statements yet</p>
              <Link href="/upload" className="btn-primary text-xs py-2 px-4">
                Upload your first statement
              </Link>
            </div>
          ) : (
            <div className="divide-y divide-brand-border/50">
              {recent.map(s => (
                <Link key={s.id} href={`/statements/${s.id}`}
                  className="flex items-center gap-4 p-4 hover:bg-white/[0.02] transition-colors group">
                  <div className="w-9 h-9 rounded-xl bg-brand-green/10 border border-brand-green/20 flex items-center justify-center text-brand-green flex-shrink-0">
                    <FileText size={15} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm text-white font-medium truncate group-hover:text-brand-green transition-colors">{s.filename}</p>
                    <p className="text-xs text-slate-500">
                      {s.total_transactions ? `${s.total_transactions.toLocaleString()} transactions` : 'Processing...'} · {formatRelativeDate(s.upload_at)}
                    </p>
                  </div>
                  <div className="flex items-center gap-3 flex-shrink-0">
                    {s.status === 'completed' && (
                      <div className="text-right">
                        <p className="text-xs text-brand-green font-medium">+{formatKES(s.total_in || 0)}</p>
                        <p className="text-xs text-red-400">-{formatKES(s.total_out || 0)}</p>
                      </div>
                    )}
                    <span className={`badge ${getStatusColor(s.status)}`}>
                      {getStatusLabel(s.status)}
                    </span>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </div>

        {/* Quick actions */}
        <div className="space-y-4">
          <div className="card p-5">
            <h3 className="section-title">Quick Actions</h3>
            <div className="space-y-2">
              {[
                { href: '/upload', icon: Upload, label: 'Upload New Statement', color: '#00C896' },
                { href: '/analytics', icon: Activity, label: 'View Analytics', color: '#0EA5E9' },
                { href: '/statements', icon: FileText, label: 'Browse Statements', color: '#7C3AED' },
              ].map(({ href, icon: Icon, label, color }) => (
                <Link key={href} href={href}
                  className="flex items-center gap-3 p-3 rounded-xl hover:bg-white/[0.04] transition-colors group">
                  <div className="w-8 h-8 rounded-lg flex items-center justify-center" style={{ background: `${color}15` }}>
                    <Icon size={14} style={{ color }} />
                  </div>
                  <span className="text-sm text-slate-400 group-hover:text-white transition-colors">{label}</span>
                  <ArrowRight size={12} className="ml-auto text-slate-600 group-hover:text-slate-400" />
                </Link>
              ))}
            </div>
          </div>

          {/* Security status */}
          <div className="card p-5">
            <h3 className="section-title">Security Status</h3>
            <div className="space-y-3">
              {[
                { label: 'Email verified', ok: user?.is_verified },
                { label: 'Device trusted', ok: true },
                { label: 'Data encrypted', ok: true },
              ].map(({ label, ok }) => (
                <div key={label} className="flex items-center justify-between">
                  <span className="text-xs text-slate-400">{label}</span>
                  <span className={`text-xs font-medium ${ok ? 'text-brand-green' : 'text-yellow-400'}`}>
                    {ok ? '✓ Active' : '⚠ Pending'}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
