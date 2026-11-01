/** Test-only transport for environments where Chromium cannot reach loopback.
 * Node fetch reads the same preview responses; browser rendering still executes
 * the emitted HTML/CSS/JS. It does not emulate Cloudflare routing or redirects.
 */
export async function previewContext(browser, base, options = {}) {
  const context = await browser.newContext(options);
  if (process.env.PREVIEW_NODE_FETCH === '1') {
    const origin = new URL(base).origin;
    if (!['127.0.0.1', 'localhost'].includes(new URL(origin).hostname)) throw new Error('Preview transport only supports loopback');
    await context.route(origin + '/**', async route => {
      const request = route.request();
      const response = await fetch(request.url(), { method: request.method(), headers: request.headers(), body: request.postDataBuffer() || undefined });
      const headers = Object.fromEntries(response.headers);
      delete headers['content-encoding'];
      delete headers['content-length'];
      await route.fulfill({ status: response.status, headers, body: Buffer.from(await response.arrayBuffer()) });
    });
  }
  return context;
}
