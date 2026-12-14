// Настройки: деньги, фишки, доли, остатки, банк, цели, подарки.
import { save } from './backup.js';
import { budget } from './budget.js';
import { K, S, add, fam, isAdmin, kid, setAdmin, state } from './core.js';
import { choice, cur, dram, field, h, hintBtn, setKids, toast } from './dom.js';
import { calc } from './kid.js';
import { render } from './render.js';
import { holidayPanel } from './settings-extra.js';
import { fold, lockField } from './settings-fold.js';
import { JK, jarsBase, jarsPatch, jarsRows } from './settings-jars.js';
import { familyDirty, familyPanel, familyPatch, familyReset } from './settings-family.js';

// ------------------------------------------------------------ настройки (одна страница, режим настройки)
export let settingsDraft = null;   // правки на странице настроек живут здесь, пока не нажали «Сохранить»

export function settingsBase() {
  const cfg = state.config;
  return {
    onHand: Math.round(cfg.weeklyBase * cfg.proportion.wallet / 100), chipPrice: cfg.chipPrice, weeklyChipLimit: cfg.weeklyChipLimit, weeklyBonusChipLimit: cfg.weeklyBonusChipLimit,
    pBank: cfg.proportion.bank, pGoals: cfg.proportion.goals, pOthers: cfg.proportion.others, pWallet: cfg.proportion.wallet, holiday: cfg.holidayWalletPct,
    rate: cfg.bank.monthlyRatePct, icap: cfg.bank.interestCap, lock: cfg.bank.lockSessions, minW: cfg.bank.minWithdraw,
    bonusWeek: cfg.bonus.perWeekPct, bonusMax: cfg.bonus.maxPct, topUp: cfg.topUpMaxPct,
    giftGoals: cfg.gift.goalsPct, giftWallet: cfg.gift.walletMax, walletCap: cfg.walletCap,
    coinStep: cfg.coinStep, coinList: K.coinList(cfg).join(', '),
    ...jarsBase(cfg),
    weekStart: K.weekStartNo(cfg),
  };
}

export function settingsView() {
  const admin = isAdmin();
  const base = settingsBase();
  if (!admin) settingsDraft = null;
  const sd = settingsDraft || (settingsDraft = { ...base });
  const dirty = () => Object.keys(base).filter(k => String(sd[k]) !== String(base[k])).concat(familyDirty() ? ['family'] : []);
  const inputs = {};
  const num = (k, label, hint, emptyOk) => {   // emptyOk: пустое поле = null («без лимита»)
    const el = h('input', { id: 's-' + k, type: 'number', inputmode: 'numeric', min: '0', 'aria-label': label, disabled: admin ? null : true, placeholder: emptyOk ? 'без лимита' : null });
    el.value = sd[k] == null ? '' : sd[k];
    el.addEventListener('input', () => { sd[k] = el.value === '' ? (emptyOk ? null : 0) : Math.max(0, Math.round(Number(el.value))); syncWallet(); drawCalc(); drawBar(); });
    inputs[k] = el;
    return field(label, el, hint);
  };
  const coinsIn = h('input', { id: 's-coinList', type: 'text', inputmode: 'numeric', 'aria-label': 'Монеты', disabled: admin ? null : true });
  coinsIn.value = sd.coinList;
  coinsIn.addEventListener('input', () => { sd.coinList = coinsIn.value; drawBar(); });
  const parseCoins = t => String(t).split(/[^0-9]+/).map(Number).filter(n => n > 0);
  // кошелёк — сколько осталось до 100%: не вводится, считается сам (с замочком)
  const walletIn = lockField('s-pWallet', 'Кошелёк', sd.pWallet);
  function syncWallet() { sd.pWallet = 100 - sd.pBank - sd.pGoals - sd.pOthers; walletIn.input.value = sd.pWallet; walletIn.input.classList.toggle('bad', sd.pWallet < 0); }
  syncWallet();
  const calc = h('div', { class: 'stack' });
  function compute() {
    const p = { bank: sd.pBank, goals: sd.pGoals, others: sd.pOthers, wallet: sd.pWallet };
    const sum = p.bank + p.goals + p.others + p.wallet;
    const baseAmt = p.wallet ? Math.round(sd.onHand * 100 / p.wallet / 10) * 10 : 0;
    const split = K.splitAmount(baseAmt, p);
    const habitsMax = budget().habitsMax + (sd.weeklyBonusChipLimit == null ? 0 : sd.weeklyBonusChipLimit);
    const chips = Math.min(habitsMax, sd.weeklyChipLimit);
    const earn = chips * sd.chipPrice;
    const week = baseAmt + earn;
    return { p, sum, base: baseAmt, split, chips, earn, week, month: week * 4, habitsMax };
  }
  function drawCalc() {
    const c = compute();
    setKids(calc,
      h('div', { class: 'kvs' },
        h('div', { class: 'kv big-kv' }, h('span', {}, 'Дать всего'), h('span', {}, dram(c.base))),
        h('div', { class: 'kv' }, h('span', { class: 'muted' }, 'он вернёт: банк · цели · подарки'), h('span', {}, c.split.bank + ' · ' + c.split.goals + ' · ' + c.split.others)),
        h('div', { class: 'kv' }, h('span', { class: 'muted' }, 'останется на руки'), h('span', {}, dram(c.split.wallet))),
        h('div', { class: 'kv big-kv' }, h('span', {}, 'Фишками максимум'), h('span', {}, dram(c.earn))),
        h('div', { class: 'kv' }, h('span', { class: 'muted' }, c.chips + ' фишек × ' + sd.chipPrice + (c.habitsMax < sd.weeklyChipLimit ? ' — по привычкам больше не набрать' : '')), h('span')),
        h('div', { class: 'kv big-kv total-line' }, h('span', {}, 'Весь бюджет недели'), h('span', {}, dram(c.week))),
        h('div', { class: 'kv' }, h('span', { class: 'muted' }, 'за 4 недели выйдет ≈'), h('span', {}, dram(c.month)))),
      sd.pWallet < 0 ? h('p', { class: 'small bad' }, 'Банк, цели и «для других» вместе больше 100% — на кошелёк ничего не остаётся.') : null);
  }
  const bar = h('div', { class: 'savebar' });
  function drawBar() {
    const d = dirty();
    if (!admin) { setKids(bar); bar.hidden = true; return; }
    bar.hidden = false;
    setKids(bar,
      h('span', { class: 'small' }, d.length ? 'Изменено полей: ' + d.length : 'Изменений нет'),
      d.length ? h('button', { type: 'button', class: 'ghost', onclick: () => { settingsDraft = null; familyReset(); render(); } }, 'Отменить') : null,
      h('button', { type: 'button', class: 'primary', disabled: d.length ? null : true, onclick: save }, 'Сохранить'));
  }
  function save() {
    const c = compute();
    if (sd.pWallet < 0) { toast('Доли банка, целей и «для других» вместе больше 100%'); return; }
    if (!(sd.coinStep > 0)) { toast('Шаг монет должен быть больше нуля'); return; }
    if (!parseCoins(sd.coinList).length) { toast('Впишите монеты через запятую, например: 500, 200, 100, 50'); return; }
    const d = dirty();
    if (!d.length) return;
    const fam = familyDirty() ? familyPatch() : null;
    if (fam && fam.error) { toast(fam.error); return; }
    if (!JK.some(k => sd['jOn_' + k])) { toast('Должна быть включена хотя бы одна копилка'); return; }
    const cfgKeys = d.filter(k => k !== 'family');
    let ok = true;
    if (cfgKeys.length) {
      const patch = {
        weeklyBase: c.base, chipPrice: sd.chipPrice, weeklyChipLimit: sd.weeklyChipLimit, weeklyBonusChipLimit: sd.weeklyBonusChipLimit,
        proportion: c.p, holidayWalletPct: sd.holiday, walletCap: sd.walletCap, topUpMaxPct: sd.topUp,
        bank: { monthlyRatePct: sd.rate, interestCap: sd.icap, lockSessions: sd.lock, minWithdraw: sd.minW },
        bonus: { perWeekPct: sd.bonusWeek, maxPct: sd.bonusMax },
        gift: { goalsPct: sd.giftGoals, walletMax: sd.giftWallet },
        coinStep: sd.coinStep, coinList: K.coinList({ coinList: parseCoins(sd.coinList) }),
        jars: jarsPatch(sd),
        weekStart: sd.weekStart,
      };
      if (fam) patch.family = fam.family;
      ok = !!add('config', { patch });
    } else if (fam) ok = !!add('config', { patch: fam });
    if (ok) { settingsDraft = null; familyReset(); toast('Сохранено'); render(); }
  }
  const HINTS = {
    money: 'Главная цифра — сколько ' + kid() + ' получает **на руки** в неделю (кошелёк).\nИз неё приложение само считает базу: на руки ÷ доля кошелька.\nНиже — весь бюджет недели: база + фишки на максимуме. Период расчёта — 4 недели.',
    chips: 'Цена фишки — сколько ' + cur() + ' стоит одна фишка.\nЛимит в неделю — сколько фишек оплачивается полностью, вместе с бонусными.\nСверх лимита: каждая лишняя фишка — за полцены, сразу в банк.\nБонусных в неделю — за особые случаи, не из списка дел.',
    week: 'С какого дня начинается неделя. Фишки относятся к неделе по своей дате.\nИтоги можно подвести в любой день: фишки, заработанные после итогов за ту же неделю, доплачиваются в следующих итогах строкой «дозаработано».\nСмена дня действует со следующей недели: переходная неделя будет на день-два короче или длиннее.',
    jars: 'Какие копилки есть у ' + kid('gen') + ' и как они называются.\nВыключенная копилка не видна на главной, на экране ребёнка и в итогах недели. Деньги в ней не пропадают: пока там что-то лежит, она видна с пометкой «выкл.».\nДоли делятся только между копилками, по которым раскладываете неделю: например, кошелёк 50% и цели 25% → 67% и 33%.\nНа итогах недели можно выбрать копилки только на эту неделю.',
    shares: 'Как делятся деньги недели по копилкам. Кошелёк — сколько осталось до 100%, считается сам.\nНа каникулах в кошелёк идёт меньше (своя доля), остальное — в копилки в тех же пропорциях.',
    bank: 'Проценты начисляются на первых итогах нового месяца и не больше чем с указанной суммы.\nКаждый взнос лежит указанное число недель, потом его можно снять.\nСнять — заявкой заранее, от минимума шагом 100.',
    goals: 'Бонус за терпение: каждая монетка в целях растёт на указанный % в неделю, до максимума. Родители добавляют бонус в день покупки цели.\nДоплата: если до цены не хватает не больше указанного % — родители могут доплатить.',
    coins: 'Какими монетами выдаёте деньги — от крупной к мелкой, через запятую. По ним приложение подсказывает, сколько каких монет дать.\nШаг — наличными выдаём суммы кратно ему, остаток копится «мелочью» в приложении. Действует с этого момента.',
    gifts: 'Подарки: указанный % — в цели, часть — в кошелёк, но не больше суммы, остальное — в банк.\nКошелёк не больше — лишнее при итогах раскладывается по копилкам.',
  };
  const group = (key, title, hint, summary, ...kids) => fold(key, h('section', { class: 'panel' }, h('div', { class: 'phead' }, h('h2', {}, title), hintBtn(title, HINTS[hint])), ...kids), summary);
  const cfg = state.config, hol = !!cfg.holidayNow || (cfg.holidays || []).some(x => x.from <= S.localIso().slice(0, 10) && S.localIso().slice(0, 10) <= x.to);
  const c0 = compute();
  const view = h('main', { class: 'wrap settings' + (admin ? '' : ' locked') },
    h('section', { class: 'panel toggle-panel' },
      h('div', { class: 'top' },
        h('div', { class: 'stack', style: 'gap:2px' }, h('h2', {}, 'Настройки'), h('span', { class: 'small muted' }, admin ? 'Можно редактировать. Выключится сам через 2 часа.' : 'Только просмотр. Включите, чтобы менять.')),
        h('button', { type: 'button', role: 'switch', 'aria-checked': String(admin), class: 'switch', 'aria-label': 'Редактирование', onclick: () => {
          if (admin && dirty().length) { toast('Сначала сохраните или отмените изменения'); return; }
          setAdmin(!admin); settingsDraft = null; familyReset(); render();
        } }, h('i')))),
    group('week', 'Неделя', 'week', sd.weekStart === 0 ? 'с воскресенья по субботу' : 'с понедельника по воскресенье',
      choice('wstart', [[1, 'С понедельника'], [0, 'С воскресенья']], sd.weekStart, v => { if (!admin) { toast('Включите редактирование'); render(); return; } sd.weekStart = v; drawBar(); })),
    fold('holiday', holidayPanel(admin), 'Каникулы: ' + (hol ? 'вкл' : 'выкл') + ((cfg.holidays || []).length ? ' · периодов ' + cfg.holidays.length : '')),
    fold('family', familyPanel(admin, () => drawBar()), kid() + ' · взрослых ' + fam().people.filter(p => !p.hidden).length + ' · ' + cur()),
    group('money', 'Деньги на неделю', 'money', 'На руки ' + dram(sd.onHand) + ' · весь бюджет ' + dram(c0.week), num('onHand', 'На руки в неделю, ' + cur()), calc),
    group('chips', 'Фишки', 'chips', dram(sd.chipPrice) + ', до ' + sd.weeklyChipLimit + ' в неделю · бонусы ' + (sd.weeklyBonusChipLimit == null ? 'без лимита' : 'до ' + sd.weeklyBonusChipLimit),
      h('div', { class: 'grid2' }, num('chipPrice', 'Цена фишки, ' + cur()), num('weeklyChipLimit', 'Лимит в неделю'), num('weeklyBonusChipLimit', 'Бонусных в неделю', 'Пусто — без лимита', true))),
    group('jars', 'Копилки', 'jars', JK.filter(k => sd['jOn_' + k]).map(k => sd['jName_' + k] || K.JAR_NAMES[k]).join(' · '), jarsRows(sd, admin, () => drawBar())),
    group('shares', 'Доли копилок, %', 'shares', 'Банк ' + sd.pBank + ' · Цели ' + sd.pGoals + ' · Для других ' + sd.pOthers + ' · Кошелёк ' + sd.pWallet,
      h('div', { class: 'grid2' }, num('pBank', 'Банк'), num('pGoals', 'Цели'), num('pOthers', 'Для других'), walletIn.field, num('holiday', 'Кошелёк на каникулах'))),
    group('bank', 'Банк', 'bank', sd.rate + '% в месяц · лежит ' + sd.lock + ' нед. · снять от ' + dram(sd.minW),
      h('div', { class: 'grid2' }, num('rate', 'Проценты в месяц, %'), num('icap', 'Проценты с суммы до, ' + cur()), num('lock', 'Взнос лежит, недель'), num('minW', 'Снять от, ' + cur()))),
    group('goals', 'Цели', 'goals', 'бонус ' + sd.bonusWeek + '% в неделю, до ' + sd.bonusMax + '% · доплата до ' + sd.topUp + '%',
      h('div', { class: 'grid2' }, num('bonusWeek', 'Бонус в неделю, %'), num('bonusMax', 'Бонус максимум, %'), num('topUp', 'Доплата родителей, % цены'))),
    group('coins', 'Монеты', 'coins', sd.coinList + ' · кратно ' + sd.coinStep, field('Монеты, ' + cur(), coinsIn), h('div', { class: 'grid2' }, num('coinStep', 'Выдаём кратно, ' + cur()))),
    group('gifts', 'Подарки и кошелёк', 'gifts', 'подарки: в цели ' + sd.giftGoals + '%, в кошелёк до ' + dram(sd.giftWallet) + ' · кошелёк до ' + dram(sd.walletCap),
      h('div', { class: 'grid2' }, num('giftGoals', 'Подарки в цели, %'), num('giftWallet', 'Подарки в кошелёк, до ' + cur()), num('walletCap', 'Кошелёк до, ' + cur()))),
    h('p', { class: 'small muted' }, 'Деньги и лимиты действуют со следующих итогов недели. Остатки копилок и «Переложить» — на главной, под копилками. Каждое изменение видно в журнале.'),
    bar);
  drawCalc(); drawBar();
  return view;
}
