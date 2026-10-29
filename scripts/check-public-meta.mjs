import assert from 'node:assert/strict';
import { readdir, readFile, realpath } from 'node:fs/promises';
import { resolve, relative } from 'node:path';
import { pathToFileURL } from 'node:url';

// Public documents are standalone HTML entries. index.html is the auth-gated
// SPA, never a public SEO page. Google Search Console verification files are
// also not pages: they carry a .html suffix but contain only a plain-text
// token (e.g. public/google40822604564e2892.html), so they are excluded by
// name. Discover files rather than hard-code /welcome; rewrites such as
// /welcome and /welcome/ share one file and are checked once.
export async function checkPublicMeta(root) {
  const files = new Set();
  async function discover(directory) {
    for (const entry of await readdir(directory, { withFileTypes: true })) {
      if (['node_modules', '.git', 'dist', 'coverage', '.agents', '.codex'].includes(entry.name)) continue;
      const file = resolve(directory, entry.name);
      if (entry.isDirectory()) await discover(file);
      else if (entry.name.endsWith('.html') && file !== resolve(root, 'index.html') && !/^google[0-9a-f]+\.html$/.test(entry.name)) files.add(await realpath(file));
    }
  }
  await discover(resolve(root));
  assert.ok(files.size, 'No public HTML pages found');
  const titles = new Set();
  const descriptions = new Set();
  const canonicals = new Set();
  const pages = [];
  for (const file of [...files].sort()) {
    const html = (await readFile(file, 'utf8')).replace(/<!--[\s\S]*?-->/g, '');
    const head = html.match(/<head\b[^>]*>([\s\S]*?)<\/head>/i)?.[1] || '';
    const attrs = tag => Object.fromEntries([...tag.matchAll(/([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/g)].map(match => [match[1].toLowerCase(), match[2] ?? match[3] ?? match[4]]));
    const tags = [...head.matchAll(/<(meta|link)\b[^>]*>/gi)].map(match => ({ tag: match[1].toLowerCase(), ...attrs(match[0]) }));
    const titleTags = [...head.matchAll(/<title\b[^>]*>([\s\S]*?)<\/title>/gi)];
    const descriptionTags = tags.filter(tag => tag.tag === 'meta' && tag.name?.toLowerCase() === 'description');
    const canonicalTags = tags.filter(tag => tag.tag === 'link' && tag.rel?.toLowerCase().split(/\s+/).includes('canonical'));
    const label = relative(root, file);
    assert.equal(titleTags.length, 1, `${label}: expected one title`);
    assert.equal(descriptionTags.length, 1, `${label}: expected one description`);
    assert.equal(canonicalTags.length, 1, `${label}: expected one canonical`);
    const title = titleTags[0][1].trim();
    const description = descriptionTags[0].content?.trim();
    const canonical = canonicalTags[0].href?.trim();
    assert.ok(title && description && canonical, `${label}: empty metadata`);
    const url = new URL(canonical);
    assert.ok(['https:', 'http:'].includes(url.protocol), `${label}: canonical must be an absolute HTTP URL`);
    assert.ok(!canonical.includes('?') && !canonical.includes('#'), `${label}: canonical contains query or fragment`);
    for (const [value, seen, field] of [[title, titles, 'title'], [description, descriptions, 'description'], [url.href, canonicals, 'canonical']]) {
      const key = value.replace(/\s+/g, ' ').toLowerCase();
      assert.ok(!seen.has(key), `${label}: duplicate ${field}: ${value}`);
      seen.add(key);
    }
    pages.push({ file: label, title, description, canonical });
  }
  return pages;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const pages = await checkPublicMeta(resolve(process.argv[2] || 'dist'));
  console.log(JSON.stringify(pages, null, 2));
  console.log(`PASS: metadata for ${pages.length} public page(s); file aliases counted once; SPA excluded`);
}
