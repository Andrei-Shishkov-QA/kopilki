// Движок: карточка задания в окне «Фишки» за один день — иконки выполнений, жетоны, история.
import { dayKey, daySuns } from './config.js';

/** Сколько раз в день можно выполнить задание «за каждый раз» (null — без дневного лимита). */
export function taskTimes(h) {
  const price = h.price || 1;
  return h.dailyMax ? Math.max(1, Math.floor(h.dailyMax / price)) : null;
}

/**
 * Что показать на карточке задания h за день day.
 * times: { kind:'times', icons, done, tokens, earned, history }
 * day:   { kind:'day', icons (солнышки), lit, tokens, earned, manual, history }
 * history — записи дня по времени: { id, at, what: 'done' | 'miss' | 'manual', n }.
 */
export function dayCard(state, h, day) {
  const w = state.week;
  const on = list => (list || []).filter(x => x.habitId === h.id && dayKey(x.at) === day);
  const byTime = list => list.sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : 0));
  if (h.mode === 'day') {
    const key = h.id + '|' + day;
    const suns = daySuns(h), price = h.dayPrice || 2;
    const lit = Math.max(0, suns - (state.dayMisses[key] || 0));
    const manual = state.dayManual[key];
    const history = byTime([
      ...on(w.misses).map(e => ({ id: e.id, at: e.at, what: 'miss' })),
      ...(w.evenings || []).filter(e => e.habitId === h.id && (e.day || dayKey(e.at)) === day).map(e => ({ id: e.id, at: e.at, what: 'manual', n: e.n != null ? e.n : 0 })),
    ]);
    return { kind: 'day', icons: suns, lit, tokens: price, earned: manual != null ? manual : (lit > 0 ? price : 0), manual: manual != null ? manual : null, history };
  }
  const price = h.price || 1;
  const chips = on(w.chips).filter(c => !c.bonus);
  const done = chips.length;
  const earnedAll = chips.reduce((s, c) => s + (c.n != null ? c.n : 1), 0);
  const times = taskTimes(h);
  const icons = times ? Math.max(times, done) : done + 1;
  const earned = h.dailyMax ? Math.min(earnedAll, h.dailyMax) : earnedAll;
  const tokens = h.dailyMax ? h.dailyMax : earned + price;
  const history = byTime(chips.map(c => ({ id: c.id, at: c.at, what: 'done', n: c.n != null ? c.n : 1 })));
  return { kind: 'times', icons, done, tokens, earned, history };
}
