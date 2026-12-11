// Local headless Chrome/CDP visual checks. Start built previews on 4173/4174
// and Chrome with --remote-debugging-port=9333 before running.
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
const directory = 'docs/seo/evidence/phase1';
const tabs = await (await fetch('http://127.0.0.1:9333/json')).json();
const socket = new WebSocket(tabs.find(tab => tab.type === 'page').webSocketDebuggerUrl);
await new Promise(resolve => { socket.onopen = resolve; });
let sequence = 0;
const pending = new Map();
socket.onmessage = event => {
  const message = JSON.parse(event.data);
  if (message.id) { pending.get(message.id)?.(message); pending.delete(message.id); }
};
const send = (method, params = {}) => new Promise((resolve, reject) => {
  const id = ++sequence;
  const timer = setTimeout(() => reject(new Error(`CDP timeout: ${method}`)), 15000);
  pending.set(id, message => { clearTimeout(timer); message.error ? reject(new Error(JSON.stringify(message.error))) : resolve(message.result); });
  socket.send(JSON.stringify({ id, method, params }));
});
async function evaluate(expression) {
  const result = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
  if (result.exceptionDetails) throw new Error(JSON.stringify(result.exceptionDetails));
  return result.result.value;
}
await mkdir(directory, { recursive: true });
await send('Page.enable');
async function navigate(url) {
  await send('Page.navigate', { url });
  for (let i = 0; i < 100; i++) {
    if (await evaluate(`location.href === ${JSON.stringify(url)} && document.readyState === 'complete'`)) return;
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  throw new Error(`Navigation timeout: ${url}`);
}
async function screenshot(name) {
  const result = await send('Page.captureScreenshot', { format: 'png' });
  await writeFile(`${directory}/${name}.png`, Buffer.from(result.data, 'base64'));
}
const paths = ['tef-vs-tcf-vs-delf-vs-dalf', 'tef-vs-tcf-canada', 'clb-7-nclc-7'];
const layouts = {};
for (const theme of ['light', 'dark']) {
  await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: theme }] });
  await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 1080, deviceScaleFactor: 1, mobile: false });
  // The guides did not exist at Phase 0. Capture its shared 404 document.
  await navigate('http://127.0.0.1:4174/404.html');
  await screenshot(`before-404-${theme}`);
  for (const path of paths) {
    await navigate(`http://127.0.0.1:4173/guides/${path}`);
    assert.equal(await evaluate('document.querySelectorAll("h1").length'), 1);
    assert.equal(await evaluate('getComputedStyle(document.querySelector("h1")).color'), await evaluate('getComputedStyle(document.querySelector(".guide-page")).color'), 'Heading must follow readable body paint');
    assert.ok(await evaluate('document.documentElement.scrollWidth <= innerWidth'));
    assert.equal(await evaluate('document.querySelectorAll(".guide-related a").length'), 2);
    layouts[`${path}-${theme}`] = await evaluate('({height: document.body.scrollHeight, headings: [...document.querySelectorAll("h1,h2")].map(e => e.getBoundingClientRect().top)})');
    await screenshot(`${path}-${theme}`);
    // Capture the score/format table state as well as the answer-first header.
    await evaluate('document.querySelector("table").scrollIntoView({block:"start"})');
    await screenshot(`${path}-table-${theme}`);
  }
}
for (const path of paths) assert.deepEqual(layouts[`${path}-light`], layouts[`${path}-dark`], 'Theme geometry must match');
await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
for (const path of paths) {
  await navigate(`http://127.0.0.1:4173/guides/${path}`);
  assert.ok(await evaluate('document.documentElement.scrollWidth <= innerWidth'), 'No page-level mobile overflow');
  await screenshot(`${path}-mobile`);
  await evaluate('document.querySelector("table").scrollIntoView({block:"start"})');
  assert.ok(await evaluate('document.querySelector(".guide-table-scroll").scrollWidth >= document.querySelector(".guide-table-scroll").clientWidth'));
  await screenshot(`${path}-table-mobile`);
}
await writeFile(`${directory}/layout-checks.json`, JSON.stringify(layouts, null, 2) + '\n');
socket.close();
console.log('PASS: desktop light/dark geometry, three mobile layouts, article/table screenshots');
