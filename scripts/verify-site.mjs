import assert from 'node:assert/strict';
import { readFile, stat } from 'node:fs/promises';
import { isAbsolute, relative } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const site = new URL('../site/', import.meta.url);
const preview = new URL('https://pages.invalid/sebrae-conecta/');
const qrPath = 'assets/qr-convite.png';

function matches(source, pattern) {
  return [...source.matchAll(pattern)].map((match) => match[1]);
}

function references(path, source) {
  if (path.endsWith('.html')) {
    return matches(source, /\b(?:src|href|poster)\s*=\s*['"]([^'"]+)['"]/gi);
  }

  if (path.endsWith('.css')) {
    return matches(source, /(?:url\(\s*|@import\s+)['"]?([^\s)'";]+)/gi);
  }

  return [
    ...matches(source, /\b(?:from\s*|import\s*(?:\(\s*)?)['"]([^'"]+)['"]/g),
    ...matches(source, /\b(?:src|href|poster)\s*=\s*['"]([^'"$]+)['"]/gi),
  ];
}

async function assertLocalReference(owner, specifier) {
  if (specifier.startsWith('#') || specifier.startsWith('data:')) return;

  const hostedOwner = new URL(owner, preview);
  const hostedTarget = new URL(specifier, hostedOwner);
  assert.equal(hostedTarget.origin, preview.origin, `${owner}: recurso externo ${specifier}`);
  assert.ok(hostedTarget.pathname.startsWith(preview.pathname), `${owner}: recurso fora da base do site ${specifier}`);

  const localPath = fileURLToPath(new URL(hostedTarget.pathname.slice(preview.pathname.length), site));
  const localRelative = relative(fileURLToPath(site), localPath);
  assert.ok(!localRelative.startsWith('..') && !isAbsolute(localRelative), `${owner}: caminho fora de site/`);
  const resource = await stat(localPath);
  assert.ok(resource.isFile(), `${owner}: recurso não aponta para arquivo: ${specifier}`);
}

export async function verifySite() {
  const files = ['index.html', 'styles.css', 'app.mjs', 'visits.mjs'];
  const sources = Object.fromEntries(await Promise.all(files.map(async (name) => [
    name,
    await readFile(new URL(name, site), 'utf8'),
  ])));

  assert.match(sources['index.html'], /<title>[^<]*Sebrae Conecta/i, 'O título deve identificar o Sebrae Conecta');
  assert.match(sources['index.html'], /<script\b[^>]*\btype\s*=\s*['"]module['"][^>]*>/i, 'A entrada deve carregar o módulo principal');

  for (const [name, source] of Object.entries(sources)) {
    assert.doesNotMatch(source, /\bcatraca\b|scan-gate|passe digital|passe de entrada/i, `${name}: fluxo de acesso antigo`);
    assert.doesNotMatch(source, /\b(?:fetch|XMLHttpRequest|WebSocket|EventSource)\s*\(/i, `${name}: chamada de rede`);
    for (const specifier of references(name, source)) {
      await assertLocalReference(name, specifier);
    }
  }

  assert.ok([sources['index.html'], sources['app.mjs']].some((source) => source.includes(qrPath)), 'A tela deve referenciar o QR local');
  const image = await readFile(new URL(qrPath, site));
  const pngHeader = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  assert.ok(image.length > 33 && image.subarray(0, 8).equals(pngHeader), 'O convite deve usar um arquivo PNG válido');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await verifySite();
  console.log('Site verificado: arquivos essenciais, caminhos locais e imagem do convite.');
}
