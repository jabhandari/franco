// Render tests for FRA-250: OnboardingStep, and the label, hint and lang
// props added to ChoiceCardGroup, ChipGroup and SectionHeader. Static markup
// only (react-dom/server).
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
// Direct imports: the barrel also exports components that load the API client.
import { ChipGroup } from './ChipGroup';
import { ChoiceCardGroup } from './ChoiceCard';
import { OnboardingStep } from './OnboardingStep';
import { SectionHeader } from './SectionHeader';

const html = (node: React.ReactElement): string => renderToStaticMarkup(node);
const noop = () => {};
const steps = [{ title: 'Your goal', hint: 'Why' }, { title: 'Your level', hint: 'Placement' }, { title: 'Your plan', hint: 'Today' }];

// OnboardingStep: rail with done, current and next steps; question and footer.
const page = html(
  <OnboardingStep steps={steps} current={1} eyebrow="Step 2 of 3" title="Find your level" lede="Ten questions." quote={{ french: 'Petit à petit.', english: 'Little by little.' }} exit={{ label: 'Log out', onClick: noop }} footer={<span>actions</span>}>
    <span>body</span>
  </OnboardingStep>,
);
assert.match(page, /^<div class="v2-onboarding"><aside class="v2-onboarding__rail" aria-label="Setup">/);
assert.match(page, /<ol class="v2-onboarding__steps" aria-label="Setup steps">/);
assert.match(page, /<li class="v2-onboarding__step v2-onboarding__step--done">[^]*Your goal<span class="v2-visually-hidden"> \(done\)<\/span>/);
assert.match(page, /<li class="v2-onboarding__step v2-onboarding__step--current" aria-current="step"><span class="v2-onboarding__number" aria-hidden="true">2<\/span>/);
assert.match(page, /<li class="v2-onboarding__step v2-onboarding__step--next"><span class="v2-onboarding__number" aria-hidden="true">3<\/span>/);
assert.match(page, /<blockquote class="v2-onboarding__french" lang="fr">Petit à petit\.<\/blockquote><figcaption class="v2-onboarding__english">Little by little\.<\/figcaption>/);
assert.match(page, /<button type="button" class="v2-onboarding__exit">Log out<\/button>/);
assert.match(page, /<main class="v2-onboarding__main"><header class="v2-onboarding__header"><p class="v2-onboarding__eyebrow">Step 2 of 3<\/p><h1 class="v2-onboarding__title" tabindex="-1">Find your level<\/h1><p class="v2-onboarding__lede">Ten questions\.<\/p><\/header><span>body<\/span><div class="v2-onboarding__footer"><span>actions<\/span><\/div><\/main>/);
// A single question: no step list, no foot.
const prompt = html(<OnboardingStep title="What brings you to French?" footer={null}><span>body</span></OnboardingStep>);
assert.doesNotMatch(prompt, /v2-onboarding__steps|v2-onboarding__foot"|v2-onboarding__eyebrow/);

// ChoiceCardGroup: a visible heading names the group; French titles marked.
const goals = html(<ChoiceCardGroup showLabel label="I have an exam coming up" options={[{ value: 'tcf', title: 'TCF Canada' }]} value={null} onChange={noop} columns={3} />);
const headingId = goals.match(/<h2 id="([^"]+)" class="v2-choice-field__label">I have an exam coming up<\/h2>/)?.[1];
assert.ok(headingId, 'group heading');
assert.match(goals, new RegExp(`^<div class="v2-choice-field"><h2[^>]*>[^<]*</h2><div class="v2-choice-group v2-choice-group--cols-3" role="group" aria-labelledby="${headingId}">`));
assert.doesNotMatch(goals, /aria-label=/);
const answers = html(<ChoiceCardGroup label="Question 1 of 10" options={[{ value: 'A', title: 'Le' }]} value="A" onChange={noop} lang="fr" />);
assert.match(answers, /^<div class="v2-choice-group v2-choice-group--cols-2" role="group" aria-label="Question 1 of 10">/);
assert.match(answers, /<span class="v2-choice-card__title" lang="fr">Le<\/span>/);

// ChipGroup: visible label and a hint that describes the group.
const chips = html(<ChipGroup showLabel label="When is your exam?" hint="We pace mocks to your date." options={[{ value: 'soon', label: '1–3 months' }]} value="soon" onChange={noop} />);
const ids = chips.match(/role="group" aria-labelledby="([^"]+)" aria-describedby="([^"]+)"/);
assert.ok(ids, 'chip group labelled and described');
assert.match(chips, new RegExp(`^<div class="v2-chip-field"><span id="${ids[1]}" class="v2-chip-field__label">When is your exam\\?</span>`));
assert.match(chips, new RegExp(`<span id="${ids[2]}" class="v2-chip-field__hint">We pace mocks to your date\\.</span></div>$`));
assert.match(html(<ChipGroup label="Filter" options={[{ value: 'a', label: 'A' }]} value={null} onChange={noop} />), /^<div class="v2-chip-group" role="group" aria-label="Filter">/);

// SectionHeader: a French title.
assert.match(html(<SectionHeader title="Je ne ___ pas." titleLang="fr" />), /<h2 class="v2-section-header__title" lang="fr">Je ne ___ pas\.<\/h2>/);

console.log('onboarding step: ok (rail states, single question, labelled choice and chip groups, French titles)');
