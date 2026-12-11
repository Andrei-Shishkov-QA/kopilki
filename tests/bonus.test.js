// Этап 5: бонус — 1–10 жетонов, лимит в неделю (пусто = без лимита), сверх 30 — за полцены.
import assert from 'assert';
import * as K from '../src/engine/index.js';

const results = [];
function test(name, fn) {
  try { fn(); results.push('✓ ' + name); }
  catch (e) { results.push('✗ ' + name + '\n    ' + e.message); process.exitCode = 1; }
}
let seq = 0;
const ev = (type, at, data) => ({ id: type + '-' + (++seq), seq, type, at, by: 'papa', ...data });
const base = (cfg) => [
  ev('setup', '2026-11-14T10:00:00+04:00', { balances: {}, habits: [{ id: 'meal', name: 'Ритуал', dailyMax: 7, price: 1, status: 'active' }], config: cfg || {} }),
  ev('session', '2026-11-14T11:00:00+04:00', {}),
];
const bonus = (n, t) => ev('chip', '2026-11-18T' + t + ':00+04:00', { bonus: true, n, reason: 'помог соседу' });

test('Старый лимит 3 по-прежнему действует, пока его не очистили', () => {
  const s = K.replay([...base(), bonus(5, '10:00')]);
  const sum = K.weekChipSummary(s, null, '2026-11-20');
  assert.deepStrictEqual([sum.bonus, sum.cutBonus, sum.bonusLeft], [3, 2, 0]);
  assert.ok(K.checkChip(s, { bonus: true, n: 1, at: '2026-11-18T12:00:00+04:00' }).some(w => w.includes('Лимит бонусных')));
});

test('Пусто = без лимита: бонусы 1–10 жетонов, сколько угодно раз', () => {
  const list = [...base({ weeklyBonusChipLimit: null }), bonus(10, '10:00'), bonus(7, '11:00')];
  const s = K.replay(list);
  const sum = K.weekChipSummary(s, null, '2026-11-20');
  assert.deepStrictEqual([sum.bonus, sum.cutBonus, sum.bonusLeft], [17, 0, null]);
  assert.deepStrictEqual(K.checkChip(s, { bonus: true, n: 10, at: '2026-11-18T12:00:00+04:00' }), []);
  assert.strictEqual(K.bonusLimit({ weeklyBonusChipLimit: null }), Infinity);
  assert.strictEqual(K.bonusLimit({ weeklyBonusChipLimit: 0 }), 0);
});

test('Бонусы входят в счёт недели и могут выйти за 30: сверх — за полцены в банк', () => {
  const list = [...base({ weeklyBonusChipLimit: null })];
  for (let d = 16; d <= 20; d++) for (let i = 0; i < 5; i++) list.push(ev('chip', '2026-11-' + d + 'T1' + i + ':00:00+04:00', { habitId: 'meal', n: 1 }));
  list.push(bonus(10, '21:00'));
  const s = K.replay([...list, ev('session', '2026-11-21T11:00:00+04:00', {})]);
  const r = s.sessions[s.sessions.length - 1];
  assert.strictEqual(r.income.chipSummary.payable, 30);
  assert.strictEqual(r.income.chipSummary.bonus, 10);
  assert.strictEqual(r.income.chipSummary.overflow, 5);
  assert.ok(s.check.ok);
});

console.log(results.join('\n'));
console.log('\n' + results.filter(r => r.startsWith('✓')).length + ' из ' + results.length + ' проверок бонуса пройдено');
