// Code-native share card, rasterized at build time; no committed binary asset.
// No application dependency, executable image code, external requests or claims.
import { readFile, writeFile } from 'node:fs/promises';
import sharp from 'sharp';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
const source = await readFile(new URL('../src/styles.css', import.meta.url), 'utf8');
function palette(name) {
  const value = source.match(new RegExp(`--palette-${name}:\\s*(#[0-9a-f]{6});`, 'i'))?.[1];
  if (!value) throw new Error(`Missing palette token: ${name}`);
  return value;
}
export async function renderOgImage() {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
    <rect width="1200" height="630" fill="${palette('navy-deep')}"/>
    <rect x="64" y="54" width="64" height="64" rx="19" fill="${palette('seafoam')}"/>
    <text x="96" y="99" text-anchor="middle" font-family="Georgia,serif" font-size="42" fill="${palette('navy')}">fr</text>
    <text x="148" y="100" font-family="Georgia,serif" font-size="43" fill="${palette('paper')}">franco</text>
    <text x="64" y="266" font-family="Georgia,serif" font-size="86" fill="${palette('paper')}">Make French</text>
    <text x="64" y="370" font-family="Georgia,serif" font-size="86" fill="${palette('peach')}">part of your life.</text>
    <rect x="64" y="426" width="84" height="5" rx="2.5" fill="${palette('coral')}"/>
    <text x="64" y="506" font-family="Georgia,serif" font-size="33" fill="${palette('seafoam-bright')}">A little French can take you a long way...</text>
  </svg>`;
  return sharp(Buffer.from(svg)).png().toBuffer();
}
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  await writeFile(process.argv[2] || '/tmp/fra-225-og-image.png', await renderOgImage());
}
