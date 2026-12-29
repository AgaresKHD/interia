const { contextBridge, ipcRenderer, webFrame } = require('electron');
const call = (ch, ...a) => ipcRenderer.invoke('page:' + ch, ...a);

if (location.protocol === 'interia:') {
  const own = (ch, ...a) => ipcRenderer.invoke('own:' + ch, ...a);
  contextBridge.exposeInMainWorld('interiaPage', {
    data: () => own('data'), assistant: () => own('assistant'), assistantAsk: (q) => own('assistant-ask', String(q).slice(0, 2000)), go: (q) => own('go', q), shortcuts: (l) => own('shortcuts', l), tasks: (l) => own('tasks', l), timer: (w) => own('timer', w), pet: () => own('pet'), weather: () => own('weather'), city: (n) => own('city', n), reader: () => own('reader'), readerSet: (k, v) => own('reader-set', k, v), readerClose: () => own('reader-close'), retry: (h) => own('retry', h), back: () => own('back'),
    onData: (f) => { ipcRenderer.on('newtab:data', (_e, d) => f(d)); },
  });
}

/* ---------- Кот не должен закрывать поле, в котором печатают ---------- */
if (window.top === window) {
  let el = null, last = '';
  const typing = (e) => e && (e.isContentEditable || e.localName === 'textarea' || (e.localName === 'input' && !/^(checkbox|radio|button|submit|range|color|file|image|reset|hidden)$/.test(e.type)));
  const tell = () => { let r = null; if (el?.isConnected) { const b = el.getBoundingClientRect(); if (b.width && b.bottom > innerHeight - 260) r = { l: b.left, t: b.top, r: b.right, b: b.bottom }; } const k = JSON.stringify(r && Object.values(r).map(Math.round)); if (k !== last) { last = k; ipcRenderer.invoke('page:field', r).catch(() => {}); } };
  addEventListener('focusin', (e) => { const t = e.composedPath()[0]; el = typing(t) ? t.closest?.('[contenteditable]') || t : null; tell(); }, true);
  addEventListener('focusout', () => { el = null; setTimeout(tell, 120); }, true);
  addEventListener('input', () => el && tell(), true); addEventListener('resize', () => el && tell()); addEventListener('scroll', () => el && requestAnimationFrame(tell), true);
}

const READER = location.protocol === 'interia:' && location.host === 'reader';

/* ---------- Мини-панель над выделенным текстом ---------- */
const LANGS = { ru: 'русский', en: 'английский', pl: 'польский', uk: 'украинский', be: 'белорусский', de: 'немецкий', fr: 'французский', es: 'испанский', it: 'итальянский', pt: 'португальский', cs: 'чешский', tr: 'турецкий', kk: 'казахский', 'zh-CN': 'китайский', ja: 'японский', ko: 'корейский', ar: 'арабский' };
const langName = (l) => LANGS[l] || LANGS[String(l).split('-')[0]] || (String(l).startsWith('zh') ? 'китайский' : l);
const CSS_TEXT = `
:host{all:initial!important;position:fixed!important;inset:var(--y,0) auto auto var(--x,0)!important;margin:0!important;padding:0!important;border:0!important;background:none!important;width:max-content!important;height:auto!important;max-width:none!important;max-height:none!important;overflow:visible!important;z-index:2147483647!important;display:block!important;color-scheme:var(--scheme)!important}
*{box-sizing:border-box;margin:0;font:inherit;color:inherit}
.p{font:14px/1.45 'Segoe UI Variable Text','Segoe UI',system-ui,-apple-system,sans-serif;color:var(--text);background:var(--surface);border:1px solid var(--line);border-radius:14px;box-shadow:0 10px 30px -8px rgb(12 4 24/.5),0 2px 6px rgb(12 4 24/.22);display:flex;flex-direction:column;max-width:min(420px,calc(100vw - 16px));overflow:hidden;user-select:none;-webkit-user-select:none}
.p.below{flex-direction:column-reverse}
@media(prefers-reduced-motion:no-preference){.p{animation:in .14s cubic-bezier(.2,.8,.3,1)}@keyframes in{from{opacity:0;transform:translateY(4px)}}}
.row{display:flex;gap:2px;padding:4px;align-items:center}
button{border:0;background:none;height:32px;min-width:32px;padding:0 7px;border-radius:10px;display:inline-flex;align-items:center;justify-content:center;gap:6px;cursor:pointer;color:var(--text);white-space:nowrap}
button:hover{background:var(--hover)}button:active{background:var(--soft);color:var(--onSoft)}
button:focus-visible,select:focus-visible{outline:2px solid var(--accent);outline-offset:-2px}
button.on{background:var(--accent);color:var(--onAccent)}
button.main{padding:0 10px;font-weight:600}
svg{width:18px;height:18px;flex:none;fill:currentColor}svg [opacity]{fill:var(--accent);opacity:.42}button.on svg [opacity]{fill:currentColor}
.chip{color:var(--onSoft);background:var(--soft);font-weight:600;padding:0 10px;margin-left:2px;max-width:200px;overflow:hidden;text-overflow:ellipsis;display:inline-block;line-height:32px}
.card{padding:12px 14px 10px;border-bottom:1px solid var(--line);width:min(400px,calc(100vw - 18px))}
.below .card{border-bottom:0;border-top:1px solid var(--line)}
.head{display:flex;align-items:center;gap:6px;color:var(--muted);font-size:12.5px;margin-bottom:6px;min-height:26px}
.head b{font-weight:600;color:var(--text)}.sp{flex:1}
.head button{height:26px;min-width:26px;padding:0 5px;border-radius:8px}.head svg{width:15px;height:15px}
select{appearance:none;border:0;background-color:var(--raise);border-radius:8px;height:26px;padding:0 22px 0 9px;background-image:linear-gradient(45deg,transparent 50%,var(--muted) 50%),linear-gradient(-45deg,transparent 50%,var(--muted) 50%);background-size:4px 4px;background-position:right 12px top 11px,right 8px top 11px;background-repeat:no-repeat;color:var(--text);cursor:pointer;font-size:12.5px}
select:hover{background-color:var(--hover)}option{background:var(--surface);color:var(--text)}
.body{font-size:15px;line-height:1.5;max-height:220px;overflow:auto;white-space:pre-wrap;overflow-wrap:anywhere;user-select:text;-webkit-user-select:text;scrollbar-width:thin;scrollbar-color:var(--line) transparent}
.body.err{color:var(--danger)}
.wait{height:14px;border-radius:7px;background:var(--hover);margin:5px 0}.wait+.wait{width:62%}
@media(prefers-reduced-motion:no-preference){.wait{animation:w 1s ease-in-out infinite alternate}@keyframes w{to{opacity:.45}}}
.repl{margin-top:8px;background:var(--soft);color:var(--onSoft);font-weight:600;padding:0 12px}
.repl:hover{background:var(--accent);color:var(--onAccent)}
`;
let host, root, panel, cfg, cur = null, token = 0, drag = false;

const el = (t, c, txt) => { const e = document.createElement(t); if (c) e.className = c; if (txt != null) e.textContent = txt; return e; };
const icon = (n) => {
  const NS = 'http://www.w3.org/2000/svg', s = document.createElementNS(NS, 'svg'); s.setAttribute('viewBox', '0 0 256 256'); s.setAttribute('aria-hidden', 'true');
  for (const [t, a] of cfg.icons[n] || []) { const c = document.createElementNS(NS, t); for (const k in a) c.setAttribute(k, a[k]); s.append(c); }
  return s;
};
const btn = (ic, label, f, text) => {
  const b = el('button'); b.type = 'button'; b.title = label; b.setAttribute('aria-label', label); if (ic) b.append(icon(ic)); if (text) b.append(el('span', '', text));
  b.addEventListener('click', (e) => { e.stopPropagation(); f(b); }); return b;
};
const flash = (b, ic) => { const old = b.querySelector('svg'); if (!old) return; const n = icon(ic); old.replaceWith(n); b.classList.add('on'); setTimeout(() => { if (n.isConnected) n.replaceWith(old); b.classList.remove('on'); }, 1100); };

function hide() {
  token++; cur = null; speechSynthesis?.cancel?.();
  if (host) { host.remove(); host = null; }
}
function readSelection(ev) {
  const a = document.activeElement;
  if (a && (a.tagName === 'TEXTAREA' || (a.tagName === 'INPUT' && /^(text|search|url|email|tel|)$/.test(a.type)))) {
    let s = '', st = 0, en = 0; try { st = a.selectionStart; en = a.selectionEnd; s = a.value.slice(st, en); } catch {}
    if (!s.trim()) return null;
    const r = a.getBoundingClientRect(), x = ev?.clientX ?? r.left + r.width / 2, y = ev?.clientY ?? r.top;
    return { text: s.trim(), raw: s, field: a, st, en, editable: !a.readOnly && !a.disabled, rect: () => { const n = a.getBoundingClientRect(); return { left: x - 1, right: x + 1, top: Math.max(n.top, y - 14 + n.top - r.top), bottom: Math.min(n.bottom, y + 14 + n.top - r.top) }; } };
  }
  if (a && a.tagName === 'INPUT' && a.type === 'password') return null;
  const s = getSelection(); if (!s || s.isCollapsed || !s.rangeCount) return null;
  const text = s.toString().trim(); if (!text) return null;
  const range = s.getRangeAt(0).cloneRange(), n = range.commonAncestorContainer, pe = n.nodeType === 1 ? n : n.parentElement;
  return {
    text, range, editable: !!pe?.isContentEditable,
    rect: () => {
      const rs = [...range.getClientRects()].filter((r) => r.width > 0 && r.height > 0), v = rs.filter((r) => r.bottom > 0 && r.top < innerHeight), all = v.length ? v : rs;
      if (!all.length) return range.getBoundingClientRect();
      const first = all[0], line = all.filter((r) => Math.abs(r.top - first.top) < 6);
      return { left: Math.min(...line.map((r) => r.left)), right: Math.max(...line.map((r) => r.right)), top: Math.min(...all.map((r) => r.top)), bottom: Math.max(...all.map((r) => r.bottom)) };
    },
  };
}
function place(flip) {
  if (!host || !cur) return;
  const r = cur.rect(), b = panel.getBoundingClientRect(), w = panel.offsetWidth, h = panel.offsetHeight, gap = 8;
  if (r.bottom < -4 || r.top > innerHeight + 4) { panel.style.visibility = 'hidden'; return; }
  panel.style.visibility = 'visible';
  if (flip) {
    // Панель стоит над текстом; если сверху тесно, уходит вниз.
    const needAbove = h + gap + 6;
    cur.below = r.top < needAbove && innerHeight - r.bottom > r.top;
    panel.classList.toggle('below', cur.below);
  }
  const x = Math.max(8, Math.min(innerWidth - w - 8, (r.left + r.right) / 2 - w / 2));
  let y = cur.below ? r.bottom + gap : r.top - gap - h;
  y = Math.max(6, Math.min(innerHeight - h - 6, y));
  // Координаты идут переменными: правила :host намеренно сильнее стилей страницы.
  host.style.setProperty('--x', Math.round(x) + 'px'); host.style.setProperty('--y', Math.round(y) + 'px');
}
async function show(ev, force) {
  const sel = readSelection(ev);
  if (!sel || sel.text.length > 20000) return hide();
  if (cur && host && cur.text === sel.text && !force) return;
  const my = ++token;
  cfg = await call('cfg').catch(() => null);
  if (my !== token || !cfg || (!cfg.sel.enabled && !force)) return;
  const [needs, smart] = await Promise.all([call('needs', sel.text, document.documentElement.lang).catch(() => false), call('smart', sel.text).catch(() => null)]);
  if (my !== token) return;
  host?.remove();
  cur = sel; cur.needs = needs;
  host = document.createElement('interia-panel'); root = host.attachShadow({ mode: 'closed' });
  const sheet = new CSSStyleSheet(); sheet.replaceSync(CSS_TEXT + `:host{${Object.entries(cfg.tokens).map(([k, v]) => `--${k}:${v}`).join(';')};--scheme:${parseInt(cfg.tokens.frame.slice(1, 3), 16) < 128 ? 'dark' : 'light'}}`); root.adoptedStyleSheets = [sheet];
  panel = el('div', 'p'); panel.setAttribute('role', 'toolbar'); panel.setAttribute('aria-label', 'Действия с выделенным текстом'); root.append(panel);
  // Клик по кнопке не должен сбрасывать выделение.
  panel.addEventListener('mousedown', (e) => { if (e.target.tagName !== 'SELECT' && !e.target.closest('.body')) e.preventDefault(); });
  const row = el('div', 'row'), B = cfg.sel.buttons, single = sel.text.length <= 120;
  if (smart) { const c = btn(null, smart.url ? 'Открыть в новой вкладке' : 'Скопировать', (b) => { if (smart.url) { call('open', smart.url); hide(); } else { call('copy', smart.copy || smart.value.replace(/^[=≈]\s*/, '')); b.textContent = 'Скопировано'; } }); c.className = 'chip'; c.textContent = smart.value; row.append(c); }
  const auto = force || (needs && !smart && cfg.sel.auto && B.translate && !cfg.private && !sel.editable && sel.text.length <= 3000), label = needs && !auto;
  if (B.translate) { const b = btn('languages', 'Перевести', () => translateCard(), 'Перевести'); if (label) b.classList.add('main'); row.append(b); }
  if (B.copy) row.append(btn('copy', 'Копировать', (b) => { call('copy', sel.text); flash(b, 'check'); }));
  if (B.search) row.append(btn('search', 'Искать в ' + cfg.engine, () => { call('search', sel.text); hide(); }));
  if (B.speak) row.append(btn('volume-2', 'Прочитать вслух', (b) => speak(sel.text, b)));
  if (B.mark && sel.range && !sel.editable) row.append(btn('highlighter', 'Выделить маркером', () => mark(sel)));
  if (B.note) row.append(btn('notebook-pen', 'Сохранить в заметки', async (b) => { await call('note', 'note', sel.text); flash(b, 'check'); }));
  if (B.quote && top === self) row.append(btn('quote', 'Копировать цитату со ссылкой', (b) => { call('copy', `«${sel.text}»\n— ${document.title}, ${fragment(sel.text)}`); flash(b, 'check'); }));
  if (B.wiki && single) row.append(btn('book-open', 'Узнать в Википедии', () => wikiCard(sel.text)));
  if (B.layout && sel.editable && /[A-Za-zА-Яа-яЁё]/.test(sel.text)) row.append(btn('keyboard', 'Исправить раскладку: ghbdtn → привет', async () => replaceWith(sel, await call('layout', sel.raw ?? sel.text), true)));
  if (!row.childElementCount) return;
  panel.append(row);
  // popover поднимает панель выше любых слоёв страницы.
  host.popover = 'manual'; (document.fullscreenElement || document.documentElement).append(host); try { host.showPopover(); } catch {}
  place(true);
  if (auto) translateCard();
}
const fragment = (t) => {
  const e = (s) => encodeURIComponent(s).replace(/-/g, '%2D'), w = t.replace(/\s+/g, ' ').split(' ');
  return (READER ? new URLSearchParams(location.search).get('u') : location.href).split('#')[0] + '#:~:text=' + (w.length > 10 ? e(w.slice(0, 4).join(' ')) + ',' + e(w.slice(-4).join(' ')) : e(w.join(' ')));
};
function card() { panel.querySelector('.card')?.remove(); const c = el('div', 'card'), h = el('div', 'head'), b = el('div', 'body'); b.setAttribute('aria-live', 'polite'); b.append(el('div', 'wait'), el('div', 'wait')); c.append(h, b); panel.prepend(c); place(true); return { c, h, b }; }
async function translateCard(to) {
  const sel = cur, my = token; if (!sel) return;
  to = to || (sel.needs ? cfg.sel.target : sel.to || (cfg.sel.target === 'en' ? 'ru' : 'en'));
  const { c, h, b } = card();
  const pick = el('select'); pick.setAttribute('aria-label', 'Язык перевода');
  for (const [k, v] of Object.entries(LANGS)) { const o = el('option', '', v); o.value = k; o.selected = k === to; pick.append(o); }
  pick.addEventListener('change', () => { sel.to = pick.value; translateCard(pick.value); });
  h.append(el('span', '', 'Перевод на'), pick, el('span', 'sp'));
  const r = await call('translate', sel.text, to).catch(() => ({ error: 'Не получилось перевести.' }));
  if (my !== token || !c.isConnected) return;
  b.textContent = r.error || r.text; b.classList.toggle('err', !!r.error);
  if (!r.error) {
    h.firstChild.textContent = `${langName(r.from)} →`; h.title = 'Переводчик: ' + r.provider;
    h.append(btn('volume-2', 'Прочитать перевод', (x) => speak(r.text, x, to)), btn('copy', 'Копировать перевод', (x) => { call('copy', r.text); flash(x, 'check'); }));
    if (sel.editable) c.append(Object.assign(btn('replace', 'Заменить выделенное переводом', () => replaceWith(sel, r.text), 'Заменить в тексте'), { className: 'repl' }));
  } else h.append(btn('rotate-cw', 'Повторить', () => translateCard(to)));
  place(true);
}
function replaceWith(sel, text, exact) {
  if (sel.field) { sel.field.focus(); sel.field.setSelectionRange(sel.st, sel.en); if (!exact) text = sel.raw.match(/^\s*/)[0] + text + sel.raw.match(/\s*$/)[0]; }
  else { const s = getSelection(); s.removeAllRanges(); s.addRange(sel.range); }
  document.execCommand('insertText', false, text); hide();
}
async function wikiCard(q) {
  const my = token, { c, h, b } = card(); h.append(el('b', '', 'Википедия'), el('span', 'sp'));
  const r = await call('wiki', q, document.documentElement.lang).catch(() => ({ error: 'Википедия не ответила.' }));
  if (my !== token || !c.isConnected) return;
  b.textContent = r.error || r.text; b.classList.toggle('err', !!r.error);
  if (!r.error) { h.firstChild.textContent = r.title; h.append(btn('external-link', 'Открыть статью', () => { call('open', r.url); hide(); })); }
  place(true);
}
async function speak(text, b, lang) {
  if (speechSynthesis.speaking) { speechSynthesis.cancel(); return; }
  const u = new SpeechSynthesisUtterance(text.slice(0, 3000)), voices = speechSynthesis.getVoices();
  lang = lang || (/[\u0400-\u04ff]/.test(text) ? 'ru' : document.documentElement.lang || 'en');
  if (!voices.length) { await new Promise((r) => setTimeout(r, 250)); }
  const all = speechSynthesis.getVoices(); if (!all.length) { b.title = 'В системе нет голосов для чтения'; flash(b, 'x'); return; }
  u.voice = all.find((v) => v.lang.toLowerCase().startsWith(lang.toLowerCase().slice(0, 2))) || null; u.lang = u.voice?.lang || lang;
  b.classList.add('on'); u.onend = u.onerror = () => b.classList.remove('on'); speechSynthesis.speak(u);
}

/* ---------- Маркер ---------- */
const marks = new Map();
let markCSS = false;
function paint() {
  if (!markCSS) { markCSS = true; webFrame.insertCSS('::highlight(interia-mark){background-color:#d9b8ff;color:#24103a}'); }
  CSS.highlights.set('interia-mark', new Highlight(...[...marks.values()].flat()));
}
async function mark(sel) {
  for (const [id, rs] of marks) if (rs.some((r) => r.compareBoundaryPoints(Range.END_TO_START, sel.range) < 0 && r.compareBoundaryPoints(Range.START_TO_END, sel.range) > 0)) { marks.delete(id); paint(); call('unmark', id); getSelection().removeAllRanges(); return hide(); }
  const id = await call('note', 'mark', sel.text); marks.set(id, [sel.range]); paint(); getSelection().removeAllRanges(); hide();
}
function findRange(text) {
  // Сравниваем без пробелов: переносы в вёрстке и в выделении различаются.
  const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, { acceptNode: (n) => (/^(SCRIPT|STYLE|NOSCRIPT)$/.test(n.parentElement?.tagName) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT) });
  let s = ''; const at = [];
  for (let n; (n = w.nextNode());) for (let i = 0; i < n.data.length; i++) if (!/\s/.test(n.data[i])) { s += n.data[i]; at.push([n, i]); if (s.length > 1.5e6) return null; }
  const q = text.replace(/\s+/g, ''), i = s.indexOf(q); if (i < 0 || !q) return null;
  const r = document.createRange(); r.setStart(...at[i]); const [n, k] = at[i + q.length - 1]; r.setEnd(n, k + 1); return r;
}
async function restoreMarks() {
  const l = await call('marks').catch(() => []); let left = l;
  for (const wait of [0, 1200, 3000]) { if (!left.length) break; await new Promise((r) => setTimeout(r, wait)); left = left.filter((m) => { const r = findRange(m.text); if (r) marks.set(m.id, [r]); return !r; }); if (marks.size) paint(); }
}

/* ---------- Перевод страницы ---------- */
let page = null;
const SKIP = /^(SCRIPT|STYLE|NOSCRIPT|CODE|PRE|TEXTAREA|KBD|SAMP|INTERIA-PANEL)$/;
const LETTERS = /\p{L}{2,}/u;
// Собирает текст абзацами: список соседних текстовых узлов внутри одного блока.
function collect(from, done) {
  const out = [], inline = new Map(); let cur = [], owner = null, size = 0;
  const cut = () => { if (cur.some((n) => LETTERS.test(n.data))) out.push(cur); cur = []; size = 0; };
  const block = (e) => { while (e && e !== document.body) { let i = inline.get(e); if (i === undefined) inline.set(e, (i = getComputedStyle(e).display === 'inline')); if (!i) break; e = e.parentElement; } return e; };
  const walk = (n) => {
    if (n.nodeType === 3) {
      if (!n.data.trim()) return; if (done.has(n)) return cut();
      const b = block(n.parentElement); if (b !== owner || size + n.data.length > 900 || cur.length >= 40) { cut(); owner = b; }
      cur.push(n); size += n.data.length;
    } else if (n.nodeType === 1) { if (SKIP.test(n.tagName) || n.tagName === 'BR' || n.isContentEditable || n.translate === false) return cut(); n.childNodes.forEach(walk); }
  };
  if (from.nodeType === 1 || !from.parentElement?.closest('script,style,noscript,code,pre,textarea,[contenteditable]')) walk(from);
  cut(); return out;
}
async function translatePage(to) {
  if (page) return; hide();
  const me = (page = { orig: new Map(), to, fails: 0, obs: null, now: new WeakMap() }); call('translated', true);
  const run = async (blocks) => {
    const groups = []; let g = [], size = 0;
    for (const b of blocks) { const n = b.reduce((a, x) => a + x.data.length, 0); if (g.length >= 30 || size + n > 3000) { groups.push(g); g = []; size = 0; } g.push(b); size += n; b.forEach((x) => me.orig.set(x, x.data)); }
    if (g.length) groups.push(g);
    let i = 0;
    await Promise.all([0, 1, 2].map(async () => {
      while (i < groups.length && page === me) {
        const part = groups[i++], res = await call('batch', part.map((b) => b.map((n) => n.data.replace(/\s+/g, ' '))), to);
        if (page !== me) return; if (!res) { me.fails++; continue; } me.ok = true;
        part.forEach((b, k) => { if (!res[k] || b.some((n) => n.data !== me.orig.get(n))) return; b.forEach((n, j) => {
          let t = res[k][j]; const o = me.orig.get(n); if (j === 0) t = o.match(/^\s*/)[0] + t.trimStart(); if (j === b.length - 1) t = t.trimEnd() + o.match(/\s*$/)[0]; n.data = t; me.now.set(n, t); }); });
      }
    }));
  };
  const observe = () => {
    let queue = new Set(), timer;
    me.obs = new MutationObserver((ms) => {
      for (const m of ms) { if (m.type === 'characterData') { if (me.now.get(m.target) !== m.target.data) { me.orig.delete(m.target); queue.add(m.target); } } else m.addedNodes.forEach((n) => queue.add(n)); }
      clearTimeout(timer); timer = setTimeout(() => { const q = [...queue].filter((n) => n.isConnected && (n.nodeType === 1 || n.nodeType === 3)); queue = new Set(); const seen = new Set(), blocks = q.flatMap((n) => collect(n, me.orig)).filter((b) => !b.some((n) => seen.has(n)) && b.every((n) => seen.add(n))); if (blocks.length) run(blocks.slice(0, 400)); }, 500);
    });
    me.obs.observe(document.body, { childList: true, subtree: true, characterData: true });
  };
  observe();
  // Сначала то, что видно на экране, потом остальное.
  const all = collect(document.body, me.orig), pos = new Map(all.map((b) => [b, b[0].parentElement.getBoundingClientRect().bottom < -50 ? 1 : 0]));
  await run(all.sort((a, b) => pos.get(a) - pos.get(b)));
  if (page !== me) return;
  if (!me.ok) { page = null; me.obs.disconnect(); return call('translated', false, me.fails ? 'Страница не перевелась: переводчики не отвечают' : 'На странице нет текста для перевода'); }
}
function restorePage() {
  const p = page; page = null; p?.obs?.disconnect();
  p?.orig.forEach((o, n) => { if (p.now.get(n) === n.data) n.data = o; }); call('translated', false);
}

/* ---------- Тёмный вид светлых сайтов ---------- */
let darkKey = null;
const DARK = `html{filter:invert(.91) hue-rotate(180deg)!important;background-color:#fff!important;min-height:100%}
img:not([src*=".svg"],[src*="image/svg"]),video,canvas,embed,object,iframe,svg image,[style*="background-image"]:not(:has(img,video)){filter:invert(1) hue-rotate(180deg)!important}
:fullscreen{filter:none!important}`;
function darken(on) {
  if (on && !darkKey) darkKey = webFrame.insertCSS(DARK); else if (!on && darkKey) { webFrame.removeInsertedCSS(darkKey); darkKey = null; }
  call('dark', on).catch(() => {});
}
if (top === self && /^https?:$/.test(location.protocol)) call('cfg').then((c) => { if (c.dark) darken(true); }).catch(() => {});

/* ---------- Пароли: подсказка у поля входа и предложение сохранить ---------- */
const PW_CSS = `
.p{max-width:none;padding:5px;gap:1px;min-width:230px}.p button{justify-content:flex-start;height:auto;min-height:44px;padding:5px 10px;gap:11px;text-align:left;width:100%}
.p button span{min-width:0;overflow:hidden;text-overflow:ellipsis;display:block}.p small{display:block;color:var(--muted);font-size:12.5px;overflow:hidden;text-overflow:ellipsis}`;
const seen = (e) => e.offsetWidth > 0 && e.offsetHeight > 0;
const TEXTY = /^(text|email|tel|)$/, SEARCHY = /search|query|поиск/i;
const isPass = (e) => e?.tagName === 'INPUT' && e.type === 'password' && !/one-time|cc-/.test(e.autocomplete);
function isLogin(e) {
  if (e?.tagName !== 'INPUT' || !TEXTY.test(e.type) || e.readOnly || e.disabled || SEARCHY.test(e.name + e.id + e.type)) return false;
  if (/username|webauthn/.test(e.autocomplete)) return true;
  const pass = [...(e.form || document).querySelectorAll('input[type=password]')].find(seen);
  if (pass && loginOf(pass) === e) return true;
  return !pass && /log.?in|user.?name|identifier|passp|account/i.test(e.name + ' ' + e.id) && (e.form || document).querySelectorAll('input:not([type=hidden],[type=checkbox],[type=submit],[type=button])').length <= 3;
}
// Логин: поле с явной пометкой, иначе последнее текстовое перед паролем.
function loginOf(pass) {
  const l = [...(pass.form || document).querySelectorAll('input')].filter((e) => TEXTY.test(e.type) && !SEARCHY.test(e.name + e.id)), before = l.filter((e) => e.compareDocumentPosition(pass) & 4);
  return l.find((e) => /username/.test(e.autocomplete)) || before.filter(seen).at(-1) || before.filter((e) => e.type === 'email' && e.value).at(-1) || null;
}
let pop = null;
const popHide = () => { pop?.host.remove(); pop = null; };
function put(e, v) { e.focus({ preventScroll: true }); e.value = v; for (const t of ['input', 'change']) e.dispatchEvent(new Event(t, { bubbles: true })); }
function popPlace() {
  if (!pop) return; const r = pop.at.getBoundingClientRect(); if (!pop.at.isConnected || r.bottom < 0 || r.top > innerHeight) return popHide();
  const h = pop.p.offsetHeight, w = pop.p.offsetWidth, y = r.bottom + 6 + h > innerHeight && r.top > h + 6 ? r.top - h - 6 : r.bottom + 6;
  pop.host.style.setProperty('--x', Math.round(Math.max(6, Math.min(innerWidth - w - 6, r.left))) + 'px'); pop.host.style.setProperty('--y', Math.round(y) + 'px');
}
async function popShow(at) {
  if (pop?.at === at || !navigator.userActivation?.isActive) return; popHide();
  const pass = isPass(at), fields = [...(at.form || document).querySelectorAll('input[type=password]')].filter(seen), fresh = pass && !at.value && (at.autocomplete === 'new-password' || (fields.length > 1 && fields[0].autocomplete !== 'current-password'));
  const [l, c] = await Promise.all([call('pw-list').catch(() => []), call('cfg').catch(() => null)]);
  if (!c || (!l.length && !fresh) || document.activeElement !== at || pop || (at.value && !l.some((x) => x.user.startsWith(at.value)) && !pass)) return;
  cfg = c; const host = document.createElement('interia-panel'), root = host.attachShadow({ mode: 'closed' }), sheet = new CSSStyleSheet(), p = el('div', 'p');
  sheet.replaceSync(CSS_TEXT + PW_CSS + `:host{${Object.entries(c.tokens).map(([k, v]) => `--${k}:${v}`).join(';')};--scheme:${parseInt(c.tokens.frame.slice(1, 3), 16) < 128 ? 'dark' : 'light'}}`); root.adoptedStyleSheets = [sheet]; root.append(p);
  p.setAttribute('role', 'group'); p.setAttribute('aria-label', 'Сохранённые пароли'); p.style.width = Math.min(360, Math.max(230, at.offsetWidth)) + 'px';
  const row = (ic, a, b, f) => { const x = el('button'), t = el('span', '', a); x.type = 'button'; t.append(el('small', '', b)); x.append(icon(ic), t); x.addEventListener('click', (e) => { if (e.isTrusted) f(); }); p.append(x); };
  if (!fresh) for (const x of l) row('user', x.user || 'Без логина', x.host, async () => {
    const r = await call('pw-get', x.id).catch(() => null); popHide(); if (!r) return;
    const ps = isPass(at) ? at : fields.find((f) => loginOf(f) === at), lo = isPass(at) ? loginOf(at) : at;
    if (lo && lo.value !== r.user && !lo.readOnly && seen(lo)) put(lo, r.user); if (ps) put(ps, r.pass); popHide();
  });
  if (fresh) row('key', 'Придумать надёжный пароль', 'Браузер предложит его сохранить', async () => { const v = await call('pw-new'); fields.filter((f) => !f.value || f === at).forEach((f) => { if (f.autocomplete !== 'current-password') put(f, v); }); popHide(); });
  p.addEventListener('mousedown', (e) => e.preventDefault());
  p.addEventListener('keydown', (e) => { const b = [...p.children], i = b.indexOf(root.activeElement); if (e.key === 'ArrowDown') b[(i + 1) % b.length].focus(); else if (e.key === 'ArrowUp') i ? b[i - 1].focus() : at.focus(); else if (e.key === 'Escape') { at.focus(); popHide(); } else return; e.preventDefault(); e.stopPropagation(); });
  pop = { host, p, at }; host.popover = 'manual'; (at.closest('dialog[open]') || document.documentElement).append(host); try { host.showPopover(); } catch {} popPlace();
}
function passSent(p) { if (!isPass(p) || !p.value) return; const ps = [...(p.form || document).querySelectorAll('input[type=password]')].filter((e) => seen(e) && e.value), l = loginOf(p); call('pw-seen', l?.value.trim() || '', (ps.find((e) => e.autocomplete === 'new-password') || ps.at(-1) || p).value).catch(() => {}); }
if (/^https?:$/.test(location.protocol)) {
  const field = (e) => { const t = e.composedPath()[0]; return isPass(t) || isLogin(t) ? t : null; };
  addEventListener('focusin', (e) => { if (pop && e.composedPath().includes(pop.host)) return; const f = field(e); if (f) popShow(f); else popHide(); }, true);
  addEventListener('click', (e) => {
    if (pop && e.composedPath().includes(pop.host)) return; const f = field(e); if (f) return popShow(f); popHide();
    // Кнопка «Войти» без настоящей формы: события submit не будет.
    const b = e.composedPath().find((x) => x.nodeType === 1 && x.matches('button,input[type=button],[role=button],a')); if (!b || !e.isTrusted) return;
    const p = [...document.querySelectorAll('input[type=password]')].find((x) => seen(x) && x.value); if (p && !(p.form && p.form.querySelector('[type=submit],button:not([type])'))) passSent(p);
  }, true);
  addEventListener('focusout', (e) => { if (pop && e.relatedTarget !== pop.host) setTimeout(() => { if (pop && document.activeElement !== pop.at && document.activeElement !== pop.host) popHide(); }, 60); }, true);
  addEventListener('input', (e) => { if (pop && e.isTrusted) popHide(); }, true);
  addEventListener('change', (e) => { const f = field(e); if (f && !isPass(f) && f.value) call('pw-user', f.value.trim()).catch(() => {}); }, true);
  addEventListener('submit', (e) => { const p = [...e.target.querySelectorAll('input[type=password]')].filter((x) => x.value).at(-1); if (p) passSent(p); }, true);
  addEventListener('keydown', (e) => {
    const t = e.composedPath()[0]; if (e.key === 'Enter' && isPass(t)) passSent(t);
    if (pop && t === pop.at) { if (e.key === 'ArrowDown') { e.preventDefault(); pop.p.firstChild.focus(); } if (e.key === 'Escape') { e.stopPropagation(); popHide(); } }
  }, true);
  addEventListener('scroll', popPlace, { capture: true, passive: true }); addEventListener('resize', popPlace); addEventListener('pagehide', popHide);
}

/* ---------- События ---------- */
const inside = (e) => host && e.composedPath().includes(host);
if (/^(https?|file):$/.test(location.protocol) || READER) {
  addEventListener('mousedown', (e) => { if (!inside(e)) { drag = e.button === 0; if (e.button === 0) hide(); } }, true);
  addEventListener('mouseup', (e) => { if (inside(e) || e.button !== 0) return; drag = false; setTimeout(() => show(e), 10); }, true);
  // Перетаскивание выделенного текста не даёт mouseup.
  addEventListener('dragstart', () => { drag = false; }, true); addEventListener('dragend', () => setTimeout(() => show(), 10), true);
  let kt, all = false; addEventListener('keydown', (e) => { if ((e.ctrlKey || e.metaKey) && e.code === 'KeyA') all = true; }, true);
  // «Выделить всё» запоминаем по нажатию: Ctrl часто отпускают раньше буквы.
  addEventListener('keyup', (e) => { if ((e.shiftKey || e.key === 'Shift' || all) && !drag) { all = false; clearTimeout(kt); kt = setTimeout(() => { if (readSelection()) show(); }, 350); } }, true);
  addEventListener('keydown', (e) => { if (!host) return; if (e.key === 'Escape') { e.stopPropagation(); hide(); } else if (!e.shiftKey && !e.ctrlKey && !e.metaKey && !e.altKey && !inside(e)) hide(); }, true);
  let raf; const follow = (e) => { if (host && !(e.type === 'scroll' && inside(e))) { cancelAnimationFrame(raf); raf = requestAnimationFrame(() => place(false)); } };
  addEventListener('scroll', follow, { capture: true, passive: true }); addEventListener('resize', follow);
  addEventListener('pagehide', hide);
  ipcRenderer.on('page:cmd', (_e, c, to) => ({ 'translate-selection': () => show(null, true), 'translate-page': () => translatePage(to), 'restore-page': restorePage, dark: () => darken(to) }[c]?.()));
  if (top === self) addEventListener('DOMContentLoaded', restoreMarks);
}
