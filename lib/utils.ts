import { type ClassValue, clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';
import { format, formatDistanceToNow, parseISO } from 'date-fns';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatKES(amount: number | string): string {
  const num = typeof amount === 'string' ? parseFloat(amount) : amount;
  if (isNaN(num)) return 'KES 0.00';
  return `KES ${num.toLocaleString('en-KE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function formatDate(date: string | Date): string {
  try {
    const d = typeof date === 'string' ? parseISO(date) : date;
    return format(d, 'dd MMM yyyy, HH:mm');
  } catch {
    return 'Invalid date';
  }
}

export function formatDateShort(date: string | Date): string {
  try {
    const d = typeof date === 'string' ? parseISO(date) : date;
    return format(d, 'dd MMM yyyy');
  } catch {
    return 'Invalid date';
  }
}

export function formatRelativeDate(date: string | Date): string {
  try {
    const d = typeof date === 'string' ? parseISO(date) : date;
    return formatDistanceToNow(d, { addSuffix: true });
  } catch {
    return 'Unknown';
  }
}

export function formatNumber(n: number): string {
  return n.toLocaleString('en-KE');
}

export function formatPercent(n: number): string {
  return `${n.toFixed(1)}%`;
}

export function getStatusColor(status: string): string {
  switch (status) {
    case 'completed': return 'badge-green';
    case 'processing': return 'badge-blue';
    case 'pending': return 'badge-yellow';
    case 'failed': return 'badge-red';
    default: return 'badge-gray';
  }
}

export function getStatusLabel(status: string): string {
  switch (status) {
    case 'completed': return 'Completed';
    case 'processing': return 'Processing...';
    case 'pending': return 'Pending';
    case 'failed': return 'Failed';
    default: return status;
  }
}

export function getSeverityColor(severity: string): string {
  switch (severity) {
    case 'high': return 'text-red-400 bg-red-500/10 border-red-500/20';
    case 'medium': return 'text-yellow-400 bg-yellow-500/10 border-yellow-500/20';
    case 'low': return 'text-blue-400 bg-blue-500/10 border-blue-500/20';
    default: return 'text-slate-400 bg-slate-500/10 border-slate-500/20';
  }
}

export function truncate(str: string, length = 30): string {
  if (!str) return '';
  return str.length > length ? `${str.slice(0, length)}...` : str;
}

export function sleep(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}
