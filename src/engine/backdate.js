// Движок: записи «задним числом» — фишка, промах или итог дня за прошлый день текущей недели.
// Такая запись получает at выбранного дня и новые поля: backdated: true, recordedAt — когда записали на самом деле.
// Закрытая итогами неделя не меняется никогда: at всегда позже последних итогов.
import { addDays, dayKey } from './config.js';
import { isoAt, offsetOf } from './clock.js';
import { weekOf } from './weeks.js';

export const DAY_NAMES = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'];
export const DAY_ACC = ['понедельник', 'вторник', 'среду', 'четверг', 'пятницу', 'субботу', 'воскресенье'];   // «Записываете за …»

/** Номер дня недели: 0 — понедельник … 6 — воскресенье. */
export function weekdayNo(day) { return (new Date(day + 'T12:00:00Z').getUTCDay() + 6) % 7; }

/** Дни календарной недели, в которую входит today (с дня начала недели из настроек; по умолчанию Пн…Вс). */
export function weekDays(today, cfg) {
  const from = weekOf(cfg, today).from;
  return Array.from({ length: 7 }, (_, i) => addDays(from, i));
}

/**
 * Время записи за прошлый день day: тот день + нынешнее время суток (из nowIso, с его поясом).
 * Если это раньше последних итогов — через секунду после них. Не помещается в день — null.
 * Для сегодня и будущих дней — null (сегодня пишется обычным временем).
 */
export function backdateAt(day, nowIso, lastSessionAt) {
  const today = dayKey(nowIso);
  if (!day || day >= today) return null;
  let at = day + String(nowIso).slice(10);
  if (lastSessionAt && Date.parse(at) <= Date.parse(lastSessionAt)) {
    at = isoAt(Date.parse(lastSessionAt) + 1000, offsetOf(nowIso));
    if (!at || dayKey(at) !== day) return null;
  }
  return at;
}

/** Дни недели для окна фишек: { day, today, future, closed }. closed — до последних итогов, нажать нельзя. */
export function weekDayStates(nowIso, lastSessionAt, cfg) {
  const today = dayKey(nowIso);
  return weekDays(today, cfg).map(day => ({
    day,
    today: day === today,
    future: day > today,
    closed: day < today && !backdateAt(day, nowIso, lastSessionAt),
  }));
}

/**
 * Записи задним числом, которые всё же оказались раньше итогов недели (например, телефон без интернета
 * не знал о свежих итогах): между at и recordedAt есть итоги. Такие записи не учитываются.
 */
export function lateBackdated(list) {
  // только старые итоги (без календарной недели): с календарными поздняя запись идёт в «дозаработано»
  const sessions = list.filter(e => e.type === 'session' && !e.week).map(e => Date.parse(e.at));
  const late = new Set();
  for (const e of list) {
    if (!e.backdated || !e.recordedAt) continue;
    const a = Date.parse(e.at), r = Date.parse(e.recordedAt);
    if (sessions.some(s => s >= a && s <= r)) late.add(e.id);
  }
  return late;
}
