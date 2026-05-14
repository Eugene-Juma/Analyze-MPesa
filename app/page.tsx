import Link from 'next/link';
import { Shield, BarChart3, Bell, Upload, Lock, Zap, CheckCircle2, ArrowRight } from 'lucide-react';

export default function LandingPage() {
  const features = [
    { icon: Upload, title: 'Secure Upload', desc: 'Upload password-protected M-Pesa PDFs. Decrypted in-memory, never stored as plaintext.', color: '#00C896' },
    { icon: BarChart3, title: 'Rich Analytics', desc: 'Cash flow charts, spending breakdowns by category, top recipients, and monthly trends.', color: '#0EA5E9' },
    { icon: Shield, title: 'Account Auditing', desc: 'Detect anomalies, duplicate transactions, large movements, and balance discrepancies.', color: '#7C3AED' },
    { icon: Bell, title: 'Smart Alerts', desc: 'Email and SMS notifications for new devices, completed processing, and flagged anomalies.', color: '#FF6B35' },
    { icon: Lock, title: 'Military-Grade Security', desc: 'AES-256-GCM encryption at rest, device binding, and row-level database isolation.', color: '#F59E0B' },
    { icon: Zap, title: 'Instant Insights', desc: 'Auto-categorization into 14 spending categories. Recurring payment detection.', color: '#EC4899' },
  ];

  return (
    <div className="min-h-screen bg-brand-dark overflow-x-hidden">
      {/* Background effects */}
      <div className="fixed inset-0 bg-grid-pattern bg-grid opacity-30 pointer-events-none" />
      <div className="fixed top-0 left-1/2 -translate-x-1/2 w-[800px] h-[500px] bg-brand-green/4 rounded-full blur-3xl pointer-events-none" />

      {/* Nav */}
      <nav className="relative border-b border-brand-border/50 backdrop-blur-sm bg-brand-dark/80 sticky top-0 z-50">
        <div className="max-w-5xl mx-auto px-6 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-brand-green to-brand-blue flex items-center justify-center text-white font-bold shadow-lg">
              M
            </div>
            <span className="font-semibold text-white">M-Pesa Analyzer</span>
          </div>
          <div className="flex items-center gap-3">
            <Link href="/login" className="btn-secondary text-xs py-2 px-4">Sign In</Link>
            <Link href="/register" className="btn-primary text-xs py-2 px-4">Get Started</Link>
          </div>
        </div>
      </nav>

      {/* Hero */}
      <section className="relative max-w-5xl mx-auto px-6 pt-20 pb-24 text-center">
        <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full border border-brand-green/30 bg-brand-green/5 text-brand-green text-xs font-medium mb-8">
          <span className="w-1.5 h-1.5 rounded-full bg-brand-green animate-pulse" />
          Secure · Kenya-Native · Real-time
        </div>

        <h1 className="text-5xl font-bold text-white mb-6 leading-tight">
          Understand your{' '}
          <span className="bg-gradient-to-r from-brand-green to-brand-blue bg-clip-text text-transparent">
            M-Pesa money
          </span>
        </h1>

        <p className="text-slate-400 text-lg max-w-2xl mx-auto mb-10 leading-relaxed">
          Upload your Safaricom M-Pesa statement and get instant insights — spending breakdowns,
          audit reports, anomaly detection, and automated email + SMS alerts.
        </p>

        <div className="flex items-center justify-center gap-4 flex-wrap">
          <Link href="/register" className="btn-primary flex items-center gap-2 px-8 py-3 text-base">
            Start for Free <ArrowRight size={16} />
          </Link>
          <Link href="/login" className="btn-secondary flex items-center gap-2 px-8 py-3 text-base">
            Sign In
          </Link>
        </div>

        <p className="text-slate-600 text-xs mt-6">No credit card required · Free tier available · Data encrypted</p>
      </section>

      {/* Features */}
      <section className="relative max-w-5xl mx-auto px-6 pb-24">
        <h2 className="text-2xl font-bold text-white text-center mb-3">Everything you need</h2>
        <p className="text-slate-500 text-center mb-12 text-sm">Built specifically for M-Pesa users in Kenya</p>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {features.map(({ icon: Icon, title, desc, color }) => (
            <div key={title} className="card-hover p-6 group">
              <div className="w-10 h-10 rounded-xl flex items-center justify-center mb-4" style={{ background: `${color}15`, border: `1px solid ${color}30` }}>
                <Icon size={18} style={{ color }} />
              </div>
              <h3 className="text-white font-semibold mb-2 text-sm">{title}</h3>
              <p className="text-slate-500 text-xs leading-relaxed">{desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* How it works */}
      <section className="relative max-w-4xl mx-auto px-6 pb-24">
        <h2 className="text-2xl font-bold text-white text-center mb-12">How it works</h2>
        <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
          {[
            { step: 1, title: 'Create Account', desc: 'Sign up with email. Device-bound security from the start.', color: '#00C896' },
            { step: 2, title: 'Upload PDF', desc: 'Drag and drop your M-Pesa PDF and enter your 6-digit Safaricom password.', color: '#0EA5E9' },
            { step: 3, title: 'Auto Analysis', desc: 'We extract, categorize, and audit all your transactions automatically.', color: '#7C3AED' },
            { step: 4, title: 'Get Insights', desc: 'View charts, audit reports, and receive email/SMS notifications.', color: '#FF6B35' },
          ].map(({ step, title, desc, color }) => (
            <div key={step} className="text-center relative">
              <div className="w-12 h-12 rounded-full flex items-center justify-center text-lg font-bold mx-auto mb-4 border-2"
                style={{ borderColor: color, color, background: `${color}10` }}>
                {step}
              </div>
              <h3 className="text-white font-semibold text-sm mb-2">{title}</h3>
              <p className="text-slate-500 text-xs leading-relaxed">{desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* CTA */}
      <section className="relative max-w-3xl mx-auto px-6 pb-24 text-center">
        <div className="card p-10 glow-green bg-gradient-to-br from-brand-green/5 to-transparent border-brand-green/20">
          <h2 className="text-2xl font-bold text-white mb-3">Ready to understand your finances?</h2>
          <p className="text-slate-500 text-sm mb-8">Join users who trust M-Pesa Analyzer for financial clarity. Free to get started.</p>
          <Link href="/register" className="btn-primary inline-flex items-center gap-2 px-8 py-3">
            Get Started Free <ArrowRight size={16} />
          </Link>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-brand-border/50 py-8 text-center">
        <p className="text-slate-600 text-xs">
          © {new Date().getFullYear()} M-Pesa Analyzer · Built for Kenya · All data encrypted
        </p>
      </footer>
    </div>
  );
}
