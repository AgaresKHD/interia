// Перенос из других браузеров. Чужие файлы только читаются, и всегда из временной копии.
const fs = require('fs');
const os = require('os');
const path = require('path');

const PLACES = {
  win32: (e) => { const L = e.LOCALAPPDATA || '', R = e.APPDATA || ''; return [
    ['yandex', path.join(L, 'Yandex/YandexBrowser/User Data')], ['chrome', path.join(L, 'Google/Chrome/User Data')], ['edge', path.join(L, 'Microsoft/Edge/User Data')],
    ['opera', path.join(R, 'Opera Software/Opera Stable')], ['operagx', path.join(R, 'Opera Software/Opera GX Stable')], ['firefox', path.join(R, 'Mozilla/Firefox/Profiles')],
    ['brave', path.join(L, 'BraveSoftware/Brave-Browser/User Data')], ['vivaldi', path.join(L, 'Vivaldi/User Data')], ['atom', path.join(L, 'Mail.Ru/Atom/User Data')], ['chromium', path.join(L, 'Chromium/User Data')]]; },
  darwin: (e) => { const A = path.join(e.HOME, 'Library/Application Support'); return [
    ['yandex', path.join(A, 'Yandex/YandexBrowser')], ['chrome', path.join(A, 'Google/Chrome')], ['edge', path.join(A, 'Microsoft Edge')], ['opera', path.join(A, 'com.operasoftware.Opera')], ['operagx', path.join(A, 'com.operasoftware.OperaGX')],
    ['firefox', path.join(A, 'Firefox/Profiles')], ['brave', path.join(A, 'BraveSoftware/Brave-Browser')], ['vivaldi', path.join(A, 'Vivaldi')], ['chromium', path.join(A, 'Chromium')]]; },
  linux: (e) => { const A = e.XDG_CONFIG_HOME || path.join(e.HOME, '.config'); return [
    ['yandex', path.join(A, 'yandex-browser')], ['yandex', path.join(A, 'yandex-browser-beta')], ['chrome', path.join(A, 'google-chrome')], ['edge', path.join(A, 'microsoft-edge')], ['opera', path.join(A, 'opera')],
    ['firefox', path.join(e.HOME, '.mozilla/firefox')], ['brave', path.join(A, 'BraveSoftware/Brave-Browser')], ['vivaldi', path.join(A, 'vivaldi')], ['chromium', path.join(A, 'chromium')]]; },
};
const NAMES = { yandex: 'Яндекс Браузер', chrome: 'Google Chrome', edge: 'Microsoft Edge', opera: 'Opera', operagx: 'Opera GX', firefox: 'Firefox', brave: 'Brave', vivaldi: 'Vivaldi', atom: 'Atom', chromium: 'Chromium' };
const json = (p) => { try { return JSON.parse(fs.readFileSync(p, 'utf8')); } catch { return null; } };
const here = (...p) => fs.existsSync(path.join(...p));
const web = (u) => /^https?:\/\//.test(u || '');

/** Найденные на компьютере профили: [{ id, browser, name, profile, dir, kind }] */
function sources(env = process.env, platform = process.platform) {
  const out = [];
  for (const [browser, root] of (PLACES[platform] || PLACES.linux)(env)) {
    if (!path.isAbsolute(root) || !fs.existsSync(root)) continue;
    const kind = browser === 'firefox' ? 'firefox' : 'chromium', found = [];
    let dirs = []; try { dirs = fs.readdirSync(root, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name); } catch { continue; }
    if (kind === 'firefox') { for (const d of dirs) if (here(root, d, 'places.sqlite')) found.push([d, d.replace(/^[^.]+\./, '')]); }
    else {
      const info = json(path.join(root, 'Local State'))?.profile?.info_cache || {};
      for (const d of ['', ...dirs]) if (d !== 'System Profile' && d !== 'Guest Profile' && (here(root, d, 'Bookmarks') || here(root, d, 'History'))) found.push([d, info[d]?.name || (d && d !== 'Default' ? d : '')]);
    }
    for (const [d, profile] of found) out.push({ id: browser + ':' + path.join(root, d), browser, name: NAMES[browser], profile: found.length > 1 ? profile || 'Основной' : '', dir: path.join(root, d), kind });
  }
  return out;
}

// Открытый браузер держит базу занятой, поэтому читаем копию вместе с её журналами.
function withDB(file, f) {
  if (!fs.existsSync(file)) return null;
  const { DatabaseSync } = require('node:sqlite'), tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'interia-')); let db;
  try {
    const to = path.join(tmp, 'db'); fs.copyFileSync(file, to);
    for (const x of ['-wal', '-journal']) if (fs.existsSync(file + x)) try { fs.copyFileSync(file + x, to + x); } catch {}
    db = new DatabaseSync(to); return f(db);
  } finally { try { db?.close(); } catch {} fs.rmSync(tmp, { recursive: true, force: true }); }
}

const LIMIT = 5000;
function history(src) {
  const sql = src.kind === 'firefox'
    ? `SELECT url, title, visit_count AS n, CAST(last_visit_date / 1000 AS REAL) AS time FROM moz_places WHERE hidden = 0 AND last_visit_date > 0 AND url LIKE 'http%' ORDER BY last_visit_date DESC LIMIT ${LIMIT}`
    : `SELECT url, title, visit_count AS n, CAST(last_visit_time / 1000 - 11644473600000 AS REAL) AS time FROM urls WHERE hidden = 0 AND last_visit_time > 0 AND url LIKE 'http%' ORDER BY last_visit_time DESC LIMIT ${LIMIT}`;
  const l = withDB(path.join(src.dir, src.kind === 'firefox' ? 'places.sqlite' : 'History'), (db) => db.prepare(sql).all()) || [];
  return l.filter((x) => web(x.url)).map((x) => ({ url: x.url, title: x.title || '', n: Math.max(1, x.n), time: Math.min(Date.now(), Math.round(x.time)) }));
}

function bookmarks(src) {
  if (src.kind === 'firefox') return withDB(path.join(src.dir, 'places.sqlite'), (db) => {
    const dirs = new Map(db.prepare('SELECT id, parent, title, guid FROM moz_bookmarks WHERE type = 2').all().map((x) => [x.id, x]));
    const folder = (id) => { const p = []; for (let d; (d = dirs.get(id)) && p.length < 20; id = d.parent) if (!/_{4,}$/.test(d.guid)) p.unshift(d.title || 'Без названия'); return p.join(' / '); };
    return db.prepare("SELECT p.url, b.title, b.parent, CAST(b.dateAdded / 1000 AS REAL) AS time FROM moz_bookmarks b JOIN moz_places p ON p.id = b.fk WHERE b.type = 1 ORDER BY b.parent, b.position").all()
      .filter((x) => web(x.url)).map((x) => ({ url: x.url, title: x.title || x.url, folder: folder(x.parent), time: Math.round(x.time) || Date.now() }));
  }) || [];
  const file = path.join(src.dir, 'Bookmarks'); if (!fs.existsSync(file)) return [];
  const out = [], walk = (n, path) => {
    if (n?.type === 'url') { if (web(n.url)) out.push({ url: n.url, title: n.name || n.url, folder: path.join(' / '), time: Math.round(Number(n.date_added) / 1000 - 11644473600000) || Date.now() }); }
    else for (const c of n?.children || []) walk(c, c.type === 'folder' ? [...path, c.name || 'Без названия'] : path);
  };
  for (const r of Object.values(JSON.parse(fs.readFileSync(file, 'utf8')).roots || {})) walk(r, []);
  return out;
}

// Значки закладок лежат у Chromium в отдельной базе готовыми PNG.
function icons(src, list) {
  if (src.kind === 'firefox') return;
  try {
    withDB(path.join(src.dir, 'Favicons'), (db) => {
      const q = db.prepare('SELECT b.image_data AS d FROM icon_mapping m JOIN favicon_bitmaps b ON b.icon_id = m.icon_id WHERE m.page_url = ? AND b.width BETWEEN 16 AND 32 ORDER BY b.width DESC');
      for (const x of list) { const r = q.all(x.url).find((y) => y.d && y.d.length < 2900); if (r) x.favicon = 'data:image/png;base64,' + Buffer.from(r.d).toString('base64'); }
    });
  } catch {}
}

/** Самые посещаемые сайты, по одному адресу на сайт. */
function top(list, n = 6) {
  const by = new Map();
  for (const x of list) { let u; try { u = new URL(x.url); } catch { continue; } const h = u.hostname.replace(/^www\./, ''), o = by.get(h) || { n: 0, url: u.origin + '/', title: '' }; o.n += x.n; if (u.pathname === '/' && !u.search && x.title) o.title = x.title; by.set(h, o); }
  return [...by].filter(([, o]) => o.n > 2).sort((a, b) => b[1].n - a[1].n).slice(0, n).map(([h, o]) => ({ title: (o.title && o.title.split(/\s[—–|:-]\s/)[0].length <= 22 ? o.title.split(/\s[—–|:-]\s/)[0] : h).slice(0, 40), url: o.url }));
}

/* ---------- Файлы ---------- */
/** CSV по правилам: кавычки, переносы строк внутри поля, запятая или точка с запятой. */
function csv(text) {
  text = text.replace(/^\uFEFF/, ''); const first = text.slice(0, text.search(/\r?\n|$/)), sep = first.split(';').length > first.split(',').length ? ';' : ',';
  const rows = []; let row = [], cell = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += c; }
    else if (c === '"' && !cell) q = true;
    else if (c === sep) { row.push(cell); cell = ''; }
    else if (c === '\n') { row.push(cell.replace(/\r$/, '')); rows.push(row); row = []; cell = ''; }
    else cell += c;
  }
  if (cell || row.length) { row.push(cell.replace(/\r$/, '')); rows.push(row); }
  return rows.filter((r) => r.some(Boolean));
}
const COLS = { url: /^(url|login_uri|website|web site|site|address|адрес|сайт|web_?address)$/i, user: /^(username|login|login_username|user|login name|логин|имя пользователя)$/i, pass: /^(password|login_password|пароль)$/i, note: /^(note|notes|comment|заметка|комментарий)$/i, name: /^(name|title|название)$/i };
/** Пароли из файла любого из браузеров: [{ url, user, pass, note }] или null, если это не тот файл. */
function passwords(text) {
  const rows = csv(text), head = (rows.shift() || []).map((x) => x.trim()), at = {};
  for (const k in COLS) at[k] = head.findIndex((x) => COLS[k].test(x));
  if (at.url < 0 || at.pass < 0) return null;
  const v = (r, k) => (at[k] < 0 ? '' : r[at[k]] || '');
  return rows.map((r) => { let url = v(r, 'url').trim(); if (url && !/^[a-z][\w+.-]*:/i.test(url)) url = 'https://' + url; return { url, user: v(r, 'user'), pass: v(r, 'pass'), note: v(r, 'note') }; }).filter((x) => web(x.url) && x.pass);
}
const plain = (s) => s.replace(/<[^>]*>/g, '').replace(/&(?:#(\d+)|#x([\da-f]+)|(amp|lt|gt|quot|apos|nbsp));/gi, (_m, d, x, n) => (d ? String.fromCodePoint(+d) : x ? String.fromCodePoint(parseInt(x, 16)) : { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' }[n.toLowerCase()])).trim();
/** Закладки из HTML-файла, который умеет сохранять любой браузер. */
function bookmarksHTML(text) {
  if (!/NETSCAPE-Bookmark-file|<DL>/i.test(text)) return null;
  const out = [], path = []; let next = null;
  for (const m of text.matchAll(/<H3([^>]*)>([\s\S]*?)<\/H3>|<A\s([^>]*)>([\s\S]*?)<\/A>|<DL>|<\/DL>/gi)) {
    if (m[2] !== undefined) next = /PERSONAL_TOOLBAR_FOLDER|UNFILED_BOOKMARKS_FOLDER/i.test(m[1]) ? '' : plain(m[2]);
    else if (m[4] !== undefined) { const url = plain((m[3].match(/HREF="([^"]*)"/i) || [])[1] || ''), t = +(m[3].match(/ADD_DATE="(\d+)"/i) || [])[1]; if (web(url)) out.push({ url, title: plain(m[4]) || url, folder: path.filter(Boolean).join(' / '), time: t ? t * 1000 : Date.now() }); }
    else if (/^<DL/i.test(m[0])) { path.push(next || ''); next = null; } else path.pop();
  }
  return out;
}

/** Добавляет новое к старому без повторов. */
function mergeBookmarks(have, add) { const seen = new Set(have.map((x) => x.url)), fresh = add.filter((x) => !seen.has(x.url) && seen.add(x.url)); have.push(...fresh); return fresh.length; }
function mergeHistory(have, add) {
  const by = new Map(have.map((x) => [x.url, x])); let n = 0;
  for (const x of add) { const o = by.get(x.url); if (!o) { by.set(x.url, x); n++; } else { o.time = Math.max(o.time, x.time); o.n = Math.max(o.n, x.n); o.title = o.title || x.title; } }
  const all = [...by.values()].sort((a, b) => b.time - a.time).slice(0, LIMIT); have.splice(0, have.length, ...all); return n;
}
module.exports = { sources, history, bookmarks, icons, top, csv, passwords, bookmarksHTML, mergeBookmarks, mergeHistory };
