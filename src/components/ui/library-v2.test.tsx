// Render tests for the FRA-243 library v2 components: each variant maps to
// its class hooks, values clamp, and the accessible names and roles are set.
// Static markup only (react-dom/server) — none of these components has state.
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { Check, X } from 'lucide-react';
// Direct imports: the barrel also exports components that load the API client.
import { Button } from './Button';
import { Callout } from './Callout';
import { IconButton } from './IconButton';
import { Meter } from './Meter';
import { Panel } from './Panel';
import { SectionHeader } from './SectionHeader';
import { SkillEstimate } from './SkillEstimate';
import { StatTile } from './StatTile';
import { Tag } from './Tag';

const html = (node: React.ReactElement): string => renderToStaticMarkup(node);

// Panel: the v2 tones render v2-surface classes; no tone keeps the legacy panel.
assert.match(html(<Panel tone="navy" size="hero" elevation="raised">x</Panel>), /class="v2-surface v2-surface--navy v2-surface--raised v2-surface--hero"/);
assert.match(html(<Panel tone="lime" compact>x</Panel>), /class="v2-surface v2-surface--lime v2-surface--compact"/);
assert.match(html(<Panel>x</Panel>), /^<section class="v2-surface v2-surface--plain">x<\/section>$/);

// SectionHeader: eyebrow, heading level, meta and an action link.
const header = html(<SectionHeader eyebrow="Up next" title="Grammar" meta="3 of 5" action={{ label: 'See all', href: '/learn' }} level={3} id="g" />);
assert.match(header, /<h3[^>]*id="g"[^>]*>Grammar<\/h3>/);
assert.match(header, /class="v2-eyebrow"[^>]*>Up next</);
assert.match(header, /<a class="v2-link" href="\/learn">See all<\/a>/);
assert.match(html(<SectionHeader title="T" action={{ label: 'Go', onClick: () => {} }} />), /<button type="button" class="v2-link">Go<\/button>/);
assert.match(html(<SectionHeader title="T" />), /<h2/);

// Tag: tone and size classes; icons are hidden from assistive tech.
assert.match(html(<Tag tone="coral" size="sm">TCF</Tag>), /class="v2-tag v2-tag--coral v2-tag--sm"/);
assert.match(html(<Tag icon={Check}>Done</Tag>), /v2-tag--neutral v2-tag--md[^>]*><svg[^>]*aria-hidden="true"/);

// Callout: tone class, title and action.
const callout = html(<Callout tone="warm" title="12 days left." action={{ label: 'Book', href: '/exam' }}>Body</Callout>);
assert.match(callout, /v2-callout--warm/);
assert.match(callout, /12 days left\./);
assert.match(callout, /href="\/exam"/);
assert.match(html(<Callout>Plain</Callout>), /v2-callout--info/);

// StatTile: label, value, note and size.
const stat = html(<StatTile label="Day streak" value="6" note="Best: 11" size="lg" />);
assert.match(stat, /v2-stat--lg/);
assert.ok(stat.indexOf('Day streak') < stat.indexOf('>6<') && stat.includes('Best: 11'));

// Meter: role, clamped value, value text, target marker and tone.
const meter = html(<Meter label="Listening" value={142} valueLabel="NCLC 5" target={58} targetLabel="NCLC 7" tone="ember" />);
assert.match(meter, /role="meter"/);
assert.match(meter, /aria-valuenow="100"/);
assert.match(meter, /aria-valuetext="NCLC 5; target NCLC 7"/);
assert.match(meter, /v2-meter--ember/);
assert.match(meter, /width:100%/);
assert.match(meter, /left:58%/);
assert.match(html(<Meter label="L" value={-5} />), /aria-valuenow="0"/);
assert.match(html(<Meter label="Hidden" value={10} hideLabel />), /aria-label="Hidden"/);

// IconButton: required accessible name, variants, link form, pressed state.
assert.match(html(<IconButton icon={X} label="Close lesson" />), /<button type="button" class="v2-icon-button v2-icon-button--outline v2-icon-button--md" aria-label="Close lesson"/);
assert.match(html(<IconButton icon={X} label="Home" href="/" variant="solid" />), /<a class="v2-icon-button v2-icon-button--solid v2-icon-button--md" href="\/" aria-label="Home"/);
assert.match(html(<IconButton icon={X} label="Mute" pressed />), /aria-pressed="true"/);

// Button: v2 classes; solid by default; the deprecated aliases map to solid and link; loading is busy.
assert.match(html(<Button variant="solid">Go</Button>), /class="v2-button v2-button--solid v2-button--md"/);
assert.match(html(<Button variant="secondary" size="sm" active>Go</Button>), /class="v2-button v2-button--secondary v2-button--sm v2-button--active"/);
assert.match(html(<Button>Go</Button>), /^<button type="button" class="v2-button v2-button--solid v2-button--md">Go<\/button>$/);
assert.match(html(<Button variant="primary">Go</Button>), /class="v2-button v2-button--solid v2-button--md"/);
assert.match(html(<Button variant="text">Go</Button>), /class="v2-button v2-button--link v2-button--md"/);
assert.match(html(<Button variant="solid" loading>Go</Button>), /aria-busy="true"/);

// SkillEstimate (FRA-269): cells fill across the range, the best guess is solid, the target is outlined,
// and the practice-grade caption is always there, with or without a target or source.
const estimateItems = [
  { id: 'l', label: 'Listening', low: 5, high: 6, point: 5, valueLabel: 'NCLC 5–6', note: '42 first tries' },
  { id: 'r', label: 'Reading', low: 4, high: 4, point: 4, valueLabel: 'NCLC 4' },
  { id: 'w', label: 'Writing', low: null, high: null, valueLabel: 'Not enough practice yet' },
];
const estimate = html(<SkillEstimate items={estimateItems} target={7} targetLabel="NCLC 7" source="Checked." aria-label="Estimates" />);
assert.match(estimate, /^<div class="v2-skill-estimate" aria-label="Estimates">/);
assert.equal((estimate.match(/class="v2-skill-estimate__cell/g) ?? []).length, 3 * 8, 'eight cells (below 4, then 4–10) per skill');
assert.equal((estimate.match(/is-in-range/g) ?? []).length, 3, 'listening 5–6 (two cells) and reading 4 (one); writing none');
assert.equal((estimate.match(/is-target/g) ?? []).length, 3, 'the target level is outlined in every row');
assert.match(estimate, /role="img" aria-label="Listening: NCLC 5–6; target NCLC 7"/);
assert.equal((estimate.match(/is-point/g) ?? []).length, 2, 'one solid best-guess cell for each skill that has an estimate');
assert.match(estimate, /v2-skill-estimate__value v2-skill-estimate__value--empty">Not enough practice yet/);
assert.match(estimate, /<strong>Practice-grade, not official\.<\/strong> Checked\. Outlined cell: your target, NCLC 7\./);
assert.match(html(<SkillEstimate items={[]} />), /Practice-grade, not official\./, 'the caption never depends on the items');
assert.doesNotMatch(html(<SkillEstimate items={estimateItems} />), /is-target|Outlined cell/);

console.log('library v2 render tests: ok');
