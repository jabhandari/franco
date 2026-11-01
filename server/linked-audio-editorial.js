// Applied to Québec audio at batch validation and again at approve/publish.
const nonempty = value => typeof value === 'string' && Boolean(value.trim());
const https = value => { try { return new URL(value).protocol === 'https:'; } catch { return false; } };
const licenses = new Map([
  ['CC-BY-SA-4.0', 'https://creativecommons.org/licenses/by-sa/4.0/'],
  ['CC-BY-4.0', 'https://creativecommons.org/licenses/by/4.0/'],
  ['CC0-1.0', 'https://creativecommons.org/publicdomain/zero/1.0/'],
]);
// Same slug normalization as ingestion (server/index.js): batch tags are raw
// labels, so 'Quebec' must trigger this guard just like the stored 'quebec' slug.
// Diacritics are folded first, so 'Québec' maps to 'quebec', not 'qu-bec'.
// The pre-fold 'qu-bec' slug stays guarded too, so rows ingested before the
// fold are still covered at approve/publish.
const tagSlug = value => typeof value === 'string' ? value.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') : value;
export function linkedAudioErrors(item) {
  const audio = (item.media ?? []).filter(media => media?.kind === 'audio');
  if (!audio.length || !(item.tags ?? []).some(tag => tagSlug(tag) === 'quebec' || tagSlug(tag) === 'qu-bec')) return [];
  const evidence = item.metadata?.linked_audio;
  if (!Array.isArray(evidence) || evidence.length !== audio.length) return ['Each Québec audio clip requires individual licence evidence'];
  return audio.flatMap(media => {
    const record = evidence.find(entry => entry?.url === media.url);
    const errors = [];
    if (!https(media.url)) errors.push('Québec audio must be an external HTTPS URL');
    if (!record || record.license_verified !== true || record.human_voice !== true || !nonempty(record.verified_by) || !/^\d{4}-\d{2}-\d{2}$/.test(record.verified_on ?? '') || !https(record.source_url) || !https(record.speaker_source_url) || !nonempty(record.speaker) || !nonempty(record.attribution)) errors.push('Unverified Québec audio licence, human speaker, or attribution');
    if (!record || !licenses.has(record.license_id) || record.license_url !== licenses.get(record.license_id)) errors.push('Québec audio requires a supported open commercial-use licence');
    return errors;
  });
}

export async function reviewContentItem(query, id, action, note) {
  if (action !== 'reject') {
    const rows = await query('SELECT r.metadata_json FROM content_items i JOIN content_revisions r ON r.item_id=i.id AND r.revision=i.current_revision WHERE i.id=?', [id]);
    if (!rows[0]) return { status: 404, body: { error: 'Content item not found.' } };
    const tags = await query('SELECT t.slug FROM tags t JOIN content_tags ct ON ct.tag_id=t.id WHERE ct.item_id=?', [id]);
    const media = await query('SELECT kind,url FROM media_assets WHERE item_id=?', [id]);
    const errors = linkedAudioErrors({ tags: tags.map(tag => tag.slug), media, metadata: rows[0].metadata_json });
    if (errors.length) return { status: 422, body: { error: 'Linked audio editorial validation failed.', errors } };
  }
  const status = action === 'approve' ? 'approved' : action === 'publish' ? 'published' : 'rejected';
  const rows = await query('UPDATE content_items SET status=?,updated_at=NOW() WHERE id=? RETURNING id,status', [status, id]);
  if (!rows[0]) return { status: 404, body: { error: 'Content item not found.' } };
  const { randomUUID } = await import('node:crypto');
  await query('INSERT INTO content_reviews(id,item_id,action,reviewer,note) VALUES(?,?,?,?,?)', [randomUUID(), id, action, 'content-api-key', note ?? null]);
  return { status: 200, body: rows[0] };
}
