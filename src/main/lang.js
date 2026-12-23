// Локальное определение языка: решаем, нужен ли перевод, не отправляя текст в сеть.
const SCRIPTS = {
  cyr: /[\u0400-\u04FF]/g, lat: /[A-Za-z\u00C0-\u024F]/g, han: /[\u4E00-\u9FFF]/g, kana: /[\u3040-\u30FF]/g,
  hangul: /[\uAC00-\uD7AF]/g, arab: /[\u0600-\u06FF]/g, hebr: /[\u0590-\u05FF]/g, greek: /[\u0370-\u03FF]/g,
  thai: /[\u0E00-\u0E7F]/g, deva: /[\u0900-\u097F]/g, geor: /[\u10A0-\u10FF]/g, armn: /[\u0530-\u058F]/g,
};
const SCRIPT_OF = { ru: 'cyr', uk: 'cyr', be: 'cyr', bg: 'cyr', sr: 'cyr', kk: 'cyr', zh: 'han', ja: 'kana', ko: 'hangul', ar: 'arab', he: 'hebr', el: 'greek', th: 'thai', hi: 'deva', ka: 'geor', hy: 'armn' };
const ONE = { han: 'zh', kana: 'ja', hangul: 'ko', arab: 'ar', hebr: 'he', greek: 'el', thai: 'th', deva: 'hi', geor: 'ka', armn: 'hy' };
const WORDS = {
  en: 'the and is are of to in that it for with you this was on as be not have from by at or an will can we they he she but what all your',
  de: 'der die das und ist nicht ich ein eine zu den mit für auf von sie es im dem wir auch sich des wie aber oder bei noch nach',
  fr: 'le la les et est des une un du que pour dans pas qui sur ce avec il je au plus nous vous mais sont ou être cette aux',
  es: 'el la los las que de y en es un una por con para no se del al lo como más pero su son está este muy ya',
  it: 'il la che di e un una per non con sono del della è le gli si da nel come ma più anche questo dei alla',
  pt: 'o a os as que de e do da em um uma para com não se no na por mais como mas foi são ao dos das você',
  pl: 'i w nie na się z do to jest że o jak ale po co tak za od czy dla są tylko jego przez być może oraz',
  tr: 've bir bu için ile de da çok ne ben sen daha gibi ama var yok değil olarak olan kadar',
  cs: 'a je v na se že to s z do jsem ale jako pro by jsou nebo které také aby byl při není podle',
};
const SETS = Object.fromEntries(Object.entries(WORDS).map(([k, v]) => [k, new Set(v.split(' '))]));
const MARKS = [['pl', /[ąęłńśźż]/gi], ['de', /[äöß]/gi], ['es', /[ñ¿¡]/gi], ['pt', /[ãõ]/gi], ['tr', /[ğış]/gi], ['cs', /[ěřů]/gi], ['fr', /[œèêùç]/gi]];
const base = (l) => String(l || '').toLowerCase().split(/[-_]/)[0];

function detect(text, hint) {
  const t = String(text).replace(/https?:\/\/\S+|\S+@\S+/g, ' ').slice(0, 1500);
  let script = null, best = 0;
  for (const [k, re] of Object.entries(SCRIPTS)) { const n = (t.match(re) || []).length; if (n > best) { best = n; script = k; } }
  if (best < 2) return { lang: null, script: null };
  if (script === 'han' && SCRIPTS.kana.test(t)) { SCRIPTS.kana.lastIndex = 0; return { lang: 'ja', script: 'kana' }; }
  SCRIPTS.kana.lastIndex = 0;
  if (ONE[script]) return { lang: ONE[script], script };
  const h = base(hint), hintFits = h && (SCRIPT_OF[h] || 'lat') === script;
  if (script === 'cyr') {
    if (/ў/i.test(t)) return { lang: 'be', script };
    if (/[їєґ]/i.test(t) || (/і/i.test(t) && !/[ыэъ]/i.test(t))) return { lang: 'uk', script };
    if (/[ђћљњџ]/i.test(t)) return { lang: 'sr', script };
    if (/[ыэё]/i.test(t)) return { lang: 'ru', script };
    return { lang: hintFits ? h : 'ru', script };
  }
  const words = t.toLowerCase().match(/[a-z\u00C0-\u024F]+/g) || [];
  const score = {};
  for (const w of words) for (const l in SETS) if (SETS[l].has(w)) score[l] = (score[l] || 0) + 1;
  for (const [l, re] of MARKS) { const n = (t.match(re) || []).length; if (n) score[l] = (score[l] || 0) + Math.min(3, n) * 1.5; }
  if (hintFits) score[h] = (score[h] || 0) + 1.2;
  const top = Object.entries(score).sort((a, b) => b[1] - a[1])[0];
  return { lang: top ? top[0] : null, script };
}
function needsTranslation(text, target, hint) {
  const d = detect(text, hint), t = base(target);
  if (!d.script) return false;
  if (d.script !== (SCRIPT_OF[t] || 'lat') && !(t === 'ja' && d.script === 'han' && base(hint) === 'ja')) return true;
  return !!d.lang && d.lang !== t;
}
module.exports = { detect, needsTranslation, base };
