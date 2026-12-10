// Этап «Задним числом»: запись за прошлый день текущей недели и защита закрытых недель.
import assert from 'assert';
import * as K from '../src/engine/index.js';

const results = [];
function test(name, fn) {
  try { fn(); results.push('✓ ' + name); }
  catch (e) { results.push('✗ ' + name + '\n    ' + e.message); process.exitCode = 1; }
}

let seq = 0;
const ev = (type, at, data) => ({ id: type + '-' + (++seq), seq, type, at, by: 'papa', ...data });
const HABITS = [
  { id: 'quest', name: 'Квест', dailyMax: 1, status: 'active' },
  { id: 'meal', name: 'Ритуал', dailyMax: 3, status: 'active' },
];
const base = () => [
  ev('setup', '2026-11-14T10:00:00+04:00', { balances: {}, habits: HABITS }),
  ev('habit', '2026-11-14T10:01:00+04:00', { habit: { id: 'tapki', name: 'Тапки', status: 'active', mode: 'day', dayPrice: 2, suns: 3 } }),
  ev('session', '2026-11-14T11:00:00+04:00', {}),          // суббота, итоги прошлой недели
];
const NOW = '2026-11-20T21:40:00+04:00';                  // пятница вечером
// запись задним числом так, как её делает окно фишек
const back = (type, day, data, now) => {
  const st = K.replay(list0);
  const at = K.backdateAt(day, now || NOW, st.lastSessionAt);
  assert.ok(at, 'день ' + day + ' должен быть открыт');
  return ev(type, at, { ...data, backdated: true, recordedAt: now || NOW });
};
let list0 = base();

test('Дни недели: Пн…Вс, сегодня, будущие, закрытые итогами', () => {
  assert.deepStrictEqual(K.weekDays('2026-11-20'), ['2026-11-16', '2026-11-17', '2026-11-18', '2026-11-19', '2026-11-20', '2026-11-21', '2026-11-22']);
  assert.deepStrictEqual(K.weekDays('2026-11-16')[0], '2026-11-16');
  assert.deepStrictEqual(K.weekDays('2026-11-22')[6], '2026-11-22');
  const s = K.weekDayStates(NOW, '2026-11-14T11:00:00+04:00');
  assert.deepStrictEqual(s.map(x => x.today ? 'T' : x.future ? 'F' : x.closed ? 'X' : 'o').join(''), 'ooooTFF');
  const s2 = K.weekDayStates(NOW, '2026-11-18T19:00:00+04:00');   // итоги в среду вечером
  assert.deepStrictEqual(s2.map(x => x.today ? 'T' : x.future ? 'F' : x.closed ? 'X' : 'o').join(''), 'XXooTFF');
  const s3 = K.weekDayStates(NOW, '2026-11-18T23:59:59+04:00');   // после итогов в среду места нет
  assert.strictEqual(s3[2].closed, true);
  assert.strictEqual(K.DAY_ACC[K.weekdayNo('2026-11-18')], 'среду');
});

test('Время записи задним числом всегда позже итогов недели', () => {
  assert.strictEqual(K.backdateAt('2026-11-18', NOW, '2026-11-14T11:00:00+04:00'), '2026-11-18T21:40:00+04:00');
  assert.strictEqual(K.backdateAt('2026-11-18', '2026-11-20T10:00:00+04:00', '2026-11-18T19:00:00+04:00'), '2026-11-18T19:00:01+04:00');
  assert.strictEqual(K.backdateAt('2026-11-17', NOW, '2026-11-18T19:00:00+04:00'), null);
  assert.strictEqual(K.backdateAt('2026-11-20', NOW, null), null);   // сегодня — обычное время
  assert.strictEqual(K.backdateAt('2026-11-21', NOW, null), null);   // будущее — нельзя
  for (let hh = 0; hh < 24; hh++) {
    const now = '2026-11-20T' + String(hh).padStart(2, '0') + ':30:00+04:00';
    const at = K.backdateAt('2026-11-18', now, '2026-11-18T12:15:00+04:00');
    assert.ok(at && Date.parse(at) > Date.parse('2026-11-18T12:15:00+04:00') && at.slice(0, 10) === '2026-11-18', now + ' → ' + at);
  }
});

test('Фишка за среду учитывается в среде, дневной лимит — по среде', () => {
  list0 = base();
  const list = [...list0, ev('chip', '2026-11-18T18:00:00+04:00', { habitId: 'quest' })];
  list0 = list;
  const late = back('chip', '2026-11-18', { habitId: 'quest', n: 1 });
  const st = K.replay(list);
  const warn = K.checkChip(st, { habitId: 'quest', n: 1, at: late.at, backdated: true });
  assert.ok(warn.some(w => w.includes('в этот день уже 1 из 1')), warn.join(' | '));
  const tue = back('chip', '2026-11-17', { habitId: 'quest', n: 1 });
  assert.deepStrictEqual(K.checkChip(st, { habitId: 'quest', n: 1, at: tue.at, backdated: true }), []);
  const s = K.replay([...list, late, tue]);
  const sum = K.weekChipSummary(s, null, '2026-11-20');
  assert.strictEqual(sum.regular - sum.dayChips, 2);   // среда: 1 (вторая срезана лимитом), вторник: 1
  assert.strictEqual(sum.cutDaily, 1);
  assert.deepStrictEqual(s.week.chips.filter(c => c.at.startsWith('2026-11-18')).length, 2);
  assert.strictEqual(s.warnings.length, 0);
});

test('Промах и итог дня задним числом — в свой день', () => {
  list0 = base();
  const m1 = back('miss', '2026-11-17', { habitId: 'tapki' });
  const m2 = back('miss', '2026-11-17', { habitId: 'tapki' }, '2026-11-20T21:41:00+04:00');
  const m3 = back('miss', '2026-11-17', { habitId: 'tapki' }, '2026-11-20T21:42:00+04:00');
  const man = back('chip', '2026-11-18', { habitId: 'tapki', n: 1, evening: true, day: '2026-11-18' });
  const s = K.replay([...list0, m1, m2, m3, man]);
  const r = K.dayHabitResults(s, '2026-11-20');
  const by = d => r.find(x => x.day === d);
  assert.strictEqual(by('2026-11-17').misses, 3); assert.strictEqual(by('2026-11-17').n, 0);
  assert.strictEqual(by('2026-11-18').n, 1); assert.strictEqual(by('2026-11-18').auto, false);
  assert.strictEqual(by('2026-11-16').n, 2);
});

test('Запись не может уйти в уже закрытую неделю', () => {
  list0 = base();
  const week = [...list0, ev('chip', '2026-11-18T18:00:00+04:00', { habitId: 'meal' }), ev('session', '2026-11-21T11:00:00+04:00', {})];
  const before = K.replay(week);
  // телефон без интернета не знал об итогах в субботу и записал за четверг уже после них
  const lost = ev('chip', '2026-11-19T12:30:00+04:00', { habitId: 'meal', n: 1, backdated: true, recordedAt: '2026-11-21T12:30:00+04:00' });
  const miss = ev('miss', '2026-11-19T12:31:00+04:00', { habitId: 'tapki', backdated: true, recordedAt: '2026-11-21T12:31:00+04:00' });
  const after = K.replay([...week, lost, miss]);
  assert.deepStrictEqual(after.sessions[1].income, before.sessions[1].income);
  assert.deepStrictEqual(after.sessions.map(x => x.after), before.sessions.map(x => x.after));
  assert.strictEqual(after.week.chips.length, 0);
  assert.strictEqual(after.warnings.filter(w => w.includes('закрытую неделю')).length, 2);
  assert.ok(after.check.ok);
  // а записанная до итогов (recordedAt раньше них) — честно учитывается в своей неделе
  const ok = ev('chip', '2026-11-19T12:30:00+04:00', { habitId: 'meal', n: 1, backdated: true, recordedAt: '2026-11-20T12:30:00+04:00' });
  assert.strictEqual(K.replay([...week, ok]).sessions[1].income.chipSummary.regular, before.sessions[1].income.chipSummary.regular + 1);
});

console.log(results.join('\n'));
console.log('\n' + results.filter(r => r.startsWith('✓')).length + ' из ' + results.length + ' проверок «задним числом» пройдено');
