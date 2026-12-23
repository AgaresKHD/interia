const ENGINES = {
  google: { name: 'Google', q: 'https://www.google.com/search?q=', s: 'https://suggestqueries.google.com/complete/search?client=firefox&oe=utf-8&q=' },
  yandex: { name: 'Яндекс', q: 'https://yandex.ru/search/?text=', s: 'https://suggest.yandex.ru/suggest-ff.cgi?part=' },
  duck: { name: 'DuckDuckGo', q: 'https://duckduckgo.com/?q=', s: 'https://duckduckgo.com/ac/?type=list&q=' },
  bing: { name: 'Bing', q: 'https://www.bing.com/search?q=', s: 'https://api.bing.com/osjson.aspx?query=' },
  brave: { name: 'Brave', q: 'https://search.brave.com/search?q=', s: 'https://search.brave.com/api/suggest?q=' },
};
const searchURL = (q, e) => (ENGINES[e] || ENGINES.google).q + encodeURIComponent(q);
const IP = /^(\d{1,3}\.){3}\d{1,3}$/;
// Возвращает адрес, если ввод на него похож, иначе null.
function asURL(raw) {
  const t = String(raw).trim();
  if (!t || /\s/.test(t)) return null;
  if (/^(https?|file|view-source):/i.test(t) || t === 'about:blank' || /^interia:\/\/newtab/.test(t)) { try { return new URL(t).href; } catch { return null; } }
  if (/^[a-z][a-z0-9+.-]*:(?!\d)/i.test(t)) return null;
  const host = t.split(/[/?#]/)[0].replace(/:\d+$/, '');
  const local = host === 'localhost' || IP.test(host) || host === '[::1]';
  if (!local && !/^[\p{L}\p{N}-]+(\.[\p{L}\p{N}-]+)*\.(\p{L}{2,}|xn--[a-z0-9-]+)\.?$/u.test(host)) return null;
  try { return new URL((local ? 'http://' : 'https://') + t).href; } catch { return null; }
}
module.exports = { ENGINES, searchURL, asURL };
