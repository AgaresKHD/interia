const { WebContentsView, session } = require('electron');
const path = require('path');
const { asURL, searchURL } = require('./address');
const { agentFor } = require('./agent');
const blocker = require('./blocker');

const HOME = 'interia://newtab/';
const READER = 'interia://reader/';
const PARTITION_PRIVATE = 'interia-private';
let nextId = 1;

class Tabs {
  constructor(ctx) {
    this.ctx = ctx; this.list = []; this.activeId = null; this.closed = [];
    this.slot = { x: 0, y: 0, width: 0, height: 0 }; this.fullscreen = null; this.recent = [];
    this.split = null; // { a, b, part }: две вкладки рядом, a слева
  }
  // Окно закрывается: вкладки ещё сообщают о себе, но трогать окно уже нельзя.
  get over() { const w = this.ctx.win; return this.ended || !w || w.isDestroyed(); }
  stop() { this.ended = true; clearTimeout(this.pending); }
  get active() { return this.get(this.activeId); }
  get(id) { return this.list.find((t) => t.id === id); }
  byWC(wc) { return wc && this.list.find((t) => t.view && t.view.webContents === wc); }

  prefs(priv) {
    return {
      preload: path.join(__dirname, '../preload/page.js'), sandbox: true, contextIsolation: true, nodeIntegration: false,
      nodeIntegrationInSubFrames: true, plugins: true, spellcheck: true, safeDialogs: true,
      session: priv ? session.fromPartition(PARTITION_PRIVATE) : session.defaultSession,
    };
  }
  create(url, o = {}) {
    const tab = {
      id: nextId++, view: null, url: url || HOME, title: o.title || '', favicon: o.favicon || '', pinned: !!o.pinned, private: !!o.private,
      loading: false, audible: false, muted: false, blocked: 0, error: null, translated: false, find: null, reader: false, dark: false, opener: o.opener || null,
    };
    let i = o.index ?? this.list.length;
    if (!tab.pinned) i = Math.max(i, this.list.filter((t) => t.pinned).length);
    this.list.splice(i, 0, tab);
    if (o.webContents) this.attach(tab, new WebContentsView({ webContents: o.webContents, webPreferences: this.prefs(tab.private) }));
    else if (!o.sleep) this.wake(tab);
    if (o.active !== false) this.activate(tab.id, { focusAddress: tab.url === HOME && !o.webContents });
    this.changed();
    return tab;
  }
  wake(tab) {
    if (tab.view) return;
    this.attach(tab, new WebContentsView({ webPreferences: this.prefs(tab.private) }));
    tab.view.webContents.loadURL(tab.url).catch(() => {});
  }
  attach(tab, view) {
    tab.view = view;
    const wc = view.webContents;
    view.setVisible(false);
    view.setBackgroundColor(this.bg(tab.url));
    this.ctx.win.contentView.addChildView(view);
    this.ctx.raiseOverlay();
    const live = (f) => (...a) => { if (!this.over && this.get(tab.id)) f(...a); };
    const up = () => this.changed();

    wc.on('page-title-updated', live((_e, t) => { if (!tab.error) { tab.title = t; this.ctx.history.title(tab, t); up(); } }));
    wc.on('page-favicon-updated', live((_e, f) => { tab.favicon = f.find((x) => /^(https?|data):/.test(x)) || ''; up(); }));
    wc.on('did-start-loading', live(() => { tab.loading = true; up(); }));
    wc.on('did-stop-loading', live(() => { tab.loading = false; if (tab.wantAddress && this.activeId === tab.id) this.ctx.focusAddress(); tab.wantAddress = false; up(); }));
    wc.on('did-start-navigation', live((d) => {
      if (!d.isMainFrame || d.isSameDocument) return;
      tab.blocked = 0; tab.translated = false; tab.find = null; tab.dark = false; tab.reader = d.url.startsWith(READER);
      if (!d.url.startsWith('interia://error')) { tab.error = null; tab.pending = d.url; }
      view.setBackgroundColor(this.bg(d.url));
      this.ctx.prompts.dropTab(tab.id); up();
    }));
    const nav = live((_e, url) => {
      tab.pending = null;
      if (url.startsWith('interia://error')) return up();
      // В режиме чтения вкладка по-прежнему числится за исходной страницей.
      if (url.startsWith(READER)) { tab.url = new URL(url).searchParams.get('u') || HOME; return up(); }
      tab.url = url; tab.favicon = url.startsWith('interia:') ? '' : tab.favicon;
      if (!tab.private) this.ctx.history.visit(url, tab.title);
      up();
    });
    wc.on('did-navigate', (e, url) => { const old = tab.url; nav(e, url); if (url.startsWith(READER)) return; try { if (new URL(old).host !== new URL(url).host) tab.favicon = ''; } catch {} up(); });
    wc.on('did-navigate-in-page', live((e, url, main) => { if (main) nav(e, url); }));
    wc.on('did-fail-load', live((_e, code, desc, url, main) => {
      if (!main || code === -3 || url.startsWith('interia:')) return;
      if (tab.tryHttp && (code > -200 || code <= -300) && url.startsWith('https:') && !this.ctx.settings().privacy.httpsOnly) { tab.tryHttp = false; return this.load(tab, url.replace(/^https/, 'http')); }
      this.fail(tab, url, code, desc);
    }));
    wc.on('render-process-gone', live((_e, d) => { if (d.reason !== 'clean-exit') this.fail(tab, tab.url, 'crash', d.reason); }));
    wc.on('audio-state-changed', live((e) => { tab.audible = e.audible; up(); }));
    wc.on('found-in-page', live((_e, r) => { tab.find = { n: r.activeMatchOrdinal, of: r.matches }; up(); }));
    wc.on('enter-html-full-screen', live(() => { this.fullscreen = tab.id; this.ctx.win.setFullScreen(true); this.layout(); }));
    wc.on('leave-html-full-screen', live(() => { this.fullscreen = null; this.ctx.win.setFullScreen(false); this.layout(); }));
    wc.on('zoom-changed', live((_e, dir) => this.zoom(tab, dir === 'in' ? 1 : -1)));
    wc.on('context-menu', live((_e, p) => this.ctx.menus.page(tab, p)));
    // Свежая страница при загрузке забирает фокус; у новой вкладки он должен остаться в адресной строке.
    wc.on('focus', () => { if (this.over) return; if (this.paired(tab.id) && this.activeId !== tab.id && this.paired(this.activeId)) this.activate(tab.id); if (tab.wantAddress) this.ctx.focusAddress(); else this.ctx.toUI('page-focus'); });
    wc.on('will-prevent-unload', live((e) => { if (this.ctx.confirmLeave()) e.preventDefault(); }));
    wc.on('destroyed', live(() => this.remove(tab)));
    this.guard(wc, tab);
  }
  // Общие правила для вкладок и всплывающих окон.
  guard(wc, tab) {
    const priv = tab.private;
    // Имя браузера в самой странице должно совпадать с тем, что ушло в запросе.
    // Менять его посреди перехода нельзя, Chromium от этого падает, поэтому только когда страница уже сменилась.
    let cssKey = null;
    wc.on('did-navigate', (_e, url) => {
      const ua = agentFor(url); if (!wc.isDestroyed() && wc.getUserAgent() !== ua) wc.setUserAgent(ua);
      // Косметика: скрываем рекламные блоки по правилам списков.
      if (cssKey) { const k = cssKey; cssKey = null; wc.removeInsertedCSS(k).catch(() => {}); }
      const ab = this.ctx.settings().adblock;
      if (ab.on && ab.cosmetic && /^https?:/.test(url)) {
        let host = ''; try { host = new URL(url).hostname; } catch {}
        if (host && !ab.allow.includes(host)) { const { css } = blocker.cosmeticFor(url); if (css) wc.insertCSS(css).then((k) => { cssKey = k; }).catch(() => {}); }
      }
    });
    // Скриптлеты (анти-антиблокировщик и т.п.) запускаются, когда готов DOM главной страницы.
    wc.on('dom-ready', () => {
      const ab = this.ctx.settings().adblock, url = wc.getURL();
      if (!ab.on || !ab.cosmetic || !/^https?:/.test(url)) return;
      let host = ''; try { host = new URL(url).hostname; } catch {}
      if (!host || ab.allow.includes(host)) return;
      const { js } = blocker.cosmeticFor(url);
      if (js) wc.executeJavaScript(js).catch(() => {});
    });
    wc.on('will-navigate', (d) => { if (/^interia:/.test(d.url) && !wc.getURL().startsWith('interia:')) d.preventDefault(); });
    wc.setWindowOpenHandler(({ url, disposition }) => {
      if (/^(interia|file):/.test(url) && !wc.getURL().startsWith(url.split(':')[0] + ':')) return { action: 'deny' };
      const ab = this.ctx.settings().adblock;
      if (ab.on && url && blocker.shouldBlock(url, 'popup', wc.getURL())) return { action: 'deny' };
      const webPreferences = this.prefs(priv);
      if (disposition === 'new-window') return { action: 'allow', overrideBrowserWindowOptions: { webPreferences, autoHideMenuBar: true, width: 560, height: 700 } };
      return {
        action: 'allow', outlivesOpener: true, overrideBrowserWindowOptions: { webPreferences },
        createWindow: (opt) => {
          const at = this.list.indexOf(tab);
          const t = this.create(url || 'about:blank', { webContents: opt.webContents, private: priv, active: disposition !== 'background-tab', index: at < 0 ? undefined : at + 1, opener: tab.id });
          return t.view.webContents;
        },
      };
    });
    wc.on('did-create-window', (w, d) => {
      const host = (u) => { try { return new URL(u).host; } catch { return u; } };
      this.guard(w.webContents, { private: priv, id: tab.id });
      w.setTitle(host(d.url)); w.on('page-title-updated', (e, t) => { e.preventDefault(); w.setTitle(host(w.webContents.getURL()) + ' — ' + t); });
    });
  }
  bg(url) { return /^interia:/.test(url) ? this.ctx.tokens().frame : '#ffffff'; }
  fail(tab, url, code, desc) {
    tab.error = { url, code }; tab.url = url; tab.title = 'Страница не открылась'; tab.favicon = '';
    if (!tab.view || tab.view.webContents.isDestroyed()) return;
    tab.view.webContents.loadURL('interia://error/?' + new URLSearchParams({ url, code, desc: desc || '' })).catch(() => {});
    this.changed();
  }
  load(tab, url) { tab.error = null; tab.url = url; this.wake(tab); tab.view.webContents.loadURL(url).catch(() => {}); this.changed(); }
  go(input, tab = this.active) {
    const t = String(input).trim(); if (!t || !tab) return;
    const url = asURL(t);
    tab.tryHttp = !!url && !/^[a-z-]+:\/\//i.test(t);
    this.load(tab, url || searchURL(t, this.ctx.settings().general.engine));
    this.focus();
  }
  focus() { this.active?.view?.webContents.focus(); }
  activate(id, o = {}) {
    const tab = this.get(id); if (this.over || !tab) return;
    this.activeId = id;
    this.recent = [id, ...this.recent.filter((x) => x !== id)];
    this.wake(tab);
    if (this.fullscreen && this.fullscreen !== id) { this.fullscreen = null; this.ctx.win.setFullScreen(false); }
    const on = this.shown(); on.forEach((t) => this.wake(t));
    this.layout(); on.forEach((t) => t.view.setVisible(true));
    for (const t of this.list) if (t.view && !on.includes(t)) t.view.setVisible(false);
    tab.wantAddress = !!o.focusAddress && tab.url === HOME && tab.view.webContents.isLoading();
    if (o.focusAddress) this.ctx.focusAddress(); else this.focus();
    this.changed();
  }
  paired(id) { return !!this.split && (this.split.a === id || this.split.b === id); }
  // Что сейчас видно: одна вкладка или пара. Во весь экран всегда разворачивается одна.
  shown() { const t = this.active; return !t ? [] : this.paired(t.id) && this.fullscreen !== t.id ? [this.get(this.split.a), this.get(this.split.b)] : [t]; }
  layout() {
    const t = this.active; if (this.over || !t?.view) return;
    const [w, h] = this.ctx.win.getContentSize(), s = this.slot, r = s.radius || 0, on = this.shown();
    if (this.split) for (const id of [this.split.a, this.split.b]) { const x = this.get(id); x?.view?.setVisible(on.includes(x)); }
    if (this.fullscreen === t.id) { t.view.setBorderRadius(0); t.view.setBounds({ x: 0, y: 0, width: w, height: h }); return; }
    if (on.length === 1) { t.view.setBorderRadius(r); t.view.setBounds({ x: s.x, y: s.y, width: s.width, height: s.height }); return; }
    const gap = 10, left = Math.round((s.width - gap) * this.split.part);
    [[s.x, left], [s.x + left + gap, s.width - left - gap]].forEach(([x, width], i) => { const v = on[i].view; if (!v) return; v.setBorderRadius(r); v.setBounds({ x, y: s.y, width: Math.max(0, width), height: s.height }); });
  }
  // Показать рядом с активной вкладкой другую: указанную, предыдущую или новую.
  pair(id) {
    const a = this.active; if (!a) return;
    let b = id && id !== a.id ? this.get(id) : this.list.find((t) => t.id === this.recent.find((x) => x !== a.id && this.get(x)));
    if (!b || (this.paired(a.id) && this.paired(b.id))) b = this.create(null, { active: false, private: a.private, index: this.list.indexOf(a) + 1 });
    this.split = { a: a.id, b: b.id, part: this.split?.part || 0.5 }; this.activate(a.id);
  }
  unpair() { if (!this.split) return; this.split = null; this.activate(this.activeId); }
  part(v) { if (this.split) { this.split.part = Math.min(0.8, Math.max(0.2, +v || 0.5)); this.layout(); this.changed(); } }
  remove(tab) {
    const i = this.list.indexOf(tab); if (this.over || i < 0) return;
    this.list.splice(i, 1); this.recent = this.recent.filter((x) => x !== tab.id);
    if (this.fullscreen === tab.id) { this.fullscreen = null; this.ctx.win.setFullScreen(false); }
    const mate = this.paired(tab.id) && this.activeId === tab.id ? (this.split.a === tab.id ? this.split.b : this.split.a) : null;
    if (this.paired(tab.id)) { this.split = null; if (!mate) this.activate(this.activeId); }
    if (this.activeId === tab.id) {
      this.activeId = null;
      const next = this.get(mate) || this.get(tab.opener) || this.list[i] || this.list[i - 1];
      if (next) this.activate(next.id); else if (!this.ctx.quitting()) this.create(HOME);
    }
    this.changed();
  }
  close(id) {
    const tab = this.get(id); if (!tab) return;
    this.ctx.prompts.dropTab(id, true);
    if (!tab.private && !tab.url.startsWith('interia:')) {
      this.closed.push({ url: tab.url, title: tab.title, favicon: tab.favicon, index: this.list.indexOf(tab), pinned: tab.pinned });
      if (this.closed.length > 30) this.closed.shift();
    }
    this.remove(tab);
    if (tab.view) { try { this.ctx.win.contentView.removeChildView(tab.view); } catch {} tab.view.webContents.close(); }
  }
  reopen() { const c = this.closed.pop(); if (c) this.create(c.url, c); }
  duplicate(tab) { return this.create(tab.url, { private: tab.private, index: this.list.indexOf(tab) + 1 }); }
  move(id, to) {
    const tab = this.get(id); if (!tab) return;
    this.list.splice(this.list.indexOf(tab), 1);
    const pins = this.list.filter((t) => t.pinned).length;
    this.list.splice(tab.pinned ? Math.min(to, pins) : Math.max(to, pins), 0, tab);
    this.changed();
  }
  pin(tab) { tab.pinned = !tab.pinned; this.move(tab.id, tab.pinned ? this.list.filter((t) => t.pinned && t !== tab).length : 0); }
  mute(tab) { tab.muted = !tab.muted; tab.view?.webContents.setAudioMuted(tab.muted); this.changed(); }
  step(d) { const i = this.list.indexOf(this.active), n = this.list.length; if (n) this.activate(this.list[(i + d + n) % n].id); }
  back(tab = this.active) {
    const h = tab?.view?.webContents.navigationHistory; if (!h) return;
    if (tab.error && h.canGoToOffset(-2)) h.goToOffset(-2); else if (h.canGoBack()) h.goBack();
  }
  // Закрыть режим чтения: назад к странице, а если истории нет, открыть её заново.
  leaveReader(tab) { const h = tab.view.webContents.navigationHistory; if (h.canGoBack()) h.goBack(); else this.load(tab, tab.url); }
  forward(tab = this.active) { const h = tab?.view?.webContents.navigationHistory; if (h?.canGoForward()) h.goForward(); }
  reload(hard) {
    const t = this.active; if (!t?.view) return;
    if (t.error) return this.load(t, t.url);
    hard ? t.view.webContents.reloadIgnoringCache() : t.view.webContents.reload();
  }
  zoom(tab, d) {
    const wc = tab?.view?.webContents; if (!wc) return;
    const steps = [0.25, 0.33, 0.5, 0.67, 0.75, 0.8, 0.9, 1, 1.1, 1.25, 1.5, 1.75, 2, 2.5, 3, 4];
    const cur = wc.getZoomFactor(); let i = steps.reduce((b, s, k) => (Math.abs(s - cur) < Math.abs(steps[b] - cur) ? k : b), 0);
    wc.setZoomFactor(d === 0 ? 1 : steps[Math.min(steps.length - 1, Math.max(0, i + d))]);
    this.changed();
  }
  state() {
    return {
      activeId: this.activeId, split: this.split && { ...this.split, on: this.paired(this.activeId) }, canReopen: this.closed.length > 0,
      tabs: this.list.map((t) => {
        const wc = t.view?.webContents, on = t.id === this.activeId && wc && !wc.isDestroyed(), h = on && wc.navigationHistory;
        const url = t.url === HOME ? '' : (t.error ? t.error.url : (t.loading && t.pending && !t.pending.startsWith('interia:') ? t.pending : t.url));
        return {
          id: t.id, title: t.url === HOME && !t.error ? (t.private ? 'Приватная вкладка' : 'Новая вкладка') : t.title || url, url, favicon: t.favicon, loading: t.loading, pinned: t.pinned,
          private: t.private, audible: t.audible, muted: t.muted, blocked: t.blocked, error: !!t.error, translated: t.translated, reader: t.reader, dark: t.dark, find: t.find, asleep: !t.view,
          canBack: !!(h && h.canGoBack()), canForward: !!(h && h.canGoForward()), zoom: on ? Math.round(wc.getZoomFactor() * 100) : 100,
          starred: !!url && this.ctx.bookmarks.has(url),
        };
      }),
    };
  }
  changed() {
    if (this.pending || this.over) return;
    this.pending = setTimeout(() => { this.pending = null; if (this.over || this.ctx.quitting()) return; this.ctx.toUI('state', this.state()); this.ctx.saveSession(); }, 16);
  }
  snapshot() {
    const l = this.list.filter((t) => !t.private);
    return { active: Math.max(0, l.indexOf(this.active)), tabs: l.map((t) => ({ url: t.url, title: t.title, favicon: t.favicon.length < 4000 ? t.favicon : '', pinned: t.pinned })) };
  }
}
module.exports = { Tabs, HOME, READER, PARTITION_PRIVATE };
