// Блокировщик на движке AdGuard (@adguard/tsurlfilter, GPL-3.0).
// Сетевые правила (запросы), косметика (скрытие элементов) и скриптлеты
// (##+js(...) и #%#) берутся из движка. Списки лежат в assets/filters
// и могут обновляться из интернета в папку данных программы.
const fs = require('fs');
const path = require('path');

const LISTS = [
  { id: 'easylist', name: 'EasyList', desc: 'Реклама на большинстве сайтов', file: 'easylist.txt', url: 'https://easylist-downloads.adblockplus.org/easylist.txt' },
  { id: 'easyprivacy', name: 'EasyPrivacy', desc: 'Трекеры, счётчики, аналитика', file: 'easyprivacy.txt', url: 'https://easylist-downloads.adblockplus.org/easyprivacy.txt' },
  { id: 'ruadlist', name: 'RU AdList', desc: 'Реклама на русскоязычных сайтах', file: 'ruadlist.txt', url: 'https://easylist-downloads.adblockplus.org/advblock.txt' },
  { id: 'counters', name: 'Счётчики RU', desc: 'Счётчики посещаемости', file: 'counters.txt', url: 'https://easylist-downloads.adblockplus.org/cntblock.txt' },
  { id: 'annoy', name: 'Fanboy Annoyances', desc: 'Баннеры кук, подписки, соцсети', file: 'fanboy-annoyances.txt', url: 'https://easylist-downloads.adblockplus.org/fanboy-annoyance.txt' },
  { id: 'antiadblock', name: 'Анти-антиреклама', desc: 'Снимает плашки «отключите блокировщик»', file: 'antiadblock.txt', url: 'https://easylist-downloads.adblockplus.org/antiadblockfilters.txt' },
];
const CUSTOM_ID = 900;

let T = null;               // модуль движка (ES-модуль, грузится через import())
let engine = null;          // готовый движок с правилами
let gen = 0;                // номер сборки: устаревшие сборки не применяются
let S = () => ({}), set = () => {}, userDir = () => null;
let ruleCount = 0;
let cssCache = new Map();
let statsData = { total: 0, day: '', today: 0, sites: {} }, statTimer = null;

const hostOf = (u) => { try { return new URL(u).hostname.toLowerCase(); } catch { return ''; } };

function reqType(type) {
  const R = T.RequestType;
  return ({ mainFrame: R.Document, subFrame: R.SubDocument, stylesheet: R.Stylesheet, script: R.Script, image: R.Image, font: R.Font, media: R.Media, xhr: R.XmlHttpRequest, ping: R.Ping, websocket: R.WebSocket, object: R.Object, popup: R.Document })[type] ?? R.Other;
}

function readList(id) {
  const d = userDir(); const f = d && path.join(d, 'filters', id + '.txt');
  if (f && fs.existsSync(f)) return fs.readFileSync(f, 'utf8');
  const l = LISTS.find((x) => x.id === id);
  const bf = path.join(__dirname, '..', 'assets', 'filters', l.file);
  return fs.existsSync(bf) ? fs.readFileSync(bf, 'utf8') : '';
}

function sources() {
  const ab = S().adblock || {}, on = ab.lists || {};
  const filters = LISTS.filter((l) => on[l.id] !== false).map((l, i) => ({ id: i + 1, content: readList(l.id) }));
  if (ab.custom && ab.custom.trim()) filters.push({ id: CUSTOM_ID, content: ab.custom });
  return filters;
}

// Пересборка движка. Пока идёт сборка, работает прежний движок.
async function rebuild() {
  if (!T) T = await import('@adguard/tsurlfilter');
  const my = ++gen;
  const filters = sources();
  ruleCount = filters.reduce((n, f) => n + f.content.split('\n').filter((l) => l && l[0] !== '!' && l[0] !== '[').length, 0);
  const e = await T.Engine.createAsync({ filters });
  if (my !== gen) return;
  engine = e; cssCache = new Map();
}

// Ждём, пока движок будет готов (нужно тестам и первому открытию страниц).
let loading = null;
function load() { if (!loading) loading = rebuild(); return loading; }

function shouldBlock(url, type, pageUrl) {
  if (!engine || !/^(https?|wss?):/i.test(url)) return false;
  const rt = reqType(type);
  if (rt === T.RequestType.Document) return false;
  let req; try { req = new T.Request(url, pageUrl || null, rt); } catch { return false; }
  const b = engine.matchRequest(req).getBasicResult();
  return !!b && !b.isAllowlist();
}

// Для проверки и отладки: какое правило сработало на запрос.
function explain(url, type, pageUrl) {
  if (!engine) return null;
  const b = engine.matchRequest(new T.Request(url, pageUrl || null, reqType(type))).getBasicResult();
  return b ? { text: b.originalRuleText || b.ruleText || (b.pattern && b.pattern.pattern) || '?', list: b.filterListId, allow: b.isAllowlist() } : null;
}

// Косметика и скриптлеты для страницы: CSS для скрытия и скрипты, которые выполняются после загрузки DOM.
function cosmeticFor(pageUrl) {
  const none = { css: '', js: '' };
  if (!engine || !/^https?:/.test(pageUrl || '')) return none;
  if (cssCache.has(pageUrl)) return cssCache.get(pageUrl);
  let out = none;
  try {
    const c = engine.getCosmeticResult(new T.Request(pageUrl, null, T.RequestType.Document), T.CosmeticOption.CosmeticOptionAll);
    const sels = new Set();
    for (const r of [...c.elementHiding.generic, ...c.elementHiding.specific]) {
      if (r.isAllowlist() || r.isExtendedCss()) continue;
      const s = r.getContent(); if (s && s.length < 400) sels.add(s);
    }
    const js = [];
    for (const r of [...c.JS.generic, ...c.JS.specific]) { try { const s = r.getScript({ debug: false }); if (s) js.push(s); } catch {} }
    out = {
      css: [...sels].map((s) => `${s}{display:none!important}`).join(''),
      js: js.join('\n;'),
    };
  } catch {}
  if (cssCache.size > 500) cssCache.clear();
  cssCache.set(pageUrl, out);
  return out;
}

function loadStats() {
  if (!userDir()) return;
  try { statsData = { ...statsData, ...JSON.parse(fs.readFileSync(path.join(userDir(), 'adstats.json'), 'utf8')) }; } catch {}
  const day = new Date().toISOString().slice(0, 10);
  if (statsData.day !== day) { statsData.day = day; statsData.today = 0; }
}
function saveStats() { if (!userDir()) return; try { fs.mkdirSync(userDir(), { recursive: true }); fs.writeFileSync(path.join(userDir(), 'adstats.json'), JSON.stringify(statsData)); } catch {} }
function hit(host) {
  statsData.total++; statsData.today++;
  if (host) statsData.sites[host] = (statsData.sites[host] || 0) + 1;
  if (!statTimer) statTimer = setTimeout(() => { statTimer = null; saveStats(); }, 5000);
}
function stats() {
  const ab = S().adblock || {};
  return {
    total: statsData.total, today: statsData.today,
    sites: Object.entries(statsData.sites).sort((a, b) => b[1] - a[1]).slice(0, 10).map(([h, n]) => ({ host: h, n })),
    rules: ruleCount, updated: ab.updated || '',
    lists: LISTS.map((l) => ({ id: l.id, name: l.name, desc: l.desc, on: (ab.lists || {})[l.id] !== false, custom: !!userDir() && fs.existsSync(path.join(userDir(), 'filters', l.id + '.txt')) })),
  };
}

async function updateLists() {
  const ab = S().adblock || {};
  const failed = [];
  let ok = 0;
  if (!userDir()) return { ok: 0, failed: LISTS.map((l) => l.name) };
  for (const l of LISTS) {
    if ((ab.lists || {})[l.id] === false) continue;
    try {
      const r = await fetch(l.url, { signal: AbortSignal.timeout(30000) });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      const text = await r.text();
      if (!text.includes('##') && !text.includes('||')) throw new Error('Не список');
      fs.mkdirSync(path.join(userDir(), 'filters'), { recursive: true });
      fs.writeFileSync(path.join(userDir(), 'filters', l.id + '.txt'), text);
      ok++;
    } catch { failed.push(l.name); }
  }
  if (ok) { await rebuild(); set('adblock.updated', new Date().toISOString().slice(0, 10)); }
  return { ok, failed };
}

function init(get, setFn, dir) {
  S = get; set = setFn; userDir = dir;
  loadStats();
  loading = rebuild();
  return loading;
}
function reload() { loading = rebuild(); return loading; }

module.exports = { init, load, reload, shouldBlock, explain, cosmeticFor, hit, stats, updateLists, LISTS };
