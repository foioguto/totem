import test from 'node:test';
import assert from 'node:assert/strict';
import { DEMO_CODE, SERVICES, initialState, reducer } from '../site/visits.mjs';

const arrival = '2026-12-15T17:00:00.000Z';
const entrance = '2026-12-15T17:01:00.000Z';
const departure = '2026-12-15T17:02:00.000Z';

function dispatch(state, type, details = {}) {
  return reducer(state, { type, ...details });
}

function submitWalkIn(state = initialState(), options = {}) {
  const form = dispatch(state, 'OPEN_WALKIN');
  return dispatch(form, 'SUBMIT_WALKIN', { name: 'Pessoa de Exemplo', serviceId: 'mei', now: arrival, ...options });
}

test('walk-in starts pending and the desk approves, registers entrance and registers departure', () => {
  const pending = submitWalkIn();
  const id = pending.activeId;
  assert.equal(pending.screen, 'waiting');
  assert.equal(pending.visits[0].status, 'pending');
  assert.equal(pending.visits[0].createdAt, arrival);

  const notified = dispatch(pending, 'NOTIFY', { id });
  const approved = dispatch(notified, 'APPROVE', { id });
  assert.equal(notified.visits[0].status, 'notified');
  assert.equal(approved.screen, 'route');
  assert.equal(approved.visits[0].status, 'approved');

  const entered = dispatch(approved, 'ENTER', { id, now: entrance });
  assert.equal(entered.visits[0].status, 'entered');
  assert.equal(entered.visits[0].enteredAt, entrance);

  const finished = dispatch(entered, 'FINISH', { id, now: departure });
  assert.equal(finished.visits[0].status, 'finished');
  assert.equal(finished.visits[0].finishedAt, departure);
  assert.equal(finished.screen, 'home');
  assert.equal(finished.activeId, null);
  assert.equal(pending.visits[0].status, 'pending', 'reducer preserves the original snapshot');
});

test('desk can decline a pending walk-in and cannot reverse the final decision', () => {
  const pending = submitWalkIn();
  const id = pending.activeId;
  const declined = dispatch(pending, 'DECLINE', { id });
  assert.equal(declined.screen, 'declined');
  assert.equal(declined.visits[0].status, 'declined');
  assert.equal(dispatch(declined, 'APPROVE', { id }), declined);
  assert.equal(dispatch(declined, 'ENTER', { id, now: entrance }), declined);
});

test('walk-in validates name, service and timestamp and does not enqueue duplicate submissions', () => {
  const form = dispatch(initialState(), 'OPEN_WALKIN');
  assert.match(dispatch(form, 'SUBMIT_WALKIN', { name: ' ', serviceId: 'mei', now: arrival }).error, /nome/);
  assert.match(dispatch(form, 'SUBMIT_WALKIN', { name: 'Demo', serviceId: 'invalid', now: arrival }).error, /serviço/);
  assert.match(dispatch(form, 'SUBMIT_WALKIN', { name: 'Demo', serviceId: 'mei', now: 'invalid' }).error, /horário/);
  const valid = dispatch(form, 'SUBMIT_WALKIN', { name: ' Ana   Exemplo  ', serviceId: 'mei', now: arrival });
  assert.equal(valid.visits[0].name, 'Ana Exemplo');
  assert.equal(dispatch(valid, 'SUBMIT_WALKIN', { name: 'Ana Exemplo', serviceId: 'mei', now: arrival }), valid);
});

test('preauthorized appointment accepts its QR payload or manual code and immediately records arrival', () => {
  const form = dispatch(initialState(), 'OPEN_SCHEDULED');
  const checkedIn = dispatch(form, 'CHECK_IN', { code: ` ${DEMO_CODE.toLowerCase()} `, now: arrival });
  assert.equal(checkedIn.screen, 'route');
  assert.equal(checkedIn.error, '');
  assert.equal(checkedIn.visits[0].kind, 'scheduled');
  assert.equal(checkedIn.visits[0].status, 'entered');
  assert.equal(checkedIn.visits[0].enteredAt, arrival);
  assert.ok(SERVICES.some(service => service.id === checkedIn.visits[0].serviceId));
  assert.equal(dispatch(checkedIn, 'FINISH', { id: checkedIn.activeId, now: departure }).visits[0].finishedAt, departure);
});

test('invalid appointment stays on form and a repeat check-in cannot create a second arrival', () => {
  const form = dispatch(initialState(), 'OPEN_SCHEDULED');
  const invalid = dispatch(form, 'CHECK_IN', { code: 'OUTRO', now: arrival });
  assert.equal(invalid.screen, 'scheduled');
  assert.match(invalid.error, /não encontrado/);
  assert.equal(invalid.visits.length, 0);

  const checkedIn = dispatch(invalid, 'CHECK_IN', { code: DEMO_CODE, now: arrival });
  const nextForm = dispatch(dispatch(checkedIn, 'GO_HOME'), 'OPEN_SCHEDULED');
  const duplicate = dispatch(nextForm, 'CHECK_IN', { code: DEMO_CODE, now: entrance });
  assert.match(duplicate.error, /já foi registrada/);
  assert.equal(duplicate.visits.length, 1);
  assert.equal(duplicate.visits[0].enteredAt, arrival);
});

test('leaving the public screen clears the active visit without removing its desk record', () => {
  const first = submitWalkIn();
  const id = first.activeId;
  const home = dispatch(first, 'GO_HOME');
  assert.equal(home.activeId, null);
  assert.equal(home.error, '');
  const second = submitWalkIn(home, { name: 'Visitante seguinte' });
  const updated = dispatch(second, 'APPROVE', { id });
  assert.equal(updated.screen, 'waiting');
  assert.equal(updated.activeId, second.activeId);
  assert.equal(updated.visits[0].status, 'approved');
  assert.equal(updated.visits[1].status, 'pending');
  assert.notEqual(second.activeId, id);
});

test('desk cannot skip approval, register fake visit IDs or invert timestamps', () => {
  const pending = submitWalkIn();
  const id = pending.activeId;
  assert.equal(dispatch(pending, 'ENTER', { id, now: entrance }), pending);
  assert.equal(dispatch(pending, 'APPROVE', { id: 'inexistente' }), pending);
  const approved = dispatch(pending, 'APPROVE', { id });
  assert.equal(dispatch(approved, 'ENTER', { id, now: '2026-12-14T17:00:00.000Z' }), approved);
  const entered = dispatch(approved, 'ENTER', { id, now: entrance });
  assert.equal(dispatch(entered, 'FINISH', { id, now: arrival }), entered);
});

test('visitors can request help and resetting demo clears visits and enables the sample code again', () => {
  const checkedIn = dispatch(dispatch(initialState(), 'OPEN_SCHEDULED'), 'CHECK_IN', { code: DEMO_CODE, now: arrival });
  const help = dispatch(checkedIn, 'OPEN_HELP');
  assert.equal(help.screen, 'help');
  assert.equal(help.activeId, null);
  assert.equal(help.visits.length, 1);
  const reset = dispatch(help, 'RESET');
  assert.deepEqual(reset, initialState());
  const repeat = dispatch(dispatch(reset, 'OPEN_SCHEDULED'), 'CHECK_IN', { code: DEMO_CODE, now: arrival });
  assert.equal(repeat.screen, 'route');
});
