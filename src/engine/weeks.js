// Движок: календарные недели (с 14.12.2026).
// Неделя — календарная, начало в настройках: config.weekStart = 1 (понедельник, по умолчанию) или 0 (воскресенье).
// Фишки и солнышки относятся к неделе по своей дате. Итоги (запись session с полем week: { from, to })
// закрывают конкретную неделю; закрыть её можно в любой день. Фишки, записанные за уже закрытую неделю,
// доплачиваются в следующих итогах строкой «дозаработано» — с учётом лимита той недели.
// Старые итоги (без поля week) закрывали всё «до момента закрытия» — они считаются как раньше.
import { addDays, dayKey } from './config.js';

/** День начала недели: 1 — понедельник, 0 — воскресенье. */
export function weekStartNo(cfg) { return cfg && Number(cfg.weekStart) === 0 ? 0 : 1; }

/** Номер дня недели по-JS: 0 — воскресенье … 6 — суббота. */
function jsDay(day) { return new Date(day + 'T12:00:00Z').getUTCDay(); }

/** Календарная неделя, в которую входит day: { from, to }. */
export function weekOf(cfg, day) {
  const from = addDays(day, -((jsDay(day) - weekStartNo(cfg) + 7) % 7));
  return { from, to: addDays(from, 6) };
}

/** Дни недели по порядку. */
export function daysOf(range) {
  const out = [];
  for (let d = range.from; d <= range.to && out.length < 14; d = addDays(d, 1)) out.push(d);
  return out;
}

/** По какой день закрыты итоги: из последних календарных итогов или дата старых итогов. null — итогов не было. */
export function closedThrough(state) {
  return state.closedThrough || (state.lastSessionAt ? dayKey(state.lastSessionAt) : null);
}

/**
 * Следующая неделя к закрытию: начинается на другой день после закрытой.
 * Конец — конец календарной недели. Если так выходит меньше 4 дней (переход со старых итогов
 * или смена дня начала недели), неделя удлиняется до конца следующей (до 10 дней).
 * До первых итогов — календарная неделя дня начала (setup) или сегодняшняя.
 */
export function nextWeek(state, today) {
  const ct = closedThrough(state);
  const start = ct ? addDays(ct, 1) : weekOf(state.config, state.week.startedAt ? dayKey(state.week.startedAt) : today).from;
  let to = weekOf(state.config, start).to;
  if (daysOf({ from: start, to }).length < 4) to = addDays(to, 7);
  return { from: start, to };
}

/** Незакрытые недели, которые уже начались (по порядку; первая — та, что закрывать сейчас). */
export function openWeeks(state, today) {
  const out = [];
  let w = nextWeek(state, today);
  for (let i = 0; i < 60 && w.from <= today; i++) {
    out.push(w);
    const from = addDays(w.to, 1);
    w = { from, to: weekOf(state.config, from).to };
  }
  return out;
}

/** Неделя, которую сейчас показывать: незакрытая неделя с сегодняшним днём (или ближайшая следующая). */
export function currentWeek(state, today) {
  const list = openWeeks(state, today);
  const w = list.find(x => x.from <= today && today <= x.to);
  if (w) return w;
  if (list.length) return list[list.length - 1];
  return nextWeek(state, today);   // эта неделя уже закрыта досрочно — показываем следующую
}

/** Незакрытая неделя, в которую входит day (если day в закрытой — её календарная неделя). */
export function weekForDay(state, day) {
  return openWeeks(state, day).find(x => inRange(day, x)) || weekOf(state.config, day);
}

export function inRange(day, range) { return !!range && day >= range.from && day <= range.to; }

/** Короткая подпись недели: «7–13 дек.» */
export function weekLabel(range) {
  const f = d => new Date(d + 'T12:00:00Z').toLocaleDateString('ru-RU', { day: 'numeric', month: 'short', timeZone: 'UTC' });
  const a = f(range.from), b = f(range.to);
  return range.from.slice(5, 7) === range.to.slice(5, 7) ? a.replace(/\s.*$/, '') + '–' + b : a + ' – ' + b;
}
