import { AuthProvider } from '@/components/auth-provider';

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <AuthProvider>
      <div className="min-h-screen bg-brand-dark bg-grid-pattern bg-grid flex items-center justify-center p-4">
        {/* Glow orbs */}
        <div className="fixed top-0 left-1/4 w-96 h-96 bg-brand-green/5 rounded-full blur-3xl pointer-events-none" />
        <div className="fixed bottom-0 right-1/4 w-96 h-96 bg-brand-blue/5 rounded-full blur-3xl pointer-events-none" />
        {children}
      </div>
    </AuthProvider>
  );
}
