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
  assert.deepStrictEqual([c.kind, c.icons, c.done, c.tokens, c.earned], ['simple', 2, 2, 4, 4]);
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

test('Старые солнышки = «за исправление» с мотивацией: огоньки, жетоны, итог дня вручную — в истории', () => {
  const list = [...base(), ev('miss', D + 'T10:00:00+04:00', { habitId: 'tapki' }), ev('miss', D + 'T11:00:00+04:00', { habitId: 'tapki' })];
  let s = K.replay(list);
  let c = K.dayCard(s, s.habits.tapki, D);
  assert.deepStrictEqual([c.kind, c.per, c.dimmed, c.tokens, c.earned, c.manual, c.out], ['fix', 3, 2, 2, 2, null, false]);
  list.push(ev('chip', D + 'T21:00:00+04:00', { habitId: 'tapki', n: 1, evening: true, day: D }));
  s = K.replay(list);
  c = K.dayCard(s, s.habits.tapki, D);
  assert.deepStrictEqual([c.earned, c.manual, c.history.map(x => x.what).join(',')], [1, 1, 'miss,miss,manual']);
  // итог дня вручную на неделе считается как и раньше
  assert.strictEqual(K.dayHabitResults(s, '2026-11-20').find(r => r.day === D).n, 1);
});


// ---------------------------------------------------------------- этап 3: способы счёта
const hab = (id, extra) => ev('habit', '2026-11-14T10:02:00+04:00', { habit: { id, name: id, status: 'active', ...extra } });
const chipsOn = (id, times) => times.map(t => ev('chip', D + 'T' + t + ':00+04:00', { habitId: id, n: 1 }));
const sum = list => K.weekChipSummary(K.replay(list), null, '2026-11-20');

test('Тонкая настройка: k-й раз стоит по лесенке, лишние — 0', () => {
  const list = [...base(), hab('cards', { mode: 'times', count: 'fine', lad: [0, 1, 3], dailyMax: 3 })];
  const one = sum([...list, ...chipsOn('cards', ['09:00'])]).regular - sum(list).regular;
  const two = sum([...list, ...chipsOn('cards', ['09:00', '12:00'])]).regular - sum(list).regular;
  const four = sum([...list, ...chipsOn('cards', ['09:00', '12:00', '15:00', '18:00'])]).regular - sum(list).regular;
  assert.deepStrictEqual([one, two, four], [0, 1, 3]);
  const s = K.replay([...list, ...chipsOn('cards', ['09:00', '12:00'])]);
  const c = K.dayCard(s, s.habits.cards, D);
  assert.deepStrictEqual([c.kind, c.icons, c.done, c.tokens, c.earned, c.next], ['fine', 3, 2, 3, 1, 2]);
  // отменили первый раз — второй становится первым и стоит 0
  const ch = chipsOn('cards', ['09:00', '12:00']);
  assert.strictEqual(sum([...list, ...ch, ev('void', D + 'T13:00:00+04:00', { target: ch[0].id })]).regular - sum(list).regular, 0);
  assert.deepStrictEqual(K.ladderOf({ lad: [2, 1, 9] }), [2, 2, 5]);
  assert.deepStrictEqual(K.ladderOf({}), [1]);
});

test('За исправление: без мотивации жетоны гаснут по одному, с мотивацией — все сразу', () => {
  const soft = { count: 'fix', start: 2, per: 5, motiv: false }, hard = { ...soft, motiv: true };
  assert.deepStrictEqual([0, 4, 5, 9, 10, 20].map(m => K.fixEarned(soft, m)), [2, 2, 1, 1, 0, 0]);
  assert.deepStrictEqual([0, 4, 5].map(m => K.fixEarned(hard, m)), [2, 2, 0]);
  // старая привычка-солнышки: dayPrice 2, suns 3 → как раньше
  assert.deepStrictEqual([0, 2, 3].map(m => K.fixEarned({ mode: 'day', dayPrice: 2, suns: 3 }, m)), [2, 2, 0]);
  const list = [...base(), hab('eh', { mode: 'day', count: 'fix', start: 2, per: 5, motiv: false, dayPrice: 2, suns: 5 })];
  for (let i = 0; i < 6; i++) list.push(ev('miss', D + 'T1' + i + ':00:00+04:00', { habitId: 'eh' }));
  const s = K.replay(list);
  const c = K.dayCard(s, s.habits.eh, D);
  assert.deepStrictEqual([c.kind, c.per, c.dimmed, c.earned, c.out], ['fix', 5, 1, 1, false]);
  assert.strictEqual(K.dayHabitResults(s, '2026-11-20').find(r => r.habitId === 'eh' && r.day === D).n, 1);
});

// ---------------------------------------------------------------- этап 4: дни задания
test('Дни задания: свои дни, старое «пн–пт», хотя бы один день', () => {
  assert.deepStrictEqual(K.daysOf({}), [1, 1, 1, 1, 1, 1, 1]);
  assert.deepStrictEqual(K.daysOf({ weekdaysOnly: true }), [1, 1, 1, 1, 1, 0, 0]);
  assert.deepStrictEqual(K.daysOf({ days: [0, 0, 0, 0, 0, 0, 0] }), [1, 1, 1, 1, 1, 1, 1]);   // пустой выбор не ломает
  const pool = { days: [1, 0, 1, 0, 1, 0, 0] };
  assert.deepStrictEqual(['2026-11-16', '2026-11-17', '2026-11-18', '2026-11-22'].map(d => K.onDay(pool, d)), [true, false, true, false]);
  assert.strictEqual(K.daysCount(pool), 3);
});

test('Не его день: «за исправление» само не начисляется, ручной итог и выполнения — по факту', () => {
  const list = [...base(), hab('eh', { mode: 'day', count: 'fix', start: 2, per: 5, motiv: false, days: [1, 1, 1, 1, 1, 0, 0] }),
    hab('pool', { mode: 'times', count: 'simple', price: 1, dailyMax: 1, days: [1, 0, 1, 0, 1, 0, 0] })];
  const s0 = K.replay(list);
  const r = K.dayHabitResults(s0, '2026-11-23').filter(x => x.habitId === 'eh').map(x => x.day);
  assert.ok(r.includes('2026-11-20') && !r.includes('2026-11-21') && !r.includes('2026-11-22'), r.join(','));
  const sat = ev('chip', '2026-11-21T20:00:00+04:00', { habitId: 'eh', n: 1, evening: true, day: '2026-11-21' });
  const tue = ev('chip', '2026-11-17T18:00:00+04:00', { habitId: 'pool', n: 1 });
  const s = K.replay([...list, sat, tue]);
  assert.strictEqual(K.dayHabitResults(s, '2026-11-23').find(x => x.habitId === 'eh' && x.day === '2026-11-21').n, 1);
  assert.strictEqual(K.weekChipSummary(s, null, '2026-11-17').regular - K.weekChipSummary(s0, null, '2026-11-17').regular, 1);
});

console.log(results.join('\n'));
console.log('\n' + results.filter(r => r.startsWith('✓')).length + ' из ' + results.length + ' проверок карточек и способов счёта пройдено');
