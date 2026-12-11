// Движок: стереть запись прошлой (уже подведённой) недели — этап 6.
// Старая неделя не пересчитывается: запись остаётся в ней как была. В текущую неделю идёт поправка pastfix
// { target, delta, reason } — сколько жетонов эта запись дала (или отняла) на тех итогах, с обратным знаком.
// delta считается один раз, при записи, и хранится: потом ничто её не меняет.
import { replay } from './replay.js';

/** Запись уже в подведённой неделе? (её неделя закрыта итогами) */
export function inClosedWeek(state, e) {
  return !!(e && state.lastSessionAt && Date.parse(e.at) <= Date.parse(state.lastSessionAt));
}

/** Какие записи прошлых недель можно стереть поправкой: фишки, бонусы, промахи, итоги дня. */
export const PASTFIX_TYPES = ['chip', 'miss'];

/**
 * Поправка в жетонах за то, чтобы стереть запись target из подведённой недели:
 * сколько жетонов получилось бы на тех итогах без неё минус сколько получилось с ней.
 * null — запись не найдена, не из закрытой недели или не того вида.
 */
export function pastFixDelta(events, targetId) {
  const st = replay(events);
  const t = events.find(e => e.id === targetId);
  if (!t || !PASTFIX_TYPES.includes(t.type) || !inClosedWeek(st, t) || st.voided.includes(targetId) || st.pastFixed[targetId]) return null;
  const tok = s => { const r = s.sessions.find(x => Date.parse(x.at) >= Date.parse(t.at)); const c = r && r.income && r.income.chipSummary; return c ? c.payable + (c.overflow || 0) : 0; };
  const maxSeq = events.reduce((m, e) => Math.max(m, e.seq || 0), 0);
  const without = replay([...events, { id: '__probe', seq: maxSeq + 1, type: 'void', target: targetId, at: t.at, by: '' }]);
  return tok(without) - tok(st);
}
