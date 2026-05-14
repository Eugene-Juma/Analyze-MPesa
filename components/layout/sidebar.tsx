'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  LayoutDashboard, Upload, BarChart3, FileText,
  Settings, LogOut, Shield, Bell, ChevronRight,
} from 'lucide-react';
import { useAuth } from '@/components/auth-provider';
import { cn } from '@/lib/utils';

const navItems = [
  { href: '/dashboard', icon: LayoutDashboard, label: 'Dashboard' },
  { href: '/upload', icon: Upload, label: 'Upload Statement' },
  { href: '/statements', icon: FileText, label: 'Statements' },
  { href: '/analytics', icon: BarChart3, label: 'Analytics' },
];

const bottomItems = [
  { href: '/settings', icon: Settings, label: 'Settings' },
];

export function Sidebar() {
  const pathname = usePathname();
  const { user, logout } = useAuth();

  return (
    <aside className="w-64 h-screen bg-brand-surface border-r border-brand-border flex flex-col fixed left-0 top-0 z-40">
      {/* Logo */}
      <div className="p-6 border-b border-brand-border">
        <Link href="/dashboard" className="flex items-center gap-3 group">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-brand-green to-brand-blue flex items-center justify-center text-white font-bold text-lg shadow-lg group-hover:shadow-brand-green/30 transition-shadow">
            M
          </div>
          <div>
            <div className="text-white font-semibold text-sm leading-tight">M-Pesa Analyzer</div>
            <div className="text-brand-muted text-xs">Statement Intelligence</div>
          </div>
        </Link>
      </div>

      {/* Main nav */}
      <nav className="flex-1 p-4 space-y-1 overflow-y-auto">
        <div className="section-title px-3">Navigation</div>
        {navItems.map(({ href, icon: Icon, label }) => {
          const isActive = pathname === href || pathname.startsWith(href + '/');
          return (
            <Link
              key={href}
              href={href}
              className={cn(
                'flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all duration-150 group',
                isActive
                  ? 'bg-brand-green/10 text-brand-green border border-brand-green/20'
                  : 'text-slate-400 hover:text-white hover:bg-white/5'
              )}
            >
              <Icon size={16} className={cn(isActive ? 'text-brand-green' : 'text-slate-500 group-hover:text-slate-300')} />
              <span>{label}</span>
              {isActive && <ChevronRight size={13} className="ml-auto opacity-60" />}
            </Link>
          );
        })}
      </nav>

      {/* Bottom section */}
      <div className="p-4 border-t border-brand-border space-y-1">
        {bottomItems.map(({ href, icon: Icon, label }) => {
          const isActive = pathname === href;
          return (
            <Link key={href} href={href}
              className={cn(
                'flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all duration-150 group',
                isActive ? 'bg-brand-green/10 text-brand-green' : 'text-slate-400 hover:text-white hover:bg-white/5'
              )}
            >
              <Icon size={16} className={cn(isActive ? 'text-brand-green' : 'text-slate-500 group-hover:text-slate-300')} />
              <span>{label}</span>
            </Link>
          );
        })}

        {/* User info */}
        <div className="mt-3 p-3 rounded-xl bg-brand-dark/50 border border-brand-border">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-brand-green/30 to-brand-blue/30 flex items-center justify-center text-brand-green font-bold text-xs border border-brand-green/20">
              {user?.name?.[0]?.toUpperCase() || user?.email?.[0]?.toUpperCase() || 'U'}
            </div>
            <div className="flex-1 min-w-0">
              <div className="text-white text-xs font-medium truncate">{user?.name || 'User'}</div>
              <div className="text-brand-muted text-xs truncate">{user?.email}</div>
            </div>
            <button
              onClick={() => logout()}
              title="Logout"
              className="text-slate-500 hover:text-red-400 transition-colors"
            >
              <LogOut size={14} />
            </button>
          </div>
        </div>
      </div>
    </aside>
  );
}
