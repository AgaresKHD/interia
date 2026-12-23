// Хранилище паролей: один файл, целиком зашифрованный ключом системы (DPAPI, Связка ключей, libsecret).
const { safeStorage } = require('electron');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const store = require('./store');

let list = null, loading = null, writing = Promise.resolve(), locked = '';
const file = () => path.join(store.dir(), 'passwords.dat');

function load() {
  return (loading ??= (async () => {
    let raw; try { raw = fs.readFileSync(file()); } catch (e) { if (e.code !== 'ENOENT') locked = 'Файл с паролями не читается'; return (list = []); }
    try { list = JSON.parse((await safeStorage.decryptStringAsync(raw)).result); }
    // Чужой или испорченный файл не затираем: пока он на месте, новые пароли не пишутся.
    catch { list = []; locked = 'Пароли зашифрованы другой учётной записью или другим компьютером, открыть их здесь нельзя'; }
    return list;
  })());
}
function save() {
  if (locked) return Promise.reject(new Error(locked));
  const job = async () => { const buf = await safeStorage.encryptStringAsync(JSON.stringify(list)); fs.mkdirSync(store.dir(), { recursive: true }); fs.writeFileSync(file() + '.tmp', buf, { mode: 0o600 }); fs.renameSync(file() + '.tmp', file()); };
  return (writing = writing.then(job, job));
}
/** Можно ли хранить, и насколько надёжно. */
async function state() {
  await load();
  const ok = await safeStorage.isAsyncEncryptionAvailable().catch(() => false);
  return { ok: ok && !locked, error: locked || (ok ? '' : 'Система не дала ключ для шифрования'), weak: process.platform === 'linux' && safeStorage.getSelectedStorageBackend() === 'basic_text' };
}

const hostOf = (u) => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return ''; } };
const IP = /^[\d.]+$|:/;
/** Насколько запись подходит странице: 2 тот же сайт, 1 его поддомен или основной домен, 0 нет. */
function fits(entry, page) {
  let a, b; try { a = new URL(entry.url); b = new URL(page); } catch { return 0; }
  if (!/^https?:$/.test(b.protocol) || (a.protocol === 'https:' && b.protocol !== 'https:')) return 0;
  const x = hostOf(entry.url), y = hostOf(page); if (x === y) return a.port === b.port ? 2 : 0;
  if (IP.test(x) || IP.test(y) || !x.includes('.') || !y.includes('.')) return 0;
  return y.endsWith('.' + x) || x.endsWith('.' + y) ? 1 : 0;
}
async function find(page) { return (await load()).map((e) => ({ e, r: fits(e, page) })).filter((x) => x.r).sort((a, b) => b.r - a.r || (b.e.used || 0) - (a.e.used || 0)).map((x) => x.e); }
const same = (a, b) => hostOf(a.url) === hostOf(b.url) && a.user === b.user;

async function put(x) {
  const l = await load(); if (locked) throw new Error(locked);
  const old = x.id ? l.find((e) => e.id === x.id) : l.find((e) => same(e, x));
  if (old) Object.assign(old, { url: x.url, user: x.user, pass: x.pass, note: x.note ?? old.note, time: Date.now() });
  else l.unshift({ id: crypto.randomUUID(), url: x.url, user: x.user || '', pass: x.pass, note: x.note || '', time: Date.now() });
  await save(); return !old;
}
/** Перенос пачкой. Уже сохранённые здесь пароли важнее чужих. */
async function add(items) {
  const l = await load(), was = l.length, seen = new Set(l.map((e) => hostOf(e.url) + '\n' + e.user)); let skipped = 0;
  for (const x of items) { const k = hostOf(x.url) + '\n' + x.user; if (seen.has(k)) { skipped++; continue; } seen.add(k); l.push({ id: crypto.randomUUID(), url: x.url, user: x.user, pass: x.pass, note: x.note || '', time: Date.now() }); }
  try { if (l.length > was) await save(); } catch (e) { l.length = was; throw e; }
  return { added: l.length - was, skipped };
}
async function remove(id) { const l = await load(), i = l.findIndex((e) => e.id === id); if (i >= 0) { l.splice(i, 1); await save(); } }
async function get(id) { return (await load()).find((e) => e.id === id); }
async function used(e) { e.used = Date.now(); save().catch(() => {}); }

const ABC = 'abcdefghijkmnopqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789-_!#';
/** Случайный пароль, в котором точно есть буквы обоих видов, цифра и знак. */
function invent(n = 18) { for (;;) { const p = Array.from({ length: n }, () => ABC[crypto.randomInt(ABC.length)]).join(''); if (/[a-z]/.test(p) && /[A-Z]/.test(p) && /\d/.test(p) && /[-_!#]/.test(p)) return p; } }
const cell = (s) => (/[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s);
async function toCSV() { return 'name,url,username,password,note\r\n' + (await load()).map((e) => [hostOf(e.url), e.url, e.user, e.pass, e.note || ''].map(cell).join(',')).join('\r\n') + '\r\n'; }
module.exports = { load, state, find, fits, put, add, remove, get, used, invent, toCSV, hostOf, wait: () => writing };
