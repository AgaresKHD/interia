const { base, detect } = require('./lang');
const cache = new Map();
let netFetch = (...a) => fetch(...a);
const setFetch = (f) => { netFetch = f; };

/* ---------- Переводчики ---------- */
// Каждый получает список текстов и язык, возвращает [{ text, from }]. Ключи и регистрация не нужны.
const HOSTS = [['https://clients5.google.com/translate_a/t', 'dict-chrome-ex'], ['https://translate.googleapis.com/translate_a/t', 'gtx']];
async function askGoogle(qs, to, html) {
  let err;
  for (const [url, client] of HOSTS) {
    try {
      const p = new URLSearchParams({ client, sl: 'auto', tl: to }); if (html) p.set('format', 'html'); qs.forEach((q) => p.append('q', q));
      const r = await netFetch(url + '?' + p, { signal: AbortSignal.timeout(4500) });
      if (!r.ok) throw new Error('код ' + r.status);
      const j = await r.json();
      if (!Array.isArray(j) || j.length !== qs.length) throw new Error('непонятный ответ');
      return j.map((x) => (Array.isArray(x) ? { text: x[0], from: x[1] || 'auto' } : { text: String(x), from: 'auto' }));
    } catch (e) { err = e; }
  }
  throw err;
}
const ucid = require('crypto').randomUUID().replace(/-/g, '');
async function askYandex(qs, to, html) {
  const body = new URLSearchParams({ lang: base(to) }); qs.forEach((q) => body.append('text', q));
  const r = await netFetch(`https://translate.yandex.net/api/v1/tr.json/translate?ucid=${ucid}&srv=android&format=${html ? 'html' : 'text'}`, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: body.toString(), signal: AbortSignal.timeout(8000) });
  if (!r.ok) throw new Error('код ' + r.status);
  const j = await r.json();
  if (j.code !== 200 || !Array.isArray(j.text) || j.text.length !== qs.length) throw new Error(j.message || 'код ' + j.code);
  const from = String(j.lang || '').split('-')[0] || 'auto';
  return j.text.map((text) => ({ text, from }));
}

// Первый переводчик начинает сразу. Если он молчит или ошибся, вступает следующий; побеждает первый ответ.
function relay(runs, delay) {
  return new Promise((done, fail) => {
    let i = 0, live = 0, over = false, last;
    const next = () => {
      if (over || i >= runs.length) return;
      const timer = setTimeout(next, delay); live++;
      runs[i++]().then((v) => { clearTimeout(timer); if (!over) { over = true; done(v); } }, (e) => { clearTimeout(timer); live--; last = e; if (i < runs.length) next(); else if (!live && !over) { over = true; fail(last); } });
    };
    next();
  });
}
const NAMES = { google: 'Google', yandex: 'Яндекс', mymemory: 'MyMemory' };
// Кто недавно не ответил, десять минут стоит в конце очереди.
const sick = new Map();
const order = (first, list) => { const bad = (p) => Date.now() - (sick.get(p) || 0) < 6e5; return [...list].sort((a, b) => bad(a) - bad(b) || (b === first) - (a === first)); };
const watched = (p, f) => async () => { const t = Date.now(); try { const r = await f(); if (Date.now() - t > 5000) sick.set(p, Date.now()); else sick.delete(p); return r; } catch (e) { sick.set(p, Date.now()); throw e; } };

// Тексты режутся на куски и собираются в запросы, чтобы адрес не вышел за предел длины.
async function pieces(ask, texts, to) {
  const parts = texts.flatMap((t, i) => chunks(t, 800).map((q) => ({ i, q }))), packs = [];
  let size = Infinity;
  for (const p of parts) { const n = encodeURIComponent(p.q).length + 3; if (size + n > 5500) { packs.push([]); size = 0; } packs.at(-1).push(p); size += n; }
  const out = texts.map(() => ({ text: '', from: 'auto' }));
  for (const pack of packs) {
    const res = await ask(pack.map((p) => p.q), to);
    pack.forEach((p, k) => { const o = out[p.i]; o.text += res[k].text.trimEnd() + (p.q.match(/\s+$/)?.[0] || ''); if (o.from === 'auto') o.from = res[k].from; });
  }
  return out.map((o) => ({ ...o, text: o.text.trimEnd() }));
}
const esc = (t) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const unesc = (t) => t.replace(/<[^>]*>/g, '').replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n)).replace(/&quot;/g, '"').replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
// Раскладывает переведённый абзац по исходным кускам. Если переводчик поменял порядок слов,
// кусок приклеивается к текущему, чтобы предложение читалось подряд.
function spread(html, n) {
  const out = Array(n).fill(''), re = /<a i=["']?(\d+)["']?>([\s\S]*?)<\/a>/g; let at = 0, last = 0, cur = 0, seen = false;
  for (let m; (m = re.exec(html));) {
    const gap = unesc(html.slice(last, m.index)), text = unesc(m[2]), i = +m[1]; last = re.lastIndex;
    if (i >= n) continue;
    const prev = cur; if (i > cur) cur = i;
    out[cur] += (seen ? (/^\s*[.,;:!?)»\]]/.test(text) || /[[(«]$/.test(out[prev]) ? gap.trimEnd() : gap) : gap.trimStart()) + text; seen = true; at++;
  }
  if (!at) return null;
  out[cur] += unesc(html.slice(last)).trimEnd();
  return out;
}
// Абзацы приходят списками кусков: ссылки и жирный текст остаются на своих местах.
async function blocksBy(ask, blocks, to) {
  const out = blocks.map(() => null), packs = [], solo = []; let size = Infinity;
  for (const [i, b] of blocks.entries()) {
    if (b.length === 1) { solo.push(i); continue; }
    const q = b.map((t, k) => `<a i=${k}>${esc(t)}</a>`).join(''), n = encodeURIComponent(q).length + 3;
    if (size + n > 6000) { packs.push([]); size = 0; } packs.at(-1).push({ i, q }); size += n;
  }
  for (const pack of packs) { const r = await ask(pack.map((p) => p.q), to, true); pack.forEach((p, k) => { out[p.i] = spread(r[k].text, blocks[p.i].length); }); }
  if (solo.length) (await pieces(ask, solo.map((i) => blocks[i][0]), to)).forEach((r, k) => { out[solo[k]] = [r.text]; });
  return out;
}
const PAGE = { google: askGoogle, yandex: askYandex };
const translateBlocks = (blocks, to, first = 'auto') => relay(order(first, Object.keys(PAGE)).map((p) => watched(p, () => blocksBy(PAGE[p], blocks, to))), 4000);
function chunks(text, max) {
  const out = []; let cur = '';
  for (const s of text.match(/[^.!?。\n]+[.!?。\n]*\s*|[.!?。\n]+/g) || [text]) {
    for (let rest = s; rest;) {
      const room = max - Buffer.byteLength(cur);
      if (Buffer.byteLength(rest) <= room) { cur += rest; break; }
      if (cur) { out.push(cur); cur = ''; continue; }
      let n = Math.min(rest.length, max);
      while (Buffer.byteLength(rest.slice(0, n)) > max) n--;
      const sp = rest.lastIndexOf(' ', n); if (sp > n / 2) n = sp + 1;
      out.push(rest.slice(0, n)); rest = rest.slice(n);
    }
  }
  if (cur) out.push(cur);
  return out;
}
async function mymemory(text, to) {
  const d = detect(text).lang;
  const from = d && d !== base(to) ? d : 'Autodetect';
  let detected = d, res = '';
  for (const c of chunks(text.slice(0, 3000), 480)) {
    const u = 'https://api.mymemory.translated.net/get?' + new URLSearchParams({ q: c, langpair: from + '|' + to });
    const j = await (await netFetch(u, { signal: AbortSignal.timeout(9000) })).json();
    const t = j.responseData?.translatedText;
    if (+j.responseStatus !== 200 || !t || /MYMEMORY WARNING/.test(t)) throw new Error('mymemory: ' + (j.responseDetails || 'лимит'));
    detected = j.responseData.detectedLanguage || detected;
    res += t + (/\s$/.test(c) ? c.match(/\s+$/)[0] : '');
  }
  return { text: res.trimEnd(), from: detected || 'auto' };
}
const RUN = {
  google: async (text, to) => (await pieces(askGoogle, [text], to))[0],
  yandex: async (text, to) => (await pieces(askYandex, [text], to))[0],
  mymemory,
};
const say = (p, r) => { if (!r.text) throw new Error('пустой ответ'); return { ...r, provider: NAMES[p] }; };
async function translate(text, to, first = 'auto') {
  text = String(text).trim().slice(0, 5000);
  const key = first + to + '\0' + text;
  if (cache.has(key)) return cache.get(key);
  const r = await relay(order(first, Object.keys(RUN)).map((p) => watched(p, async () => say(p, await RUN[p](text, to)))), 1800);
  cache.set(key, r); if (cache.size > 300) cache.delete(cache.keys().next().value);
  return r;
}
// Проверка из настроек: кто отвечает на этом компьютере и как быстро.
const checkAll = (to) => Promise.all(Object.keys(RUN).map(async (p) => {
  const t = Date.now(), q = base(to) === 'en' ? 'Доброе утро' : 'Good morning';
  try { const r = say(p, await Promise.race([RUN[p](q, to), new Promise((_, no) => setTimeout(() => no(Object.assign(new Error(), { name: 'TimeoutError' })), 6000))])); sick.delete(p); return { name: NAMES[p], ok: true, ms: Date.now() - t, text: r.text }; }
  catch (e) { sick.set(p, Date.now()); return { name: NAMES[p], ok: false, ms: Date.now() - t, err: e.name === 'TimeoutError' ? 'не ответил вовремя' : /ERR_|fetch/.test(e.message) ? 'нет связи' : e.message }; }
}));
module.exports = { translate, translateBlocks, spread, setFetch, chunks, relay, checkAll };
