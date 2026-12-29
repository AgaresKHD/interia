const { app, BrowserWindow, WebContentsView, Notification, ipcMain, session, protocol, net, dialog, shell, nativeTheme, clipboard, ClipboardItem, desktopCapturer, safeStorage } = require('electron');
const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');
const store = require('./store');
const Theme = require('../shared/theme');
const { Tabs, HOME, READER, PARTITION_PRIVATE } = require('./tabs');
const { ENGINES, searchURL, asURL } = require('./address');
const { translate, translateBlocks, setFetch, checkAll } = require('./translate');
const { needsTranslation, base } = require('./lang');
const { smart } = require('./smart');
const { wiki } = require('./wiki');
const blocker = require('./blocker');
const vpnSvc = require('./vpn-service');
let vpn = null;
const { swapLayout } = require('../shared/keys');
const tools = require('./page-tools');
const meteo = require('./weather');
const makeTimer = require('./timer');
const makeMenus = require('./menus');
const imp = require('./import');
const pw = require('./passwords');
const makeUpdater = require('./updater');
const makePet = require('./pet');
const agent = require('./agent');
const makeCloud = require('./cloud');
const makeProfiles = require('./profiles');
const makeBrowser = require('./default-browser');
const openGate = require('./gate');

const ROOT = path.join(__dirname, '..');
app.setName('Interia');
if (process.env.INTERIA_DATA) app.setPath('userData', process.env.INTERIA_DATA);
// Параметры после «--» пришли вместе со ссылкой из чужой программы, им не верим.
const ARGS = process.argv.slice(1), OWN = ARGS.includes('--') ? ARGS.slice(0, ARGS.indexOf('--')) : ARGS;
const profiles = makeProfiles(app.getPath('userData')), start = profiles.boot(OWN);
fs.mkdirSync(start.dir, { recursive: true }); app.setPath('userData', start.dir); app.setPath('sessionData', start.dir);
protocol.registerSchemesAsPrivileged([{ scheme: 'interia', privileges: { standard: true, secure: true, supportFetchAPI: true } }]);
app.userAgentFallback = agent.setup(app.userAgentFallback, app.getVersion());

let win, overlay, tabs, menus, updater, pet, cloud, browser, gate, quitting = false;
const S = () => store.getSettings();
const tokens = () => Theme.build(S().design);
const icons = JSON.parse(fs.readFileSync(path.join(ROOT, 'assets/icons.json'), 'utf8'));
const brands = JSON.parse(fs.readFileSync(path.join(ROOT, 'assets/brands.json'), 'utf8'));
const send = (wc, ch, ...a) => { if (wc && !wc.isDestroyed()) wc.send(ch, ...a); };
const toUI = (ch, ...a) => { if (win && !win.isDestroyed()) send(win.webContents, ch, ...a); };
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

/* ---------- Данные ---------- */
const history = {
  all: () => store.read('history', []),
  visit(url, title) {
    if (!/^(https?|file):/.test(url)) return;
    const l = this.all(), i = l.findIndex((x) => x.url === url), old = i >= 0 ? l.splice(i, 1)[0] : { n: 0, title: '' };
    l.unshift({ url, title: old.title || title || '', time: Date.now(), n: old.n + 1 });
    if (l.length > 5000) l.length = 5000;
    store.save('history'); toUI('changed', 'history');
  },
  title(tab, title) { if (tab.private) return; const e = this.all().find((x) => x.url === tab.url); if (e) { e.title = title; store.save('history'); } },
};
const bookmarks = {
  all: () => store.read('bookmarks', []),
  has(url) { return this.all().some((b) => b.url === url); },
  toggle(b) {
    const l = this.all(), i = l.findIndex((x) => x.url === b.url);
    if (i >= 0) l.splice(i, 1); else l.unshift({ url: b.url, title: b.title || b.url, favicon: (b.favicon || '').length < 4000 ? b.favicon : '', time: Date.now() });
    store.save('bookmarks'); toUI('changed', 'bookmarks'); tabs.changed(); cloud?.touch(); return i < 0;
  },
};
const notes = {
  all: () => store.read('notes', []),
  add(n) { const e = { id: uid(), kind: 'note', text: '', url: '', title: '', time: Date.now(), ...n }; this.all().unshift(e); store.save('notes'); toUI('changed', 'notes'); return e; },
  remove(id) { const l = this.all(), i = l.findIndex((x) => x.id === id); if (i >= 0) l.splice(i, 1); store.save('notes'); toUI('changed', 'notes'); },
};
const plainURL = (u) => u.split('#')[0];

/* ---------- Вопросы сайтов ---------- */
const permNames = {
  camera: 'Камера', microphone: 'Микрофон', geolocation: 'Местоположение', notifications: 'Уведомления', 'clipboard-read': 'Чтение буфера обмена',
  midi: 'MIDI-устройства', midiSysex: 'MIDI-устройства', 'idle-detection': 'Отслеживание бездействия', 'window-management': 'Управление окнами', 'display-capture': 'Показ экрана', 'storage-access': 'Доступ к кукам', openExternal: 'Внешние приложения',
};
const prompts = {
  items: [],
  ask(p) { return new Promise((done) => { this.items.push({ id: uid(), done, ...p }); this.push(); }); },
  answer(id, val) { const i = this.items.findIndex((x) => x.id === id); if (i >= 0) { const [p] = this.items.splice(i, 1); p.done(val); this.push(); } },
  // Вопрос о пароле переживает переход: его задают как раз после входа на сайт.
  dropTab(tabId, closing) { for (const p of this.items.filter((x) => x.tabId === tabId && (closing || leaves(x)))) this.answer(p.id, null); },
  push() { toUI('prompts', this.items.map(({ done, ...p }) => p)); },
};
const leaves = (p) => p.kind !== 'password';
const AUTO = new Set(['fullscreen', 'pointerLock', 'clipboard-sanitized-write', 'keyboardLock', 'mediaKeySystem', 'background-sync', 'accessibility-events', 'sensors']);
const permKeys = (perm, d) => (perm === 'media' ? (d.mediaTypes?.length ? d.mediaTypes : d.mediaType && d.mediaType !== 'unknown' ? [d.mediaType] : ['video', 'audio']).map((m) => (m === 'video' ? 'camera' : 'microphone')) : [perm]);
const originOf = (u) => { try { return new URL(u).origin; } catch { return ''; } };
function setPerm(origin, key, val) {
  const all = structuredClone(S().privacy.perms), o = all[origin] || (all[origin] = {});
  if (val) o[key] = val; else delete o[key];
  if (!Object.keys(o).length) delete all[origin];
  set('privacy.perms', all);
}
async function askPermission(wc, perm, d) {
  if (AUTO.has(perm)) return true;
  if (!(perm in permNames) && perm !== 'media') return false;
  const origin = originOf(d.requestingUrl || wc.getURL()), tab = tabs.byWC(wc), keys = permKeys(perm, d);
  if (!origin || origin === 'null') return false;
  const saved = S().privacy.perms[origin] || {};
  if (perm !== 'openExternal') {
    if (keys.some((k) => saved[k] === 'deny')) return false;
    if (keys.every((k) => saved[k] === 'allow')) return true;
  }
  const what = perm === 'openExternal' ? `хочет открыть приложение по ссылке «${String(d.externalURL).slice(0, 60)}»` : 'запрашивает доступ: ' + keys.map((k) => permNames[k].toLowerCase()).join(', ');
  const a = await prompts.ask({ kind: 'permission', tabId: tab?.id, host: new URL(origin).host, text: what, remember: perm !== 'openExternal' });
  if (a === null || a === undefined) return false;
  if (perm !== 'openExternal' && !tab?.private) keys.forEach((k) => setPerm(origin, k, a ? 'allow' : 'deny'));
  return !!a;
}

/* ---------- Сессии ---------- */
const httpOK = new Set();
const isLocal = (h) => h === 'localhost' || /^(\d+\.){3}\d+$/.test(h) || h.endsWith('.local') || !h.includes('.');
function setupSession(ses) {
  ses.setPermissionRequestHandler((wc, perm, cb, d) => { askPermission(wc, perm, d).then(cb, () => cb(false)); });
  ses.setPermissionCheckHandler((_wc, perm, origin, d) => AUTO.has(perm) || permKeys(perm, d).every((k) => S().privacy.perms[originOf(origin)]?.[k] === 'allow'));
  ses.setDisplayMediaRequestHandler(async (_r, cb) => {
    const src = await desktopCapturer.getSources({ types: ['screen', 'window'], thumbnailSize: { width: 0, height: 0 } }).catch(() => []);
    let picked = false;
    const menu = require('electron').Menu.buildFromTemplate([{ label: 'Что показать?', enabled: false }, ...src.map((s) => ({ label: s.name, click: () => { picked = true; cb({ video: s }); } }))]);
    menu.popup({ window: win, callback: () => setTimeout(() => { if (!picked) try { cb({}); } catch {} }, 50) });
  });
  ses.webRequest.onBeforeRequest((d, cb) => {
    const p = S().privacy, tab = tabs?.list.find((t) => t.view?.webContents.id === d.webContentsId);
    if (d.resourceType === 'mainFrame' && p.httpsOnly && d.url.startsWith('http:')) {
      const u = new URL(d.url); if (!isLocal(u.hostname) && !httpOK.has(u.hostname)) { u.protocol = 'https:'; return cb({ redirectURL: u.href }); }
    }
    if (d.resourceType === 'mainFrame' && d.method === 'GET') { const to = agent.fullSignIn(d.url); if (to) return cb({ redirectURL: to }); }
    const ab = S().adblock;
    if (tab && ab.on) {
      let h = ''; try { h = new URL(tab.pending || tab.url).hostname; } catch {}
      if (!ab.allow.includes(h) && blocker.shouldBlock(d.url, d.resourceType, tab.pending || tab.url)) { tab.blocked++; blocker.hit(h); tabs.changed(); return cb({ cancel: true }); }
    }
    cb({});
  });
  ses.webRequest.onBeforeSendHeaders((d, cb) => { const h = d.requestHeaders, ua = h['User-Agent']; if (S().privacy.gpc) h['Sec-GPC'] = '1'; if (agent.ours(ua)) h['User-Agent'] = agent.agentFor(d.url); cb({ requestHeaders: h }); });
  ses.on('will-download', (_e, item, wc) => downloads.start(item, wc, ses !== session.defaultSession));
  ses.protocol.handle('interia', (req) => {
    const u = new URL(req.url);
    const name = path.basename(u.pathname) || 'index.html';
    let f;
    if (u.pathname.startsWith('/assets/')) f = path.join(ROOT, 'assets', path.normalize(u.pathname.slice(8)).replace(/^(\.\.[\\/])+/, ''));
    else if (['/theme.js', '/pets.js'].includes(u.pathname)) f = path.join(ROOT, 'shared' + u.pathname);
    else if (u.pathname === '/wallpaper') f = path.join(store.dir(), 'wallpaper');
    else if (['newtab', 'error', 'reader', 'assistant'].includes(u.host)) f = path.join(ROOT, 'pages', name === 'index.html' ? u.host + '.html' : name);
    if (!f || (!f.startsWith(ROOT) && !f.startsWith(store.dir())) || !fs.existsSync(f)) return new Response('Нет такой страницы', { status: 404 });
    return net.fetch(pathToFileURL(f).href);
  });
}

/* ---------- Загрузки ---------- */
const downloads = {
  live: new Map(),
  all: () => store.read('downloads', []),
  start(item, wc, priv) {
    const name = item.getFilename() || 'download', dir = app.getPath('downloads');
    if (S().general.askDownload) item.setSaveDialogOptions({ defaultPath: path.join(dir, name) });
    else {
      const { name: b, ext } = path.parse(name); let p = path.join(dir, name);
      const taken = new Set([...this.live.values()].map((x) => x.getSavePath()));
      for (let i = 1; fs.existsSync(p) || taken.has(p); i++) p = path.join(dir, `${b} (${i})${ext}`);
      item.setSavePath(p);
    }
    const e = { id: uid(), name, path: item.getSavePath(), url: item.getURL(), size: item.getTotalBytes(), got: 0, state: 'progress', time: Date.now(), private: priv };
    this.live.set(e.id, item); this.all().unshift(e); if (this.all().length > 300) this.all().length = 300;
    let last = 0;
    const push = (force) => { if (force || Date.now() - last > 200) { last = Date.now(); toUI('changed', 'downloads'); toUI('downloading', this.summary()); } };
    item.on('updated', (_e, st) => { e.got = item.getReceivedBytes(); e.size = item.getTotalBytes(); e.path = item.getSavePath(); e.state = item.isPaused() ? 'paused' : st === 'interrupted' ? 'interrupted' : 'progress'; push(); });
    item.once('done', (_e, st) => {
      this.live.delete(e.id); e.path = item.getSavePath(); e.name = path.basename(e.path || name); e.got = item.getReceivedBytes(); e.state = st === 'completed' ? 'done' : st; e.time = Date.now();
      if (st === 'cancelled' && !e.path) this.all().splice(this.all().indexOf(e), 1);
      store.save('downloads'); push(true);
      if (st !== 'cancelled') toast(st === 'completed' ? `Скачано: ${e.name}` : `Не скачалось: ${e.name}`);
    });
    push(true);
    const t = tabs.byWC(wc); if (t && !wc.getURL()) tabs.close(t.id);
  },
  summary() { let got = 0, size = 0; for (const i of this.live.values()) { got += i.getReceivedBytes(); size += i.getTotalBytes(); } return { n: this.live.size, part: size ? got / size : 0 }; },
  act(id, what) {
    const e = this.all().find((x) => x.id === id), item = this.live.get(id); if (!e) return;
    if (what === 'pause') item?.pause(); if (what === 'resume') item?.resume(); if (what === 'cancel') item?.cancel();
    if (what === 'open' && e.state === 'done') shell.openPath(e.path).then((err) => err && toast('Файл не открылся. Возможно, его переместили или удалили'));
    if (what === 'show') shell.showItemInFolder(e.path);
    if (what === 'retry') { this.act(id, 'remove'); session.defaultSession.downloadURL(e.url); }
    if (what === 'remove') { item?.cancel(); const l = this.all(), i = l.indexOf(e); if (i >= 0) l.splice(i, 1); store.save('downloads'); toUI('changed', 'downloads'); }
  },
};

/* ---------- Пароли ---------- */
// После отправки формы ждём, пока поле пароля исчезнет: значит, вход удался и пароль верный.
const PASS_LEFT = `[...document.querySelectorAll('input[type=password]')].some((e) => e.offsetWidth > 0 && e.offsetHeight > 0 && getComputedStyle(e).visibility !== 'hidden')`;
async function offerPassword(t, origin, user, pass) {
  const c = S().passwords, host = pw.hostOf(origin); if (!t.id || t.private || !c.ask || !host || c.never.includes(host) || !pass) return;
  if (!user && t.login && pw.fits({ url: t.login.origin }, origin)) user = t.login.user;
  const mine = (t.saving = {}), known = (await pw.find(origin)).filter((e) => e.user === user);
  if (known.some((e) => e.pass === pass) || !(await pw.state()).ok) return;
  let gone = false;
  for (let i = 0; i < 6 && !gone; i++) {
    await new Promise((r) => setTimeout(r, 1300)); if (t.saving !== mine || !tabs.get(t.id)) return; if (t.loading) continue;
    const frames = t.view.webContents.mainFrame.framesInSubtree;
    gone = !(await Promise.all(frames.map((f) => Promise.race([f.executeJavaScript(PASS_LEFT), new Promise((r) => setTimeout(r, 800, false))]).catch(() => false)))).some(Boolean);
  }
  if (!gone || t.saving !== mine) return;
  prompts.items.filter((p) => p.kind === 'password' && p.tabId === t.id).forEach((p) => prompts.answer(p.id, null));
  const old = known.find((e) => pw.fits(e, origin) === 2), a = await prompts.ask({ kind: 'password', tabId: t.id, host, user, update: !!old });
  if (a === 'never') return set('passwords.never', [...S().passwords.never, host]);
  if (a !== true) return;
  try { await pw.put({ id: old?.id, url: old?.url || origin + '/', user, pass }); toUI('changed', 'passwords'); toast(old ? 'Пароль обновлён' : 'Пароль сохранён'); } catch { toast('Пароль не сохранился: система не дала его зашифровать'); }
}
const savePath = (name, ext, label) => dialog.showSaveDialog(win, { defaultPath: path.join(app.getPath('documents'), name + '.' + ext), filters: [{ name: label, extensions: [ext] }] });
const passwordUI = {
  async list(q = '') { q = String(q).toLowerCase(); return { ...(await pw.state()), items: (await pw.load()).filter((e) => (pw.hostOf(e.url) + ' ' + e.user).toLowerCase().includes(q)).map((e) => ({ id: e.id, host: pw.hostOf(e.url), url: e.url, user: e.user })).sort((a, b) => a.host.localeCompare(b.host)) }; },
  async get(id) { const e = await pw.get(id); return e && { url: e.url, user: e.user, pass: e.pass, note: e.note }; },
  async put(x) {
    const url = asURL(String(x.url)); if (!url || !/^https?:/.test(url)) return { error: 'Впишите адрес сайта, например vk.com' }; if (!x.pass) return { error: 'Впишите пароль' };
    try { await pw.put({ id: x.id, url, user: String(x.user), pass: String(x.pass), note: String(x.note || '') }); toUI('changed', 'passwords'); return {}; } catch (e) { return { error: e.message }; }
  },
  async remove(id) { await pw.remove(id).catch(() => toast('Не удалось удалить')); toUI('changed', 'passwords'); },
  async copy(id, what) {
    const e = await pw.get(id); if (!e) return; await clipboard.writeText(what === 'user' ? e.user : e.pass); toast(what === 'user' ? 'Логин скопирован' : 'Пароль скопирован, через минуту сотрётся из буфера обмена');
    if (what !== 'user') setTimeout(async () => { if ((await clipboard.readText().catch(() => '')) === e.pass) clipboard.writeText(''); }, 6e4);
  },
  invent: () => pw.invent(),
  async export() {
    const r = await savePath('interia-пароли', 'csv', 'Таблица CSV'); if (r.canceled) return;
    try { fs.writeFileSync(r.filePath, await pw.toCSV(), { mode: 0o600 }); toast('Файл готов. Он не зашифрован: удалите его сразу после переноса'); } catch { toast('Файл не сохранился'); }
  },
};

/* ---------- Перенос из других браузеров ---------- */
let lastFile = null;
const importUI = {
  sources: () => imp.sources().map(({ dir, ...s }) => ({ ...s, brand: brands.icons[{ chrome: 'googlechrome', firefox: 'firefoxbrowser' }[s.browser] || s.browser] })),
  look(id) {
    const s = imp.sources().find((x) => x.id === id); if (!s) return { error: 'Этого профиля больше нет' };
    const part = (f) => { try { return f(); } catch { return null; } }, h = part(() => imp.history(s));
    return { bookmarks: part(() => imp.bookmarks(s).length), history: h && h.length, sites: h && imp.top(h).length };
  },
  run(id, want) {
    const s = imp.sources().find((x) => x.id === id), out = {}; if (!s) return { error: 'Этого профиля больше нет' };
    const part = (k, f) => { if (want[k]) try { out[k] = f(); } catch { out[k] = null; } };
    let h; const hist = () => (h ??= imp.history(s));
    part('bookmarks', () => { const l = imp.bookmarks(s); imp.icons(s, l); return addBookmarks(l); });
    // Сначала плитки: слияние историй меняет счётчики.
    part('sites', () => { const l = S().shortcuts, have = new Set(l.map((x) => pw.hostOf(x.url))), add = imp.top(hist()).filter((x) => !have.has(pw.hostOf(x.url))).slice(0, 24 - l.length); if (add.length) set('shortcuts', [...l, ...add]); return add.length; });
    part('history', () => { const n = imp.mergeHistory(history.all(), hist()); store.save('history'); toUI('changed', 'history'); return n; });
    return out;
  },
  async file(what) {
    const r = await dialog.showOpenDialog(win, { properties: ['openFile'], defaultPath: app.getPath('downloads'), filters: what === 'passwords' ? [{ name: 'Таблица с паролями', extensions: ['csv', 'zip'] }] : [{ name: 'Закладки', extensions: ['html', 'htm'] }] });
    return r.canceled ? null : importFile(what, r.filePaths[0]);
  },
  forget() { if (!lastFile) return false; try { fs.unlinkSync(lastFile); lastFile = null; return true; } catch { return false; } },
};
function addBookmarks(l) { const n = imp.mergeBookmarks(bookmarks.all(), l); store.save('bookmarks'); cloud?.touch(); toUI('changed', 'bookmarks'); tabs.changed(); return n; }
async function importFile(what, file) {
  if (/\.zip$/i.test(file)) return { error: 'Это архив. Сохраните пароли ещё раз и выберите «В текстовый файл».' };
  let text; try { if (fs.statSync(file).size > 5e7) throw 0; text = fs.readFileSync(file, 'utf8'); } catch { return { error: 'Файл не читается' }; }
  if (what !== 'passwords') { const l = imp.bookmarksHTML(text); return l ? { added: addBookmarks(l), total: l.length } : { error: 'Это не файл закладок' }; }
  const l = imp.passwords(text); if (!l) return { error: 'В файле нет столбцов с адресом и паролем. Нужен файл CSV, который сохранил браузер.' };
  try { const r = await pw.add(l); lastFile = file; toUI('changed', 'passwords'); return { ...r, total: l.length }; } catch { return { error: (await pw.state()).error || 'Пароли не сохранились' }; }
}

/* ---------- Слой поверх страниц: подсказки и сообщения ---------- */
let overlayMode = null, toastTimer;
const closed = () => !win || win.isDestroyed() || !overlay?.webContents || overlay.webContents.isDestroyed();
function showOverlay(mode, rect, data) {
  if (closed()) return;
  overlayMode = mode; send(overlay.webContents, 'overlay', mode, data, tokens(), S().design);
  overlay.setBounds(rect); overlay.setVisible(true); raiseOverlay();
}
function hideOverlay(mode) { if (!mode || overlayMode === mode) { overlayMode = null; if (!closed()) overlay.setVisible(false); } }
function raiseOverlay() { pet?.raise(); if (!closed()) win.contentView.addChildView(overlay); }
// Облачко кота и сердечки. Подсказки и сообщения важнее, их кот не перебивает.
const bubble = {
  show(rect, data) { if (overlayMode && overlayMode !== 'pet') return false; showOverlay('pet', rect, data); return true; },
  move(rect) { if (overlayMode === 'pet' && !closed()) overlay.setBounds(rect); }, hide() { hideOverlay('pet'); },
};
function toast(text) {
  if (closed() || overlayMode === 'suggest') return;
  const s = tabs.slot, w = Math.min(540, s.width - 24); if (w < 100) return;
  showOverlay('toast', { x: Math.round(s.x + (s.width - w) / 2), y: s.y + s.height - 72, width: w, height: 60 }, text);
  clearTimeout(toastTimer); toastTimer = setTimeout(() => hideOverlay('toast'), 3200);
}

/* ---------- Действия ---------- */
const act = {
  focusAddress() { if (closed()) return; win.webContents.focus(); toUI('focus-address'); },
  find() { win.webContents.focus(); toUI('find'); },
  star() { const t = tabs.active; if (t && /^(https?|file):/.test(t.url) && !t.error) toast(bookmarks.toggle(t) ? 'Добавлено в закладки' : 'Удалено из закладок'); },
  translatePage() {
    const t = tabs.active; if (!t || !/^(https?|file):/.test(t.url) || t.error) return toast('Эту страницу переводить не нужно');
    t.view.webContents.send('page:cmd', t.translated ? 'restore-page' : 'translate-page', S().sel.target);
  },
  async shot() {
    const t = tabs.active; if (!t?.view) return;
    try {
      const img = await t.view.webContents.capturePage();
      const p = path.join(app.getPath('downloads'), `Interia ${new Date().toLocaleString('sv').replace(/:/g, '-')}.png`);
      fs.writeFileSync(p, img.toPNG()); await clipboard.write([new ClipboardItem({ 'image/png': new Blob([img.toPNG()], { type: 'image/png' }) })]); toast('Снимок в папке загрузок и в буфере обмена');
    } catch { toast('Снимок не получился. Проверьте доступ к папке загрузок'); }
  },
  async fullShot() {
    const t = tabs.active; if (!t?.view) return;
    try {
      const { png, cut } = await tools.fullShot(t.view.webContents);
      fs.writeFileSync(path.join(app.getPath('downloads'), `Interia, вся страница ${new Date().toLocaleString('sv').replace(/:/g, '-')}.png`), png);
      toast(cut ? 'Страница очень длинная: сохранено начало, в папке загрузок' : 'Вся страница сохранена в папке загрузок');
    } catch { toast('Снимок не получился. Закройте инструменты разработчика и попробуйте ещё раз'); }
  },
  async reader() {
    const t = tabs.active; if (!t?.view) return;
    if (t.reader) return tabs.leaveReader(t);
    if (!/^https?:/.test(t.url) || t.error) return toast('Режим чтения работает на страницах сайтов');
    const a = await tools.article(t.view.webContents).catch(() => null);
    if (!a) return toast('Здесь нет длинного текста для чтения');
    for (const id of articles.keys()) if (!tabs.get(id)) articles.delete(id);
    articles.set(t.id, { ...a, url: t.url }); t.view.webContents.loadURL(READER + '?u=' + encodeURIComponent(t.url)).catch(() => {});
  },
  dark() {
    const t = tabs.active; let h = ''; try { h = new URL(t.url).hostname; } catch {}
    if (!h || !/^https?:/.test(t.url) || t.error || t.reader) return toast('Затемнять можно только страницы сайтов');
    const l = S().dark.sites, on = !l.includes(h); set('dark.sites', on ? [...l, h] : l.filter((x) => x !== h));
  },
  split(id) { if (tabs.paired(tabs.activeId) && !id) tabs.unpair(); else tabs.pair(id); },
  async pdf() {
    const wc = tabs.active?.view?.webContents; if (!wc) return;
    const r = await dialog.showSaveDialog(win, { defaultPath: path.join(app.getPath('downloads'), (tabs.active.title || 'Страница').replace(/[\\/:*?"<>|]/g, ' ').slice(0, 80) + '.pdf'), filters: [{ name: 'PDF', extensions: ['pdf'] }] });
    if (r.canceled) return;
    try { fs.writeFileSync(r.filePath, await wc.printToPDF({ printBackground: true })); toast('PDF сохранён'); } catch { toast('Не удалось сохранить PDF'); }
  },
  async savePage(t) {
    const r = await dialog.showSaveDialog(win, { defaultPath: path.join(app.getPath('downloads'), (t.title || 'Страница').replace(/[\\/:*?"<>|]/g, ' ').slice(0, 80) + '.html') });
    if (!r.canceled) t.view.webContents.savePage(r.filePath, 'HTMLComplete').then(() => toast('Страница сохранена'), () => toast('Не удалось сохранить страницу'));
  },
  async pip() {
    const ok = await tabs.active?.view?.webContents.executeJavaScript(`(async()=>{if(document.pictureInPictureElement){await document.exitPictureInPicture();return true}
      const v=[...document.querySelectorAll('video')].filter(v=>v.readyState>0).sort((a,b)=>(b.offsetWidth*b.offsetHeight)-(a.offsetWidth*a.offsetHeight))[0];
      if(!v)return false;v.disablePictureInPicture=false;await v.requestPictureInPicture();return true})()`, true).catch(() => false);
    if (!ok) toast('На странице нет видео, которое можно вынести');
  },
  about() { dialog.showMessageBox(win, { title: 'Interia', message: 'Interia ' + app.getVersion(), detail: `Chromium ${process.versions.chrome}\nElectron ${process.versions.electron}` }); },
  resetDesign() { set('design', store.DEFAULTS.design); },
  confirmLeave: () => dialog.showMessageBoxSync(win, { type: 'question', buttons: ['Уйти', 'Остаться'], defaultId: 1, cancelId: 1, message: 'Уйти со страницы?', detail: 'Несохранённые изменения могут пропасть.' }) === 0,
};

// Рассылает открытым вкладкам, у каких сайтов тёмный вид включён или снят.
function applyDark(before) {
  const now = S().dark.sites;
  for (const t of tabs.list) { let h = ''; try { h = new URL(t.url).hostname; } catch {} if (t.view && !t.reader && now.includes(h) !== before.includes(h)) t.view.webContents.send('page:cmd', 'dark', now.includes(h)); }
}
const articles = new Map();
const timer = makeTimer({
  settings: S, changed: () => pushNewtabs(),
  done(phase) {
    const text = phase === 'work' ? 'Время вышло. Отдохните ' + S().timer.rest + ' мин' : 'Отдых окончен';
    toast(text); if (Notification.isSupported()) new Notification({ title: 'Interia', body: text, icon: path.join(ROOT, 'assets/icon.png') }).show();
  },
});
// «Заблокировать элемент» из контекстного меню: правило пишется в свои правила.
async function blockElement(t, x, y) {
  const wc = t?.view?.webContents; if (!wc || wc.isDestroyed()) return;
  let host = ''; try { host = new URL(t.url).hostname; } catch {}
  if (!host || !/^https?:/.test(t.url)) return toast('Элементы блокируются только на сайтах');
  const js = `(() => { const el = document.elementFromPoint(${Math.round(x)}, ${Math.round(y)});
    if (!el || el === document.documentElement) return '';
    const clean = (c) => /^[-_a-zA-Z0-9]+$/.test(c);
    const one = (e) => { if (e.id && document.querySelectorAll('#' + CSS.escape(e.id)).length === 1) return '#' + CSS.escape(e.id);
      let s = e.tagName.toLowerCase();
      const cls = typeof e.className === 'string' ? e.className.trim().split(/\\s+/).filter(clean).slice(0, 2) : [];
      if (cls.length) s += '.' + cls.join('.');
      const p = e.parentElement;
      if (p) { const sib = [...p.children].filter((k) => k.tagName === e.tagName); if (sib.length > 1) s += ':nth-of-type(' + (sib.indexOf(e) + 1) + ')'; }
      return s; };
    let sel = one(el), p = el.parentElement, d = 0;
    while (p && p !== document.body && d < 2 && !sel.startsWith('#')) { sel = one(p) + ' > ' + sel; p = p.parentElement; d++; }
    return sel; })()`;
  let sel = ''; try { sel = await wc.executeJavaScript(js, true); } catch {}
  if (!sel) return toast('Не удалось выбрать элемент');
  const cur = S().adblock.custom || '';
  set('adblock.custom', (cur ? cur + '\n' : '') + host + '##' + sel);
  wc.insertCSS(`${sel}{display:none!important}`).catch(() => {});
  toast('Элемент скрыт. Правило — в «Реклама» → «Свои правила»');
}
function set(p, v) { const dark = S().dark.sites; if (store.setSetting(p, v)) { cloud?.touch(); applySettings(p); if (p.startsWith('dark')) applyDark(dark); if (p.startsWith('adblock.')) blocker.reload(); } }
function applySettings(p = '') {
  if (closed()) return;
  const s = S();
  if (!p || p.startsWith('design')) {
    nativeTheme.themeSource = s.design.mode;
    win.setBackgroundColor(tokens().frame);
    pushNewtabs();
  }
  if (/^(shortcuts|general|widgets|weather|timer|reader|pet)/.test(p)) pushNewtabs();
  if (p.startsWith('pet')) pet?.apply();
  toUI('settings', s); tabs.changed();
}
// Значок сайта ищется по адресу, от точного поддомена к общему: mail.google.com раньше google.com.
function brandOf(url) { let h = ''; try { h = new URL(url).hostname; } catch {} for (; h.includes('.'); h = h.slice(h.indexOf('.') + 1)) if (brands.hosts[h]) return brands.icons[brands.hosts[h]]; return null; }
const newtabData = (tab) => ({ tokens: tokens(), design: S().design, shortcuts: S().shortcuts.map((x) => ({ ...x, brand: brandOf(x.url) })), engine: ENGINES[S().general.engine].name, private: !!tab?.private, icons, widgets: S().widgets, city: S().weather.name, tasks: store.read('tasks', []), timer: timer.state(), reader: S().reader, pet: S().pet });
function pushNewtabs() { if (closed()) return; for (const t of tabs.list) if (t.view && t.view.webContents.getURL().startsWith('interia:')) { t.view.setBackgroundColor(tokens().frame); send(t.view.webContents, 'newtab:data', newtabData(t)); } }

/* ---------- Подсказки в адресной строке ---------- */
let suggestSeq = 0;
async function suggest(q) {
  q = q.trim(); const seq = ++suggestSeq; if (!q) return { seq, items: [] };
  const lq = q.toLowerCase(), engine = S().general.engine, url = asURL(q), out = [], seen = new Set();
  const add = (x) => { const k = x.go || 'tab' + x.tabId; if (!seen.has(k)) { seen.add(k); out.push(x); } };
  const s = await smart(q, S().sel.currency, net.fetch).catch(() => null);
  if (s && s.kind !== 'link') add({ icon: 'calculator', title: s.value, sub: q, copy: s.copy || s.value.replace(/^[=≈]\s*/, ''), go: 'copy' });
  add(url ? { icon: 'globe', title: q, sub: 'Перейти', go: url } : { icon: 'search', title: q, sub: ENGINES[engine].name, go: searchURL(q, engine) });
  const strip = (u) => u.replace(/^https?:\/\/(www\.)?/, '');
  const hit = (x) => { const u = strip(x.url).toLowerCase(), t = (x.title || '').toLowerCase(); return u.startsWith(lq) ? 3 : t.includes(lq) ? 2 : u.includes(lq) ? 1 : 0; };
  const priv = tabs.active?.private;
  tabs.list.filter((t) => t.id !== tabs.activeId && t.private === !!priv && !t.url.startsWith('interia:') && hit(t)).slice(0, 2).forEach((t) => add({ icon: 'layers', title: t.title || t.url, sub: 'Открытая вкладка', tabId: t.id }));
  bookmarks.all().filter(hit).slice(0, 2).forEach((b) => add({ icon: 'star', title: b.title, sub: strip(b.url), go: b.url }));
  const now = Date.now();
  history.all().map((h) => ({ h, r: hit(h) })).filter((x) => x.r).map((x) => ({ ...x, r: x.r * 4 + Math.min(6, Math.log2(x.h.n + 1) * 2) - Math.min(4, (now - x.h.time) / 6e8) }))
    .sort((a, b) => b.r - a.r).slice(0, 4).forEach(({ h }) => add({ icon: 'history', title: h.title || strip(h.url), sub: strip(h.url), go: h.url }));
  if (S().general.suggest && !priv && !url && q.length < 80 && !/[:@]/.test(q)) {
    try {
      const j = await (await net.fetch(ENGINES[engine].s + encodeURIComponent(q), { signal: AbortSignal.timeout(1200) })).json();
      (j[1] || []).filter((x) => typeof x === 'string' && x.toLowerCase() !== lq).slice(0, 5).forEach((x) => add({ icon: 'search', title: x, sub: '', go: searchURL(x, engine) }));
    } catch {}
  }
  return { seq, items: out.slice(0, 9) };
}

/* ---------- IPC: интерфейс ---------- */
function onUI(ch, f) {
  const ok = (e) => win && (e.sender === win.webContents || e.sender === overlay?.webContents);
  ipcMain.handle('ui:' + ch, (e, ...a) => { if (!ok(e)) throw new Error('Нет доступа'); return f(...a); });
}
const CLOUD = { in: 'signIn', up: 'signUp', out: 'signOut', pass: 'password', forget: 'forget', connect: 'connect', disconnect: 'disconnect', sync: 'sync' };
function registerUI() {
  const at = (p) => (p ? { x: Math.round(p.x), y: Math.round(p.y) } : undefined);
  for (const [k, f] of Object.entries(passwordUI)) onUI('pw-' + k, f);
  for (const [k, f] of Object.entries(importUI)) onUI('import-' + k, f);
  onUI('update', (what) => { if (!updater) return { on: false }; if (['check', 'load', 'install'].includes(what)) updater[what](); return updater.state(); });
  onUI('cloud', async (what, ...a) => { if (!cloud) return { state: {} }; const f = Object.hasOwn(CLOUD, what) && cloud[CLOUD[what]]; const r = f ? await f(...a) : {}; return { ...r, state: cloud.state() }; });
  onUI('browser', (what) => browser[what === 'make' ? 'make' : 'state']());
  onUI('vpn', (what, ...a) => (vpn && vpn[what] ? vpn[what](...a) : vpn ? vpn.state() : {}));
  onUI('adblock', (what) => ({ stats: () => blocker.stats(), update: () => blocker.updateLists() }[what]?.()));
  onUI('profile', (what, ...a) => {
    const me = profiles.state().id, DO = {
      create: (o) => { const r = profiles.create(o); if (!r.error && r.id !== me) { profiles.enter(r.id); reopen([profiles.ticket(r.id)]); } return r; },
      open: (id, pass) => { const c = profiles.check(id, pass); if (c.ok && id !== me) { profiles.enter(id); reopen([profiles.ticket(id)]); } return c; },
      edit: (o) => profiles.edit(o), password: (...x) => profiles.password(...x), ask: (v) => profiles.ask(v), lock: () => reopen(['--pick']),
      remove: (pass) => { const c = profiles.check(me, pass); if (!c.ok) return c; const r = profiles.remove(me); if (r.self) reopen([]); return r; },
    };
    const r = Object.hasOwn(DO, what) ? DO[what](...a) : null; return what === 'state' ? profiles.state() : { ...r, state: profiles.state() };
  });
  onUI('init', () => ({ settings: S(), icons, state: tabs.state(), platform: process.platform, engines: Object.fromEntries(Object.entries(ENGINES).map(([k, v]) => [k, v.name])), version: app.getVersion(), chrome: process.versions.chrome }));
  onUI('set', (p, v) => set(p, v));
  onUI('slot', (r) => { const n = (x) => Math.max(0, Math.round(+x || 0)); tabs.slot = { x: n(r.x), y: n(r.y), width: n(r.width), height: n(r.height), radius: n(r.radius) }; tabs.layout(); pet?.wake(); });
  onUI('pet', (what, x) => ({ toggle: () => pet.toggle(), cookie: () => pet.give('cookie'), ball: () => pet.give('ball'), menu: () => pet.menu(at(x)) }[what]?.(), pet.state()));
  onUI('titlebar', (o) => { if (process.platform !== 'darwin') try { win.setTitleBarOverlay({ color: o.color, symbolColor: o.symbolColor, height: Math.round(o.height) }); } catch {} });
  onUI('go', (q) => tabs.go(q));
  onUI('open', (url, o = {}) => (asURL(url) ? tabs.create(url, { active: !o.background }) && undefined : undefined));
  onUI('tab', (what, id, x) => {
    const t = tabs.get(id ?? tabs.activeId);
    ({ new: () => tabs.create(), activate: () => tabs.activate(id), close: () => tabs.close(id), move: () => tabs.move(id, x), mute: () => tabs.mute(t), back: () => tabs.back(), forward: () => tabs.forward(), reload: () => tabs.reload(), stop: () => tabs.active?.view.webContents.stop(), focus: () => tabs.focus(), home: () => tabs.load(tabs.active, asURL(S().general.home) || HOME), zoom0: () => tabs.zoom(tabs.active, 0) }[what] || (() => {}))();
  });
  onUI('menu', (what, p, id) => ({ main: () => menus.main(at(p)), tab: () => menus.tab(id, at(p)), site: () => menus.site(at(p)) }[what]?.()));
  onUI('act', (what) => ({ star: act.star, translate: act.translatePage, shot: act.shot, fullShot: act.fullShot, reader: act.reader, dark: act.dark, split: () => act.split(), pdf: act.pdf, pip: act.pip, find: act.find }[what]?.()));
  onUI('part', (v) => tabs.part(v));
  onUI('qr', (text) => { try { return tools.qr(String(text).slice(0, 1200)); } catch { return null; } });
  onUI('copy', (text) => clipboard.writeText(String(text)));
  onUI('translate-test', () => checkAll(S().sel.target));
  onUI('city', async (name) => { try { const c = await meteo.findCity(String(name).slice(0, 80)); if (c) set('weather', c); return c ? { name: c.name } : { error: 'Такой город не нашёлся' }; } catch { return { error: 'Сервис погоды не ответил' }; } });
  onUI('find', (text, o = {}) => { const wc = tabs.active?.view?.webContents; if (!wc) return; if (!text) { wc.stopFindInPage('keepSelection'); tabs.active.find = null; tabs.changed(); if (o.close) tabs.focus(); } else wc.findInPage(text, { forward: !o.back, findNext: !o.next }); });
  onUI('answer', (id, v) => prompts.answer(id, v));
  onUI('suggest', suggest);
  onUI('suggest-show', (rect, data) => showOverlay('suggest', { x: Math.round(rect.x), y: Math.round(rect.y), width: Math.round(rect.width), height: Math.round(rect.height) }, data));
  onUI('suggest-hide', () => hideOverlay('suggest'));
  onUI('suggest-pick', (it) => { hideOverlay('suggest'); toUI('suggest-picked'); if (it.tabId) tabs.activate(it.tabId); else if (it.copy) { clipboard.writeText(it.copy); toast('Скопировано: ' + it.copy); } else if (asURL(it.go)) { tabs.load(tabs.active, it.go); tabs.focus(); } });
  onUI('list', (name, q = '') => {
    q = q.toLowerCase(); const l = { history, bookmarks, notes, downloads }[name]?.all() || [];
    return l.filter((x) => !q || ((x.title || '') + (x.url || '') + (x.text || '') + (x.name || '') + (x.folder || '')).toLowerCase().includes(q)).slice(0, name === 'bookmarks' ? 5000 : 300);
  });
  onUI('list-remove', (name, key) => {
    if (name === 'notes') return notes.remove(key);
    if (name === 'bookmarks') { if (bookmarks.has(key)) bookmarks.toggle({ url: key }); return; }
    if (name === 'history') { const l = history.all(), i = l.findIndex((x) => x.url === key); if (i >= 0) l.splice(i, 1); store.save('history'); toUI('changed', 'history'); }
  });
  onUI('note', (id, text) => { const n = id && notes.all().find((x) => x.id === id); if (n) { n.text = String(text); store.save('notes'); } else return notes.add({ text: String(text) }); });
  onUI('download', (id, what) => downloads.act(id, what));
  onUI('clear', async (what) => {
    if (what === 'history') { history.all().length = 0; store.save('history'); toUI('changed', 'history'); toast('История очищена'); }
    if (what === 'cookies') { await session.defaultSession.clearStorageData(); toast('Куки и данные сайтов удалены'); }
    if (what === 'cache') { await session.defaultSession.clearCache(); toast('Кэш очищен'); }
    if (what === 'downloads') { const l = downloads.all(); for (let i = l.length; i--;) if (!downloads.live.has(l[i].id)) l.splice(i, 1); store.save('downloads'); toUI('changed', 'downloads'); }
  });
  onUI('wallpaper', async () => {
    const r = await dialog.showOpenDialog(win, { properties: ['openFile'], filters: [{ name: 'Картинки', extensions: ['jpg', 'jpeg', 'png', 'webp', 'avif', 'gif'] }] });
    if (r.canceled) return; fs.copyFileSync(r.filePaths[0], path.join(store.dir(), 'wallpaper')); set('design.wallpaper', 'custom:' + Date.now());
  });
  onUI('theme-export', async () => {
    const r = await dialog.showSaveDialog(win, { defaultPath: path.join(app.getPath('documents'), 'interia-тема.json'), filters: [{ name: 'Тема Interia', extensions: ['json'] }] });
    if (!r.canceled) { fs.writeFileSync(r.filePath, JSON.stringify({ interiaTheme: 1, ...S().design }, null, 2)); toast('Тема сохранена'); }
  });
  onUI('theme-import', async () => {
    const r = await dialog.showOpenDialog(win, { properties: ['openFile'], filters: [{ name: 'Тема Interia', extensions: ['json'] }] });
    if (r.canceled) return;
    try { const j = JSON.parse(fs.readFileSync(r.filePaths[0], 'utf8')); if (!j.interiaTheme) throw 0; store.upgrade({ design: j }); set('design', cleanDesign(j)); toast('Тема применена'); } catch { toast('Это не файл темы Interia'); }
  });
  onUI('design-reset', () => set('design', store.DEFAULTS.design));
}
function cleanDesign(j) {
  const d = store.merge(store.DEFAULTS.design, j), c = (k, a, b) => { d[k] = Math.min(b, Math.max(a, d[k])); }, one = (k, l) => { if (!l.includes(d[k])) d[k] = l[0]; };
  c('hue', 0, 360); c('vivid', 0, 100); c('depth', 0, 100); c('frame', 0, 24); c('radius', 0, 28); c('panelWidth', 300, 480);
  one('mode', ['dark', 'light']); one('tabs', ['top', 'left']); one('tabShape', ['arch', 'pill', 'flat']); one('density', ['cozy', 'compact']); one('font', ['onest', 'unbounded', 'system']);
  if (!Theme.walls[d.wallpaper] && !['none', 'daily'].includes(d.wallpaper)) d.wallpaper = store.DEFAULTS.design.wallpaper;
  return d;
}

/* ---------- IPC: страницы ---------- */
const popupTab = (wc) => ({ private: wc.session === session.fromPartition(PARTITION_PRIVATE), url: wc.getURL() });
function onPage(ch, f) {
  ipcMain.handle('page:' + ch, (e, ...a) => {
    if (!e.senderFrame) throw new Error('Нет страницы');
    return f(tabs.byWC(e.sender) || popupTab(e.sender), ...a, e);
  });
}
function registerPages() {
  const str = (s, n) => String(s).slice(0, n);
  onPage('cfg', (t) => {
    const s = S().sel; let h = ''; try { h = new URL(t.url).hostname; } catch {}
    return { dark: S().dark.sites.includes(h), sel: { ...s, off: undefined, enabled: s.enabled && !s.off.includes(h) }, tokens: tokens(), icons, private: t.private, engine: ENGINES[S().general.engine].name };
  });
  onPage('needs', (_t, text, hint) => needsTranslation(str(text, 5000), S().sel.target, str(hint || '', 12)));
  onPage('translate', async (_t, text, to) => { try { return await translate(str(text, 5000), str(to, 8), S().sel.provider); } catch { return { error: 'Ни один из трёх переводчиков не ответил. Проверьте интернет; если он есть, загляните в панель: «Выделенный текст», «Проверить переводчики».' }; } });
  // Адрес берём у самого фрейма, а не со слов страницы. Пароль уходит только после выбора в списке.
  const from = (a) => a.at(-1).senderFrame.origin;
  onPage('pw-list', async (t, ...a) => (S().passwords.fill ? (await pw.find(from(a))).slice(0, 8).map((e) => ({ id: e.id, user: e.user, host: pw.hostOf(e.url) })) : []));
  onPage('pw-get', async (_t, id, ...a) => { const e = (await pw.find(from(a))).find((x) => x.id === id); if (!e) return null; pw.used(e); return { user: e.user, pass: e.pass }; });
  onPage('pw-new', () => pw.invent());
  onPage('pw-user', (t, user, ...a) => { if (!t.private) t.login = { user: str(user, 300), origin: from(a) }; });
  onPage('field', (t, r) => pet?.field(t, r && typeof r === 'object' ? r : null));
  onPage('pw-seen', (t, user, pass, ...a) => { offerPassword(t, from(a), str(user, 300), str(pass, 1000)).catch(() => {}); });
  onPage('layout', (_t, text) => swapLayout(str(text, 20000)));
  onPage('dark', (t, on) => { t.dark = !!on; tabs.changed(); });
  onPage('batch', async (_t, blocks, to) => {
    if (!Array.isArray(blocks) || blocks.length > 100 || !blocks.every((b) => Array.isArray(b) && b.length && b.length <= 60)) return null;
    try { return await translateBlocks(blocks.map((b) => b.map((x) => str(x, 5000))), str(to, 8), S().sel.provider); } catch { return null; }
  });
  onPage('translated', (t, on, err) => { t.translated = !!on; tabs.changed(); if (err) toast(str(err, 200)); });
  onPage('smart', (_t, text) => (S().sel.smart ? smart(str(text, 300), S().sel.currency, net.fetch) : null));
  onPage('copy', (_t, text) => clipboard.writeText(str(text, 1e6)));
  onPage('search', (t, text) => { tabs.create(searchURL(str(text, 500), S().general.engine), { private: t.private, index: t.id ? tabs.list.indexOf(t) + 1 : undefined, opener: t.id }); });
  onPage('open', (t, url) => { if (/^https?:/.test(url)) tabs.create(str(url, 4000), { private: t.private, index: t.id ? tabs.list.indexOf(t) + 1 : undefined, opener: t.id }); });
  onPage('note', (t, kind, text) => { const n = notes.add({ kind: kind === 'mark' ? 'mark' : 'note', text: str(text, 5000), url: t.url, title: t.title }); return n.id; });
  onPage('unmark', (t, id) => { const n = notes.all().find((x) => x.id === id); if (n && plainURL(n.url) === plainURL(t.url)) notes.remove(id); });
  onPage('marks', (t) => notes.all().filter((n) => n.kind === 'mark' && plainURL(n.url) === plainURL(t.url)).map((n) => ({ id: n.id, text: n.text })));
  onPage('wiki', async (_t, text, hint) => {
    try { return (await wiki(str(text, 120).trim(), base(S().sel.target), str(hint || '', 12), net.fetch)) || { error: `В Википедии нет статьи «${str(text, 40)}».` }; }
    catch { return { error: 'Википедия не ответила. Попробуйте ещё раз.' }; }
  });
  // Стартовая страница и страница ошибки: только для interia://
  const own = (ch, f) => ipcMain.handle('own:' + ch, (e, ...a) => { const t = tabs.byWC(e.sender); if (!t || !e.senderFrame?.url.startsWith('interia://')) throw new Error('Нет доступа'); return f(t, ...a); });
  own('data', (t) => newtabData(t));
  // Помощник «Юля Громова». Модель пока не подключена, поэтому ответ заранее задан.
  own('assistant', () => ({ tokens: tokens(), name: 'Юля Громова', model: false }));
  own('assistant-ask', () => ({ text: 'Пока я без подключённой модели, поэтому ответить по существу не могу. Как только её подключат, я смогу отвечать здесь.' }));
  own('reader', (t) => { const a = articles.get(t.id); if (a && a.url === t.url) return a; setImmediate(() => tabs.load(t, t.url)); return null; });
  own('reader-set', (_t, k, v) => { if (k === 'size') set('reader.size', Math.min(30, Math.max(14, +v || 19))); if (k === 'serif') set('reader.serif', !!v); });
  own('reader-close', (t) => tabs.leaveReader(t));
  own('weather', async () => { const w = S().weather; if (!w.name) return null; try { return await meteo.weather(w); } catch { return { error: true }; } });
  own('city', async (_t, name) => { try { const c = await meteo.findCity(str(name, 80)); if (c) set('weather', c); return c ? {} : { error: 'Такой город не нашёлся' }; } catch { return { error: 'Сервис погоды не ответил' }; } });
  own('tasks', (_t, l) => { if (!Array.isArray(l)) return; const v = l.slice(0, 50).map((x) => ({ text: str(x.text, 200), done: !!x.done })).filter((x) => x.text); store.read('tasks', []).splice(0, Infinity, ...v); store.save('tasks'); pushNewtabs(); });
  own('pet', () => pet.toggle());
  own('timer', (_t, what) => (what === 'reset' ? timer.reset() : timer.toggle()));
  own('go', (t, q) => tabs.go(q, t));
  own('shortcuts', (_t, l) => { if (Array.isArray(l)) set('shortcuts', l.slice(0, 24).map((x) => ({ title: str(x.title, 40), url: asURL(x.url) || '' })).filter((x) => x.url)); });
  own('retry', (t, http) => { let u = t.error?.url || t.url; if (http) { try { httpOK.add(new URL(u).hostname); } catch {} u = u.replace(/^https:/, 'http:'); } tabs.load(t, u); });
  own('back', (t) => tabs.back(t));
}

/* ---------- Окно ---------- */
function createWindow() {
  const b = store.read('window', { width: 1360, height: 860 });
  win = new BrowserWindow({
    width: b.width, height: b.height, x: b.x, y: b.y, minWidth: 720, minHeight: 480, title: 'Interia', show: false, backgroundColor: tokens().frame,
    titleBarStyle: process.platform === 'darwin' ? 'hiddenInset' : 'hidden', titleBarOverlay: { color: tokens().frame, symbolColor: tokens().text, height: 44 }, icon: path.join(ROOT, 'assets/icon.png'),
    webPreferences: { preload: path.join(ROOT, 'preload/ui.js'), sandbox: true, contextIsolation: true, spellcheck: false },
  });
  if (b.max) win.maximize();
  overlay = new WebContentsView({ webPreferences: { preload: path.join(ROOT, 'preload/ui.js'), sandbox: true, contextIsolation: true } });
  overlay.setBackgroundColor('#00000000'); overlay.setVisible(false); win.contentView.addChildView(overlay);
  overlay.webContents.loadFile(path.join(ROOT, 'ui/overlay.html'));
  for (const wc of [win.webContents, overlay.webContents]) { wc.on('will-navigate', (e) => e.preventDefault()); wc.setWindowOpenHandler(() => ({ action: 'deny' })); }
  win.webContents.on('context-menu', (_e, p) => { if (p.isEditable) menus.popup([{ role: 'cut', label: 'Вырезать' }, { role: 'copy', label: 'Копировать' }, { role: 'paste', label: 'Вставить' }, { role: 'selectAll', label: 'Выделить всё' }]); });

  tabs = new Tabs({
    get win() { return win; }, toUI, raiseOverlay, settings: S, tokens, history, bookmarks, prompts, get menus() { return menus; }, quitting: () => quitting,
    focusAddress: act.focusAddress, confirmLeave: act.confirmLeave,
    saveSession: () => { store.read('session', {}); Object.assign(store.read('session', {}), tabs.snapshot()); store.save('session'); },
  });
  blocker.init(S, set, store.dir);
  vpn = vpnSvc.init({ S, set });
  menus = makeMenus({ get win() { return win; }, get tabs() { return tabs; }, settings: S, set, toUI, toast, setPerm, permNames, blockElement, ...act });
  menus.application(); registerUI(); registerPages();

  const saveBounds = () => { if (win.isFullScreen()) return; const m = win.isMaximized(); Object.assign(store.read('window', {}), m ? {} : win.getBounds(), { max: m }); store.save('window'); };
  win.on('resize', () => { tabs.layout(); pet?.wake(); saveBounds(); }); win.on('move', saveBounds);
  win.on('enter-full-screen', () => toUI('fullscreen', true)); win.on('leave-full-screen', () => { toUI('fullscreen', false); tabs.fullscreen = null; tabs.layout(); });
  win.on('close', () => { if (!quitting) { quitting = true; Object.assign(store.read('session', {}), tabs.snapshot()); store.save('session'); store.flushAll(); } });
  win.on('closed', () => { pet?.stop(); tabs.stop(); cloud?.stop(); clearTimeout(toastTimer); for (const w of BrowserWindow.getAllWindows()) w.destroy(); app.quit(); });
  const reveal = () => { if (win && !win.isDestroyed() && !win.isVisible()) win.show(); }; onUI('ready', () => { reveal(); if (tabs.active?.url === HOME) act.focusAddress(); }); setTimeout(reveal, 4000);
  win.webContents.loadFile(path.join(ROOT, 'ui/index.html'));
  nativeTheme.themeSource = S().design.mode;
}
const fromArgs = (argv, cwd = process.cwd()) => argv.slice(app.isPackaged ? 1 : 2).map((a) => { if (a.startsWith('-')) return null; if (/^(https?|file):/i.test(a)) return asURL(a); const f = path.resolve(cwd, a); return /\.([sx]?html?|pdf|svg)$/i.test(a) && fs.existsSync(f) ? pathToFileURL(f).href : null; }).filter(Boolean);
// Ссылки, которые другая программа прислала раньше, чем открылось окно (например, пока человек вводит пароль профиля).
const waiting = [];
function visit(urls) { if (!tabs) return waiting.push(...urls); if (closed()) return; if (win.isMinimized()) win.restore(); win.focus(); urls.forEach((u) => tabs.create(u)); }
/** Перезапуск в другой профиль. Скачанное обновление ставится тут же. */
function reopen(args) {
  if (tabs && !closed()) { Object.assign(store.read('session', {}), tabs.snapshot()); store.save('session'); } store.flushAll();
  if (updater?.state().phase === 'ready') return updater.install();
  // Ссылка, с которой браузер запустили, дождётся нужного профиля.
  const urls = tabs ? [] : [...fromArgs(process.argv), ...waiting];
  app.relaunch({ args: [...(app.isPackaged ? [] : OWN.filter((a) => !/^--(ticket|pick)|^(https?|file):|\.([sx]?html?|pdf|svg)$/i.test(a))), ...args, ...(urls.length ? ['--', ...urls] : [])] }); quitting = true; setTimeout(() => app.quit(), 50);
}
function openStart() {
  const s = store.read('session', {}), urls = [...fromArgs(process.argv), ...waiting.splice(0)];
  if (S().general.startup === 'restore' && s.tabs?.length) {
    const l = [...s.tabs], a = s.active || 0;
    const made = l.map((t) => tabs.create(t.url, { ...t, sleep: true, active: false }));
    if (!urls.length) tabs.activate((made[a] || made[0]).id, { focusAddress: (made[a] || made[0]).url === HOME });
  } else if (!urls.length) tabs.create(asURL(S().general.home) || HOME);
  urls.forEach((u) => tabs.create(u));
}

// Последняя страховка: ошибка попадает в журнал, а окно о ней не выскакивает, когда человек уже закрыл браузер.
process.on('uncaughtException', (e) => {
  console.error('UNC', e); try { fs.appendFileSync(path.join(store.dir(), 'errors.log'), `${new Date().toISOString()} ${app.getVersion()} ${e?.stack || e}\n`); } catch {}
  if (!quitting && !closed()) dialog.showErrorBox('В Interia произошла ошибка', String(e?.stack || e).slice(0, 1500));
});

if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', (_e, argv, cwd) => { gate?.focus(); visit(fromArgs(argv, cwd)); });
  app.on('open-url', (e, url) => { e.preventDefault(); if (asURL(url)) visit([asURL(url)]); });
  app.on('open-file', (e, f) => { e.preventDefault(); visit([pathToFileURL(f).href]); });
  app.on('login', async (e, wc, _d, info, cb) => {
    e.preventDefault();
    const t = tabs.byWC(wc); const a = await prompts.ask({ kind: 'login', tabId: t?.id, host: info.host, text: info.realm ? `просит войти: ${info.realm}` : 'просит логин и пароль' });
    a ? cb(a.user, a.pass) : cb();
  });
  app.on('window-all-closed', () => app.quit());
  app.on('before-quit', () => { quitting = true; vpn?.stop(); });
  let cleaned = false;
  app.on('will-quit', (e) => {
    store.flushAll();
    if (cleaned || !S().privacy.clearOnExit) return;
    e.preventDefault(); cleaned = true;
    store.read('history', []).length = 0; store.save('history'); store.flushAll();
    Promise.all([session.defaultSession.clearStorageData(), session.defaultSession.clearCache()]).finally(() => app.quit());
  });
  app.whenReady().then(async () => {
    const installed = app.isPackaged && fs.existsSync(path.join(process.resourcesPath, 'app-update.yml'));
    browser = makeBrowser({ profiles, installed }); setTimeout(() => browser.start(), 4000);
    if (start.need) {
      gate = openGate({ mode: start.need, profiles, browser, tokens: tokens(), design: S().design, icons, go: reopen, blank: store.lost('settings') });
      if (!app.isPackaged && process.env.INTERIA_GATE) require(process.env.INTERIA_GATE)({ gate, profiles, app });
      const r = await gate.promise; if (!r || quitting) return; if (r.kind) set('pet.kind', r.kind); if (r.section) { set('panel.section', r.section); set('panel.open', true); }
    }
    setFetch(net.fetch.bind(net)); meteo.setGet(net.fetch.bind(net));
    // Незавершённые загрузки прошлого запуска уже не продолжить.
    store.read('downloads', []).forEach((d) => { if (d.state === 'progress' || d.state === 'paused') d.state = 'interrupted'; });
    setupSession(session.defaultSession); setupSession(session.fromPartition(PARTITION_PRIVATE));
    createWindow(); openStart();
    pet = makePet({ win, tabs, settings: S, set, store, bubble, raise: raiseOverlay, busy: () => overlayMode === 'suggest' || prompts.items.length > 0, popup: (l, p) => menus.popup(l, p), toUI });
    win.once('show', () => { pet.start(); gate?.done(); gate = null; }); win.on('focus', async () => toUI('browser', await browser.state()));
    cloud = makeCloud({ store, safeStorage, fetch: net.fetch.bind(net), config: path.join(ROOT, 'cloud.json'), set, bookmarksChanged: () => { store.save('bookmarks'); toUI('changed', 'bookmarks'); tabs.changed(); }, changed: () => { toUI('cloud', cloud?.state()); toUI('settings', S()); } }); cloud.start();
    updater = makeUpdater({ settings: S, toast, changed: () => toUI('update', updater.state()) });
    if (!app.isPackaged && process.env.INTERIA_TEST) require(process.env.INTERIA_TEST)({ win, overlay, tabs, set, store, act, prompts, notes, importFile, importUI, pw, updater, makeUpdater, toUI, toast, S, pet, cloud, makeCloud, profiles, browser, reopen });
  });
}
