// Движок: какие копилки включены, их названия и деление денег недели только по выбранным копилкам.
// Настройка — config.jars: { bank: { on, name }, goals: …, others: …, wallet: … }. Нет записи — копилка включена, название обычное.
// В записи `session` поле `jars` — по каким копилкам раскладывали эту неделю. Нет поля — по всем четырём (как раньше).
import { JARS, JAR_NAMES } from './config.js';
import { addBatch, creditBank, creditJar } from './state.js';

export { JARS };

/** Включена ли копилка в настройках. */
export function jarOn(config, k) { const j = config && config.jars && config.jars[k]; return !j || j.on !== false; }

/** Включённые копилки (по порядку банк, цели, для других, кошелёк). Хотя бы одна всегда есть. */
export function jarsOn(config) { const l = JARS.filter(k => jarOn(config, k)); return l.length ? l : ['wallet']; }

/** Название копилки: своё из настроек или обычное. */
export function jarName(config, k) { const j = config && config.jars && config.jars[k]; return (j && String(j.name || '').trim()) || JAR_NAMES[k] || k; }

/** По каким копилкам раскладывается эта неделя (из записи session). */
export function sessionJars(ev) {
  if (Array.isArray(ev.jars)) { const l = JARS.filter(k => ev.jars.includes(k)); if (l.length) return l; }
  if (ev.allToWallet) return ['wallet'];
  return JARS.slice();
}

/** Доли только по выбранным копилкам, вместе 100%. Если у всех выбранных доля 0 — поровну. */
export function pickProportion(prop, keys) {
  const sum = keys.reduce((s, k) => s + (prop[k] || 0), 0);
  const out = { bank: 0, goals: 0, others: 0, wallet: 0 };
  for (const k of keys) out[k] = sum > 0 ? (prop[k] || 0) * 100 / sum : 100 / keys.length;
  return out;
}

/** Разделить сумму по выбранным копилкам: доли вниз до целого, остаток — в кошелёк (или в последнюю выбранную). */
export function splitKeys(amount, prop, keys) {
  const out = { bank: 0, goals: 0, others: 0, wallet: 0 };
  const rest = keys.includes('wallet') ? 'wallet' : keys[keys.length - 1];
  let left = amount;
  for (const k of keys) if (k !== rest) { out[k] = Math.floor(amount * prop[k] / 100 + 1e-9); left -= out[k]; }
  out[rest] = left;
  return out;
}

/**
 * Положить деньги недели в копилку. Одна выбранная копилка — ровно, любыми монетами (80 = 50+20+10).
 * Несколько — как всегда: монетами кратно шагу, остаток копится «мелочью». Возвращает, сколько выдать монетами.
 */
export function putIn(state, key, amount, k, exact, kind) {
  if (!amount) return 0;
  if (key === 'goals' && amount > 0) addBatch(state, amount, kind !== 'gift', kind === 'gift' ? 'gift' : 'regular');
  if (exact && amount > 0) {
    if (key === 'bank') state.bank.lots.push({ amount, session: k, kind: kind || 'deposit' });
    else state[key].cash += amount;
    return amount;
  }
  if (key === 'bank') return creditBank(state, amount, k, kind || 'deposit');
  return creditJar(state, state[key], amount);
}
