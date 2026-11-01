// FRA-205: original, model-authored Québec reading; human review still required.
// Offline only: node scripts/generate-quebec-reading.mjs [--check]
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { validateBatch } from '../server/content-contract.js';
import { evaluate } from '../server/evaluate.js';
import { LEARNING_SKILL_ITEM_TYPES } from '../shared/learning-skills.js';
import { provenanceErrors } from '../server/curriculum-editorial.js';

// Questions: prompt, correct answer, two distractors, supporting passage quote.
const passages = [
  {
    id: 'stm-plan-b', level: 'B1', title: 'Un plan B pour aller travailler', topic: 'stm',
    rationale: 'Récit chronologique du quotidien, causes explicites, vocabulaire des transports expliqué en contexte.',
    text: `Mardi matin, Amira quitte son appartement de Montréal avec son lunch, le repas qu’elle a préparé pour midi. Elle travaille dans une petite librairie et prend normalement le métro de la STM. À l’entrée de la station, une annonce indique une interruption de service. Personne ne sait encore quand les trains repartiront.

Amira consulte le plan sur son téléphone. Un autobus peut la déposer à dix minutes à pied de la librairie. Le trajet sera plus long, mais elle préfère avancer plutôt qu’attendre sans information. Elle écrit à son collègue : « Je risque d’arriver un peu en retard. Peux-tu ouvrir la boutique ? » Il accepte.

Dans l’autobus, une passagère lui montre où descendre. Amira arrive finalement quinze minutes après l’ouverture. À la pause, elle enregistre le trajet d’autobus dans son téléphone. Elle espère reprendre le métro demain, mais elle veut garder une solution de rechange.`,
    questions: [
      ['Pourquoi Amira change-t-elle de trajet ?', 'Le service du métro est interrompu.', 'Elle a oublié son lunch à la maison.', 'La librairie a changé d’adresse.', 'une annonce indique une interruption de service'],
      ['Que demande-t-elle à son collègue ?', 'D’ouvrir la librairie.', 'De venir la chercher en voiture.', 'De préparer son repas.', 'Peux-tu ouvrir la boutique ?'],
      ['Pourquoi enregistre-t-elle le trajet d’autobus ?', 'Pour avoir une autre possibilité lors d’un prochain problème.', 'Parce qu’elle ne veut plus jamais prendre le métro.', 'Pour montrer à son collègue où elle habite.', 'elle veut garder une solution de rechange'],
    ],
  },
  {
    id: 'premier-hiver', level: 'B1', title: 'Des bottes pour le premier hiver', topic: 'hiver',
    rationale: 'Situation familière, discours direct et comparaison simple; sens d’un québécisme fourni dans le texte.',
    text: `C’est le premier hiver de Pablo à Montréal. Samedi, il va acheter des bottes avec sa voisine, Ève. Il porte déjà une tuque, le bonnet de laine que son frère lui a offert. Cependant, ses chaussures prennent l’eau dès qu’il marche dans la neige mouillée.

Au magasin, Pablo choisit d’abord des bottes légères parce qu’elles sont moins chères. Ève lui conseille de vérifier aussi si elles gardent les pieds au sec. Le vendeur lui propose d’essayer une autre paire avec ses bas épais, c’est-à-dire ses chaussettes d’hiver. Pablo marche quelques minutes dans le magasin : ses orteils peuvent bouger et ses pieds ne glissent pas.

La deuxième paire coûte davantage. Pablo décide pourtant de l’acheter, car il fait chaque jour une partie du trajet vers son travail à pied. En rentrant, il remercie Ève. Elle lui propose une courte promenade le lendemain pour essayer ses nouvelles bottes dehors. Pablo accepte, à condition de finir la sortie par un chocolat chaud.`,
    questions: [
      ['Quel problème Pablo veut-il résoudre ?', 'Ses chaussures laissent entrer l’eau.', 'Sa tuque est trop petite.', 'Ses bottes sont trop lourdes pour le métro.', 'ses chaussures prennent l’eau'],
      ['Dans ce récit, que sont les « bas » ?', 'Des chaussettes.', 'Des pantalons.', 'Des semelles.', 'ses bas épais, c’est-à-dire ses chaussettes d’hiver'],
      ['Pourquoi choisit-il la paire plus chère ?', 'Elle convient mieux à ses déplacements quotidiens à pied.', 'Le vendeur lui interdit d’acheter la première.', 'Ève lui promet de payer la différence.', 'il fait chaque jour une partie du trajet vers son travail à pied'],
    ],
  },
  {
    id: 'bibliotheque', level: 'B1', title: 'Une démarche à la bibliothèque', topic: 'services',
    rationale: 'Démarche locale racontée au présent, séquence claire et compréhension d’informations explicites.',
    text: `À Sherbrooke, Léa veut emprunter des romans en français. Elle passe à la bibliothèque de son quartier pendant sa pause. Sur place, elle explique qu’elle vient d’emménager et qu’elle n’a pas encore de carte. L’employé lui présente les documents demandés pour l’inscription. Léa a une pièce d’identité, mais elle a laissé son justificatif d’adresse chez elle. Elle devra donc revenir pour terminer la démarche.

Avant de partir, elle demande si elle peut quand même consulter les livres sur place. L’employé lui montre les rayons et lui propose de noter les titres qui l’intéressent. Léa découvre aussi l’annonce d’un atelier de conversation gratuit. Il a lieu le jeudi soir, mais les places sont limitées et il faut s’inscrire séparément.

Le lendemain, Léa revient avec le document manquant. Elle obtient sa carte et emprunte un roman court. Elle demande également une place à l’atelier. Pour elle, la bibliothèque devient à la fois un lieu de lecture et une occasion de rencontrer des gens.`,
    questions: [
      ['Pourquoi Léa doit-elle revenir ?', 'Elle doit apporter un justificatif d’adresse.', 'La bibliothèque est fermée pendant sa pause.', 'Elle doit finir son roman avant de s’inscrire.', 'elle a laissé son justificatif d’adresse chez elle'],
      ['Que peut-elle faire dès sa première visite ?', 'Consulter des livres sur place.', 'Emprunter un roman avec sa nouvelle carte.', 'Participer immédiatement à l’atelier du jeudi.', 'elle peut quand même consulter les livres sur place'],
      ['Que faut-il faire pour participer à l’atelier ?', 'S’inscrire à cette activité séparément.', 'Acheter le roman présenté par l’employé.', 'Apporter un justificatif d’emploi.', 'il faut s’inscrire séparément'],
    ],
  },
  {
    id: 'horaire-equipe', level: 'B2', title: 'Un horaire souple, mais pour qui ?', topic: 'travail',
    rationale: 'Points de vue opposés, concession, conditions et inférence sur l’équité d’une décision collective.',
    text: `Dans une entreprise montréalaise de réparation de vélos, la direction propose de permettre aux employés de commencer plus tôt pour terminer plus tôt. Nadia accueille favorablement cette idée : elle pourrait aller chercher sa fille au service de garde sans courir. Son collègue Mathieu, lui, craint que la mesure ne bénéficie qu’à une partie de l’équipe. Les mécaniciens doivent être présents lorsque les clients apportent leur vélo, tandis que certaines tâches administratives peuvent se faire avant l’ouverture.

Lors d’une réunion, Nadia reconnaît cette différence. Elle suggère que la souplesse ne prenne pas nécessairement la même forme pour tous. Les mécaniciens pourraient, par exemple, échanger certains quarts de travail si une présence suffisante reste assurée à l’atelier. Mathieu se dit prêt à essayer, à condition que les échanges soient volontaires et annoncés assez tôt.

La responsable retient un essai de quatre semaines. Au lieu de mesurer uniquement le nombre d’heures effectuées, elle souhaite aussi recueillir les difficultés rencontrées par l’équipe et les commentaires des clients. Aucun horaire définitif ne sera adopté avant ce bilan.

Pour Nadia, l’accord constitue un progrès limité mais concret. Elle n’a pas obtenu une liberté totale; elle a contribué à ouvrir une discussion sur les contraintes de chacun. Mathieu, de son côté, attend de voir si la nouvelle organisation répartira réellement les avantages.`,
    questions: [
      ['Quelle réserve Mathieu exprime-t-il au départ ?', 'Les possibilités de souplesse diffèrent selon les tâches.', 'Les clients refusent de venir le matin.', 'Nadia souhaite réduire le salaire des mécaniciens.', 'la mesure ne bénéficie qu’à une partie de l’équipe'],
      ['À quelle condition accepte-t-il les échanges de quarts ?', 'Qu’ils soient volontaires et prévus suffisamment tôt.', 'Qu’ils soient imposés à toute l’équipe.', 'Qu’ils remplacent définitivement les horaires actuels.', 'les échanges soient volontaires et annoncés assez tôt'],
      ['Quelle idée guide la décision de la responsable ?', 'Évaluer les effets de l’essai avant de fixer une organisation durable.', 'Considérer les heures travaillées comme le seul critère.', 'Garantir immédiatement la même heure de départ à tous.', 'Aucun horaire définitif ne sera adopté avant ce bilan'],
    ],
  },
  {
    id: 'deneigement-ruelle', level: 'B2', title: 'Partager la ruelle en hiver', topic: 'hiver',
    rationale: 'Débat de voisinage, contraintes concurrentes, compromis et distinction entre accord et réserve.',
    text: `Dans une ruelle de Québec, plusieurs voisins souhaitent aménager un coin de jeux pour les enfants. L’été, quelques bancs et des bacs à fleurs suffiraient à rendre l’endroit plus accueillant. À l’approche de l’hiver, toutefois, le projet soulève une difficulté : comment maintenir le passage tout en évitant que les objets gênent le déneigement ?

Chantal propose de ranger tout le mobilier dès les premières neiges. Olivier juge cette solution excessive. Selon lui, les personnes âgées du voisinage ont besoin de pouvoir s’asseoir pendant leurs sorties, même en hiver. Il ne conteste pas la nécessité de dégager la ruelle; il demande plutôt qu’on distingue les installations indispensables des éléments décoratifs.

Les résidents organisent une rencontre. Ils conviennent de retirer les bacs et de chercher un emplacement pour un seul banc, sans réduire le passage. Avant de l’installer, ils demanderont aux services concernés si l’emplacement envisagé convient. Une voisine se porte volontaire pour transmettre la demande, mais rappelle qu’elle ne pourra pas assurer seule l’entretien du banc.

Le groupe prépare donc une liste de volontaires. Chantal accepte le compromis, sous réserve qu’on retire aussi le banc s’il devient un obstacle. Le projet avance, sans que toutes les questions soient réglées. Pour les participants, préserver un espace convivial suppose désormais de partager aussi les responsabilités qu’il entraîne.`,
    questions: [
      ['Pourquoi Olivier souhaite-t-il conserver un banc ?', 'Pour permettre aux personnes âgées de se reposer pendant leurs sorties.', 'Pour empêcher le passage des véhicules de déneigement.', 'Pour éviter toute discussion avec les services concernés.', 'les personnes âgées du voisinage ont besoin de pouvoir s’asseoir'],
      ['Que reste-t-il à vérifier avant l’installation ?', 'Si l’emplacement proposé convient aux services concernés.', 'Si les bacs à fleurs peuvent rester tout l’hiver.', 'Si Chantal peut entretenir seule le mobilier.', 'ils demanderont aux services concernés si l’emplacement envisagé convient'],
      ['Comment comprendre l’accord final de Chantal ?', 'Elle accepte le banc à condition qu’il ne gêne pas le passage.', 'Elle renonce à toute exigence de sécurité.', 'Elle exige de garder tous les éléments décoratifs.', 'sous réserve qu’on retire aussi le banc s’il devient un obstacle'],
    ],
  },
  {
    id: 'reparer-ensemble', level: 'B2', title: 'Réparer ensemble au lieu de jeter', topic: 'vie-de-quartier',
    rationale: 'Texte argumentatif nuancé; intention, opposition entre résultat immédiat et apprentissage à long terme.',
    text: `À Montréal, un centre communautaire fictif organise un atelier où des bénévoles aident les habitants à examiner de petits objets abîmés. L’annonce précise que la réparation n’est jamais garantie et que les appareils présentant un danger ne seront pas pris en charge. Malgré cette réserve, toutes les places du samedi sont réservées.

Sarah arrive avec une lampe qui ne s’allume plus. Elle espère repartir rapidement avec un objet fonctionnel. Le bénévole qui l’accueille lui demande pourtant de rester à côté de lui : l’objectif est aussi de comprendre la démarche. Ensemble, ils observent la lampe débranchée et discutent des causes possibles de la panne. Une pièce manque; Sarah devra la chercher avant de revenir.

D’abord déçue, elle estime que l’atelier n’a servi à rien. Puis elle échange avec un autre participant, qui a découvert comment entretenir son sac plutôt que le remplacer. Elle réalise alors qu’elle sait désormais mieux décrire le problème de sa lampe et poser des questions avant un achat.

Dans le bilan de l’activité, la coordinatrice refuse de compter uniquement les objets remis en état. Elle souhaite également savoir si les participants se sentent plus capables de décider entre réparation et remplacement. Ce choix ne fait pas disparaître les limites de l’atelier : sans pièces disponibles ni bénévoles suffisamment nombreux, certains objets resteront inutilisables. Il permet néanmoins de reconnaître un apprentissage que le seul nombre de réparations réussies ne montrerait pas.`,
    questions: [
      ['Pourquoi Sarah doit-elle rester auprès du bénévole ?', 'L’atelier cherche aussi à transmettre une démarche.', 'Elle doit surveiller les autres participants.', 'Le centre garantit une réparation immédiate.', 'l’objectif est aussi de comprendre la démarche'],
      ['Qu’est-ce qui fait évoluer son jugement ?', 'Elle reconnaît avoir appris à mieux comprendre et décrire le problème.', 'Elle reçoit finalement une lampe neuve gratuite.', 'Elle apprend que toutes les pièces sont disponibles.', 'elle sait désormais mieux décrire le problème de sa lampe'],
      ['Pourquoi la coordinatrice souhaite-t-elle élargir le bilan ?', 'Le nombre d’objets réparés ne reflète pas tous les apprentissages.', 'Elle veut affirmer que l’atelier n’a aucune limite.', 'Elle considère la réparation des objets comme inutile.', 'reconnaître un apprentissage que le seul nombre de réparations réussies ne montrerait pas'],
    ],
  },
];

const provenance = {
  kind: 'original',
  author: 'Franco — model-authored for FRA-205',
  license_id: 'CC0-1.0',
  note: 'Original fictional passages and questions; no third-party text copied or adapted. Not human-reviewed.',
};
const items = passages.flatMap(passage => passage.questions.map(([prompt, correct, wrong1, wrong2, evidence], index) => {
  const choices = [correct, wrong1, wrong2];
  // Rotate answer positions; renderer may also shuffle choices.
  const offset = index % choices.length;
  const ordered = [...choices.slice(offset), ...choices.slice(0, offset)];
  return {
    external_id: `fra205-${passage.id}-q${index + 1}`,
    type: 'multiple_choice', title: passage.title, prompt,
    instructions: 'Lisez le texte, puis choisissez la meilleure réponse.',
    context: passage.text,
    cefr: { level: passage.level, method: 'model', evidence: passage.rationale },
    response: {
      choices: ordered.map((text, i) => ({ id: String.fromCharCode(97 + i), text })),
      answer: String.fromCharCode(97 + ordered.indexOf(correct)),
    },
    evaluation: { mode: 'choice' },
    tags: ['quebec', 'reading', passage.topic, 'fra-205'],
    metadata: {
      passage_id: `fra205-${passage.id}`, question_index: index + 1,
      provenance, editorial_status: 'generated', answer_evidence: evidence,
      explanation: `La bonne réponse est « ${correct} ». Indice : « ${evidence} ».`,
    },
  };
}));
const batch = {
  schema_version: 'content.v1', batch_id: 'fra205-quebec-reading-v1',
  idempotency_key: 'fra205-quebec-reading-v1', auto_publish: false,
  source: {
    id: 'franco-quebec-reading', name: 'Franco — lectures originales au Québec',
    url: 'https://github.com/SnJTwoTales/franco/blob/main/scripts/generate-quebec-reading.mjs',
    license: 'CC0-1.0', attribution: provenance.author + '. ' + provenance.note,
  }, items,
};

// Use existing batch and editorial provenance validation, plus content checks.
assert.deepEqual(validateBatch(batch), { valid: true, errors: [] });
assert.deepEqual(provenanceErrors({ recognition: items.map(item => ({ provenance: item.metadata.provenance })) }), []);
assert.equal(new Set(items.map(item => item.external_id)).size, items.length);
assert.equal(new Set(passages.map(p => p.text)).size, passages.length);
for (const passage of passages) {
  assert.equal(passage.questions.length, 3);
  assert.ok(passage.text.split(/\s+/u).length >= 140, passage.id + ': passage too short');
  for (const [, correct, wrong1, wrong2, evidence] of passage.questions) {
    assert.equal(new Set([correct, wrong1, wrong2]).size, 3);
    assert.ok(passage.text.includes(evidence), passage.id + ': unsupported answer evidence');
  }
}
for (const item of items) {
  assert.ok(LEARNING_SKILL_ITEM_TYPES.lire.includes(item.type));
  assert.ok(item.context && item.tags.includes('quebec'));
  const target = { response_json: item.response, evaluation_json: item.evaluation };
  for (const choice of item.response.choices) {
    assert.equal(evaluate(target, choice.id), choice.id === item.response.answer);
  }
}
const output = new URL('../content/batches/fra205-quebec-reading.v1.json', import.meta.url);
if (!process.argv.includes('--check')) {
  mkdirSync(new URL('../content/batches/', import.meta.url), { recursive: true });
  writeFileSync(output, JSON.stringify(batch, null, 2) + '\n');
}
console.log('PASS: batch contract, editorial provenance, unique IDs/texts, question counts, choice grading, Reading taxonomy, answer evidence, Québec tags.');
console.log(`${passages.length} passages (3 B1, 3 B2), ${items.length} reading questions. auto_publish=false. No ingest performed.`);
console.log(`${process.argv.includes('--check') ? 'Output (not written)' : 'Wrote'}: ${fileURLToPath(output)}`);
