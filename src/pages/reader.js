const $ = (s) => document.querySelector(s), NS = 'http://www.w3.org/2000/svg'; let D;
const ic = (n) => { const s = document.createElementNS(NS, 'svg'); s.setAttribute('viewBox', '0 0 256 256'); s.setAttribute('aria-hidden', 'true'); for (const [t, a] of D.icons[n] || []) { const c = document.createElementNS(NS, t); for (const k in a) c.setAttribute(k, a[k]); s.append(c); } return s; };
// Из статьи берём только разметку текста: скрипты, стили, формы и обработчики не переносятся.
const TAGS = /^(P|H[1-6]|A|EM|I|STRONG|B|U|S|SUB|SUP|SMALL|MARK|BR|HR|UL|OL|LI|DL|DT|DD|BLOCKQUOTE|Q|CITE|PRE|CODE|KBD|SAMP|VAR|TABLE|THEAD|TBODY|TFOOT|TR|TD|TH|CAPTION|FIGURE|FIGCAPTION|IMG|PICTURE|DIV|SECTION|ARTICLE|SPAN|TIME|ABBR|DEL|INS|VIDEO|AUDIO)$/;
const DROP = /^(SCRIPT|STYLE|IFRAME|OBJECT|EMBED|FORM|INPUT|BUTTON|SELECT|TEXTAREA|SVG|MATH|NOSCRIPT|TEMPLATE|LINK|META)$/i;
const safe = (u, base) => { try { const x = new URL(u, base); return /^(https?|mailto):$/.test(x.protocol) || /^data:image\/(png|jpe?g|gif|webp);/.test(x.href) ? x.href : null; } catch { return null; } };
function clean(n, base) {
  if (n.nodeType === 3) return document.createTextNode(n.data);
  if (n.nodeType !== 1 || DROP.test(n.tagName)) return document.createTextNode('');
  const e = TAGS.test(n.tagName) ? document.createElement(n.tagName) : document.createDocumentFragment();
  if (n.tagName === 'A') { const u = safe(n.getAttribute('href'), base); if (u) e.href = u; }
  if (/^(IMG|VIDEO|AUDIO)$/.test(n.tagName)) { const u = safe(n.getAttribute('src'), base); if (!u) return document.createTextNode(''); e.src = u; if (n.tagName === 'IMG') { e.alt = n.getAttribute('alt') || ''; e.loading = 'lazy'; e.referrerPolicy = 'no-referrer'; } else { e.controls = true; e.preload = 'metadata'; } }
  if (/^T[DH]$/.test(n.tagName)) for (const k of ['colspan', 'rowspan']) if (/^\d{1,2}$/.test(n.getAttribute(k) || '')) e.setAttribute(k, n.getAttribute(k));
  n.childNodes.forEach((c) => e.append(clean(c, base))); return e;
}
function theme(d) {
  D = d; const r = document.documentElement.style; for (const k in d.tokens) r.setProperty('--' + k, d.tokens[k]); document.documentElement.style.colorScheme = d.design.mode;
  r.setProperty('--size', d.reader.size + 'px'); r.setProperty('--face', d.reader.serif ? 'Georgia,"Times New Roman",serif' : 'Onest,system-ui,sans-serif');
  const b = (label, kid, f, on) => { const x = document.createElement('button'); x.type = 'button'; x.title = label; x.setAttribute('aria-label', label); x.append(kid); x.className = on ? 'on' : ''; x.onclick = f; return x; };
  const say = speechSynthesis.speaking;
  $('#bar').replaceChildren(b('Закрыть режим чтения', ic('x'), () => interiaPage.readerClose()), b('Крупнее', 'A+', () => interiaPage.readerSet('size', D.reader.size + 1)), b('Мельче', 'A−', () => interiaPage.readerSet('size', D.reader.size - 1)), b('Шрифт с засечками', ic('font'), () => interiaPage.readerSet('serif', !D.reader.serif), d.reader.serif), b(say ? 'Остановить чтение' : 'Читать вслух', ic(say ? 'volume-x' : 'volume-2'), aloud, say));
}
function aloud() {
  if (speechSynthesis.speaking) { speechSynthesis.cancel(); return setTimeout(() => theme(D), 80); }
  const lang = document.documentElement.lang || 'ru', v = speechSynthesis.getVoices().find((x) => x.lang.slice(0, 2) === lang.slice(0, 2)); let left = 0;
  // По абзацам: длинную речь одним куском движок обрывает.
  for (const p of $('#a').querySelectorAll('h1,h2,h3,p,li,blockquote')) { if (!p.textContent.trim() || p.querySelector('p,li')) continue; const u = new SpeechSynthesisUtterance(p.textContent); u.lang = lang; if (v) u.voice = v; left++; u.onend = u.onerror = () => { if (!--left) theme(D); }; speechSynthesis.speak(u); }
  setTimeout(() => theme(D), 80);
}
addEventListener('pagehide', () => speechSynthesis.cancel());
interiaPage.onData(theme);
Promise.all([interiaPage.data(), interiaPage.reader()]).then(([d, a]) => {
  if (!a) return; theme(d); document.title = a.title; if (a.lang) document.documentElement.lang = a.lang; if (/^(ltr|rtl)$/.test(a.dir)) $('#a').dir = a.dir;
  const h = document.createElement('h1'), m = document.createElement('p'); h.textContent = a.title; m.className = 'meta'; m.textContent = [a.site, a.byline, `читать ${Math.max(1, Math.round(a.words / 180))} мин`].filter(Boolean).join(' · ');
  $('#a').replaceChildren(h, m, clean(new DOMParser().parseFromString(a.html, 'text/html').body, a.url));
});
