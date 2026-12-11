// Значки окна «Фишки» (этап 8 «Задания 2.0»): жетон, огонёк промаха, погасший огонёк, бонус.
// Выбор — «Ещё → Цвета и вид», хранится в config.icons (для всей семьи), как цвета. Вид — по наброску, раздел 4.
import { add, state } from './core.js';
import { h } from './dom.js';
import { ICON_GROUPS, icon } from './icons.js';

export const MARK_ROWS = [
  { k: 'coin', nm: 'Жетон', cls: 'cn', opts: ['coin', 'star', 'circle', 'diamond', 'hexagon'] },
  { k: 'flame', nm: 'Огонёк промаха', cls: 'fl', opts: ['flame', 'heart', 'bolt', 'sun', 'candle'] },
  { k: 'off', nm: 'Погасший огонёк', cls: 'fl', opts: ['fade', 'strike', 'flame-off'] },
  { k: 'bonus', nm: 'Бонус', cls: 'bo', opts: ICON_GROUPS.find(g => g[0] === 'Бонус')[1] },
];
const DEF = { coin: 'coin', flame: 'flame', off: 'fade', bonus: 'gift' };

/** Выбранные значки семьи (с запасными по умолчанию). */
export function marks() {
  const c = (state && state.config && state.config.icons) || {};
  const out = {};
  for (const r of MARK_ROWS) out[r.k] = r.opts.includes(c[r.k]) ? c[r.k] : DEF[r.k];
  return out;
}

const el = (name, cls) => { const s = h('span', { class: 'svgw' }); s.innerHTML = icon(name, cls); return s.firstChild || s; };

/** Жетон: золотой или бледный. */
export const coinEl = (on, extra) => el(marks().coin, (on ? 'cn' : 'ash') + (extra ? ' ' + extra : ''));
/** Огонёк промаха: горит или погас (как выбрано: бледнеет / зачёркнут / потухший). */
export function flameEl(out, flame, off) {
  const m = marks(), f = flame || m.flame, o = off || m.off;
  if (!out) return el(f, 'fl');
  if (o === 'flame-off') return el('flame-off', 'fl offic');
  if (o === 'strike') return h('span', { class: 'strk' }, el(f, 'fl dim'));
  return el(f, 'fl dim');
}
/** Значок бонуса. */
export const bonusEl = cls => el(marks().bonus, cls || 'gift');

/** «Ещё → Цвета и вид»: значки. */
export function marksPanel(redraw) {
  const cur = marks();
  let open = marksPanel.open || null;
  const look = (r, v) => r.k === 'off' ? flameEl(true, cur.flame, v) : r.k === 'coin' ? el(v, 'cn') : r.k === 'bonus' ? el(v, 'bo') : el(v, 'fl');
  const box = h('div', { class: 'marks' });
  function draw() {
    box.replaceChildren(...MARK_ROWS.flatMap(r => [
      h('button', { type: 'button', class: 'mit', 'aria-expanded': String(open === r.k), onclick: () => { open = marksPanel.open = open === r.k ? null : r.k; draw(); } },
        h('span', { class: 'mnm' }, r.nm), h('span', { class: 'mcur' }, look(r, cur[r.k])), el(open === r.k ? 'chevron-up' : 'chevron-down', 'mch')),
      open === r.k ? h('div', { class: 'mop' }, r.opts.map(v => h('button', { type: 'button', class: v === cur[r.k] ? 'on' : '', 'aria-label': r.nm + ': ' + v, 'aria-pressed': String(v === cur[r.k]),
        onclick: () => { if (v !== cur[r.k] && add('config', { patch: { icons: { ...cur, [r.k]: v } } })) { cur[r.k] = v; draw(); if (redraw) redraw(); } } }, look(r, v)))) : null,
    ]).filter(Boolean));
  }
  draw();
  return h('div', { class: 'stack', style: 'gap:4px;margin-top:8px' }, h('span', { class: 'label' }, 'Значки'), box);
}
