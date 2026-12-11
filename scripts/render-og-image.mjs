// Code-native share card, rasterized at build time; no committed binary asset.
// No application dependency, executable image code, external requests or claims.
import { readFile, writeFile } from 'node:fs/promises';
import sharp from 'sharp';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
const source = await readFile(new URL('../src/styles.css', import.meta.url), 'utf8');
function token(name) {
  // The first definition is the :root (light) value; the share card uses the fixed fills.
  const value = source.match(new RegExp(`--color-${name}:\\s*(#[0-9a-f]{6});`, 'i'))?.[1];
  if (!value) throw new Error(`Missing v2 colour token: ${name}`);
  return value;
}
// Landing v2 (FRA-278): the hero's blue fill, white type and lime accent.
export async function renderOgImage() {
  const font = 'Arial,Helvetica,sans-serif';
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
    <defs><pattern id="dots" width="22" height="22" patternUnits="userSpaceOnUse"><circle cx="1" cy="1" r="1" fill="${token('on-fill')}" fill-opacity="0.14"/></pattern></defs>
    <rect width="1200" height="630" fill="${token('primary-fill')}"/>
    <rect width="1200" height="630" fill="url(#dots)"/>
    <rect x="64" y="54" width="64" height="64" rx="16" fill="${token('on-fill')}"/>
    <text x="96" y="98" text-anchor="middle" font-family="${font}" font-weight="800" font-size="32" fill="${token('primary-fill')}">fr</text>
    <text x="148" y="100" font-family="${font}" font-weight="800" font-size="42" fill="${token('on-fill')}">franco</text>
    <text x="64" y="252" font-family="${font}" font-weight="800" font-size="82" fill="${token('on-fill')}">Learn French</text>
    <text x="64" y="342" font-family="${font}" font-weight="800" font-size="82" fill="${token('on-fill')}">for the exam.</text>
    <text x="64" y="432" font-family="${font}" font-weight="800" font-size="82" fill="${token('lime')}">Or for life.</text>
    <text x="64" y="530" font-family="${font}" font-size="30" fill="${token('on-fill')}">Free French lessons, stories and exam practice, A1 to C2.</text>
  </svg>`;
  return sharp(Buffer.from(svg)).png().toBuffer();
}
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  await writeFile(process.argv[2] || '/tmp/fra-225-og-image.png', await renderOgImage());
}
