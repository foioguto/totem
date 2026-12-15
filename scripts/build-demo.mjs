import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const source = new URL('../site/', import.meta.url);
const output = process.argv[2]
  ? resolve(process.argv[2])
  : fileURLToPath(new URL('../dist/index.html', import.meta.url));
const [html, styles, domain, app, qr] = await Promise.all([
  readFile(new URL('index.html', source), 'utf8'),
  readFile(new URL('styles.css', source), 'utf8'),
  readFile(new URL('visits.mjs', source), 'utf8'),
  readFile(new URL('app.mjs', source), 'utf8'),
  readFile(new URL('assets/qr-convite.png', source)),
]);

function replaceOnce(input, pattern, value) {
  if (!pattern.test(input)) throw new Error(`Entrada ausente para empacotamento: ${pattern}`);
  return input.replace(pattern, () => value);
}

const importDomain = /^[\t ]*import\s*\{([\w\s,]+)\}\s*from\s*['"]\.\/visits\.mjs['"];?\s*/m;
const application = replaceOnce(app, importDomain, '');
const importedNames = app.match(importDomain)[1];
const domainInlined = domain.replace(/^export\s+(?=(?:const|function|class)\s)/gm, '');
const sourceCode = `const { ${importedNames} } = (() => {\n${domainInlined}\nreturn { ${importedNames} };\n})();\n\n${application}`;
if (/<\/script/i.test(sourceCode) || /<\/style/i.test(styles)) {
  throw new Error('O código contém marcas de fechamento incompatíveis com o HTML portátil.');
}

const withStyles = replaceOnce(html, /<link\b[^>]*href=['"](?:\.\/)?styles\.css['"][^>]*>/i, `<style>\n${styles}\n</style>`);
const withScript = replaceOnce(withStyles, /<script\b[^>]*src=['"](?:\.\/)?app\.mjs['"][^>]*>\s*<\/script>/i, `<script type="module">\n${sourceCode}\n</script>`);
const portable = withScript.replace(/(?:\.\/)?assets\/qr-convite\.png/g, `data:image/png;base64,${qr.toString('base64')}`);
if (portable === withScript) throw new Error('O convite QR precisa estar presente na demo.');

await mkdir(dirname(output), { recursive: true });
await writeFile(output, portable, 'utf8');
console.log(`Demo portátil: ${output}`);
