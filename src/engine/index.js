// Движок «Копилок»: журнал событий → состояние. Только чистые расчёты, без браузера.
// Работает и в браузере, и в Node (тесты). Все суммы — целые драмы.
export { DEFAULT_CONFIG, JAR_NAMES, FUTURE_GOAL, weekProportion, splitAmount, coins, coinList, coinsText, isHoliday, bonusPct, daySuns, addDays, dayKey, bonusLimit } from './config.js';
export { effectiveEvents } from './journal.js';
export { quotePurchase, bankTotal, bankAvailable, jarTotal, snapshot } from './state.js';
export { weekChipSummary, checkChip, eveningChips, missesOn, dayHabitResults } from './chips.js';
export { DAY_NAMES, DAY_ACC, weekdayNo, weekDays, backdateAt, weekDayStates, lateBackdated } from './backdate.js';
export { taskTimes, dayCard } from './cards.js';
export { countOf, ladderOf, fineStep, fixParams, fixEarned, daysOf, onDay, daysCount } from './scoring.js';
export { inClosedWeek, pastFixDelta, PASTFIX_TYPES } from './pastfix.js';
export { applyEvent } from './events.js';
export { replay, conservation } from './replay.js';
export { canBuyNow, patienceForecast, weeksToSave, expectedCash, habitProgress } from './forecast.js';
export { CLOCK_LIMIT_MS, clockSkew, offsetOf, usualOffset, offsetMinutes, isoAt } from './clock.js';
export { DEFAULT_FAMILY, nameForms, family, activePeople, personName, money } from './family.js';
export { jarOn, jarsOn, jarName, sessionJars, pickProportion, splitKeys } from './jars.js';
export { weekStartNo, weekOf, daysOf as weekDayList, closedThrough, nextWeek, openWeeks, currentWeek, weekForDay, inRange, weekLabel } from './weeks.js';
export { sessionWeek } from './weekclose.js';
