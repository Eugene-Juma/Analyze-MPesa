'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Eye, EyeOff, AlertCircle, UserPlus, CheckCircle2 } from 'lucide-react';
import { useAuth } from '@/components/auth-provider';

export default function RegisterPage() {
  const router = useRouter();
  const { register } = useAuth();
  const [form, setForm] = useState({ name: '', email: '', phone: '', password: '', confirm: '' });
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);

  const set = (k: string) => (e: React.ChangeEvent<HTMLInputElement>) => {
    setForm(f => ({ ...f, [k]: e.target.value }));
    setError('');
  };

  const passwordStrength = () => {
    const p = form.password;
    if (!p) return 0;
    let score = 0;
    if (p.length >= 8) score++;
    if (/[A-Z]/.test(p)) score++;
    if (/[0-9]/.test(p)) score++;
    if (/[^A-Za-z0-9]/.test(p)) score++;
    return score;
  };

  const strength = passwordStrength();
  const strengthColors = ['', '#FF6B35', '#F59E0B', '#0EA5E9', '#00C896'];
  const strengthLabels = ['', 'Weak', 'Fair', 'Good', 'Strong'];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (form.password !== form.confirm) { setError('Passwords do not match'); return; }
    if (form.password.length < 8) { setError('Password must be at least 8 characters'); return; }
    setLoading(true);

    const result = await register({
      email: form.email,
      password: form.password,
      name: form.name,
      phone: form.phone || undefined,
    });

    if (result.success) {
      setDone(true);
    } else {
      setError(result.error || 'Registration failed');
    }
    setLoading(false);
  };

  if (done) {
    return (
      <div className="w-full max-w-md animate-slide-up text-center">
        <div className="w-16 h-16 rounded-2xl bg-brand-green/10 border border-brand-green/20 flex items-center justify-center mx-auto mb-6">
          <CheckCircle2 size={30} className="text-brand-green" />
        </div>
        <h2 className="text-xl font-bold text-white mb-2">Check your email</h2>
        <p className="text-slate-500 text-sm mb-6">
          We've sent a verification link to <strong className="text-white">{form.email}</strong>.
          Click the link to activate your account.
        </p>
        <Link href="/login" className="btn-primary inline-flex">Go to Login</Link>
      </div>
    );
  }

  return (
    <div className="w-full max-w-md animate-slide-up">
      <div className="text-center mb-8">
        <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-brand-green to-brand-blue flex items-center justify-center text-white font-bold text-2xl mx-auto mb-4 shadow-lg shadow-brand-green/20">
          M
        </div>
        <h1 className="text-2xl font-bold text-white mb-1">Create your account</h1>
        <p className="text-slate-500 text-sm">Start analyzing your M-Pesa statements</p>
      </div>

      <div className="card p-8">
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="label">Full Name</label>
            <input type="text" value={form.name} onChange={set('name')} className="input" placeholder="John Doe" required />
          </div>
          <div>
            <label className="label">Email Address</label>
            <input type="email" value={form.email} onChange={set('email')} className="input" placeholder="you@example.com" required />
          </div>
          <div>
            <label className="label">Phone Number <span className="text-slate-600">(optional, for SMS alerts)</span></label>
            <input type="tel" value={form.phone} onChange={set('phone')} className="input" placeholder="0712345678" />
          </div>
          <div>
            <label className="label">Password</label>
            <div className="relative">
              <input
                type={showPassword ? 'text' : 'password'}
                value={form.password}
                onChange={set('password')}
                className="input pr-10"
                placeholder="Min. 8 characters"
                required
              />
              <button type="button" onClick={() => setShowPassword(v => !v)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-white transition-colors">
                {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
              </button>
            </div>
            {form.password && (
              <div className="mt-2 flex items-center gap-2">
                <div className="flex-1 h-1 bg-brand-border rounded-full overflow-hidden">
                  <div className="h-full rounded-full transition-all duration-300"
                    style={{ width: `${strength * 25}%`, background: strengthColors[strength] }} />
                </div>
                <span className="text-xs" style={{ color: strengthColors[strength] }}>{strengthLabels[strength]}</span>
              </div>
            )}
          </div>
          <div>
            <label className="label">Confirm Password</label>
            <input
              type="password"
              value={form.confirm}
              onChange={set('confirm')}
              className="input"
              placeholder="Repeat your password"
              required
            />
          </div>

          {error && (
            <div className="flex items-center gap-2 text-red-400 text-sm bg-red-500/10 border border-red-500/20 rounded-xl px-4 py-3">
              <AlertCircle size={14} className="flex-shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="btn-primary w-full flex items-center justify-center gap-2 py-3 mt-2 disabled:opacity-50"
          >
            {loading ? (
              <><div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />Creating account...</>
            ) : (
              <><UserPlus size={15} />Create Account</>
            )}
          </button>
        </form>
      </div>

      <p className="text-center text-sm text-slate-500 mt-6">
        Already have an account?{' '}
        <Link href="/login" className="text-brand-green hover:underline font-medium">Sign in</Link>
      </p>
    </div>
  );
}
