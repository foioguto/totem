import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const edge = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const browser = process.env.SEBRAE_BROWSER || (existsSync(edge) ? edge : 'chromium');
const source = fileURLToPath(new URL('../dist/index.html', import.meta.url));
const profile = mkdtempSync(join(dirname(source), '.browser-smoke-'));

function scenario() {
  const query = selector => {
    const element = document.querySelector(selector);
    if (!element) throw new Error(`Controle ausente: ${selector}`);
    return element;
  };
  const click = selector => query(selector).click();
  const action = type => click(`[data-action="${type}"]`);
  const mode = name => click(`[data-mode="${name}"]`);
  const fill = (selector, value) => {
    const field = query(selector);
    field.value = value;
    field.dispatchEvent(new Event('input', { bubbles: true }));
  };
  const submit = () => query('form').requestSubmit();
  const expectText = (selector, text) => {
    if (!query(selector).textContent.includes(text)) throw new Error(`Esperado em ${selector}: ${text}`);
    if (document.documentElement.scrollWidth > window.innerWidth) throw new Error(`Rolagem horizontal em ${selector}`);
  };
  const spontaneous = name => {
    action('OPEN_WALKIN');
    fill('#visitor-name', name);
    fill('#visit-service', 'mei');
    submit();
    expectText('#screen-title', 'Aguarde na recepção');
  };

  try {
    spontaneous('<Visitante teste>');
    mode('staff');
    expectText('.queue-card', '<Visitante teste>');
    action('NOTIFY');
    expectText('.queue-card', 'Setor notificado');
    action('APPROVE');
    mode('kiosk');
    expectText('#screen-title', 'Sua visita foi autorizada');
    expectText('.destination', 'Balcão 01');
    action('GO_HOME');
    if (query('#app').textContent.includes('<Visitante teste>')) throw new Error('Nome exposto no início');

    mode('staff');
    action('ENTER');
    expectText('.queue-card', 'Entrada registrada');
    action('FINISH');
    expectText('.queue-card', 'Saída registrada');
    const qr = query('.invite img');
    if (!qr.src.startsWith('data:image/png;base64,')) throw new Error('Imagem do QR não está embutida');

    mode('kiosk');
    spontaneous('Outro visitante');
    mode('staff');
    action('DECLINE');
    mode('kiosk');
    expectText('#screen-title', 'Vamos ajudar no balcão');
    action('GO_HOME');

    action('OPEN_SCHEDULED');
    fill('#visit-code', 'ERRADO');
    submit();
    query('#form-error');
    fill('#visit-code', 'SC-2026');
    submit();
    expectText('#screen-title', 'Chegada registrada');
    expectText('.destination', 'Sala 02');
    action('GO_HOME');
    action('OPEN_SCHEDULED');
    fill('#visit-code', 'SC-2026');
    submit();
    query('#form-error');
    action('OPEN_HELP');
    expectText('#screen-title', 'Procure a recepção');

    mode('staff');
    action('ASK_RESET');
    action('CANCEL_RESET');
    query('.queue-card');
    action('ASK_RESET');
    action('RESET');
    query('.empty-queue');
    mode('kiosk');
    expectText('#screen-title', 'Boas-vindas');
    document.body.dataset.smoke = 'passed';
  } catch (error) {
    document.body.dataset.smoke = 'failed';
    const diagnostic = document.createElement('output');
    diagnostic.id = 'smoke-error';
    diagnostic.textContent = String(error);
    document.body.append(diagnostic);
  }
}

try {
  const html = readFileSync(source, 'utf8');
  const harness = join(profile, 'smoke.html');
  writeFileSync(harness, html.replace('</body>', `<script type="module">(${scenario.toString()})();</script></body>`));
  for (const size of ['768,1024', '412,888']) {
    const result = spawnSync(browser, [
      '--headless=new', '--disable-background-networking', '--disable-extensions', '--disable-gpu',
      '--no-first-run', `--window-size=${size}`, `--user-data-dir=${join(profile, `profile-${size}`)}`,
      '--virtual-time-budget=1200', '--dump-dom', pathToFileURL(resolve(harness)).href,
    ], { encoding: 'utf8', timeout: 12_000, windowsHide: true });
    if (result.error || result.status !== 0) {
      throw new Error(`Falha ao abrir ${browser} em ${size}: ${result.error?.message ?? result.stderr}`);
    }
    const dom = result.stdout;
    assert.match(dom.match(/<body[^>]*>/)?.[0] ?? '', /data-smoke="passed"/, dom.match(/<output id="smoke-error">[^<]*/)?.[0] ?? `A interface não concluiu o teste em ${size}.`);
    console.log(`Fluxos ok no Chromium em ${size.replace(',', ' × ')}.`);
  }
} finally {
  rmSync(profile, { recursive: true, force: true, maxRetries: 4, retryDelay: 150 });
}
