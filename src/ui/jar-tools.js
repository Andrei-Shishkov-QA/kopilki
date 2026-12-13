// Рядом с копилками (Главная → «Копилки сейчас»): «Синк копилок» — вписать, сколько реально лежит монетами,
// и «Переложить» между копилками. Раньше было в Настройках (этап 7 «Задания 2.0»). Менять можно в режиме настройки.
import { K, add, isAdmin, kid, state } from './core.js';
import { amountInput, choice, dram, field, h, readAmount, sheet, toast } from './dom.js';
import { render } from './render.js';

// включённые копилки и те, где ещё есть деньги — с их названиями из настроек
const jlist = () => ['bank', 'goals', 'others', 'wallet'].filter(k => K.jarOn(state.config, k) || have(k)).map(k => [k, K.jarName(state.config, k)]);
const have = k => (k === 'bank' ? K.bankTotal(state) : K.jarTotal(state[k]));
const coinsIn = k => (k === 'bank' ? K.bankTotal(state) : state[k].cash);   // монетами, без мелочи — как было в настройках

export function jarTools() {
  return h('div', { class: 'stack', style: 'gap:6px;margin-top:10px' },
    h('div', { class: 'grid2' },
      h('button', { type: 'button', onclick: syncSheet }, 'Синк копилок'),
      h('button', { type: 'button', onclick: transferSheet }, 'Переложить')),
    h('p', { class: 'small muted' }, 'Синк — если пересчитали монеты и разошлось с приложением. Переложить — из одной копилки в другую, если так договорились.'));
}

function needAdmin(box, close) {
  if (isAdmin()) return false;
  box.append(h('h2', {}, 'Нужен режим настройки'), h('p', { class: 'muted' }, 'Включите редактирование: «Настройки» → переключатель вверху. Он сам выключится через 2 часа.'),
    h('div', { class: 'row' }, h('button', { type: 'button', onclick: close }, 'Закрыть'),
      h('button', { type: 'button', class: 'primary', onclick: () => { close(); location.hash = 'settings'; } }, 'В настройки')));
  return true;
}

export function syncSheet() {
  sheet((box, close) => {
    if (needAdmin(box, close)) return;
    const ins = {};
    const J = jlist();
    const fields = J.map(([k, t]) => { const el = h('input', { id: 'sync-' + k, type: 'number', inputmode: 'numeric', min: '0', 'aria-label': t }); el.value = coinsIn(k); ins[k] = el; return field(t, el); });
    box.append(h('h2', {}, 'Синк копилок'),
      h('p', { class: 'small muted' }, 'Впишите, сколько реально лежит **монетами** в каждой копилке. Мелочь при этом обнуляется. В журнале останется запись, её можно отменить.'.replace(/\*\*/g, '')),
      h('div', { class: 'grid2' }, fields),
      h('div', { class: 'row' }, h('button', { type: 'button', onclick: close }, 'Отмена'),
        h('button', { type: 'button', class: 'primary', onclick: () => {
          const v = {}; for (const [k] of J) v[k] = Math.max(0, Math.round(Number(ins[k].value) || 0));
          if (J.every(([k]) => v[k] === coinsIn(k))) { close(); return; }
          if (add('balance_set', { balances: v })) { close(); toast('Копилки сверены'); render(); }
        } }, 'Сохранить')));
  });
}

export function transferSheet() {
  sheet((box, close) => {
    if (needAdmin(box, close)) return;
    let from = 'goals', to = 'wallet';
    const amt = amountInput('tr-amount', 'Сколько переложить');
    const why = h('input', { id: 'tr-why', type: 'text', placeholder: 'Почему (останется в журнале)', 'aria-label': 'Причина' });
    const info = h('p', { class: 'small muted num' });
    const upd = () => { info.textContent = 'В «' + jlist().find(x => x[0] === from)[1] + '» сейчас ' + dram(have(from)) + '.' + (from === to ? ' Выберите другую копилку «куда».' : ''); };
    upd();
    box.append(h('h2', {}, 'Переложить между копилками'),
      h('p', { class: 'small muted' }, 'Например, из целей в кошелёк, если так договорились. ' + kid() + ' перекладывает монеты сам.'),
      h('span', { class: 'label' }, 'Откуда'), choice('tr-from', jlist(), from, v => { from = v; upd(); }),
      h('span', { class: 'label' }, 'Куда'), choice('tr-to', jlist(), to, v => { to = v; upd(); }),
      field('Сколько', amt), why, info,
      h('div', { class: 'row' }, h('button', { type: 'button', onclick: close }, 'Отмена'),
        h('button', { type: 'button', class: 'primary', onclick: () => {
          const v = readAmount(amt);
          if (!v) { amt.focus(); return; }
          if (from === to) { toast('Откуда и куда — одна копилка'); return; }
          if (v > have(from)) { toast('Там только ' + dram(have(from))); return; }
          if (!why.value.trim()) { why.focus(); toast('Напишите причину'); return; }
          if (add('transfer', { from, to, amount: v, reason: why.value.trim() })) { close(); toast('Переложено: ' + dram(v)); render(); }
        } }, 'Переложить')));
  });
}
