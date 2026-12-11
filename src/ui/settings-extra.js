// Настройки: каникулы, переложить между копилками; страница правил.
import { K, add, gx, kid, state } from './core.js';
import { cur, dlabel, dram, field, h, hintBtn, richText, toast } from './dom.js';
import { dayNow } from './queries.js';
import { render } from './render.js';

// ------------------------------------------------------------ каникулы
export function holidayPanel(admin) {
  const cfg = state.config;
  const now = !!cfg.holidayNow;
  const list = (cfg.holidays || []).slice().sort((a, b) => a.from < b.from ? -1 : 1);
  const today = dayNow();
  const inPeriod = list.some(x => x.from <= today && today <= x.to);
  const from = h('input', { id: 'hol-from', type: 'date', 'aria-label': 'С какого дня' });
  const to = h('input', { id: 'hol-to', type: 'date', 'aria-label': 'По какой день' });
  return h('section', { class: 'panel' },
    h('div', { class: 'phead' }, h('h2', {}, 'Каникулы'), hintBtn('Каникулы', 'На каникулах в кошелёк идёт только ' + cfg.holidayWalletPct + '% денег недели, остальное — в копилки.\nТумблер «Сейчас каникулы» включает это сразу, до выключения.\nПериоды включают каникулы сами по датам. На главной в эти дни видна плашка «Каникулы».')),
    h('div', { class: 'top' }, h('span', {}, 'Сейчас каникулы'),
      h('button', { type: 'button', role: 'switch', 'aria-checked': String(now), class: 'switch', 'aria-label': 'Сейчас каникулы', onclick: () => {
        if (add('config', { patch: { holidayNow: !now } })) toast(!now ? 'Каникулы включены' : 'Каникулы выключены');
      } }, h('i'))),
    inPeriod && !now ? h('p', { class: 'small' }, 'Сейчас каникулы по периоду из списка.') : null,
    list.length ? h('div', { class: 'list' }, list.map(x => h('div', { class: 'item' },
      h('div', { class: 'text num' }, dlabel(x.from) + ' — ' + dlabel(x.to)),
      admin ? h('button', { type: 'button', class: 'ghost small', 'aria-label': 'Убрать период', onclick: () => add('config', { patch: { holidays: list.filter(y => y !== x) } }) }, '×') : h('span')))) : null,
    admin ? h('div', { class: 'stack' }, h('div', { class: 'grid2' }, field('С', from), field('По', to)),
      h('button', { type: 'button', onclick: () => {
        if (!from.value || !to.value || to.value < from.value) { toast('Укажите даты: «с» раньше «по»'); return; }
        if (add('config', { patch: { holidays: list.concat([{ from: from.value, to: to.value }]) } })) toast('Период добавлен');
      } }, '+ Добавить период')) : h('p', { class: 'small muted' }, 'Периоды добавляются в режиме настройки.'));
}

export function rulesView() {
  const text = [
    'Фишки:',
    '- Фишка — за то, что ' + kid() + gx(' начал', ' начала') + ' дело **' + gx('сам', 'сама') + ', без напоминания**. Напомнили — дело делается, но без фишки.',
    '- Одна фишка = ' + state.config.chipPrice + ' ' + cur() + '. Полностью оплачиваются до ' + state.config.weeklyChipLimit + ' в неделю' + (K.bonusLimit(state.config) === Infinity ? '; бонусы — без лимита, тоже входят в счёт.' : ', из них бонусных — до ' + state.config.weeklyBonusChipLimit + '.'),
    '- **Максимум недели!** Каждая фишка сверх ' + state.config.weeklyChipLimit + ' — за полцены (' + (state.config.chipPrice / 2) + ' ' + cur() + '), сразу в банк.',
    '- Жетон даём в руку сразу. В субботу платим по жетонам: потерянный не восполняется.',
    '- Дневные привычки: весь день наблюдаем, за прокол гасим солнышко, вечером записываем итог.',
    '',
    'Привычки:',
    '- Активных не больше 5. Делается сам 3–4 недели — привычка «выпускается»: остаётся обязательной, но без фишек.',
    '- Семейные дела (уборка, помощь) не оплачиваются никогда.',
    '',
    'Итоги недели (суббота или воскресенье):',
    '- База ' + state.config.weeklyBase + ' ' + cur() + ' + фишки делятся: банк ' + state.config.proportion.bank + '%, цели ' + state.config.proportion.goals + '%, для других ' + state.config.proportion.others + '%, кошелёк ' + state.config.proportion.wallet + '%.',
    '- На каникулах в кошелёк идёт только ' + state.config.holidayWalletPct + '%.',
    '- Подарки: ' + state.config.gift.goalsPct + '% в цели, остальное в кошелёк (не больше ' + state.config.gift.walletMax + '), лишнее в банк.',
    '- Наличными выдаём кратно ' + state.config.coinStep + '. Мелочь копится «хвостиком» в приложении.',
    '- В кошельке не больше ' + state.config.walletCap + ' ' + cur() + ': лишнее уходит в копилки.',
    '',
    'Банк:',
    '- Каждый взнос лежит 4 недели, потом его можно снять.',
    '- Проценты ' + state.config.bank.monthlyRatePct + '% в месяц, но не больше чем на ' + state.config.bank.interestCap + ' ' + cur() + '. Проценты прибавляются к банку.',
    '- Снять: заявка заранее, от ' + state.config.bank.minWithdraw + ' ' + cur() + ' шагом ' + state.config.bank.withdrawStep + ', только на вещи, не на еду. В магазине из банка не снимаем.',
    '',
    'Цели:',
    '- До трёх целей по порядку. Каждая монетка подрастает на 5% в неделю (до 40%) — это бонус родителей при покупке.',
    '- ' + gx('Взял', 'Взяла') + ' без спроса — весь бонус сгорает. Не хватает до 20% цены — родители могут доплатить.',
    '',
    'Если итоги в выходные сорвались:',
    '- ' + kid() + gx(' сам должен', ' сама должна') + ' напомнить об итогах недели. ' + gx('Забыл', 'Забыла') + ' — в понедельник без буфета.',
    '- Не провели родители — в понедельник утром аванс на кошелёк, остальное пересчитаем при подведении итогов.',
  ].join('\n');
  return h('main', { class: 'wrap' },
    h('section', { class: 'panel' }, h('h2', {}, 'Правила'), h('div', { class: 'rich rules' }, richText(text))),
    h('p', { class: 'small muted' }, 'Полная версия — в документе «Семейная система: привычки и деньги».'));
}
