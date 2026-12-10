// Этап 2: карточка задания в окне «Фишки» — иконки, жетоны, история, отмена.
import assert from 'assert';
import * as K from '../src/engine/index.js';

const results = [];
function test(name, fn) {
  try { fn(); results.push('✓ ' + name); }
  catch (e) { results.push('✗ ' + name + '\n    ' + e.message); process.exitCode = 1; }
}
let seq = 0;
const ev = (type, at, data) => ({ id: type + '-' + (++seq), seq, type, at, by: 'papa', ...data });
const base = () => [
  ev('setup', '2026-11-14T10:00:00+04:00', { balances: {}, habits: [
    { id: 'meal', name: 'Ритуал', dailyMax: 3, price: 1, status: 'active' },
    { id: 'cards', name: 'Карточки', dailyMax: 4, price: 2, status: 'active' },
    { id: 'free', name: 'Без лимита', price: 1, status: 'active' }] }),
  ev('habit', '2026-11-14T10:01:00+04:00', { habit: { id: 'tapki', name: 'Тапки', status: 'active', mode: 'day', dayPrice: 2, suns: 3 } }),
  ev('session', '2026-11-14T11:00:00+04:00', {}),
];
const D = '2026-11-18';

test('За каждый раз: иконки по дневному лимиту, жетоны, история по времени', () => {
  const list = [...base(), ev('chip', D + 'T18:00:00+04:00', { habitId: 'cards', n: 2 }), ev('chip', D + 'T09:00:00+04:00', { habitId: 'cards', n: 2 }), ev('chip', '2026-11-17T09:00:00+04:00', { habitId: 'cards', n: 2 })];
  const s = K.replay(list);
  const c = K.dayCard(s, s.habits.cards, D);
  assert.deepStrictEqual([c.kind, c.icons, c.done, c.tokens, c.earned], ['times', 2, 2, 4, 4]);
  assert.deepStrictEqual(c.history.map(x => x.at.slice(11, 16)), ['09:00', '18:00']);
  const f = K.dayCard(s, s.habits.free, D);
  assert.deepStrictEqual([f.icons, f.done, f.tokens, f.earned], [1, 0, 1, 0]);   // без лимита: одна следующая иконка
  assert.strictEqual(K.taskTimes(s.habits.meal), 3);
});

test('Отмена: убранное выполнение пропадает из иконок и истории, «вернуть» — возвращает', () => {
  const chip = ev('chip', D + 'T18:00:00+04:00', { habitId: 'meal', n: 1 });
  const v = ev('void', D + 'T18:00:05+04:00', { target: chip.id });
  const s = K.replay([...base(), chip, v]);
  assert.deepStrictEqual([K.dayCard(s, s.habits.meal, D).done, K.dayCard(s, s.habits.meal, D).history.length], [0, 0]);
  const s2 = K.replay([...base(), chip, v, ev('void', D + 'T18:00:09+04:00', { target: v.id })]);
  assert.strictEqual(K.dayCard(s2, s2.habits.meal, D).done, 1);
});

test('За день: солнышки, жетоны, итог дня вручную — в истории', () => {
  const list = [...base(), ev('miss', D + 'T10:00:00+04:00', { habitId: 'tapki' }), ev('miss', D + 'T11:00:00+04:00', { habitId: 'tapki' })];
  let s = K.replay(list);
  let c = K.dayCard(s, s.habits.tapki, D);
  assert.deepStrictEqual([c.kind, c.icons, c.lit, c.tokens, c.earned, c.manual], ['day', 3, 1, 2, 2, null]);
  list.push(ev('chip', D + 'T21:00:00+04:00', { habitId: 'tapki', n: 1, evening: true, day: D }));
  s = K.replay(list);
  c = K.dayCard(s, s.habits.tapki, D);
  assert.deepStrictEqual([c.earned, c.manual, c.history.map(x => x.what).join(',')], [1, 1, 'miss,miss,manual']);
  // итог дня вручную на неделе считается как и раньше
  assert.strictEqual(K.dayHabitResults(s, '2026-11-20').find(r => r.day === D).n, 1);
});

console.log(results.join('\n'));
console.log('\n' + results.filter(r => r.startsWith('✓')).length + ' из ' + results.length + ' проверок карточек заданий пройдено');
