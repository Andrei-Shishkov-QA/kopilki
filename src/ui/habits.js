// Вкладка «Привычки»: списки, листок привычки, редактор.
import { budget, budgetPanel } from './budget.js';
import { K, add, canRestructure, state, status, who } from './core.js';
import { dram, h, plural, sheet, toast, when } from './dom.js';
import { TEMPLATE, timesLabel } from './labels.js';
import { habitEditor } from './task-editor.js';
export { habitEditor };
import { habitList, stripHabit } from './queries.js';

export function habitsView() {
  const all = habitList();
  const group = st => all.filter(hb => hb.status === st);
  const restr = canRestructure();
  const move = (list, idx, dir) => {
    const other = list[idx + dir]; if (!other) return;
    const ordered = list.slice(); ordered[idx] = other; ordered[idx + dir] = list[idx];
    ordered.forEach((hb, k) => { if (hb.order !== k) add('habit', { habit: { ...stripHabit(hb), order: k } }); });
  };
  const card = (hb, idx, list) => h('div', { class: 'hrow' },
    h('button', { type: 'button', class: 'hmain', onclick: () => noteEditor(hb) },
      h('b', {}, hb.name),
      h('span', { class: 'small muted' }, timesLabel(hb))),
    restr ? h('div', { class: 'hord' },
      h('button', { type: 'button', class: 'mini', 'aria-label': 'Выше', disabled: idx === 0 ? true : null, onclick: () => move(list, idx, -1) }, '↑'),
      h('button', { type: 'button', class: 'mini', 'aria-label': 'Ниже', disabled: idx === list.length - 1 ? true : null, onclick: () => move(list, idx, 1) }, '↓')) : null,
    h('button', { type: 'button', class: 'mini', 'aria-label': 'Листок: ' + hb.name, onclick: () => noteEditor(hb) }, h('span', { class: 'ii' }, 'i')),
    h('button', { type: 'button', class: 'mini', 'aria-label': 'Изменить: ' + hb.name, onclick: () => habitEditor(hb) }, '✎'));
  const section = (title, st, empty, extra, footer) => {
    const list = group(st);
    return h('section', { class: 'panel' }, h('div', { class: 'top' }, h('h2', {}, title), extra || null),
      list.length ? h('div', { class: 'hlist' }, list.map((hb, i) => card(hb, i, list))) : h('p', { class: 'small muted' }, empty),
      footer || null);
  };
  const bu = budget(), cfg = state.config;
  const diff = bu.total - cfg.weeklyChipLimit;
  const budgetLine = h('div', { class: 'bline ' + (diff > 0 ? 'over' : 'under') },
    h('div', { class: 'kv' }, h('span', {}, 'Максимум за неделю'), h('b', { class: 'num' }, (bu.unlimited ? 'больше ' : '') + bu.total + ' из ' + cfg.weeklyChipLimit + ' фишек')),
    h('div', { class: 'meter' }, h('div', { style: 'width:' + Math.min(100, 100 * bu.total / Math.max(1, cfg.weeklyChipLimit)) + '%' })),
    h('p', { class: 'small' }, diff > 0 ? 'Сверх максимума можно набрать ' + diff + ' ' + plural(diff, 'фишку', 'фишки', 'фишек') + ' — каждая за полцены, сразу в банк.' : diff < 0 ? 'Свободно ещё ' + (-diff) + ' ' + plural(-diff, 'фишка', 'фишки', 'фишек') + ' — можно добавить привычку или поднять цену.' : 'Ровно в бюджет.'),
    h('p', { class: 'small muted num' }, 'Привычки ' + bu.habitsMax + (K.bonusLimit(cfg) === Infinity ? ' + бонусы без лимита' : ' + бонусные ' + cfg.weeklyBonusChipLimit) + ' · это до ' + dram(Math.min(bu.total, cfg.weeklyChipLimit) * cfg.chipPrice) + ' в неделю'));
  const act = group('active');
  return h('main', { class: 'wrap' },
    h('div', { class: 'row' }, h('button', { class: 'primary', type: 'button', onclick: () => habitEditor(null) }, '+ Новая привычка')),
    !restr ? h('p', { class: 'small muted' }, 'Переводить привычки между списками и менять порядок можно при подведении итогов недели или в режиме настройки (вкладка «Настройки»). Листок можно дописывать всегда.') : null,
    section('Активные', 'active', 'Пока нет. Переведите будущую привычку в активные.', h('span', { class: 'small muted num' }, 'можно до 5'), budgetLine),
    act.length > 5 ? h('p', { class: 'small bad' }, 'Активных больше пяти. По правилам одновременно — не больше 5.') : null,
    section('Будущие привычки', 'candidate', 'Сюда записывайте привычки на будущее.'),
    budgetPanel(),
    section('Выпускники', 'graduated', 'Привычки, которые стали обязательными без фишек. Их можно вернуть в активные.'));
}

export function noteEditor(hb) {
  sheet((box, close) => {
    const ta = h('textarea', { id: 'habit-note', 'aria-label': 'Листок привычки', style: 'min-height:220px' });
    ta.value = hb.note || '';
    const tpl = h('div', { class: 'note small', hidden: true },
      h('p', {}, h('b', {}, 'Что обычно стоит записать:')), h('ul', {}, TEMPLATE.map(t => h('li', {}, t.replace(':', '')))),
      h('button', { type: 'button', class: 'small', onclick: () => { ta.value = (ta.value ? ta.value.trim() + '\n\n' : '') + TEMPLATE.join('\n'); ta.focus(); } }, 'Вставить пункты в листок'));
    const hist = (hb.noteHistory || []).slice().reverse();
    box.append(h('div', { class: 'top' }, h('h2', {}, hb.name), h('button', { type: 'button', class: 'ghost small', onclick: () => { tpl.hidden = !tpl.hidden; } }, 'Подсказка')),
      tpl, ta,
      hist.length ? h('p', { class: 'small muted' }, 'Изменений: ' + hist.length + '. Последнее: ' + who(hist[0].by) + ', ' + when(hist[0].at) + '.') : null,
      h('div', { class: 'row' }, h('button', { type: 'button', onclick: close }, 'Отмена'),
        h('button', { class: 'primary', type: 'button', onclick: () => {
          if (ta.value === (hb.note || '')) { close(); return; }
          if (add('habit_note', { habitId: hb.id, text: ta.value })) { close(); toast('Листок сохранён'); }
        } }, 'Сохранить')));
  });
}
