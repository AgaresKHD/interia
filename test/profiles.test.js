const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), os = require('os'), path = require('path');
const make = require('../src/main/profiles');
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'interia-prof-'));

test('первый запуск: приветствие, пропуск, и больше не спрашивает', () => {
  const r = tmp(), p = make(r), b = p.boot(); assert.equal(b.need, 'welcome'); assert.equal(b.dir, r);
  p.skip(); const q = make(r); assert.equal(q.boot().need, ''); assert.equal(q.state().me, null);
});
test('регистрация даёт имя прежним данным, пароль не лежит открытым текстом', () => {
  const r = tmp(), p = make(r); p.boot(); fs.writeFileSync(path.join(r, 'bookmarks.json'), '[1]');
  assert.equal(p.create({ name: '  ' }).error, 'Напишите имя'); assert.match(p.create({ name: 'Маша', pass: '123' }).error, /4 знаков/); assert.match(p.create({ name: 'Маша', pass: 'котик', hint: 'Мой Котик' }).error, /Подсказка/);
  assert.equal(p.create({ name: 'Маша', pic: 'frog', hue: 95, pass: 'котик7', hint: 'зверь' }).id, 'main');
  const raw = fs.readFileSync(path.join(r, 'profiles.json'), 'utf8'); assert.ok(!raw.includes('котик7')); assert.ok(!JSON.stringify(p.state()).includes('hash'));
  const q = make(r), b = q.boot(); assert.equal(b.need, 'pick'); assert.equal(b.dir, r); assert.ok(fs.existsSync(path.join(r, 'bookmarks.json')));
  assert.equal(q.check('main', 'котик').ok, undefined); assert.equal(q.check('main', 'котик').hint, 'зверь'); assert.ok(q.check('main', 'котик7').ok);
});
test('после пяти промахов приходится ждать даже с верным паролем', () => {
  let t = 1e6; const p = make(tmp(), () => t); p.boot(); p.create({ name: 'А', pass: 'верный' });
  for (let i = 0; i < 5; i++) assert.equal(p.check('main', 'мимо').error, 'Пароль не подошёл');
  assert.match(p.check('main', 'верный').error, /Подождите 30 с/); t += 30001; assert.ok(p.check('main', 'верный').ok);
});
test('второй профиль живёт в своей папке, гость остаётся в списке', () => {
  const r = tmp(), p = make(r); p.boot(); p.skip(); const n = p.create({ name: 'Петя', fresh: true });
  assert.notEqual(n.id, 'main'); assert.deepEqual(p.state().list.map((x) => x.name), ['Основной', 'Петя']); assert.equal(p.create({ name: 'петя', fresh: true }).error, 'Такое имя уже занято');
  assert.equal(JSON.parse(fs.readFileSync(path.join(p.dir(n.id), 'settings.json'))).pet.kind, 'cat'); p.enter(n.id); const q = make(r), b = q.boot(); assert.equal(b.dir, path.join(r, 'profiles', n.id)); assert.equal(b.need, 'pick'); q.ask(false); assert.equal(make(r).boot().need, ''); assert.equal(make(r).boot(['--pick']).need, 'pick');
});
test('пропуск на перезапуск одноразовый, чужой не подходит', () => {
  let t = 5e6; const r = tmp(), p = make(r, () => t); p.boot(); p.create({ name: 'А', pass: 'abcd' }); const k = p.ticket('main');
  assert.equal(make(r, () => t).boot(['--ticket=00']).need, 'pick'); // неверный пропуск сжигает настоящий
  assert.equal(make(r, () => t).boot([k]).need, 'pick'); const k2 = p.ticket('main'); assert.equal(make(r, () => t).boot([k2]).need, ''); assert.equal(make(r, () => t).boot([k2]).need, 'pick');
  const k3 = p.ticket('main'); t += 61000; assert.equal(make(r, () => t).boot([k3]).need, 'pick');
});
test('удаление стирает только своё', () => {
  const r = tmp(), p = make(r); p.boot(); p.create({ name: 'А' }); const n = p.create({ name: 'Б', fresh: true }).id; fs.mkdirSync(p.dir(n), { recursive: true }); fs.writeFileSync(path.join(p.dir(n), 'x.json'), '1'); fs.writeFileSync(path.join(r, 'history.json'), '1'); fs.mkdirSync(path.join(r, 'Network'));
  assert.equal(p.remove('main').self, true); assert.ok(fs.existsSync(path.join(r, 'history.json')));
  const q = make(r), b = q.boot(); assert.equal(b.id, n); assert.deepEqual(fs.readdirSync(r).sort(), ['profiles', 'profiles.json', 'profiles.json.bak']); assert.ok(fs.existsSync(path.join(p.dir(n), 'x.json')));
  q.remove(n); const z = make(r).boot(); assert.equal(z.need, 'welcome'); assert.ok(!fs.existsSync(q.dir(n))); assert.notEqual(z.id, n); assert.notEqual(z.id, 'main');
});
test('испорченный список берётся из запасного, а без него собирается по папкам', () => {
  const r = tmp(), p = make(r); p.boot(); p.create({ name: 'А' }); const n = p.create({ name: 'Б', fresh: true }).id; fs.mkdirSync(p.dir(n), { recursive: true }); p.enter(n);
  fs.writeFileSync(path.join(r, 'profiles.json'), '{'); assert.equal(make(r).state().list.length, 2);
  fs.writeFileSync(path.join(r, 'profiles.json.bak'), ''); const q = make(r); assert.deepEqual(q.state().list.map((x) => x.id), ['main', n]); assert.equal(q.boot().need, 'pick');
  fs.writeFileSync(path.join(r, 'profiles.json'), JSON.stringify({ seen: true, list: [{ id: '../../x', name: 'зло' }, { id: 'main', name: 'ок' }], doomed: ['..'] })); assert.deepEqual(make(r).state().list.map((x) => x.id), ['main']); assert.equal(make(r).boot().id, 'main');
});
test('запись в список браузеров Windows', () => {
  const load = require('module')._load; require('module')._load = (r, ...a) => (r === 'electron' ? { app: {}, shell: {} } : load(r, ...a)); const D = require('../src/main/default-browser'); require('module')._load = load;
  const t = D.regText('C:\\Users\\Маша\\AppData\\Local\\Programs\\interia\\Interia.exe');
  assert.ok(t.startsWith('Windows Registry Editor Version 5.00\r\n')); assert.ok(t.includes('"Interia"="Software\\\\Clients\\\\StartMenuInternet\\\\Interia\\\\Capabilities"'));
  assert.ok(t.includes('@="\\"C:\\\\Users\\\\Маша\\\\AppData\\\\Local\\\\Programs\\\\interia\\\\Interia.exe\\" -- \\"%1\\""')); assert.ok(t.includes('"https"="InteriaHTML"'));
  assert.ok(!/\[HKEY_(?!CURRENT_USER\\Software\\)/.test(t)); assert.ok(!t.includes('UserChoice'));
  const nsh = fs.readFileSync(path.join(__dirname, '../scripts/installer.nsh'), 'utf8'); for (const e of D.EXT) assert.ok(nsh.includes(`Classes\\${e}\\OpenWithProgids`), e);
});
