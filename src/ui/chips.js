// Окно «Фишки за сегодня»: дни недели (запись задним числом), карточки заданий на иконках, бонусная фишка.
import { K, S, add, gx, kid, state } from './core.js';
import { h, richText, setKids, sheet, toast, unlockBody } from './dom.js';
import { noteEditor } from './habits.js';
import { taskCard } from './chip-cards.js';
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
  let bonusOpen = null;        // бонусная строка: null | 'give' | 'undo'
  const ui = { ask: null, hist: new Set(), recent: null };
  sheet((box, close) => {
    const body = h('div', { class: 'stack' });
    const past = () => sel !== dayNow();
    // время записи: сегодня — обычное, прошлый день — тот день, но позже последних итогов недели
    function stamp() {
      if (!past()) return {};
      const now = S.localIso(), at = K.backdateAt(sel, now, state.lastSessionAt);
      if (!at) { toast('Этот день уже закрыт итогами недели.'); sel = dayNow(); ui.ask = null; draw(); return null; }
      return { at, backdated: true, recordedAt: now };
    }
    function put(type, data) { const st = stamp(); return st ? add(type, { ...data, ...st }) : null; }
    // действие на карточке: записать, показать «Записано · отменить 10»
    function act(type, data, habitId, label) {
      const e = put(type, data);
      if (!e) return;
      ui.ask = null;
      ui.recent = { id: e.id, habitId, label: type === 'void' ? 'Убрано' : 'Записано', until: Date.now() + UNDO_MS };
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
    const ctx = { get sel() { return sel; }, ui, put, act, undoRecent, draw: () => draw(), info: hb => info(hb) };

    function days() {
      const list = K.weekDayStates(S.localIso(), state.lastSessionAt);
      if (!list.some(x => x.day === sel && (x.today || (!x.future && !x.closed)))) { sel = dayNow(); ui.ask = null; }
      return h('div', { class: 'daystrip', role: 'group', 'aria-label': 'За какой день записать' }, list.map((x, i) => {
        const off = x.future || x.closed, on = x.day === sel;
        return h('button', { type: 'button', class: 'dayb' + (x.today ? ' today' : '') + (on ? (x.today ? ' sel' : ' sel past') : ''),
          disabled: off ? true : null, 'aria-pressed': String(on), 'aria-label': K.DAY_ACC[i] + (x.today ? ', сегодня' : ''),
          onclick: () => { if (!on) { sel = x.day; ui.ask = null; ui.recent = null; bonusOpen = null; draw(); } } },
          h('b', {}, K.DAY_NAMES[i]), h('span', { class: 'num' }, Number(x.day.slice(8))), h('i', {}, x.today ? 'сегодня' : ''));
      }));
    }
    function bonusRow(c) {
      const mine = state.week.chips.filter(x => x.bonus && String(x.at).slice(0, 10) === sel);
      const reason = bonusOpen === 'give' ? h('input', { id: 'bonus-reason', type: 'text', placeholder: 'За что', 'aria-label': 'За что бонусная фишка' }) : null;
      const shut = () => { bonusOpen = null; draw(); };
      return h('div', { class: 'crow' + (bonusOpen ? ' open' : '') },
        h('div', { class: 'chiprow' },
          h('button', { type: 'button', class: 'cmain', 'aria-expanded': String(!!bonusOpen), onclick: () => { bonusOpen = bonusOpen ? null : 'give'; draw(); } },
            h('span', { class: 'ctitle' }, h('b', {}, 'Бонусная фишка'), h('span', { class: 'small muted' }, 'осталось ' + c.bonusLeft + ' из ' + state.config.weeklyBonusChipLimit + ' на неделю')),
            h('span', { class: 'ccount num' }, mine.length)),
          h('button', { type: 'button', class: 'info', 'aria-label': 'Правила: бонусная фишка', onclick: () => info(null) }, 'i')),
        bonusOpen === 'give' ? h('div', { class: 'cconfirm' }, reason,
          h('div', { class: 'row' }, h('button', { type: 'button', onclick: shut }, 'Нет'),
            h('button', { class: 'primary', type: 'button', onclick: () => { if (put('chip', { bonus: true, n: 1, reason: reason.value.trim() })) { bonusOpen = null; draw(); toast('Бонусная фишка: +1. Дайте жетон.'); } } }, 'Дать фишку')),
          mine.length ? h('button', { type: 'button', class: 'ghost small', onclick: () => { bonusOpen = 'undo'; draw(); } }, 'Убрать одну бонусную за ' + (past() ? 'этот день' : 'сегодня')) : null) : null,
        bonusOpen === 'undo' ? h('div', { class: 'cconfirm' },
          h('p', { class: 'small' }, 'Убрать последнюю бонусную фишку? В журнале останется запись, её можно будет вернуть.'),
          h('div', { class: 'row' }, h('button', { type: 'button', onclick: shut }, 'Нет'),
            h('button', { class: 'primary', type: 'button', onclick: () => { const last = mine[mine.length - 1]; if (last && put('void', { target: last.id, reason: 'убрана в окне фишек' })) toast('Бонусная фишка убрана. Заберите жетон.'); shut(); } }, 'Убрать'))) : null);
    }
    function draw() {
      const c = weekSum();
      const strip = days();
      const habits = activeHabits();
      const keepScroll = box.scrollTop;
      setKids(body,
        h('div', { class: 'top' }, h('h2', {}, 'Фишки за сегодня'), h('span', { class: 'small muted num' }, 'неделя: ' + c.payable + ' из ' + state.config.weeklyChipLimit)),
        strip,
        past() ? h('div', { class: 'backbanner' }, 'Записываете за ' + K.DAY_ACC[K.weekdayNo(sel)]) : null,
        h('p', { class: 'small muted' }, kid() + gx(' начал сам', ' начала сама') + ', без напоминания? Нажмите на следующий значок.'),
        habits.length ? h('div', { class: 'stack' },
          habits.some(hb => hb.mode !== 'day') ? h('p', { class: 'label' }, 'За каждый раз') : null,
          habits.filter(hb => hb.mode !== 'day').map(hb => taskCard(ctx, hb)),
          habits.some(hb => hb.mode === 'day') ? h('p', { class: 'label', style: 'margin-top:6px' }, 'За день — солнышки') : null,
          habits.filter(hb => hb.mode === 'day').map(hb => taskCard(ctx, hb))) :
          h('p', { class: 'muted' }, 'Нет активных заданий. Добавьте их во вкладке «Привычки».'),
        bonusRow(c),
        h('button', { type: 'button', class: 'ghost', onclick: close }, 'Готово'));
      box.scrollTop = keepScroll;
      const r = box.querySelector('#bonus-reason'); if (r) r.focus();
    }
    function info(hb) {
      const dayRule = hb && hb.mode === 'day' ? 'Солнышек ' + K.daySuns(hb) + '. Пока горит хоть одно — за день ' + (hb.dayPrice || 2) + ' ф., они начислятся сами на следующий день. Погасли все — за день фишек нет. Итог дня можно поставить вручную: нажмите на жетоны.' : null;
      setKids(body,
        h('h2', {}, hb ? hb.name : 'Бонусная фишка'),
        hb ? h('p', { class: 'small muted' }, dayRule || (hb.dailyMax ? 'До ' + hb.dailyMax + ' фишек в день.' : 'Без дневного лимита.')) : null,
        h('div', { class: 'sheettext' }, richText(hb ? (hb.note || 'Листок пока пустой.') : 'Когда: за что-то особенное, не из списка дел.\nПравило: заранее не обещаем.\nЛимит: не больше ' + state.config.weeklyBonusChipLimit + ' в неделю.\nСовет: причину лучше записать — она останется в журнале.')),
        h('div', { class: 'row' },
          h('button', { type: 'button', onclick: draw }, 'Назад'),
          hb ? h('button', { type: 'button', onclick: () => { close(); noteEditor(hb); } }, 'Изменить листок') : null));
    }
    box.classList.add('tall');
    box.append(body);
    draw();
  });
}
