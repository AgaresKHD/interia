// Слияние настроек и закладок между компьютерами. Чистые функции, проверяются тестами.
// base: что было и здесь, и в облаке после прошлого обмена. По нему видно, какая сторона что изменила.
const isObj = (x) => x && typeof x === 'object' && !Array.isArray(x);
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
// Своё у каждого компьютера: открыта ли панель, разрешения сайтов, гуляет ли питомец, адрес облака.
const LOCAL = /^(ver|panel|account)(\.|$)|^privacy\.(perms|clearOnExit)$|^pet\.out$/;

/** Настройки одним плоским списком: 'design.hue' -> 305. */
function flat(def, val, pre = '', out = {}) {
  for (const k of Object.keys(def)) {
    const p = pre + k; if (LOCAL.test(p)) continue;
    if (isObj(def[k]) && Object.keys(def[k]).length) flat(def[k], val[k], p + '.', out);
    else if (!(p === 'design.wallpaper' && String(val[k]).startsWith('custom:'))) out[p] = val[k]; // своя картинка остаётся на этом компьютере
  }
  return out;
}
function mergeSettings(base, local, remote) {
  if (!isObj(remote)) return { ...local };
  const out = { ...remote };
  for (const k in local) if (!(k in remote) || (base && k in base && !eq(local[k], base[k]))) out[k] = local[k];
  return out;
}
const slim = (b) => ({ url: b.url, title: b.title || b.url, time: b.time || 0, ...(b.folder ? { folder: b.folder } : {}), ...(/^https:/.test(b.favicon) && b.favicon.length < 500 ? { favicon: b.favicon } : {}) });
/** base: адреса закладок после прошлого обмена или null, если обмена ещё не было. */
function mergeBookmarks(base, local, remote) {
  if (!Array.isArray(remote)) return local.map(slim);
  const had = new Set(base || []), here = new Set(local.map((b) => b.url)), there = new Set(remote.map((b) => b.url)), old = new Map(remote.map((b) => [b.url, b]));
  const mine = local.filter((b) => there.has(b.url) || !had.has(b.url)).map((b) => ({ ...old.get(b.url), ...slim(b) }));
  const extra = remote.filter((b) => b && typeof b.url === 'string' && /^(https?|file):/.test(b.url) && !here.has(b.url) && !had.has(b.url)).map(slim).sort((a, b) => b.time - a.time);
  const top = mine[0]?.time || 0; return [...extra.filter((b) => b.time > top), ...mine, ...extra.filter((b) => b.time <= top)].slice(0, 10000);
}
module.exports = { flat, mergeSettings, mergeBookmarks, eq };
