// Этап 6: стереть запись прошлой недели — старая неделя не меняется, поправка идёт в текущую.
import assert from 'assert';
import * as K from '../src/engine/index.js';

const results = [];
function test(name, fn) {
  try { fn(); results.push('✓ ' + name); }
  catch (e) { results.push('✗ ' + name + '\n    ' + e.message); process.exitCode = 1; }
}
let seq = 0;
const ev = (type, at, data) => ({ id: type + '-' + (++seq), seq, type, at, by: 'papa', ...data });
const H = [{ id: 'meal', name: 'Ритуал', dailyMax: 2, price: 1, status: 'active' }];
function week() {
  const list = [ev('setup', '2026-11-07T10:00:00+04:00', { balances: {}, habits: H }), ev('session', '2026-11-07T11:00:00+04:00', {})];
  const c1 = ev('chip', '2026-11-10T10:00:00+04:00', { habitId: 'meal', n: 1 });
  const c2 = ev('chip', '2026-11-10T12:00:00+04:00', { habitId: 'meal', n: 1 });
  const c3 = ev('chip', '2026-11-10T14:00:00+04:00', { habitId: 'meal', n: 1 });   // сверх дневного лимита — 0
  const bon = ev('chip', '2026-11-11T10:00:00+04:00', { bonus: true, n: 2, reason: 'помог' });
  const tapki = ev('habit', '2026-11-07T10:01:00+04:00', { habit: { id: 'tapki', name: 'Тапки', status: 'active', mode: 'day', dayPrice: 2, suns: 1 } });
  const miss = ev('miss', '2026-11-12T10:00:00+04:00', { habitId: 'tapki' });
  list.push(tapki, c1, c2, c3, bon, miss, ev('session', '2026-11-14T11:00:00+04:00', {}));
  return { list, c1, c3, bon, miss };
}
const fix = (list, target, at) => { const delta = K.pastFixDelta(list, target.id); return ev('pastfix', at || '2026-11-16T10:00:00+04:00', { target: target.id, delta, reason: 'ошибка' }); };

test('Поправка: сколько жетонов дала запись на тех итогах, с обратным знаком', () => {
  const { list, c1, c3, bon, miss } = week();
  assert.strictEqual(K.pastFixDelta(list, c1.id), 0);    // третья в тот день была сверх лимита — без первой всё равно 2
  assert.strictEqual(K.pastFixDelta(list, c3.id), 0);
  assert.strictEqual(K.pastFixDelta(list, bon.id), -2);
  assert.strictEqual(K.pastFixDelta(list, miss.id), 2);   // без промаха день тапок дал бы 2
  const cur = ev('chip', '2026-11-16T09:00:00+04:00', { habitId: 'meal', n: 1 });
  assert.strictEqual(K.pastFixDelta([...list, cur], cur.id), null);   // текущая неделя — обычная отмена
});

test('Старая неделя не пересчитывается, поправка — в текущей; вернуть — поправка уходит', () => {
  const { list, bon, miss } = week();
  const before = K.replay(list);
  const f1 = fix(list, bon), f2 = fix([...list, f1], miss);
  const after = K.replay([...list, f1, f2]);
  assert.deepStrictEqual(after.sessions.map(s => s.after), before.sessions.map(s => s.after));
  assert.deepStrictEqual(after.sessions.map(s => s.income), before.sessions.map(s => s.income));
  assert.strictEqual(K.weekChipSummary(after, null, '2026-11-16').fix, 0);   // −2 и +2
  assert.strictEqual(after.pastFixed[bon.id], f1.id);
  assert.strictEqual(K.pastFixDelta([...list, f1], bon.id), null);   // второй раз не стереть
  const only = K.replay([...list, f1]), none = K.replay(list);
  const p0 = K.weekChipSummary(none, null, '2026-11-16').payable;
  assert.strictEqual(K.weekChipSummary(only, null, '2026-11-16').payable, Math.max(0, p0 - 2));
  const big = K.replay([...list, ev('pastfix', '2026-11-16T10:00:00+04:00', { target: 'x', delta: -50 })]);
  assert.strictEqual(K.weekChipSummary(big, null, '2026-11-16').payable, 0);   // минус не уводит ниже нуля
  const back = K.replay([...list, f1, ev('void', '2026-11-16T11:00:00+04:00', { target: f1.id })]);
  assert.strictEqual(back.pastFixed[bon.id], undefined);
  assert.ok(after.check.ok && back.check.ok);
});

test('Поправка попадает в итоги текущей недели и остаётся в ней навсегда', () => {
  const { list, miss } = week();
  const f = fix(list, miss);
  const s = K.replay([...list, f, ev('session', '2026-11-21T11:00:00+04:00', {})]);
  assert.strictEqual(s.sessions[2].income.chipSummary.fix, 2);
  const s0 = K.replay([...list, ev('session', '2026-11-21T11:00:00+04:00', {})]);
  assert.strictEqual(s.sessions[2].income.chipSummary.payable, s0.sessions[2].income.chipSummary.payable + 2);
  assert.ok(s.check.ok);
});

console.log(results.join('\n'));
console.log('\n' + results.filter(r => r.startsWith('✓')).length + ' из ' + results.length + ' проверок прошлых недель пройдено');
