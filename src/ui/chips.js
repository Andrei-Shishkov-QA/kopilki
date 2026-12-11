// Окно «Фишки» — как в утверждённом дизайне docs/design/zadaniya-2.html (раздел 2):
// дни недели (запись задним числом), карточки заданий на иконках, бонус.
import { K, S, add, state } from './core.js';
import { h, setKids, sheet, toast, unlockBody } from './dom.js';
import { taskCard, undoLine } from './chip-cards.js';
import { icon } from './icons.js';
import { activeHabits, dayNow, weekSum } from './queries.js';

const UNDO_MS = 10 * 1000;   // «Записано · отменить 10»

export function chipSheet() {
  try { openChipSheet(); }
  catch (e) {
    document.querySelectorAll('.sheet-back').forEach(x => x.remove()); unlockBody();
    toast('Окно фишек не открылось: ' + String(e && e.message || e).slice(0, 160) + '. Закройте приложение совсем и откройте снова.', 12000);
  }
}

function openChipSheet() {
  let sel = dayNow();          // за какой день записываем (этап «Задним числом»)
  const ui = { ask: null, open: {}, recent: null, bonus: false, why: '' };
  sheet((box, close) => {
    const body = h('div', { class: 'wr' });
    const past = () => sel !== dayNow();
    // время записи: сегодня — обычное, прошлый день — тот день, но позже последних итогов недели
    function stamp() {
      if (!past()) return {};
      const now = S.localIso(), at = K.backdateAt(sel, now, state.lastSessionAt);
      if (!at) { toast('Этот день уже закрыт итогами недели.'); sel = dayNow(); ui.ask = null; draw(); return null; }
      return { at, backdated: true, recordedAt: now };
    }
    function put(type, data) { const st = stamp(); return st ? add(type, { ...data, ...st }) : null; }
    // действие: записать и показать «Записано · отменить 10» под этой карточкой
    function act(type, data, key, label, recentLabel) {
      const e = put(type, data);
      if (!e) return;
      ui.ask = null;
      ui.recent = { id: e.id, key, label: recentLabel || (type === 'void' ? 'Убрано' : 'Записано'), until: Date.now() + UNDO_MS };
      draw();
      toast(label);
    }
    function undoRecent() {
      const r = ui.recent;
      ui.recent = null;
      if (r && Date.now() <= r.until + 500 && put('void', { target: r.id, reason: 'отменено сразу (10 с)' })) toast('Отменено');
      draw();
    }
    const timer = setInterval(() => {
      if (!box.isConnected) { clearInterval(timer); return; }
      const r = ui.recent;
      if (!r) return;
      const left = Math.ceil((r.until - Date.now()) / 1000);
      if (left <= 0) { ui.recent = null; draw(); return; }
      const el = box.querySelector('[data-countdown]'); if (el) el.textContent = left;
    }, 250);
    const ctx = { get sel() { return sel; }, ui, act, undoRecent, draw: () => draw() };

    function days() {
      const list = K.weekDayStates(S.localIso(), state.lastSessionAt);
      if (!list.some(x => x.day === sel && (x.today || (!x.future && !x.closed)))) { sel = dayNow(); ui.ask = null; }
      return h('div', { class: 'days', role: 'group', 'aria-label': 'За какой день записать' }, list.map((x, i) => {
        const on = x.day === sel;
        return h('button', { type: 'button', class: (x.today ? 'td' : '') + (on ? (x.today ? ' sel' : ' past') : ''),
          disabled: x.future || x.closed ? true : null, 'aria-pressed': String(on), 'aria-label': K.DAY_ACC[i] + (x.today ? ', сегодня' : ''),
          onclick: () => { if (!on) { sel = x.day; ui.ask = null; ui.recent = null; ui.bonus = false; draw(); } } },
          K.DAY_NAMES[i], x.today ? h('small', {}, 'сегодня') : null);
      }));
    }
    function bonus() {
      const open = ui.bonus;
      let why = null, warn = [];
      if (open) {
        why = h('input', { id: 'bonus-reason', class: 'why', type: 'text', placeholder: 'За что', 'aria-label': 'За что бонус', value: ui.why });
        why.addEventListener('input', () => { ui.why = why.value; why.style.borderColor = ''; });
        warn = K.checkChip(state, { bonus: true, n: 1, at: S.localIso() });
      }
      return h('div', { class: 'cd' },
        h('button', { type: 'button', class: 'bf', 'aria-expanded': String(open), onclick: () => { ui.bonus = !open; draw(); } }, giftIcon(), h('span', {}, 'Бонус')),
        open ? h('div', { class: 'cf' },
          warn.length ? h('div', { class: 'warnbox small' }, warn.map(w => h('p', {}, w))) : null,
          why,
          h('div', { class: 'bt' },
            h('button', { type: 'button', onclick: () => { ui.bonus = false; draw(); } }, 'Нет'),
            h('button', { type: 'button', class: 'yes', onclick: () => {
              ui.bonus = false;
              act('chip', { bonus: true, n: 1, reason: ui.why.trim() }, 'b', 'Бонус: +1. Дайте жетон.', 'Бонус записан');
              ui.why = '';
            } }, 'Дать'))) : null,
        undoLine(ctx, 'b'),
        h('div', { style: 'height:8px' }));
    }
    function draw() {
      const c = weekSum();
      const top = h('div', { class: 'cd head' },
        h('div', { class: 'hd' }, h('span', { class: 'nm' }, 'Фишки'), h('span', { class: 'sub num' }, 'неделя: ' + c.payable + ' из ' + state.config.weeklyChipLimit)),
        days());
      const habits = activeHabits();
      const keepScroll = box.scrollTop;
      setKids(body,
        top,
        past() ? h('div', { class: 'ban' }, 'Записываете за ' + K.DAY_ACC[K.weekdayNo(sel)]) : null,
        habits.length ? null : h('p', { class: 'small muted' }, 'Нет активных заданий. Добавьте их во вкладке «Привычки».'),
        habits.filter(hb => K.onDay(hb, sel)).map(hb => taskCard(ctx, hb)),
        habits.some(hb => !K.onDay(hb, sel)) ? h('p', { class: 'sec' }, 'Не по расписанию') : null,
        habits.filter(hb => !K.onDay(hb, sel)).map(hb => taskCard(ctx, hb)),
        bonus(),
        h('button', { type: 'button', class: 'ghost done', onclick: close }, 'Готово'));
      box.scrollTop = keepScroll;
    }
    box.classList.add('tall', 'chipsheet');
    box.append(body);
    draw();
  });
}

function giftIcon() { const s = h('span'); s.innerHTML = icon('gift', 'gift'); return s.firstChild; }
