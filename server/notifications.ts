import crypto from 'node:crypto';
import nodemailer from 'nodemailer';
import { sendNotification, setVapidDetails } from 'web-push';
import { getDb, getSetting } from './db.ts';

export interface NotificationResult {
  push: {
    sent: number;
    failed: number;
    total: number;
    detail: string;
  };
  email: {
    sent: boolean;
    configured: boolean;
    provider: string;
    detail: string;
  };
}

function getEmailProviderConfig(): {
  configured: boolean;
  provider: string;
} {
  if (process.env.RESEND_API_KEY?.trim()) {
    return { configured: true, provider: 'Resend' };
  }
  if (process.env.BREVO_API_KEY?.trim()) {
    return { configured: true, provider: 'Brevo' };
  }
  if (
    (process.env.SMTP_HOST?.trim() || process.env.GMAIL_USER?.trim()) &&
    (process.env.SMTP_USER?.trim() || process.env.GMAIL_USER?.trim()) &&
    (process.env.SMTP_PASS?.trim() || process.env.GMAIL_APP_PASSWORD?.trim())
  ) {
    return {
      configured: true,
      provider: process.env.GMAIL_USER?.trim() ? 'Gmail SMTP' : 'Custom SMTP',
    };
  }
  return { configured: false, provider: 'Not configured' };
}

export function getEmailStatus() {
  return getEmailProviderConfig();
}

async function logNotification(
  letterId: string | null,
  channel: 'push' | 'email',
  status: string,
  detail: string,
): Promise<void> {
  try {
    const db = getDb();
    await db.execute({
      sql: `INSERT INTO notification_logs (id, letter_id, channel, status, detail, created_at)
            VALUES (?, ?, ?, ?, ?, ?)`,
      args: [crypto.randomUUID(), letterId, channel, status, detail, new Date().toISOString()],
    });
  } catch {
    // Non-fatal logging failure
  }
}

export async function dispatchLetterNotifications(options: {
  letterId: string | null;
  title: string;
  preview: string;
  kind: 'letter' | 'open_when';
  openWhenPrompt?: string | null;
  appUrl: string;
}): Promise<NotificationResult> {
  const senderName = (await getSetting('sender_name')) || 'Your Girlfriend';
  const boyfriendName = (await getSetting('boyfriend_name')) || 'My Love';
  const boyfriendEmail = (await getSetting('boyfriend_email'))?.trim() || '';

  const pushTitle =
    options.kind === 'open_when'
      ? `New "Open When" envelope from ${senderName}`
      : `A new letter from ${senderName}`;
  const pushBody =
    options.kind === 'open_when' && options.openWhenPrompt
      ? options.openWhenPrompt
      : options.title;

  const pushResult = await sendWebPushToAll({
    title: pushTitle,
    body: pushBody,
    letterId: options.letterId,
    url: options.letterId ? `/?letter=${encodeURIComponent(options.letterId)}` : '/',
  });

  await logNotification(
    options.letterId,
    'push',
    pushResult.sent > 0 ? 'sent' : pushResult.total === 0 ? 'no_subscribers' : 'failed',
    pushResult.detail,
  );

  const emailResult = await sendEmailNotification({
    to: boyfriendEmail,
    senderName,
    boyfriendName,
    title: options.title,
    preview: options.preview,
    kind: options.kind,
    openWhenPrompt: options.openWhenPrompt,
    appUrl: options.appUrl,
    letterId: options.letterId,
  });

  await logNotification(
    options.letterId,
    'email',
    emailResult.sent ? 'sent' : emailResult.configured ? 'failed' : 'unconfigured',
    emailResult.detail,
  );

  return {
    push: pushResult,
    email: emailResult,
  };
}

async function sendWebPushToAll(payload: {
  title: string;
  body: string;
  letterId: string | null;
  url: string;
}): Promise<{ sent: number; failed: number; total: number; detail: string }> {
  const publicKey = (await getSetting('vapid_public_key')) || '';
  const privateKey = (await getSetting('vapid_private_key')) || '';
  const subject = process.env.VAPID_SUBJECT?.trim() || 'mailto:midnightpost@example.com';

  if (!publicKey || !privateKey) {
    return { sent: 0, failed: 0, total: 0, detail: 'VAPID keys missing.' };
  }

  setVapidDetails(subject, publicKey, privateKey);

  const db = getDb();
  const res = await db.execute('SELECT id, endpoint, p256dh, auth FROM push_subscriptions');
  const rows = res.rows;

  if (rows.length === 0) {
    return {
      sent: 0,
      failed: 0,
      total: 0,
      detail: 'No devices subscribed yet. Ask him to tap Enable Push Notifications once.',
    };
  }

  let sent = 0;
  let failed = 0;

  for (const row of rows) {
    const subId = String(row.id);
    const endpoint = String(row.endpoint);
    const p256dh = String(row.p256dh);
    const auth = String(row.auth);

    try {
      await sendNotification(
        {
          endpoint,
          keys: { p256dh, auth },
        },
        JSON.stringify(payload),
      );
      sent += 1;
    } catch (err: unknown) {
      failed += 1;
      const statusCode =
        typeof err === 'object' && err !== null && 'statusCode' in err
          ? Number((err as { statusCode?: number }).statusCode)
          : 0;
      if (statusCode === 404 || statusCode === 410) {
        await db.execute({
          sql: 'DELETE FROM push_subscriptions WHERE id = ?',
          args: [subId],
        });
      }
    }
  }

  const detail =
    sent > 0
      ? `Push notification delivered to ${sent} subscribed device${sent === 1 ? '' : 's'}.`
      : `Attempted ${rows.length} device(s), ${failed} failed.`;

  return { sent, failed, total: rows.length, detail };
}

async function sendEmailNotification(params: {
  to: string;
  senderName: string;
  boyfriendName: string;
  title: string;
  preview: string;
  kind: 'letter' | 'open_when';
  openWhenPrompt?: string | null;
  appUrl: string;
  letterId: string | null;
}): Promise<{ sent: boolean; configured: boolean; provider: string; detail: string }> {
  const providerInfo = getEmailProviderConfig();

  if (!params.to) {
    return {
      sent: false,
      configured: providerInfo.configured,
      provider: providerInfo.provider,
      detail: 'Add his email address in Settings to send email alerts.',
    };
  }

  if (!providerInfo.configured) {
    return {
      sent: false,
      configured: false,
      provider: providerInfo.provider,
      detail:
        'Add free Brevo, Resend, or Gmail SMTP credentials in your host environment variables to send emails.',
    };
  }

  const readLink = params.letterId
    ? `${params.appUrl.replace(/\/$/, '')}/?letter=${encodeURIComponent(params.letterId)}`
    : params.appUrl;

  const subject =
    params.kind === 'open_when'
      ? `A sealed "Open When" letter from ${params.senderName}`
      : `${params.senderName} left you a new letter: "${params.title}"`;

  const html = `
    <div style="background:#120F17;padding:32px 20px;font-family:Georgia,serif;color:#F5EFE6;">
      <div style="max-width:540px;margin:0 auto;background:#1B1622;border:1px solid #31293C;border-radius:14px;padding:32px;">
        <p style="margin:0 0 12px;font-size:12px;letter-spacing:0.14em;text-transform:uppercase;color:#F2B866;font-family:sans-serif;">
          Midnight Post
        </p>
        <h1 style="margin:0 0 16px;font-size:26px;font-weight:500;color:#F5EFE6;line-height:1.3;">
          ${escapeHtml(params.kind === 'open_when' && params.openWhenPrompt ? params.openWhenPrompt : params.title)}
        </h1>
        <p style="margin:0 0 24px;font-size:16px;line-height:1.7;color:#D6CCDE;font-family:sans-serif;">
          Dear ${escapeHtml(params.boyfriendName)}, ${escapeHtml(params.senderName)} just left a new ${
            params.kind === 'open_when' ? 'sealed Open When envelope' : 'letter'
          } waiting for you under the fairy lights.
        </p>
        <a href="${escapeHtml(readLink)}" style="display:inline-block;background:#F2B866;color:#120F17;text-decoration:none;padding:12px 22px;border-radius:8px;font-weight:600;font-size:14px;font-family:sans-serif;">
          Open Your Letter
        </a>
      </div>
    </div>
  `;

  try {
    const resendKey = process.env.RESEND_API_KEY?.trim();
    if (resendKey) {
      const from = process.env.SMTP_FROM?.trim() || 'Midnight Post <onboarding@resend.dev>';
      const resp = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${resendKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from,
          to: [params.to],
          subject,
          html,
        }),
      });
      if (!resp.ok) {
        const text = await resp.text();
        return {
          sent: false,
          configured: true,
          provider: 'Resend',
          detail: `Resend error: ${text.slice(0, 140)}`,
        };
      }
      return {
        sent: true,
        configured: true,
        provider: 'Resend',
        detail: `Email sent to ${params.to} via Resend.`,
      };
    }

    const brevoKey = process.env.BREVO_API_KEY?.trim();
    if (brevoKey) {
      const fromEmail =
        process.env.SMTP_USER?.trim() ||
        process.env.GMAIL_USER?.trim() ||
        'midnightpost@example.com';
      const resp = await fetch('https://api.brevo.com/v3/smtp/email', {
        method: 'POST',
        headers: {
          'api-key': brevoKey,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          sender: { name: 'Midnight Post', email: fromEmail },
          to: [{ email: params.to, name: params.boyfriendName }],
          subject,
          htmlContent: html,
        }),
      });
      if (!resp.ok) {
        const text = await resp.text();
        return {
          sent: false,
          configured: true,
          provider: 'Brevo',
          detail: `Brevo error: ${text.slice(0, 140)}`,
        };
      }
      return {
        sent: true,
        configured: true,
        provider: 'Brevo',
        detail: `Email sent to ${params.to} via Brevo.`,
      };
    }

    const gmailUser = process.env.GMAIL_USER?.trim();
    const gmailPass = process.env.GMAIL_APP_PASSWORD?.trim();
    const host = process.env.SMTP_HOST?.trim() || (gmailUser ? 'smtp.gmail.com' : '');
    const port = Number(process.env.SMTP_PORT || '587');
    const user = process.env.SMTP_USER?.trim() || gmailUser || '';
    const pass = process.env.SMTP_PASS?.trim() || gmailPass || '';
    const from = process.env.SMTP_FROM?.trim() || `Midnight Post <${user}>`;

    const transporter = nodemailer.createTransport({
      host,
      port,
      secure: port === 465,
      auth: { user, pass },
    });

    await transporter.sendMail({
      from,
      to: params.to,
      subject,
      html,
    });

    return {
      sent: true,
      configured: true,
      provider: providerInfo.provider,
      detail: `Email sent to ${params.to}.`,
    };
  } catch (err: unknown) {
    return {
      sent: false,
      configured: true,
      provider: providerInfo.provider,
      detail: err instanceof Error ? err.message : 'Failed to send email.',
    };
  }
}

function escapeHtml(str: string): string {
  return str
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}
