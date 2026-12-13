// Движок: какие фишки закрывают эти итоги — по календарной неделе (поле week) или по-старому (всё до момента итогов).
// Фишки за уже закрытые недели («дозаработано») доплачиваются здесь с учётом лимитов своей недели.
import { addDays, dayKey } from './config.js';
import { dayHabitResults, summarize, weekChipSummary } from './chips.js';
import { closedThrough, inRange } from './weeks.js';

/** Неделя из записи итогов: { from, to } или null (старые итоги). */
export function sessionWeek(ev) {
  const w = ev && ev.week;
  return w && /^\d{4}-\d\d-\d\d$/.test(w.from) && /^\d{4}-\d\d-\d\d$/.test(w.to) && w.from <= w.to ? { from: w.from, to: w.to } : null;
}

/** Эту неделю уже закрыли (второй телефон, повторное нажатие)? */
export function alreadyClosed(state, W) {
  const ct = closedThrough(state);
  return !!(W && ct && W.from <= ct);
}

/** Доплата за прошлые недели: добавить запоздавшие фишки к их неделе и посчитать разницу с тем, что уже оплачено. */
function payLate(state, chips, dayRes) {
  const out = { chips: 0, over: 0, weeks: [] };
  const owner = day => state.weekAcc.find(a => a.to >= day) || state.weekAcc[state.weekAcc.length - 1];
  const touched = new Set();
  for (const c of chips) { const o = owner(dayKey(c.at)); if (o) { o.chips.push(c); touched.add(o); } }
  for (const d of dayRes) { const o = owner(d.day); if (o) { o.dayRes.push(d); touched.add(o); } }
  for (const o of touched) {
    const ns = summarize(state, o.chips, o.dayRes, o.fixes);
    const dTok = Math.max(0, ns.payable - o.payable), dOver = Math.max(0, ns.overflow - o.overflow);
    o.payable = ns.payable; o.overflow = ns.overflow;
    if (dTok || dOver) out.weeks.push({ from: o.from, to: o.to, chips: dTok, over: dOver });
    out.chips += dTok; out.over += dOver;
  }
  return out;
}

/**
 * Фишки этих итогов. Возвращает { chipSum, late, finish }: finish() вызывается в самом конце итогов —
 * переносит в новую неделю то, что относится к ней (фишки, промахи, ручные итоги дней с датой позже закрытой недели).
 */
export function closeWeekChips(state, ev, W) {
  const w = state.week;
  if (!W) {   // старые итоги: всё неподведённое
    const chipSum = weekChipSummary(state, null, dayKey(ev.at));
    const prev = state.weekAcc[state.weekAcc.length - 1];
    state.weekAcc.push({ from: prev ? addDays(prev.to, 1) : null, to: dayKey(ev.at), chips: w.chips.slice(), dayRes: chipSum.dayResults.slice(), fixes: w.fixes.slice(), payable: chipSum.payable, overflow: chipSum.overflow });
    return { chipSum, late: null, finish: () => { state.dayScanFrom = dayKey(ev.at); state.closedThrough = dayKey(ev.at); return null; } };
  }
  const closing = dayKey(ev.at);
  const next = addDays(W.to, 1);
  const before = next < closing ? next : closing;   // дни до этого — уже прошли и относятся к закрытой или прошлым неделям
  const dayAll = dayHabitResults(state, before);
  const mine = w.chips.filter(c => inRange(dayKey(c.at), W));
  const myDays = dayAll.filter(x => inRange(x.day, W));
  const chipSum = summarize(state, mine, myDays, w.fixes);
  chipSum.dayResults = myDays;
  const late = payLate(state, w.chips.filter(c => dayKey(c.at) < W.from), dayAll.filter(x => x.day < W.from));
  state.weekAcc.push({ from: W.from, to: W.to, chips: mine.slice(), dayRes: myDays.slice(), fixes: w.fixes.slice(), payable: chipSum.payable, overflow: chipSum.overflow });
  const carry = {
    chips: w.chips.filter(c => dayKey(c.at) > W.to),
    misses: w.misses.filter(m => dayKey(m.at) >= before),
    evenings: w.evenings.filter(e => (e.day || dayKey(e.at)) >= before),
  };
  return { chipSum, late, finish: () => { state.dayScanFrom = before; state.closedThrough = W.to; return carry; } };
}
