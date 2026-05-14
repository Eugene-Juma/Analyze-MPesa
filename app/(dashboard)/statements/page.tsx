'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { FileText, Upload, Search, Trash2, Shield, ArrowRight, Calendar, Activity } from 'lucide-react';
import toast from 'react-hot-toast';
import { formatKES, formatRelativeDate, formatDateShort, getStatusColor, getStatusLabel } from '@/lib/utils';
import type { Statement } from '@/types';

export default function StatementsPage() {
  const [statements, setStatements] = useState<Statement[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');

  useEffect(() => {
    async function load() {
      const res = await fetch('/api/statements', { credentials: 'include' });
      if (res.ok) {
        const { data } = await res.json();
        setStatements(data || []);
      }
      setLoading(false);
    }
    load();
  }, []);

  const filtered = statements.filter(s =>
    !search || s.filename.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="animate-fade-in max-w-5xl mx-auto">
      <div className="flex items-center justify-between mb-8">
        <div>
          <h1 className="text-2xl font-bold text-white mb-1">Statements</h1>
          <p className="text-slate-500 text-sm">{statements.length} statement{statements.length !== 1 ? 's' : ''} uploaded</p>
        </div>
        <Link href="/upload" className="btn-primary flex items-center gap-2">
          <Upload size={14} />
          Upload New
        </Link>
      </div>

      {/* Search */}
      {statements.length > 0 && (
        <div className="relative mb-6">
          <Search size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500" />
          <input
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Search statements..."
            className="input pl-9 text-sm"
          />
        </div>
      )}

      {loading ? (
        <div className="space-y-3">
          {[...Array(4)].map((_, i) => <div key={i} className="skeleton h-24 rounded-2xl" />)}
        </div>
      ) : filtered.length === 0 ? (
        <div className="card p-16 text-center">
          <FileText size={40} className="text-slate-500 mx-auto mb-4" />
          <p className="text-white font-semibold mb-2">
            {search ? 'No statements match your search' : 'No statements yet'}
          </p>
          <p className="text-slate-500 text-sm mb-6">
            {search ? 'Try a different search term.' : 'Upload your first M-Pesa statement to get started.'}
          </p>
          {!search && <Link href="/upload" className="btn-primary">Upload Statement</Link>}
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map(s => (
            <div key={s.id} className="card-hover p-5 flex items-center gap-5">
              {/* Icon */}
              <div className={`w-11 h-11 rounded-xl flex items-center justify-center flex-shrink-0 ${
                s.status === 'completed' ? 'bg-brand-green/10 border border-brand-green/20' :
                s.status === 'failed' ? 'bg-red-500/10 border border-red-500/20' :
                'bg-brand-blue/10 border border-brand-blue/20'
              }`}>
                <FileText size={18} className={
                  s.status === 'completed' ? 'text-brand-green' :
                  s.status === 'failed' ? 'text-red-400' : 'text-brand-blue'
                } />
              </div>

              {/* Info */}
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 mb-1">
                  <p className="text-white font-medium text-sm truncate">{s.filename}</p>
                  <span className={`badge ${getStatusColor(s.status)} flex-shrink-0`}>
                    {getStatusLabel(s.status)}
                  </span>
                </div>
                <div className="flex items-center gap-4 text-xs text-slate-500">
                  {s.period_start && (
                    <span className="flex items-center gap-1">
                      <Calendar size={11} />
                      {formatDateShort(s.period_start)} – {s.period_end ? formatDateShort(s.period_end) : '?'}
                    </span>
                  )}
                  {s.total_transactions > 0 && (
                    <span className="flex items-center gap-1">
                      <Activity size={11} />
                      {s.total_transactions.toLocaleString()} transactions
                    </span>
                  )}
                  <span>{formatRelativeDate(s.upload_at)}</span>
                </div>
              </div>

              {/* Financials */}
              {s.status === 'completed' && (
                <div className="text-right flex-shrink-0 hidden sm:block">
                  <p className="text-xs text-brand-green font-medium">+{formatKES(s.total_in || 0)}</p>
                  <p className="text-xs text-red-400">-{formatKES(s.total_out || 0)}</p>
                </div>
              )}

              {/* Actions */}
              <div className="flex items-center gap-2 flex-shrink-0">
                {s.status === 'completed' && (
                  <Link href={`/audit/${s.id}`}
                    className="p-2 rounded-lg text-slate-500 hover:text-brand-green hover:bg-brand-green/5 transition-colors"
                    title="View Audit">
                    <Shield size={15} />
                  </Link>
                )}
                <Link href={`/statements/${s.id}`}
                  className="btn-secondary flex items-center gap-1.5 text-xs py-1.5 px-3">
                  View <ArrowRight size={12} />
                </Link>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
