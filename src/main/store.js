const { app } = require('electron');
const fs = require('fs');
const path = require('path');
const { KINDS } = require('../shared/pets');

const DEFAULTS = {
  ver: 4,
  design: {
    preset: 'amethyst', mode: 'dark', hue: 305, vivid: 70, depth: 55,
    tabs: 'top', tabShape: 'arch', density: 'cozy', frame: 8, radius: 12, font: 'onest',
    panelWidth: 340, rail: false,
    buttons: { home: false, reader: true, translate: true, star: true, shield: true, downloads: true, notes: false, pet: true },
    wallpaper: 'sakura', clock: true, fx: true, art: true, cat: true, css: '',
  },
  sel: {
    enabled: true, auto: true, smart: true, target: 'ru', provider: 'auto', currency: 'RUB',
    buttons: { translate: true, copy: true, search: true, speak: true, mark: true, note: true, quote: true, wiki: true, layout: true },
    off: [],
  },
  general: { engine: 'google', suggest: true, startup: 'restore', home: '', askDownload: false, update: true },
  privacy: { httpsOnly: false, gpc: true, clearOnExit: false, perms: {} },
  vpn: { on: false, sub: '', pick: 0 },
  adblock: { on: true, cosmetic: true, lists: { easylist: true, easyprivacy: true, ruadlist: true, counters: false, annoy: true, antiadblock: true }, custom: '', allow: [], updated: '' },
  passwords: { ask: true, fill: true, never: [] },
  dark: { sites: [] },
  reader: { size: 19, serif: true },
  widgets: { weather: true, tasks: true, timer: true },
  pet: { on: true, out: true, roam: true, talk: true, size: 'm', kind: 'cat', cheeky: 'off', names: Object.fromEntries(Object.entries(KINDS).map(([k, v]) => [k, v.name])), tints: Object.fromEntries(Object.keys(KINDS).map((k) => [k, ''])) },
  account: { settings: true, bookmarks: true, url: '', key: '' },
  weather: { name: '', lat: 0, lon: 0 },
  timer: { work: 25, rest: 5 },
  shortcuts: [
    { title: 'YouTube', url: 'https://www.youtube.com/' },
    { title: 'Почта', url: 'https://mail.google.com/' },
    { title: 'Telegram', url: 'https://web.telegram.org/' },
    { title: 'Википедия', url: 'https://ru.wikipedia.org/' },
    { title: 'GitHub', url: 'https://github.com/' },
  ],
  panel: { open: true, section: 'design' },
};

const files = {}, missing = new Set();
const timers = {};
const dir = () => app.getPath('userData');

function read(name, fallback) {
  if (name in files) return files[name];
  const p = path.join(dir(), name + '.json');
  try { files[name] = JSON.parse(fs.readFileSync(p, 'utf8')); }
  catch (e) {
    missing.add(name);
    // Повреждённый файл не затираем молча, а откладываем в сторону.
    if (e.code !== 'ENOENT') { try { fs.renameSync(p, p + '.broken'); } catch {} }
    files[name] = structuredClone(fallback);
  }
  return files[name];
}
function flush(name) {
  clearTimeout(timers[name]); delete timers[name];
  const p = path.join(dir(), name + '.json');
  try {
    fs.mkdirSync(dir(), { recursive: true });
    fs.writeFileSync(p + '.tmp', JSON.stringify(files[name]));
    fs.renameSync(p + '.tmp', p);
  } catch (e) { console.error('Не удалось сохранить', name, e.message); }
}
function save(name) { if (!timers[name]) timers[name] = setTimeout(() => flush(name), 400); }
function flushAll() { Object.keys(timers).forEach(flush); }

// Файла в этот запуск не было или он не прочитался. found: содержимое восстановлено.
const lost = (name) => missing.has(name), found = (name) => missing.delete(name);
const isObj = (x) => x && typeof x === 'object' && !Array.isArray(x);
// Берём из сохранённого только известные ключи верного типа.
function merge(def, val) {
  if (!isObj(def)) return typeof val === typeof def && Array.isArray(val) === Array.isArray(def) ? val : structuredClone(def);
  if (!Object.keys(def).length) return isObj(val) ? val : {};
  const out = {};
  for (const k of Object.keys(def)) out[k] = isObj(val) && k in val ? merge(def[k], val[k]) : structuredClone(def[k]);
  return out;
}
// Настройки первой версии: прежних фонов больше нет, а переводчик теперь выбирается сам.
function upgrade(s) {
  if (!isObj(s) || !isObj(s.design)) return s;
  // Раньше был только кот, и имя было одно.
  if (!(s.ver >= 3) && isObj(s.pet) && typeof s.pet.name === 'string') s.pet.names = { cat: s.pet.name };
  if (!(s.ver >= 2)) {
    const w = { arches: 'sakura', dunes: 'comet', light: 'clouds' }; s.design.wallpaper = w[s.design.wallpaper] || s.design.wallpaper;
    if (isObj(s.sel) && s.sel.provider === 'google') s.sel.provider = 'auto';
  }
  // Блокировщик переехал из «Приватности» в свой раздел.
  if (!(s.ver >= 4) && isObj(s.privacy)) {
    s.adblock = { ...(isObj(s.adblock) ? s.adblock : {}), on: s.privacy.block !== false, allow: Array.isArray(s.privacy.allow) ? s.privacy.allow : [] };
  }
  s.ver = 4; return s;
}
let settings;
function getSettings() {
  if (!settings) { settings = merge(DEFAULTS, upgrade(read('settings', {}))); files.settings = settings; }
  return settings;
}
function setSetting(pathStr, value) {
  const keys = String(pathStr).split('.');
  let def = DEFAULTS, cur = getSettings();
  for (const k of keys.slice(0, -1)) {
    if (!Object.hasOwn(def, k)) return false;
    def = def[k]; cur = cur[k];
  }
  const last = keys.at(-1);
  if (!isObj(def) || !Object.hasOwn(def, last)) return false;
  cur[last] = merge(def[last], value);
  save('settings');
  return true;
}
module.exports = { DEFAULTS, lost, found, read, save, flush, flushAll, getSettings, setSetting, merge, upgrade, dir };
