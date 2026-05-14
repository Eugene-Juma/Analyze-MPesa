import { Resend } from 'resend';
import type { AuditSummary } from '@/types';
import { createAdminSupabaseClient } from './supabase';

const resend = new Resend(process.env.RESEND_API_KEY);
const FROM = `${process.env.RESEND_FROM_NAME || 'M-Pesa Analyzer'} <${process.env.RESEND_FROM_EMAIL || 'noreply@mpesaanalyzer.com'}>`;
const APP_URL = process.env.NEXT_PUBLIC_APP_URL || 'https://mpesaanalyzer.com';

// =====================================================
// Log notification to DB
// =====================================================
async function logNotification(
  userId: string,
  type: 'email' | 'sms',
  subject: string,
  body: string,
  status: 'sent' | 'failed'
) {
  const supabase = createAdminSupabaseClient();
  await supabase.from('notifications').insert({
    user_id: userId,
    type,
    subject,
    body: body.slice(0, 500),
    status,
    sent_at: status === 'sent' ? new Date().toISOString() : null,
  });
}

// =====================================================
// Base HTML email template
// =====================================================
function baseTemplate(title: string, content: string): string {
  return `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${title}</title>
</head>
<body style="margin:0;padding:0;background:#0A0A0F;font-family:'Helvetica Neue',Arial,sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0" style="background:#0A0A0F;padding:40px 0;">
    <tr><td align="center">
      <table width="600" cellpadding="0" cellspacing="0" style="max-width:600px;width:100%;">
        <!-- Header -->
        <tr>
          <td style="background:linear-gradient(135deg,#0d0d1a,#111122);border:1px solid #1a1a2e;border-radius:16px 16px 0 0;padding:32px;text-align:center;">
            <div style="display:inline-block;width:48px;height:48px;background:linear-gradient(135deg,#00C896,#0EA5E9);border-radius:12px;line-height:48px;font-size:24px;font-weight:700;color:#fff;">M</div>
            <h1 style="color:#00C896;font-size:22px;font-weight:700;margin:16px 0 4px;letter-spacing:-0.02em;">M-Pesa Analyzer</h1>
            <p style="color:#4a5568;font-size:12px;margin:0;text-transform:uppercase;letter-spacing:0.1em;">${title}</p>
          </td>
        </tr>
        <!-- Content -->
        <tr>
          <td style="background:#0d0d1a;border:1px solid #1a1a2e;border-top:none;padding:32px;">
            ${content}
          </td>
        </tr>
        <!-- Footer -->
        <tr>
          <td style="background:#07070C;border:1px solid #1a1a2e;border-top:none;border-radius:0 0 16px 16px;padding:20px 32px;text-align:center;">
            <p style="color:#4a5568;font-size:11px;margin:0;">
              © ${new Date().getFullYear()} M-Pesa Analyzer · <a href="${APP_URL}/settings" style="color:#00C896;text-decoration:none;">Manage notifications</a>
            </p>
          </td>
        </tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`;
}

// =====================================================
// Welcome / verification email
// =====================================================
export async function sendVerificationEmail(
  userId: string,
  email: string,
  name: string,
  verificationUrl: string
): Promise<boolean> {
  const subject = 'Verify your M-Pesa Analyzer account';
  const html = baseTemplate('Email Verification', `
    <h2 style="color:#E2E8F0;font-size:20px;font-weight:600;margin:0 0 12px;">Welcome, ${name}! 👋</h2>
    <p style="color:#94a3b8;font-size:15px;line-height:1.6;margin:0 0 24px;">
      You're almost set. Click the button below to verify your email and start analyzing your M-Pesa statements.
    </p>
    <div style="text-align:center;margin:32px 0;">
      <a href="${verificationUrl}" style="background:linear-gradient(135deg,#00C896,#0EA5E9);color:#fff;text-decoration:none;padding:14px 36px;border-radius:10px;font-weight:600;font-size:15px;display:inline-block;">
        Verify Email Address
      </a>
    </div>
    <p style="color:#4a5568;font-size:12px;margin:24px 0 0;text-align:center;">
      This link expires in 24 hours. If you didn't create this account, you can safely ignore this email.
    </p>
  `);

  try {
    await resend.emails.send({ from: FROM, to: email, subject, html });
    await logNotification(userId, 'email', subject, 'Verification email', 'sent');
    return true;
  } catch (err) {
    console.error('Failed to send verification email:', err);
    await logNotification(userId, 'email', subject, 'Verification email', 'failed');
    return false;
  }
}

// =====================================================
// New device login alert
// =====================================================
export async function sendNewDeviceAlert(
  userId: string,
  email: string,
  deviceInfo: { label: string; ip: string; time: string }
): Promise<boolean> {
  const subject = '⚠️ New device login detected — M-Pesa Analyzer';
  const html = baseTemplate('Security Alert', `
    <div style="background:#FF6B3520;border:1px solid #FF6B3540;border-radius:10px;padding:16px;margin-bottom:24px;">
      <p style="color:#FF6B35;font-size:14px;font-weight:600;margin:0;">⚠️ New Device Login Detected</p>
    </div>
    <h2 style="color:#E2E8F0;font-size:18px;font-weight:600;margin:0 0 12px;">Is this you?</h2>
    <p style="color:#94a3b8;font-size:15px;line-height:1.6;margin:0 0 24px;">
      Your M-Pesa Analyzer account was accessed from a new device. Here are the details:
    </p>
    <table style="width:100%;background:#111122;border-radius:10px;border:1px solid #1a1a2e;border-collapse:collapse;">
      <tr><td style="padding:12px 16px;border-bottom:1px solid #1a1a2e;color:#64748b;font-size:13px;">Device</td>
          <td style="padding:12px 16px;border-bottom:1px solid #1a1a2e;color:#E2E8F0;font-size:13px;">${deviceInfo.label}</td></tr>
      <tr><td style="padding:12px 16px;border-bottom:1px solid #1a1a2e;color:#64748b;font-size:13px;">IP Address</td>
          <td style="padding:12px 16px;border-bottom:1px solid #1a1a2e;color:#E2E8F0;font-size:13px;">${deviceInfo.ip}</td></tr>
      <tr><td style="padding:12px 16px;color:#64748b;font-size:13px;">Time</td>
          <td style="padding:12px 16px;color:#E2E8F0;font-size:13px;">${deviceInfo.time}</td></tr>
    </table>
    <p style="color:#94a3b8;font-size:13px;margin:24px 0;">
      If this was you, no action is needed. If you didn't log in from this device, 
      <a href="${APP_URL}/settings/devices" style="color:#FF6B35;">review your devices</a> and change your password immediately.
    </p>
  `);

  try {
    await resend.emails.send({ from: FROM, to: email, subject, html });
    await logNotification(userId, 'email', subject, 'New device alert', 'sent');
    return true;
  } catch (err) {
    console.error('Failed to send device alert:', err);
    return false;
  }
}

// =====================================================
// Statement processing complete
// =====================================================
export async function sendProcessingCompleteEmail(
  userId: string,
  email: string,
  name: string,
  statementId: string,
  summary: { transactions: number; totalIn: number; totalOut: number; period: string }
): Promise<boolean> {
  const subject = '✅ Your M-Pesa statement has been processed';
  const html = baseTemplate('Statement Processed', `
    <h2 style="color:#E2E8F0;font-size:20px;font-weight:600;margin:0 0 8px;">Statement Ready, ${name}!</h2>
    <p style="color:#94a3b8;font-size:15px;line-height:1.6;margin:0 0 24px;">
      Your M-Pesa statement for <strong style="color:#00C896;">${summary.period}</strong> has been processed and is ready to view.
    </p>
    <table style="width:100%;background:#111122;border-radius:10px;border:1px solid #1a1a2e;border-collapse:collapse;margin-bottom:24px;">
      <tr><td style="padding:16px;border-bottom:1px solid #1a1a2e;">
        <p style="color:#64748b;font-size:12px;margin:0 0 4px;text-transform:uppercase;letter-spacing:0.08em;">Transactions</p>
        <p style="color:#E2E8F0;font-size:22px;font-weight:700;margin:0;">${summary.transactions.toLocaleString()}</p>
      </td>
      <td style="padding:16px;border-bottom:1px solid #1a1a2e;border-left:1px solid #1a1a2e;">
        <p style="color:#64748b;font-size:12px;margin:0 0 4px;text-transform:uppercase;letter-spacing:0.08em;">Total In</p>
        <p style="color:#00C896;font-size:22px;font-weight:700;margin:0;">KES ${summary.totalIn.toLocaleString()}</p>
      </td></tr>
      <tr><td colspan="2" style="padding:16px;">
        <p style="color:#64748b;font-size:12px;margin:0 0 4px;text-transform:uppercase;letter-spacing:0.08em;">Total Out</p>
        <p style="color:#FF6B35;font-size:22px;font-weight:700;margin:0;">KES ${summary.totalOut.toLocaleString()}</p>
      </td></tr>
    </table>
    <div style="text-align:center;">
      <a href="${APP_URL}/audit/${statementId}" style="background:linear-gradient(135deg,#00C896,#0EA5E9);color:#fff;text-decoration:none;padding:14px 36px;border-radius:10px;font-weight:600;font-size:15px;display:inline-block;">
        View Full Report →
      </a>
    </div>
  `);

  try {
    await resend.emails.send({ from: FROM, to: email, subject, html });
    await logNotification(userId, 'email', subject, 'Processing complete', 'sent');
    return true;
  } catch (err) {
    console.error('Failed to send processing complete email:', err);
    return false;
  }
}

// =====================================================
// Anomaly / fraud alert
// =====================================================
export async function sendAnomalyAlert(
  userId: string,
  email: string,
  anomalyTitle: string,
  anomalyDesc: string,
  statementId: string
): Promise<boolean> {
  const subject = `🚨 Alert: ${anomalyTitle} — M-Pesa Analyzer`;
  const html = baseTemplate('Anomaly Alert', `
    <div style="background:#EC489920;border:1px solid #EC489940;border-radius:10px;padding:16px;margin-bottom:24px;">
      <p style="color:#EC4899;font-size:14px;font-weight:600;margin:0;">🚨 ${anomalyTitle}</p>
    </div>
    <p style="color:#94a3b8;font-size:15px;line-height:1.6;margin:0 0 24px;">${anomalyDesc}</p>
    <div style="text-align:center;">
      <a href="${APP_URL}/audit/${statementId}" style="background:#EC4899;color:#fff;text-decoration:none;padding:14px 36px;border-radius:10px;font-weight:600;font-size:15px;display:inline-block;">
        View Details
      </a>
    </div>
  `);

  try {
    await resend.emails.send({ from: FROM, to: email, subject, html });
    await logNotification(userId, 'email', subject, anomalyDesc, 'sent');
    return true;
  } catch (err) {
    console.error('Failed to send anomaly alert:', err);
    return false;
  }
}

// =====================================================
// Weekly digest
// =====================================================
export async function sendWeeklyDigest(
  userId: string,
  email: string,
  name: string,
  stats: { totalIn: number; totalOut: number; topCategory: string; txnCount: number }
): Promise<boolean> {
  const subject = '📊 Your Weekly M-Pesa Digest';
  const net = stats.totalIn - stats.totalOut;
  const html = baseTemplate('Weekly Digest', `
    <h2 style="color:#E2E8F0;font-size:20px;font-weight:600;margin:0 0 8px;">Your Week in Review, ${name}</h2>
    <p style="color:#94a3b8;font-size:15px;margin:0 0 24px;">Here's a snapshot of your M-Pesa activity this week.</p>
    <table style="width:100%;border-collapse:collapse;margin-bottom:24px;">
      <tr>
        <td style="width:50%;padding:0 8px 0 0;">
          <div style="background:#111122;border:1px solid #1a1a2e;border-radius:10px;padding:16px;">
            <p style="color:#64748b;font-size:11px;margin:0 0 6px;text-transform:uppercase;letter-spacing:0.08em;">Money In</p>
            <p style="color:#00C896;font-size:20px;font-weight:700;margin:0;">+KES ${stats.totalIn.toLocaleString()}</p>
          </div>
        </td>
        <td style="width:50%;padding:0 0 0 8px;">
          <div style="background:#111122;border:1px solid #1a1a2e;border-radius:10px;padding:16px;">
            <p style="color:#64748b;font-size:11px;margin:0 0 6px;text-transform:uppercase;letter-spacing:0.08em;">Money Out</p>
            <p style="color:#FF6B35;font-size:20px;font-weight:700;margin:0;">-KES ${stats.totalOut.toLocaleString()}</p>
          </div>
        </td>
      </tr>
    </table>
    <div style="background:#111122;border:1px solid #1a1a2e;border-radius:10px;padding:16px;margin-bottom:24px;">
      <p style="color:#64748b;font-size:13px;margin:0 0 4px;">Net Change</p>
      <p style="color:${net >= 0 ? '#00C896' : '#FF6B35'};font-size:18px;font-weight:700;margin:0;">${net >= 0 ? '+' : ''}KES ${net.toLocaleString()}</p>
      <p style="color:#4a5568;font-size:12px;margin:8px 0 0;">Top category: <strong style="color:#E2E8F0;">${stats.topCategory}</strong> · ${stats.txnCount} transactions</p>
    </div>
    <div style="text-align:center;">
      <a href="${APP_URL}/analytics" style="background:linear-gradient(135deg,#00C896,#0EA5E9);color:#fff;text-decoration:none;padding:14px 36px;border-radius:10px;font-weight:600;font-size:15px;display:inline-block;">
        View Full Analytics →
      </a>
    </div>
  `);

  try {
    await resend.emails.send({ from: FROM, to: email, subject, html });
    await logNotification(userId, 'email', subject, 'Weekly digest', 'sent');
    return true;
  } catch (err) {
    console.error('Failed to send weekly digest:', err);
    return false;
  }
}
