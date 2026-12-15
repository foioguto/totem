export const SERVICES = [
  {
    id: 'mei',
    label: 'MEI',
    destination: 'Atendimento empresarial',
    room: 'Balcão 01',
    color: '#1858a8',
    colorLabel: 'Azul',
    steps: ['Siga em frente a partir da recepção.', 'Procure a placa Atendimento Empresarial.', 'Apresente-se no Balcão 01.'],
  },
  {
    id: 'consultoria',
    label: 'Consultoria',
    destination: 'Consultoria empresarial',
    room: 'Sala 02',
    color: '#16704a',
    colorLabel: 'Verde',
    steps: ['Saia da recepção pelo corredor principal.', 'Vire à direita na primeira sinalização.', 'Procure a placa Sala 02.'],
  },
  {
    id: 'financeiro',
    label: 'Orientação financeira',
    destination: 'Orientação financeira',
    room: 'Sala 03',
    color: '#835102',
    colorLabel: 'Âmbar',
    steps: ['Siga pelo corredor principal a partir da recepção.', 'Continue em frente após o primeiro cruzamento.', 'Procure a placa Sala 03.'],
  },
  {
    id: 'eventos',
    label: 'Eventos e capacitações',
    destination: 'Espaço de eventos',
    room: 'Sala 04',
    color: '#6a3b9a',
    colorLabel: 'Roxa',
    steps: ['Siga as placas Espaço de Eventos a partir da recepção.', 'Vire à esquerda no fim do corredor.', 'Procure a placa Sala 04.'],
  },
];

export const DEMO_CODE = 'SC-2026';

const scheduledVisit = {
  id: 'agendamento-demo',
  name: 'Marina Lima (demo)',
  serviceId: 'consultoria',
  kind: 'scheduled',
};

const decisionSources = new Set(['pending', 'notified']);

export function initialState() {
  return { screen: 'home', activeId: null, visits: [], error: '' };
}

function beginScreen(state, screen) {
  return { ...state, screen, activeId: null, error: '' };
}

function withError(state, error) {
  return { ...state, error };
}

function timestamp(value) {
  if (typeof value !== 'string' && typeof value !== 'number' && !(value instanceof Date)) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

function addVisit(state, details, status, screen, now) {
  const visit = {
    ...details,
    status,
    createdAt: now,
    enteredAt: status === 'entered' ? now : null,
    finishedAt: null,
  };
  return { ...state, screen, activeId: visit.id, visits: [...state.visits, visit], error: '' };
}

function submitWalkIn(state, action) {
  if (state.screen !== 'walkin') return state;
  const name = typeof action.name === 'string' ? action.name.trim().replace(/\s+/g, ' ') : '';
  if (name.length < 2 || name.length > 80) return withError(state, 'Digite um nome fictício com 2 a 80 caracteres.');
  if (!SERVICES.some(service => service.id === action.serviceId)) {
    return withError(state, 'Selecione um serviço para encaminhar sua visita.');
  }
  const now = timestamp(action.now);
  if (!now) return withError(state, 'O horário da chegada está indisponível. Solicite ajuda no balcão.');

  const details = { id: `visita-${state.visits.length + 1}`, name, serviceId: action.serviceId, kind: 'walkin' };
  return addVisit(state, details, 'pending', 'waiting', now);
}

function checkIn(state, action) {
  if (state.screen !== 'scheduled') return state;
  const code = typeof action.code === 'string' ? action.code.trim().toUpperCase() : '';
  if (code !== DEMO_CODE) return withError(state, 'Agendamento não encontrado. Confira o código ou peça ajuda no balcão.');
  if (state.visits.some(visit => visit.id === scheduledVisit.id)) {
    return withError(state, 'A chegada deste agendamento já foi registrada. Se precisar, procure o balcão.');
  }
  const now = timestamp(action.now);
  if (!now) return withError(state, 'O horário da chegada está indisponível. Solicite ajuda no balcão.');

  return addVisit(state, scheduledVisit, 'entered', 'route', now);
}

function transitionVisit(state, action) {
  const visit = state.visits.find(item => item.id === action.id);
  if (!visit) return state;

  let changes;
  switch (action.type) {
    case 'NOTIFY':
      if (visit.status !== 'pending') return state;
      changes = { status: 'notified' };
      break;
    case 'APPROVE':
      if (!decisionSources.has(visit.status)) return state;
      changes = { status: 'approved' };
      break;
    case 'DECLINE':
      if (!decisionSources.has(visit.status)) return state;
      changes = { status: 'declined' };
      break;
    case 'ENTER': {
      const enteredAt = timestamp(action.now);
      if (visit.status !== 'approved' || !enteredAt || enteredAt < visit.createdAt) return state;
      changes = { status: 'entered', enteredAt };
      break;
    }
    case 'FINISH': {
      const finishedAt = timestamp(action.now);
      if (visit.status !== 'entered' || !finishedAt || finishedAt < visit.enteredAt) return state;
      changes = { status: 'finished', finishedAt };
      break;
    }
    default:
      return state;
  }

  const updated = { ...state, visits: state.visits.map(item => item.id === visit.id ? { ...item, ...changes } : item) };
  if (state.activeId !== visit.id) return updated;
  if (changes.status === 'approved') return { ...updated, screen: 'route', error: '' };
  if (changes.status === 'declined') return { ...updated, screen: 'declined', error: '' };
  if (changes.status === 'finished') return beginScreen(updated, 'home');
  return updated;
}

export function reducer(state, action) {
  switch (action.type) {
    case 'OPEN_WALKIN':
      return state.screen === 'home' ? beginScreen(state, 'walkin') : state;
    case 'OPEN_SCHEDULED':
      return state.screen === 'home' ? beginScreen(state, 'scheduled') : state;
    case 'OPEN_HELP':
      return beginScreen(state, 'help');
    case 'GO_HOME':
      return beginScreen(state, 'home');
    case 'SUBMIT_WALKIN':
      return submitWalkIn(state, action);
    case 'CHECK_IN':
      return checkIn(state, action);
    case 'NOTIFY':
    case 'APPROVE':
    case 'DECLINE':
    case 'ENTER':
    case 'FINISH':
      return transitionVisit(state, action);
    case 'RESET':
      return initialState();
    default:
      return state;
  }
}
