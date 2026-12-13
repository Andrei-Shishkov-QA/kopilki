// Движок: стереть запись прошлой (уже подведённой) недели — этап 6.
// Старая неделя не пересчитывается: запись остаётся в ней как была. В текущую неделю идёт поправка pastfix
// { target, delta, reason } — сколько жетонов эта запись дала (или отняла) на тех итогах, с обратным знаком.
// delta считается один раз, при записи, и хранится: потом ничто её не меняет.
import { replay } from './replay.js';
import { dayKey } from './config.js';

/**
 * Запись уже оплачена итогами? Фишка — если вошла в какие-то итоги (в том числе как «дозаработано»);
 * промах и итог дня — если их день уже подведён. Фишка за закрытую неделю, ещё не оплаченная, — не закрыта: её можно просто отменить.
 */
export function inClosedWeek(state, e) {
  if (!e) return false;
  if (e.type === 'miss' || (e.type === 'chip' && e.evening)) { const d = e.day || dayKey(e.at); return !!(state.dayScanFrom && d < state.dayScanFrom); }
  if (e.type === 'chip') return (state.weekAcc || []).some(a => a.chips.some(c => c.id === e.id));
  return !!(state.lastSessionAt && Date.parse(e.at) <= Date.parse(state.lastSessionAt));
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
  // сколько жетонов оплачено всеми итогами (с «дозаработано»): разница с записью и без неё
  const tok = s => s.sessions.reduce((n, r) => { const c = r.income && r.income.chipSummary; const l = (r.income && r.income.late) || {}; return n + (c ? c.payable + (c.overflow || 0) : 0) + (l.chips || 0) + (l.over || 0); }, 0);
  const maxSeq = events.reduce((m, e) => Math.max(m, e.seq || 0), 0);
  const without = replay([...events, { id: '__probe', seq: maxSeq + 1, type: 'void', target: targetId, at: t.at, by: '' }]);
  return tok(without) - tok(st);
}
