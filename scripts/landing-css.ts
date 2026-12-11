import postcss from 'postcss';

/**
 * Build-only subset of src/styles.css for one static public page family.
 * Keeps rules whose selectors use the given class prefix (`.landing…`,
 * `.guide…`) plus global element/reset/token rules, in cascade order.
 * src/styles.css remains the single source of styles.
 */
export function publicPageCss(source: string, ...classPrefixes: string[]): string {
  const scoped = new RegExp(`\\.(?:${classPrefixes.join('|')})(?:[\\s.\\-:#>[+~]|$)`);
  const sheet = postcss.parse(source);
  sheet.walkComments(comment => { comment.remove(); });
  sheet.walkAtRules(/keyframes$/, rule => { rule.remove(); });
  sheet.walkAtRules('font-face', rule => { rule.remove(); });
  sheet.walkRules(rule => {
    // PostCSS splits selector lists without splitting commas inside pseudo-classes.
    const selectors = rule.selectors.filter(selector => scoped.test(selector) || !/[.#]/.test(selector));
    if (selectors.length) rule.selectors = selectors;
    else rule.remove();
  });
  sheet.walkAtRules(rule => { if (rule.nodes?.length === 0) rule.remove(); });
  return sheet.toString();
}

// Shared static chrome and blocks, by the pages that use them.
const chrome = ['public-skip', 'public-header', 'public-brand', 'public-nav', 'public-actions', 'public-login', 'public-start', 'public-footer'];
const article = ['public-breadcrumb', 'public-short-answer', 'public-key-facts'];
const question = ['public-try', 'public-sr'];

/** Homepage: landing rules, the shared header and footer, and the TryQuestion card. */
export function landingCss(source: string): string {
  return publicPageCss(source, 'landing', ...chrome, ...question);
}

/** Guide pages and the /guides hub: guide rules, the shared chrome and the article blocks. */
export function guideCss(source: string): string {
  return publicPageCss(source, 'guide', ...chrome, ...article);
}

/** Grammar pages (FRA-280): the guide template, grammar rules and the TryQuestion card. */
export function grammarCss(source: string): string {
  return publicPageCss(source, 'guide', 'grammar', ...chrome, ...article, ...question);
}
