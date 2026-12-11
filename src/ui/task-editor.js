// Настройка задания — по утверждённому дизайну docs/design/zadaniya-2.html (раздел 1):
// иконка задания, «Когда даём жетон» и три способа счёта (1 выполнение — 1 жетон / тонкая настройка / за исправление).
// и «Дни» (этап 4). Расчёты — src/engine/scoring.js.
import { K, add, canRestructure, gx, kid } from './core.js';
import { choice, h, setKids, sheet, toast } from './dom.js';
import { HSTATUS } from './labels.js';
import { ICON_GROUPS, icon } from './icons.js';
import { activeHabits, habitList, stripHabit } from './queries.js';
import { DEFAULT_ICON } from './chip-cards.js';
import { coinEl, flameEl } from './marks.js';

const FIRST = ['brain', 'run', 'book', 'music', 'shoe', 'bed', 'dental'];
const svg = (name, cls) => { const s = h('span'); s.innerHTML = icon(name, cls); return s.firstChild; };

const INFO = {
  simple: () => ['Здесь просто: одно выполнение — один жетон, два выполнения — два жетона и так далее.'],
  fine: () => ['Здесь можно настроить гибко. Каждый столбик — сколько раз задание сделано за день. Серые жетоны — что уже было за прошлые разы, золотые — что добавляет этот раз. Высота столбика — сколько всего за день.',
    'Пример: один раз карточек — мало, жетон даём только за два раза. Ставим два столбика, во втором — 1 жетон. Третий раз даётся заметно тяжелее, его хочется оценить так же, как первые два вместе, — в третьем столбике 2 жетона.'],
  fix: () => ['Когда хотим отучить от вредной привычки и наградить «за сделанное» не получается.',
    'Утром говорим ' + kid('dat') + ', сколько жетонов ' + gx('он получит', 'она получит') + ', если не будет, например, «экать». Сразу без ошибок не выйдет, поэтому даём запас огоньков. Поймали на «э» — гасим огонёк. Погас последний — пропадает один жетон, огоньки загораются снова для следующего.',
    'Пример: 2 жетона, 5 огоньков. На пятом «э» пропадает первый жетон, ещё через пять — второй. Об этом надо проговорить заранее.',
    'Мотивация включена — с последним огоньком пропадают сразу все жетоны.',
    'Цену подбирайте сами, сравнивая с другими заданиями: больше жетонов — дороже, больше огоньков — мягче.'],
};

/** Начальное состояние редактора из привычки (старые привычки — как они считались раньше). */
function fromHabit(hb) {
  const count = K.countOf(hb), price = hb.price || 1, times = K.taskTimes(hb);
  const fp = K.fixParams(hb);
  const st = { icon: hb.icon || DEFAULT_ICON, iOpen: false, info: {}, count, simpleN: Math.max(1, times || 1), lad: K.ladderOf(hb), lWarn: false,
    start: Math.min(5, fp.start), per: Math.min(5, fp.per), motiv: fp.motiv, touchedN: false,
    days: K.daysOf(hb), dOpen: false, dWarn: false };
  if (count === 'simple' && price > 1) {   // «2 фишки за раз» → лесенка 2, 4, …
    st.count = 'fine';
    st.lad = Array.from({ length: Math.min(5, times || 1) }, (_, i) => Math.min(5, price * (i + 1)));
  }
  return st;
}

/** Поля привычки по состоянию редактора. Старые поля тоже заполняются — старая версия посчитает похоже. */
function toHabit(st, cur) {
  const days = st.days.slice(), wdOnly = days.join('') === '1111100';
  const out = { icon: st.icon, count: st.count, days, weekdaysOnly: wdOnly };   // weekdaysOnly — для старой версии
  if (st.count === 'simple') {
    const keepWeekly = !st.touchedN && !cur.dailyMax && cur.weeklyMax;
    Object.assign(out, { mode: 'times', price: 1, dailyMax: keepWeekly ? 0 : st.simpleN, weeklyMax: cur.weeklyMax || 0 });
  } else if (st.count === 'fine') {
    Object.assign(out, { mode: 'times', lad: st.lad.slice(), price: 1, dailyMax: st.lad[st.lad.length - 1], weeklyMax: cur.weeklyMax || 0 });
  } else {
    Object.assign(out, { mode: 'day', start: st.start, per: st.per, motiv: st.motiv, dayPrice: st.start, suns: st.per, dailyMax: st.start, weeklyMax: 0 });
  }
  return out;
}

function head(st, title, key, redraw) {
  return [h('div', { class: 'ehd' }, h('p', { class: 'lb' }, title),
    key ? h('button', { type: 'button', class: 'cb', 'aria-label': st.info[key] ? 'Закрыть пояснение' : 'Пояснение', onclick: () => { st.info[key] = !st.info[key]; redraw(); } }, svg(st.info[key] ? 'x' : 'info-circle')) : null),
  key && st.info[key] ? h('div', { class: 'einfo' }, INFO[key]().map(t => h('p', {}, t))) : null];
}

/** Лесенка: столбик = сколько раз за день; серые жетоны — что было, золотые — что добавил этот раз. */
function ladder(st, v, edit, redraw) {
  const base = n => [...Array.from({ length: n - 1 }, () => svg(st.icon, 'g')), svg(st.icon)];
  const stack = i => { const p = i ? v[i - 1] : 0; return [...Array.from({ length: p }, () => coinEl(false, 'g')), ...Array.from({ length: v[i] - p }, () => coinEl(true))]; };
  const set = L => { st.lad = L; if (L[L.length - 1] >= 1) st.lWarn = false; redraw(); };   // ноль можно, пока настраиваете; проверка — при «Сохранить»
  const cols = [];
  for (let i = 0; i < 5; i++) {
    if (i < v.length) {
      cols.push(h('div', { class: 'col' + (edit ? ' ed' : ''), role: edit ? 'button' : null, 'aria-label': edit ? 'Столбик ' + (i + 1) + ': ' + v[i] + ' ж.' : null,
        onclick: edit ? () => { const L = v.slice(), lo = i ? L[i - 1] : 0; L[i] = L[i] < 5 ? L[i] + 1 : lo; for (let j = i + 1; j < L.length; j++) L[j] = Math.max(L[j], L[i]); set(L); } : null },
        edit && i === v.length - 1 && v.length > 1 ? h('button', { type: 'button', class: 'x', 'aria-label': 'Убрать столбик', onclick: e => { e.stopPropagation(); set(v.slice(0, -1)); } }, svg('x')) : null,
        h('div', { class: 'stk' }, stack(i)), h('div', { class: 'bs' }, base(i + 1))));
    } else if (edit && i === v.length) {
      cols.push(h('div', { class: 'col newc', role: 'button', 'aria-label': 'Добавить столбик', onclick: () => set(v.concat([v[v.length - 1]])) }, h('div', { class: 'bs' }, base(i + 1))));
    } else cols.push(h('div'));
  }
  return h('div', { class: 'lad' }, cols);
}

/** Блоки «Иконка задания», «Когда даём жетон» и выбранный способ счёта. */
function blocks(st, redraw) {
  const iconBtn = c => h('button', { type: 'button', class: 'sq' + (c === st.icon ? ' pk' : ''), 'aria-label': c, 'aria-pressed': String(c === st.icon), onclick: () => { st.icon = c; redraw(); } }, svg(c));
  const groups = ICON_GROUPS.filter(g => g[0] !== 'Бонус').map(g => [g[0], g[1].filter(c => !FIRST.includes(c))]);
  const out = [h('div', { class: 'cd ed' }, head(st, 'Иконка задания'), h('div', { class: 'ico7' }, FIRST.map(iconBtn)),
    st.iOpen ? groups.map(g => [h('p', { class: 'gl' }, g[0]), h('div', { class: 'ico7' }, g[1].map(iconBtn))]) : null,
    h('div', { class: 'eft' }, h('button', { type: 'button', class: 'cb', 'aria-label': st.iOpen ? 'Свернуть иконки' : 'Все иконки', onclick: () => { st.iOpen = !st.iOpen; redraw(); } }, svg(st.iOpen ? 'chevron-up' : 'dots'))))];
  const all = st.days.every(Boolean);
  out.push(h('div', { class: 'cd ed' }, head(st, 'Дни'),
    h('p', { class: 'txt' }, all ? 'Задание можно выполнять в любой день' : 'Задание по дням: ' + K.DAY_NAMES.filter((d, i) => st.days[i]).join(', ')),
    st.dOpen ? h('div', { class: 'edays' }, K.DAY_NAMES.map((d, i) => h('button', { type: 'button', class: st.days[i] ? 'dsel' : '', 'aria-pressed': String(!!st.days[i]),
      onclick: () => { if (st.days[i] && st.days.filter(Boolean).length === 1) st.dWarn = true; else { st.days[i] = st.days[i] ? 0 : 1; st.dWarn = false; } redraw(); } }, d))) : null,
    st.dOpen && st.dWarn ? h('p', { class: 'warnl' }, 'Хотя бы один день должен остаться') : null,
    h('div', { class: 'eft' }, h('button', { type: 'button', class: 'cb', 'aria-label': 'Выбрать дни', 'aria-expanded': String(st.dOpen), onclick: () => { st.dOpen = !st.dOpen; redraw(); } }, svg(st.dOpen ? 'chevron-up' : 'calendar')))));
  out.push(h('div', { class: 'cd ed' }, head(st, 'Когда даём жетон'),
    [['simple', '1 выполнение — 1 жетон'], ['fine', 'Тонкая настройка'], ['fix', 'За исправление']].map(o =>
      h('button', { type: 'button', class: 'pr' + (st.count === o[0] ? ' on' : ''), 'aria-pressed': String(st.count === o[0]), onclick: () => { st.count = o[0]; redraw(); } }, o[1]))));
  if (st.count === 'simple') {
    const n = Math.max(5, st.simpleN);
    out.push(h('div', { class: 'cd ed' }, head(st, 'Сколько раз в день будет задание', 'simple', redraw),
      h('div', { class: 'row5' }, Array.from({ length: n }, (_, k) => h('button', { type: 'button', class: 'sq tall', 'aria-label': (k + 1) + ' раз в день',
        onclick: () => { st.simpleN = k + 1; st.touchedN = true; redraw(); } }, svg(st.icon, k < st.simpleN ? 'pu' : 'ash')))),
      ladder(st, Array.from({ length: Math.min(5, st.simpleN) }, (_, i) => i + 1), false, redraw)));
  }
  if (st.count === 'fine') {
    out.push(h('div', { class: 'cd ed' + (st.lWarn ? ' err' : ''), id: 'fine-block' }, head(st, 'Тонкая настройка', 'fine', redraw), ladder(st, st.lad, true, redraw),
      st.lWarn ? h('p', { class: 'warnl' }, 'Ноль не должен оставаться: хотя бы за один раз нужен жетон.') : null));
  }
  if (st.count === 'fix') {
    out.push(h('div', { class: 'cd ed' }, head(st, 'За исправление', 'fix', redraw),
      h('p', { class: 'lb', style: 'margin-bottom:4px' }, 'Утром ' + gx('у него', 'у неё') + ' потенциально жетонов'),
      h('div', { class: 'cr' }, Array.from({ length: 5 }, (_, k) => h('button', { type: 'button', class: 'cnb', 'aria-label': (k + 1) + ' ж.', onclick: () => { st.start = k + 1; redraw(); } }, coinEl(k < st.start))),
        h('button', { type: 'button', class: 'sw', role: 'switch', 'aria-checked': String(st.motiv), onclick: () => { st.motiv = !st.motiv; redraw(); } }, h('span', {}, 'Мотивация'), h('span', { class: 'tg' + (st.motiv ? ' on' : '') }))),
      h('p', { class: 'lb', style: 'margin:12px 0 6px' }, st.motiv ? 'Все жетоны гаснут за' : 'Один жетон гаснет за'),
      h('div', { class: 'row5' }, Array.from({ length: 5 }, (_, k) => h('button', { type: 'button', class: 'fb' + (k + 1 === st.per ? ' pk' : ''), 'aria-label': (k + 1) + ' промахов', onclick: () => { st.per = k + 1; redraw(); } }, flameEl(false), h('b', {}, k + 1))))));
  }
  return out;
}

export function habitEditor(hb) {
  const isNew = !hb;
  const cur = hb || { id: 'h' + Date.now().toString(36), name: '', status: 'candidate', mode: 'times', count: 'simple', price: 1, dailyMax: 1, order: habitList().length };
  const st = fromHabit(cur);
  let status = cur.status;
  sheet((box, close) => {
    box.classList.add('tall', 'chipsheet');
    const name = h('input', { id: 'habit-name', type: 'text', placeholder: 'Например: зарядка', 'aria-label': 'Название' });
    name.value = cur.name;
    const err = h('p', { class: 'small bad', hidden: true });
    const top = h('div', { class: 'cd ed' }, h('p', { class: 'lb' }, 'Название'), name,
      isNew || canRestructure() ? h('div', { style: 'margin-top:10px' }, choice('status', [['active', 'Активное'], ['candidate', 'Будущее'], ['graduated', 'Выпускник']], status, v => { status = v; })) :
        h('p', { class: 'small muted', style: 'margin:8px 0 0' }, 'Сейчас: ' + (HSTATUS[status] || status) + '. Перевести в другой список можно при подведении итогов недели или в режиме настройки.'));
    const mid = h('div', { class: 'wr' });
    const redraw = () => { const y = box.scrollTop; setKids(mid, blocks(st, redraw)); box.scrollTop = y; };
    box.append(h('div', { class: 'wr' },
      h('h2', { class: 'etitle' }, isNew ? 'Новое задание' : cur.name),
      top, mid,
      h('p', { class: 'small muted' }, 'Что значит «сам начал», как проверяем — пишется в листке задания.'),
      err,
      h('div', { class: 'bt' }, h('button', { type: 'button', onclick: close }, 'Отмена'),
        h('button', { class: 'yes', type: 'button', onclick: () => {
          const n = name.value.trim();
          if (!n) { name.focus(); return; }
          if (st.count === 'fine' && st.lad[st.lad.length - 1] < 1) {   // за день 0 жетонов — не сохраняем
            st.lWarn = true; redraw();
            const b = box.querySelector('#fine-block'); if (b) b.scrollIntoView({ block: 'center', behavior: 'smooth' });
            return;
          }
          const actives = activeHabits().filter(x => x.id !== cur.id).length;
          if (status === 'active' && actives >= 5) { err.textContent = 'Уже 5 активных заданий. Сначала выпустите или отложите одно.'; err.hidden = false; return; }
          const habit = { ...stripHabit(cur), id: cur.id, name: n, status, kind: cur.kind || 'normal', weight: cur.weight || 1, ...toHabit(st, cur) };
          if (add('habit', { habit })) { close(); toast(isNew ? 'Задание добавлено' : 'Сохранено'); }
        } }, 'Сохранить'))));
    redraw();
  });
}

