import postcss from 'postcss';

/** Build-only subset; src/styles.css remains the single source of styles. */
export function landingCss(source: string): string {
  const sheet = postcss.parse(source);
  sheet.walkComments(comment => { comment.remove(); });
  sheet.walkAtRules(/keyframes$/, rule => { rule.remove(); });
  sheet.walkRules(rule => {
    // Keep landing selectors and global element/reset/token rules in cascade order.
    // PostCSS splits selector lists without splitting commas inside pseudo-classes.
    const selectors = rule.selectors.filter(selector => /\.landing(?:[\s.\-:#>[+~]|$)/.test(selector) || !/[.#]/.test(selector));
    if (selectors.length) rule.selectors = selectors;
    else rule.remove();
  });
  sheet.walkAtRules(rule => { if (rule.nodes?.length === 0) rule.remove(); });
  return sheet.toString();
}
