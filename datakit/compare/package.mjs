import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Script } from 'node:vm';

const args = process.argv.slice(2);
if (args.length !== 1) throw new Error('Usage: node datakit/compare/package.mjs OUTPUT.html');
const destination = resolve(args[0]);

const inputs = ['index.html', 'compare.css', 'app.mjs', 'parse.mjs', 'compare.mjs', '../../LICENSE']
  .map(name => new URL(name, import.meta.url));
if (inputs.some(input => fileURLToPath(input) === destination)) {
  throw new Error('Choose an output path separate from the source files.');
}
const [markup, css, app, parser, comparison, license] = await Promise.all(
  inputs.map(async input => (await readFile(input, 'utf8')).replace(/\r\n?/g, '\n')),
);

function replaceOne(source, pattern, replacement) {
  if ([...source.matchAll(pattern)].length !== 1) {
    throw new Error(`Expected exactly one occurrence of ${pattern} in the source.`);
  }
  return source.replace(pattern, replacement);
}

function inlineModule(source, exports, entry) {
  for (const [kind, name] of exports) {
    const declaration = new RegExp(`^export (?=${kind} ${name}\\b)`, 'gm');
    source = replaceOne(source, declaration, '');
  }
  return `const ${entry} = (() => {\n${source.trimEnd()}\nreturn ${entry};\n})();`;
}

const canonical = markup.match(/<link rel="canonical" href="(https:\/\/[^"]+)">/)?.[1];
if (!canonical) throw new Error('The comparison page needs an HTTPS canonical URL.');
let html = markup.replace(/^[ \t]*<a\b[^>]*\bdata-hosted-only(?=\s|>)[^>]*>[^<]*<\/a>[ \t]*\n?/gm, '');
if (/\bdata-hosted-only\b/.test(html)) {
  throw new Error('Use a plain-text link for hosted-only content.');
}
html = html.replace(/<a\b[^>]*>/gi, tag => tag.replace(/\bhref="([^"]*)"/i, (attribute, href) => {
  if (href.startsWith('#')) return attribute;
  const target = new URL(href.replaceAll('&amp;', '&'), canonical);
  if (target.protocol !== 'https:') throw new Error('Offline navigation links must use HTTPS.');
  return `href="${target.href.replaceAll('&', '&amp;').replaceAll('"', '&quot;')}"`;
}));

// Remove only the two import and resource tags that this packer supplies.
let appBody = replaceOne(app, /^import \{ parseCSV \} from '\.\/parse\.mjs';\n/gm, '');
appBody = replaceOne(appBody, /^import \{ compareCSV \} from '\.\/compare\.mjs';\n/gm, '');
html = replaceOne(html, /<link rel="stylesheet" href="compare\.css">/g, '');
html = replaceOne(html, /<script type="module" src="app\.mjs"><\/script>/g, '');
if (/<(?:script|style|link\b(?! rel="canonical"))\b|http-equiv="refresh"|\s(?:src|srcset|poster)="[^"]*"/i.test(html)) {
  throw new Error('The offline template contains an unsupported resource.');
}

const parserCode = inlineModule(parser, [
  ['const', 'MAX_CSV_CHARS'],
  ['const', 'MAX_CSV_ROWS'],
  ['const', 'MAX_CSV_COLUMNS'],
  ['function', 'parseCSV'],
], 'parseCSV');
const compareCode = inlineModule(comparison, [['function', 'compareCSV']], 'compareCSV');
const script = `\n(() => {\n'use strict';\n${parserCode}\n${compareCode}\n${appBody.trimEnd()}\n})();\n`;
const style = `\n${css.trimEnd()}\n`;
if (/<\/script/i.test(script) || /<\/style|@import\b|\burl\s*\(/i.test(style) || license.includes('-->')) {
  throw new Error('The inline source or license needs a safe representation before packaging.');
}
// Compile without running the browser code so an unexpected module change fails at build time.
new Script(script, { filename: 'datakit-csv-compare.html' });

const digest = source => createHash('sha256').update(source).digest('base64');
const policy = [
  "default-src 'none'",
  `script-src 'sha256-${digest(script)}'`,
  `style-src 'sha256-${digest(style)}'`,
  "connect-src 'none'",
  "form-action 'none'",
  "base-uri 'none'",
].join('; ');
html = replaceOne(html, /(<meta http-equiv="Content-Security-Policy" content=")[^"]*(">)/g,
  (_tag, start, end) => `${start}${policy}${end}`);
html = replaceOne(html, /<\/head>/g, () => `<style>${style}</style>\n</head>`);
html = replaceOne(html, /<\/body>/g, () => `<script>${script}</script>\n</body>`);

await mkdir(dirname(destination), { recursive: true });
await writeFile(destination, `${html.trimEnd()}\n<!--\n${license.trim()}\n-->\n`);
console.log(destination);
