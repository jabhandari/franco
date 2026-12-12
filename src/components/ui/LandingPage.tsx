import React from 'react';
import type { PublicGuide } from '../../types';
import { guideShortTitle } from '../../presenters/public-guide.presenter';
import { PublicFooter } from './PublicFooter';
import { PublicHeader } from './PublicHeader';
import { TryQuestion } from './TryQuestion';

// The real Q&A shown on the page. index.html publishes the same pairs as FAQPage
// JSON-LD, and scripts/test-structured-data.mjs fails if they drift: keep each
// string on one line, because that test also matches this source verbatim.
const faq = [
  { question: 'Is Franco free?', answer: 'Yes. Creating an account is free, and so are the lessons, stories and practice inside it. There are no ads.' },
  { question: 'Can Franco prepare me for TCF Canada or TEF Canada?', answer: 'Franco is independent practice, not an official exam or score. Set TCF Canada, TEF Canada or DELF/DALF as your goal, practise all four skills, and read our source-linked guides to each exam’s format and scores.' },
  { question: 'What is the difference between TCF Canada and TEF Canada?', answer: 'Both are accepted for Express Entry, and both test listening, reading, writing and speaking. They differ in task formats, timing and question counts. Our TEF Canada vs TCF Canada guide compares them section by section.' },
  { question: 'I’m a complete beginner. Where do I start?', answer: 'Choose to start from zero when you sign up, and you begin at A1. If you already know some French, a 2-minute placement finds your level.' },
  { question: 'Does Franco teach Québec French?', answer: 'Yes. Choose France, Québec or both. Shared French is always included, and your progress stays together if you switch.' },
];

// "Try one now" (A2, où vs ou): radio inputs and CSS :has(), no script.
const whereRule = <>Use <em lang="fr">où</em> to ask where something is. <em lang="fr">Ou</em> without the accent means “or”.</>;

const disclaimer = 'Franco is an independent learning app. Its exam practice is not an official exam, certification or guarantee of results, and its guides are not issued by France Éducation international, CCI Paris Île-de-France, IRCC or the Gouvernement du Québec.';

/** Public landing (FRA-278): static, build-rendered, no client script or data dependencies. */
export function LandingPage({ guides }: { guides: PublicGuide[] }): React.JSX.Element {
  const guideLinks = guides.map(guide => ({ href: guide.path, label: guideShortTitle(guide) }));
  return (
    <div className="landing">
      <PublicHeader />
      <main id="public-content">
        <section className="landing-hero" aria-labelledby="landing-title">
          <div className="landing-hero-inner">
            <div className="landing-hero-copy">
              <p className="landing-pill">Free · A1 to C2 · France and Québec French</p>
              <h1 id="landing-title">Learn French for the exam. <span>Or for life.</span></h1>
              <p className="landing-lede">Franco is a free French course with structured lessons, stories, speaking practice and exam preparation for TCF Canada, TEF Canada and DELF. Start at your level and follow one clear plan.</p>
              <div className="landing-ctas">
                <a className="landing-cta" href="/app/signup">Start learning free <span aria-hidden="true">→</span></a>
                <a className="landing-cta-outline" href="/guides">Read the free exam guides</a>
              </div>
              <p className="landing-caption">No card, no ads. Your progress is saved to your account.</p>
            </div>
            <TryQuestion
              name="landing-try" heading="Try one now" headingStyle="sticker" eyebrow="A2 · Getting around"
              prompt="Excusez-moi, la gare, c’est" blank="où" promptEnd={'\u00a0?'} lang="fr" optionsLang="fr"
              translation="Excuse me, where is the station?" legend="Choose the missing word"
              options={[{ text: 'ou', correct: false }, { text: 'où', correct: true }, { text: 'quand', correct: false }, { text: 'qui', correct: false }]}
              right={<><strong>Parfait.</strong> <span>{whereRule}</span></>}
              wrong={<><strong>Almost. It’s <span lang="fr">où</span>.</strong> <span>{whereRule}</span></>}
            />
          </div>
        </section>

        <section className="landing-section" aria-labelledby="landing-paths-title">
          <h2 id="landing-paths-title" className="landing-title-wide">Two ways in. One course that adapts to why you’re here.</h2>
          <div className="landing-paths">
            <article className="landing-path landing-path-exam">
              <p className="landing-path-label">For exam candidates</p>
              <h3>Prepare for TCF Canada, TEF Canada or DELF</h3>
              <p>Set your exam, your target and your date. Each day’s plan counts down to it, with practice in all four skills and free guides to each exam’s format and scores.</p>
              <ul className="landing-chips"><li>Listening · reading · writing · speaking</li><li>Exam-date countdown</li><li>Source-linked guides</li></ul>
              <p className="landing-path-note">Independent practice. Not an official exam, certification, or a guarantee of results.</p>
              <a href="/app/signup">Set your exam goal</a>
            </article>
            <article className="landing-path landing-path-everyday">
              <p className="landing-path-label">For everyone else</p>
              <h3>Learn French for travel, a move, or just because</h3>
              <p>A lesson from your path, a short story, new words of the day. Pick France, Québec or both.</p>
              <ul className="landing-chips"><li>90 topics, A1 to C2</li><li>50 original stories</li><li>Words of the day</li></ul>
              <a href="/app/signup">Start your path</a>
            </article>
          </div>
        </section>

        <section className="landing-section" id="inside" aria-labelledby="landing-inside-title">
          <h2 id="landing-inside-title">What’s inside</h2>
          <div className="landing-bento">
            <article className="landing-tile landing-tile-wide" id="path">
              <div className="landing-tile-copy">
                <h3>A path, not a pile of exercises</h3>
                <p>90 grammar topics from A1 to C2, in a suggested order. Each lesson teaches one idea, checks it, then has you use it.</p>
              </div>
              <ol className="landing-path-preview" aria-hidden="true">
                <li><span>Passé composé vs imparfait</span><span>Done</span></li>
                <li><span>Relative pronouns</span><span>Up next</span></li>
                <li><span>Reported speech</span><span>B2</span></li>
              </ol>
            </article>
            <article className="landing-tile landing-tile-coral" id="speaking">
              <h3>Speak, get feedback</h3>
              <p>Pick a situation, talk out loud, and get a transcript with corrections after each turn.</p>
            </article>
            <article className="landing-tile landing-tile-navy" id="stories">
              <h3>Stories at your level</h3>
              <p>50 original stories across six levels, each with six questions that check you understood.</p>
            </article>
            <article className="landing-tile">
              <h3>Review that sticks</h3>
              <p>Your mistakes come back on a spaced schedule until you get them right.</p>
            </article>
            <article className="landing-tile">
              <h3>Race a friend</h3>
              <p>Send a link and play live. Friends can join without an account.</p>
            </article>
          </div>
        </section>

        <section className="landing-section" id="guides" aria-labelledby="landing-guides-title">
          <h2 id="landing-guides-title">Free exam guides</h2>
          <ul className="landing-guides">
            {guides.map(guide => <li key={guide.path}>
              <a href={guide.path}><strong>{guideShortTitle(guide)}</strong><span>{guide.description}</span><span className="landing-guide-more">Read the guide <span aria-hidden="true">→</span></span></a>
            </li>)}
          </ul>
          <a className="landing-all-guides" href="/guides">All exam guides</a>
        </section>

        <section className="landing-section landing-faq" id="faq" aria-labelledby="landing-faq-title">
          <h2 id="landing-faq-title">Questions, answered</h2>
          <div className="landing-faq-list">
            {faq.map((item, index) => <details className="landing-faq-item" key={item.question} open={index === 0}>
              <summary>{item.question}</summary>
              <p>{item.answer}</p>
            </details>)}
          </div>
        </section>

        <section className="landing-closing" aria-labelledby="landing-closing-title">
          <div className="landing-closing-inner">
            <h2 id="landing-closing-title">Your next chapter starts with <span lang="fr">bonjour.</span></h2>
            <div className="landing-ctas">
              <a className="landing-cta" href="/app/signup">Start learning free <span aria-hidden="true">→</span></a>
              <a className="landing-closing-login" href="/app/login">Already learning? Log in</a>
            </div>
          </div>
        </section>
      </main>
      <PublicFooter disclaimer={disclaimer} columns={[
        { heading: 'Exam guides', links: [...guideLinks, { href: '/guides', label: 'All exam guides' }] },
        { heading: 'Franco', links: [{ href: '/app/signup', label: 'Start free' }, { href: '/app/login', label: 'Log in' }, { href: '#inside', label: 'What’s inside' }, { href: '#faq', label: 'Questions' }, { href: '/privacy', label: 'Privacy' }, { href: '/terms', label: 'Terms' }] },
      ]} />
    </div>
  );
}
