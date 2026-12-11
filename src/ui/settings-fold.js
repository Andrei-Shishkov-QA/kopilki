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
  const chev = svg('chevron-down', 'fchev');
  const title = head.querySelector('h2');
  const btn = h('button', { type: 'button', class: 'ftitle', 'aria-expanded': String(open.has(key)) }, title.cloneNode(true), chev);
  title.replaceWith(btn);
  head.after(sum);
  const apply = isOpen => { section.classList.toggle('folded', !isOpen); btn.setAttribute('aria-expanded', String(isOpen)); };
  btn.addEventListener('click', () => { const s = load(); const isOpen = !s.has(key); if (isOpen) s.add(key); else s.delete(key); saveOpen(s); apply(isOpen); });
  apply(open.has(key));
  return section;
}

/** Поле, которое не вводится, а считается само (сероватое, с замочком). */
export function lockField(id, label, value) {
  const input = h('input', { id, type: 'number', 'aria-label': label + ' (считается сам)', disabled: true, class: 'lockin' });
  input.value = value;
  const wrap = h('div', { class: 'lockwrap' }, input, svg('lock', 'lockic'));
  return { input, field: field(label, wrap) };
}
