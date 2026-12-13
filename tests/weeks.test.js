// Календарные недели: итоги закрывают конкретную неделю, фишки — по дате, поздние — «дозаработано».
import assert from 'assert';
import * as K from '../src/engine/index.js';

const results = [];
function test(name, fn) {
  try { fn(); results.push('✓ ' + name); }
  catch (e) { results.push('✗ ' + name + '\n    ' + e.message); process.exitCode = 1; }
}
let seq = 0;
const ev = (type, at, data) => ({ id: type + '-' + (++seq), seq, type, at, by: 'papa', ...data });
const T = (d, hh) => d + 'T' + (hh || '12:00') + ':00+04:00';
const H = [{ id: 'meal', name: 'Ритуал', dailyMax: 3, price: 1, status: 'active' }];
const setup = cfg => ev('setup', T('2026-12-07', '09:00'), { balances: { bank: 600 }, habits: H, config: { weeklyBase: 0, ...(cfg || {}) } });
const chip = (d, hh, n) => ev('chip', T(d, hh), { habitId: 'meal', n: n || 1 });
const close = (at, from, to, data) => ev('session', at, { week: { from, to }, jars: ['wallet'], ...(data || {}) });
const run = list => { const s = K.replay(list); assert.ok(s.check.ok, 'деньги не сходятся: ' + JSON.stringify(s.check)); return s; };

test('Неделя: с понедельника по умолчанию, с воскресенья — по настройке', () => {
  assert.deepStrictEqual(K.weekOf({}, '2026-12-13'), { from: '2026-12-07', to: '2026-12-13' });
  assert.deepStrictEqual(K.weekOf({}, '2026-12-14'), { from: '2026-12-14', to: '2026-12-20' });
  assert.deepStrictEqual(K.weekOf({ weekStart: 0 }, '2026-12-13'), { from: '2026-12-13', to: '2026-12-19' });
  assert.deepStrictEqual(K.weekOf({ weekStart: 0 }, '2026-12-19'), { from: '2026-12-13', to: '2026-12-19' });
});

test('Переход со старых итогов: закрыли в вс → неделя пн–вс; в сб → 8 дней; в пн → 6 дней', () => {
  const st = at => K.replay([setup(), ev('session', at, {})]);
  assert.deepStrictEqual(K.nextWeek(st(T('2026-12-13', '20:00')), '2026-12-14'), { from: '2026-12-14', to: '2026-12-20' });
  assert.deepStrictEqual(K.nextWeek(st(T('2026-12-12', '20:00')), '2026-12-14'), { from: '2026-12-13', to: '2026-12-20' });
  assert.deepStrictEqual(K.nextWeek(st(T('2026-12-14', '20:00')), '2026-12-15'), { from: '2026-12-15', to: '2026-12-20' });
});

test('До первых итогов — неделя дня начала; пропущенные недели закрываются по очереди', () => {
  const s = K.replay([setup()]);
  assert.deepStrictEqual(K.openWeeks(s, '2026-12-22').map(w => w.from), ['2026-12-07', '2026-12-14', '2026-12-21']);
  assert.deepStrictEqual(K.currentWeek(s, '2026-12-22'), { from: '2026-12-21', to: '2026-12-27' });
});

test('Закрыли в воскресенье днём: вечерние фишки — «дозаработано» в следующих итогах', () => {
  const list = [setup(), chip('2026-12-09'), chip('2026-12-13', '10:00'), close(T('2026-12-13', '14:00'), '2026-12-07', '2026-12-13'),
    chip('2026-12-13', '19:00'), chip('2026-12-13', '20:00'), chip('2026-12-15')];
  let s = run(list);
  assert.strictEqual(s.sessions[0].income.chips, 2);
  assert.strictEqual(s.sessions[0].give.wallet, 20);
  assert.deepStrictEqual(K.currentWeek(s, '2026-12-13'), { from: '2026-12-14', to: '2026-12-20' });   // эта неделя закрыта — показываем следующую
  assert.strictEqual(K.weekChipSummary(s, null, '2026-12-15', K.currentWeek(s, '2026-12-15')).payable, 1);   // на главной — только фишки 14–20
  s = run([...list, close(T('2026-12-20', '18:00'), '2026-12-14', '2026-12-20')]);
  const r = s.sessions[1];
  assert.strictEqual(r.income.chips, 1);
  assert.strictEqual(r.income.late.chips, 2);
  assert.strictEqual(r.income.late.money, 20);
  assert.strictEqual(r.give.wallet, 30);
  assert.strictEqual(s.sessions[0].income.chips, 2);   // закрытая неделя не изменилась
});

test('Закрыли в понедельник вечером: фишки понедельника остаются в новой неделе', () => {
  const list = [setup(), chip('2026-12-12'), chip('2026-12-14', '09:00'), chip('2026-12-14', '10:00'), close(T('2026-12-14', '20:00'), '2026-12-07', '2026-12-13')];
  let s = run(list);
  assert.strictEqual(s.sessions[0].income.chips, 1);
  assert.strictEqual(s.week.chips.length, 2);
  s = run([...list, close(T('2026-12-20', '20:00'), '2026-12-14', '2026-12-20')]);
  assert.strictEqual(s.sessions[1].income.chips, 2);
  assert.strictEqual(s.sessions[1].income.late.chips, 0);
});

test('Лимит недели действует и на поздние фишки: сверх 30 — за полцены', () => {
  const many = [];
  for (let d = 7; d <= 13; d++) for (let i = 0; i < 3; i++) many.push(chip('2026-12-' + String(d).padStart(2, '0'), '0' + (i + 7) + ':00'));   // 21
  const bon = ev('chip', T('2026-12-12', '10:00'), { bonus: true, n: 9, reason: 'x' });   // 21 + 9 = 30
  const lateBon = ev('chip', T('2026-12-13', '21:00'), { bonus: true, n: 2, reason: 'вечером' });
  const s = run([setup({ weeklyBonusChipLimit: 20 }), ...many, bon, close(T('2026-12-13', '14:00'), '2026-12-07', '2026-12-13'), lateBon, close(T('2026-12-20', '18:00'), '2026-12-14', '2026-12-20')]);
  assert.strictEqual(s.sessions[0].income.chips, 30);
  assert.strictEqual(s.sessions[1].income.late.chips, 0);
  assert.strictEqual(s.sessions[1].income.late.over, 2);
  assert.strictEqual(s.sessions[1].income.overMoney, 10);
});

test('Одну неделю нельзя закрыть дважды (второй телефон): вторые итоги не учитываются', () => {
  const a = close(T('2026-12-13', '18:00'), '2026-12-07', '2026-12-13'), b = close(T('2026-12-13', '18:05'), '2026-12-07', '2026-12-13');
  const s = run([setup(), chip('2026-12-09'), a, b]);
  assert.strictEqual(s.sessions.length, 1);
  assert.strictEqual(s.wallet.cash, 10);
  assert.ok(s.warnings.some(w => w.includes('уже были подведены')));
  assert.deepStrictEqual(s.dupSessions, [b.id]);
});

test('Отменили итоги — неделя снова открыта', () => {
  const a = close(T('2026-12-13', '18:00'), '2026-12-07', '2026-12-13');
  const s = run([setup(), chip('2026-12-09'), a, ev('void', T('2026-12-13', '18:10'), { target: a.id })]);
  assert.strictEqual(s.sessions.length, 0);
  assert.deepStrictEqual(K.nextWeek(s, '2026-12-14'), { from: '2026-12-07', to: '2026-12-13' });
});

test('Солнышки за воскресенье после итогов в воскресенье — «дозаработано»', () => {
  const tapki = ev('habit', T('2026-12-07', '09:01'), { habit: { id: 'tapki', name: 'Тапки', status: 'active', mode: 'day', dayPrice: 2, suns: 1 } });
  const s = run([setup(), tapki, close(T('2026-12-13', '14:00'), '2026-12-07', '2026-12-13'), close(T('2026-12-20', '18:00'), '2026-12-14', '2026-12-20')]);
  const r1 = s.sessions[0], r2 = s.sessions[1];
  assert.deepStrictEqual(r1.income.chipSummary.dayResults.map(x => x.day), ['2026-12-07', '2026-12-08', '2026-12-09', '2026-12-10', '2026-12-11', '2026-12-12']);
  assert.strictEqual(r2.income.late.chips, 2);   // воскресенье 13-го
  assert.strictEqual(r2.income.chipSummary.dayResults.length, 6);   // 14–19; 20-е — в следующий раз
});

test('Задним числом после итогов: старые итоги не меняются, фишка — «дозаработано»', () => {
  const a = close(T('2026-12-13', '14:00'), '2026-12-07', '2026-12-13');
  const back = ev('chip', T('2026-12-13', '14:30'), { habitId: 'meal', n: 1, backdated: true, recordedAt: T('2026-12-15', '14:30') });
  const early = ev('chip', T('2026-12-12', '15:00'), { habitId: 'meal', n: 1, backdated: true, recordedAt: T('2026-12-15', '15:00') });   // до итогов по дате, но записана после
  const s = run([setup(), chip('2026-12-09'), a, back, early, close(T('2026-12-20', '18:00'), '2026-12-14', '2026-12-20')]);
  assert.strictEqual(s.sessions[0].income.chips, 1);
  assert.strictEqual(s.sessions[1].income.late.chips, 2);
  assert.ok(!s.warnings.some(w => w.includes('не учтена')));
});

test('Переход: фишки 13.12 после старых итогов — «дозаработано» в итогах 14–20', () => {
  const s = run([setup(), ev('session', T('2026-12-13', '20:00'), {}), chip('2026-12-13', '21:00'), chip('2026-12-16'),
    close(T('2026-12-20', '18:00'), '2026-12-14', '2026-12-20')]);
  assert.strictEqual(s.sessions[1].income.chips, 1);
  assert.strictEqual(s.sessions[1].income.late.chips, 1);
});

test('Проценты — по дате конца недели; блокировка банка — в неделях', () => {
  const list = [setup()];
  let from = '2026-12-07';
  for (let i = 0; i < 5; i++) { const to = K.addDays(from, 6); list.push(close(T('2027-01-10', '10:0' + i), from, to)); from = K.addDays(to, 1); }   // 5 недель закрыли в один вечер
  const s = run(list);
  assert.deepStrictEqual(s.sessions.map(r => r.bank.interest), [0, 0, 0, 60, 0]);   // неделя 28.12–3.01 — первая в январе
  assert.strictEqual(s.sessionIndex, 5);
});

test('Стереть фишку: ещё не оплаченная поздняя — просто отменить; оплаченная — поправка', () => {
  const a = close(T('2026-12-13', '14:00'), '2026-12-07', '2026-12-13');
  const lateChip = chip('2026-12-13', '19:00'), paid = chip('2026-12-09');
  let list = [setup(), paid, a, lateChip];
  let s = run(list);
  assert.strictEqual(K.inClosedWeek(s, lateChip), false);
  assert.strictEqual(K.inClosedWeek(s, paid), true);
  assert.strictEqual(K.pastFixDelta(list, paid.id), -1);
  list = [...list, close(T('2026-12-20', '18:00'), '2026-12-14', '2026-12-20')];
  s = run(list);
  assert.strictEqual(K.inClosedWeek(s, lateChip), true);
  assert.strictEqual(K.pastFixDelta(list, lateChip.id), -1);
});

test('Смена начала недели на воскресенье: переходная неделя не короче 4 дней', () => {
  const s = K.replay([setup(), close(T('2026-12-13', '18:00'), '2026-12-07', '2026-12-13'), ev('config', T('2026-12-14', '09:00'), { patch: { weekStart: 0 } })]);
  assert.deepStrictEqual(K.nextWeek(s, '2026-12-14'), { from: '2026-12-14', to: '2026-12-19' });   // пн–сб, 6 дней
  const s2 = K.replay([setup({ weekStart: 0 }), close(T('2026-12-12', '18:00'), '2026-12-06', '2026-12-12'), ev('config', T('2026-12-13', '09:00'), { patch: { weekStart: 1 } })]);
  assert.deepStrictEqual(K.nextWeek(s2, '2026-12-13'), { from: '2026-12-13', to: '2026-12-20' });   // вс + следующая неделя, 8 дней
});

test('Деньги (подарки, покупки) — к ближайшим итогам, по моменту записи', () => {
  const gift = ev('income', T('2026-12-15', '10:00'), { amount: 100, source: 'found' });
  const s = run([setup(), close(T('2026-12-14', '20:00'), '2026-12-07', '2026-12-13'), gift, close(T('2026-12-20', '18:00'), '2026-12-14', '2026-12-20')]);
  assert.strictEqual(s.sessions[0].income.found, 0);
  assert.strictEqual(s.sessions[1].income.found, 100);
});

console.log(results.join('\n'));
console.log(results.filter(r => r.startsWith('✓')).length + ' из ' + results.length + ' проверок календарных недель пройдено');
