const { test } = require('node:test');
const eq = require('node:assert/strict');
const fs = require('fs'), os = require('os'), path = require('path');
const I = require('../src/main/import');
const { DatabaseSync } = require('node:sqlite');

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'interia-test-'));
const chromeTime = (ms) => BigInt(ms + 11644473600000) * 1000n, NOW = Date.UTC(2026, 11, 20, 10);
const ya = path.join(root, 'Local/Yandex/YandexBrowser/User Data'), ff = path.join(root, 'Roaming/Mozilla/Firefox/Profiles/ab12.default-release');
const env = { LOCALAPPDATA: path.join(root, 'Local'), APPDATA: path.join(root, 'Roaming') };
for (const d of [ya + '/Default', ya + '/Profile 1', ff]) fs.mkdirSync(d, { recursive: true });
fs.writeFileSync(ya + '/Local State', JSON.stringify({ profile: { info_cache: { Default: { name: 'Маша' }, 'Profile 1': { name: 'Работа' } } } }));
const url = (name, u) => ({ type: 'url', name, url: u, date_added: String(chromeTime(NOW)) });
fs.writeFileSync(ya + '/Default/Bookmarks', JSON.stringify({ roots: { bookmark_bar: { type: 'folder', name: 'Панель', children: [url('ВК', 'https://vk.com/'), { type: 'folder', name: 'Учёба', children: [url('Вики', 'https://ru.wikipedia.org/'), { type: 'folder', name: 'Языки', children: [url('Слова', 'https://example.com/w')] }] }, url('Скрипт', 'javascript:alert(1)')] }, other: { type: 'folder', name: 'Другие', children: [url('ВК ещё раз', 'https://vk.com/')] }, sync_transaction_version: '1' } }));
fs.writeFileSync(ya + '/Profile 1/Bookmarks', '{"roots":{}}');
const db = new DatabaseSync(ya + '/Default/History');
db.exec('CREATE TABLE urls(id INTEGER PRIMARY KEY, url TEXT, title TEXT, visit_count INTEGER, typed_count INTEGER, last_visit_time INTEGER, hidden INTEGER)');
const add = db.prepare('INSERT INTO urls(url,title,visit_count,typed_count,last_visit_time,hidden) VALUES(?,?,?,0,?,?)');
add.run('https://vk.com/', 'ВКонтакте | Добро пожаловать', 40, chromeTime(NOW), 0); add.run('https://vk.com/feed', 'Новости', 5, chromeTime(NOW - 5000), 0); add.run('https://hidden.example/', '', 9, chromeTime(NOW), 1); add.run('browser://settings', 'Настройки', 3, chromeTime(NOW), 0); add.run('https://once.example/', 'Раз', 1, chromeTime(NOW - 9000), 0);
const fx = new DatabaseSync(ff + '/places.sqlite');
fx.exec(`CREATE TABLE moz_places(id INTEGER PRIMARY KEY, url TEXT, title TEXT, visit_count INTEGER, hidden INTEGER, last_visit_date INTEGER); CREATE TABLE moz_bookmarks(id INTEGER PRIMARY KEY, type INTEGER, fk INTEGER, parent INTEGER, position INTEGER, title TEXT, dateAdded INTEGER, guid TEXT);
INSERT INTO moz_places VALUES(1,'https://mozilla.org/','Mozilla',3,0,${NOW}000),(2,'https://a.example/','A',0,0,NULL);
INSERT INTO moz_bookmarks VALUES(1,2,NULL,0,0,'','${NOW}000','root________'),(2,2,NULL,1,0,'menu','${NOW}000','menu________'),(3,2,NULL,2,0,'Рецепты',${NOW}000,'abcdefghijkl'),(4,1,2,3,0,'Пирог',${NOW}000,'bbbbbbbbbbbb');`);
fx.close();
const src = () => I.sources(env, 'win32');

test('перенос: находит профили Яндекса и Firefox', () => {
  eq.deepEqual(src().map((s) => [s.name, s.profile]), [['Яндекс Браузер', 'Маша'], ['Яндекс Браузер', 'Работа'], ['Firefox', '']]);
  eq.deepEqual(I.sources({ LOCALAPPDATA: '', APPDATA: '' }, 'win32'), []);
});
test('перенос: закладки с папками, без скриптов', () => {
  const l = I.bookmarks(src()[0]); eq.deepEqual(l.map((x) => [x.title, x.folder]), [['ВК', ''], ['Вики', 'Учёба'], ['Слова', 'Учёба / Языки'], ['ВК ещё раз', '']]); eq.equal(l[0].time, NOW);
  const have = [{ url: 'https://ru.wikipedia.org/' }]; eq.equal(I.mergeBookmarks(have, l), 2); eq.equal(have.length, 3);
  eq.deepEqual(I.bookmarks(src()[2]).map((x) => [x.title, x.folder, x.url]), [['Пирог', 'Рецепты', 'https://a.example/']]);
});
test('перенос: история читается при открытом браузере', () => {
  const h = I.history(src()[0]); eq.deepEqual(h.map((x) => x.url), ['https://vk.com/', 'https://vk.com/feed', 'https://once.example/']); eq.equal(h[0].time, NOW);
  eq.deepEqual(I.top(h), [{ title: 'ВКонтакте', url: 'https://vk.com/' }]); eq.equal(I.history(src()[1]).length, 0); eq.equal(I.history(src()[2])[0].time, NOW);
  const have = [{ url: 'https://vk.com/feed', title: '', n: 9, time: NOW + 1 }]; eq.equal(I.mergeHistory(have, h), 2); eq.equal(have[0].url, 'https://vk.com/feed'); eq.equal(have[0].n, 9); eq.equal(have[0].title, 'Новости');
});
test('перенос: пароли из CSV разных браузеров', () => {
  eq.deepEqual(I.passwords('\uFEFFname,url,username,password,note\r\nvk.com,https://vk.com/,masha,"a,""b""\nc",\r\n,android://x@app/,u,p,\r\n'), [{ url: 'https://vk.com/', user: 'masha', pass: 'a,"b"\nc', note: '' }]);
  eq.equal(I.passwords('"url","username","password","httpRealm"\n"https://a.ru","я","п",""')[0].pass, 'п');
  eq.equal(I.passwords('Сайт;Логин;Пароль\nmail.ru;me;1;')[0].url, 'https://mail.ru'); eq.equal(I.passwords('a,b\n1,2'), null); eq.equal(I.passwords(''), null);
});
test('перенос: закладки из HTML', () => {
  const l = I.bookmarksHTML('<!DOCTYPE NETSCAPE-Bookmark-file-1><H1>B</H1><DL><p><DT><H3 PERSONAL_TOOLBAR_FOLDER="true">Панель</H3><DL><p><DT><A HREF="https://a.ru/?x=1&amp;y=2" ADD_DATE="1700000000">Tom &amp; Jerry</A><DT><H3>Папка</H3><DL><p><DT><A HREF="https://b.ru/">B</A></DL><p><DT><A HREF="https://c.ru/">C</A></DL></DL>');
  eq.deepEqual(l.map((x) => [x.url, x.title, x.folder]), [['https://a.ru/?x=1&y=2', 'Tom & Jerry', ''], ['https://b.ru/', 'B', 'Папка'], ['https://c.ru/', 'C', '']]); eq.equal(l[0].time, 17e11); eq.equal(I.bookmarksHTML('<p>hi'), null);
});
test('после', () => { db.close(); fs.rmSync(root, { recursive: true }); });
