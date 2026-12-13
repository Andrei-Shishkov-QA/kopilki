// Движок: фишки недели — лимиты, дневные привычки с солнышками, предупреждения.
import { addDays, bonusLimit, dayKey } from './config.js';
import { countOf, fineStep, fixEarned, onDay } from './scoring.js';
import { inRange, weekForDay } from './weeks.js';

/**
 * Итоги дневных привычек за прошедшие дни недели: с первого дня недели до дня before (не включая).
 * Счёт «за исправление» (scoring.js). Ручной итог дня важнее автоматического.
 */
export function dayHabitResults(state, before) {
  const out = [];
  if (!before) return out;
  // с какого дня ещё не подведены дневные привычки (после итогов); до первых итогов — с начала привычки
  const start = state.dayScanFrom || (state.lastSessionAt ? dayKey(state.lastSessionAt) : null);
  for (const h of Object.values(state.habits)) {
    if (!h || h.mode !== 'day' || h.status !== 'active' || !h.activeSince) continue;
    let d = start && start > h.activeSince ? start : h.activeSince;
    for (let i = 0; d < before && i < 62; i++, d = addDays(d, 1)) {
      const key = h.id + '|' + d;
      const misses = state.dayMisses[key] || 0;
      const manual = state.dayManual[key];
      if (!onDay(h, d) && manual == null) continue;   // не его день: сам собой итог не начисляется, ручной — да
      const auto = fixEarned(h, misses);   // «за исправление» (старые солнышки — с мотивацией)
      out.push({ habitId: h.id, day: d, misses, n: manual != null ? manual : auto, auto: manual == null });
    }
  }
  return out;
}

/**
 * Сколько фишек засчитывается за неделю с учётом лимитов. today — до какого дня считать дневные привычки.
 * range ({ from, to }) — календарная неделя: только фишки и дни этой недели. Без range — все неподведённые (как раньше).
 */
export function weekChipSummary(state, week, today, range) {
  const w = week || state.week;
  let chips = w.chips, dayRes = dayHabitResults(state, today || null);
  if (range) { chips = chips.filter(c => inRange(dayKey(c.at), range)); dayRes = dayRes.filter(r => inRange(r.day, range)); }
  return summarize(state, chips, dayRes, w.fixes || []);
}

/** Подсчёт по готовому списку фишек и итогов дней (порядок фишек — по времени: важно для лесенки и дневных лимитов). */
export function summarize(state, chipList, dayRes, fixes) {
  const cfg = state.config;
  const chips = chipList.slice().sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : (a._seq || 0) - (b._seq || 0)));
  const perHabitWeek = new Map();
  // дневные лимиты привычек
  const perHabitDay = new Map();
  let regular = 0, bonus = 0, recorded = 0, cutDaily = 0;
  const fineDone = new Map();   // тонкая настройка: сколько раз уже сделано в этот день
  for (const c of chips) {
    let n = c.n != null ? c.n : 1;
    const hh = !c.bonus && state.habits[c.habitId];
    if (hh && countOf(hh) === 'fine') {   // k-й раз за день стоит по лесенке, а не по записанному n
      const fk = c.habitId + '|' + dayKey(c.at), k = fineDone.get(fk) || 0;
      fineDone.set(fk, k + 1);
      n = fineStep(hh, k);
    }
    recorded += n;
    if (c.bonus) { bonus += n; continue; }
    const h = state.habits[c.habitId];
    const max = h && h.dailyMax ? h.dailyMax : Infinity;
    const key = c.habitId + '|' + dayKey(c.at);
    const used = perHabitDay.get(key) || 0;
    let ok = Math.max(0, Math.min(n, max - used));
    const wmax = h && h.weeklyMax ? h.weeklyMax : Infinity;
    const wused = perHabitWeek.get(c.habitId) || 0;
    ok = Math.max(0, Math.min(ok, wmax - wused));
    perHabitWeek.set(c.habitId, wused + ok);
    perHabitDay.set(key, used + ok);
    regular += ok;
    cutDaily += n - ok;
  }
  const dayChips = dayRes.reduce((s, r) => s + r.n, 0);
  recorded += dayChips;
  regular += dayChips;
  const bLim = bonusLimit(cfg);
  const bonusOk = Math.min(bonus, bLim);
  const fix = (fixes || []).reduce((s, f) => s + (Number(f.delta) || 0), 0);   // поправки за прошлые недели (этап 6)
  const sum = Math.max(0, regular + bonusOk + fix);
  const total = Math.min(sum, cfg.weeklyChipLimit);
  return {
    recorded,
    dayChips,
    dayResults: dayRes,
    regular,
    bonus: bonusOk,
    cutDaily,
    cutBonus: bonus - bonusOk,
    fix,
    cutWeekly: sum - total,
    overflow: sum - total,        // сверх лимита недели: каждая — за полцены, сразу в банк
    atMax: total >= cfg.weeklyChipLimit,
    payable: total,
    leftThisWeek: cfg.weeklyChipLimit - total,
    bonusLeft: bLim === Infinity ? null : bLim - bonusOk,   // null — без лимита
  };
}

/** Проверить фишку перед записью: вернёт список предупреждений (пусто — всё в порядке). */
export function checkChip(state, chip) {
  const warn = [];
  const range = chip.at ? weekForDay(state, dayKey(chip.at)) : null;   // календарная неделя фишки
  const s = weekChipSummary(state, null, chip.at ? dayKey(chip.at) : null, range);
  const wk = range ? state.week.chips.filter(c => inRange(dayKey(c.at), range)) : state.week.chips;
  const n = chip.n != null ? chip.n : 1;
  if (s.payable + n > state.config.weeklyChipLimit) warn.push('Максимум недели уже набран (' + state.config.weeklyChipLimit + '). Эта фишка — за полцены, сразу в банк.');
  const bLim = bonusLimit(state.config);
  if (chip.bonus && s.bonus + n > bLim) warn.push('Лимит бонусных — ' + bLim + ' в неделю, уже ' + s.bonus + '. Лишние не засчитаются. Убрать лимит: «Настройки → Фишки», поле пустое.');
  if (!chip.bonus) {
    const h = state.habits[chip.habitId];
    if (!h) warn.push('Нет такой привычки.');
    else {
      if (h.status !== 'active') warn.push('Привычка «' + h.name + '» сейчас не активна.');
      const today = dayKey(chip.at);
      const used = wk.filter(c => !c.bonus && c.habitId === chip.habitId && dayKey(c.at) === today).reduce((x, c) => x + (c.n != null ? c.n : 1), 0);
      if (h.dailyMax && used + n > h.dailyMax) warn.push('За «' + h.name + '» ' + (chip.backdated ? 'в этот день' : 'сегодня') + ' уже ' + used + ' из ' + h.dailyMax + '.');
      if (h.weeklyMax) {
        const wn = wk.filter(c => !c.bonus && c.habitId === chip.habitId).reduce((x, c) => x + (c.n != null ? c.n : 1), 0);
        if (wn + n > h.weeklyMax) warn.push('За «' + h.name + '» на этой неделе уже ' + wn + ' из ' + h.weeklyMax + ' фишек.');
      }
      // защита от двойного нажатия: та же привычка меньше 2 минут назад
      const near = state.week.chips.some(c => c.habitId === chip.habitId && Math.abs(new Date(chip.at) - new Date(c.at)) < 2 * 60 * 1000);
      if (near) warn.push('Фишка за «' + h.name + '» уже была отмечена только что. Не двойное ли нажатие?');
    }
  }
  return warn;
}

/** Вечерний расчёт фишек «от обратного» по числу промахов за день. */
export function eveningChips(habit, misses) {
  const th = (habit && habit.thresholds) || [];
  const sorted = th.slice().sort((a, b) => a.maxMisses - b.maxMisses);
  for (const t of sorted) if (misses <= t.maxMisses) return t.chips;
  return 0;
}

export function missesOn(state, habitId, day) {
  return state.week.misses.filter(m => m.habitId === habitId && dayKey(m.at) === day).length;
}
