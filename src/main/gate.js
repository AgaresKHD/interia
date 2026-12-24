// Окно до браузера: приветствие с регистрацией при первом запуске и выбор профиля с паролем.
const { BrowserWindow, ipcMain } = require('electron');
const path = require('path');
const ROOT = path.join(__dirname, '..');

/** Возвращает обещание: { section } — что открыть в панели, — или null, если окно закрыли. win остаётся видимым, пока не вызван done(). */
module.exports = function gate({ mode, profiles, browser, tokens, design, icons, go, blank }) {
  const w = new BrowserWindow({
    width: 920, height: 640, resizable: false, maximizable: false, fullscreenable: false, show: false, title: 'Interia', backgroundColor: tokens.frame, icon: path.join(ROOT, 'assets/icon.png'),
    titleBarStyle: 'hidden', titleBarOverlay: process.platform === 'darwin' ? undefined : { color: tokens.surface, symbolColor: tokens.text, height: 40 },
    webPreferences: { preload: path.join(ROOT, 'preload/ui.js'), sandbox: true, contextIsolation: true, spellcheck: false },
  });
  w.webContents.on('will-navigate', (e) => e.preventDefault()); w.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  w.once('ready-to-show', () => w.show()); w.loadFile(path.join(ROOT, 'ui/gate.html'));
  w.on('focus', () => { if (!w.isDestroyed()) w.webContents.send('focus'); });
  const promise = new Promise((resolve) => {
    // Другой профиль лежит в другой папке, поэтому открыть его можно только перезапуском.
    const enter = (id) => { profiles.enter(id); if (id === profiles.state().id) resolve({}); else go([profiles.ticket(id)]); return { ok: true }; };
    let kind = ''; // первый профиль получает питомца с портрета, если настроек ещё не было
    const DO = {
      state: () => ({ mode, tokens, design, icons, ...profiles.state() }),
      skip: () => { profiles.skip(); resolve({}); },
      create: (o = {}) => {
        const fresh = mode === 'pick', r = profiles.create({ ...o, fresh }); if (r.error) return r;
        if (!fresh && blank) kind = profiles.PICS.includes(o.pic) ? o.pic : '';
        return fresh ? enter(r.id) : { ok: true };
      },
      open: (id, pass) => { const c = profiles.check(id, pass); return c.ok ? enter(id) : c; },
      forget: (id, name) => { const p = profiles.state().list.find((x) => x.id === id); if (!p || String(name).trim() !== p.name) return { error: 'Имя написано иначе' }; const r = profiles.remove(id); if (r.self || !profiles.state().list.length) go([]); return { ok: true, ...profiles.state() }; },
      browser: () => browser.state(), 'browser-make': () => browser.make(),
      finish: (o = {}) => resolve({ section: o.import ? 'import' : '', kind }),
    };
    ipcMain.handle('ui:gate', (e, what, ...a) => { if (e.sender !== w.webContents || !Object.hasOwn(DO, what)) throw new Error('Нет доступа'); return DO[what](...a); });
    w.on('closed', () => { ipcMain.removeHandler('ui:gate'); resolve(null); });
  });
  return { promise, focus: () => { if (w.isDestroyed()) return; if (w.isMinimized()) w.restore(); w.focus(); }, done: () => { if (!w.isDestroyed()) w.destroy(); }, win: w };
};
