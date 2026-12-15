import { DEMO_CODE, SERVICES, initialState, reducer } from './visits.mjs';

const app = document.querySelector('#app');
const boards = app.querySelector('.boards');
const visitor = app.querySelector('#visitor');
const reception = app.querySelector('#staff');
const announcement = app.querySelector('#announcement');
const confirmation = app.querySelector('#reset-confirm');
const modes = document.querySelector('.mode-switch');
const servicesById = new Map(SERVICES.map(service => [service.id, service]));
const timeFormatter = new Intl.DateTimeFormat('pt-BR', {
  hour: '2-digit', minute: '2-digit', timeZone: 'America/Fortaleza',
});

const statuses = {
  pending: 'Aguardando decisão', notified: 'Setor avisado', approved: 'Visita autorizada',
  declined: 'Encaminhada ao balcão', entered: 'Entrada registrada', finished: 'Saída registrada',
};
const decisionStatuses = new Set(['pending', 'notified']);
const finishedStatuses = new Set(['finished', 'declined']);
let mode = 'presentation';
let state = initialState();
let drafts = emptyDrafts();

function emptyDrafts() {
  return { name: '', serviceId: '', code: '' };
}

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, char => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[char]);
}

function action(label, type, variant = 'primary', id = '') {
  return `<button type="button" class="btn ${variant}" data-action="${type}"${id ? ` data-visit-id="${escapeHtml(id)}"` : ''}>${label}</button>`;
}

function choice(label, description, type) {
  return `<button type="button" class="choice" data-action="${type}">
    <strong>${label} <span class="choice-arrow" aria-hidden="true">→</span></strong>
    <span>${description}</span>
  </button>`;
}

function progress(current) {
  return `<ol class="journey" aria-label="Progresso da visita">
    ${['Chegada', 'Confirmação', 'Orientação'].map((label, index) => {
      const selected = index === current ? 'class="current" aria-current="step"' : '';
      const selectedOrCompleted = index < current ? 'class="done"' : selected;
      return `<li ${selectedOrCompleted}>${label}</li>`;
    }).join('')}
  </ol>`;
}

function kioskPage({ step, category, title, intro, content, controls }) {
  return `${step == null ? '' : progress(step)}
    <section aria-labelledby="screen-title">
      <div class="stage">
        <p class="caption">${category}</p>
        <h3 id="screen-title" tabindex="-1">${title}</h3>
        <p>${intro}</p>
      </div>
      ${content ?? ''}
      ${controls ? `<div class="actions">${controls}</div>` : ''}
    </section>`;
}

function home() {
  return kioskPage({
    step: 0, category: 'Recepção digital', title: 'Como podemos ajudar?',
    intro: 'Escolha como você chegou ao Sebrae hoje.',
    content: `<div class="choices">
      ${choice('Sem agendamento', 'Escolha um serviço e solicite atendimento.', 'OPEN_WALKIN')}
      ${choice('Com agendamento', 'Use o convite para confirmar sua chegada.', 'OPEN_SCHEDULED')}
    </div>`,
    controls: action('Preciso de ajuda', 'OPEN_HELP', 'quiet'),
  });
}

function errorMessage() {
  return state.error ? `<p class="form-error" id="form-error">${escapeHtml(state.error)}</p>` : '';
}

function errorAttributes() {
  return state.error ? 'aria-invalid="true" aria-describedby="form-error"' : '';
}

function walkin() {
  const options = SERVICES.map(service => `<option value="${escapeHtml(service.id)}"
    ${drafts.serviceId === service.id ? 'selected' : ''}>${escapeHtml(service.label)}</option>`).join('');
  return kioskPage({
    step: 0, category: 'Visita espontânea', title: 'Solicite atendimento',
    intro: 'Escolha o serviço e envie seu pedido à recepção.',
    content: `<form data-form="walkin">
      <div class="field"><label for="visitor-name">Nome para atendimento</label>
        <input id="visitor-name" name="name" type="text" maxlength="80" value="${escapeHtml(drafts.name)}" autocomplete="off" required ${errorAttributes()}></div>
      <div class="field"><label for="visit-service">Atendimento</label>
        <select id="visit-service" name="serviceId" required><option value="">Selecione um atendimento</option>${options}</select></div>
      ${errorMessage()}
      <div class="form-actions"><button class="btn primary" type="submit">Enviar à recepção</button>
        ${action('Voltar ao início', 'GO_HOME', 'quiet')}</div>
    </form>`,
  });
}

function scheduled() {
  return kioskPage({
    step: 0, category: 'Visita agendada', title: 'Confirme sua chegada',
    intro: 'Digite o código que está abaixo do QR no convite ou use um leitor compatível.',
    content: `<form data-form="scheduled">
      <div class="field"><label for="visit-code">Código do convite</label>
        <input id="visit-code" name="code" type="text" value="${escapeHtml(drafts.code)}" required
          maxlength="40" autocomplete="off" autocapitalize="characters" spellcheck="false" ${errorAttributes()}></div>
      ${errorMessage()}
      <div class="form-actions"><button class="btn primary" type="submit">Confirmar chegada</button>
        ${action('Preciso de ajuda', 'OPEN_HELP', 'quiet')}
        ${action('Voltar ao início', 'GO_HOME', 'quiet')}</div>
    </form>`,
  });
}

function waiting(visit) {
  const notified = visit?.status === 'notified';
  return kioskPage({
    step: 1, category: 'Visita espontânea', title: 'Aguarde perto da recepção',
    intro: 'A equipe recebeu sua solicitação.',
    content: `<div class="notice"><span class="notice-icon" aria-hidden="true">◷</span><div>
      <strong>${notified ? 'Setor avisado' : 'Aguardando decisão'}</strong>
      <p>${notified ? 'A recepção está confirmando a disponibilidade.' : 'A equipe vai orientar o próximo passo.'}</p></div></div>`,
    controls: action('Voltar ao início', 'GO_HOME', 'quiet'),
  });
}

function route(visit) {
  const service = servicesById.get(visit?.serviceId);
  if (!service) return help();
  const color = /^#[\da-f]{6}$/i.test(service.color) ? service.color : '#1858a8';
  return kioskPage({
    step: 2, category: visit.kind === 'scheduled' ? 'Visita agendada' : 'Visita espontânea',
    title: visit.status === 'entered' ? 'Chegada registrada' : 'Visita autorizada',
    intro: 'Veja o destino e o caminho a partir da recepção.',
    content: `<div class="route" style="--route:${color}">
      <div class="route-destination"><span>${escapeHtml(service.destination)}</span><strong>${escapeHtml(service.room)}</strong>
        <small>Sinalização ${escapeHtml(service.colorLabel.toLowerCase())}</small></div>
      <ol>${service.steps.map(step => `<li>${escapeHtml(step)}</li>`).join('')}</ol>
    </div><p class="note">Rota ilustrativa. Se precisar de apoio, procure a recepção.</p>`,
    controls: action('Concluir', 'GO_HOME'),
  });
}

function declined() {
  return kioskPage({
    step: 1, category: 'Visita espontânea', title: 'Procure o balcão',
    intro: 'A equipe da recepção pode orientar o próximo passo.',
    controls: action('Voltar ao início', 'GO_HOME'),
  });
}

function help() {
  return kioskPage({
    category: 'Atendimento assistido', title: 'Procure a recepção',
    intro: 'A equipe pode localizar seu convite ou ajudar a escolher um atendimento.',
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
  if (decisionStatuses.has(status)) {
    return (status === 'pending' ? action('Avisar setor', 'NOTIFY', '', id) : '')
      + action('Autorizar', 'APPROVE', 'primary', id)
      + action('Encaminhar ao balcão', 'DECLINE', 'decline', id);
  }
  if (status === 'approved') return action('Registrar entrada', 'ENTER', 'primary', id);
  if (status === 'entered') return action('Registrar saída', 'FINISH', '', id);
  return '';
}

function queueCard(visit) {
  const service = servicesById.get(visit.serviceId);
  const controls = queueActions(visit);
  const tone = {
    approved: 'ok', entered: 'ok', declined: 'denied', finished: 'closed',
  }[visit.status] ?? '';
  const active = visit.id === state.activeId;
  return `<li class="record ${active ? 'is-active' : ''}" data-visit="${escapeHtml(visit.id)}" tabindex="-1">
    <div class="record-top"><div>
      <p class="record-kind">${visit.kind === 'scheduled' ? 'Agendada' : 'Espontânea'}</p>
      <p class="record-name">${escapeHtml(visit.name)}</p>
    </div><span class="pill ${tone}">${escapeHtml(statuses[visit.status])}</span></div>
    <p class="record-details">${escapeHtml(service?.label)} · ${escapeHtml(service?.room)} · ${showTime(visit.createdAt)}</p>
    ${visit.enteredAt == null ? '' : `<p class="record-kind">Entrada ${showTime(visit.enteredAt)}${visit.finishedAt == null ? '' : ` · Saída ${showTime(visit.finishedAt)}`}</p>`}
    ${controls ? `<div class="actions">${controls}</div>` : ''}
  </li>`;
}

function receptionPanel(inviteOpen) {
  const pending = state.visits.filter(visit => decisionStatuses.has(visit.status)).length;
  const visits = [...state.visits].reverse();
  const open = visits.filter(visit => !finishedStatuses.has(visit.status));
  const closed = visits.filter(visit => finishedStatuses.has(visit.status));
  const first = open.findIndex(visit => visit.id === state.activeId);
  if (first > 0) open.unshift(open.splice(first, 1)[0]);

  return `<div class="queue-head"><h3 id="desk-title" tabindex="-1">Fila de visitas</h3>
    <span class="count">${pending} ${pending === 1 ? 'pendente' : 'pendentes'}</span></div>
  ${open.length ? `<ul class="queue" aria-label="Visitas em atendimento">${open.map(queueCard).join('')}</ul>` : '<p class="empty">As novas solicitações do totem aparecem aqui.</p>'}
  <details class="invite"${inviteOpen ? ' open' : ''}>
    <summary>Convite da visita agendada</summary>
    <div class="invite-content">
      <img src="./assets/qr-convite.png" width="80" height="80" alt="QR Code do convite de demonstração">
      <div><code>${escapeHtml(DEMO_CODE)}</code>Use este código no totem.</div>
    </div>
  </details>
  ${closed.length ? `<section class="history" aria-labelledby="history-title"><h3 id="history-title">Visitas finalizadas</h3>
    <ul class="queue" aria-label="Visitas finalizadas">${closed.map(queueCard).join('')}</ul></section>` : ''}`;
}

function render({ reset = false } = {}) {
  const inviteOpen = !reset && Boolean(reception.querySelector('.invite')?.open);
  visitor.innerHTML = kiosk();
  reception.innerHTML = receptionPanel(inviteOpen);
}

function setMode(next) {
  mode = next;
  boards.dataset.mode = mode;
  visitor.closest('.board').hidden = mode === 'staff';
  reception.closest('.board').hidden = mode === 'kiosk';
  modes.querySelectorAll('button').forEach(button => {
    button.setAttribute('aria-pressed', String(button.dataset.mode === mode));
  });
}

function dispatch(type, params = {}, fromReception = false) {
  const previousScreen = state.screen;
  const previousVisit = state.visits.find(visit => visit.id === params.id);
  state = reducer(state, { ...params, type, now: Date.now() });
  if (type === 'GO_HOME' || type === 'RESET') drafts = emptyDrafts();
  render({ reset: type === 'RESET' });

  if (type === 'RESET') {
    announcement.textContent = 'Demonstração reiniciada.';
    app.querySelector('[data-action="ASK_RESET"]').focus();
    return;
  }

  if (fromReception) {
    const nextVisit = state.visits.find(visit => visit.id === params.id);
    if (nextVisit && nextVisit.status !== previousVisit?.status) {
      announcement.textContent = statuses[nextVisit.status];
    }
    const card = [...reception.querySelectorAll('[data-visit]')].find(item => item.dataset.visit === params.id);
    (card ?? reception.querySelector('#desk-title')).focus({ preventScroll: !card });
    return;
  }

  if (state.error) {
    announcement.textContent = state.error;
    visitor.querySelector(type === 'CHECK_IN' ? '#visit-code' : '#visitor-name')?.focus();
  } else if (state.screen !== previousScreen) {
    visitor.querySelector('#screen-title')?.focus();
  }
}

modes.addEventListener('click', event => {
  const button = event.target.closest('[data-mode]');
  if (button) setMode(button.dataset.mode);
});

app.addEventListener('click', event => {
  const button = event.target.closest('[data-action]');
  if (!button) return;
  const { action: type, visitId } = button.dataset;
  if (type === 'ASK_RESET') {
    confirmation.hidden = false;
    confirmation.querySelector('[data-action="CANCEL_RESET"]').focus();
  } else if (type === 'CANCEL_RESET') {
    confirmation.hidden = true;
    app.querySelector('[data-action="ASK_RESET"]').focus();
  } else {
    confirmation.hidden = true;
    dispatch(type, { id: visitId }, reception.contains(button));
  }
});

visitor.addEventListener('input', event => {
  if (Object.hasOwn(drafts, event.target.name)) drafts[event.target.name] = event.target.value;
});

visitor.addEventListener('submit', event => {
  const { form } = event.target.dataset;
  if (!form) return;
  event.preventDefault();
  const fields = Object.fromEntries(new FormData(event.target));
  dispatch(form === 'walkin' ? 'SUBMIT_WALKIN' : 'CHECK_IN', fields);
});

setMode(mode);
render();
