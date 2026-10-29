import assert from 'node:assert/strict';
import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { checkPublicMeta } from './check-public-meta.mjs';

const root = await mkdtemp(join(process.cwd(), '.franco-meta-'));
const page = (title = 'Learn French', description = 'French lessons and practice', canonical = 'https://example.com/welcome') => `<head><title>${title}</title><meta name="description" content="${description}"><link rel="canonical" href="${canonical}"></head>`;
try {
  await writeFile(join(root, 'index.html'), '<head><title>Private SPA</title></head>');
  await writeFile(join(root, 'welcome.html'), page());
  await writeFile(join(root, '_redirects'), '/welcome /welcome.html 200\n/welcome/ /welcome.html 200\n/* /index.html 200');
  assert.equal((await checkPublicMeta(root)).length, 1, 'aliases must not duplicate the page; SPA excluded');
  await writeFile(join(root, 'google40822604564e2892.html'), 'google-site-verification: google40822604564e2892.html');
  assert.equal((await checkPublicMeta(root)).length, 1, 'Search Console verification token file is not a public page');
  for (const [html, error] of [
    [page('', 'Description'), /empty metadata/],
    [page().replace(/<title>.*?<\/title>/, ''), /one title/],
    [page().replace('</head>', '<title>Extra</title></head>'), /one title/],
    [page('Title', 'Description', ''), /empty metadata/],
    [page('Title', 'Description', 'https://example.com/welcome#part'), /fragment/],
    [page().replace(/<meta[^>]+>/, ''), /one description/],
    [page().replace(/<link[^>]+>/, ''), /one canonical/],
    [page('Title', '', 'https://example.com'), /empty metadata/],
    [page('Title', 'Description', '/welcome'), /Invalid URL/],
    [page('Title', 'Description', 'https://example.com/welcome?ref=test'), /query/],
    [page('Title', 'Description', 'https://example.com/welcome?'), /query/],
  ]) {
    await writeFile(join(root, 'welcome.html'), html);
    await assert.rejects(() => checkPublicMeta(root), error);
  }
  await writeFile(join(root, 'welcome.html'), page());
  for (const [html, error] of [
    [page('Learn French', 'Other description', 'https://example.com/about'), /duplicate title/],
    [page('About', 'French lessons and practice', 'https://example.com/about'), /duplicate description/],
    [page('About', 'Other description'), /duplicate canonical/],
  ]) {
    await writeFile(join(root, 'about.html'), html);
    await assert.rejects(() => checkPublicMeta(root), error);
  }
  await writeFile(join(root, 'about.html'), page('About franco', 'Our French learning mission', 'https://example.com/about'));
  assert.equal((await checkPublicMeta(root)).length, 2, 'future HTML page discovered automatically');
} finally {
  await rm(root, { recursive: true, force: true });
}
await checkPublicMeta(process.cwd());
console.log('PASS: public metadata guard, failure fixtures, aliases, discovery, source audit');
