// Вопросы к состоянию: неделя, фишки за сегодня, привычки, ожидающие записи.
import { K, S, state } from './core.js';
import { h } from './dom.js';
import { FROM } from './labels.js';

/** Неделя на экране — календарная (с дня начала из настроек), ещё не закрытая итогами. */
export function weekRange() {
  const today = dayNow();
  const w = K.currentWeek(state, today);
  const days = K.weekDayList(w);
  const dayNo = Math.max(0, Math.floor((new Date(today + 'T12:00:00') - new Date(w.from + 'T12:00:00')) / 86400000) + 1);
  return { start: w.from, from: w.from, to: w.to, days, dayNo, end: w.to };
}

/** Неделя, которую закрывать сейчас (самая ранняя незакрытая, уже начавшаяся). null — закрывать нечего. */
export function closeWeek() { return K.openWeeks(state, dayNow())[0] || null; }

/** Прошлая неделя закончилась, а итогов ещё нет. */
export function weekOverdue() { const w = closeWeek(); return !!(w && w.to < dayNow()); }

/** Пора подводить итоги: последние два дня недели или неделя уже закончилась. */
export function sessionDue() {
  const w = closeWeek();
  return !!(w && dayNow() >= K.addDays(w.to, -1));
}

/** Фишки недели на экране (до сегодняшнего дня). */
export function weekSum() { return K.weekChipSummary(state, null, dayNow(), weekRange()); }

/** Фишки недели, которую закрываем: дни — до конца недели или до сегодня. */
export function closeSum(w) {
  const today = dayNow(), next = K.addDays(w.to, 1);
  return K.weekChipSummary(state, null, next < today ? next : today, w);
}

export function dayNow() { return S.localIso().slice(0, 10); }

export function habitList() { return Object.values(state.habits).filter(h => h && h.id).sort((a, b) => (a.order != null ? a.order : 999) - (b.order != null ? b.order : 999) || String(a.name).localeCompare(b.name)); }

export function activeHabits() { return habitList().filter(h => h.status === 'active'); }

export function live(e) { return !state.voided.includes(e.id); }

export function chipsToday(habitId) { const d = dayNow(); return state.week.chips.filter(c => !c.bonus && c.habitId === habitId && String(c.at).slice(0, 10) === d).reduce((n, c) => n + (c.n != null ? c.n : 1), 0); }

export function stripHabit(hb) { const { history, note, noteHistory, ...rest } = hb; return rest; }

export function pendingIncomes() { return state.week.incomes; }

export function pendingSpends() { return state.week.spends; }

export function pendingRequests() { return state.bank.requests.filter(q => q.status === 'pending'); }

export function slotName(id) { const s = state.goals.slots.find(x => x.id === id); return s ? s.name : ''; }

export function spendLabel(e) {
  if (e.from === 'goals') return e.kind === 'goal' ? 'из целей' + (e.slotId ? ': ' + slotName(e.slotId) : '') : 'из целей, не на цель';
  return 'из «' + (FROM[e.from] || e.from) + '»';
}
