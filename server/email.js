import { Resend } from 'resend';
import nodemailer from 'nodemailer';
import addressparser from 'nodemailer/lib/addressparser/index.js';

/** Validate the selected provider before auth workflows issue email tokens. */
function emailConfig() {
  const provider = process.env.EMAIL_PROVIDER || 'resend';
  if (provider === 'resend') {
    if (!process.env.RESEND_API_KEY?.trim()) throw new Error('RESEND_API_KEY is required to send email.');
    return { provider };
  }
  if (provider === 'gmail-api') {
    for (const name of ['GMAIL_CLIENT_ID', 'GMAIL_CLIENT_SECRET', 'GMAIL_REFRESH_TOKEN', 'EMAIL_FROM']) {
      if (!process.env[name]?.trim()) throw new Error(`${name} is required for Gmail API.`);
    }
    return { provider };
  }
  if (provider !== 'gmail-smtp') throw new Error('Unsupported email provider.');
  for (const name of ['SMTP_HOST', 'SMTP_PORT', 'SMTP_USER', 'SMTP_APP_PASSWORD', 'EMAIL_FROM']) {
    if (!process.env[name]?.trim()) throw new Error(`${name} is required for Gmail SMTP.`);
  }
  const host = process.env.SMTP_HOST.trim().toLowerCase();
  const user = process.env.SMTP_USER.trim().toLowerCase();
  const from = addressparser(process.env.EMAIL_FROM);
  if (host !== 'smtp.gmail.com' || !/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(user)
    || /[\r\n]/.test(process.env.EMAIL_FROM) || from.length !== 1
    || from[0].address?.toLowerCase() !== user) {
    throw new Error('Gmail SMTP requires smtp.gmail.com and a single EMAIL_FROM matching SMTP_USER.');
  }
  // Gmail supports implicit TLS on 465 or mandatory STARTTLS on 587.
  // NOTE: Render free-tier web services block outbound 465/587, so this path
  // cannot run on the documented Render free-tier deployment; it needs a host
  // without the SMTP block (e.g. a paid Render compute plan).
  if (!['465', '587'].includes(process.env.SMTP_PORT)) throw new Error('SMTP_PORT must be 465 or 587.');
  return { provider, port: Number(process.env.SMTP_PORT), host, user };
}

/** Report local configuration readiness without connecting or revealing secrets. */
export function emailConfigured() {
  try { emailConfig(); return true; }
  catch { return false; }
}

/** Send MIME mail through fixed HTTPS endpoints with secret-free diagnostics. */
async function sendGmailApi(message) {
  let stage = 'compose';
  try {
    const composer = nodemailer.createTransport({
      streamTransport: true, buffer: true, newline: 'windows',
      disableFileAccess: true, disableUrlAccess: true,
    });
    const { message: mime } = await composer.sendMail(message);
    stage = 'oauth_connection';
    const tokenResponse = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST', redirect: 'error', signal: AbortSignal.timeout(15_000),
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_id: process.env.GMAIL_CLIENT_ID,
        client_secret: process.env.GMAIL_CLIENT_SECRET,
        refresh_token: process.env.GMAIL_REFRESH_TOKEN,
        grant_type: 'refresh_token',
      }),
    });
    stage = `oauth_http_${tokenResponse.status}`;
    if (!tokenResponse.ok) throw new Error();
    stage = 'oauth_response';
    const token = await tokenResponse.json();
    if (typeof token.access_token !== 'string' || !token.access_token.trim()) throw new Error();
    stage = 'send_connection';
    const response = await fetch('https://gmail.googleapis.com/gmail/v1/users/me/messages/send', {
      method: 'POST', redirect: 'error', signal: AbortSignal.timeout(15_000),
      headers: { authorization: `Bearer ${token.access_token}`, 'content-type': 'application/json' },
      body: JSON.stringify({ raw: mime.toString('base64url') }),
    });
    stage = `send_http_${response.status}`;
    if (!response.ok) throw new Error();
    stage = 'send_response';
    const result = await response.json();
    if (typeof result.id !== 'string' || !result.id) throw new Error();
  } catch {
    // Only locally chosen stages and numeric HTTP statuses are exposed.
    // Never retain OAuth tokens, raw Google errors, recipient data, or causes.
    throw new Error(`Gmail API delivery failed (${stage}).`);
  }
}

/** Deliver an auth email through the selected provider; reject failed sends safely. */
export async function sendMail({ to, subject, html, text }) {
  const { provider, port, host, user } = emailConfig();
  const message = {
    from: process.env.EMAIL_FROM || 'Franco <onboarding@resend.dev>', to, subject, html, text,
  };
  if (provider === 'gmail-api') return sendGmailApi(message);
  if (provider === 'gmail-smtp') {
    try {
      const transport = nodemailer.createTransport({
        host,
        port,
        secure: port === 465,
        requireTLS: true,
        auth: { user, pass: process.env.SMTP_APP_PASSWORD },
        connectionTimeout: 10_000,
        greetingTimeout: 10_000,
        socketTimeout: 20_000,
        logger: false,
        debug: false,
        disableFileAccess: true,
        disableUrlAccess: true,
      });
      // sendMail establishes/authenticates the connection; a separate verify()
      // would double connections without guaranteeing acceptance of the message.
      const result = await transport.sendMail(message);
      if (!result.accepted?.length || result.rejected?.length) throw new Error('Recipient rejected.');
    } catch {
      // Provider errors can contain credentials, recipients, or token-bearing
      // message content. Never propagate the raw error (including as cause).
      throw new Error('Gmail SMTP delivery failed.');
    }
    return;
  }
  try {
    // RESEND_BASE_URL is a test-only override for the local fake mail server.
    const resend = new Resend(process.env.RESEND_API_KEY, {
      baseUrl: process.env.RESEND_BASE_URL || undefined,
    });
    // The SDK logs raw API errors outside production. Suppress its instance
    // logger too, so development/preview logs have the same secrecy guarantee.
    resend.logError = () => {};
    const { error } = await resend.emails.send(message);
    if (error) throw new Error('Provider rejected message.');
  } catch {
    throw new Error('Resend delivery failed.');
  }
}
