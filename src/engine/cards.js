// Движок: карточка задания в окне «Фишки» за один день — иконки выполнений, жетоны, история.
import { dayKey } from './config.js';
import { countOf, fineStep, fixEarned, fixParams, ladderOf } from './scoring.js';

/** Сколько раз в день можно выполнить задание «за каждый раз» (null — без дневного лимита). */
export function taskTimes(h) {
  const price = h.price || 1;
  return h.dailyMax ? Math.max(1, Math.floor(h.dailyMax / price)) : null;
}

/**
 * Что показать на карточке задания h за день day.
 * simple / fine: { kind, icons, done, tokens, earned, next (жетонов за следующий раз), history }
 * fix:           { kind:'fix', per, misses, dimmed (бледных огоньков), out (жетонов не осталось), tokens, earned, manual, history }
 * history — записи дня по времени: { id, at, what: 'done' | 'miss' | 'manual', n }.
 */
export function dayCard(state, h, day) {
  const w = state.week;
  const on = list => (list || []).filter(x => x.habitId === h.id && dayKey(x.at) === day);
  const byTime = list => list.sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : 0));
  const kind = countOf(h);
  if (kind === 'fix') {
    const key = h.id + '|' + day;
    const { start, per } = fixParams(h);
    const misses = state.dayMisses[key] || 0;
    const auto = fixEarned(h, misses), manual = state.dayManual[key];
    const history = byTime([
      ...on(w.misses).map(e => ({ id: e.id, at: e.at, what: 'miss' })),
      ...(w.evenings || []).filter(e => e.habitId === h.id && (e.day || dayKey(e.at)) === day).map(e => ({ id: e.id, at: e.at, what: 'manual', n: e.n != null ? e.n : 0 })),
    ]);
    const out = auto === 0;
    return { kind, per, misses, dimmed: out ? per : misses % per, out, tokens: start, earned: manual != null ? manual : auto, manual: manual != null ? manual : null, history };
  }
  const chips = on(w.chips).filter(c => !c.bonus);
  const done = chips.length;
  const history = byTime(chips.map(c => ({ id: c.id, at: c.at, what: 'done', n: c.n != null ? c.n : 1 })));
  if (kind === 'fine') {
    const lad = ladderOf(h);
    return { kind, icons: Math.max(lad.length, done), done, tokens: lad[lad.length - 1], earned: done ? lad[Math.min(done, lad.length) - 1] : 0, next: fineStep(h, done), history };
  }
  const price = h.price || 1;
  const earnedAll = chips.reduce((s, c) => s + (c.n != null ? c.n : 1), 0);
  const times = taskTimes(h);
  const earned = h.dailyMax ? Math.min(earnedAll, h.dailyMax) : earnedAll;
  return { kind, icons: times ? Math.max(times, done) : done + 1, done, tokens: h.dailyMax ? h.dailyMax : earned + price, earned, next: price, history };
}
