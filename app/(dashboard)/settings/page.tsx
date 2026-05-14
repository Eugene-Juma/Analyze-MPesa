'use client';

import { useEffect, useState } from 'react';
import { User, Bell, Shield, Smartphone, LogOut, Trash2, Save, Eye, EyeOff } from 'lucide-react';
import toast from 'react-hot-toast';
import { useAuth } from '@/components/auth-provider';
import { formatRelativeDate, cn } from '@/lib/utils';

type Tab = 'profile' | 'notifications' | 'devices' | 'security';

export default function SettingsPage() {
  const { user, refreshUser } = useAuth();
  const [tab, setTab] = useState<Tab>('profile');
  const [saving, setSaving] = useState(false);
  const [devices, setDevices] = useState<any[]>([]);
  const [notifications, setNotifications] = useState<any[]>([]);

  // Profile form state
  const [name, setName] = useState(user?.name || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [notifyEmail, setNotifyEmail] = useState(user?.notify_email ?? true);
  const [notifySms, setNotifySms] = useState(user?.notify_sms ?? false);
  const [threshold, setThreshold] = useState(user?.large_txn_threshold || 10000);

  useEffect(() => {
    if (user) {
      setName(user.name || '');
      setPhone(user.phone || '');
      setNotifyEmail(user.notify_email);
      setNotifySms(user.notify_sms);
      setThreshold(user.large_txn_threshold || 10000);
    }
  }, [user]);

  useEffect(() => {
    if (tab === 'devices') loadDevices();
    if (tab === 'notifications') loadNotifications();
  }, [tab]);

  const loadDevices = async () => {
    const res = await fetch('/api/user/devices', { credentials: 'include' });
    if (res.ok) {
      const { data } = await res.json();
      setDevices(data || []);
    }
  };

  const loadNotifications = async () => {
    // Query notifications from supabase realtime
    const res = await fetch('/api/user/notifications', { credentials: 'include' });
    if (res.ok) {
      const { data } = await res.json();
      setNotifications(data || []);
    }
  };

  const saveProfile = async () => {
    setSaving(true);
    const res = await fetch('/api/auth/me', {
      method: 'PATCH',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, phone }),
    });
    if (res.ok) {
      await refreshUser();
      toast.success('Profile updated');
    } else {
      toast.error('Failed to save profile');
    }
    setSaving(false);
  };

  const saveNotifications = async () => {
    setSaving(true);
    const res = await fetch('/api/auth/me', {
      method: 'PATCH',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ notify_email: notifyEmail, notify_sms: notifySms, large_txn_threshold: threshold }),
    });
    if (res.ok) {
      await refreshUser();
      toast.success('Notification preferences saved');
    } else {
      toast.error('Failed to save preferences');
    }
    setSaving(false);
  };

  const removeDevice = async (deviceId: string) => {
    if (!confirm('Remove this device? It will need to re-verify on next login.')) return;
    const res = await fetch(`/api/user/devices?id=${deviceId}`, {
      method: 'DELETE',
      credentials: 'include',
    });
    if (res.ok) {
      toast.success('Device removed');
      loadDevices();
    } else {
      toast.error('Failed to remove device');
    }
  };

  const tabs: { id: Tab; label: string; icon: any }[] = [
    { id: 'profile', label: 'Profile', icon: User },
    { id: 'notifications', label: 'Notifications', icon: Bell },
    { id: 'devices', label: 'Trusted Devices', icon: Smartphone },
    { id: 'security', label: 'Security', icon: Shield },
  ];

  return (
    <div className="animate-fade-in max-w-4xl mx-auto">
      <div className="mb-8">
        <h1 className="text-2xl font-bold text-white mb-1">Settings</h1>
        <p className="text-slate-500 text-sm">Manage your account, notifications, and security preferences</p>
      </div>

      <div className="flex gap-6">
        {/* Sidebar tabs */}
        <div className="w-48 flex-shrink-0">
          <nav className="space-y-1">
            {tabs.map(({ id, label, icon: Icon }) => (
              <button key={id} onClick={() => setTab(id)}
                className={cn(
                  'w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all text-left',
                  tab === id
                    ? 'bg-brand-green/10 text-brand-green border border-brand-green/20'
                    : 'text-slate-400 hover:text-white hover:bg-white/5'
                )}>
                <Icon size={15} />
                {label}
              </button>
            ))}
          </nav>
        </div>

        {/* Content */}
        <div className="flex-1 min-w-0">
          {/* PROFILE */}
          {tab === 'profile' && (
            <div className="card p-6 space-y-5">
              <h2 className="text-sm font-semibold text-white border-b border-brand-border pb-4">Profile Information</h2>

              <div>
                <label className="label">Email Address</label>
                <input value={user?.email || ''} disabled className="input opacity-50 cursor-not-allowed" />
                <p className="text-xs text-slate-500 mt-1">Email cannot be changed once set</p>
              </div>
              <div>
                <label className="label">Full Name</label>
                <input value={name} onChange={e => setName(e.target.value)} className="input" placeholder="Your name" />
              </div>
              <div>
                <label className="label">Phone Number</label>
                <input value={phone} onChange={e => setPhone(e.target.value)} className="input"
                  placeholder="e.g. 0712345678 (for SMS alerts)" />
                <p className="text-xs text-slate-500 mt-1">Used for SMS security alerts and notifications</p>
              </div>

              <div className="pt-2">
                <button onClick={saveProfile} disabled={saving}
                  className="btn-primary flex items-center gap-2 disabled:opacity-50">
                  <Save size={14} />
                  {saving ? 'Saving...' : 'Save Profile'}
                </button>
              </div>
            </div>
          )}

          {/* NOTIFICATIONS */}
          {tab === 'notifications' && (
            <div className="card p-6 space-y-6">
              <h2 className="text-sm font-semibold text-white border-b border-brand-border pb-4">Notification Preferences</h2>

              {/* Email toggle */}
              <div className="flex items-start justify-between gap-4">
                <div>
                  <p className="text-sm text-white font-medium">Email Notifications</p>
                  <p className="text-xs text-slate-500 mt-0.5">Statement processed, anomaly alerts, weekly digest</p>
                </div>
                <button onClick={() => setNotifyEmail(v => !v)}
                  className={cn('w-12 h-6 rounded-full transition-all flex-shrink-0 relative',
                    notifyEmail ? 'bg-brand-green' : 'bg-brand-border')}>
                  <div className={cn('w-5 h-5 rounded-full bg-white shadow absolute top-0.5 transition-all',
                    notifyEmail ? 'left-6' : 'left-0.5')} />
                </button>
              </div>

              {/* SMS toggle */}
              <div className="flex items-start justify-between gap-4">
                <div>
                  <p className="text-sm text-white font-medium">SMS Notifications</p>
                  <p className="text-xs text-slate-500 mt-0.5">Security alerts, processing complete, anomalies</p>
                  {!user?.phone && <p className="text-xs text-yellow-400 mt-1">⚠ Add a phone number in Profile first</p>}
                </div>
                <button onClick={() => user?.phone && setNotifySms(v => !v)}
                  className={cn('w-12 h-6 rounded-full transition-all flex-shrink-0 relative',
                    notifySms ? 'bg-brand-green' : 'bg-brand-border',
                    !user?.phone && 'opacity-40 cursor-not-allowed')}>
                  <div className={cn('w-5 h-5 rounded-full bg-white shadow absolute top-0.5 transition-all',
                    notifySms ? 'left-6' : 'left-0.5')} />
                </button>
              </div>

              {/* Threshold */}
              <div>
                <label className="label">Large Transaction Alert Threshold</label>
                <div className="relative">
                  <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500 text-sm">KES</span>
                  <input
                    type="number"
                    value={threshold}
                    onChange={e => setThreshold(Number(e.target.value))}
                    className="input pl-12"
                    min={1000}
                    step={1000}
                  />
                </div>
                <p className="text-xs text-slate-500 mt-1">Get alerted when any transaction exceeds this amount</p>
              </div>

              <div className="pt-2">
                <button onClick={saveNotifications} disabled={saving}
                  className="btn-primary flex items-center gap-2 disabled:opacity-50">
                  <Save size={14} />
                  {saving ? 'Saving...' : 'Save Preferences'}
                </button>
              </div>
            </div>
          )}

          {/* DEVICES */}
          {tab === 'devices' && (
            <div className="card overflow-hidden">
              <div className="p-6 border-b border-brand-border">
                <h2 className="text-sm font-semibold text-white">Trusted Devices</h2>
                <p className="text-xs text-slate-500 mt-1">These devices have been used to access your account</p>
              </div>
              {devices.length === 0 ? (
                <div className="p-10 text-center text-slate-500 text-sm">No devices found</div>
              ) : (
                <div className="divide-y divide-brand-border/50">
                  {devices.map(d => (
                    <div key={d.id} className="flex items-center gap-4 p-4">
                      <div className="w-10 h-10 rounded-xl bg-brand-surface border border-brand-border flex items-center justify-center text-slate-400">
                        <Smartphone size={18} />
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm text-white font-medium">{d.label}</p>
                        <p className="text-xs text-slate-500">
                          {d.ip_address && `${d.ip_address} · `}
                          Last seen {formatRelativeDate(d.last_seen_at)}
                        </p>
                      </div>
                      <div className="flex items-center gap-3">
                        {d.is_trusted && <span className="badge badge-green text-xs">Trusted</span>}
                        <button onClick={() => removeDevice(d.id)}
                          className="p-1.5 text-slate-500 hover:text-red-400 transition-colors rounded-lg hover:bg-red-500/5">
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* SECURITY */}
          {tab === 'security' && (
            <div className="space-y-4">
              <div className="card p-6">
                <h2 className="text-sm font-semibold text-white mb-5 border-b border-brand-border pb-4">Security Overview</h2>
                <div className="space-y-0">
                  {[
                    { label: 'Account Email', value: user?.email || '—', status: 'info' },
                    { label: 'Email Verified', value: user?.is_verified ? 'Verified ✓' : 'Not verified', status: user?.is_verified ? 'good' : 'warn' },
                    { label: 'Data Encryption', value: 'AES-256-GCM at rest', status: 'good' },
                    { label: 'Transport Security', value: 'TLS 1.3 (HTTPS)', status: 'good' },
                    { label: 'Device Binding', value: '1 device per session', status: 'good' },
                    { label: 'Session Tokens', value: '15-min access + 7-day refresh', status: 'info' },
                    { label: 'PDF Retention', value: '90 days (then auto-deleted)', status: 'info' },
                    { label: 'Transaction Data', value: 'Retained for 2 years', status: 'info' },
                  ].map(({ label, value, status }) => (
                    <div key={label} className="flex items-center justify-between py-3 border-b border-brand-border/50 last:border-b-0">
                      <span className="text-xs text-slate-500">{label}</span>
                      <span className={cn('text-xs font-medium',
                        status === 'good' ? 'text-brand-green' :
                        status === 'warn' ? 'text-yellow-400' : 'text-slate-400'
                      )}>{value}</span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="card p-6 border-red-500/20">
                <h3 className="text-sm font-semibold text-red-400 mb-3">Danger Zone</h3>
                <p className="text-xs text-slate-500 mb-4">
                  Deleting your account will permanently remove all your statements, transactions, and audit reports. This cannot be undone.
                </p>
                <button className="btn-danger text-xs flex items-center gap-2">
                  <Trash2 size={13} />
                  Delete My Account
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
