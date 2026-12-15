import { DEMO_CODE, SERVICES, initialState, reducer } from './visits.mjs';

const app = document.querySelector('#app');
const announcement = document.querySelector('#announcement');
const servicesById = new Map(SERVICES.map(service => [service.id, service]));
const timeFormatter = new Intl.DateTimeFormat('pt-BR', {
  hour: '2-digit', minute: '2-digit', timeZone: 'America/Fortaleza',
});

const statuses = {
  pending: 'Aguardando recepção', notified: 'Setor notificado', approved: 'Acesso autorizado',
  declined: 'Atendimento no balcão', entered: 'Entrada registrada', finished: 'Saída registrada',
};
let mode = 'kiosk';
let state = initialState();
let drafts = emptyDrafts();
let confirmingReset = false;

function emptyDrafts() {
  return { name: '', serviceId: '', code: '' };
}

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, char => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[char]);
}

function action(label, type, variant = 'primary', id = '') {
  return `<button type="button" class="button button-${variant}" data-action="${type}"
    ${id ? `data-visit-id="${escapeHtml(id)}"` : ''}>${label}</button>`;
}

function icon(name) {
  return `<span class="icon icon-${name}" aria-hidden="true"></span>`;
}

function menuCard(label, copy, iconName, type) {
  return `<button type="button" class="menu-card" data-action="${type}" aria-label="${label}">
    <span class="menu-icon">${icon(iconName)}</span>
    <span class="menu-copy"><strong>${label}</strong><span>${copy}</span></span>
    <span class="card-arrow" aria-hidden="true">→</span>
  </button>`;
}

function home() {
  return `<section class="hero" aria-labelledby="screen-title">
    <div class="hero-content">
      <p class="eyebrow">Recepção digital</p>
      <h1 id="screen-title" tabindex="-1">Boas-vindas<br>ao Sebrae!</h1>
      <p>Como podemos receber você hoje?</p>
    </div>
    <div class="hero-art" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></div>
  </section>
  <div class="menu-grid">
    ${menuCard('Sem agendamento', 'Escolha o atendimento que procura.', 'arrival', 'OPEN_WALKIN')}
    ${menuCard('Com agendamento', 'Confirme sua chegada com o convite.', 'calendar', 'OPEN_SCHEDULED')}
  </div>
  <div class="home-help">${action('Preciso de ajuda', 'OPEN_HELP', 'link')}</div>`;
}

function kioskPage({ category, title, intro, content, controls }) {
  return `<section class="panel journey" aria-labelledby="screen-title">
    <div class="journey-head"><p class="eyebrow">${category}</p>
      <h1 id="screen-title" tabindex="-1">${title}</h1>${intro ? `<p>${intro}</p>` : ''}</div>
    ${content ?? ''}
    ${controls ? `<div class="journey-actions">${controls}</div>` : ''}
  </section>`;
}

function errorMessage() {
  return state.error ? `<p class="form-error" id="form-error">${escapeHtml(state.error)}</p>` : '';
}

function walkin() {
  const options = SERVICES.map(service => `<option value="${escapeHtml(service.id)}"
    ${drafts.serviceId === service.id ? 'selected' : ''}>${escapeHtml(service.label)}</option>`).join('');
  return kioskPage({
    category: 'Sem agendamento', title: 'Solicitar atendimento',
    intro: 'Informe como podemos ajudar. A recepção vai acompanhar seu pedido.',
    content: `<form class="form" data-form="walkin">
      <div class="field"><label for="visitor-name">Nome para atendimento</label>
        <input id="visitor-name" name="name" type="text" maxlength="80" value="${escapeHtml(drafts.name)}" autocomplete="off" required></div>
      <div class="field"><label for="visit-service">Atendimento</label>
        <select id="visit-service" name="serviceId" required><option value="">Selecione uma opção</option>${options}</select></div>
      ${errorMessage()}
      <div class="form-actions"><button class="button button-primary" type="submit">Enviar solicitação</button>
        ${action('Voltar ao início', 'GO_HOME', 'secondary')}</div>
    </form>`,
  });
}

function scheduled() {
  return kioskPage({
    category: 'Com agendamento', title: 'Confirme sua chegada',
    intro: 'Informe o código escrito no convite ou use um leitor de QR compatível.',
    content: `<form class="form" data-form="scheduled">
      <div class="field"><label for="visit-code">Código do convite</label>
        <input id="visit-code" name="code" type="text" value="${escapeHtml(drafts.code)}" required
          maxlength="40" autocomplete="off" autocapitalize="characters" spellcheck="false"
          ${state.error ? 'aria-invalid="true" aria-describedby="form-error"' : ''}></div>
      ${errorMessage()}
      <div class="form-actions"><button class="button button-primary" type="submit">Confirmar chegada</button>
        ${action('Voltar ao início', 'GO_HOME', 'secondary')}</div>
    </form>
    <div class="form-help">${action('Preciso de ajuda com meu convite', 'OPEN_HELP', 'link')}</div>`,
  });
}

function waiting(visit) {
  return kioskPage({
    category: 'Sem agendamento', title: 'Aguarde na recepção',
    intro: visit?.status === 'notified'
      ? 'O setor foi avisado. A recepção vai orientar você assim que houver uma resposta.'
      : 'Seu pedido foi registrado. A recepção vai confirmar o atendimento com o setor.',
    content: `<div class="notice"><span class="notice-icon" aria-hidden="true">◷</span><div>
      <strong>${visit?.status === 'notified' ? 'Setor notificado' : 'Solicitação recebida'}</strong>
      <p>Você pode aguardar próximo ao balcão.</p></div></div>`,
    controls: action('Voltar ao início', 'GO_HOME', 'secondary'),
  });
}

function route(visit) {
  const service = servicesById.get(visit?.serviceId);
  if (!service) return help();
  const color = /^#[\da-f]{6}$/i.test(service.color) ? service.color : '#1858a8';
  return kioskPage({
    category: visit.kind === 'scheduled' ? 'Visita agendada' : 'Visita espontânea',
    title: visit.status === 'entered' ? 'Chegada registrada' : 'Sua visita foi autorizada',
    intro: 'Siga a orientação da recepção para chegar ao seu atendimento.',
    content: `<div class="destination" style="--route-accent: ${color}">
      <span class="destination-arrow" aria-hidden="true">↗</span>
      <div><span>Seu destino</span><strong>${escapeHtml(service.destination)}</strong>
        <p>${escapeHtml(service.room)} · Sinalização ${escapeHtml(service.colorLabel.toLowerCase())}</p></div>
    </div>
    <ol class="route-steps">${service.steps.map(step => `<li>${escapeHtml(step)}</li>`).join('')}</ol>
    <p class="route-note">Rota ilustrativa · Procure o balcão se precisar de apoio.</p>`,
    controls: action('Concluir', 'GO_HOME'),
  });
}

function declined() {
  return kioskPage({
    category: 'Sem agendamento', title: 'Vamos ajudar no balcão',
    intro: 'Procure a equipe da recepção. Ela vai orientar o próximo passo do seu atendimento.',
    controls: action('Voltar ao início', 'GO_HOME'),
  });
}

function help() {
  return kioskPage({
    category: 'Ajuda', title: 'Procure a recepção',
    intro: 'A equipe pode confirmar sua visita e orientar um caminho acessível até o destino.',
    controls: action('Voltar ao início', 'GO_HOME'),
  });
}

function kiosk() {
  const activeVisit = state.visits.find(visit => visit.id === state.activeId);
  switch (state.screen) {
    case 'walkin': return walkin();
    case 'scheduled': return scheduled();
    case 'waiting': return waiting(activeVisit);
    case 'route': return route(activeVisit);
    case 'declined': return declined();
    case 'help': return help();
    default: return home();
  }
}

function showTime(value) {
  if (value == null) return '—';
  const date = new Date(value);
  return Number.isFinite(date.getTime()) ? timeFormatter.format(date) : '—';
}

function queueActions(visit) {
  const { id, status } = visit;
  if (status === 'pending' || status === 'notified') {
    return (status === 'pending' ? action('Avisar setor', 'NOTIFY', 'secondary', id) : '')
      + action('Autorizar', 'APPROVE', 'primary', id)
      + action('Não autorizar', 'DECLINE', 'secondary', id);
  }
  if (status === 'approved') return action('Registrar entrada', 'ENTER', 'primary', id);
  if (status === 'entered') return action('Registrar saída', 'FINISH', 'secondary', id);
  return '';
}

function queueCard(visit) {
  const service = servicesById.get(visit.serviceId);
  const controls = queueActions(visit);
  return `<li class="queue-card" data-visit="${escapeHtml(visit.id)}" tabindex="-1">
    <div class="queue-card-header"><div>
      <p class="queue-kind">${visit.kind === 'scheduled' ? 'Agendada' : 'Espontânea'}</p>
      <h3>${escapeHtml(visit.name)}</h3>
    </div><span class="status status-${escapeHtml(visit.status)}">${escapeHtml(statuses[visit.status])}</span></div>
    <p class="queue-destination">${escapeHtml(service?.destination)} · ${escapeHtml(service?.room)}</p>
    <p class="queue-time">Chegada ${showTime(visit.createdAt)}${visit.enteredAt == null ? '' : ` · Entrada ${showTime(visit.enteredAt)}`}${visit.finishedAt == null ? '' : ` · Saída ${showTime(visit.finishedAt)}`}</p>
    ${controls ? `<div class="queue-actions">${controls}</div>` : ''}
  </li>`;
}

function staff() {
  const active = state.visits.filter(visit => !['finished', 'declined'].includes(visit.status));
  const closed = state.visits.filter(visit => ['finished', 'declined'].includes(visit.status));
  return `<section class="staff-head" aria-labelledby="screen-title">
    <p class="eyebrow">Recepção</p>
    <h1 id="screen-title" tabindex="-1">Painel de visitas</h1>
    <p>Acompanhe chegadas e confirme o encaminhamento de cada visitante.</p>
  </section>
  <div class="staff-grid">
    <section class="panel queue" aria-labelledby="queue-title">
      <div class="queue-title"><h2 id="queue-title">Em atendimento</h2><span aria-label="${active.length} visitas em atendimento">${active.length}</span></div>
      ${active.length ? `<ul class="queue-list">${active.map(queueCard).join('')}</ul>` : '<p class="empty-queue">Nenhuma visita em atendimento.</p>'}
      ${closed.length ? `<h2 class="history-title">Visitas finalizadas</h2><ul class="queue-list">${closed.map(queueCard).join('')}</ul>` : ''}
    </section>
    <aside class="staff-aside" aria-label="Controles da demonstração">
      <section class="panel invite" aria-labelledby="invite-title">
        <h2 id="invite-title">Convite da demonstração</h2>
        <p>Visita agendada previamente autorizada.</p>
        <img src="./assets/qr-convite.png" width="144" height="144" alt="QR Code do convite de demonstração, com o código ${escapeHtml(DEMO_CODE)}">
        <code>${escapeHtml(DEMO_CODE)}</code>
      </section>
      <section class="reset" aria-label="Reiniciar sessão">
        ${confirmingReset
          ? `<p>Encerrar a sessão e remover as visitas da demonstração?</p><div class="queue-actions">${action('Cancelar', 'CANCEL_RESET', 'secondary')}${action('Confirmar reinício', 'RESET', 'primary')}</div>`
          : action('Reiniciar demonstração', 'ASK_RESET', 'link')}
      </section>
    </aside>
  </div>`;
}

function render(focus = '') {
  app.innerHTML = mode === 'staff' ? staff() : kiosk();
  document.querySelectorAll('[data-mode]').forEach(button => {
    button.setAttribute('aria-pressed', String(button.dataset.mode === mode));
  });
  if (focus) app.querySelector(focus)?.focus();
}

function dispatch(type, params = {}) {
  const previousScreen = state.screen;
  const previousVisit = state.visits.find(visit => visit.id === params.id);
  state = reducer(state, { ...params, type, now: Date.now() });
  const nextVisit = state.visits.find(visit => visit.id === params.id);
  if (type === 'GO_HOME' || type === 'RESET') drafts = emptyDrafts();
  if (type === 'RESET') confirmingReset = false;

  if (mode === 'staff') {
    if (nextVisit && nextVisit.status !== previousVisit?.status) {
      announcement.textContent = statuses[nextVisit.status];
    }
    render();
    const card = [...app.querySelectorAll('[data-visit]')].find(item => item.dataset.visit === String(params.id));
    (card ?? app.querySelector('#screen-title'))?.focus();
    return;
  }

  if (state.error) announcement.textContent = state.error;
  const focus = state.error ? (type === 'CHECK_IN' ? '#visit-code' : '#visitor-name')
    : state.screen !== previousScreen ? '#screen-title' : '';
  render(focus);
}

document.querySelector('.mode-switch').addEventListener('click', event => {
  const button = event.target.closest('[data-mode]');
  if (!button || button.dataset.mode === mode) return;
  mode = button.dataset.mode;
  confirmingReset = false;
  render('#screen-title');
});

app.addEventListener('click', event => {
  const button = event.target.closest('[data-action]');
  if (!button) return;
  const { action: type, visitId } = button.dataset;
  if (type === 'ASK_RESET' || type === 'CANCEL_RESET') {
    confirmingReset = type === 'ASK_RESET';
    render(confirmingReset ? '[data-action="CANCEL_RESET"]' : '[data-action="ASK_RESET"]');
    return;
  }
  const visit = state.visits.find(item => String(item.id) === visitId);
  dispatch(type, { id: visit?.id });
});

app.addEventListener('input', event => {
  if (Object.hasOwn(drafts, event.target.name)) drafts[event.target.name] = event.target.value;
});

app.addEventListener('submit', event => {
  const { form } = event.target.dataset;
  if (!form) return;
  event.preventDefault();
  const fields = Object.fromEntries(new FormData(event.target));
  if (form === 'walkin') dispatch('SUBMIT_WALKIN', fields);
  if (form === 'scheduled') dispatch('CHECK_IN', fields);
});

render();
