// Окно «Фишки»: карточка задания на иконках — жетоны за день, иконки выполнений, отмена 10 с, история.
import { K, S, gx, state } from './core.js';
import { h, svgEl } from './dom.js';

// Иконки заданий: поле icon у привычки. Пока выбора нет — у всех иконка по умолчанию.
const ICONS = {
  check: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10"/><path d="M7.5 12.4l3 3 6-6.4"/></svg>',
};
export const taskIcon = hb => ICONS[hb && hb.icon] || ICONS.check;
const HISTORY_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12a8 8 0 1 0 2.4-5.7"/><path d="M4 4v4.5h4.5"/><path d="M12 8v4.5l3 2"/></svg>';
const lower = s => String(s || '').charAt(0).toLowerCase() + String(s || '').slice(1);
const hhmm = at => String(at).slice(11, 16);

function tokens(n, gold, cls) {
  return Array.from({ length: n }, (_, i) => h('i', { class: 'tok' + (i < gold ? ' on' : '') + (cls ? ' ' + cls : '') }));
}

/**
 * Карточка задания. c — общее окна: { sel, ui, put, act, draw, info }.
 * ui.ask = { id, what } — что спрашиваем; ui.hist — открытые истории; ui.recent — последнее действие (отмена 10 с).
 */
export function taskCard(c, hb) {
  const d = K.dayCard(state, hb, c.sel);
  const ui = c.ui, ask = ui.ask && ui.ask.id === hb.id ? ui.ask.what : null;
  const setAsk = what => { ui.ask = ask === what ? null : { id: hb.id, what }; c.draw(); };
  const isDay = d.kind === 'day';
  // иконки выполнений
  let icons;
  if (isDay) {
    icons = Array.from({ length: d.icons }, (_, i) => {
      const nextMiss = i === d.lit - 1, back = i === d.lit && d.history.some(x => x.what === 'miss');
      return h('button', { type: 'button', class: 'ticon sun' + (i < d.lit ? ' on' : '') + ((nextMiss && ask === 'miss') || (back && ask === 'sun') ? ' asked' : ''),
        disabled: nextMiss || back ? null : true,
        'aria-label': nextMiss ? 'Промах: погасить солнышко' : back ? 'Вернуть солнышко' : (i < d.lit ? 'Солнышко горит' : 'Солнышко погасло'),
        onclick: () => setAsk(nextMiss ? 'miss' : 'sun') });
    });
  } else {
    icons = Array.from({ length: d.icons }, (_, i) => {
      const next = i === d.done, last = i === d.done - 1;
      return h('button', { type: 'button', class: 'ticon' + (i < d.done ? ' on' : '') + ((next && ask === 'next') || (last && ask === 'undo') ? ' asked' : ''),
        disabled: next || last ? null : true,
        'aria-label': next ? 'Отметить выполнение' : last ? 'Убрать последний раз' : (i < d.done ? 'Выполнено' : 'Ещё не выполнено'),
        onclick: () => setAsk(next ? 'next' : 'undo') }, svgEl(taskIcon(hb)));
    });
  }
  return h('div', { class: 'tcard' + (ask ? ' open' : '') },
    h('div', { class: 'thead' },
      h('b', { class: 'tname' }, hb.name),
      isDay
        ? h('button', { type: 'button', class: 'ttokens', 'aria-label': 'Итог дня вручную: сейчас ' + d.earned + ' из ' + d.tokens, onclick: () => setAsk('manual') }, tokens(d.tokens, d.earned))
        : h('span', { class: 'ttokens', 'aria-label': 'Жетонов за день: ' + d.earned + ' из ' + d.tokens }, tokens(d.tokens, d.earned)),
      h('button', { type: 'button', class: 'tinfo', 'aria-label': 'Правила: ' + hb.name, onclick: () => c.info(hb) }, 'i')),
    h('div', { class: 'tdone' + (isDay ? ' suns-row' : '') }, icons),
    ask ? confirm(c, hb, d, ask) : null,
    foot(c, hb, d));
}

function confirm(c, hb, d, ask) {
  const no = h('button', { type: 'button', onclick: () => { c.ui.ask = null; c.draw(); } }, 'Нет');
  const yes = (fn) => h('button', { type: 'button', class: 'primary', onclick: fn }, 'Да');
  const lastOf = what => d.history.filter(x => x.what === what).slice(-1)[0];
  if (ask === 'manual') {
    const opts = Array.from({ length: d.tokens + 1 }, (_, n) => h('button', { type: 'button', class: 'tchoice' + (n === d.earned ? ' cur' : ''), 'aria-label': 'Итог дня ' + n + ' ф.',
      onclick: () => c.act('chip', { habitId: hb.id, n, evening: true, day: c.sel }, hb.id, 'Итог дня ' + n + ' ф.') },
      n ? tokens(n, n) : h('span', { class: 'small muted' }, '0')));
    return h('div', { class: 'cconfirm' }, h('p', { class: 'small' }, 'Итог дня вручную — сколько жетонов за день?'), h('div', { class: 'tchoices' }, opts), no);
  }
  let q, run, warn = [];
  if (ask === 'next') {
    const price = hb.price || 1;
    const at = c.sel !== S.localIso().slice(0, 10) ? K.backdateAt(c.sel, S.localIso(), state.lastSessionAt) : S.localIso();
    if (at) warn = K.checkChip(state, { habitId: hb.id, n: price, at, backdated: c.sel !== S.localIso().slice(0, 10) || null });
    q = gx('Сделал ', 'Сделала ') + lower(hb.name) + '?';
    run = () => c.act('chip', { habitId: hb.id, n: price }, hb.id, '+' + price + ' ф. Дайте жетон.');
  } else if (ask === 'undo') {
    const last = lastOf('done');
    q = 'Убрать последний раз?';
    run = () => last && c.act('void', { target: last.id, reason: 'убрано в окне фишек' }, hb.id, 'Убрано. Заберите жетон.');
  } else if (ask === 'miss') {
    q = 'Промах? Погасить солнышко?';
    run = () => c.act('miss', { habitId: hb.id }, hb.id, 'Солнышко погасло');
  } else {
    const last = lastOf('miss');
    q = 'Вернуть солнышко?';
    run = () => last && c.act('void', { target: last.id, reason: 'прокол убран' }, hb.id, 'Солнышко вернулось');
  }
  return h('div', { class: 'cconfirm' },
    warn.length ? h('div', { class: 'warnbox small' }, warn.map(w => h('p', {}, w))) : null,
    h('p', { class: 'tq' }, q),
    h('div', { class: 'row' }, no, yes(run)));
}

function foot(c, hb, d) {
  const ui = c.ui, r = ui.recent && ui.recent.habitId === hb.id ? ui.recent : null;
  const open = ui.hist.has(hb.id);
  const left = r ? Math.max(0, Math.ceil((r.until - Date.now()) / 1000)) : 0;
  const lineText = x => hhmm(x.at) + ' · ' + (x.what === 'done' ? gx('сделал', 'сделала') + (x.n !== (hb.price || 1) ? ' (' + x.n + ' ф.)' : '') : x.what === 'miss' ? 'промах' : 'итог дня ' + x.n + ' ф.');
  return [
    h('div', { class: 'tfoot' },
      r ? h('span', { class: 'trecent small' }, r.label + ' · ',
        h('button', { type: 'button', class: 'linkbtn', onclick: c.undoRecent }, 'отменить ', h('span', { class: 'num', 'data-countdown': '' }, left))) : h('span'),
      h('button', { type: 'button', class: 'thist' + (open ? ' on' : ''), 'aria-expanded': String(open), 'aria-label': 'История за день: ' + hb.name,
        onclick: () => { if (open) ui.hist.delete(hb.id); else ui.hist.add(hb.id); c.draw(); } }, svgEl(HISTORY_SVG))),
    open ? h('div', { class: 'thistory small' },
      d.history.length ? d.history.map((x, i) => h('div', { class: 'hline' },
        h('span', {}, lineText(x)),
        i === d.history.length - 1 ? h('button', { type: 'button', class: 'hx', 'aria-label': 'Стереть последнее действие',
          onclick: () => c.act('void', { target: x.id, reason: 'стёрто в истории окна фишек' }, hb.id, 'Стёрто') }, '✕') : null))
        : h('div', { class: 'muted' }, 'За этот день записей нет.')) : null,
  ];
}
