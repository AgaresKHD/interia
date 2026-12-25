const test = require('node:test');
const eq = require('node:assert/strict');
const { needsTranslation, detect } = require('../src/main/lang');
const S = require('../src/main/smart');
const { asURL } = require('../src/main/address');
const blocker = require('../src/main/blocker');
const { shouldBlock } = blocker;
const { chunks, spread, relay } = require('../src/main/translate');
const T = require('../src/shared/theme');

test('перевод нужен только для чужого языка', () => {
  eq.equal(needsTranslation('The weather is nice today', 'ru'), true);
  eq.equal(needsTranslation('Сегодня хорошая погода', 'ru'), false);
  eq.equal(needsTranslation('Сьогодні гарна погода і сонце', 'ru'), true);
  eq.equal(needsTranslation('The weather is nice', 'en', 'en'), false);
  eq.equal(needsTranslation('Dzisiaj jest ładna pogoda', 'en'), true);
  eq.equal(needsTranslation('12 345,00', 'ru'), false);
  eq.equal(needsTranslation('今日は天気がいい', 'ru'), true);
  eq.equal(detect('今日は天気がいい').lang, 'ja');
  eq.equal(detect('Das ist nicht mein Haus').lang, 'de');
});
test('счёт не путается с датами и телефонами', () => {
  eq.equal(S.calc('2+2*2').copy, '6');
  eq.equal(S.calc('(1 200 + 300) / 3').copy, '500');
  eq.equal(S.calc('2^3^2').copy, '512');
  eq.equal(S.calc('200 × 15%').copy, '30');
  for (const t of ['23.12.2026', '2026-12-23', '10-15', '+48 600 123 456', '24/7', '12', '1/0 + 1', '2 +']) eq.equal(S.calc(t), null, t);
});
test('единицы и деньги', () => {
  eq.equal(S.units('10 miles').value, '16,09 км');
  eq.equal(S.units('72°F').value, '22,2 °C');
  eq.equal(S.num('1,299.99'), 1299.99); eq.equal(S.num('1.299,99'), 1299.99); eq.equal(S.num('1 299,5'), 1299.5);
  eq.deepEqual(S.money('$1.5 million'), { cur: 'USD', v: 1.5e6 });
  eq.deepEqual(S.money('250 zł'), { cur: 'PLN', v: 250 });
  eq.equal(S.money('250 человек'), null);
});
test('адрес или поиск', () => {
  eq.equal(asURL('example.com/a'), 'https://example.com/a');
  eq.equal(asURL('localhost:3000'), 'http://localhost:3000/');
  eq.equal(asURL('почта.рф').startsWith('https://xn--'), true);
  for (const t of ['3.14', 'как дела', 'javascript:alert(1)', 'node.js vs deno', 'слово']) eq.equal(asURL(t), null, t);
});
test('блокируются только сторонние трекеры', async () => {
  await blocker.load();
  eq.equal(shouldBlock('https://www.google-analytics.com/a.js', 'script', 'https://news.com'), true);
  eq.equal(shouldBlock('https://cdn.news.com/a.js', 'script', 'https://news.com'), false);
  eq.equal(shouldBlock('https://segment.com/', 'mainFrame', ''), false);
  eq.equal(shouldBlock('https://api.segment.com/x', 'xhr', 'https://segment.com/'), false);
  eq.equal(shouldBlock('https://securepubads.g.doubleclick.net/tag/js/gpt.js', 'script', 'https://news.com'), true);
  eq.equal(shouldBlock('https://mc.yandex.ru/metrika/tag.js', 'script', 'https://habr.com'), true);
});
test('длинный текст режется без потерь', () => {
  const t = 'Привет, мир. '.repeat(120) + 'ж'.repeat(900);
  const c = chunks(t, 480);
  eq.equal(c.join(''), t); eq.ok(c.every((x) => Buffer.byteLength(x) <= 480));
});
test('палитры читаемы при любых ползунках', () => {
  const lum = (h) => { const c = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((x) => (x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4)); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
  const cr = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
  for (const mode of ['dark', 'light']) for (let hue = 0; hue < 360; hue += 20) for (const vivid of [0, 50, 100]) for (const depth of [0, 50, 100]) {
    const p = T.build({ mode, hue, vivid, depth }), at = [mode, hue, vivid, depth].join('/');
    for (const bg of ['frame', 'surface', 'raise']) { eq.ok(cr(p.text, p[bg]) >= 7, 'text/' + bg + ' ' + at); eq.ok(cr(p.muted, p[bg]) >= 4.5, `muted/${bg} ${at} ${cr(p.muted, p[bg])}`); }
    eq.ok(cr(p.onAccent, p.accent) >= 4.5, 'accent ' + at + ' ' + cr(p.onAccent, p.accent)); eq.ok(cr(p.onSoft, p.soft) >= 4.5, 'soft ' + at + ' ' + cr(p.onSoft, p.soft));
  }
});
test('перевод абзаца раскладывается по ссылкам', () => {
  eq.deepEqual(spread('<a i=0>Фиолетовый</a> <a i=1>— это</a> <a i=3>видимого</a> <a i=2>спектра</a> <a i=4>. Да &amp; нет</a>', 5), ['Фиолетовый', ' — это', '', ' видимого спектра', '. Да & нет']);
  eq.equal(spread('просто текст', 2), null);
});
test('молчащего переводчика сменяет следующий', async () => {
  const wait = (ms, v) => () => new Promise((ok) => setTimeout(ok, ms, v)), bad = (ms) => () => new Promise((_, no) => setTimeout(no, ms, new Error('нет')));
  eq.equal(await relay([wait(5, 'первый'), wait(1, 'второй')], 50), 'первый');
  eq.equal(await relay([wait(300, 'первый'), wait(5, 'второй')], 20), 'второй');
  eq.equal(await relay([bad(1), wait(5, 'второй')], 1000), 'второй');
  eq.equal(await relay([wait(60, 'первый'), bad(1)], 10), 'первый');
  await eq.rejects(relay([bad(1), bad(5)], 2));
});
test('раскладка исправляется в обе стороны', () => {
  const { swapLayout } = require('../src/shared/keys');
  eq.equal(swapLayout('Ghbdtn? rfr ltkf&'), 'Привет, как дела?'); eq.equal(swapLayout('Руддщ'), 'Hello'); eq.equal(swapLayout('ghbdtn 123'), 'привет 123');
});
test('все фоны на месте, «каждый день новый» перебирает все', () => {
  const fs = require('fs'), path = require('path'), k = Object.keys(T.walls);
  eq.equal(k.length, 13); eq.equal(new Set(k.map((_, i) => T.wall('daily', 20000 + i))).size, 13); eq.equal(T.wall('none'), null); eq.equal(T.wall('custom:1'), null);
  for (const w of k) for (const d of ['walls', 'thumbs']) eq.ok(fs.existsSync(path.join(__dirname, '../src/assets', d, w + '.jpg')), d + '/' + w);
  for (const p of Object.values(T.presets)) eq.ok(T.walls[p.wallpaper]);
});
