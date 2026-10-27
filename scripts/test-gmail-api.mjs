import assert from 'node:assert/strict';
import { mock } from 'node:test';
import { inspect } from 'node:util';
import { sendMail, emailConfigured } from '../server/email.js';

const names = ['EMAIL_PROVIDER', 'EMAIL_FROM', 'GMAIL_CLIENT_ID', 'GMAIL_CLIENT_SECRET', 'GMAIL_REFRESH_TOKEN'];
const saved = Object.fromEntries(names.map(name => [name, process.env[name]]));
const config = { EMAIL_PROVIDER: 'gmail-api', EMAIL_FROM: 'Franco <sender@gmail.com>', GMAIL_CLIENT_ID: 'client-fixture', GMAIL_CLIENT_SECRET: 'secret-fixture', GMAIL_REFRESH_TOKEN: 'refresh-fixture' };
const message = { to: 'external@example.net', subject: 'Verify your email', text: 'https://example.com/verify?token=verify-fixture', html: '<p>reset-fixture</p>' };
const privateValues = ['client-fixture', 'secret-fixture', 'refresh-fixture', 'access-fixture', 'verify-fixture', 'reset-fixture', message.to];
let calls = [], oauthStatus = 200, sendStatus = 200, oauthBody = { access_token: 'access-fixture' }, sendBody = { id: 'message-id' }, failure;
const logs = [];
const logMocks = ['log', 'warn', 'error', 'debug'].map(method => mock.method(console, method, (...args) => logs.push(inspect(args))));
const fetchMock = mock.method(globalThis, 'fetch', async (url, options) => {
  calls.push({ url, options });
  assert.equal(options.redirect, 'error');
  assert(options.signal instanceof AbortSignal);
  assert.equal(options.signal.aborted, false);
  if (url === 'https://oauth2.googleapis.com/token') {
    if (failure === 'oauth') throw new Error(privateValues.join(' '));
    return new Response(JSON.stringify(oauthBody), { status: oauthStatus });
  }
  assert.equal(url, 'https://gmail.googleapis.com/gmail/v1/users/me/messages/send');
  if (failure === 'send') throw new Error(privateValues.join(' '));
  return new Response(JSON.stringify(sendBody), { status: sendStatus });
});
/** Isolate OAuth provider settings and captured requests for each scenario. */
function configure(values) {
  for (const name of names) delete process.env[name];
  Object.assign(process.env, values);
  calls = [];
}
/** Verify diagnostics expose only trusted stage labels and no secret data. */
async function fails(stage) {
  await assert.rejects(sendMail(message), error => {
    assert.equal(error.message, `Gmail API delivery failed (${stage}).`);
    assert.equal(error.cause, undefined);
    for (const value of privateValues) assert(!inspect(error).includes(value));
    return true;
  });
}
try {
  for (const name of names.slice(1)) {
    configure({ ...config, [name]: ' ' });
    assert.equal(emailConfigured(), false);
    await assert.rejects(sendMail(message), { message: `${name} is required for Gmail API.` });
    assert.equal(calls.length, 0);
  }
  configure(config);
  assert.equal(emailConfigured(), true);
  await sendMail(message);
  assert.equal(calls.length, 2);
  assert.equal(calls[0].options.method, 'POST');
  assert.equal(calls[0].options.headers['content-type'], 'application/x-www-form-urlencoded');
  assert.deepEqual(Object.fromEntries(calls[0].options.body), {
    client_id: config.GMAIL_CLIENT_ID, client_secret: config.GMAIL_CLIENT_SECRET,
    refresh_token: config.GMAIL_REFRESH_TOKEN, grant_type: 'refresh_token',
  });
  assert.equal(calls[1].options.method, 'POST');
  assert.equal(calls[1].options.headers.authorization, 'Bearer access-fixture');
  const raw = JSON.parse(calls[1].options.body).raw;
  assert.match(raw, /^[A-Za-z0-9_-]+$/);
  const mime = Buffer.from(raw, 'base64url').toString();
  assert.match(mime, /From: Franco <sender@gmail.com>/);
  assert.match(mime, /To: external@example.net/);
  assert.match(mime, /Subject: Verify your email/);
  assert.match(mime, /multipart\/alternative/);
  assert.match(mime, /verify-fixture/);
  assert.match(mime, /reset-fixture/);
  for (const status of [400, 401, 403, 429, 500]) {
    oauthStatus = status; oauthBody = { error: privateValues.join(' ') }; calls = [];
    await fails(`oauth_http_${status}`);
    assert.equal(calls.length, 1); // No send or automatic retry after failed refresh.
  }
  oauthStatus = 200;
  for (const body of [{}, { access_token: '' }, { access_token: 123 }]) {
    oauthBody = body;
    await fails('oauth_response');
  }
  oauthBody = { access_token: 'access-fixture' };
  for (const status of [400, 401, 403, 429, 500]) {
    sendStatus = status; sendBody = { error: privateValues.join(' ') }; calls = [];
    await fails(`send_http_${status}`);
    assert.equal(calls.length, 2);
  }
  sendStatus = 200; sendBody = {};
  await fails('send_response');
  for (const stage of ['oauth', 'send']) {
    failure = stage;
    await fails(`${stage}_connection`);
  }
  assert.equal(logs.length, 0, 'Credentials, Google errors and email content must never be logged.');
} finally {
  fetchMock.mock.restore();
  for (const entry of logMocks) entry.mock.restore();
  for (const name of names) {
    if (saved[name] === undefined) delete process.env[name];
    else process.env[name] = saved[name];
  }
}
console.log('Gmail API OK: config, OAuth refresh, HTTPS MIME send, safe status/network errors, no retries or secret logging.');
