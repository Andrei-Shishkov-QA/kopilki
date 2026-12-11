// Движок: способы счёта задания (Задания 2.0, этап 3). Поле привычки count:
//  'simple' — 1 выполнение = 1 жетон (dailyMax — сколько раз в день);
//  'fine'   — тонкая настройка: lad — лесенка «сколько всего жетонов за день после k-го раза» (до 5 столбиков);
//  'fix'    — за исправление: утром start жетонов, промах гасит огонёк; погасли per огоньков — гаснет жетон
//             (с мотивацией motiv — сразу все). Старые «солнышки» = fix с мотивацией: start = dayPrice, per = солнышек.
// Нет поля count — как раньше: mode 'day' → fix с мотивацией, иначе simple. Каждый день счёт с нуля.
import { daySuns } from './config.js';

export function countOf(h) {
  if (h && (h.count === 'simple' || h.count === 'fine' || h.count === 'fix')) return h.count;
  return h && h.mode === 'day' ? 'fix' : 'simple';
}

/** Лесенка тонкой настройки: неубывающая, 1–5 столбиков, жетонов 0–5. */
export function ladderOf(h) {
  const raw = Array.isArray(h && h.lad) ? h.lad.slice(0, 5).map(x => Math.max(0, Math.min(5, Math.round(Number(x) || 0)))) : [];
  const out = [];
  for (const x of raw) out.push(Math.max(x, out.length ? out[out.length - 1] : 0));
  return out.length ? out : [1];
}

/** Сколько жетонов добавляет k-е выполнение за день (k с 0) у тонкой настройки. */
export function fineStep(h, k) {
  const lad = ladderOf(h);
  if (k >= lad.length) return 0;
  return lad[k] - (k ? lad[k - 1] : 0);
}

export function fixParams(h) {
  return {
    start: Math.max(1, h.start || h.dayPrice || 2),
    per: Math.max(1, h.per || daySuns(h)),
    motiv: h.count === 'fix' ? !!h.motiv : true,
  };
}

/** Жетонов за день у «за исправление» после misses промахов. */
export function fixEarned(h, misses) {
  const { start, per, motiv } = fixParams(h);
  if (motiv) return misses < per ? start : 0;
  return Math.max(0, start - Math.floor(misses / per));
}

/**
 * Дни задания (этап 4): days — 7 флагов Пн…Вс. Нет поля — по старому weekdaysOnly (пн–пт) или все дни.
 * В свои дни задание наверху окна фишек; в другие — «Не по расписанию», но записать можно (начисление фактическое).
 */
export function daysOf(h) {
  if (h && Array.isArray(h.days) && h.days.length === 7 && h.days.some(Boolean)) return h.days.map(x => (x ? 1 : 0));
  return h && h.weekdaysOnly ? [1, 1, 1, 1, 1, 0, 0] : [1, 1, 1, 1, 1, 1, 1];
}
export function onDay(h, day) { return !!daysOf(h)[(new Date(day + 'T12:00:00Z').getUTCDay() + 6) % 7]; }
/** Сколько своих дней в неделе. */
export function daysCount(h) { return daysOf(h).reduce((s, x) => s + x, 0); }
