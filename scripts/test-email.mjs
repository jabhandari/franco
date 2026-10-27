import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { mock } from 'node:test';
import { inspect } from 'node:util';
import nodemailer from 'nodemailer';
import { emailConfigured, sendMail } from '../server/email.js';

const names = ['EMAIL_PROVIDER', 'EMAIL_FROM', 'RESEND_API_KEY', 'RESEND_BASE_URL', 'SMTP_HOST', 'SMTP_PORT', 'SMTP_USER', 'SMTP_APP_PASSWORD'];
const saved = Object.fromEntries(names.map(name => [name, process.env[name]]));
const message = { to: 'external@example.net', subject: 'Verify email', html: '<p>token-fixture</p>', text: 'token-fixture' };
const sensitive = 'app-password-fixture token-fixture reset-token-fixture';
let options, sent, smtpFailure, result = { accepted: [message.to], rejected: [] };
const transportMock = mock.method(nodemailer, 'createTransport', config => {
  options = config;
  return { async sendMail(mail) { sent = mail; if (smtpFailure) throw smtpFailure; return result; } };
});
const logged = [];
const logMocks = ['error', 'warn', 'log', 'debug'].map(method => mock.method(console, method, (...args) => logged.push(inspect(args))));
let resendMessage, resendStatus = 200, resendBody = { id: 'mail-test' };
const server = createServer(async (req, res) => {
  let body = '';
  for await (const chunk of req) body += chunk;
  assert.equal(req.url, '/emails');
  resendMessage = JSON.parse(body);
  res.writeHead(resendStatus, { 'content-type': 'application/json' }).end(JSON.stringify(resendBody));
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
/** Isolate provider configuration from the developer shell. */
function configure(values = {}) {
  for (const name of names) delete process.env[name];
  Object.assign(process.env, values);
}
/** Assert a failure cannot expose provider credentials or token-bearing content. */
async function safeFailure(expected) {
  await assert.rejects(sendMail(message), error => {
    assert.equal(error.message, expected);
    for (const secret of sensitive.split(' ')) assert(!inspect(error).includes(secret));
    assert.equal(error.cause, undefined);
    return true;
  });
}
try {
  configure();
  assert.equal(emailConfigured(), false);
  await safeFailure('RESEND_API_KEY is required to send email.');
  configure({ EMAIL_PROVIDER: 'invalid', RESEND_API_KEY: 're_test' });
  assert.equal(emailConfigured(), false);
  await safeFailure('Unsupported email provider.');
  const resend = { RESEND_API_KEY: 're_test', RESEND_BASE_URL: `http://127.0.0.1:${server.address().port}` };
  configure(resend);
  assert.equal(emailConfigured(), true);
  await sendMail(message);
  assert.deepEqual(resendMessage, { from: 'Franco <onboarding@resend.dev>', ...message });
  configure({ ...resend, EMAIL_PROVIDER: 'resend', EMAIL_FROM: 'Franco <hello@example.com>' });
  await sendMail(message);
  assert.equal(resendMessage.from, process.env.EMAIL_FROM);
  assert.equal(transportMock.mock.callCount(), 0);
  resendStatus = 403; resendBody = { name: 'validation_error', message: sensitive };
  await safeFailure('Resend delivery failed.');
  // Connection errors are sanitized as well as API errors.
  process.env.RESEND_BASE_URL = 'http://127.0.0.1:0';
  await safeFailure('Resend delivery failed.');

  const smtp = { EMAIL_PROVIDER: 'gmail-smtp', SMTP_HOST: 'smtp.gmail.com', SMTP_PORT: '465', SMTP_USER: 'sender@gmail.com', SMTP_APP_PASSWORD: 'app-password-fixture', EMAIL_FROM: 'Franco <sender@gmail.com>' };
  for (const name of ['SMTP_HOST', 'SMTP_PORT', 'SMTP_USER', 'SMTP_APP_PASSWORD', 'EMAIL_FROM']) {
    configure({ ...smtp, [name]: '' });
    assert.equal(emailConfigured(), false);
    await safeFailure(`${name} is required for Gmail SMTP.`);
  }
  for (const port of ['0', '25', '465oops', '65536']) {
    configure({ ...smtp, SMTP_PORT: port });
    assert.equal(emailConfigured(), false);
    await safeFailure('SMTP_PORT must be 465 or 587.');
  }
  for (const change of [
    { SMTP_HOST: 'smtp.attacker.example' },
    { SMTP_USER: 'not-an-email' },
    { EMAIL_FROM: 'Franco <other@gmail.com>' },
    { EMAIL_FROM: 'sender@gmail.com, other@gmail.com' },
    { EMAIL_FROM: 'Team: sender@gmail.com;' },
    { EMAIL_FROM: 'sender@gmail.com\r\nBcc: other@gmail.com' },
  ]) {
    configure({ ...smtp, ...change });
    const attempts = transportMock.mock.callCount();
    assert.equal(emailConfigured(), false);
    await safeFailure('Gmail SMTP requires smtp.gmail.com and a single EMAIL_FROM matching SMTP_USER.');
    assert.equal(transportMock.mock.callCount(), attempts);
  }
  for (const from of ['sender@gmail.com', 'Franco <sender@gmail.com>', '"Franco, Team" <sender@gmail.com>']) {
    configure({ ...smtp, SMTP_HOST: ' SMTP.GMAIL.COM ', SMTP_USER: ' Sender@Gmail.com ', EMAIL_FROM: from });
    assert.equal(emailConfigured(), true);
    await sendMail(message);
    assert.equal(options.host, 'smtp.gmail.com');
    assert.equal(options.auth.user, 'sender@gmail.com');
  }
  configure(smtp); // No Resend key required.
  assert.equal(emailConfigured(), true);
  await sendMail(message);
  assert.deepEqual(sent, { from: smtp.EMAIL_FROM, ...message });
  assert.deepEqual(options.auth, { user: smtp.SMTP_USER, pass: smtp.SMTP_APP_PASSWORD });
  assert.equal(options.host, smtp.SMTP_HOST);
  assert.equal(options.port, 465);
  assert.equal(options.secure, true);
  assert.equal(options.requireTLS, true);
  assert.equal(options.logger, false);
  assert.equal(options.debug, false);
  assert.equal(options.disableFileAccess, true);
  assert.equal(options.disableUrlAccess, true);
  assert(options.connectionTimeout > 0 && options.socketTimeout > 0);
  configure({ ...smtp, ...resend, SMTP_PORT: '587' });
  await sendMail(message);
  assert.equal(options.port, 587);
  assert.equal(options.secure, false);
  assert.equal(options.requireTLS, true);
  for (const code of ['EAUTH', 'ECONNECTION', 'ETIMEDOUT', 'EENVELOPE']) {
    smtpFailure = Object.assign(new Error(sensitive), { code, response: sensitive });
    await safeFailure('Gmail SMTP delivery failed.');
  }
  smtpFailure = null;
  for (const response of [{ accepted: [], rejected: [message.to] }, { accepted: [message.to], rejected: ['other@example.net'] }]) {
    result = response;
    await safeFailure('Gmail SMTP delivery failed.');
  }
  assert.equal(logged.length, 0, 'Provider calls must not log raw errors or messages.');
  for (const entry of logMocks) entry.mock.restore();
  console.log('Email providers OK: selection, Resend/SMTP sends, configuration, TLS, safe API/connection/auth/timeout/rejection errors.');
} finally {
  transportMock.mock.restore();
  for (const entry of logMocks) entry.mock.restore();
  for (const name of names) {
    if (saved[name] === undefined) delete process.env[name];
    else process.env[name] = saved[name];
  }
  await new Promise(resolve => server.close(resolve));
}
