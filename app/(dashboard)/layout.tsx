import { AuthProvider } from '@/components/auth-provider';
import { Sidebar } from '@/components/layout/sidebar';

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  return (
    <AuthProvider>
      <div className="flex h-screen overflow-hidden bg-brand-dark">
        <Sidebar />
        <main className="flex-1 ml-64 overflow-y-auto">
          <div className="min-h-screen p-8">
            {children}
          </div>
        </main>
      </div>
    </AuthProvider>
  );
}
