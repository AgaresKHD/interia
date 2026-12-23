const { detect, base } = require('./lang');
// Чужое слово ищем в Википедии его языка и переходим к статье на языке пользователя, если она есть.
async function wiki(q, to, hint, f) {
  const get = async (l, path) => { const r = await f(`https://${l}.wikipedia.org/${path}`, { signal: AbortSignal.timeout(7000) }); if (r.status === 404) return null; if (!r.ok) throw new Error('wiki ' + r.status); return r.json(); };
  const card = async (l, title) => { const key = encodeURIComponent(title.replace(/ /g, '_')), j = await get(l, 'api/rest_v1/page/summary/' + key); return j && { title: j.title, text: j.extract || j.description || '', url: `https://${l}.wikipedia.org/wiki/${key}` }; };
  const from = base(detect(q, hint).lang || hint || 'en');
  if (from !== to) {
    const j = await get(from, 'w/api.php?' + new URLSearchParams({ action: 'query', format: 'json', formatversion: 2, redirects: 1, prop: 'langlinks', lllang: to, titles: q }));
    const p = j?.query?.pages?.[0];
    if (!p || p.missing || p.invalid) return null;
    return p.langlinks?.length ? card(to, p.langlinks[0].title) : card(from, p.title);
  }
  const s = await get(to, 'w/rest.php/v1/search/page?limit=1&q=' + encodeURIComponent(q)), p = s?.pages?.[0];
  return p ? card(to, p.key) : null;
}
module.exports = { wiki };
