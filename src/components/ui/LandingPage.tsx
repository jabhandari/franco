import React from 'react';

/** Public, build-rendered content with no client or data dependencies. */
export function LandingPage(): React.JSX.Element {
  return (
    <div className="landing">
      <header className="landing-nav">
        <a className="landing-brand" href="/welcome" aria-label="franco home">franco<span>✳</span></a>
        <nav aria-label="Main navigation"><a href="#learn">Explore</a><a href="/">Log in ↗</a></nav>
      </header>
      <main id="main-content">
        <section className="landing-hero" aria-labelledby="landing-title">
          <div className="landing-intro">
            <p className="landing-kicker">A LITTLE FRENCH. EVERY DAY.</p>
            <h1 id="landing-title">Make French<br />part of <em>your life.</em></h1>
            <p className="landing-lede">From your first bonjour to your next big goal. Build your French with lessons, everyday practice, and exam-style practice — at your own pace.</p>
            <a className="landing-cta" href="/signup">Start learning <span aria-hidden="true">↗</span></a>
            <p className="landing-caption">Free to get started. Room to keep growing.</p>
          </div>
          <div className="landing-art" aria-label="Illustrated French study notes">
            <p className="landing-art-label">LE PETIT CARNET / 01</p>
            <div className="landing-note"><span>EXPRESSION DU JOUR</span><p>Petit à petit,<br />l’oiseau fait<br /><em>son nid.</em></p><span>Little by little, the bird builds its nest.</span></div>
            <div className="landing-stamp" aria-hidden="true">un peu<br /><strong>chaque jour</strong><br />✳</div>
            <p className="landing-art-footer">Small steps. A whole new language.</p>
          </div>
        </section>
        <section className="landing-levels" aria-label="CEFR levels"><p>YOUR STARTING POINT.<br /><strong>YOUR NEXT CHAPTER.</strong></p><div>{['A1', 'A2', 'B1', 'B2', 'C1', 'C2'].map(level => <span key={level}>{level}</span>)}</div><p>French practice across<br />the CEFR journey.</p></section>
        <section className="landing-learn" id="learn" aria-labelledby="landing-learn-title">
          <div className="landing-section-heading"><p className="landing-kicker">FIND YOUR RHYTHM</p><h2 id="landing-learn-title">One language.<br />Plenty of ways in.</h2><p>Follow a lesson, practise a skill, or prepare for an exam. Make each visit a step forward.</p></div>
          <div className="landing-features">
            <article><span className="landing-feature-number">01 / LEARN</span><h3>Build your foundations.</h3><p>Explore French from A1 to C2 with lessons, vocabulary, and grammar. Start where you are and work towards what’s next.</p><a href="/signup">Find your starting point ↗</a></article>
            <article><span className="landing-feature-number">02 / PRACTISE</span><h3>Bring it into everyday life.</h3><p>Make time for reading, listening, writing, and speaking. Mix focused practice with stories, conversation, and puzzles.</p><a href="/signup">Make practice a habit ↗</a></article>
            <article><span className="landing-feature-number">03 / PREPARE</span><h3>Meet your next milestone.</h3><p>Try DELF and DALF exam-style practice to get familiar with exam-style tasks. Practice-grade preparation, with space to learn.</p><p className="landing-exam-note">Independent practice. Not official exams, certification, or a guarantee of results.</p></article>
          </div>
        </section>
        <section className="landing-closing"><span aria-hidden="true">✳</span><h2>Your next chapter<br />starts with <em>bonjour.</em></h2><a className="landing-cta" href="/signup">Create your free account ↗</a></section>
      </main>
      <footer className="landing-footer"><a className="landing-brand" href="/welcome">franco<span>✳</span></a><p>A little progress, every day.</p><a href="/">Already learning? Log in ↗</a></footer>
    </div>
  );
}
