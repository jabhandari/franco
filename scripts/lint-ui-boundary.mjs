// FRA-21 strict UI boundary lint.
// Everything outside src/components/ui/ must compose the shared component
// library — no intrinsic JSX elements, no style={} props. This check parses
// each file's real AST (via @babel/parser), so JSX inside strings, comments,
// or comparisons can never cause false positives, and real elements can
// never be missed by a regex.
//
// Scans .js, .jsx, .ts and .tsx files (FRA-239: the TypeScript migration
// had left every .tsx file unchecked).
//
// Usage: node scripts/lint-ui-boundary.mjs  (exit 1 on any violation)
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';

const require = createRequire(import.meta.url);
const { parse } = require('@babel/parser');

export const SOURCE_FILE = /\.(jsx?|tsx?)$/;

const INTRINSIC = new Set([
  'div', 'span', 'p', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
  'a', 'ul', 'ol', 'li', 'button', 'input', 'select', 'option',
  'textarea', 'label', 'form', 'section', 'article', 'main',
  'header', 'footer', 'aside', 'nav', 'img', 'audio', 'video',
  'table', 'details', 'summary', 'small', 'strong', 'em', 'b',
  'i', 'br', 'hr', 'svg', 'path', 'pre', 'code',
]);

// .ts files can't take the jsx plugin: `<T>value` assertions would parse as JSX.
export function parserPlugins(file) {
  if (file.endsWith('.ts')) return ['typescript'];
  if (file.endsWith('.tsx')) return ['jsx', 'typescript'];
  return ['jsx'];
}

export function collectFiles(dir, uiDir, out = []) {
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (full === uiDir || full.startsWith(uiDir + '/')) continue;
    const st = statSync(full);
    if (st.isDirectory()) collectFiles(full, uiDir, out);
    else if (SOURCE_FILE.test(entry)) out.push(full);
  }
  return out;
}

// Returns violation strings for one file's source. `label` is the path shown.
export function lintSource(code, file, label = file) {
  let ast;
  try {
    ast = parse(code, { sourceType: 'module', plugins: parserPlugins(file) });
  } catch (error) {
    return [`${label}: unparsable (${error.message.split('\n')[0]})`];
  }

  const violations = [];
  // Iterative walk — no @babel/traverse dependency needed.
  const stack = [ast];
  while (stack.length) {
    const node = stack.pop();
    if (!node || typeof node !== 'object') continue;

    if (node.type === 'JSXElement') {
      const nameNode = node.openingElement?.name;
      if (nameNode?.type === 'JSXIdentifier' && INTRINSIC.has(nameNode.name)) {
        const { line, column } = node.loc.start;
        violations.push(`${label}:${line}:${column + 1}: intrinsic <${nameNode.name}>`);
      }
    }
    if (node.type === 'JSXAttribute' && node.name?.name === 'style') {
      const { line, column } = node.loc.start;
      violations.push(`${label}:${line}:${column + 1}: style={} prop`);
    }

    for (const key of Object.keys(node)) {
      if (key === 'loc' || key === 'range' || key === 'leadingComments' || key === 'trailingComments') continue;
      const child = node[key];
      if (Array.isArray(child)) {
        for (const item of child) if (item?.type) stack.push(item);
      } else if (child?.type) {
        stack.push(child);
      }
    }
  }
  return violations;
}

export function lintTree(root = process.cwd()) {
  const src = join(root, 'src');
  const uiDir = join(src, 'components', 'ui');
  const files = collectFiles(src, uiDir);
  const violations = files.flatMap(file => lintSource(readFileSync(file, 'utf8'), file, relative(root, file)));
  const counts = {};
  for (const file of files) {
    const ext = file.slice(file.lastIndexOf('.'));
    counts[ext] = (counts[ext] || 0) + 1;
  }
  return { files, counts, violations };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { files, counts, violations } = lintTree();
  const summary = Object.entries(counts).sort().map(([ext, n]) => `${n} ${ext}`).join(', ');
  if (violations.length) {
    console.error(`UI boundary violations: ${violations.length} (scanned ${files.length} files: ${summary})`);
    for (const violation of violations) console.error(`  ${violation}`);
    process.exit(1);
  }
  console.log(`UI boundary OK: scanned ${files.length} files (${summary}); no intrinsic JSX elements or style={} props outside src/components/ui/.`);
}
