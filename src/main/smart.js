// Мгновенные подсказки по выделенному: счёт, единицы измерения, валюты, ссылки.
function num(s) {
  s = s.replace(/[\s\u00A0\u202F']/g, '');
  const c = s.lastIndexOf(','), d = s.lastIndexOf('.');
  if (c > -1 && d > -1) s = c > d ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, '');
  else if (c > -1) s = /^\d{1,3}(,\d{3})+$/.test(s) ? s.replace(/,/g, '') : s.replace(',', '.');
  else if ((s.match(/\./g) || []).length > 1) s = s.replace(/\./g, '');
  return Number(s);
}
const fmt = (n, d = 2) => new Intl.NumberFormat('ru-RU', { maximumFractionDigits: Math.abs(n) >= 1000 ? Math.min(d, 2) : d }).format(n);

function calc(src) {
  const raw = src.trim().replace(/=\s*\??$/, '');
  if (!/^[\d\s\u00A0.,+\-−–*×·/÷()^%]+$/.test(raw) || raw.length > 120) return null;
  // Даты, телефоны и диапазоны вроде «10-15» не считаем примером.
  if (!/[+*×·÷^]|\d\s*\/\s*\d|\s[-−–]\s/.test(raw) || /^\s*\+/.test(raw) || /^\d{1,4}([./-])\d{1,2}\1\d{1,4}$/.test(raw.trim()) || /^\d{1,2}\/\d{1,4}$/.test(raw.trim())) return null;
  const s = raw.replace(/[−–]/g, '-').replace(/[×·]/g, '*').replace(/÷/g, '/');
  const tok = s.match(/\d[\d\u00A0]*(?: \d{3}(?!\d))*(?:[.,]\d+)*|[-+*/()^%]/g);
  if (!tok || tok.join('').replace(/\s/g, '') !== s.replace(/\s/g, '')) return null;
  let i = 0;
  const atom = () => {
    const t = tok[i++];
    if (t === '-') return -pow();
    if (t === '(') { const v = sum(); if (tok[i++] !== ')') throw 0; return v; }
    if (t === undefined || !/^\d/.test(t)) throw 0;
    return num(t);
  };
  const post = () => { let v = atom(); while (tok[i] === '%') { i++; v /= 100; } return v; };
  const pow = () => { const v = post(); if (tok[i] === '^') { i++; return v ** pow(); } return v; };
  const mul = () => { let v = pow(); while (tok[i] === '*' || tok[i] === '/') v = tok[i++] === '*' ? v * pow() : v / pow(); return v; };
  function sum() { let v = mul(); while (tok[i] === '+' || tok[i] === '-') v = tok[i++] === '+' ? v + mul() : v - mul(); return v; }
  try {
    const v = sum();
    if (i !== tok.length || !Number.isFinite(v)) return null;
    return { kind: 'calc', value: '= ' + fmt(v, 6), copy: String(+v.toPrecision(12)) };
  } catch { return null; }
}
const UNITS = [
  [/^(?:miles?|mi|мил(?:я|и|ь))$/i, 1.609344, 'км'], [/^(?:feet|foot|ft|фут(?:а|ов)?)$/i, 0.3048, 'м'],
  [/^(?:inch(?:es)?|in|″|"|дюйм(?:а|ов)?)$/i, 2.54, 'см'], [/^(?:yards?|yd|ярд(?:а|ов)?)$/i, 0.9144, 'м'],
  [/^(?:pounds?|lbs?|фунт(?:а|ов)?)$/i, 0.45359237, 'кг'], [/^(?:ounces?|oz|унци(?:я|и|й))$/i, 28.349523, 'г'],
  [/^(?:gallons?|gal|галлон(?:а|ов)?)$/i, 3.785411784, 'л'], [/^(?:mph)$/i, 1.609344, 'км/ч'],
  [/^(?:acres?|акр(?:а|ов)?)$/i, 0.40468564, 'га'], [/^(?:km|км)$/i, 0.62137119, 'миль'],
  [/^(?:kg|кг)$/i, 2.20462262, 'фунтов'],
];
const N = '(-?\\d[\\d\\s\\u00A0\\u202F.,]*)';
function units(t) {
  let m = t.match(new RegExp('^' + N + '\\s*°?\\s*(F|°F|C|°C|С|Fahrenheit|Celsius)$'));
  if (m && (/°|F|C/.test(t))) {
    const v = num(m[1]), f = /F/.test(m[2]);
    return { kind: 'unit', value: f ? fmt((v - 32) * 5 / 9, 1) + ' °C' : fmt(v * 9 / 5 + 32, 1) + ' °F' };
  }
  m = t.match(new RegExp('^' + N + '\\s*([a-zа-я″"]+)$', 'i'));
  if (!m) return null;
  const v = num(m[1]); if (!Number.isFinite(v)) return null;
  for (const [re, k, u] of UNITS) if (re.test(m[2])) return { kind: 'unit', value: fmt(v * k) + ' ' + u };
  return null;
}
const CUR = [['USD', /^(?:\$|usd|us\$|доллар(?:а|ов)?)$/i], ['EUR', /^(?:€|eur|euros?|евро)$/i], ['GBP', /^(?:£|gbp|pounds sterling)$/i],
  ['PLN', /^(?:zł|zl|pln|злот(?:ый|ых))$/i], ['RUB', /^(?:₽|руб(?:\.|лей|ля|ль)?|rub)$/i], ['UAH', /^(?:₴|uah|грн\.?|гривен)$/i],
  ['KZT', /^(?:₸|kzt|тенге)$/i], ['BYN', /^(?:byn)$/i], ['JPY', /^(?:¥|jpy|yen|иен)$/i], ['CNY', /^(?:cny|rmb|yuan|юан(?:ь|я|ей))$/i],
  ['KRW', /^(?:₩|krw|won)$/i], ['CZK', /^(?:kč|czk)$/i], ['TRY', /^(?:₺|try|лир)$/i], ['CHF', /^chf$/i], ['CAD', /^(?:cad|c\$)$/i]];
const MULT = { k: 1e3, к: 1e3, тыс: 1e3, m: 1e6, mln: 1e6, million: 1e6, млн: 1e6, b: 1e9, bn: 1e9, billion: 1e9, млрд: 1e9 };
function money(t) {
  const m = t.match(new RegExp('^([^\\d\\s-]{1,4})?\\s*(\\d[\\d\\s\\u00A0\\u202F.,]*)\\s*(million|billion|mln|млн|млрд|тыс|bn|k|к|m|b)?\\.?\\s*([^\\d]{1,16})?$', 'i'));
  if (!m) return null;
  const s = (m[1] || m[4] || '').trim(); if (!s || (m[1] && m[4]?.trim())) return null;
  const c = CUR.find(([, re]) => re.test(s)); if (!c) return null;
  const v = num(m[2]) * (MULT[(m[3] || '').toLowerCase()] || 1);
  return Number.isFinite(v) ? { cur: c[0], v } : null;
}
function link(t) {
  if (/^https?:\/\/\S+$/i.test(t)) return { kind: 'link', value: 'Открыть ссылку', url: t };
  if (/^(?:www\.)?[a-z0-9-]+(?:\.[a-z0-9-]+)*\.(?:com|org|net|io|dev|app|ru|pl|ua|by|kz|eu|de|me|info|co|uk|ai|gg|tv)(?:\/\S*)?$/i.test(t)) return { kind: 'link', value: 'Открыть ' + t.split('/')[0], url: 'https://' + t };
  return null;
}
let rates = null;
async function getRates(f) {
  if (rates && Date.now() - rates.at < 6 * 3600e3) return rates.r;
  const j = await (await f('https://open.er-api.com/v6/latest/USD', { signal: AbortSignal.timeout(6000) })).json();
  if (!j.rates) throw new Error('нет курсов');
  rates = { at: Date.now(), r: j.rates };
  return rates.r;
}
async function smart(text, currency, f) {
  const t = String(text).trim();
  if (!t || t.length > 200) return null;
  const quick = link(t) || calc(t);
  if (quick) return quick;
  const m = money(t);
  if (m) {
    const to = m.cur === currency ? 'USD' : currency;
    try {
      const r = await getRates(f);
      if (r[m.cur] && r[to]) return { kind: 'money', value: '≈ ' + new Intl.NumberFormat('ru-RU', { style: 'currency', currency: to, maximumFractionDigits: 2 }).format(m.v / r[m.cur] * r[to]) };
    } catch { return null; }
  }
  const u = units(t);
  return u && { ...u, value: '= ' + u.value };
}
module.exports = { smart, calc, units, money, link, num };
