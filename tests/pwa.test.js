// Проверки PWA и часов: список файлов для работы без интернета, шрифты без Google, расчёт расхождения часов.
import assert from 'assert';
import { readdirSync, readFileSync, statSync } from 'fs';
import { join } from 'path';
import * as K from '../src/engine/index.js';
import { fromFirestore } from '../tools/firestore-json.mjs';

const results = [];
let failed = 0;
function test(name, fn) {
  try { fn(); results.push('✓ ' + name); }
  catch (e) { failed++; results.push('✗ ' + name + '\n    ' + e.message); process.exitCode = 1; }
}

function files(dir, re) {
  const out = [];
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) out.push(...files(p, re));
    else if (re.test(name)) out.push(p.split('\\').join('/'));
  }
  return out;
}

test('sw.js: в списке FILES ровно все файлы приложения', () => {
  const sw = readFileSync('sw.js', 'utf8');
  const m = /const FILES = \[([\s\S]*?)\];/.exec(sw);
  assert.ok(m, 'не найден список FILES в sw.js');
  const listed = [...m[1].matchAll(/'([^']+)'/g)].map(x => x[1]).sort();
  const actual = ['index.html', 'manifest.webmanifest',
    ...files('src', /\.js$/), ...files('css', /\.css$/), ...files('vendor', /\.js$/),
    ...files('fonts', /\.woff2$/), ...files('icons', /\.(png|svg)$/)].sort();
  const missing = actual.filter(f => !listed.includes(f)), extra = listed.filter(f => !actual.includes(f));
  assert.deepStrictEqual({ missing, extra }, { missing: [], extra: [] }, 'впишите/уберите файлы в FILES (sw.js)');
});

test('index.html: шрифты свои, без Google Fonts; есть манифест и иконка', () => {
  const html = readFileSync('index.html', 'utf8');
  assert.ok(!/fonts\.googleapis|fonts\.gstatic/.test(html), 'осталась ссылка на Google Fonts');
  assert.ok(html.includes('css/fonts.css'), 'нет css/fonts.css');
  assert.ok(html.includes('manifest.webmanifest'), 'нет манифеста');
  assert.ok(html.includes('apple-touch-icon'), 'нет иконки для iPhone');
  const css = readFileSync('css/fonts.css', 'utf8');
  for (const [, f] of css.matchAll(/url\(\.\.\/([^)]+)\)/g)) statSync(f);   // файл шрифта существует
});

test('manifest: имя, адрес запуска и иконки на месте', () => {
  const mf = JSON.parse(readFileSync('manifest.webmanifest', 'utf8'));
  assert.strictEqual(mf.start_url, './');
  assert.strictEqual(mf.display, 'standalone');
  for (const i of mf.icons) statSync(i.src);
  assert.ok(mf.icons.some(i => i.purpose === 'maskable'));
});

test('Часы: расхождение с сервером', () => {
  const server = 'Fri, 27 Nov 2026 10:00:00 GMT', s = Date.parse(server);
  assert.strictEqual(K.clockSkew(s, s + 1000, server), 0);
  assert.strictEqual(K.clockSkew(s + 3600e3, s + 3600e3 + 1000, server), 3600e3);
  assert.ok(Math.abs(K.clockSkew(s - 600e3, s - 600e3, server)) > K.CLOCK_LIMIT_MS);
  assert.strictEqual(K.clockSkew(1, 2, ''), null);
  assert.strictEqual(K.clockSkew(5, 2, server), null);
});

test('Часы: обычный часовой пояс семьи', () => {
  assert.strictEqual(K.offsetOf('2026-11-27T14:05:00+04:00'), '+04:00');
  assert.strictEqual(K.offsetOf('2026-11-27T14:05:00Z'), '+00:00');
  assert.strictEqual(K.offsetOf('2026-11-27'), null);
  const ev = at => ({ at });
  const list = [ev('2026-11-01T10:00:00+04:00'), ev('2026-11-02T10:00:00+04:00'), ev('2026-11-03T10:00:00+04:00'), ev('2026-11-03T11:00:00+03:00'), ev('2026-11-04T11:00:00+03:00')];
  assert.strictEqual(K.usualOffset(list), '+04:00');
  assert.strictEqual(K.usualOffset([ev('x')]), null);
  assert.strictEqual(K.usualOffset([]), null);
});

test('Точное время: запись в поясе семьи', () => {
  const ms = Date.parse('2026-11-27T10:05:30Z');
  assert.strictEqual(K.isoAt(ms, '+04:00'), '2026-11-27T14:05:30+04:00');
  assert.strictEqual(K.isoAt(ms, '-03:30'), '2026-11-27T06:35:30-03:30');
  assert.strictEqual(K.isoAt(Date.parse('2026-11-27T22:30:00Z'), '+04:00'), '2026-11-28T02:30:00+04:00');   // уже завтра
  assert.strictEqual(K.offsetMinutes('+04:00'), 240);
  assert.strictEqual(K.isoAt(ms, 'x'), null);
});

test('Монеты из настроек', () => {
  assert.deepStrictEqual(K.coins(750).map(c => c.coin + 'x' + c.count), ['500x1', '200x1', '50x1']);
  assert.deepStrictEqual(K.coins(30, [10, 5, 2, 1]).map(c => c.coin + 'x' + c.count), ['10x3']);
  assert.deepStrictEqual(K.coinList({ coinList: [1, '10', 5, 5, -2, 'x'] }), [10, 5, 1]);
  assert.deepStrictEqual(K.coinList({}), [500, 200, 100, 50, 20, 10]);
  assert.strictEqual(K.coinsText(0), '—');
});

test('Ночная копия: документ Firestore → запись журнала', () => {
  const doc = { name: 'projects/kopilki/databases/(default)/documents/ev/abc123', fields: {
    type: { stringValue: 'chip' }, seq: { integerValue: '178000000000001' }, n: { doubleValue: 1.5 }, ok: { booleanValue: true },
    x: { nullValue: null }, patch: { mapValue: { fields: { family: { mapValue: { fields: { people: { arrayValue: { values: [{ mapValue: { fields: { id: { stringValue: 'papa' } } } }] } } } } } } } },
    empty: { arrayValue: {} } } };
  assert.deepStrictEqual(fromFirestore(doc), { type: 'chip', seq: 178000000000001, n: 1.5, ok: true, x: null, patch: { family: { people: [{ id: 'papa' }] } }, empty: [], id: 'abc123' });
});

console.log('\n' + results.join('\n'));
console.log((results.length - failed) + ' из ' + results.length + ' проверок PWA и часов пройдено');
