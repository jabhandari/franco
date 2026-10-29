import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { checkPublicMeta } from './check-public-meta.mjs';

const root = resolve(process.argv[2] || '.');
const canonical = 'https://franco-dsh.pages.dev/welcome';
const pages = await checkPublicMeta(root);
assert.deepEqual(pages.map(page => page.file), ['welcome.html'], 'audit new public pages before extending this contract');
const html = await readFile(resolve(root, 'welcome.html'), 'utf8');
const scripts = [...html.matchAll(/<script\b[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/gi)];
assert.equal(scripts.length, 1);
const data = JSON.parse(scripts[0][1]);
assert.equal(data['@context'], 'https://schema.org');
assert.deepEqual(Object.keys(data).sort(), ['@context', '@graph']);
assert.equal(data['@graph'].length, 3);

// Focused schema.org conformance contract: Thing.name/description are Text,
// Thing.url is URL; WebSite.publisher and Course.provider accept Organization;
// Course inherits CreativeWork.educationalLevel (Text, URL or DefinedTerm).
// Sources: https://schema.org/{Organization,WebSite,Course,educationalLevel}.
// Exact property allowlists also prevent unsupported ratings/credential claims.
const properties = {
  Organization: ['@type', '@id', 'name', 'url'],
  WebSite: ['@type', '@id', 'name', 'url', 'publisher'],
  Course: ['@type', '@id', 'name', 'url', 'description', 'educationalLevel', 'provider'],
};
assert.deepEqual(data['@graph'].map(node => node['@type']), Object.keys(properties));
const ids = new Map(data['@graph'].map(node => [node['@id'], node]));
assert.equal(ids.size, 3);
for (const node of data['@graph']) {
  assert.deepEqual(Object.keys(node).sort(), properties[node['@type']].toSorted());
  assert.equal(node.url, pages[0].canonical);
  assert.equal(node.url, canonical);
  assert.equal(new URL(node['@id']).origin, new URL(canonical).origin);
  assert.equal(node['@id'].split('#')[0], canonical);
  assert.equal(typeof node.name, 'string');
  assert.ok(node.name.trim());
  for (const property of ['publisher', 'provider']) {
    if (!node[property]) continue;
    assert.deepEqual(Object.keys(node[property]), ['@id']);
    assert.equal(ids.get(node[property]['@id'])?.['@type'], 'Organization');
  }
}
assert.equal(data['@graph'][0].name, 'franco');
assert.equal(data['@graph'][1].name, 'franco');
const course = data['@graph'][2];
assert.equal(course.name, 'French lessons and practice');
assert.deepEqual(course.educationalLevel, ['CEFR A1', 'CEFR A2', 'CEFR B1', 'CEFR B2', 'CEFR C1', 'CEFR C2']);
const visible = root === process.cwd()
  ? await readFile(resolve('src/components/ui/LandingPage.tsx'), 'utf8')
  : html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '').replace(/<[^>]*>/g, ' ');
for (const sentence of course.description.split(/(?<=\.) /)) assert.ok(visible.includes(sentence), `claim missing from visible page: ${sentence}`);
assert.ok(visible.includes('CEFR'));
assert.ok(visible.includes('franco'));
assert.doesNotMatch(await readFile(resolve(root, 'index.html'), 'utf8'), /application\/ld\+json/i);
console.log('PASS: JSON.parse + focused schema.org type/property/range contract; 3 entities, zero errors; visible claims, canonical, metadata guard, SPA exclusion');

// Optional independent audit against the official downloaded vocabulary.
if (process.argv[3]) {
  const vocabulary = JSON.parse(await readFile(process.argv[3], 'utf8'));
  const terms = new Map(vocabulary['@graph'].map(term => [term['@id'], term]));
  const list = value => value ? (Array.isArray(value) ? value : [value]) : [];
  function inherits(type, parent) {
    return type === parent || list(terms.get(type)?.['rdfs:subClassOf']).some(base => inherits(base['@id'], parent));
  }
  for (const node of data['@graph']) {
    const type = `schema:${node['@type']}`;
    assert.ok(list(terms.get(type)?.['@type']).includes('rdfs:Class'));
    for (const [property, value] of Object.entries(node)) {
      if (property.startsWith('@')) continue;
      const term = terms.get(`schema:${property}`);
      assert.ok(term, `undefined property: ${property}`);
      assert.ok(list(term['schema:domainIncludes']).some(domain => inherits(type, domain['@id'])), `invalid domain: ${property}`);
      for (const item of list(value)) {
        const range = typeof item === 'string'
          ? (property === 'url' ? 'schema:URL' : 'schema:Text')
          : `schema:${ids.get(item['@id'])?.['@type']}`;
        assert.ok(list(term['schema:rangeIncludes']).some(allowed => inherits(range, allowed['@id'])), `invalid range: ${property}`);
      }
    }
  }
  console.log('PASS: official schema.org vocabulary class/property/domain/range audit; zero errors');
}
