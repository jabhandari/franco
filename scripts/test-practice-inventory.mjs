import assert from 'node:assert/strict';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { JSDOM } from 'jsdom';
import { build } from 'esbuild';
// Bundle the real hook and transport with Vite's environment boundary defined.
// React stays shared with the test renderer so hook dispatch uses one instance.
const built = await build({ entryPoints: ['src/hooks/usePracticeInventory.ts'], bundle: true,
  write: false, format: 'esm', platform: 'node', define: { 'import.meta.env': '{}' },
  plugins: [{ name: 'shared-react', setup(builder) {
    builder.onResolve({ filter: /^react$/ }, () => ({ path: import.meta.resolve('react'), external: true }));
  } }],
});
const { usePracticeInventory } = await import(`data:text/javascript;base64,${Buffer.from(built.outputFiles[0].text).toString('base64')}`);

const dom = new JSDOM('<div id="root"></div>', { url: 'http://localhost' });
globalThis.window = dom.window;
globalThis.document = dom.window.document;
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const originalFetch = globalThis.fetch;
const calls = [];
let inventory;
let fail = false;
globalThis.fetch = async url => {
  const path = String(url);
  calls.push(path);
  assert(path.startsWith('/api/content/v1/items?'), `Unexpected inventory request: ${path}`);
  if (fail) return new Response(JSON.stringify({ error: 'Inventory unavailable' }), { status: 503 });
  const params = new URL(path, 'http://localhost').searchParams;
  const offset = Number(params.get('offset'));
  return new Response(JSON.stringify({ items: [{ id: `reading-${offset}`, type: 'reading' }], total: 81 }), { status: 200 });
};
const root = createRoot(document.getElementById('root'));
function Probe({ enabled = true, filters = [] }) {
  // Stable filters mirror the state-owned array passed by Practice.
  inventory = usePracticeInventory('lire', 'A1', enabled, 'test-token', filters);
  return null;
}
const filters = [];
try {
  await act(async () => root.render(React.createElement(Probe, { enabled: false, filters })));
  assert.equal(calls.length, 0);
  await act(async () => root.render(React.createElement(Probe, { filters })));
  assert.equal(calls.length, 1);
  assert.equal(inventory.total, 81);
  assert.equal(inventory.pageCount, 3);
  assert.equal(inventory.items[0].id, 'reading-0');
  await act(async () => inventory.goToPage(1));
  assert.equal(inventory.items[0].id, 'reading-40');
  assert.equal(inventory.total, 81);
  assert.equal(inventory.page, 1);
  assert.equal(calls.length, 2);
  const foreignFilters = ['writing_prompt'];
  await act(async () => root.render(React.createElement(Probe, { filters: foreignFilters })));
  assert.equal(calls.length, 2, 'Foreign subtype must not request unfiltered content');
  assert.equal(inventory.total, 0);
  assert.deepEqual(inventory.items, []);
  fail = true;
  await act(async () => root.render(React.createElement(Probe, { filters })));
  assert.equal(inventory.error, 'Inventory unavailable');
  assert.equal(inventory.total, 0);
  assert.equal(inventory.loading, false);
  fail=false;
  await act(async()=>inventory.retry());
  assert.equal(inventory.items[0].id,'reading-0','Initial failure can be retried');
  fail=true;
  await act(async()=>inventory.goToPage(1));
  assert.equal(inventory.items[0].id,'reading-0','Failed pagination retains current exercise data');
  assert.equal(inventory.page,0);
  assert.equal(inventory.pageError,'Inventory unavailable');
  fail=false;
  await act(async()=>inventory.retryPage());
  assert.equal(inventory.page,1,'Retry targets the failed page');
  assert.equal(inventory.items[0].id,'reading-40');
  console.log('Practice inventory: content-only requests, counts, pagination, filters and error handling passed');
} finally {
  await act(async () => root.unmount());
  globalThis.fetch = originalFetch;
  dom.window.close();
}
