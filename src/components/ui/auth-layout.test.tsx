// Render tests for FRA-271: AuthLayout, WordOfDayCard, Divider, GoogleButton,
// Field hint/action, FieldRow and PageHeader titleLang. Static markup only.
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
// Direct imports: the barrel also exports components that load the API client.
import { AuthLayout, WordOfDayCard } from './AuthLayout';
import { Divider } from './Divider';
import { Field, FieldRow } from './Field';
import { GoogleButton } from './GoogleButton';
import { PageHeader } from './Text';

const html = (node: React.ReactElement): string => renderToStaticMarkup(node);
const noop = () => {};

// AuthLayout: brand link home, the form column, a decorative aside.
const page = html(<AuthLayout word={{ word: 'la flânerie', meta: 'noun · B2 · strolling', example: 'Vive la flânerie.' }} line="One clear plan."><span>form</span></AuthLayout>);
assert.match(page, /^<div class="v2-auth"><main class="v2-auth__main"><a class="v2-auth__brand" href="\/"><span class="v2-auth__mark" aria-hidden="true">fr<\/span>franco<\/a>/);
assert.match(page, /<div class="v2-auth__column"><span>form<\/span><\/div>/);
assert.match(page, /<aside class="v2-auth__aside" aria-hidden="true">/);
assert.match(page, /<p class="v2-auth__line">One clear plan\.<\/p>/);
// No word: the line alone.
assert.doesNotMatch(html(<AuthLayout line="x"><span /></AuthLayout>), /v2-word-of-day/);

// WordOfDayCard: French word and example are marked French; no empty example.
const card = html(<WordOfDayCard word="davantage" meta="adverb · B2 · more" example="Lis davantage." />);
assert.match(card, /<span class="v2-word-of-day__tag">Mot du jour<\/span><span class="v2-word-of-day__word" lang="fr">davantage<\/span><span class="v2-word-of-day__meta">adverb · B2 · more<\/span><blockquote class="v2-word-of-day__example" lang="fr">Lis davantage\.<\/blockquote>/);
assert.doesNotMatch(html(<WordOfDayCard word="x" meta="y" />), /blockquote/);

// Divider: a plain rule, or a named separator whose words aren't read twice.
assert.equal(html(<Divider />), '<hr class="v2-divider"/>');
assert.equal(html(<Divider label="or with email" />), '<div class="v2-divider v2-divider--labelled" role="separator" aria-label="or with email"><span class="v2-divider__label" aria-hidden="true">or with email</span></div>');

// GoogleButton: a real button; loading says so and blocks a second click.
assert.match(html(<GoogleButton onClick={noop} />), /^<button type="button" class="v2-google-button"><svg[^>]*aria-hidden="true"[^]*<\/svg>Continue with Google<\/button>$/);
assert.match(html(<GoogleButton onClick={noop} loading />), /disabled="" aria-busy="true"[^]*Connecting…<\/button>$/);

// Field v2 with a hint and an action: label tied to the input, hint described,
// the action outside the label.
const field = html(<Field variant="v2" label="Password" name="password" type="password" hint="At least 8 characters." action={<a href="#f">Forgot?</a>} />);
const inputId = field.match(/<label class="v2-field__label" for="([^"]+)">Password<\/label>/)?.[1];
assert.ok(inputId, 'label for the input');
assert.match(field, new RegExp(`^<div class="v2-field"><span class="v2-field__head"><label[^>]*>Password</label><a href="#f">Forgot\\?</a></span><input class="v2-input" id="${inputId}" aria-describedby="${inputId}-hint" type="password" name="password"/><span class="v2-field__hint" id="${inputId}-hint">At least 8 characters\\.</span></div>$`));
// Without them, the v2 field keeps its Profile markup.
assert.equal(html(<Field variant="v2" label="Email" name="email" />), '<label class="v2-field"><span class="v2-field__label">Email</span><input class="v2-input" name="email"/></label>');

// FieldRow wraps its fields.
assert.equal(html(<FieldRow><span>a</span><span>b</span></FieldRow>), '<div class="v2-field-row"><span>a</span><span>b</span></div>');

// PageHeader v2: a French title is marked French.
assert.match(html(<PageHeader variant="v2" title="Bon retour !" titleLang="fr" />), /<h1 class="v2-page-header__title" lang="fr">Bon retour !<\/h1>/);
assert.match(html(<PageHeader variant="v2" title="Hello" />), /<h1 class="v2-page-header__title">Hello<\/h1>/);

console.log('auth-layout render tests passed');
