// Original Franco exercises. Offline only: no API, database or provider access.
// node scripts/generate-varied-questions.mjs [--check] [--corpus snapshot.json]
// --corpus accepts an offline content.v1 batch or { content_items: [...] } export.
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { resolve, join } from 'node:path';
import { validateBatch } from '../server/content-contract.js';
import { evaluate } from '../server/evaluate.js';
import { normalizeQuestionText, questionSignature } from '../server/question-duplicates.js';

// level | teaching point / explicit restriction | one bracketed word
const clozeSource = `A1|Présent : être|Nous [sommes] dans la cuisine.
A1|Présent : avoir|Tu [as] un vélo rouge.
A1|Présent : aller|Vous [allez] au marché.
A1|Présent de faire|Je [fais] une tarte.
A1|Présent de prendre|Elle [prend] le bus scolaire.
A1|Présent de parler|Ils [parlent] français avec leur mère.
A1|Accord de petit|La [petite] souris dort.
A1|Accord de vert|Les pommes sont [vertes].
A1|Accord de nouveau|Voici une [nouvelle] élève.
A1|Négation ne…pas : premier mot|Je [ne] regarde pas la télévision.
A1|Négation ne…pas : dernier mot|Le magasin ne ferme [pas] à midi.
A1|Préposition devant un nom de ville : à ou en|Ma sœur habite [à] Lyon.
A1|Préposition devant un pays féminin : à ou en|Nous vivons [en] Belgique.
A1|Préposition devant une personne : à ou chez|Je mange [chez] ma tante.
A1|Complément de venir : de ou à|Le train vient [de] Marseille.
A2|Passé composé de finir : participe passé|Nous avons [fini] notre repas.
A2|Passé composé : arriver : participe passé|Les deux voyageuses sont [arrivées] ensemble.
A2|Passé composé de partir : auxiliaire|Mon frère [est] parti hier.
A2|Imparfait de jouer|Enfant, je [jouais] aux billes.
A2|Imparfait : être|La rue [était] calme autrefois.
A2|Futur simple de visiter|Demain, nous [visiterons] ce château.
A2|Futur simple : avoir|Tu [auras] bientôt dix-huit ans.
A2|Depuis ou pendant : action toujours en cours|Elle travaille ici [depuis] trois ans et compte rester.
A2|Depuis ou pendant : durée terminée|Hier, nous avons attendu [pendant] deux heures avant de partir.
A2|Pour ou depuis : durée prévue|Il louera ce studio [pour] six mois à partir de lundi.
A2|Pronom y ou en|Tu vas à la piscine ? Oui, j'[y] vais.
A2|Pronom y ou en|Vous voulez du pain ? Oui, nous [en] voulons.
A2|Pronom COD pour remplacer la valise|Tu cherches la valise ? Je [la] cherche aussi.
A2|Pronom COI pour remplacer à mes voisins|Je parle à mes voisins : je [leur] parle du jardin.
A2|Relatif qui ou que|Le boulanger [qui] travaille ici est gentil.
B1|Relatif qui ou que|Le roman [que] tu lis appartient à Nora.
B1|Relatif dont ou où|Voici le village [où] mes parents sont nés.
B1|Relatif dont ou que|Le matériel [dont] nous avons besoin coûte cher.
B1|Subjonctif présent : être|Il faut que vous [soyez] patients.
B1|Subjonctif présent de faire|Je souhaite que tu [fasses] une pause.
B1|Subjonctif présent : aller|Il est nécessaire que nous [allions] au bureau.
B1|Accord de partir au passé composé|Élise et Manon sont [parties] avant le déjeuner.
B1|Accord de préparer avec avoir|Les tartes que Paul a [préparées] sont délicieuses.
B1|Accord de lire avec avoir|Les articles que tu as [lus] expliquent ce phénomène.
B1|Imparfait de pouvoir|Avant les travaux, on [pouvait] entrer par cette porte.
B1|Futur simple : envoyer|La secrétaire [enverra] le contrat demain.
B1|Négation ne…jamais : dernier mot|Il ne ment [jamais] : il dit toujours la vérité.
B1|Pronom COI pour remplacer à son médecin|Anna téléphone à son médecin : elle [lui] téléphone chaque mois.
B1|Pronom en ou y|Tu te souviens de cette fête ? Oui, je m'[en] souviens.
B1|Préposition exigée par réussir|Malgré le bruit, nous avons réussi [à] dormir.
B2|Subjonctif présent de résoudre|Il faut que le comité [résolve] ce conflit.
B2|Subjonctif présent : acquérir|Il est essentiel que chacun [acquière] ces compétences.
B2|Subjonctif présent de savoir|Bien que Léa [sache] la réponse, elle hésite à parler.
B2|Subjonctif présent de valoir|Je doute que cette proposition [vaille] la peine.
B2|Subjonctif présent de pouvoir|Il faut que nous [puissions] justifier cette décision.
B2|Accord de prendre avec avoir|Les mesures que la mairie a [prises] restent insuffisantes.
B2|Accord : adresser : participe d'un verbe pronominal réciproque|Les excuses que ces collègues se sont [adressées] ont apaisé le conflit.
B2|Accord de voir avec avoir|Les candidates que le jury a [vues] étaient bien préparées.
B2|Accord de se parler : participe passé|Les deux directrices se sont [parlé] sans intermédiaire.
B2|Relatif dont ou que|Cette chercheuse, [dont] les travaux sont reconnus, dirige le laboratoire.
B2|Relatif où ou dont|Nous approchons du moment [où] tout devra être décidé.
B2|Pronom en ou y après tenir à|Ce principe est essentiel : nous [y] tenons.
B2|Pronom COI dans le groupe le leur|Ce dossier appartient aux avocats : veuillez le [leur] remettre.
B2|Futur simple de maintenir|Selon le programme annoncé, les organisateurs [maintiendront] la cérémonie.
B2|Imparfait de conclure|À cette époque, chaque rapport [concluait] à la nécessité d'une réforme.`;

// Fixed opening and closing chunks are part of the task, not alternative answers.
// level | topic | sentence | required opening | required ending
const orderSource = `A1|ordre de base|Le bébé boit du lait.|Le bébé|du lait.
A1|ordre de base|Ma voisine aime le chocolat.|Ma voisine|le chocolat.
A1|ordre de base|Nous avons un petit chien.|Nous avons|chien.
A1|adjectif après le nom|Voici une chemise bleue.|Voici|bleue.
A1|adjectif avant le nom|C'est une grande maison.|C'est|maison.
A1|accord et place|Les fleurs jaunes sont belles.|Les fleurs|belles.
A1|négation|Je ne mange pas de viande.|Je|de viande.
A1|négation|Tu ne portes pas de lunettes.|Tu|de lunettes.
A1|question avec est-ce que|Est-ce que vous aimez le fromage ?|Est-ce que|le fromage ?
A1|question avec quel|Quel est ton prénom ?|Quel|prénom ?
A1|question avec où|Où est la gare ?|Où|gare ?
A1|ordre de base|Mon père prépare la soupe.|Mon père|la soupe.
A1|préposition|La clé est dans le sac.|La clé|le sac.
A1|adjectif possessif|Voici mon nouveau cahier.|Voici|cahier.
A1|question avec combien|Combien coûte cette robe ?|Combien|robe ?
A2|passé composé négatif|Elle n'a pas fermé la fenêtre.|Elle|la fenêtre.
A2|passé composé|Les touristes sont arrivés à pied.|Les touristes|à pied.
A2|futur proche négatif|Nous n'allons pas vendre notre voiture.|Nous|notre voiture.
A2|pronom COD|Je la regarde sans parler.|Je|sans parler.
A2|pronom COI|Tu lui téléphones pour confirmer.|Tu|pour confirmer.
A2|pronom en|Nous en voulons deux.|Nous|deux.
A2|pronom y|Elle y va avec sa sœur.|Elle|avec sa sœur.
A2|question avec est-ce que|Pourquoi est-ce que tu pleures ?|Pourquoi est-ce que|pleures ?
A2|question avec inversion|Avez-vous réservé une table ?|Avez-vous|une table ?
A2|adjectif avant le nom|Il porte un vieux manteau.|Il porte|manteau.
A2|adjectif après le nom|Nous achetons des assiettes rondes.|Nous achetons|rondes.
A2|négation avec rien|Je ne trouve rien dans cette boîte.|Je|dans cette boîte.
A2|infinitif après vouloir|Vous voulez apprendre à nager.|Vous voulez|nager.
A2|relatif qui|La femme qui chante est ma tante.|La femme|ma tante.
A2|relatif que|Le sac que tu portes est lourd.|Le sac|lourd.
B1|double pronom COD COI|Je le lui prête sans hésiter.|Je|sans hésiter.
B1|double pronom COD COI|Nous la leur envoyons par courrier.|Nous|par courrier.
B1|double pronom négatif|Elle ne le lui donne pas.|Elle|pas.
B1|pronom et infinitif|Tu dois me le rendre.|Tu dois|rendre.
B1|pronom et passé composé|Il nous les a montrés.|Il|montrés.
B1|double pronom et futur proche|Vous allez me le prêter.|Vous|prêter.
B1|impératif négatif|Ne me le cache pas.|Ne|pas.
B1|négation avec plus|Nous ne mangeons plus de sucre.|Nous|de sucre.
B1|négation avec jamais|Elle n'a jamais vu la mer.|Elle|la mer.
B1|relatif dont|Le peintre dont je parle expose ici.|Le peintre|expose ici.
B1|relatif où|La ville où elle vit est immense.|La ville|est immense.
B1|subjonctif|Il faut que tu sois prudent.|Il faut|prudent.
B1|question avec inversion|Pourquoi avez-vous refusé cette offre ?|Pourquoi|cette offre ?
B1|adjectif avant le nom|Ce fut une excellente surprise.|Ce fut|surprise.
B1|adjectif après le nom|Elle cherche une solution efficace.|Elle cherche|efficace.
B2|double pronom et négation|Nous ne le leur avons pas reproché.|Nous|reproché.
B2|double pronom et subjonctif|Il faut que vous le lui expliquiez.|Il faut|expliquiez.
B2|double pronom et infinitif|Elle refuse de nous les confier.|Elle refuse|confier.
B2|pronoms lui et en|Je lui en ai proposé trois.|Je|trois.
B2|pronoms y et en|Il y en avait plusieurs.|Il|plusieurs.
B2|pronoms lui et en avec infinitif|Vous devriez lui en parler.|Vous|parler.
B2|impératif négatif avec en|Ne lui en donnez plus.|Ne|plus.
B2|infinitif négatif|Elle regrette de ne pas avoir insisté.|Elle regrette|insisté.
B2|relatif composé|La méthode à laquelle je pense est fiable.|La méthode|est fiable.
B2|relatif dont|Le témoin dont le récit nous inquiète a disparu.|Le témoin|a disparu.
B2|concession et subjonctif|Bien que ce soit difficile, nous persévérons.|Bien que|nous persévérons.
B2|restriction ne…que|Cette mesure ne concerne que les résidents.|Cette mesure|les résidents.
B2|question avec inversion complexe|Cette décision est-elle vraiment définitive ?|Cette décision|définitive ?
B2|accord avec COD antéposé|Les lettres que nous avons reçues sont illisibles.|Les lettres|sont illisibles.
B2|double pronom au futur|Vous devrez le leur annoncer.|Vous devrez|annoncer.`;

export const SEED = 1202026;
const batchId = 'fra-varied-questions-v1';
const output = new URL('../content/batches/fra-varied-questions.v1.json', import.meta.url);
const gradeContentItem = (item, answer) => evaluate({ response_json: item.response, evaluation_json: item.evaluation }, answer);
function shuffle(tokens, seed) {
  const result = [...tokens];
  let state = seed >>> 0;
  for (let i = result.length - 1; i > 0; i--) {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0;
    const j = state % (i + 1);
    [result[i], result[j]] = [result[j], result[i]];
  }
  if (result.join(' ') === tokens.join(' ')) result.push(result.shift());
  return result;
}
function base(level, type, index, topic, sentence) {
  return {
    external_id: `fra-varied-${level.toLowerCase()}-${type}-${String(index + 1).padStart(2, '0')}`,
    type, title: topic,
    cefr: { level, method: 'model', confidence: 0.75,
      evidence: 'Editorial estimate from grammar complexity and task constraints; not a certified assessment.' },
    tags: ['both', `cefr-${level.toLowerCase()}`, 'grammar', 'original-varied-v1'],
    metadata: { example: sentence, teaching_point: topic, shuffle_seed: SEED,
      provenance: { kind: 'original', source_author: 'Franco', license_id: 'original',
        attribution_text: 'Original Franco authored grammar exercises; no exam questions or source examples copied.' } },
  };
}
export function buildBatch() {
  const cloze = clozeSource.split('\n').map((line, i) => {
    const [level, topic, marked] = line.split('|');
    const match = marked.match(/\[([^\]]+)\]/u);
    assert.ok(match, line);
    const answer = match[1];
    const context = marked.replace(match[0], '____');
    return { ...base(level, 'cloze', i, topic, marked.replace(match[0], answer)),
      context, prompt: `${topic}. Complétez avec un seul mot : ${context}`,
      response: { answer }, evaluation: { mode: 'normalized_text' } };
  });
  const order = orderSource.split('\n').map((line, i) => {
    const [level, topic, sentence, start, end] = line.split('|');
    assert.ok(sentence.startsWith(start) && sentence.endsWith(end), line);
    return { ...base(level, 'word_order', i, topic, sentence),
      context: shuffle(sentence.split(' '), SEED + i).join(' • '),
      prompt: `Reconstituez la phrase (${topic}). Début imposé : « ${start} ». Fin imposée : « ${end} ».`,
      instructions: 'Utilisez tous les jetons une seule fois. Respectez la majuscule et la ponctuation attachées aux jetons, le début et la fin imposés. Gardez les propositions dans leur ordre et utilisez l’ordre déclaratif sauf pour les questions et les impératifs.',
      response: { tokens: shuffle(sentence.split(' '), SEED + i), answer: sentence },
      evaluation: { mode: 'token_order' } };
  });
  return { schema_version: 'content.v1', batch_id: batchId, idempotency_key: batchId,
    auto_publish: false, creator: 'codex',
    source: { id: 'franco-varied-questions', name: 'Franco original cloze and word-order grammar',
      url: 'https://github.com/SnJTwoTales/franco/blob/main/scripts/generate-varied-questions.mjs',
      license: 'Original Franco authored content', attribution: 'Original sentences and tasks authored for Franco; no official examination material copied.' },
    items: [...cloze, ...order] };
}

// Use the actual sentence as an additional task signature: shared instructions
// must not hide identical sentences, nor create spurious near matches.
function sentenceQuestion(item, index, kind) {
  return { id: String(index), kind, prompt: item.metadata?.example ?? item.context ?? item.prompt,
    answer: item.response?.answer ?? item.response_json?.answer };
}
function corpusFiles(directory) {
  if (!existsSync(directory)) return [];
  return readdirSync(directory, { withFileTypes: true }).flatMap(entry => {
    const path = join(directory, entry.name);
    return entry.isDirectory() ? corpusFiles(path) : entry.name.endsWith('.json') ? [path] : [];
  });
}
export function loadCorpus(extraPaths = []) {
  const paths = [...new Set([
    fileURLToPath(new URL('../normalized-content.json', import.meta.url)),
    ...corpusFiles(fileURLToPath(new URL('../content', import.meta.url))), ...extraPaths.map(path => resolve(path)),
  ])].filter(path => path !== fileURLToPath(output) && existsSync(path));
  const questions = [];
  // Search JSON records without printing or dumping generated/data files.
  function collect(value) {
    if (!value || typeof value !== 'object') return;
    if (typeof value.prompt === 'string') questions.push(value);
    for (const child of Object.values(value)) {
      if (child && typeof child === 'object') collect(child);
    }
  }
  for (const path of paths) collect(JSON.parse(readFileSync(path, 'utf8')));
  return { questions, paths };
}
export function validateAuthoredBatch(batch, corpus = []) {
  assert.deepEqual(validateBatch(batch), { valid: true, errors: [] });
  assert.equal(batch.auto_publish, false);
  assert.equal(batch.items.length, 120);
  assert.equal(new Set(batch.items.map(item => item.external_id)).size, 120);
  const counts = {};
  const signatures = new Set();
  const texts = new Set();
  const prior = [];
  const corpusSignatures = corpus.map((item, index) => ({
    item, task: questionSignature(item),
    sentence: questionSignature(sentenceQuestion(item, index, 'corpus')),
  }));
  function matches(left, right) {
    if (left.exactHash === right.exactHash) return true;
    const words = new Set(right.tokens);
    const common = left.tokens.filter(word => words.has(word)).length;
    return common >= 3 && 2 * common / (left.tokens.length + right.tokens.length) >= 0.82;
  }
  const dropped = [];
  for (const [index, item] of batch.items.entries()) {
    const key = `${item.cefr.level}/${item.type}`;
    counts[key] = (counts[key] ?? 0) + 1;
    assert.deepEqual(item.tags.filter(tag => ['both', 'france', 'quebec'].includes(tag)), ['both']);
    const signature = questionSignature(item).exactHash;
    assert.ok(!signatures.has(signature), `Duplicate task: ${item.external_id}`);
    signatures.add(signature);
    const text = normalizeQuestionText(item.metadata.example);
    assert.ok(!texts.has(text), `Duplicate sentence: ${item.external_id}`);
    texts.add(text);
    const correct = item.type === 'word_order' ? item.response.answer.split(' ') : item.response.answer;
    assert.ok(gradeContentItem(item, correct), item.external_id);
    assert.ok(!gradeContentItem(item, item.type === 'word_order' ? ['incorrect'] : 'incorrect'), item.external_id);
    if (item.type === 'word_order') {
      assert.deepEqual([...item.response.tokens].sort(), [...correct].sort());
      assert.notDeepEqual(item.response.tokens, correct);
      assert.ok(!gradeContentItem(item, item.response.tokens), `Shuffled answer accepted: ${item.external_id}`);
      const wrong = [...correct];
      [wrong[0], wrong[1]] = [wrong[1], wrong[0]];
      assert.ok(!gradeContentItem(item, wrong), `Wrong order accepted: ${item.external_id}`);
    } else {
      assert.equal(item.context.split('____').length, 2);
      assert.ok(!/\s/u.test(item.response.answer));
      assert.ok(!gradeContentItem(item, ''), item.external_id);
    }
    const task = questionSignature(item);
    const sentence = questionSignature(sentenceQuestion(item, index, 'new'));
    for (const other of [...prior, ...corpusSignatures]) {
      if (matches(task, other.task) || matches(sentence, other.sentence) ||
        text === other.task.context || text === other.task.prompt) {
        dropped.push({ external_id: item.external_id,
          match: other.item.external_id ?? other.item.id ?? other.item.prompt });
        break;
      }
    }
    prior.push({ item, task, sentence });
  }
  for (const level of ['A1', 'A2', 'B1', 'B2']) for (const type of ['cloze', 'word_order']) assert.equal(counts[`${level}/${type}`], 15);
  // Fail closed: duplicates never reach the output. Replace a rejected authored
  // row before retrying so the deliverable still has exactly 15 per cell.
  assert.deepEqual(dropped, [], `Duplicates dropped; replace these rows before generating: ${JSON.stringify(dropped)}`);
  return { counts, dropped };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const extraPaths = [];
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--corpus') {
      assert.ok(args[i + 1] && existsSync(args[i + 1]), '--corpus needs an existing offline JSON snapshot');
      extraPaths.push(args[++i]);
    } else assert.equal(args[i], '--check', `Unsupported argument: ${args[i]}`);
  }
  const batch = buildBatch();
  const corpus = loadCorpus(extraPaths);
  const report = validateAuthoredBatch(batch, corpus.questions);
  if (!args.includes('--check')) {
    mkdirSync(new URL('../content/batches/', import.meta.url), { recursive: true });
    writeFileSync(output, `${JSON.stringify(batch, null, 2)}\n`);
  }
  console.log(JSON.stringify({ items: batch.items.length, ...report, corpus_records: corpus.questions.length,
    corpus_files: corpus.paths.length, scope: 'Offline local corpus only; live published/pending inventory not queried.',
    check_only: args.includes('--check') }, null, 2));
}
