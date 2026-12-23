// Исправление раскладки: «ghbdtn» -> «привет» и обратно.
const EN = "`qwertyuiop[]asdfghjkl;'zxcvbnm,./~QWERTYUIOP{}ASDFGHJKL:\"ZXCVBNM<>?@#$^&";
const RU = 'ёйцукенгшщзхъфывапролджэячсмитьбю.ЁЙЦУКЕНГШЩЗХЪФЫВАПРОЛДЖЭЯЧСМИТЬБЮ,"№;:?';
function swapLayout(t) {
  const lat = (t.match(/[A-Za-z]/g) || []).length, cyr = (t.match(/[А-Яа-яЁё]/g) || []).length, [a, b] = lat >= cyr ? [EN, RU] : [RU, EN];
  return [...t].map((c) => { const i = a.indexOf(c); return i < 0 ? c : b[i]; }).join('');
}
module.exports = { swapLayout };
