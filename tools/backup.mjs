// Ночная копия базы (GitHub Actions, .github/workflows/backup.yml).
// Входит семейным аккаунтом (секреты KOPILKI_EMAIL / KOPILKI_PASSWORD) — те же права, что у приложения,
// читает журнал (ev) и архив (arch) и печатает JSON в том же виде, что копия по кнопке в приложении.
// Запуск: node tools/backup.mjs > backup.json   (без сети/секретов не работает — это нормально)
import { FIREBASE } from '../src/store/config.js';
import { fromFirestore } from './firestore-json.mjs';

const { KOPILKI_EMAIL: email, KOPILKI_PASSWORD: password } = process.env;
if (!email || !password) { console.error('Нет секретов KOPILKI_EMAIL / KOPILKI_PASSWORD'); process.exit(2); }

async function json(url, opts) {
  const r = await fetch(url, opts);
  const body = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(url.split('?')[0] + ' → ' + r.status + ' ' + JSON.stringify(body.error || body).slice(0, 200));
  return body;
}

const auth = await json('https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=' + FIREBASE.apiKey, {
  method: 'POST', headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ email, password, returnSecureToken: true }),
});

async function list(name) {
  const out = [];
  let token = '';
  do {
    const url = 'https://firestore.googleapis.com/v1/projects/' + FIREBASE.projectId + '/databases/(default)/documents/' + name +
      '?pageSize=300' + (token ? '&pageToken=' + encodeURIComponent(token) : '');
    const page = await json(url, { headers: { Authorization: 'Bearer ' + auth.idToken } });
    for (const d of page.documents || []) out.push(fromFirestore(d));
    token = page.nextPageToken || '';
  } while (token);
  return out;
}

const events = (await list('ev')).sort((a, b) => (a.seq || 0) - (b.seq || 0));
const arch = await list('arch').catch(e => { console.error('архив не прочитан:', e.message); return []; });
if (!events.length) { console.error('Журнал пуст — что-то не так, копию не сохраняю'); process.exit(3); }

process.stdout.write(JSON.stringify({ app: 'kidbank', format: 1, version: 'nightly', exportedAt: new Date().toISOString(), by: 'backup', events, arch }, null, 1));
const types = {};
for (const e of events) types[e.type] = (types[e.type] || 0) + 1;
const at = events.map(e => e.at).filter(Boolean).sort();
// в лог — только счётчики и даты (журнал GitHub виден всем: никаких сумм, имён и текстов)
console.error('Копия: записей ' + events.length + ', архив ' + arch.length + '; по типам: ' + JSON.stringify(types) + '; с ' + (at[0] || '—').slice(0, 10) + ' по ' + (at[at.length - 1] || '—').slice(0, 10));
