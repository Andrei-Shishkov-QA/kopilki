// Настройки → «Копилки»: какие копилки включены и как называются (config.jars).
import { K } from './core.js';
import { h } from './dom.js';

export const JK = ['bank', 'goals', 'others', 'wallet'];

/** Поля черновика настроек: jOn_<копилка> (включена) и jName_<копилка> (своё название, пусто — обычное). */
export function jarsBase(cfg) {
  const out = {};
  for (const k of JK) { out['jOn_' + k] = K.jarOn(cfg, k); out['jName_' + k] = (cfg.jars && cfg.jars[k] && cfg.jars[k].name) || ''; }
  return out;
}

export function jarsPatch(sd) {
  const out = {};
  for (const k of JK) out[k] = { on: !!sd['jOn_' + k], name: String(sd['jName_' + k] || '').trim() };
  return out;
}

/** Строки «переключатель + название» для каждой копилки. */
export function jarsRows(sd, admin, changed) {
  return h('div', { class: 'stack' }, JK.map(k => {
    const sw = h('button', { type: 'button', role: 'switch', class: 'switch', 'aria-checked': String(!!sd['jOn_' + k]), 'aria-label': 'Включена: ' + K.JAR_NAMES[k], disabled: admin ? null : true, onclick: () => {
      sd['jOn_' + k] = !sd['jOn_' + k]; sw.setAttribute('aria-checked', String(sd['jOn_' + k])); changed();
    } }, h('i'));
    const name = h('input', { id: 's-jname-' + k, type: 'text', placeholder: K.JAR_NAMES[k], 'aria-label': 'Название: ' + K.JAR_NAMES[k], disabled: admin ? null : true });
    name.value = sd['jName_' + k];
    name.addEventListener('input', () => { sd['jName_' + k] = name.value; changed(); });
    name.style.flex = '1 1 auto';
    return h('div', { style: 'display:flex;gap:12px;align-items:center' }, name, sw);
  }), h('p', { class: 'small muted' }, 'Название можно оставить пустым — будет обычное. Особые правила копилки (проценты банка, бонус целей) остаются при любом названии.'));
}
