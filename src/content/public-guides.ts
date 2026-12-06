import type { GuideParagraph, GuideSource, PublicGuide } from '../types';

// Every load-bearing claim cites the official page that states it (checked 2026-12-06).
const sources = {
  b2: { label: 'FEI: DELF B2 tout public', href: 'https://www.france-education-international.fr/diplome/delf-tout-public/niveau-b2' },
  b2Manual: { label: 'FEI: DELF B2 candidate manual (July 2026)', href: 'https://www.france-education-international.fr/document/manuel-candidat-delf-b2' },
  b2Grid: { label: 'FEI: B2 writing marking grid', href: 'https://www.france-education-international.fr/document/grille-pe-b2' },
  b2Training: { label: 'FEI: DELF B2 training advice', href: 'https://www.france-education-international.fr/diplome/delf-tout-public/niveau-b2/entrainement' },
  delf: { label: 'FEI: DELF tout public', href: 'https://www.france-education-international.fr/diplome/delf-tout-public' },
  feiHub: { label: 'FEI: diplomas and tests', href: 'https://www.france-education-international.fr/hub/diplomes-tests' },
  tcf: { label: 'FEI: TCF Canada', href: 'https://www.france-education-international.fr/test/tcf-canada' },
  tcfPresentation: { label: 'FEI: TCF Canada presentation (PDF)', href: 'https://www.france-education-international.fr/document/presentationtcfcanada' },
  tcfManual: { label: 'FEI: TCF candidate manual (Nov 2026)', href: 'https://www.france-education-international.fr/document/manuelcandidattoutes20dc3a9clinaisonsi' },
  tcfSamples: { label: 'FEI: TCF sample questions', href: 'https://www.france-education-international.fr/test/exemples-epreuves-tcf' },
  tcfQuebec: { label: 'FEI: TCF Québec', href: 'https://www.france-education-international.fr/test/tcf-quebec' },
  tcfQuebecPresentation: { label: 'FEI: TCF Québec presentation (PDF)', href: 'https://www.france-education-international.fr/en/document/presentationtcfquebec' },
  irccTests: { label: 'IRCC: Express Entry language test results', href: 'https://www.canada.ca/en/immigration-refugees-citizenship/services/immigrate-canada/express-entry/documents/language-test.html' },
  irccTables: { label: 'IRCC: test equivalency tables', href: 'https://www.canada.ca/en/immigration-refugees-citizenship/services/study-canada/work/after-graduation/eligibility/language-results.html' },
  quebecFrench: { label: 'Québec: PSTQ French-language evidence', href: 'https://www.quebec.ca/immigration/permanente/travailleurs-qualifies/programme-selection-travailleurs-qualifies/exigences/connaissance-francais' },
  quebecRequirements: { label: 'Québec: PSTQ requirements', href: 'https://www.quebec.ca/immigration/permanente/travailleurs-qualifies/programme-selection-travailleurs-qualifies/exigences' },
  quebecTable: { label: 'Québec: French level correspondence table (PDF)', href: 'https://cdn-contenu.quebec.ca/cdn-contenu/immigration/formulaires/fr/PSTQ/TAB_PSTQ_Correspondance_niveaux_francais.pdf' },
  tef: { label: 'CCI: TEF Canada presentation', href: 'https://www.lefrancaisdesaffaires.fr/candidat/test-evaluation-francais/tef-canada/presentation/' },
  tefTestDay: { label: 'CCI: TEF Canada on test day', href: 'https://www.lefrancaisdesaffaires.fr/candidat/test-evaluation-francais/tef-canada/passation/' },
  tefResults: { label: 'CCI: TEF Canada results', href: 'https://www.lefrancaisdesaffaires.fr/candidat/test-evaluation-francais/tef-canada/resultats/' },
  tefValidity: { label: 'CCI: TEF Canada attestation', href: 'https://www.lefrancaisdesaffaires.fr/candidat/test-evaluation-francais/tef-canada/attestation/' },
  tefSpeaking: { label: 'CCI: TEF speaking test examples (PDF)', href: 'https://www.lefrancaisdesaffaires.fr/wp-content/uploads/2024/10/tef-exemples-epreuve-eo.pdf' },
  tefNclc: { label: 'CCI: TEF score to NCLC table (PDF)', href: 'https://www.lefrancaisdesaffaires.fr/wp-content/uploads/2024/10/correspondance-tef-nclc.pdf' },
  tefQuebec: { label: 'CCI: TEF Québec (TEFAQ)', href: 'https://www.lefrancaisdesaffaires.fr/candidat/test-evaluation-francais/tef-quebec/presentation/' },
  tefChoice: { label: 'CCI: choose the right TEF', href: 'https://www.lefrancaisdesaffaires.fr/candidat/test-evaluation-francais/choix-motivation/' },
  cciNetwork: { label: 'CCI: Le français des affaires partners', href: 'https://www.lefrancaisdesaffaires.fr/partenaire/' },
} satisfies Record<string, GuideSource>;
type SourceKey = keyof typeof sources;
const p = (text: string, ...keys: SourceKey[]): GuideParagraph => ({ text, sources: keys.map(key => sources[key]) });
const s = (...keys: SourceKey[]) => keys.map(key => sources[key]);
const reviewed = '2026-12-06';
const practice = (text: string) => ({ href: '/app/practice', label: 'Start free practice in Franco', text });

export const publicGuides: PublicGuide[] = [
  {
    path: '/guides/delf-b2-writing',
    title: 'DELF B2 writing: the 250-word argumentative essay | Franco',
    description: 'DELF B2 writing explained from official FEI sources: 1 hour, 250 words minimum, five marking criteria out of 25, common mistakes and a worked sample.',
    heading: 'DELF B2 writing: how to pass the 250-word argumentative essay',
    region: 'France Éducation international · DELF tout public, junior and scolaire · sample in France French (fr-FR)',
    reviewed,
    answer: p('DELF B2 writing is a one-hour paper with one task: a personal, argued position of at least 250 words, such as a contribution to a debate, a formal letter or a critical article. It is marked out of 25; you need 50/100 across the four papers and at least 5/25 in each.', 'b2', 'b2Manual'),
    practice: practice('Practise argued writing and B2 grammar with Franco’s free practice sessions, then come back to the checklist below.'),
    sections: [
      { id: 'task', question: 'What does the DELF B2 writing task ask you to do?', paragraphs: [
        p('FEI’s B2 page sets the task in one line: “Écrire 1 texte de 250 mots minimum.” The exam cover in the candidate manual describes it as a “prise de position personnelle argumentée (contribution à un débat, lettre formelle, article critique…)” — a personal, argued position.', 'b2', 'b2Manual'),
        p('The manual adds what that means in practice: “Je dois prendre position sur un sujet et argumenter pour défendre mes idées. Je dois essayer de convaincre le destinataire.” The instruction decides the genre — the manual also lists a report — so match the format the prompt names.', 'b2Manual'),
      ], table: { caption: 'DELF B2 writing at a glance (tout public)', headers: ['Feature', 'Official rule'], rows: [
        ['Duration', '1 hour'],
        ['Number of tasks', '1 exercise: defend a personal point of view'],
        ['Length', '250 words minimum — “Je peux écrire plus mais je ne dois pas écrire moins.”'],
        ['Text types', 'Contribution to a debate, formal letter, critical article, report — as the instruction requires'],
        ['Score', '/25, marked by two examiners (double marking is compulsory)'],
        ['Materials', 'No dictionary; non-erasable pen; drafts are not marked'],
      ], sources: s('b2', 'b2Manual', 'b2Grid') } },
      { id: 'exam', question: 'How does writing fit into the full DELF B2 exam?', paragraphs: [
        p('DELF B2 has four papers, each marked out of 25. FEI’s rule: “Seuil de réussite pour obtenir le diplôme : 50/100. Note minimale requise par épreuve : 5/25.” FEI’s B2 page is blunter: a mark below 5/25 in any paper “est éliminatoire”, even with 50/100 overall.', 'b2', 'b2Manual'),
        p('The three group papers are taken together and last 2 hours 30 minutes. The July 2026 manual notes that two formats are in circulation, so the comprehension papers have two or three exercises depending on the format used on exam day.', 'b2Manual'),
      ], table: { caption: 'The four DELF B2 papers', headers: ['Paper', 'Format', 'Duration'], rows: [
        ['Listening', 'Group paper; 2 or 3 exercises', 'About 30 minutes'],
        ['Reading', 'Group paper; 2 or 3 exercises', '1 hour'],
        ['Writing', 'Group paper; 1 argued text, 250 words minimum', '1 hour'],
        ['Speaking', 'Individual, two examiners; sustained monologue then interaction', '20 minutes, after 30 minutes’ preparation'],
      ], sources: s('b2', 'b2Manual') } },
      { id: 'marking', question: 'How is DELF B2 writing marked?', paragraphs: [
        p('Examiners use a five-criterion grid. Each criterion is scored 0, 1, 3 or 5 — not answered or insufficient, below B2, B2, or B2+ — for a maximum of 25. FEI states that “la double évaluation est obligatoire pour tous les niveaux et toutes les compétences.”', 'b2Grid'),
        p('The candidate manual turns the grid into checks you can apply while drafting: “Le type de texte que j’écris correspond à la consigne”, “Je peux argumenter en détail et donner des exemples précis”, and “il y a des paragraphes (introduction, développement, conclusion)”.', 'b2Manual'),
      ], table: { caption: 'DELF B2 writing criteria (5 points each, 25 in total)', headers: ['Criterion', 'What examiners look for'], rows: [
        ['Task completion (réalisation de la tâche)', 'The text type matches the instruction; facts presented in detail; detailed argument with precise examples; advantages and disadvantages'],
        ['Coherence and cohesion', 'Paragraphs with an introduction, development and conclusion; connectors such as néanmoins, bien que, ainsi, par conséquent'],
        ['Sociolinguistic fit', 'Opening and closing formulas suited to the reader; an appropriate register'],
        ['Vocabulary (lexique)', 'Words chosen correctly for the context; repetition avoided'],
        ['Grammar (morphosyntaxe)', 'Past tenses, conditional, subjunctive, imperative, gerund; agreement of verbs, nouns and adjectives'],
      ], sources: s('b2Grid', 'b2Manual') } },
      { id: 'word-count', question: 'How are the 250 words counted, and what happens if you write fewer?', paragraphs: [
        p('FEI counts “un ensemble de caractères, séparé par un espace” as one word. Its examples: “J’ai fait des travaux chez moi” is 6 words, and “rendez-vous” is 1. Write your total at the bottom of your answer sheet, as the manual asks.', 'b2Manual', 'b2Training'),
        p('The examiners’ grid sets one hard floor: “si le candidat produit moins de 50 % du nombre de mots attendus (soit 124 mots ou moins), attribuez 0 à l’ensemble des critères”. FEI does not publish a separate deduction for 125–249 words, but the manual is explicit that you must not write fewer than 250.', 'b2Grid', 'b2Manual'),
      ] },
      { id: 'mistakes', question: 'What are the most common DELF B2 writing mistakes?', paragraphs: [
        p('These mistakes come straight from the official grid’s penalties and the manual’s advice. Each one costs points on a named criterion.', 'b2Grid', 'b2Manual'),
      ], list: [
        p('Writing the wrong kind of text. A “hors-sujet discursif” — for example an essay when the prompt asks for a formal letter — cannot score B2 for task completion or coherence.', 'b2Grid'),
        p('Drifting off the topic. A “hors-sujet thématique” cannot reach B2+ for task completion or vocabulary; a text off both topic and genre scores 0 on three criteria.', 'b2Grid'),
        p('Writing too little. 124 words or fewer scores 0 on every criterion, and the manual says not to go below 250.', 'b2Grid', 'b2Manual'),
        p('Arguing only one side. The manual advises: “Je pense à nuancer mon opinion en donnant des arguments pour et des arguments contre.”', 'b2Manual'),
        p('Skipping the structure. The text needs an introduction, a development and a conclusion; plan on scrap paper, which is not marked.', 'b2Manual'),
        p('Ignoring the reader. A formal letter needs suitable opening and closing formulas and a consistent register.', 'b2Manual'),
        p('Not checking. The manual suggests 5 to 10 minutes to check spelling and grammar; FEI’s training page says to use 5.', 'b2Manual', 'b2Training'),
      ] },
      { id: 'sample', question: 'What does a strong DELF B2 essay look like?', paragraphs: [
        p('The task and answer below are original, written by Franco to show the criteria in action. They are not taken from an FEI paper; FEI publishes its own sample papers on the B2 page.', 'b2'),
      ], sample: {
        title: 'Sample task: a forum contribution',
        lang: 'fr-FR',
        basis: p('Modelled on the official format: one argued text of at least 250 words in a genre named by the instruction.', 'b2', 'b2Manual'),
        prompt: [
          'Sur le forum de votre ville, un habitant pose la question suivante : « Faut-il rendre les transports en commun gratuits pour tous ? »',
          'Vous décidez de participer au débat. Vous écrivez un texte argumenté dans lequel vous donnez votre opinion de manière nuancée, en vous appuyant sur des exemples précis. (250 mots minimum)',
        ],
        answerLabel: 'Worked answer — 271 words in the body, not counting the title or stand-alone punctuation',
        answer: [
          'Transports gratuits : une fausse bonne idée ?',
          'Depuis quelques semaines, le débat sur la gratuité des transports en commun anime notre forum. Si l’idée paraît séduisante, elle mérite pourtant d’être examinée de près. Pour ma part, je suis favorable à une gratuité ciblée plutôt qu’à une gratuité totale, et je voudrais expliquer pourquoi.',
          'Il faut d’abord reconnaître les avantages de cette mesure. Un réseau gratuit encourage les habitants à laisser leur voiture au garage, ce qui réduit les embouteillages et la pollution. De plus, il redonne du pouvoir d’achat aux ménages modestes, pour qui un abonnement mensuel représente une dépense non négligeable. Ainsi, une étudiante qui habite en banlieue et se rend chaque jour à l’université pourrait économiser une somme importante sur l’année.',
          'Néanmoins, la gratuité a un coût, que quelqu’un finit toujours par payer. Si la billetterie disparaît, ce sont les impôts locaux qui devront compenser cette perte de recettes. Par ailleurs, un réseau déjà saturé aux heures de pointe risquerait de l’être davantage, sans que la qualité du service s’améliore. Or, de nombreux usagers réclament avant tout des bus plus fréquents et plus ponctuels, et non des trajets gratuits dans des véhicules bondés.',
          'C’est pourquoi une solution intermédiaire me semble plus juste : réserver la gratuité aux jeunes, aux demandeurs d’emploi et aux personnes âgées, tout en consacrant les recettes restantes à l’entretien et à la modernisation du réseau. Bien que cette option soit moins spectaculaire, elle permettrait de concilier justice sociale et efficacité.',
          'En conclusion, la gratuité totale n’est pas une baguette magique. Avant de la défendre, demandons-nous quel réseau nous voulons vraiment : un réseau gratuit mais saturé, ou un réseau efficace et accessible à tous ?',
        ],
        notes: [
          'Task completion: it is a forum contribution, as asked; the position (targeted, not universal, free transport) is stated in the first paragraph; both advantages and drawbacks are argued with a concrete example.',
          'Coherence and cohesion: five paragraphs — introduction, for, against, proposal, conclusion — linked by d’abord, de plus, ainsi, néanmoins, par ailleurs, or, c’est pourquoi and bien que.',
          'Sociolinguistic fit: a standard, courteous register suited to a public forum, with a title and a closing question that addresses other readers.',
          'Vocabulary: precise topic words (gratuité ciblée, billetterie, recettes, heures de pointe, pouvoir d’achat) instead of vague general terms.',
          'Grammar: subjunctive after bien que and sans que (soit, s’améliore), conditionals (pourrait, risquerait, permettrait) and relative clauses (pour qui, ce qui).',
        ],
      } },
      { id: 'recognition', question: 'Where can you use DELF B2 — France, Québec or Canada?', paragraphs: [
        p('FEI calls the diploma “reconnu dans le monde entier, et il est valable à vie”. It states that DELF B2 can be used to obtain French nationality and to enter French and other francophone universities, while the manual advises checking the level each administration or institution requires.', 'delf', 'b2Manual'),
        p('Québec: the skilled-worker programme (PSTQ) lists the DELF among accepted French tests and diplomas, asks for a full scan of the diploma, and states that results must be two years old or less on the date you apply. Québec’s correspondence table places DELF B2 at levels 7–8 of the Échelle québécoise.', 'quebecFrench', 'quebecTable'),
        p('Federal Canada: for Express Entry, IRCC lists only TEF Canada and TCF Canada as French tests, so a DELF diploma is not an Express Entry language result.', 'irccTests'),
      ] },
    ],
    faq: [
      { question: 'Is 250 words a strict minimum in DELF B2 writing?', answer: p('Yes. The candidate manual says “je ne dois pas écrire moins”. The examiners’ grid scores every criterion 0 at 124 words or fewer; FEI publishes no separate rule between 125 and 249 words.', 'b2Manual', 'b2Grid') },
      { question: 'Can I use a dictionary in the DELF B2 writing paper?', answer: p('No. The manual’s exam-day rules exclude dictionaries; write with a non-erasable pen and cross out mistakes neatly.', 'b2Manual') },
      { question: 'Is the DELF B2 junior writing task the same as tout public?', answer: p('The same candidate manual covers tout public, scolaire and junior B2, with the same writing description, the same timing and the same 50/100 and 5/25 rules. Junior and scolaire themes are adapted to teenagers.', 'b2Manual') },
      { question: 'Do I need DELF B1 before taking B2?', answer: p('No. FEI treats each diploma as independent: the manual says you can sit one level without holding the level below.', 'b2Manual') },
      { question: 'When can I retake DELF B2?', answer: p('The manual says you can register for the same exam at the following session only after you receive your results.', 'b2Manual') },
    ],
  },
  {
    path: '/guides/tef-canada-speaking',
    title: 'TEF Canada speaking: Section A and B tasks explained | Franco',
    description: 'TEF Canada speaking from official CCI and IRCC sources: 15 minutes, Section A and B tasks, scoring, the NCLC tables, common mistakes and a worked sample.',
    heading: 'TEF Canada speaking: what Section A and Section B ask you to do',
    region: 'CCI Paris Île-de-France · Canada federal immigration, citizenship and Québec · sample in Canadian French (fr-CA)',
    reviewed,
    answer: p('TEF Canada speaking lasts 15 minutes, face to face with an examiner, in two role plays. Section A (5 minutes): phone about an everyday advertisement and ask about ten questions to get information. Section B (10 minutes): present an advertisement to a friend and argue to convince them. It is recorded and scored 0–699.', 'tef', 'tefSpeaking', 'tefTestDay', 'tefResults'),
    practice: practice('Build speaking confidence with Franco’s free practice — questions, opinions and everyday role-play vocabulary.'),
    sections: [
      { id: 'sections', question: 'What do you do in TEF Canada Section A and Section B?', paragraphs: [
        p('CCI’s official examples give the instruction for each section. Section A: “Vous téléphonez pour avoir plus d’informations. → Posez une dizaine de questions. → Votre examinateur(trice) joue le rôle de votre interlocuteur(trice).” Section B: “Vous en parlez à un(e) ami(e)… → Présentez-lui ce document ; → Essayez de le (la) convaincre.”', 'tefSpeaking'),
        p('Both sections start from an everyday advertisement — a job offer, a service, leisure, housing or a public notice. The test is face to face with an examiner, and no paper, notes or documents of your own are allowed.', 'tefSpeaking', 'tefTestDay'),
      ], table: { caption: 'TEF Canada speaking: the two sections', headers: ['Section', 'Duration', 'Goal', 'What examiners assess'], rows: [
        ['Section A — “Obtenir des renseignements”', '5 minutes', 'Ask about ten questions by phone to get information about an advertisement', 'Getting information, asking for clarification, holding a formal conversation'],
        ['Section B — “Argumenter pour convaincre”', '10 minutes', 'Present an advertisement to a friend and argue to convince them to take part', 'Presenting a situation, developing ideas, holding an informal conversation'],
      ], sources: s('tef', 'tefSpeaking') } },
      { id: 'format', question: 'How does speaking fit into the full TEF Canada?', paragraphs: [
        p('TEF Canada has four tests. CCI states: “Toutes les épreuves doivent être passées le même jour pour que votre attestation soit reconnue par les autorités canadiennes.” In listening, each audio is played once and you cannot go back.', 'tef', 'tefTestDay'),
        p('CCI’s official speaking examples do not state a preparation time for either section, so this guide does not give one. Confirm the day’s timetable with your test centre.', 'tefSpeaking', 'tef'),
      ], table: { caption: 'The four TEF Canada tests', headers: ['Test', 'Format', 'Duration'], rows: [
        ['Listening', '40 multiple-choice questions', '40 minutes'],
        ['Reading', '40 multiple-choice questions', '60 minutes'],
        ['Writing', 'Section A: continue an article (80 words minimum); Section B: give and justify your view (200 words minimum)', '60 minutes (25 + 35)'],
        ['Speaking', 'Section A and Section B role plays with an examiner', '15 minutes (5 + 10)'],
      ], sources: s('tef', 'tefTestDay') } },
      { id: 'scoring', question: 'How is TEF Canada speaking scored?', paragraphs: [
        p('The test is “systématiquement enregistrée pour permettre une double évaluation”: the examiner in the room marks it, then a second, independent examiner marks the recording. CCI lists the criteria as “compétence à communiquer, lexique, grammaire, organisation, aisance, etc.”', 'tefTestDay', 'tefResults'),
        p('CCI’s examples split this into the quality and effectiveness of what you say — adapted to the situation, clear, detailed, with natural reactions to the examiner — and your command of spoken French: vocabulary, syntax (tenses and moods) and pronunciation.', 'tefSpeaking'),
        p('Your attestation reports “votre score TEF, de 0 à 699 points ; votre niveau CECRL, de A1 à C2 ; votre niveau NCLC, de 1 à 12”, plus equivalences on the older TEF score scales that some procedures still use. CCI says nearly 130,000 candidates take its TEF and professional French diplomas each year, through more than 500 centres.', 'tefResults', 'cciNetwork'),
      ] },
      { id: 'nclc', question: 'What TEF speaking score equals each NCLC level?', paragraphs: [
        p('There are two official columns, and they are not interchangeable. IRCC’s graduate work permit table gives /699 bands for TEF tests taken after 10 December 2023. For Express Entry, IRCC says your level is based on the “Équivalence ancien score” column: “Only enter the scores for each language ability from that column.”', 'irccTables', 'irccTests'),
        p('IRCC describes the “Score / 699” column as not compatible with the Express Entry system at this time. CCI’s own table matches the /699 bands to NCLC 9 and splits the top band into NCLC 10, 11 and 12.', 'irccTests', 'tefNclc'),
      ], table: { caption: 'TEF Canada speaking to NCLC — IRCC', headers: ['NCLC level', 'Score /699 (tests after 10 Dec 2023)', 'Équivalence ancien score (enter this in Express Entry)'], rows: [
        ['NCLC 10', '556–699', '393–450'],
        ['NCLC 9', '518–555', '371–392'],
        ['NCLC 8', '494–517', '349–370'],
        ['NCLC 7', '456–493', '310–348'],
        ['NCLC 6', '422–455', '271–309'],
        ['NCLC 5', '387–421', '226–270'],
        ['NCLC 4', '328–386', '181–225'],
      ], sources: s('irccTables', 'irccTests', 'tefNclc') } },
      { id: 'quebec', question: 'What changes for TEF Québec (TEFAQ) and for citizenship?', paragraphs: [
        p('TEFAQ is the Québec version, recognised by Québec’s immigration ministry since 2006. Each test can be taken on its own, and its speaking test has the same format: 15 minutes, Section A “Obtenir des renseignements” (5 minutes) and Section B “Argumenter pour convaincre” (10 minutes). Results are valid for two years.', 'tefQuebec'),
        p('Québec’s skilled-worker programme (PSTQ) accepts TEFAQ, TEF Canada and the TEF among other tests, taken at an accredited centre, with results two years old or less when you apply. Its main stream requires oral level 7 or higher and written level 5 or higher on the Échelle québécoise — not the NCLC scale.', 'quebecFrench', 'quebecRequirements'),
        p('For Canadian citizenship, CCI lists two compulsory TEF Canada tests — listening and speaking — and states that “un niveau minimum NCLC 4 est requis” for both.', 'tef', 'tefChoice'),
      ] },
      { id: 'mistakes', question: 'What are the most common TEF Canada speaking mistakes?', paragraphs: [
        p('Each mistake below maps to an official instruction or marking criterion.', 'tefSpeaking'),
      ], list: [
        p('Asking too few questions in Section A. The instruction asks for “une dizaine de questions”, and examiners check that you ask for clarification of the answers you get.', 'tefSpeaking'),
        p('Using the wrong register. Section A is assessed as a formal conversation and Section B as an informal one: vous to the advertiser, tu to your friend.', 'tefSpeaking'),
        p('Describing the advertisement without arguing. Section B’s objective is to present the document and then argue to convince the examiner to take part.', 'tefSpeaking'),
        p('Ignoring the examiner’s objections. Examiners judge whether your reactions to their interventions are adapted, spontaneous and natural.', 'tefSpeaking'),
        p('Giving vague answers. The criteria ask whether what you say is brief and vague or precise and detailed.', 'tefSpeaking'),
        p('Planning to read from notes. No paper, notes or documents are allowed in the oral tests.', 'tefTestDay'),
        p('Entering the /699 score in Express Entry. IRCC requires the “Équivalence ancien score” column.', 'irccTests'),
      ] },
      { id: 'sample', question: 'What does a strong Section B answer sound like?', paragraphs: [
        p('The advertisement and answer below are original, written by Franco to follow CCI’s Section B instruction pattern. They are not CCI test material; CCI publishes its own examples.', 'tefSpeaking'),
      ], sample: {
        title: 'Sample Section B task: a community garden',
        lang: 'fr-CA',
        basis: p('Modelled on the official format: present an everyday advertisement to a friend, played by the examiner, and argue to convince them to take part.', 'tefSpeaking'),
        prompt: [
          'Annonce : « Jardin communautaire du quartier — Parcelles disponibles pour la saison. Outils fournis, cotisation modeste, ateliers gratuits pour débutants le samedi matin. »',
          'Vous avez lu cette annonce. Vous en parlez à un ami qui vient d’emménager dans le quartier et qui ne connaît personne. → Présentez-lui ce document ; → Essayez de le convaincre de s’inscrire avec vous.',
        ],
        answerLabel: 'Worked answer — an excerpt showing the pattern, not the full 10 minutes',
        answer: [
          'Candidat : Salut Marc ! Écoute, j’ai vu une annonce qui devrait t’intéresser. Le jardin communautaire du quartier a des parcelles libres pour la saison. Les outils sont fournis, et il y a des ateliers gratuits pour débutants le samedi matin.',
          'Examinateur : Bof, je n’ai jamais jardiné de ma vie…',
          'Candidat : Justement ! Les ateliers sont faits pour les débutants. Tu apprendrais à faire pousser tes propres tomates, et franchement, rien ne vaut des légumes que tu as cultivés toi-même.',
          'Examinateur : Mais je travaille beaucoup, je n’aurai pas le temps.',
          'Candidat : Je comprends, mais ça ne demande pas tant de temps : une heure ou deux par semaine suffisent. Et si on prend une parcelle ensemble, on pourra se relayer. Quand tu seras débordé, je m’en occuperai.',
          'Examinateur : Et ça coûte cher ?',
          'Candidat : Non, la cotisation est modeste, et pense à ce que tu économiseras à l’épicerie ! Surtout, tu viens d’arriver : c’est la meilleure façon de rencontrer tes voisins. Allez, on va s’inscrire samedi ?',
        ],
        notes: [
          'Presents the document first — what, where, what is included — before arguing, matching both parts of the instruction.',
          'Answers every objection with a new argument (beginners welcome, little time needed, low cost, meeting neighbours) instead of repeating the same one.',
          'Keeps an informal register with tu, as Section B is assessed as an informal conversation.',
          'Uses varied tenses and moods: conditional (apprendrais), future (pourra, seras, occuperai), si + present, and a direct closing question that asks for a decision.',
          'Franco wrote this sample in Canadian French (épicerie, for groceries); the variant is our choice and not a claim about what CCI examiners expect.',
        ],
      } },
    ],
    faq: [
      { question: 'Is there preparation time in TEF Canada speaking?', answer: p('CCI’s official speaking examples and test-day page do not state a preparation time, so we do not give one. Ask your centre before test day.', 'tefSpeaking', 'tefTestDay') },
      { question: 'Can I take notes into the TEF speaking test?', answer: p('No. CCI says no paper, notes or documents are allowed during the oral comprehension and oral expression tests.', 'tefTestDay') },
      { question: 'How long are TEF Canada results valid?', answer: p('CCI: valid for two years from the date the attestation is issued. For Express Entry, IRCC requires results less than two years old when you create your profile and when you apply for permanent residence.', 'tef', 'tefValidity', 'irccTests') },
      { question: 'How soon can I retake TEF Canada?', answer: p('CCI applies a 20-day waiting period between sittings, and results are sent within 1 to 10 working days.', 'tef', 'tefValidity') },
      { question: 'Which TEF speaking score is NCLC 7?', answer: p('On the /699 scale for tests after 10 December 2023, 456–493. For Express Entry, use the Équivalence ancien score column, where NCLC 7 is 310–348.', 'irccTables', 'irccTests') },
    ],
  },
  {
    path: '/guides/tcf-canada-listening',
    title: 'TCF Canada listening: 699 scale to CEFR and NCLC | Franco',
    description: 'TCF Canada listening from official sources: 39 questions in 35 minutes, the 100–699 score to CEFR bands, the IRCC NCLC table and a worked sample question.',
    heading: 'TCF Canada listening: how the 699 scale maps to CEFR levels',
    region: 'France Éducation international · Canada federal immigration and Québec · sample in Canadian French (fr-CA)',
    reviewed,
    answer: p('TCF Canada listening has 39 multiple-choice questions in 35 minutes, each recording played once, in order of increasing difficulty. Scores run from 100 to 699: 100–199 is A1, 200–299 A2, 300–399 B1, 400–499 B2, 500–599 C1 and 600–699 C2. Speaking and writing are marked out of 20 instead.', 'tcf', 'tcfManual'),
    practice: practice('Train your ear with Franco’s free listening and comprehension practice before you book.'),
    sections: [
      { id: 'format', question: 'What is the TCF Canada listening test format?', paragraphs: [
        p('FEI describes the paper as “39 questions à choix multiple (4 choix de réponses, une seule réponse correcte). Durée : 35 minutes.” Questions follow “un principe de difficulté progressive”, so the last items are the hardest.', 'tcf'),
        p('Each recording is heard once: “Chaque enregistrement n’est diffusé qu’une seule fois. La question est posée après l’écoute du document sonore.” Centres run TCF Canada on paper or on computer; the manual’s item counts are given for paper sessions, so check your session format with your centre.', 'tcf', 'tcfPresentation', 'tcfManual'),
      ], table: { caption: 'TCF Canada listening at a glance', headers: ['Feature', 'Official rule'], rows: [
        ['Questions', '39 multiple-choice questions, options A–D, one correct answer'],
        ['Duration', '35 minutes'],
        ['Playback', 'Each recording played once; question asked after listening'],
        ['Order', 'Progressive difficulty'],
        ['Score', '100–699, with a CEFR level from “A1 non atteint” to C2'],
        ['Late arrival', 'No admission once the listening paper has started'],
      ], sources: s('tcf', 'tcfManual') } },
      { id: 'cefr', question: 'How does the TCF score of 100–699 map to CEFR levels?', paragraphs: [
        p('The multiple-choice papers (listening and reading) share one scale. FEI’s candidate manual gives the bands below; a score under 100 is reported as “A1 non atteint” (A1 not reached).', 'tcfManual'),
        p('One detail to know: page 23 of the November 2026 manual starts A1 at 100, while page 25 and Québec’s correspondence table start it at 101. Every other boundary is identical across the official documents.', 'tcfManual', 'quebecTable'),
      ], table: { caption: 'TCF listening and reading scores to CEFR (FEI)', headers: ['CEFR level', 'TCF score'], rows: [
        ['A1 not reached', '0–99'],
        ['A1', '100–199 (101–199 on manual p. 25 and Québec’s table)'],
        ['A2', '200–299'],
        ['B1', '300–399'],
        ['B2', '400–499'],
        ['C1', '500–599'],
        ['C2', '600–699'],
      ], sources: s('tcfManual', 'quebecTable') } },
      { id: 'nclc', question: 'What TCF listening score do you need for each NCLC level?', paragraphs: [
        p('For Canadian immigration, IRCC converts each ability to an NCLC level separately. The listening ranges below are from IRCC’s equivalency table; NCLC 7 starts at 458, inside the CEFR B2 band.', 'irccTables', 'irccTests'),
        p('Minimums depend on the programme: IRCC lists NCLC 7 for the Canadian Experience Class in TEER 0 or 1 jobs (NCLC 5 for TEER 2 or 3) and for the Federal Skilled Worker first official language; the Federal Skilled Trades Program needs NCLC 5 in listening. Results “must be less than 2 years old”.', 'irccTests'),
      ], table: { caption: 'TCF Canada listening (compréhension de l’oral) to NCLC — IRCC', headers: ['NCLC level', 'TCF Canada listening score'], rows: [
        ['NCLC 10+', '549–699'],
        ['NCLC 9', '523–548'],
        ['NCLC 8', '503–522'],
        ['NCLC 7', '458–502'],
        ['NCLC 6', '398–457'],
        ['NCLC 5', '369–397'],
        ['NCLC 4', '331–368'],
      ], sources: s('irccTables', 'irccTests') } },
      { id: 'four-tests', question: 'Why are TCF speaking and writing not on the 699 scale?', paragraphs: [
        p('Only the multiple-choice papers are scored 100–699. FEI’s manual says the attestation gives a score for listening and reading and a “note sur 20” for writing and speaking, each with its own CEFR level. All four tests are compulsory for TCF Canada; FEI gives a total time of 2 hours 47 minutes.', 'tcfManual', 'tcf'),
        p('On the /20 scale, FEI maps 2–5 to A2, 6–9 to B1, 10–13 to B2, 14–17 to C1 and 18–20 to C2. IRCC’s NCLC 7 for speaking and writing is 10–11/20.', 'tcfManual', 'irccTables'),
      ], table: { caption: 'The four TCF Canada tests', headers: ['Test', 'Format', 'Duration', 'Scale'], rows: [
        ['Listening', '39 multiple-choice questions', '35 minutes', '100–699'],
        ['Reading', '39 multiple-choice questions', '60 minutes', '100–699'],
        ['Writing', '3 tasks', '60 minutes', '/20'],
        ['Speaking', '3 tasks, face to face with an examiner', '12 minutes, including 2 minutes’ preparation', '/20'],
      ], sources: s('tcf', 'tcfManual') } },
      { id: 'quebec', question: 'What changes for TCF Québec listening and for Québec immigration?', paragraphs: [
        p('TCF Québec is modular: you choose one to four tests. Its listening paper is shorter — 29 multiple-choice questions in 25 minutes on paper (34 items on computer, 5 unscored) — with the same single playback, progressive difficulty and 100–699 scale as TCF Canada. Results are valid for two years.', 'tcfQuebec', 'tcfQuebecPresentation', 'tcfManual'),
        p('Québec’s skilled-worker programme (PSTQ) accepts TCF Québec, TCF Canada, the TCF and other listed tests, provided results are two years old or less when you apply. Its main stream asks for oral level 7 or higher and written level 5 or higher on the Échelle québécoise, a different scale from NCLC.', 'quebecFrench', 'quebecRequirements'),
        p('Québec publishes its own TCF-to-Échelle québécoise table. For listening it splits A2 in two: 200–259 is level 3 and 260–299 is level 4. Use Québec’s table, not IRCC’s NCLC table, for a Québec application.', 'quebecTable'),
      ] },
      { id: 'mistakes', question: 'What are the most common TCF listening mistakes?', paragraphs: [
        p('FEI’s own advice for the multiple-choice papers points to the traps below.', 'tcf'),
      ], list: [
        p('Taking notes. FEI advises “ne pas perdre de temps en prenant des notes pour les épreuves QCM”.', 'tcf'),
        p('Losing focus on a recording you cannot replay. FEI asks candidates to “rester le plus concentré possible notamment pendant l’épreuve de compréhension orale”.', 'tcf'),
        p('Meeting the format for the first time on exam day. FEI publishes seven listening examples to try before you book.', 'tcf', 'tcfSamples'),
        p('Arriving late. No one is admitted once the listening paper starts, and no one may leave during it.', 'tcfManual'),
        p('Booking the wrong variant. TCF Québec listening has 29 questions, and Express Entry names TCF Canada.', 'tcfQuebec', 'irccTests'),
        p('Letting the attestation expire. TCF Canada results are valid for two years from the date results are issued.', 'tcf'),
      ] },
      { id: 'sample', question: 'What does a TCF-style listening question look like?', paragraphs: [
        p('The script and question below are original, written by Franco in the TCF’s four-option format. They are not FEI items; use FEI’s sample page for official examples.', 'tcfSamples'),
      ], sample: {
        title: 'Sample question: a voicemail message',
        lang: 'fr-CA',
        basis: p('Modelled on the official format: one recording heard once, then one question with four options and a single correct answer.', 'tcf'),
        prompt: [
          'Transcription de l’enregistrement : « Bonjour, ici Karine, de la clinique dentaire Saint-Denis. Je vous appelle au sujet de votre rendez-vous de jeudi matin. Malheureusement, la docteure Tremblay sera absente cette journée-là. On peut vous proposer vendredi à 14 h, ou bien mardi prochain à 9 h 30. Rappelez-nous avant mercredi midi pour confirmer, sinon votre rendez-vous sera automatiquement déplacé au mardi. Merci, bonne journée ! »',
          'Question : Que se passera-t-il si la personne ne rappelle pas la clinique ?',
          'A. Le rendez-vous de jeudi sera maintenu. B. Le rendez-vous aura lieu vendredi à 14 h. C. Le rendez-vous aura lieu mardi prochain à 9 h 30. D. Le rendez-vous sera annulé.',
        ],
        answerLabel: 'Worked answer',
        answer: [
          'Réponse : C. Karine précise : « sinon votre rendez-vous sera automatiquement déplacé au mardi », c’est-à-dire mardi prochain à 9 h 30.',
          'A est faux : la docteure est absente jeudi. B n’est qu’une proposition, valable seulement si la personne rappelle. D n’est jamais mentionné.',
        ],
        notes: [
          'Read the question and the four options before the audio starts, so you know you are listening for a consequence.',
          'Distractors reuse words you really hear (vendredi, 14 h); the right answer depends on the condition introduced by sinon.',
          'The key detail comes near the end, which is common in messages — stay focused until the recording stops, because it plays once.',
          'Franco wrote this script in Canadian French; the variant is our choice and not a claim about the accents used in TCF recordings.',
        ],
      } },
    ],
    faq: [
      { question: 'Is a TCF score of 699 a percentage?', answer: p('No. 100–699 is a scale with CEFR bands, not a percentage of correct answers. Read your level from the band table and your NCLC level from IRCC’s table.', 'tcfManual', 'irccTables') },
      { question: 'How long is a TCF Canada result valid?', answer: p('FEI: “Votre attestation aura une durée de validité de 2 ans à partir de la date de délivrance des résultats.” IRCC also requires results less than two years old.', 'tcf', 'irccTests') },
      { question: 'How soon can I retake TCF Canada?', answer: p('FEI requires at least 20 days between two sittings. Results for paper sessions arrive within 15 working days.', 'tcf') },
      { question: 'Do I have to take all four TCF Canada tests?', answer: p('Yes. All four tests are compulsory for TCF Canada; TCF Québec is the modular version.', 'tcf', 'tcfQuebec') },
      { question: 'What listening score is NCLC 7 on TCF Canada?', answer: p('458 to 502 is NCLC 7; 503 starts NCLC 8. NCLC 7 is assessed separately for each ability, so listening alone does not meet a four-skill requirement.', 'irccTables') },
    ],
  },
];
