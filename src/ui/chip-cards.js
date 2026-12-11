// Окно «Фишки»: карточка задания на иконках — как в утверждённом дизайне docs/design/zadaniya-2.html (раздел 2).
// Название и жетоны за день; ниже иконки выполнений; вопрос Нет/Да; «Записано · отменить 10»; история.
import { K, S, gx, state } from './core.js';
import { h } from './dom.js';
import { hasIcon, icon } from './icons.js';

export const DEFAULT_ICON = 'circle-check';   // пока выбора нет (редактор задания — этап 3)
export const taskIcon = hb => (hb && hasIcon(hb.icon) ? hb.icon : DEFAULT_ICON);
const lower = s => String(s || '').charAt(0).toLowerCase() + String(s || '').slice(1);
const hhmm = at => String(at).slice(11, 16);
const svg = (name, cls) => { const s = h('span', { class: 'svgw' }); s.innerHTML = icon(name, cls); return s.firstChild || s; };

/** Жетоны за день: заработанные — золотые, остальные — бледные. */
export function coins(pot, earned) {
  return h('span', { class: 'pot', 'aria-label': 'Жетонов за день: ' + earned + ' из ' + pot },
    Array.from({ length: pot }, (_, i) => svg('coin', i < earned ? 'cn' : 'ash')));
}

/** Строка «Записано · отменить 10» под карточкой, если последнее действие — здесь. */
export function undoLine(c, key) {
  const r = c.ui.recent;
  if (!r || r.key !== key) return null;
  return h('div', { class: 'ud' }, r.label + ' · ',
    h('button', { type: 'button', class: 'lk', onclick: c.undoRecent }, 'отменить'), ' ',
    h('span', { 'data-countdown': '' }, Math.max(0, Math.ceil((r.until - Date.now()) / 1000))));
}

/**
 * Карточка задания. c — общее окна: { sel, ui, act, draw }.
 * ui.ask = { id, what, q } — открытый вопрос; ui.open — раскрытые истории.
 */
export function taskCard(c, hb) {
  const d = K.dayCard(state, hb, c.sel);
  const offDay = !K.onDay(hb, c.sel), pre = offDay ? 'Сегодня не день этого задания. Всё равно записать? ' : '';   // «Не по расписанию»
  const ui = c.ui, ask = ui.ask && ui.ask.id === hb.id ? ui.ask : null;
  const setAsk = (what, q) => { ui.ask = { id: hb.id, what, q }; c.draw(); };
  const row = h('div', { class: 'trow' + (d.kind !== 'fix' && d.icons > 6 ? ' many' : '') });
  if (d.kind === 'fix') {
    // огоньки: промах — огонёк бледнеет; погас последний — гаснет жетон, огоньки загораются снова
    row.append(h('span', { class: 'fls', 'aria-label': 'Огоньков ' + (d.per - d.dimmed) + ' из ' + d.per }, Array.from({ length: d.per }, (_, k) => svg('flame', 'fl' + (k < d.dimmed ? ' dim' : '')))),
      h('span', { style: 'flex:1' }),
      h('button', { type: 'button', disabled: d.out ? true : null, onclick: () => setAsk('miss', pre + 'Был промах?') }, 'Промах'));
  } else {
    for (let k = 0; k < d.icons; k++) {
      row.append(h('button', { type: 'button', class: 'ib', 'aria-label': k < d.done ? 'Выполнено' : 'Не выполнено',
        onclick: () => {
          if (k === d.done) setAsk('next', pre + gx('Сделал ', 'Сделала ') + lower(hb.ask || hb.name) + '?');
          else if (k === d.done - 1) setAsk('undo', 'Убрать последний раз?');
        } }, svg(taskIcon(hb), 'tic' + (k < d.done ? '' : ' off'))));
    }
  }
  const pot = d.kind === 'fix'
    ? h('button', { type: 'button', class: 'potb', 'aria-label': 'Итог дня вручную', onclick: () => setAsk('manual', 'Итог дня вручную — сколько жетонов?') }, coins(d.tokens, d.earned))
    : coins(d.tokens, d.earned);
  return h('div', { class: 'cd hc' },
    h('div', { class: offDay && !d.history.length ? 'grey' : '' }, h('div', { class: 'hd' }, h('span', { class: 'nm cut' }, hb.name), pot), row),
    ask ? confirm(c, hb, d, ask) : null,
    undoLine(c, hb.id),
    history(c, hb, d),
    h('div', { class: 'ft' }, h('button', { type: 'button', class: 'hb', 'aria-label': 'История', 'aria-expanded': String(!!ui.open[hb.id]),
      onclick: () => { ui.open[hb.id] = !ui.open[hb.id]; c.draw(); } }, svg(ui.open[hb.id] ? 'chevron-up' : 'history'))));
}

function confirm(c, hb, d, ask) {
  const no = h('button', { type: 'button', onclick: () => { c.ui.ask = null; c.draw(); } }, 'Нет');
  if (ask.what === 'manual') {
    return h('div', { class: 'cf' }, h('p', {}, ask.q),
      h('div', { class: 'slots' }, Array.from({ length: d.tokens + 1 }, (_, n) => h('button', { type: 'button', class: n === d.earned ? 'on' : '', 'aria-label': n + ' ф.',
        onclick: () => c.act('chip', { habitId: hb.id, n, evening: true, day: c.sel }, hb.id, 'Итог дня ' + n + ' ф.') }, n ? n : '0'))),
      h('div', { class: 'bt one' }, no));
  }
  const last = what => d.history.filter(x => x.what === what).slice(-1)[0];
  let warn = [], run;
  if (ask.what === 'next') {
    const n = d.next, today = S.localIso().slice(0, 10);
    const at = c.sel !== today ? K.backdateAt(c.sel, S.localIso(), state.lastSessionAt) : S.localIso();
    if (at) warn = K.checkChip(state, { habitId: hb.id, n, at, backdated: c.sel !== today || null });
    run = () => c.act('chip', { habitId: hb.id, n }, hb.id, n ? '+' + n + ' ф. Дайте ' + (n > 1 ? n + ' жетона.' : 'жетон.') : 'Записано. Жетон — за следующий раз.');
  } else if (ask.what === 'undo') {
    const x = last('done');
    run = () => x && c.act('void', { target: x.id, reason: 'убрано в окне фишек' }, hb.id, 'Убрано. Заберите жетон.');
  } else {
    run = () => c.act('miss', { habitId: hb.id }, hb.id, 'Огонёк погас');
  }
  return h('div', { class: 'cf' },
    warn.length ? h('div', { class: 'warnbox small' }, warn.map(w => h('p', {}, w))) : null,
    h('p', {}, ask.q),
    h('div', { class: 'bt' }, no, h('button', { type: 'button', class: 'yes', onclick: run }, 'Да')));
}

function history(c, hb, d) {
  if (!c.ui.open[hb.id]) return null;
  const text = x => x.what === 'done' ? gx('сделал', 'сделала') : x.what === 'miss' ? 'промах' : 'итог дня ' + x.n + ' ф.';
  const list = d.history.slice().reverse();
  return h('div', { class: 'hist' }, list.length ? list.map((x, k) => h('div', { class: 'he' },
    h('span', {}, hhmm(x.at)), h('span', { class: 'x' }, text(x)),
    k === 0 ? h('button', { type: 'button', class: 'lk', onclick: () => c.act('void', { target: x.id, reason: 'стёрто в истории окна фишек' }, hb.id, 'Стёрто') }, 'стереть') : null))
    : h('div', { class: 'he' }, 'пусто'));
}
