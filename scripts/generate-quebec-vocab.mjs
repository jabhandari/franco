// FRA-204: original contrast exercises. No downloads, DB access, or publication.
// Run: node scripts/generate-quebec-vocab.mjs
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { validateBatch } from '../server/content-contract.js';
import { provenanceErrors } from '../server/curriculum-editorial.js';
import { evaluate } from '../server/evaluate.js';

// France usage is a comparison, never a claim that either variety is incorrect.
// Fields: stable ID | France form | Québec form | CEFR | register/sense note |
// original Québec sentence, with exactly one bracketed target.
const authored = `weekend|week-end|fin de semaine|A1|Usage courant; désigne samedi et dimanche.|Cette [fin de semaine], nous allons au parc.
shopping|faire les magasins|magasiner|A2|Usage courant; ne signifie pas uniquement acheter des aliments.|Nous allons [magasiner] pour trouver un manteau.
groceries|faire les courses alimentaires|faire l’épicerie|A2|Usage courant; achats de nourriture.|Je vais [faire l’épicerie] avant de préparer le repas.
corner-shop|petite épicerie de quartier|dépanneur|A2|Petit commerce de proximité; pas un synonyme de tout supermarché.|Le [dépanneur] du coin vend du lait.
breakfast|petit déjeuner|déjeuner|A1|Au Québec, nom du repas du matin.|Mon [déjeuner] est prêt à sept heures.
lunch|déjeuner|dîner|A1|Au Québec, nom du repas du midi.|Notre [dîner] commence à midi.
dinner|dîner|souper|A1|Au Québec, nom du repas du soir.|Le [souper] est servi à dix-huit heures.
car|voiture|char|A2|Familier au Québec; voiture reste standard.|Son [char] est garé devant la maison.
parking|parking|stationnement|A2|Usage courant pour le lieu où garer un véhicule.|Le [stationnement] est derrière le musée.
fuel|essence|gaz|B1|Familier au Québec dans le contexte automobile.|Il reste assez de [gaz] pour rentrer en voiture.
snowbank|amas de neige|banc de neige|A2|Accumulation de neige, notamment au bord de la route.|Un [banc de neige] bloque notre entrée.
blowing-snow|neige soulevée par le vent|poudrerie|B1|Phénomène météorologique; ne désigne pas une simple chute de neige.|La [poudrerie] réduit la visibilité sur la route.
slush|neige fondante|gadoue|B1|Au Québec, peut désigner la neige mouillée et sale au sol.|Mes bottes sont couvertes de [gadoue] après le dégel.
beanie|bonnet d’hiver|tuque|A1|Usage courant; couvre la tête par temps froid.|Ma [tuque] garde ma tête au chaud.
mittens|moufles|mitaines|A1|Au Québec, doigts regroupés; en France, mitaines évoque souvent des gants sans doigts.|Mes [mitaines] protègent mes mains du froid.
socks|chaussettes|bas|A1|Usage courant au Québec pour les chaussettes.|Mes [bas] sont secs dans mes bottes.
tank-top|débardeur|camisole|A2|Vêtement sans manches dans ce contexte québécois.|Cette [camisole] est légère pour les journées chaudes.
sneakers|baskets|espadrilles|A2|Au Québec, chaussures de sport; pas les chaussures de toile à semelle de corde.|Mes [espadrilles] sont prêtes pour le cours de sport.
underwear|culotte|bobettes|A2|Familier; sous-vêtement, généralement au pluriel.|Mes [bobettes] propres sont dans le tiroir.
sweater|pull|chandail|A1|Chandail est aussi connu en France; très courant au Québec.|Mon [chandail] en laine est bleu.
scarf|écharpe|foulard|A1|Foulard peut désigner une écharpe d’hiver au Québec; le mot existe aussi en France.|Ce [foulard] en laine protège mon cou.
washcloth|gant de toilette|débarbouillette|A2|Équivalent fonctionnel: petit carré de tissu, sans poche pour la main.|Une [débarbouillette] humide suffit pour laver son visage.
washer|lave-linge|laveuse|A2|Usage courant au Québec pour la machine à laver le linge.|La [laveuse] termine le cycle de lavage.
dryer|sèche-linge|sécheuse|A2|Usage courant au Québec pour sécher le linge.|La [sécheuse] sèche nos serviettes.
faucet|robinet|champlure|B1|Familier ou régional; robinet reste courant et standard.|La [champlure] de la cuisine laisse couler une goutte.
mop|serpillière à manche|vadrouille|A2|Outil de nettoyage; pas le sens français de promenade.|Cette [vadrouille] sert à laver le plancher.
closet|placard|garde-robe|A2|Au Québec, peut désigner le placard où ranger les vêtements.|Le [garde-robe] de ma chambre contient mes manteaux.
sofa|canapé|divan|A1|Divan existe aussi en France; courant au Québec pour le canapé.|Le [divan] du salon peut accueillir trois personnes.
balcony|balcon d’entrée|galerie|A2|Dans ce contexte, plateforme extérieure attenante à la maison.|La [galerie] devant la maison donne sur le jardin.
binder|classeur à anneaux|cartable|A2|Au Québec, classeur; ne désigne pas ici le sac d’écolier.|Ce [cartable] à anneaux contient mes notes de cours.
eraser|gomme|efface|A1|Usage québécois courant, notamment scolaire; gomme à effacer est aussi une forme usuelle.|Cette [efface] enlève les traces de crayon.
stapler|agrafeuse|brocheuse|A2|Usage courant au Québec pour l’outil de bureau.|La [brocheuse] attache les feuilles ensemble.
staple|agrafe|broche|A2|Dans le contexte des fournitures de bureau.|Une [broche] maintient ces deux feuilles ensemble.
email|e-mail|courriel|A2|Courriel est aussi admis en France; courant au Québec.|Ton [courriel] contient la date du rendez-vous.
chat|chat en ligne|clavardage|B1|Terme utilisé au Québec pour la conversation écrite en ligne.|Le [clavardage] permet de poser une question par écrit.
mobile|téléphone portable|cellulaire|A2|Usage courant au Québec; téléphone cellulaire est la forme longue.|Mon [cellulaire] sonne dans ma poche.
job|boulot|job|A2|Familier; souvent féminin au Québec, masculin en France.|Cette [job] me permet de travailler près de chez moi.
interview|entretien d’embauche|entrevue|B1|Usage courant au Québec dans le contexte du recrutement.|Mon [entrevue] pour ce poste est prévue mardi.
shopping-bag|sac de courses|sac de magasinage|A2|Contexte des achats en magasin.|Mon [sac de magasinage] contient un nouveau pantalon.
receipt|ticket de caisse|facture|A2|Dans un commerce québécois, facture peut désigner le reçu remis après paiement.|La [facture] indique le prix de chaque article acheté.
queue|faire la queue|faire la file|A2|Usage courant au Québec; file existe également en France.|Il faut [faire la file] pour acheter un billet.
bargain|bonne affaire|aubaine|B1|Mot aussi connu en France; fréquent au Québec dans les annonces commerciales.|Ce manteau à moitié prix est une [aubaine].
water-fountain|fontaine à boire|abreuvoir|A2|Au Québec, peut désigner une fontaine d’eau potable pour les personnes.|Un [abreuvoir] fournit de l’eau potable aux élèves.
ice-cream|glace|crème glacée|A1|Dessert; pas la glace qui recouvre un lac.|Cette [crème glacée] à la vanille est délicieuse.
popsicle|glace à l’eau|sucette glacée|A2|Dessert glacé sur un bâton.|Une [sucette glacée] au citron rafraîchit Léa.
blueberry|myrtille nord-américaine|bleuet|A2|Fruit nord-américain proche de la myrtille européenne; espèces distinctes.|Ce [bleuet] vient d’un producteur du Québec.
cranberry|cranberry|canneberge|A2|Canneberge existe aussi en France; nom courant au Québec.|La [canneberge] donne un goût acidulé à cette sauce.
peanut|cacahuète|arachide|A2|Arachide existe aussi en France; courant au Québec pour l’aliment.|Une [arachide] peut provoquer une réaction chez une personne allergique.
beverage|boisson|breuvage|A2|Au Québec, emploi courant sans connotation de potion.|Ce [breuvage] chaud ne contient pas de caféine.
soft-drink|soda|boisson gazeuse|A2|Usage courant; désigne ici une boisson sucrée pétillante.|Cette [boisson gazeuse] contient beaucoup de sucre.
watermelon|pastèque|melon d’eau|A2|Usage courant au Québec.|Le [melon d’eau] coupé est au réfrigérateur.
zucchini|courgette|zucchini|A2|Emprunt fréquent à l’oral; courgette reste standard et courant.|Un [zucchini] vert pousse dans notre potager.
`.trim().split('\n').map(line => {
  const [id, france, quebec, level, note, marked] = line.split('|');
  return { id, france, quebec, level, note, marked };
});

export const contrasts = authored;
const gradeContentItem = (item, answer) => evaluate({ response_json: item.response, evaluation_json: item.evaluation }, answer);
const batchId = 'fra204-quebec-vocab-v1';
export function buildBatch() {
  const items = contrasts.flatMap((entry, index) => {
    const { id, france, quebec, level, note, marked } = entry;
    const sentence = marked.replace(`[${quebec}]`, quebec);
    const base = {
      title: `Vocabulaire du Québec : ${france}`,
      context: marked.replace(`[${quebec}]`, '____'),
      instructions: `${note} Les usages de France et du Québec sont valables dans leur contexte.`,
      cefr: { level, method: 'model', confidence: 0.75, evidence: 'Agent editorial estimate based on everyday vocabulary, sentence length and task; not a certified assessment.' },
      concepts: ['A1-12'],
      tags: ['quebec', 'vocabulary', 'france-quebec-contrast', `cefr-${level.toLowerCase()}`],
      metadata: { france_form: france, quebec_form: quebec, example: sentence, usage_note: note,
        provenance: { kind: 'original', source_author: 'Franco', license_id: 'original', attribution_text: 'Original Franco FRA-204 exercises; no copied definitions or examples.' } },
    };
    // Avoid the France synonym as a distractor: it is legitimate French too.
    const pool = contrasts.filter(other => other.id !== id && other.quebec !== quebec);
    const options = [quebec, pool[(index * 3) % pool.length].quebec, pool[(index * 3 + 7) % pool.length].quebec];
    const shift = index % 3;
    const choices = options.slice(shift).concat(options.slice(0, shift)).map((text, i) => ({ id: String.fromCharCode(97 + i), text }));
    const tokens = sentence.split(' ');
    return [
      { ...base, external_id: `fra204-${id}-mc`, type: 'multiple_choice',
        prompt: `Au Québec, quel terme correspond ici à « ${france} » ? ${note}`,
        response: { choices, answer: choices.find(choice => choice.text === quebec).id }, evaluation: { mode: 'choice' } },
      { ...base, external_id: `fra204-${id}-cloze`, type: 'cloze',
        prompt: `Complétez avec la forme québécoise indiquée pour « ${france} » : ${marked.replace(`[${quebec}]`, '____')}`,
        response: { answer: quebec }, evaluation: { mode: 'normalized_text' } },
      { ...base, external_id: `fra204-${id}-order`, type: 'word_order',
        prompt: `Reconstituez la phrase québécoise contenant « ${quebec} » (France : « ${france} »).`,
        response: { tokens: tokens.slice(2).concat(tokens.slice(0, 2)), answer: sentence }, evaluation: { mode: 'token_order' } },
    ];
  });
  return {
    schema_version: 'content.v1', batch_id: batchId, idempotency_key: batchId, auto_publish: false,
    source: { id: 'franco-quebec-vocab', name: 'Franco original Québec vocabulary contrasts',
      url: 'https://github.com/SnJTwoTales/franco/blob/codex/fra-204-quebec-vocab/scripts/generate-quebec-vocab.mjs',
      license: 'Original Franco authored content', attribution: 'Original examples, prompts and notes authored for Franco FRA-204. Reference dictionaries used only to check lexical meanings; no source examples copied.' },
    items,
  };
}

export function validateAuthoredBatch(batch) {
  assert.deepEqual(validateBatch(batch), { valid: true, errors: [] });
  // Existing editorial rights checker accepts original records; this is not
  // the curriculum lesson validator (these are content.v1 exercises, not packs).
  assert.deepEqual(provenanceErrors({ example_items: batch.items.map(item => ({ provenance: item.metadata.provenance })) }), []);
  assert.ok(batch.items.length >= 100 && batch.items.length <= 200);
  assert.equal(new Set(batch.items.map(item => item.external_id)).size, batch.items.length);
  assert.equal(new Set(contrasts.map(entry => entry.id)).size, contrasts.length);
  const topics = JSON.parse(readFileSync(new URL('../content/curriculum/topics.json', import.meta.url), 'utf8'));
  const known = new Set(topics.map(topic => topic.topic_id));
  for (const entry of contrasts) {
    assert.notEqual(entry.france, entry.quebec);
    assert.equal(entry.marked.split(`[${entry.quebec}]`).length, 2, entry.id);
  }
  for (const item of batch.items) {
    assert.equal(item.metadata.provenance.kind, 'original');
    assert.ok(item.tags.includes('quebec'));
    assert.ok(item.tags.includes(`cefr-${item.cefr.level.toLowerCase()}`));
    assert.ok(item.context.includes('____'));
    assert.ok(item.metadata.example.includes(item.metadata.quebec_form));
    if (item.type === 'cloze') assert.equal(item.response.answer, item.metadata.quebec_form);
    if (item.type === 'word_order') {
      assert.equal(item.response.answer, item.metadata.example);
      assert.deepEqual([...item.response.tokens].sort(), item.metadata.example.split(' ').sort());
    }
    assert.ok(!item.tags.includes('france'));
    assert.ok(item.concepts.every(concept => known.has(concept)));
    assert.equal(item.media, undefined);
    assert.ok(gradeContentItem(item, item.type === 'word_order' ? item.response.answer.split(' ') : item.response.answer), item.external_id);
    assert.ok(!gradeContentItem(item, item.type === 'word_order' ? ['incorrect'] : 'incorrect'), item.external_id);
    if (item.type === 'multiple_choice') {
      assert.equal(new Set(item.response.choices.map(choice => choice.text)).size, 3);
      for (const choice of item.response.choices.filter(choice => choice.id !== item.response.answer)) assert.ok(!gradeContentItem(item, choice.id));
    }
  }
  assert.equal(batch.auto_publish, false);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const batch = buildBatch();
  validateAuthoredBatch(batch);
  const directory = new URL('../content/batches/', import.meta.url);
  mkdirSync(directory, { recursive: true });
  const output = new URL('fra204-quebec-vocab.v1.json', directory);
  writeFileSync(output, `${JSON.stringify(batch, null, 2)}\n`);
  console.log(`${contrasts.length} contrasts; ${batch.items.length} items. Contract, editorial provenance, concept references and answer grading: PASS.`);
  console.log(fileURLToPath(output));
}
