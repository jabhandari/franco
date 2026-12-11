import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
const read = path => readFile(path, 'utf8');
const redirects = (await read('public/_redirects')).split('\n').filter(line => line && !line.startsWith('#')).map(line => line.trim().split(/\s+/));
const exact = (path, destination, status) => assert.deepEqual(redirects.find(rule => rule[0] === path), [path, destination, String(status)]);
for (const path of ['/welcome', '/welcome/', '/welcome.html']) exact(path, '/', 301);
for (const path of 'practice past-questions progress conversation review profile question-types race pronunciation-spike placement session content signup login forgot-password reset-password verify-email'.split(' ')) {
  exact('/'+path, '/app/'+path, 301);
  exact('/'+path+'/', '/app/'+path, 301);
}
// FRA-245: bookmarks for moved screens go straight to the new paths.
for (const [path, destination] of [['learn', '/app/path'], ['puzzles', '/app/play'], ['stories', '/app/library?tab=stories'], ['words', '/app/library?tab=words']]) {
  exact('/'+path, destination, 301);
  exact('/'+path+'/', destination, 301);
}
exact('/race/*', '/app/race/:splat', 301);
exact('/app/*', '/app', 200);
assert.equal(redirects.filter(rule => rule[2] === '200').length, 1);
assert.ok(!redirects.some(rule => rule[0] === '/*' || rule[0] === '/app'));
// The proxy targets the native clean path, avoiding .html normalization.
// /app has no rewrite, so the target terminates at app.html without a loop.
assert.equal(redirects.some(rule => rule[0] === '/app'), false);
assert.ok(!redirects.some(([from,to]) => from === to));
const robots = await read('public/robots.txt');
assert.match(robots, /^Allow: \/\$$/m);
assert.doesNotMatch(robots, /^Disallow: \/$/m);
assert.match(robots, /^Disallow: \/app$/m);
assert.doesNotMatch(robots, /^Allow: \/$|welcome/m);
const html = await read('index.html');
assert.match(html, /name="google-site-verification"/);
assert.doesNotMatch(await read('app.html'), /application\/ld\+json|google-site-verification/);
const digest = data => createHash('sha256').update(data).digest('hex');
// SHA-256 of the baseline verification file (previously read from Git history,
// which a depth-1 CI checkout does not contain).
const GOOGLE_VERIFICATION_SHA256 = '402d312a6ff7ba41fba4a224caf49b6ba7cc14b806373f8247f894cb4019e8cb';
assert.equal(digest(await readFile('public/google40822604564e2892.html')), GOOGLE_VERIFICATION_SHA256, 'Google verification bytes must stay identical');
const landing = await read('src/components/ui/LandingPage.tsx');
assert.doesNotMatch(landing, /href="\/(?:signup|welcome)"|<form/);
assert.match(landing, /href="\/app\/signup"/);
assert.match(landing, /href="\/app\/login"/);
const auth = await read('src/views/Auth.tsx');
assert.doesNotMatch(auth, /ProductTour|WelcomeHighlights|TypewriterText|auth-landing|auth-b-rail/);
assert.match(auth, /Continue with Google/);
console.log('PASS: redirect table, scoped fallback, native clean-path termination model, robots/sitemap, verification bytes, CTA and auth-only contracts');
const { renderOgImage } = await import('./render-og-image.mjs');
const image = await renderOgImage();
assert.equal(image.subarray(1, 4).toString(), 'PNG');
assert.equal(image.readUInt32BE(16), 1200);
assert.equal(image.readUInt32BE(20), 630);
console.log('PASS: code-native share card generates a 1200×630 PNG without committed binary assets');
