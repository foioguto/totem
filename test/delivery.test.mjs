import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtemp, readFile, rmdir, unlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { verifySite } from '../scripts/verify-site.mjs';

test('o site de apresentação contém recursos locais sob o mesmo caminho de publicação', verifySite);

test('o HTML portátil inclui CSS, JavaScript válido e a imagem original do convite', async (t) => {
  const directory = await mkdtemp(join(tmpdir(), 'sebrae-demo-'));
  const output = join(directory, 'index.html');
  t.after(async () => {
    await unlink(output).catch((error) => {
      if (error.code !== 'ENOENT') throw error;
    });
    await rmdir(directory);
  });

  const build = fileURLToPath(new URL('../scripts/build-demo.mjs', import.meta.url));
  const command = spawnSync(process.execPath, [build, output], { encoding: 'utf8' });
  assert.equal(command.status, 0, command.error?.message ?? command.stderr);
  const html = await readFile(output, 'utf8');
  assert.match(html, /<style>\s*[^<]/i);
  assert.doesNotMatch(html, /<link\b[^>]*rel=['"]stylesheet|<script\b[^>]*src=/i);

  const module = html.match(/<script\b[^>]*type=['"]module['"][^>]*>([\s\S]+?)<\/script>/i)?.[1];
  assert.ok(module, 'O JavaScript deve estar no próprio HTML');
  assert.doesNotMatch(module, /^\s*(?:import\s|export\s)\s*/m, 'O bundle não deve conter imports locais pendentes');
  const syntax = spawnSync(process.execPath, ['--check', '--input-type=module'], { input: module, encoding: 'utf8' });
  assert.equal(syntax.status, 0, syntax.error?.message ?? syntax.stderr);

  const encoded = html.match(/data:image\/png;base64,([A-Za-z0-9+/=]+)/)?.[1];
  assert.ok(encoded, 'O QR deve estar embutido no HTML');
  const original = await readFile(new URL('../site/assets/qr-convite.png', import.meta.url));
  assert.deepEqual(Buffer.from(encoded, 'base64'), original);
});
