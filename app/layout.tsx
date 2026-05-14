import type { Metadata } from 'next';
import './globals.css';
import { Toaster } from 'react-hot-toast';

export const metadata: Metadata = {
  title: {
    default: 'M-Pesa Analyzer — Smart Statement Analysis',
    template: '%s · M-Pesa Analyzer',
  },
  description: 'Securely analyze your M-Pesa statements. Get detailed spending insights, audit reports, and financial summaries.',
  keywords: ['mpesa', 'statement', 'analysis', 'kenya', 'finance', 'safaricom'],
  authors: [{ name: 'M-Pesa Analyzer' }],
  robots: { index: false, follow: false },
  icons: {
    icon: '/favicon.ico',
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="dark">
      <head>
        <meta name="theme-color" content="#0A0A0F" />
        <meta name="color-scheme" content="dark" />
      </head>
      <body className="bg-brand-dark text-brand-text font-sans antialiased">
        {children}
        <Toaster
          position="top-right"
          toastOptions={{
            duration: 4000,
            style: {
              background: '#0d0d1a',
              color: '#E2E8F0',
              border: '1px solid #1a1a2e',
              borderRadius: '12px',
              fontSize: '13px',
              padding: '12px 16px',
            },
            success: {
              iconTheme: { primary: '#00C896', secondary: '#0A0A0F' },
            },
            error: {
              iconTheme: { primary: '#FF6B35', secondary: '#0A0A0F' },
            },
          }}
        />
      </body>
    </html>
  );
}
