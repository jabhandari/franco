import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { buildQuebecListening } from './build-quebec-listening.mjs';
import { linkedAudioErrors, reviewContentItem } from '../server/linked-audio-editorial.js';
import { validateBatch } from '../server/content-contract.js';

const fixture = { query: { pages: Object.fromEntries(['bonjour', 'bonsoir'].map((word, index) => [index, {
  pageid: index + 1, title: `File:LL-Q150 (fra)-DenisdeShawi-${word}.wav`,
  imageinfo: [{ url: `https://upload.wikimedia.org/wikipedia/commons/test/${word}.wav`, duration: 1.3,
    descriptionurl: `https://commons.wikimedia.org/wiki/File:${word}.wav`,
    extmetadata: { License: { value: 'cc-by-sa-4.0' }, LicenseShortName: { value: 'CC BY-SA 4.0' }, LicenseUrl: { value: 'https://creativecommons.org/licenses/by-sa/4.0' }, Artist: { value: 'Speaker: DenisdeShawi; Recorder: DenisdeShawi' } } }],
}])) } };
const batch = await buildQuebecListening(async () => ({ ok: true, json: async () => fixture }));
assert.equal(batch.items.length, 2);
assert.equal(validateBatch(batch).valid, true);
assert.equal(batch.auto_publish, undefined);
for (const item of batch.items) {
  assert.equal(item.type, 'listen_repeat');
  assert.deepEqual(linkedAudioErrors(item), []);
  assert.equal(item.media[0].transcript, item.response.answer);
}
for (const change of [record => { record.license_verified = false; }, record => { record.license_id = 'CC-BY-NC-4.0'; }, record => { record.human_voice = false; }, record => { record.attribution = ''; }, record => { record.url += '?other'; }, record => { delete record.speaker_source_url; }]) {
  const invalid = structuredClone(batch);
  change(invalid.items[0].metadata.linked_audio[0]);
  assert.equal(validateBatch(invalid).valid, false);
  assert.equal(validateBatch({ ...invalid, auto_publish: true }).valid, false);
}
const missing = structuredClone(batch);
delete missing.items[0].metadata;
assert.equal(validateBatch(missing).valid, false);
// A human label such as 'Quebec' must trigger the guard like the 'quebec'
// slug: batch tags are raw labels, slugified only at ingestion.
const labelled = structuredClone(batch);
labelled.items[0].tags = labelled.items[0].tags.map(tag => tag === 'quebec' ? 'Quebec' : tag);
labelled.items[0].metadata.linked_audio[0].license_verified = false;
assert.equal(validateBatch(labelled).valid, false);
// An accented 'Québec' label must fold to 'quebec' (not 'qu-bec') at batch
// validation, and a row already stored as 'qu-bec' must stay guarded at
// approve/publish (approve/publish reads the stored slug, not the label).
for (const tag of ['Québec', 'qu-bec']) {
  const folded = structuredClone(batch);
  folded.items[0].tags = folded.items[0].tags.map(existing => existing === 'quebec' ? tag : existing);
  folded.items[0].metadata.linked_audio[0].license_verified = false;
  assert.equal(validateBatch(folded).valid, false);
  assert.notEqual(linkedAudioErrors(folded.items[0]), []);
}
const badFixture = structuredClone(fixture);
badFixture.query.pages[0].imageinfo[0].extmetadata.License.value = 'cc-by-nc-4.0';
await assert.rejects(() => buildQuebecListening(async () => ({ ok: true, json: async () => badFixture })), /Unverified/);

for (const action of ['approve', 'publish', 'reject']) {
  for (const verified of [true, false]) {
    const writes = [];
    const item = structuredClone(batch.items[0]);
    item.metadata.linked_audio[0].license_verified = verified;
    const query = async (sql, params) => {
      if (sql.startsWith('SELECT r.metadata_json')) return [{ metadata_json: item.metadata }];
      if (sql.startsWith('SELECT t.slug')) return [{ slug: 'quebec' }];
      if (sql.startsWith('SELECT kind,url')) return item.media;
      writes.push({ sql, params });
      return sql.startsWith('UPDATE') ? [{ id: 'test', status: params[0] }] : [];
    };
    const result = await reviewContentItem(query, 'test', action, 'review evidence');
    assert.equal(result.status, verified || action === 'reject' ? 200 : 422);
    assert.equal(writes.length, verified || action === 'reject' ? 2 : 0);
  }
}
// Ensure the live route uses the tested guard and retains the content:review gate.
const server = await readFile(new URL('../server/index.js', import.meta.url), 'utf8');
assert.match(server, /return 'content:review'/);
assert.match(server, /await reviewContentItem\(query, itemMatch\[1\], itemMatch\[2\]/);
console.log('Québec linked audio: generator, licence rejection, auto-publish, and approve/publish/reject checks passed.');
