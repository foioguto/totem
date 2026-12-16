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
    expectText('#screen-title', 'Aguarde perto da recepção');
  };

  try {
    const totem = query('.board.visitor');
    const reception = query('.board.staff');
    const left = totem.getBoundingClientRect();
    const right = reception.getBoundingClientRect();
    if (query('[data-mode="presentation"]').getAttribute('aria-pressed') !== 'true') {
      throw new Error('A demo deve abrir em Apresentação');
    }
    if (window.innerWidth > 950 ? right.left < left.right || right.top !== left.top : right.top < left.bottom) {
      throw new Error('O layout não organizou Totem e Recepção conforme a largura da tela');
    }
    spontaneous('<Visitante teste>');
    expectText('.record', '<Visitante teste>');
    expectText('.count', '1 pendente');
    action('NOTIFY');
    expectText('.record', 'Setor avisado');
    expectText('.notice', 'Setor avisado');
    action('APPROVE');
    expectText('#screen-title', 'Visita autorizada');
    expectText('[aria-current="step"]', 'Orientação');
    expectText('.route-destination', 'Balcão 01');
    expectText('.count', '0 pendentes');
    if (!document.activeElement.matches('.record')) throw new Error('A decisão deve manter o foco na recepção');
    action('GO_HOME');
    if (totem.textContent.includes('<Visitante teste>')) throw new Error('Nome exposto no início do totem');

    mode('staff');
    if (!totem.hidden || reception.hidden) throw new Error('O modo Recepção deve exibir apenas o painel');
    action('ENTER');
    expectText('.record', 'Entrada registrada');
    action('FINISH');
    expectText('.history .record', 'Saída registrada');
    if (query('.invite').open) throw new Error('O convite deve começar recolhido');
    click('.invite summary');
    const qr = query('.invite img');
    if (!qr.src.startsWith('data:image/png;base64,')) throw new Error('Imagem do QR não está embutida');
    const loadedQr = query('#smoke-qr-asset');
    if (qr.src !== loadedQr.src || !loadedQr.naturalWidth) throw new Error('Imagem do QR não foi carregada');
    expectText('.invite code', 'SC-2026');

    mode('kiosk');
    if (!reception.hidden || totem.hidden) throw new Error('O modo Totem deve exibir apenas a visão do visitante');
    spontaneous('Outro visitante');
    mode('presentation');
    if (reception.hidden || totem.hidden || !query('.invite').open) throw new Error('A troca de modo deve preservar o convite aberto');
    action('DECLINE');
    expectText('#screen-title', 'Procure o balcão');
    action('GO_HOME');

    action('OPEN_SCHEDULED');
    fill('#visit-code', 'ERRADO');
    submit();
    query('#form-error');
    fill('#visit-code', 'SC-2026');
    submit();
    expectText('#screen-title', 'Chegada registrada');
    expectText('.route-destination', 'Sala 02');
    expectText('.record .pill', 'Entrada registrada');
    action('GO_HOME');
    action('OPEN_SCHEDULED');
    fill('#visit-code', 'SC-2026');
    submit();
    query('#form-error');
    action('OPEN_HELP');
    expectText('#screen-title', 'Procure a recepção');

    action('ASK_RESET');
    action('CANCEL_RESET');
    query('.record');
    action('ASK_RESET');
    action('RESET');
    query('.empty');
    if (query('.invite').open) throw new Error('O reinício deve recolher o convite');
    expectText('#screen-title', 'Como podemos ajudar?');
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
  const qrUrl = html.match(/data:image\/png;base64,[A-Za-z0-9+/=]+/)?.[0];
  assert.ok(qrUrl, 'O HTML deve incluir a imagem do convite');
  // Eagerly load the same QR and finish all assertions before the browser captures the DOM.
  writeFileSync(harness, html.replace('</body>', () => `
    <img id="smoke-qr-asset" src="${qrUrl}" alt="" hidden>
    <script type="module">window.addEventListener('load', ${scenario.toString()}, { once: true });</script>
    </body>`));
  const captureOptions = process.platform === 'linux'
    ? ['--disable-dev-shm-usage', '--timeout=6000']
    : ['--virtual-time-budget=1200'];
  for (const size of ['1440,900', '1366,768', '768,1024', '412,888']) {
    const result = spawnSync(browser, [
      '--headless', '--disable-background-networking', '--disable-extensions', '--disable-gpu',
      '--no-first-run', `--window-size=${size}`, `--user-data-dir=${join(profile, `profile-${size}`)}`,
      ...captureOptions, '--dump-dom', pathToFileURL(resolve(harness)).href,
    ], { encoding: 'utf8', timeout: 30_000, windowsHide: true });
    if (result.error || result.status !== 0) {
      throw new Error(`Falha ao abrir ${browser} em ${size}: ${result.error?.message ?? `saída ${result.status}`}\n${result.stderr.trim()}`);
    }
    const dom = result.stdout;
    assert.match(dom.match(/<body[^>]*>/)?.[0] ?? '', /data-smoke="passed"/, dom.match(/<output id="smoke-error">[^<]*/)?.[0] ?? `A interface não concluiu o teste em ${size}.`);
    console.log(`Fluxos ok no Chromium em ${size.replace(',', ' × ')}.`);
  }
} finally {
  rmSync(profile, { recursive: true, force: true, maxRetries: 4, retryDelay: 150 });
}
