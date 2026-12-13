// Итоги недели, шаг «Пришло»: по каким копилкам раскладываем эту неделю.
// Выбор только на эту неделю (поле jars в записи session). Выключенную в настройках копилку можно включить отсюда — с подтверждением.
import { K, add, draft, saveDraft, state } from './core.js';
import { h, sheet, toast } from './dom.js';
import { render } from './render.js';

const ALL = ['bank', 'goals', 'others', 'wallet'];

/** Выбранные копилки черновика (старый черновик с allToWallet — только кошелёк). */
export function draftJars() {
  const l = Array.isArray(draft.jars) ? ALL.filter(k => draft.jars.includes(k)) : draft.allToWallet ? ['wallet'] : K.jarsOn(state.config);
  return l.length ? l : ['wallet'];
}

function turnOn(k) {
  const name = K.jarName(state.config, k);
  sheet((box, close) => {
    box.append(h('h2', {}, 'Копилка «' + name + '» выключена'),
      h('p', {}, 'Включить её? Она включится и в настройках: снова появится на главной, на экране ребёнка и в следующих итогах.'),
      h('div', { class: 'row' }, h('button', { type: 'button', onclick: close }, 'Отмена'),
        h('button', { type: 'button', class: 'primary', onclick: () => {
          if (!add('config', { patch: { jars: { [k]: { on: true } } } })) return;
          draft.jars = draftJars().concat([k]); saveDraft(); close(); toast('Копилка «' + name + '» включена'); render();
        } }, 'Включить')));
  });
}

export function jarsPicker() {
  const cfg = state.config, sel = draftJars();
  const prop = K.pickProportion(K.weekProportion(cfg, !!draft.holiday), sel);
  const toggle = k => {
    if (!K.jarOn(cfg, k) && !sel.includes(k)) { turnOn(k); return; }
    if (sel.includes(k) && sel.length === 1) { toast('Нужна хотя бы одна копилка'); return; }
    draft.jars = sel.includes(k) ? sel.filter(x => x !== k) : ALL.filter(x => sel.includes(x) || x === k);
    saveDraft(); render();
  };
  const shown = ALL.filter(k => K.jarOn(cfg, k) || sel.includes(k));
  const off = ALL.filter(k => !shown.includes(k));
  return h('div', { class: 'stack' },
    h('span', { class: 'label' }, 'По каким копилкам раскладываем'),
    h('div', { class: 'seg multi' }, shown.map(k => h('button', { type: 'button', role: 'checkbox', 'aria-checked': String(sel.includes(k)), onclick: () => toggle(k) }, K.jarName(cfg, k)))),
    h('p', { class: 'small muted' }, sel.length === 1
      ? 'Всё — в «' + K.jarName(cfg, sel[0]) + '». Ровно, без мелочи: выдаём столько, сколько заработано.'
      : 'Доли этой недели: ' + sel.map(k => K.jarName(cfg, k) + ' ' + Math.round(prop[k]) + '%').join(' · ') + '.'),
    off.length ? h('p', { class: 'small muted' }, 'Выключены в настройках: ', off.flatMap((k, i) => [i ? ', ' : '', h('a', { href: '#', onclick: e => { e.preventDefault(); turnOn(k); } }, K.jarName(cfg, k))])) : null);
}
