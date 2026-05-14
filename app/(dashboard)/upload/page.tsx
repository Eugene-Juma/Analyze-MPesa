'use client';

import { useState, useCallback, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useDropzone } from 'react-dropzone';
import toast from 'react-hot-toast';
import { Upload, FileText, Lock, CheckCircle2, AlertCircle, Loader2, X, ShieldCheck } from 'lucide-react';
import { cn } from '@/lib/utils';

type UploadStep = 'select' | 'password' | 'uploading' | 'processing' | 'done' | 'error';

export default function UploadPage() {
  const router = useRouter();
  const [step, setStep] = useState<UploadStep>('select');
  const [file, setFile] = useState<File | null>(null);
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [statementId, setStatementId] = useState<string | null>(null);
  const [progress, setProgress] = useState(0);

  const onDrop = useCallback((accepted: File[]) => {
    const f = accepted[0];
    if (!f) return;
    if (f.type !== 'application/pdf') {
      setError('Please upload a PDF file');
      return;
    }
    if (f.size > 10 * 1024 * 1024) {
      setError('File must be under 10MB');
      return;
    }
    setFile(f);
    setError('');
    setStep('password');
  }, []);

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    accept: { 'application/pdf': ['.pdf'] },
    maxFiles: 1,
    maxSize: 10 * 1024 * 1024,
  });

  const handleSubmit = async () => {
    if (!file || !password) return;
    if (!/^\d{6}$/.test(password)) {
      setError('Password must be exactly 6 digits');
      return;
    }

    setStep('uploading');
    setError('');

    try {
      const formData = new FormData();
      formData.append('file', file);
      formData.append('password', password);

      // Simulate progress during upload
      const progressInterval = setInterval(() => {
        setProgress(p => Math.min(p + 8, 75));
      }, 200);

      const res = await fetch('/api/statements', {
        method: 'POST',
        credentials: 'include',
        body: formData,
      });

      clearInterval(progressInterval);
      setProgress(85);

      const data = await res.json();

      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Upload failed');
      }

      setStatementId(data.data.statementId);
      setStep('processing');
      setProgress(90);

    } catch (err: any) {
      setStep('error');
      setError(err.message || 'Upload failed');
    }
  };

  // Poll for processing completion
  useEffect(() => {
    if (step !== 'processing' || !statementId) return;

    const poll = setInterval(async () => {
      try {
        const res = await fetch(`/api/statements/${statementId}/process`, { credentials: 'include' });
        const { data } = await res.json();

        if (data?.status === 'completed') {
          clearInterval(poll);
          setProgress(100);
          setStep('done');
          toast.success('Statement processed successfully!');
        } else if (data?.status === 'failed') {
          clearInterval(poll);
          setStep('error');
          setError(data.error_message || 'Processing failed');
        } else {
          setProgress(p => Math.min(p + 2, 97));
        }
      } catch {
        // Keep polling
      }
    }, 2000);

    return () => clearInterval(poll);
  }, [step, statementId]);

  const reset = () => {
    setStep('select');
    setFile(null);
    setPassword('');
    setError('');
    setStatementId(null);
    setProgress(0);
  };

  return (
    <div className="animate-fade-in max-w-2xl mx-auto">
      <div className="mb-8">
        <h1 className="text-2xl font-bold text-white mb-2">Upload M-Pesa Statement</h1>
        <p className="text-slate-500 text-sm">Upload your Safaricom M-Pesa PDF statement to get detailed analysis</p>
      </div>

      {/* Step indicator */}
      <div className="flex items-center gap-2 mb-8">
        {[
          { label: 'Select File', s: 'select' },
          { label: 'Enter Password', s: 'password' },
          { label: 'Processing', s: 'processing' },
          { label: 'Complete', s: 'done' },
        ].map(({ label, s }, i) => {
          const steps = ['select', 'password', 'uploading', 'processing', 'done'];
          const currentIdx = steps.indexOf(step);
          const thisIdx = steps.indexOf(s);
          const isDone = currentIdx > thisIdx;
          const isActive = s === step || (s === 'processing' && step === 'uploading');

          return (
            <div key={s} className="flex items-center gap-2 flex-1">
              <div className={cn(
                'w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold flex-shrink-0 transition-all',
                isDone ? 'bg-brand-green text-black' : isActive ? 'bg-brand-green/20 text-brand-green border border-brand-green' : 'bg-brand-border text-brand-muted'
              )}>
                {isDone ? '✓' : i + 1}
              </div>
              <span className={cn('text-xs flex-1', isActive ? 'text-white' : isDone ? 'text-brand-green' : 'text-brand-muted')}>
                {label}
              </span>
              {i < 3 && <div className={cn('h-px flex-1 mx-2', isDone ? 'bg-brand-green/40' : 'bg-brand-border')} />}
            </div>
          );
        })}
      </div>

      <div className="card overflow-hidden">
        {/* SELECT FILE */}
        {step === 'select' && (
          <div className="p-8">
            <div
              {...getRootProps()}
              className={cn(
                'border-2 border-dashed rounded-2xl p-12 text-center cursor-pointer transition-all duration-200',
                isDragActive
                  ? 'border-brand-green bg-brand-green/5 scale-[1.01]'
                  : 'border-brand-border hover:border-brand-green/50 hover:bg-white/[0.02]'
              )}
            >
              <input {...getInputProps()} />
              <div className={cn(
                'w-16 h-16 rounded-2xl flex items-center justify-center mx-auto mb-4 transition-all',
                isDragActive ? 'bg-brand-green/20' : 'bg-brand-border/50'
              )}>
                <Upload size={28} className={isDragActive ? 'text-brand-green' : 'text-slate-500'} />
              </div>
              <p className="text-white font-semibold mb-2">
                {isDragActive ? 'Drop your PDF here' : 'Drag & drop your PDF statement'}
              </p>
              <p className="text-slate-500 text-sm mb-4">or click to browse</p>
              <p className="text-xs text-brand-muted">PDF only · Max 10MB · Safaricom M-Pesa statements</p>
            </div>

            {error && (
              <div className="mt-4 flex items-center gap-2 text-red-400 text-sm">
                <AlertCircle size={14} />
                <span>{error}</span>
              </div>
            )}

            <div className="mt-6 p-4 rounded-xl bg-brand-green/5 border border-brand-green/20 flex gap-3">
              <ShieldCheck size={16} className="text-brand-green flex-shrink-0 mt-0.5" />
              <div className="text-xs text-slate-400 leading-relaxed">
                Your PDF is decrypted in-memory only. All sensitive transaction data is encrypted with AES-256-GCM before storage. Your original PDF is stored in a private, access-controlled bucket.
              </div>
            </div>
          </div>
        )}

        {/* ENTER PASSWORD */}
        {step === 'password' && file && (
          <div className="p-8">
            <div className="flex items-center gap-3 p-4 rounded-xl bg-brand-surface border border-brand-border mb-6">
              <div className="w-10 h-10 rounded-xl bg-brand-green/10 border border-brand-green/20 flex items-center justify-center">
                <FileText size={18} className="text-brand-green" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-white text-sm font-medium truncate">{file.name}</p>
                <p className="text-slate-500 text-xs">{(file.size / 1024).toFixed(0)} KB</p>
              </div>
              <button onClick={reset} className="text-slate-500 hover:text-white transition-colors">
                <X size={16} />
              </button>
            </div>

            <div className="mb-6">
              <label className="label flex items-center gap-2">
                <Lock size={12} />
                Safaricom Statement Password
              </label>
              <input
                type="password"
                inputMode="numeric"
                maxLength={6}
                value={password}
                onChange={e => {
                  const v = e.target.value.replace(/\D/g, '').slice(0, 6);
                  setPassword(v);
                  setError('');
                }}
                placeholder="Enter 6-digit password"
                className="input text-xl tracking-[0.5em] font-mono text-center"
                autoFocus
              />
              {error && (
                <p className="text-red-400 text-xs mt-2 flex items-center gap-1">
                  <AlertCircle size={12} /> {error}
                </p>
              )}
              <p className="text-slate-500 text-xs mt-2">
                This is the 6-digit password Safaricom sent you by email/SMS when you requested your statement.
              </p>
            </div>

            <div className="flex gap-3">
              <button onClick={reset} className="btn-secondary flex-1">← Back</button>
              <button
                onClick={handleSubmit}
                disabled={password.length !== 6}
                className="btn-primary flex-1 disabled:opacity-40 disabled:cursor-not-allowed flex items-center justify-center gap-2"
              >
                <Upload size={15} />
                Upload & Analyze
              </button>
            </div>
          </div>
        )}

        {/* UPLOADING / PROCESSING */}
        {(step === 'uploading' || step === 'processing') && (
          <div className="p-12 text-center">
            <div className="w-20 h-20 rounded-2xl bg-brand-green/10 border border-brand-green/20 flex items-center justify-center mx-auto mb-6">
              <Loader2 size={32} className="text-brand-green animate-spin" />
            </div>
            <h3 className="text-white font-semibold text-lg mb-2">
              {step === 'uploading' ? 'Uploading your statement...' : 'Analyzing transactions...'}
            </h3>
            <p className="text-slate-500 text-sm mb-8">
              {step === 'uploading'
                ? 'Securely uploading and decrypting your PDF'
                : 'Extracting and categorizing all transactions. This may take a moment.'}
            </p>

            <div className="progress-bar mb-3">
              <div className="progress-bar-fill" style={{ width: `${progress}%` }} />
            </div>
            <p className="text-xs text-brand-muted">{progress}% complete</p>

            {step === 'processing' && (
              <div className="mt-8 grid grid-cols-3 gap-3 text-xs">
                {['Decrypting PDF', 'Parsing transactions', 'Building audit report'].map((s, i) => (
                  <div key={s} className={cn(
                    'p-3 rounded-xl border transition-all',
                    progress > 85 + i * 4
                      ? 'border-brand-green/30 bg-brand-green/5 text-brand-green'
                      : 'border-brand-border text-slate-500'
                  )}>
                    {progress > 85 + i * 4 ? '✓ ' : '○ '}{s}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* DONE */}
        {step === 'done' && statementId && (
          <div className="p-12 text-center">
            <div className="w-20 h-20 rounded-2xl bg-brand-green/10 border border-brand-green/20 flex items-center justify-center mx-auto mb-6">
              <CheckCircle2 size={36} className="text-brand-green" />
            </div>
            <h3 className="text-white font-semibold text-xl mb-2">Statement Analyzed!</h3>
            <p className="text-slate-500 text-sm mb-8">
              Your M-Pesa statement has been fully processed. View your detailed report and insights.
            </p>
            <div className="flex gap-3 justify-center">
              <button onClick={reset} className="btn-secondary">Upload Another</button>
              <button onClick={() => router.push(`/statements/${statementId}`)} className="btn-primary flex items-center gap-2">
                View Report →
              </button>
            </div>
          </div>
        )}

        {/* ERROR */}
        {step === 'error' && (
          <div className="p-12 text-center">
            <div className="w-20 h-20 rounded-2xl bg-red-500/10 border border-red-500/20 flex items-center justify-center mx-auto mb-6">
              <AlertCircle size={36} className="text-red-400" />
            </div>
            <h3 className="text-white font-semibold text-xl mb-2">Processing Failed</h3>
            <p className="text-red-400 text-sm mb-2">{error}</p>
            <p className="text-slate-500 text-xs mb-8">
              {error?.includes('password') ? 'Please double-check the 6-digit password Safaricom sent you.' : 'If this continues, please try again or contact support.'}
            </p>
            <button onClick={reset} className="btn-primary">Try Again</button>
          </div>
        )}
      </div>
    </div>
  );
}
