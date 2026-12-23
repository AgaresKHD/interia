/* Каркас окна: вкладки, адресная строка, полосы, тема. */
const $ = (s) => document.querySelector(s);
const api = window.interia;
let S, st, icons, engines, info;

function ic(name, cls) {
  const NS = 'http://www.w3.org/2000/svg', s = document.createElementNS(NS, 'svg'); s.setAttribute('viewBox', '0 0 256 256'); s.setAttribute('aria-hidden', 'true'); if (cls) s.setAttribute('class', cls);
  for (const [t, a] of icons[name] || []) { const c = document.createElementNS(NS, t); for (const k in a) c.setAttribute(k, a[k]); s.append(c); }
  return s;
}
function h(tag, p = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(p)) { if (v == null || v === false) continue; if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (k === 'style') e.style.cssText = v; else if (k in e && k !== 'list') e[k] = v; else e.setAttribute(k, v === true ? '' : v); }
  e.append(...kids.flat().filter((x) => x != null && x !== false)); return e;
}
const ib = (icon, title, onclick, p = {}) => h('button', { type: 'button', className: 'ib', title, ariaLabel: title.replace(/ \(.*\)$/, ''), onclick, ...p }, ic(icon));
const below = (el) => { const r = el.getBoundingClientRect(); return { x: r.left, y: r.bottom + 4 }; };
const set = (p, v) => { const k = p.split('.'), l = k.pop(); let o = S; k.forEach((x) => (o = o[x])); o[l] = v; if (p.startsWith('design')) applyDesign(); api.call('set', p, v); };
const pretty = (u) => { try { return decodeURI(u).replace(/^https?:\/\/(www\.)?/, '').replace(/^([^/?#]+)\/$/, '$1'); } catch { return u; } };

/* Тема */
const userCSS = new CSSStyleSheet(); document.adoptedStyleSheets = [userCSS];
const FONTS = { onest: 'Onest,system-ui,sans-serif', unbounded: 'Unbounded,Onest,sans-serif', system: 'system-ui,"Segoe UI",sans-serif' };
let lastCSS, lastBar;
function applyDesign() {
  const d = S.design, t = InteriaTheme.build(d), r = document.documentElement, b = document.body;
  for (const k in t) r.style.setProperty('--' + k, t[k]);
  r.style.colorScheme = d.mode; r.style.setProperty('--font', FONTS[d.font]); r.style.setProperty('--gap', d.frame + 'px'); r.style.setProperty('--radius', d.radius + 'px'); r.style.setProperty('--pw', d.panelWidth + 'px');
  const fs = b.classList.contains('fs'); b.className = [d.tabs, d.tabShape, d.density, fs && 'fs', d.art && InteriaTheme.wall(d.wallpaper) && 'drawn', !d.art && 'noart', b.classList.contains('two-up') && 'two-up'].filter(Boolean).join(' ');
  const home = d.tabs === 'left' ? $('#side') : $('#strip');
  if ($('#tabs').parentElement !== home) { home.prepend($('#tabs')); $('#tabs').after($('#newtab')); }
  const w = InteriaTheme.wall(d.wallpaper) || 'sakura'; $('#art').style.backgroundImage = b.classList.contains('drawn') ? `url(../assets/walls/${w}.jpg)` : ''; r.style.setProperty('--thumb', `url(../assets/thumbs/${w}.jpg)`);
  if (d.css !== lastCSS) { lastCSS = d.css; try { userCSS.replaceSync(d.css); } catch {} }
  const cozy = d.density === 'cozy', bar = { color: d.tabs === 'left' ? t.surface : t.frame, symbolColor: t.text, height: d.tabs === 'left' ? (cozy ? 46 : 39) : (cozy ? 44 : 37) };
  if (JSON.stringify(bar) !== lastBar) { lastBar = JSON.stringify(bar); api.call('titlebar', bar); }
  buttons(); showPanel?.();
  reportSlot();
}
let slotKey;
function reportSlot() {
  const r = $('#slot').getBoundingClientRect(), o = { x: r.left, y: r.top, width: r.width, height: r.height, radius: S.design.radius }, k = JSON.stringify(o);
  if (k !== slotKey) { slotKey = k; api.call('slot', o); }
}

/* Кнопки */
function buttons() {
  const b = S.design.buttons, t = active();
  $('#home').hidden = !b.home; $('#rd').hidden = !b.reader || !/^https?:/.test(t?.url || '') || t.error; $('#tr').hidden = !b.translate || !t?.url; $('#star').hidden = !b.star || !t?.url; $('#dl').hidden = !b.downloads && !$('#dl').querySelector('i'); $('#nt').hidden = !b.notes; petButton();
  $('#shield').hidden = !b.shield || !t?.blocked; $('#zoom').hidden = !t || t.zoom === 100;
}
const petArt = (f) => api.call('art', f);
function petButton() { const e = $('#pb'), p = S.pet; e.hidden = !p.on || !S.design.buttons.pet; InteriaPets.drawHouse(petArt, e.firstElementChild, p, 72).catch(() => {}); const n = InteriaPets.nameOf(p); e.title = p.out ? `${n} гуляет. Щёлкните, чтобы открыть меню` : `${n} дома. Щёлкните, чтобы открыть меню`; }
const active = () => st.tabs.find((t) => t.id === st.activeId);
function build() {
  $('#nav').append(ib('arrow-left', 'Назад (Alt+←)', () => api.call('tab', 'back'), { id: 'back' }), ib('arrow-right', 'Вперёд (Alt+→)', () => api.call('tab', 'forward'), { id: 'fwd' }),
    ib('rotate-cw', 'Обновить (Ctrl+R)', () => api.call('tab', active()?.loading ? 'stop' : 'reload'), { id: 'rel' }), ib('house', 'Домой', () => api.call('tab', 'home'), { id: 'home' }));
  $('#inaddr').append(h('button', { type: 'button', className: 'ib', id: 'zoom', title: 'Вернуть 100%', onclick: () => api.call('tab', 'zoom0') }), h('button', { type: 'button', className: 'ib', id: 'shield', title: 'Заблокированные запросы', onclick: (e) => api.call('menu', 'site', below(e.currentTarget)) }, ic('shield-check'), h('span')),
    ib('reader', 'Режим чтения (F9)', () => api.call('act', 'reader'), { id: 'rd' }), ib('languages', 'Перевести страницу (Ctrl+Shift+E)', () => api.call('act', 'translate'), { id: 'tr' }), ib('star', 'В закладки (Ctrl+D)', () => api.call('act', 'star'), { id: 'star' }));
  $('#tools').append(h('button', { type: 'button', className: 'ib', id: 'pb', ariaLabel: 'Домик питомца', onclick: (e) => api.call('pet', 'menu', below(e.currentTarget)) }, h('canvas')), ib('notebook-pen', 'Заметки', () => openPanel('notes', true), { id: 'nt' }), ib('download', 'Загрузки (Ctrl+J)', () => openPanel('downloads', true), { id: 'dl' }),
    ib('panel-right', 'Показать или спрятать панель (Ctrl+B)', () => togglePanel(), { id: 'pt' }), ib('ellipsis-vertical', 'Меню', (e) => api.call('menu', 'main', below(e.currentTarget)), { id: 'mm' }));
  $('#newtab').append(ic('plus')); $('#newtab').onclick = () => api.call('tab', 'new');
  $('#site').onclick = (e) => api.call('menu', 'site', below(e.currentTarget));
  $('#strip').ondblclick = (e) => { if (e.target.id === 'tabs') api.call('tab', 'new'); };
}

/* Вкладки */
const nodes = new Map();
function tabNode(id) {
  const n = h('div', { className: 'tab', role: 'tab', tabIndex: 0 }, h('span', { className: 'in' }, h('span', { className: 'ico' }), h('span', { className: 't' }), h('button', { type: 'button', className: 'snd', tabIndex: -1 }), h('button', { type: 'button', className: 'x', title: 'Закрыть (Ctrl+W)', ariaLabel: 'Закрыть вкладку', tabIndex: -1 }, ic('x'))));
  n.querySelector('.x').onclick = (e) => { e.stopPropagation(); api.call('tab', 'close', id); };
  n.querySelector('.snd').onclick = (e) => { e.stopPropagation(); api.call('tab', 'mute', id); };
  n.onauxclick = (e) => { if (e.button === 1) api.call('tab', 'close', id); };
  n.oncontextmenu = (e) => api.call('menu', 'tab', { x: e.clientX, y: e.clientY }, id);
  n.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') api.call('tab', 'activate', id); if (e.key === 'Delete') api.call('tab', 'close', id); };
  n.onpointerdown = (e) => {
    if (e.button || e.target.closest('.x,.snd')) return;
    if (id !== st.activeId) api.call('tab', 'activate', id);
    const side = S.design.tabs === 'left', p = side ? 'clientY' : 'clientX', start = e[p]; let moved = false;
    n.setPointerCapture(e.pointerId);
    n.onpointermove = (m) => {
      if (!moved && Math.abs(m[p] - start) < 6) return; moved = true; n.classList.add('drag'); dragging = true;
      const o = [...$('#tabs').children].filter((x) => x !== n), i = o.findIndex((x) => { const r = x.getBoundingClientRect(); return m[p] < (side ? r.top + r.height / 2 : r.left + r.width / 2); });
      const ref = i < 0 ? null : o[i]; if (n.nextSibling !== ref) $('#tabs').insertBefore(n, ref);
    };
    n.onpointerup = n.onpointercancel = () => { n.onpointermove = n.onpointerup = n.onpointercancel = null; n.classList.remove('drag'); if (moved) { dragging = false; api.call('tab', 'move', id, [...$('#tabs').children].indexOf(n)); } };
  };
  return n;
}
let dragging = false;
function drawTabs() {
  const box = $('#tabs'), seen = new Set();
  st.tabs.forEach((t, i) => {
    seen.add(t.id); let n = nodes.get(t.id); if (!n) nodes.set(t.id, (n = tabNode(t.id)));
    if (!dragging && box.children[i] !== n) box.insertBefore(n, box.children[i] || null);
    const on = t.id === st.activeId;
    n.className = ['tab', on && 'active', st.split?.on && !on && (st.split.a === t.id || st.split.b === t.id) && 'mate', t.pinned && 'pinned', t.private && 'priv', t.asleep && 'asleep', n.classList.contains('drag') && 'drag'].filter(Boolean).join(' ');
    n.setAttribute('aria-selected', on); n.title = t.title; n.querySelector('.t').textContent = t.title;
    const key = t.loading ? 'spin' : t.error ? 'e' : t.private && !t.url ? 'p' : t.favicon || (t.url ? 'g' : 'n'), ico = n.querySelector('.ico');
    if (ico.dataset.k !== key) {
      ico.dataset.k = key;
      const fallback = () => ic('globe');
      ico.replaceChildren(key === 'spin' ? h('span', { className: 'spin' }) : key === 'e' ? ic('triangle-alert') : key === 'p' ? ic('venetian-mask') : key === 'g' ? fallback() : key === 'n' ? h('img', { src: '../assets/icon.svg', alt: '' }) : h('img', { src: t.favicon, alt: '', draggable: false, onerror: () => ico.replaceChildren(fallback()) }));
    }
    const s = n.querySelector('.snd'); s.hidden = !t.audible && !t.muted; if (!s.hidden && s.dataset.m !== String(t.muted)) { s.dataset.m = t.muted; s.replaceChildren(ic(t.muted ? 'volume-x' : 'volume-2')); s.title = t.muted ? 'Включить звук' : 'Выключить звук'; }
    if (on && !n.dataset.on) n.scrollIntoView({ block: 'nearest', inline: 'nearest' }); n.dataset.on = on ? 1 : '';
  });
  for (const [id, n] of nodes) if (!seen.has(id)) { n.remove(); nodes.delete(id); }
}
let shownTab, relState, siteState;
function draw() {
  drawTabs(); const t = active(); if (!t) return;
  $('#back').disabled = !t.canBack; $('#fwd').disabled = !t.canForward;
  if (relState !== t.loading) { relState = t.loading; $('#rel').replaceChildren(ic(t.loading ? 'x' : 'rotate-cw')); $('#rel').title = t.loading ? 'Остановить' : 'Обновить (Ctrl+R)'; }
  const url = $('#url');
  if (shownTab !== t.id) { shownTab = t.id; if (document.activeElement === url && t.url) url.blur(); editing = false; closeSuggest(); closeFind(); }
  if (!editing) url.value = document.activeElement === url ? t.url : pretty(t.url);
  const site = t.private ? 'p' : !t.url ? 's' : t.error ? 'e' : t.url.startsWith('https:') ? 'l' : t.url.startsWith('file:') || /^http:\/\/(localhost|127\.)/.test(t.url) ? 'f' : 'h';
  if (siteState !== site) { siteState = site; const b = $('#site'); b.replaceChildren(ic({ p: 'venetian-mask', s: 'search', e: 'triangle-alert', l: 'lock', f: 'file', h: 'triangle-alert' }[site])); if (site === 'p') b.append('Приватно'); if (site === 'h') b.append('Не защищено'); b.disabled = false; }
  $('#star').classList.toggle('on', t.starred); $('#star').querySelector('svg').classList.toggle('fill', t.starred); $('#star').title = t.starred ? 'Убрать из закладок (Ctrl+D)' : 'В закладки (Ctrl+D)';
  $('#tr').classList.toggle('on', t.translated); $('#tr').title = t.translated ? 'Вернуть оригинал' : 'Перевести страницу (Ctrl+Shift+E)';
  $('#rd').classList.toggle('on', t.reader); $('#rd').title = t.reader ? 'Закрыть режим чтения (F9)' : 'Режим чтения (F9)';
  drawSplit(); toolsChanged();
  $('#shield span').textContent = t.blocked; $('#zoom').textContent = t.zoom + '%';
  buttons();
  const c = $('#find .cnt'); if (c) c.textContent = !$('#find .f').value ? '' : t.find ? (t.find.of ? `${t.find.n} из ${t.find.of}` : 'Не найдено') : '';
}

/* Граница между двумя страницами */
const GAP = 10;
function drawSplit() {
  const p = st.split, on = !!p?.on, d = $('#split'); document.body.classList.toggle('two-up', on); d.hidden = !on; if (!on) return;
  d.style.left = Math.round(($('#slot').clientWidth - GAP) * p.part) + 'px'; d.setAttribute('aria-valuenow', Math.round(p.part * 100));
}
function initSplit() {
  const d = $('#split'), go = (v) => { st.split.part = Math.min(0.8, Math.max(0.2, v)); drawSplit(); api.call('part', st.split.part); };
  d.onpointerdown = (e) => { d.setPointerCapture(e.pointerId); d.classList.add('on'); d.onpointermove = (m) => { const r = $('#slot').getBoundingClientRect(); go((m.clientX - r.left - GAP / 2) / (r.width - GAP)); }; d.onpointerup = d.onpointercancel = () => { d.onpointermove = null; d.classList.remove('on'); }; };
  d.ondblclick = () => go(0.5); d.onkeydown = (e) => { if (/^Arrow(Left|Right)$/.test(e.key)) go(st.split.part + (e.key === 'ArrowLeft' ? -0.05 : 0.05)); };
}

/* Адресная строка */
let editing = false, items = [], pick = 0, seq = 0;
function suggestRect() { const r = $('#address').getBoundingClientRect(); return { x: r.left - 12, y: r.bottom + 2, width: r.width + 24, height: items.length * 40 + 36 }; }
function drawSuggest() { if (items.length) api.call('suggest-show', suggestRect(), { items, pick }); else api.call('suggest-hide'); }
function closeSuggest() { if (items.length) { items = []; api.call('suggest-hide'); } seq++; }
function initAddress() {
  const u = $('#url'); let t;
  u.onfocus = () => { u.value = active()?.url || ''; editing = false; requestAnimationFrame(() => u.select()); };
  u.onblur = () => { setTimeout(() => { if (document.activeElement !== u || !document.hasFocus()) { editing = false; closeSuggest(); draw(); } }, 160); };
  u.oninput = () => { editing = true; clearTimeout(t); const my = ++seq; if (!u.value.trim()) return closeSuggest(); t = setTimeout(async () => { const r = await api.call('suggest', u.value); if (my !== seq || !editing) return; items = r.items; pick = 0; drawSuggest(); }, 60); };
  u.onkeydown = (e) => {
    if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && items.length) { e.preventDefault(); pick = (pick + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length; drawSuggest(); }
    if (e.key === 'Escape') { e.preventDefault(); if (items.length) closeSuggest(); else { editing = false; u.blur(); api.call('tab', 'focus'); } }
    if (e.key === 'Enter') {
      e.preventDefault(); clearTimeout(t); const v = u.value, it = pick > 0 && items[pick]; editing = false; closeSuggest(); u.blur();
      if (it) api.call('suggest-pick', it); else if (e.altKey) api.call('tab', 'new').then(() => api.call('go', v)); else api.call('go', v);
    }
  };
  $('#address').onsubmit = (e) => e.preventDefault();
}

/* Поиск по странице и вопросы сайтов */
function openFind() {
  let b = $('#find');
  if (!b) {
    const f = h('input', { className: 'f', placeholder: 'Найти на странице', ariaLabel: 'Найти на странице' });
    const go = (o) => api.call('find', f.value, o);
    f.oninput = () => { go({}); draw(); };
    f.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); go({ next: true, back: e.shiftKey }); } if (e.key === 'Escape') closeFind(true); };
    b = h('div', { className: 'bar', id: 'find' }, f, h('span', { className: 'cnt', role: 'status' }), ib('chevron-up', 'Предыдущее (Shift+Enter)', () => go({ next: true, back: true })), ib('chevron-down', 'Следующее (Enter)', () => go({ next: true })), h('span', { className: 'grow' }), ib('x', 'Закрыть (Esc)', () => closeFind(true)));
    $('#bars').append(b);
  }
  const f = b.querySelector('.f'); f.focus(); f.select(); if (f.value) api.call('find', f.value, {});
}
function closeFind(refocus) { const b = $('#find'); if (b) { b.remove(); api.call('find', '', { close: refocus }); } }
function drawPrompts(list) {
  document.querySelectorAll('.ask').forEach((n) => { if (!list.some((p) => p.id === n.dataset.id)) n.remove(); });
  for (const p of list) {
    if (document.querySelector(`.ask[data-id="${p.id}"]`)) continue;
    const ans = (v) => () => api.call('answer', p.id, v); let n;
    if (p.kind === 'login') {
      const user = h('input', { className: 'f', placeholder: 'Логин', ariaLabel: 'Логин' }), pass = h('input', { className: 'f', type: 'password', placeholder: 'Пароль', ariaLabel: 'Пароль' });
      n = h('form', { className: 'bar ask', onsubmit: (e) => { e.preventDefault(); ans({ user: user.value, pass: pass.value })(); } }, h('span', { className: 'grow' }, h('b', {}, p.host), ' ' + p.text), user, pass, h('button', { className: 'btn pri' }, 'Войти'), h('button', { type: 'button', className: 'btn', onclick: ans(null) }, 'Отмена'));
    } else if (p.kind === 'password') n = h('div', { className: 'bar ask', role: 'alert' }, ic('key'), h('span', { className: 'grow' }, p.update ? 'Обновить пароль для ' : 'Сохранить пароль для ', h('b', {}, p.host), p.user && ` (${p.user})`, '?'), h('button', { className: 'btn pri', onclick: ans(true) }, p.update ? 'Обновить' : 'Сохранить'), h('button', { className: 'btn', onclick: ans(null) }, 'Не сейчас'), !p.update && h('button', { className: 'btn', onclick: ans('never') }, 'Никогда для этого сайта'));
    else n = h('div', { className: 'bar ask', role: 'alert' }, h('span', { className: 'grow' }, h('b', {}, p.host), ' ' + p.text), h('button', { className: 'btn pri', onclick: ans(true) }, 'Разрешить'), h('button', { className: 'btn', onclick: ans(false) }, p.remember ? 'Запретить' : 'Не открывать'));
    n.dataset.id = p.id; $('#bars').append(n);
  }
}

addEventListener('DOMContentLoaded', async () => {
  const d = await api.call('init'); ({ settings: S, state: st, icons, engines } = d); info = d;
  build(); initAddress(); initPanel(); initSplit(); applyDesign(); draw(); requestAnimationFrame(() => api.call('ready'));
  new ResizeObserver(() => { reportSlot(); drawSplit(); }).observe($('#slot')); new ResizeObserver(reportSlot).observe($('#bars')); addEventListener('resize', () => { reportSlot(); drawSplit(); if (items.length) drawSuggest(); });
  api.on('state', (s) => { st = s; draw(); });
  api.on('settings', (s) => { S = s; applyDesign(); syncPanel(); });
  api.on('prompts', drawPrompts);
  api.on('focus-address', () => { const u = $('#url'); if (document.activeElement === u) u.select(); else u.focus(); });
  api.on('find', openFind); api.on('page-focus', () => { if (document.activeElement === $('#url')) $('#url').blur(); });
  api.on('suggest-picked', () => { editing = false; items = []; $('#url').blur(); draw(); });
  api.on('panel-toggle', togglePanel); api.on('panel-open', (k) => openPanel(k));
  api.on('changed', (n) => listChanged(n)); api.on('cloud', (c) => { if (c) { cloudState = c; if (c.status === 'busy') accNote = ''; drawAccount(); } }); api.on('update', (u) => { upd = u; drawUpdate(); });
  api.on('downloading', (s) => { let i = $('#dl i'); if (s.n && !i) $('#dl').append((i = h('i'))); if (!s.n) i?.remove(); else i.style.setProperty('--part', Math.round(s.part * 100) + '%'); buttons(); });
  api.on('fullscreen', (f) => { document.body.classList.toggle('fs', f); reportSlot(); });
});
