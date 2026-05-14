import { createAdminSupabaseClient } from './supabase';

// =====================================================
// Africa's Talking SMS Service
// =====================================================

interface ATResponse {
  SMSMessageData: {
    Message: string;
    Recipients: Array<{
      statusCode: number;
      number: string;
      status: string;
      cost: string;
      messageId: string;
    }>;
  };
}

async function sendSMS(to: string | string[], message: string): Promise<boolean> {
  const apiKey = process.env.AFRICASTALKING_API_KEY;
  const username = process.env.AFRICASTALKING_USERNAME;
  const senderId = process.env.AFRICASTALKING_SENDER_ID || 'MPESA-APP';

  if (!apiKey || !username) {
    console.warn('Africa\'s Talking credentials not configured');
    return false;
  }

  const recipients = Array.isArray(to) ? to.join(',') : to;
  const normalizedRecipients = recipients
    .split(',')
    .map(n => normalizeKenyanPhone(n.trim()))
    .filter(Boolean)
    .join(',');

  if (!normalizedRecipients) return false;

  try {
    const baseUrl = username === 'sandbox'
      ? 'https://api.sandbox.africastalking.com/version1/messaging'
      : 'https://api.africastalking.com/version1/messaging';

    const body = new URLSearchParams({
      username,
      to: normalizedRecipients,
      message,
      from: senderId,
    });

    const response = await fetch(baseUrl, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/x-www-form-urlencoded',
        apiKey,
      },
      body: body.toString(),
    });

    if (!response.ok) {
      const err = await response.text();
      console.error('AT SMS error:', err);
      return false;
    }

    const data: ATResponse = await response.json();
    const success = data.SMSMessageData.Recipients.some(r => r.statusCode === 101);
    return success;
  } catch (err) {
    console.error('Failed to send SMS:', err);
    return false;
  }
}

// Normalize Kenyan phone numbers to +254 format
function normalizeKenyanPhone(phone: string): string | null {
  if (!phone) return null;
  const cleaned = phone.replace(/\D/g, '');

  if (cleaned.startsWith('254') && cleaned.length === 12) return `+${cleaned}`;
  if (cleaned.startsWith('0') && cleaned.length === 10) return `+254${cleaned.slice(1)}`;
  if (cleaned.startsWith('7') && cleaned.length === 9) return `+254${cleaned}`;
  if (cleaned.startsWith('1') && cleaned.length === 9) return `+254${cleaned}`;
  if (cleaned.startsWith('+254')) return cleaned;

  return null;
}

// =====================================================
// Log SMS to DB
// =====================================================
async function logSms(userId: string, body: string, status: 'sent' | 'failed') {
  try {
    const supabase = createAdminSupabaseClient();
    await supabase.from('notifications').insert({
      user_id: userId,
      type: 'sms',
      body: body.slice(0, 160),
      status,
      sent_at: status === 'sent' ? new Date().toISOString() : null,
    });
  } catch {
    // Non-blocking
  }
}

// =====================================================
// New device login SMS alert
// =====================================================
export async function sendNewDeviceSMS(
  userId: string,
  phone: string,
  deviceInfo: { ip: string; time: string }
): Promise<boolean> {
  const message = `M-Pesa Analyzer: New login from ${deviceInfo.ip} at ${deviceInfo.time}. Not you? Visit ${process.env.NEXT_PUBLIC_APP_URL}/settings to secure your account.`;
  const ok = await sendSMS(phone, message);
  await logSms(userId, message, ok ? 'sent' : 'failed');
  return ok;
}

// =====================================================
// Statement processing complete SMS
// =====================================================
export async function sendProcessingCompleteSMS(
  userId: string,
  phone: string,
  stats: { transactions: number; totalIn: number; totalOut: number }
): Promise<boolean> {
  const message = `M-Pesa Analyzer: Statement processed! ${stats.transactions} transactions found. In: KES ${stats.totalIn.toLocaleString()}, Out: KES ${stats.totalOut.toLocaleString()}. View report: ${process.env.NEXT_PUBLIC_APP_URL}/dashboard`;
  const ok = await sendSMS(phone, message);
  await logSms(userId, message, ok ? 'sent' : 'failed');
  return ok;
}

// =====================================================
// Large transaction alert SMS
// =====================================================
export async function sendLargeTransactionSMS(
  userId: string,
  phone: string,
  amount: number,
  party: string,
  isCredit: boolean
): Promise<boolean> {
  const direction = isCredit ? 'received from' : 'sent to';
  const message = `M-Pesa Analyzer Alert: Large transaction — KES ${amount.toLocaleString()} ${direction} ${party}. If unauthorized, secure your account immediately.`;
  const ok = await sendSMS(phone, message);
  await logSms(userId, message, ok ? 'sent' : 'failed');
  return ok;
}

// =====================================================
// Anomaly alert SMS
// =====================================================
export async function sendAnomalySMS(
  userId: string,
  phone: string,
  anomalyTitle: string
): Promise<boolean> {
  const message = `M-Pesa Analyzer Alert: ${anomalyTitle} detected in your account. Review at ${process.env.NEXT_PUBLIC_APP_URL}/dashboard`;
  const ok = await sendSMS(phone, message);
  await logSms(userId, message, ok ? 'sent' : 'failed');
  return ok;
}

// =====================================================
// Weekly digest SMS (short version)
// =====================================================
export async function sendWeeklyDigestSMS(
  userId: string,
  phone: string,
  stats: { totalIn: number; totalOut: number; net: number }
): Promise<boolean> {
  const sign = stats.net >= 0 ? '+' : '';
  const message = `M-Pesa Analyzer Weekly: In KES ${stats.totalIn.toLocaleString()}, Out KES ${stats.totalOut.toLocaleString()}, Net ${sign}KES ${stats.net.toLocaleString()}. Full report: ${process.env.NEXT_PUBLIC_APP_URL}/analytics`;
  const ok = await sendSMS(phone, message);
  await logSms(userId, message, ok ? 'sent' : 'failed');
  return ok;
}
