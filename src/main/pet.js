// Питомец на страницах: два маленьких прозрачных окошка поверх вкладок, для него самого и для клубка или печенья. Сайты питомца не видят.
const { WebContentsView, ipcMain, screen, app } = require('electron');
const path = require('path');
const { Brain } = require('./pet-brain');
const pets = require('../shared/pets');
const mouse = require('./mouse');

const SIZES = { s: { w: 106, h: 88 }, m: { w: 134, h: 112 }, l: { w: 172, h: 143 } }, ITEM = 56;
const ROOT = path.join(__dirname, '..');

module.exports = function makePet(ctx) {
  const P = () => ctx.settings().pet, store = ctx.store.read('pet', {});
  let view, toy, timer, last = 0, sent = '', drag = null, going = false, bubble = 0, dead = false;
  const brain = new Brain({ stats: store, emit: heard });
  const alive = (v) => !!v?.webContents && !v.webContents.isDestroyed();
  // Окно закрыто: дальше трогать его нельзя, даже если таймер или ответ страницы ещё в пути.
  const gone = () => dead || !ctx.win || ctx.win.isDestroyed();
  const box = () => ctx.win.getContentBounds();
  const kind = () => pets.kindOf(P()), name = () => pets.nameOf(P());
  const cursor = () => { const c = screen.getCursorScreenPoint(), b = box(); return { x: c.x - b.x, y: c.y - b.y }; };

  function make(what) {
    const v = new WebContentsView({ webPreferences: { preload: path.join(ROOT, 'preload/ui.js'), sandbox: true, contextIsolation: true, backgroundThrottling: false } });
    v.setBackgroundColor('#00000000'); v.setVisible(false); ctx.win.contentView.addChildView(v);
    v.webContents.on('will-navigate', (e) => e.preventDefault()); v.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    v.webContents.on('did-finish-load', () => { sent = ''; tick(); });
    v.webContents.loadFile(path.join(ROOT, 'ui/pet.html'), { hash: what }); return v;
  }
  function kill(v) { if (!v) return null; try { ctx.win.contentView.removeChildView(v); v.webContents.close(); } catch {} return null; }
  function raise() { if (gone()) return; for (const v of [view, toy]) if (alive(v)) ctx.win.contentView.addChildView(v); }

  /* ---------- Что кот сообщает ---------- */
  function heard(what, data) {
    if (what === 'say' && P().talk) say(data);
    if (what === 'hearts') show({ hearts: true });
    if (what === 'item') item();
    if (what === 'home') { going = false; ctx.set('pet.out', false); }
    if (what === 'hello' && !store.met) { store.met = 1; say(`Привет! Я ${name()}. Погладь меня`, 5000); setTimeout(() => { if (P().out && P().on) say('Правая кнопка мыши: печенье и клубок', 6000); }, 9000); }
    if (what !== 'land') ctx.store.save('pet');
  }
  const say = (text, ms = 2800) => show({ text }, ms);
  function spot() { const top = kind() === 'cat' ? (brain.act === 'lie' || brain.act === 'sleep' ? 0.62 : 0.88) : brain.act === 'sleep' ? 0.81 : 0.93, w = 260, h = 84, b = box(); return { x: Math.round(Math.max(4, Math.min(b.width - w - 4, brain.x - w / 2))), y: Math.round(Math.max(0, brain.y - brain.size.h * top - h)), width: w, height: h }; }
  function show(data, ms = 1700) { if (!visible() || !ctx.bubble.show(spot(), { ...data, at: brain.x - spot().x })) return; bubble = Date.now() + ms; }

  /* ---------- Ход времени ---------- */
  function visible() { if (gone()) return false; const w = ctx.win, s = ctx.tabs.slot; return P().on && P().out && !w.isMinimized() && w.isVisible() && !ctx.tabs.fullscreen && s.width > 160 && s.height > 180; }
  function env() {
    const h = new Date().getHours(); let still = false; try { still = require('electron').systemPreferences.getAnimationSettings().prefersReducedMotion; } catch {}
    return { night: h >= 23 || h < 7, quiet: ctx.tabs.shown().some((t) => t.audible && !t.muted), roam: P().roam, still, cheeky: P().cheeky !== 'off' && mouse.can() ? { soft: 1, bold: 2 }[P().cheeky] || 0 : 0 };
  }
  /* ---------- Режим наглости ---------- */
  // Пока человек печатает, щёлкает или крутит колесо, курсор не трогаем.
  let busyAt = 0, down = false, put = null;
  const WORK = new Set(['mouseDown', 'mouseWheel', 'rawKeyDown', 'keyDown', 'char', 'gestureScrollBegin', 'touchStart']);
  function watch(wc) {
    wc.on('input-event', (_e, i) => { if (i.type === 'mouseDown') { down = true; if (brain.act === 'steal') { brain.free(); wake(); } } if (i.type === 'mouseUp') down = false; if (WORK.has(i.type)) busyAt = Date.now(); });
    wc.on('before-input-event', (e, i) => { if (i.type === 'keyDown' && i.key === 'Escape' && brain.act === 'steal') { e.preventDefault(); brain.free(); wake(); } });
  }
  require('electron').webContents.getAllWebContents().forEach(watch); app.on('web-contents-created', (_e, wc) => watch(wc));
  function lure() {
    const c = cursor(), s = ctx.tabs.slot, inside = c.x > s.x + 4 && c.x < s.x + s.width - 4 && c.y > s.y + 4 && c.y < s.y + s.height - 2;
    brain.cursor = c; mood.prank = inside && !drag && !down && ctx.win.isFocused() && !ctx.busy() && Date.now() - busyAt > (mood.cheeky > 1 ? 1500 : 4000);
    if (brain.act !== 'steal') { put = null; return; }
    if (!ctx.win.isFocused() || down) return void brain.free();
    if (put) { const d = Math.hypot(c.x - put.x, c.y - put.y); if (d > 2 && brain.struggle(d)) put = null; }
  }
  function carry() { if (brain.act !== 'steal') return; const j = brain.jaws, b = box(); put = { x: Math.round(j.x), y: Math.round(j.y) }; if (!mouse.move(b.x + put.x, b.y + put.y)) { put = null; brain.free(); } }

  let mood = {}, moodAt = 0, ledgeTab = null;
  function tick() {
    clearTimeout(timer); if (gone() || !alive(view)) return;
    const now = performance.now(), on = visible();
    if (!on) { view.setVisible(false); toy?.setVisible(false); ctx.bubble.hide(); last = now; timer = setTimeout(tick, 400); return; }
    const s = ctx.tabs.slot; brain.area = { l: s.x, r: s.x + s.width, floor: s.y + s.height }; brain.size = SIZES[P().size] || SIZES.m;
    if (now - moodAt > 1000) { moodAt = now; mood = env(); }
    if (drag) follow(); if (mood.cheeky) lure();
    if (brain.ledge && !ctx.tabs.shown().includes(ledgeTab)) brain.ledge = null;
    // Когда кот сидит, время идёт крупными шагами, чтобы не будить процессор 60 раз в секунду.
    let left = Math.min(1, (now - last) / 1000); last = now; const slow = !brain.moving; do { const d = slow ? left : Math.min(0.02, left); brain.step(d, mood); left -= d; } while (left > 0.001 && view); if (view && mood.cheeky) carry();
    if (!view) return; // ушёл в домик
    place(); if (bubble && Date.now() > bubble) { bubble = 0; ctx.bubble.hide(); }
    if (!brain.moving && now - saved > 6e4) { saved = now; ctx.store.save('pet'); }
    timer = setTimeout(tick, brain.moving ? 15 : 160);
  }
  let saved = 0;
  function place() {
    const { w, h } = brain.size, b = { x: Math.round(brain.x - w / 2), y: Math.round(brain.y - h), width: w, height: h }, k = JSON.stringify(b);
    if (k !== place.key) { place.key = k; view.setBounds(b); if (bubble) ctx.bubble.move(spot()); }
    const st = { pose: brain.pose, dir: brain.dir, scale: Math.round(brain.scale * 50) / 50, w, kind: kind(), tint: P().tints[kind()] }, m = JSON.stringify(st);
    if (m !== sent) { sent = m; view.webContents.send('pet', st); } view.setVisible(true);
    const i = brain.item; if (i && alive(toy)) { toy.setBounds({ x: Math.round(i.x - ITEM / 2), y: Math.round(i.y - ITEM + 4), width: ITEM, height: ITEM }); toy.webContents.send('toy', { kind: i.kind, ang: Math.round(i.ang) }); toy.setVisible(true); }
  }
  function item() { if (gone()) return; if (!brain.item) { if (drag?.toy) drag = null; const t = toy; toy = null; if (t) setImmediate(() => kill(t)); } else if (!toy) { toy = make('toy'); raise(); ctx.raise(); } wake(); }
  const wake = () => { clearTimeout(timer); if (!gone()) timer = setTimeout(tick, 0); };

  /* ---------- Перетаскивание ---------- */
  // Позиция берётся у системы: окошко движется вместе с котом, и его собственные координаты мыши дрожали бы.
  function follow() {
    const c = cursor(), n = performance.now(), b = box(); drag.p.push({ ...c, n }); while (drag.p.length > 2 && n - drag.p[0].n > 90) drag.p.shift();
    const x = Math.max(0, Math.min(b.width, c.x)), y = Math.max(0, Math.min(b.height, c.y));
    if (drag.toy) { const i = brain.item; if (i) { i.x = x; i.y = Math.min(brain.area.floor, y + ITEM / 2 - 4); i.vx = i.vy = 0; } } else brain.carry(x, Math.min(brain.area.floor + 20, y + brain.size.h * 0.72));
  }
  function speed() { const a = drag.p[0], z = drag.p.at(-1), d = (z.n - a.n) / 1000; return d > 0.01 ? [(z.x - a.x) / d, (z.y - a.y) / d] : [0, 0]; }
  function release() { if (!drag) return; const d = drag, [vx, vy] = speed(); drag = null; if (d.toy) { const i = brain.item; if (i) Object.assign(i, { held: false, vx: Math.max(-1100, Math.min(1100, vx)), vy: Math.max(-1100, Math.min(900, vy)) }); } else brain.drop(vx, vy); wake(); setTimeout(() => { if (!gone()) ctx.tabs.focus(); }, 0); }
  async function findHouse() { const r = await ctx.win.webContents.executeJavaScript(`(()=>{const e=document.querySelector('#pb'),r=e&&e.getBoundingClientRect();return r&&r.width?{x:r.x+r.width/2,y:r.bottom}:null})()`).catch(() => null); brain.house = r; }

  const hands = {
    async grab() { findHouse(); brain.grab(); drag = { p: [] }; ctx.bubble.hide(); wake(); },
    'toy-grab'() { if (brain.item) { brain.item.held = true; drag = { p: [], toy: true }; wake(); } },
    release, click() { if (brain.act === 'steal') brain.free(); else brain.click(); wake(); ctx.tabs.focus(); }, stroke() { brain.pet(); wake(); },
    menu() { menu(); },
  };
  ipcMain.handle('ui:pet-hand', (e, what) => { if (![view, toy].some((v) => alive(v) && v.webContents === e.sender)) throw new Error('Нет доступа'); if (Object.hasOwn(hands, what)) hands[what](); });
  // Картинки отдаются содержимым: только так их можно перекрасить на холсте.
  ipcMain.handle('ui:art', (_e, f) => { if (!pets.FILES.has(f)) throw new Error('Нет такой картинки'); return require('fs').promises.readFile(path.join(ROOT, 'assets/art/pet', f + '.webp')); });

  /* ---------- Команды ---------- */
  async function toggle(to = !P().out) {
    if (gone()) return;
    if (!P().on) { to = true; ctx.set('pet.on', true); if (P().out) return enter(); }
    if (going) return; await findHouse(); if (gone()) return;
    if (!to) { if (!P().out) return; if (!visible()) return ctx.set('pet.out', false); going = true; setTimeout(() => (going = false), 9000); brain.goHome(); wake(); return; }
    if (P().out) return; ctx.set('pet.out', true); enter();
  }
  function enter() { brain.ledge = null; const s = ctx.tabs.slot; brain.area = { l: s.x, r: s.x + s.width, floor: s.y + s.height }; brain.size = SIZES[P().size] || SIZES.m; brain.env = env(); brain.comeOut(); last = performance.now(); wake(); }
  async function give(kind) { if (gone()) return; ctx.bubble.hide(); if (!P().on) ctx.set('pet.on', true); if (brain.item) { brain.item = null; item(); } if (!P().out) { await toggle(true); setTimeout(() => { if (!gone()) brain.give(kind); }, 1100); } else brain.give(kind); wake(); }
  function menu(at) {
    if (gone()) return;
    const p = P(), n = name(), out = p.out;
    ctx.popup([
      { label: out ? `${n} ${brain.mood()}` : `${n} дома`, enabled: false }, { type: 'separator' },
      { label: 'Угостить печеньем', click: () => give('cookie') }, { label: 'Бросить клубок', click: () => give('ball') },
      out && { label: 'Позвать сюда', click: () => { const c = cursor(); brain.item = null; item(); brain.call(c.x); wake(); } },
      { label: out ? 'Отправить в домик' : 'Выпустить погулять', click: () => toggle() }, { type: 'separator' },
      { label: 'Гуляет сам', type: 'checkbox', checked: p.roam, click: () => ctx.set('pet.roam', !p.roam) },
      { label: 'Наглость', submenu: [['off', 'Выключена'], ['soft', 'Игриво'], ['bold', 'По-настоящему нагло']].map(([k, t]) => ({ label: t, type: 'radio', checked: p.cheeky === k, click: () => ctx.set('pet.cheeky', k) })) },
      { label: 'Кто это', submenu: Object.entries(pets.KINDS).map(([k, v]) => ({ label: v.title, type: 'radio', checked: kind() === k, click: () => ctx.set('pet.kind', k) })) },
      { label: 'Рост', submenu: [['s', 'Маленький'], ['m', 'Средний'], ['l', 'Большой']].map(([k, t]) => ({ label: t, type: 'radio', checked: p.size === k, click: () => ctx.set('pet.size', k) })) },
      { label: 'Настройки питомца', click: () => ctx.toUI('panel-open', 'pet') },
    ], at);
  }
  // Настройки изменились: завести кота или убрать его окошки, чтобы они не занимали память.
  function apply() {
    if (gone()) return;
    const need = P().on && P().out; brain.words = pets.KINDS[kind()].words; if (P().cheeky === 'off') brain.free(); moodAt = 0;
    if (need && !view) { view = make('pet'); raise(); ctx.raise(); last = performance.now(); if (!going) wake(); }
    if (!need && view) { clearTimeout(timer); view = kill(view); toy = kill(toy); brain.item = null; drag = null; place.key = sent = ''; going = false; ctx.bubble.hide(); ctx.store.save('pet'); }
  }
  async function start() { apply(); if (view) { brain.scale = 0.01; await new Promise((r) => setTimeout(r, 1200)); await findHouse(); if (!gone() && view) enter(); } }
  function field(tab, r) {
    if (gone()) return;
    if (!view || !r || !ctx.tabs.shown().includes(tab)) { if (brain.ledge) { brain.ledge = null; wake(); } return; }
    ledgeTab = tab; const v = tab.view.getBounds(), z = tab.view.webContents.getZoomFactor(), n = (x) => (Number.isFinite(+x) ? +x * z : 0);
    brain.setLedge({ l: v.x + n(r.l), r: v.x + n(r.r), y: v.y + n(r.t), b: v.y + n(r.b) }); wake();
  }
  app.on('before-quit', () => ctx.store.save('pet'));
  function stop() { dead = true; clearTimeout(timer); drag = null; ctx.store.save('pet'); }
  return { stop, apply, start, raise, toggle, give, menu, field, wake: () => view && wake(), brain, views: () => ({ view, toy }), state: () => ({ cheekyOK: P().cheeky === 'off' || mouse.can(), food: Math.round(brain.stats.food), fun: Math.round(brain.stats.fun), energy: Math.round(brain.stats.energy), love: brain.stats.love, mood: P().out ? brain.mood() : 'дома' }) };
};
