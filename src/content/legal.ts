// Public legal pages: /privacy and /terms (static build). Each claim here
// describes what the code does today; change it in the PR that changes the
// behaviour (a new provider, new stored data, payments).

export type LegalSection = { heading: string; paragraphs: string[]; items?: string[] };
export type LegalDocument = {
  path: '/privacy' | '/terms';
  title: string;
  description: string;
  heading: string;
  /** YYYY-MM-DD the text last changed. */
  updated: string;
  intro: string;
  sections: LegalSection[];
};

export const legalContact = 'frentinilearning@gmail.com';

export const privacyPolicy: LegalDocument = {
  path: '/privacy',
  title: 'Privacy policy | Franco',
  description: 'What Franco collects when you learn French with it, why, who processes it on our behalf, how long it is kept and how to have it deleted.',
  heading: 'Privacy policy',
  updated: '2026-12-12',
  intro: 'Franco is a free French-learning app. This page explains what we collect, why we collect it and what you can ask us to do with it. We do not sell your data, show ads or use tracking or advertising cookies.',
  sections: [{
    heading: 'What we collect',
    paragraphs: ['Only what the app needs to work:'],
    items: [
      'Account details: your email address, first and last name, and a salted hash of your password (never the password itself). If you sign in with Google, we receive your Google account ID, email address and name.',
      'Learning data: your level, goals and accent preference, the answers you give, your mistakes, saved words, lesson and story progress, game results and mock exam results.',
      'Speaking practice: recordings you make are sent for transcription so we can give feedback. Practice recordings are not stored after transcription; we keep only the length, the outcome and a fingerprint of the transcript. Recordings you make in a mock exam are stored with that exam so they can be scored and you can review them.',
      'Text you send to the conversation tutor, translation and writing tools, which is processed to generate a reply.',
      'Security data: session tokens, one-time email links, and short-lived, hashed records of email requests and IP addresses used to limit abuse. Our hosting providers keep standard server logs, which include IP addresses.',
    ],
  }, {
    heading: 'How we use it',
    paragraphs: ['To run your account, keep your progress, choose what to practise next, give feedback on your answers, send the emails you ask for (account verification and password reset) and protect the service from abuse. We do not use your data for advertising and we do not sell it.'],
  }, {
    heading: 'Who processes it for us',
    paragraphs: ['We use a small number of providers, each only for the job listed:'],
    items: [
      'Supabase: database hosting (United States).',
      'Render: API hosting.',
      'Cloudflare: website hosting.',
      'Google: sign-in with Google, and Gmail for sending account emails.',
      'Groq: transcription of speaking practice and AI feedback, translation and conversation replies. Recordings and text are sent for processing only.',
    ],
  }, {
    heading: 'Cookies and browser storage',
    paragraphs: ['Franco does not set tracking or advertising cookies and does not use third-party analytics. The app stores a few items in your browser to work: your sign-in session (cleared when you close the tab), your theme choice and your saved notebook entries.'],
  }, {
    heading: 'How long we keep it',
    paragraphs: ['Account and learning data are kept while your account exists. Email links expire after 1 hour (password reset) or 24 hours (verification). Abuse-prevention records are deleted after about 2 hours. When you ask us to delete your account, we delete your account and the learning data linked to it.'],
  }, {
    heading: 'Your choices',
    paragraphs: [`You can ask for a copy of your data, ask us to correct it, or ask us to delete your account and its data, by emailing ${legalContact} from the address on your account. We reply within 30 days.`],
  }, {
    heading: 'Children',
    paragraphs: ['Franco is not directed at children under 13, and we do not knowingly collect their data. If you believe a child has created an account, contact us and we will delete it.'],
  }, {
    heading: 'Changes',
    paragraphs: ['If we change what we collect or who processes it, we update this page and its date. Significant changes will also be shown in the app.'],
  }, {
    heading: 'Contact',
    paragraphs: [`Questions about privacy: ${legalContact}.`],
  }],
};

export const termsOfService: LegalDocument = {
  path: '/terms',
  title: 'Terms of service | Franco',
  description: 'The terms for using Franco, the free French-learning app: your account, acceptable use, our content, exam practice disclaimers and liability.',
  heading: 'Terms of service',
  updated: '2026-12-12',
  intro: 'These terms apply when you use Franco. By creating an account or using the app, you agree to them.',
  sections: [{
    heading: 'The service',
    paragraphs: ['Franco is a free app for learning French, with lessons, stories, games, speaking practice and practice for French exams. Features may change, and we may add, change or remove them at any time.'],
  }, {
    heading: 'Your account',
    paragraphs: ['Give an email address you control and keep your password private. You are responsible for activity on your account. One person per account.'],
  }, {
    heading: 'Acceptable use',
    paragraphs: ['Do not:'],
    items: [
      'break the law or violate anyone’s rights through Franco;',
      'try to access other people’s accounts or data, or get around security or usage limits;',
      'overload, scrape or automate the service, or reverse-engineer it beyond what the law allows;',
      'submit content that is abusive, hateful or sexually explicit, including in speaking and conversation practice.',
    ],
  }, {
    heading: 'Our content',
    paragraphs: ['Lessons, questions, stories, audio and other content in Franco belong to Franco or its licensors. You may use them for your own learning. Do not copy, republish or sell them.'],
  }, {
    heading: 'Exam practice',
    paragraphs: ['Franco is independent and not affiliated with France Éducation international, CCI Paris Île-de-France, IRCC or any exam body. Practice scores and level estimates are guides to help you prepare. They are not official results and do not predict or guarantee an exam score.'],
  }, {
    heading: 'AI features',
    paragraphs: ['Some feedback, transcriptions, translations and conversation replies are generated automatically and can be wrong. Check anything important.'],
  }, {
    heading: 'Ending use',
    paragraphs: [`You can stop using Franco at any time and ask us to delete your account by emailing ${legalContact}. We may suspend or close accounts that break these terms.`],
  }, {
    heading: 'Disclaimer and liability',
    paragraphs: ['Franco is provided free, “as is” and “as available”, without warranties of any kind. To the extent the law allows, we are not liable for indirect or consequential losses, or for lost data, from using or being unable to use Franco. Nothing in these terms limits rights you have under the law that cannot be limited.'],
  }, {
    heading: 'Changes',
    paragraphs: ['We may update these terms. We will change the date on this page, and continuing to use Franco after a change means you accept the new terms.'],
  }, {
    heading: 'Contact',
    paragraphs: [`Questions about these terms: ${legalContact}.`],
  }],
};

export const legalDocuments: LegalDocument[] = [privacyPolicy, termsOfService];
