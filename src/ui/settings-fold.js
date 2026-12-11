// Настройки: группы свёрнуты, в свёрнутом виде — строка-сводка (этап 7 «Задания 2.0»).
// Какие группы открыты — помнит этот телефон (localStorage), в базу не пишется.
import { field, h } from './dom.js';
import { icon } from './icons.js';

const KEY = 'kidbank.settingsOpen';
const load = () => { try { return new Set(JSON.parse(localStorage.getItem(KEY) || '[]')); } catch (e) { return new Set(); } };
const saveOpen = set => { try { localStorage.setItem(KEY, JSON.stringify([...set])); } catch (e) { /* не страшно */ } };
const svg = (name, cls) => { const s = h('span', { class: 'svgw' }); s.innerHTML = icon(name, cls); return s.firstChild || s; };

/** Свернуть панель настроек: заголовок нажимается, под ним — сводка, пока свёрнуто. */
export function fold(key, section, summary) {
  const open = load();
  const head = section.querySelector('.phead');
  const sum = h('p', { class: 'fsum small muted' }, summary);
  const title = head.querySelector('h2');
  const tbtn = h('button', { type: 'button', class: 'ftitle' }, title.cloneNode(true));
  title.replaceWith(tbtn);
  head.after(sum);
  // по наброску: стрелка свернуть/развернуть — справа внизу блока
  const cb = h('button', { type: 'button', class: 'fcb' });
  section.append(h('div', { class: 'ffoot' }, cb));
  const apply = isOpen => {
    section.classList.toggle('folded', !isOpen);
    for (const b of [tbtn, cb]) b.setAttribute('aria-expanded', String(isOpen));
    cb.setAttribute('aria-label', isOpen ? 'Свернуть' : 'Развернуть');
    cb.replaceChildren(svg(isOpen ? 'chevron-up' : 'chevron-down', 'fchev'));
  };
  const toggle = () => { const s = load(); const isOpen = !s.has(key); if (isOpen) s.add(key); else s.delete(key); saveOpen(s); apply(isOpen); };
  tbtn.addEventListener('click', toggle);
  cb.addEventListener('click', toggle);
  apply(open.has(key));
  return section;
}

/** Поле, которое не вводится, а считается само (сероватое, с замочком). */
export function lockField(id, label, value) {
  const input = h('input', { id, type: 'number', 'aria-label': label + ' (считается сам)', readonly: true, tabindex: '-1', class: 'lockin' });
  input.value = value;
  return { input, field: field(h('span', { class: 'locklb' }, label, svg('lock', 'lockic')), input) };
}
