// Local synthetic preview. Requires an EXISTING Playwright install; no downloads,
// accounts, engine, database or providers. Temporary Vite entries are removed.
import assert from 'node:assert/strict';
import { mkdir, writeFile, rm } from 'node:fs/promises';
import { spawn, execFile } from 'node:child_process';
import { promisify } from 'node:util';
const runFile = promisify(execFile);
import { setTimeout } from 'node:timers/promises';
import { buildExamReport } from '../server/exam-reports.js';
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE);
const state = { identity: 'DELF', variant: 'quebec', level: 'B1', status: 'completed', tasks: { CO: [{ id: 'co', prompt: 'Repérer le lieu du rendez-vous' }], CE: [{ id: 'ce', prompt: 'Identifier l’idée principale du document' }], PE: [{ id: 'pe', prompt: 'Donner son avis' }], PO: [{ id: 'po', prompt: 'Présenter son point de vue' }] }, answers: { co: 'a', ce: 'b' } };
const expected = { response_json: { answer: 'a' }, evaluation_json: { mode: 'choice' } };
const criteria = [['task','Respect de la consigne',2],['facts','Capacité à présenter des faits',4],['opinion','Capacité à exprimer sa pensée',4],['cohesion','Cohérence et cohésion',3],['vocabulary','Étendue du vocabulaire',2],['lexical','Maîtrise du vocabulaire',2],['spelling','Orthographe lexicale',2],['sentences','Élaboration des phrases',2],['tenses','Choix des temps et modes',2],['grammar','Morphosyntaxe / orthographe grammaticale',2]].map(([id,label,max]) => ({ id, label, max, score: id === 'cohesion' ? 0.5 : max / 2, weak: id === 'cohesion', justification: id === 'cohesion' ? 'Reliez vos idées avec des connecteurs et un exemple.' : 'Poursuivez votre pratique avec des exemples précis.', quote: 'Je préfère le bus.' }));
const report = buildExamReport('fixture-1', state, { expectations: { co: expected, ce: expected }, grades: { pe: { criteria, rubricVersion: 'ciep-half-point-v1', calibration: 'pending_human_scoring' }, po: { status: 'low_confidence' } }, now: '2026-10-28T12:00:00Z' });
const pending = buildExamReport('fixture-2', state, { grades: { pe: { status: 'pending' } }, now: '2026-10-27T12:00:00Z' });
const output = 'docs/screenshots/fra-192';
const html = '.exam-report-preview.html'; const entry = '.exam-report-preview.tsx';
const beforeEntry = '.exam-report-practice-before.tsx';
const branchPoint = (await runFile('git', ['merge-base', 'HEAD', 'origin/main'])).stdout.trim();
let server, browser;
try {
  await mkdir(output, { recursive: true });
  const beforeSource = (await runFile('git', ['show', `${branchPoint}:src/views/Practice.tsx`])).stdout.replaceAll("'../", "'./src/").replace("'./PastQuestions'", "'./src/views/PastQuestions'");
  await writeFile(beforeEntry, beforeSource);
  await writeFile(html, '<html lang="fr"><meta charset="UTF-8"><div id="root"></div><script type="module" src="/.exam-report-preview.tsx"></script></html>');
  await writeFile(entry, `import React from 'react'; import {createRoot} from 'react-dom/client'; import {ExamReports} from './src/views/ExamReports'; import {Practice} from './src/views/Practice'; import {Practice as BeforePractice} from './.exam-report-practice-before'; import './src/styles.css'; document.documentElement.dataset.theme=new URLSearchParams(location.search).get('theme')||sessionStorage.getItem('preview_theme')||'light'; sessionStorage.setItem('preview_theme',document.documentElement.dataset.theme); createRoot(document.getElementById('root')).render(<main className="main-content"><p>FIXTURE SYNTHÉTIQUE · aucune calibration ni note réelle</p>{new URLSearchParams(location.search).get("baseline") === "practice" ? <BeforePractice token="fixture-only" /> : location.pathname === "/practice" || new URLSearchParams(location.search).get("preview") === "practice" ? <Practice token="fixture-only" /> : <ExamReports token="fixture-only" />}</main>);`);
  server = spawn(process.execPath, ['node_modules/vite/bin/vite.js','--host','127.0.0.1','--port','5192','--strictPort'], { stdio: 'ignore', env: { ...process.env, VITE_API_URL: '' } });
  let ready = false;
  for (let i = 0; i < 50; i++) { try { if ((await fetch(`http://127.0.0.1:5192/${html}`)).ok) { ready = true; break; } } catch {} await setTimeout(200); }
  assert.ok(ready, 'Vite ready');
  browser = await chromium.launch({ headless: true, executablePath: process.env.CHROMIUM_EXECUTABLE, args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu'] });
  for (const theme of ['light', 'dark']) {
    const page = await browser.newPage({ viewport: { width: 1100, height: 1000 } });
    const errors = []; page.on('pageerror', error => errors.push(error.message));
    await page.route('http://127.0.0.1:5192/**', async route => {
      const requested = new URL(route.request().url());
      const asset = await fetch(requested.pathname === '/practice' ? `http://127.0.0.1:5192/${html}` : requested);
      await route.fulfill({ status: asset.status, headers: Object.fromEntries(asset.headers), body: Buffer.from(await asset.arrayBuffer()) });
    });
    let requestedType = '';
    await page.route(url => url.pathname === '/api/content/v1/items', route => {
      requestedType = new URL(route.request().url()).searchParams.get('types');
      return route.fulfill({ json: { total: 1, items: [{ id: 'practice-fixture', type: 'word_order', level: 'B1', item_kind: 'content_item', queue_kind: null, media: [], prompt: 'Reliez les idées de la phrase.', tokens: ['Je', 'préfère', 'le', 'bus.'] }] } });
    });
    await page.route(url => url.pathname === '/api/me', route => route.fulfill({ json: { profile: { current_level: 'B1' }, skill_progress: [] } }));
    await page.goto(`http://127.0.0.1:5192/${html}?theme=${theme}&baseline=practice`);
    await page.getByRole('heading', { name: 'What would you like to work on?' }).waitFor();
    await page.screenshot({ path: `${output}/before-practice-${theme}.png`, fullPage: false, animations: 'disabled' });
    await page.goto(`http://127.0.0.1:5192/${html}?theme=${theme}&preview=practice`);
    await page.getByRole('link', { name: 'Mes bilans d’examens blancs' }).waitFor();
    await page.screenshot({ path: `${output}/after-practice-${theme}.png`, fullPage: false, animations: 'disabled' });
    let generated = false;
    await page.route(url => url.pathname.startsWith('/api/me/exam-reports'), route => {
      assert.equal(route.request().headers().authorization, 'Bearer fixture-only');
      if (route.request().method() === 'POST') { generated = true; return route.fulfill({ json: report }); }
      return route.fulfill({ json: { reports: generated ? [report,pending] : [] } });
    });
    await page.goto(`http://127.0.0.1:5192/${html}?theme=${theme}`);
    await page.getByText('Aucun bilan enregistré.').waitFor();
    await page.screenshot({ path: `${output}/empty-${theme}.png`, fullPage: false, animations: 'disabled' });
    await page.goto(`http://127.0.0.1:5192/${html}?theme=${theme}&session=fixture-1`);
    await page.getByRole('heading', { name: 'Production écrite' }).waitFor().catch(async error => { console.error(await page.locator('body').innerText(), errors); throw error; });
    await page.getByText('Confiance insuffisante · à confirmer').waitFor();
    assert.equal(await page.getByRole('link', { name: /Travailler ce critère/ }).count(), 2);
    const href = await page.getByRole('link', { name: /Production écrite/ }).getAttribute('href');
    assert.ok(href.includes('skill=ecrire') && href.includes('exercise=word_order'));
    assert.match(await page.locator('body').innerText(), /ne déterminent ni réussite ni échec/);
    await page.screenshot({ path: `${output}/report-${theme}.png`, fullPage: false, animations: 'disabled' });
    await page.getByText('Cohérence et cohésion · 0.5 / 3', { exact: true }).evaluate(element => element.scrollIntoView({ behavior: 'instant', block: 'center' }));
    await page.screenshot({ path: `${output}/criterion-${theme}.png`, fullPage: false, animations: 'disabled' });
    // Exercise actual browser clicks repeatedly: history selection must survive
    // rendering and must never retain the previous attempt's numeric grades.
    for (let attempt = 0; attempt < 3; attempt++) {
      await page.getByRole('button', { name: /27\/10\/2026/ }).click();
      await page.getByText('Correction en attente', { exact: true }).waitFor();
      assert.equal(await page.getByText('Cohérence et cohésion · 0.5 / 3', { exact: true }).count(), 0);
      await page.getByRole('button', { name: /28\/10\/2026/ }).click();
      await page.getByText('Cohérence et cohésion · 0.5 / 3', { exact: true }).waitFor();
    }
    await page.getByRole('button', { name: /27\/10\/2026/ }).click();
    await page.getByText('Correction en attente', { exact: true }).waitFor().catch(async error => { console.error(await page.locator('body').innerText(), errors); throw error; });
    await page.getByText('Correction en attente', { exact: true }).evaluate(element => element.scrollIntoView({ behavior: 'instant', block: 'center' }));
    await page.screenshot({ path: `${output}/pending-${theme}.png`, fullPage: false, animations: 'disabled' });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByRole('button', { name: /28\/10\/2026/ }).click();
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
    if (theme === 'light') await page.screenshot({ path: `${output}/report-mobile.png`, fullPage: false, animations: 'disabled' });
    await page.getByRole('link', { name: /Production écrite/ }).evaluate(element => element.click());
    await page.getByText('Reliez les idées de la phrase.', { exact: true }).waitFor();
    assert.equal(requestedType, 'word_order');
    assert.equal(await page.locator('html').getAttribute('data-theme'), theme);
    assert.equal(await page.getByText('CLB', { exact: false }).count(), 0);
    assert.equal(await page.getByText('Choose a skill to see your levels.').count(), 0);
    await page.screenshot({ path: `${output}/remediation-${theme}.png`, fullPage: false, animations: 'disabled' });
    assert.deepEqual(errors, []);
    await page.close();
  }
  console.log('Report UI passed: both themes, mobile, empty/pending/uncertain grades, history selection, disclaimer and remediation hrefs. Synthetic fixtures only.');
} finally { await browser?.close(); server?.kill(); await rm(html, { force: true }); await rm(entry, { force: true }); await rm(beforeEntry, { force: true }); }
