/**
 * Server-side email helper using Resend Free Tier (3,000 emails/month, 100/day, ₹0).
 * Uses native fetch — zero extra dependencies, keys stay strictly in process.env.
 */

export interface EmailSendResult {
  sent: boolean;
  provider: 'resend' | 'none';
  error?: string;
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function renderEmailShell(title: string, bodyHtml: string): string {
  return `<!doctype html>
<html lang="en">
  <body style="margin:0;padding:24px;background:#090D16;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#E2E8F0;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:520px;margin:0 auto;background:#111827;border:1px solid #1F2937;border-radius:16px;padding:28px;">
      <tr>
        <td>
          <div style="font-size:20px;font-weight:700;color:#B8FF2C;letter-spacing:-0.02em;">RESellit</div>
          <div style="font-size:12px;color:#94A3B8;margin-top:2px;">Buy Smart. Sell Easy.</div>
          <h1 style="font-size:18px;font-weight:600;color:#FFFFFF;margin:22px 0 12px;">${escapeHtml(title)}</h1>
          <div style="font-size:14px;line-height:1.6;color:#CBD5E1;">${bodyHtml}</div>
          <hr style="border:0;border-top:1px solid #1F2937;margin:24px 0 14px;" />
          <div style="font-size:11px;color:#64748B;">If you did not request this email, you can safely ignore it.</div>
        </td>
      </tr>
    </table>
  </body>
</html>`;
}

export function isEmailDeliveryConfigured(): boolean {
  return Boolean(process.env['RESEND_API_KEY']?.trim() && process.env['EMAIL_FROM']?.trim());
}

async function sendViaResend(params: {
  to: string;
  subject: string;
  html: string;
}): Promise<EmailSendResult> {
  const apiKey = process.env['RESEND_API_KEY']?.trim();
  const from = process.env['EMAIL_FROM']?.trim();
  if (!apiKey || !from) {
    return { sent: false, provider: 'none' };
  }
  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from,
        to: [params.to],
        subject: params.subject,
        html: params.html,
      }),
    });
    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      return {
        sent: false,
        provider: 'resend',
        error: `Resend HTTP ${res.status}: ${errText.slice(0, 180)}`,
      };
    }
    return { sent: true, provider: 'resend' };
  } catch (err) {
    return {
      sent: false,
      provider: 'resend',
      error: err instanceof Error ? err.message : 'Email delivery request failed.',
    };
  }
}

export async function sendEmail(params: {
  to: string;
  subject: string;
  html: string;
}): Promise<EmailSendResult> {
  return sendViaResend(params);
}

export async function sendVerificationEmail(to: string, fullName: string, code: string): Promise<EmailSendResult> {
  const html = renderEmailShell(
    'Your 6-digit verification OTP',
    `<p style="margin:0 0 12px;">Hi ${escapeHtml(fullName)}, welcome to RESellit.</p>
     <p style="margin:0 0 14px;">Enter this <strong>6-digit OTP</strong> to verify your email address and activate your student account:</p>
     <div style="font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:28px;font-weight:700;letter-spacing:0.35em;text-align:center;color:#B8FF2C;background:#0C1220;border:1px solid #334155;border-radius:12px;padding:16px 14px;">${escapeHtml(code)}</div>
     <p style="margin:14px 0 0;font-size:12px;color:#94A3B8;">This OTP expires in 10 minutes. Never share this code with anyone.</p>`,
  );
  return sendEmail({ to, subject: `${code} is your RESellit verification OTP`, html });
}

export async function sendPasswordResetEmail(to: string, resetCode: string): Promise<EmailSendResult> {
  const html = renderEmailShell(
    'Reset your password',
    `<p style="margin:0 0 12px;">We received a request to reset your RESellit password.</p>
     <p style="margin:0 0 12px;">Use this reset code on the Sign In page to choose a new password:</p>
     <div style="font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:15px;font-weight:600;color:#B8FF2C;background:#0C1220;border:1px solid #334155;border-radius:10px;padding:12px 14px;word-break:break-all;">${escapeHtml(resetCode)}</div>
     <p style="margin:12px 0 0;font-size:12px;color:#94A3B8;">This code expires in 30 minutes.</p>`,
  );
  return sendEmail({ to, subject: 'Reset your RESellit password', html });
}
