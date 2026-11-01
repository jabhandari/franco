# FRA-204 Québec vocabulary batch

156 original exercises: 52 contextual France ↔ Québec contrasts, each practiced
with multiple choice, cloze and word order. CEFR estimates: A1–B1. All reference
the existing Everyday Vocabulary concept (`A1-12`), carry `quebec` and a CEFR
tag, and preserve the France form in the title, prompt and metadata. The complete Québec example
is stored in metadata; exercises mask the target instead of displaying the key.

Generate and validate locally (no network, credentials, ingest or publication):

```sh
node scripts/generate-quebec-vocab.mjs
node scripts/test-quebec-vocab.mjs
```

Output: `content/batches/fra204-quebec-vocab.v1.json` (gitignored, never commit).
The recipe is the tracked source; the DB becomes the source of truth after ingest.
Stable source, external IDs and idempotency key make regeneration reproducible.
`auto_publish: false` leaves future ingest in the existing review queue.
No content endpoint was called for this ticket.

## Editorial scope

Agent editorial review checked all 52 pairs, original example sentences,
register/sense notes and the resulting 156 answer keys. CEFR levels are agent
estimates (`method: model`), not human certification. Formal queue approval is
still required after the orchestrator ingests the batch.

The script runs the existing `validateBatch` and editorial `provenanceErrors`
validators. Curriculum `lessonErrors` is inapplicable: these are content.v1
exercises, not eight-section curriculum lesson packs. Additional checks cover
unique IDs, known repository concept slugs, Québec/CEFR tags, original rights,
correct and incorrect answers through the production evaluator, word banks,
cloze keys, and absence of audio. Regression tests run through `npm test`.

Meaning boundaries are explicit: *magasiner* is shopping, *faire l’épicerie*
is grocery shopping, and *dépanneur* is a convenience shop. *Bleuet* identifies
the North American fruit rather than asserting botanical identity with European
myrtilles. Shared words such as *courriel*, *divan* and *canneberge* are described
as also used in France. Familiar forms are marked, not presented as formal norms.

All sentences, prompts and usage notes were authored for Franco. No definitions,
example sentences or audio were imported. Reference checks only (no permission
to reproduce these sites is assumed):

- [OQLF tourism vocabulary](https://www.oqlf.gouv.qc.ca/ressources/bibliotheque/dictionnaires/VocabulairesPDF/vocabulaire-tourisme.pdf): Québec convenience-shop terminology.
- [Québec immigration clothing lexicon](https://referencesfrancisation.immigration-quebec.gouv.qc.ca/moodle_ref/pluginfile.php/1/block_public_files/files/Catalogue/PDF/DA%20Cahiers/Cahier%203/09%20Outils/09T3S1_DA_Cahier3_Outils_lexiquevetement.pdf): clothing terms.
- [Québec City lexical guide](https://www.quebec-cite.com/fr/ville-quebec/expressions-quebecoises): everyday lexical senses, including meal names.

## Integration handoff

FRA-203's regional filter is absent on this branch. All items have `quebec`;
none have the `france` tag. After ingest, verify Québec and Both include these
items and France excludes them, without replacing existing France content.
Live concept availability and filter behavior require integration verification;
local concept checks use the repository curriculum seed definitions.

No new pipeline stage, service, audio hosting, dependency or paid usage is added.
