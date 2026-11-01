// Metadata only: never fetch, proxy, transcribe, or store audio bytes.
import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { validateBatch } from '../server/content-contract.js';

export async function buildQuebecListening(fetchMetadata = fetch) {
  const words = ['bonjour', 'bonsoir'];
  const titles = words.map(word => `File:LL-Q150 (fra)-DenisdeShawi-${word}.wav`);
  const endpoint = new URL('https://commons.wikimedia.org/w/api.php');
  endpoint.search = new URLSearchParams({ action: 'query', format: 'json', prop: 'imageinfo', iiprop: 'url|extmetadata|size', titles: titles.join('|') }).toString();
  const response = await fetchMetadata(endpoint, { headers: { 'User-Agent': 'Franco/1.0 (open educational audio metadata verification)' }, signal: AbortSignal.timeout(30000) });
  if (!response.ok) throw new Error(`Commons metadata HTTP ${response.status}`);
  const data = await response.json();
  const pages = Object.values(data.query.pages);
  const items = words.map((word, index) => {
    const page = pages.find(page => page.title === titles[index]);
    const info = page?.imageinfo?.[0];
    const metadata = info?.extmetadata;
    if (!info || metadata?.License?.value !== 'cc-by-sa-4.0' || metadata?.LicenseShortName?.value !== 'CC BY-SA 4.0' || metadata?.LicenseUrl?.value.replace(/\/$/, '') !== 'https://creativecommons.org/licenses/by-sa/4.0' || !metadata?.Artist?.value.includes('Speaker:') || !metadata.Artist.value.includes('DenisdeShawi') || metadata?.Restrictions?.value) throw new Error(`Unverified individual licence/speaker: ${word}`);
    const url = new URL(info.url);
    if (url.protocol !== 'https:' || url.hostname !== 'upload.wikimedia.org') throw new Error('Expected Wikimedia-hosted audio');
    url.search = '';
    const attribution = `${word} — DenisdeShawi (speaker and recorder), Lingua Libre / Wikimedia Commons, CC BY-SA 4.0; ${info.descriptionurl}; https://creativecommons.org/licenses/by-sa/4.0/ . Audio unchanged; single-word transcript by Franco under the same licence.`;
    return {
      external_id: `fra-206-denisdeshawi-${word}`, type: 'listen_repeat',
      title: 'Québec : écoute et dictée', prompt: 'Écoutez le mot, puis écrivez ce que vous entendez ou répétez-le.',
      instructions: attribution,
      cefr: { level: 'A1', method: 'heuristic', evidence: 'Single familiar greeting; level and listening quality require editorial review.' },
      response: { answer: word }, evaluation: { mode: 'normalized_text', case_sensitive: false },
      tags: ['quebec', 'listening', 'dictation', 'human-audio'],
      media: [{ kind: 'audio', url: url.href, duration_seconds: info.duration, transcript: word }],
      metadata: { linked_audio: [{ url: url.href, source_url: info.descriptionurl, commons_page_id: page.pageid,
        speaker: 'DenisdeShawi', speaker_source_url: 'https://fr.wiktionary.org/wiki/Utilisateur:DenisdeShawi',
        region: 'Shawinigan, Québec', human_voice: true, license_id: 'CC-BY-SA-4.0',
        license_url: 'https://creativecommons.org/licenses/by-sa/4.0/', attribution,
        license_verified: true, verified_by: 'FRA-206 Commons per-file metadata check', verified_on: new Date().toISOString().slice(0, 10),
        transcript_license_id: 'CC-BY-SA-4.0', changes: 'Audio unchanged; single-word transcript added.' }] },
    };
  });
  const batch = {
    schema_version: 'content.v1', batch_id: 'fra-206-quebec-listening-v1', idempotency_key: 'fra-206-quebec-listening-v1',
    source: { id: 'lingua-libre-quebec', name: 'Lingua Libre — Québec (DenisdeShawi)', url: 'https://commons.wikimedia.org/wiki/Category:Lingua_Libre_pronunciation_by_DenisdeShawi', license: 'CC-BY-SA-4.0', attribution: 'DenisdeShawi, Lingua Libre / Wikimedia Commons. Individual file credits and licence links accompany every item.' }, items,
  };
  const validation = validateBatch(batch);
  if (!validation.valid) throw new Error(JSON.stringify(validation.errors));
  return batch;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const batch = await buildQuebecListening();
  const path = 'content/batches/fra-206-quebec-listening.json';
  await mkdir('content/batches', { recursive: true });
  await writeFile(path, JSON.stringify(batch, null, 2) + '\n');
  console.log(`${path}: ${batch.items.length} clips; individual licences and content.v1 editorial validation passed. Not ingested.`);
}
