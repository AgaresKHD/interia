const test = require('node:test');
const assert = require('node:assert');
const { Brain } = require('../src/main/pet-brain');

// Повторяемые «случайные» числа.
const seed = (n) => () => ((n = (n * 16807) % 2147483647) - 1) / 2147483646;
const make = (n = 7, o = {}) => { const ev = []; const b = new Brain({ rnd: seed(n), emit: (k, d) => ev.push([k, d]), ...o }); b.area = { l: 10, r: 1010, floor: 700 }; b.house = { x: 900, y: 60 }; b.y = 700; return { b, ev, has: (k) => ev.some((e) => e[0] === k), run: (sec, env = {}, f) => { for (let i = 0; i < sec * 60; i++) { b.step(1 / 60, env); if (f?.()) return true; } return false; } }; };

test('кот гуляет сам и не выходит за края', () => {
  for (let n = 1; n < 6; n++) { const { b, run } = make(n), acts = new Set(); run(900, {}, () => { acts.add(b.act); assert.ok(b.x >= 76 - 1e-6 && b.x <= 944 + 1e-6, 'x ' + b.x); assert.ok(b.y <= 700.001); }); assert.ok(acts.has('walk') && acts.has('sit') && acts.has('lie'), [...acts].join()); }
});
test('без прогулок стоит на месте, при музыке лежит, ночью спит', () => {
  const a = make(); a.b.go('sit', 1); const x = a.b.x; a.run(600, { roam: false }); assert.equal(a.b.x, x);
  const q = make(); q.b.go('walk', Infinity, { target: 900 }); q.run(1, { quiet: true }); assert.ok(['lie', 'sleep'].includes(q.b.act));
  const z = make(); let s = 0, all = 0; z.run(1200, { night: true }, () => { all++; if (z.b.act === 'sleep') s++; }); assert.ok(s / all > 0.6, String(s / all));
});
test('печенье: подбегает, съедает, сытость растёт', () => {
  const { b, run, has } = make(); b.stats.food = 20; b.give('cookie');
  assert.ok(run(12, {}, () => b.act === 'eat')); assert.equal(b.item, null); assert.ok(run(5, {}, () => b.act === 'happy')); assert.ok(b.stats.food > 50); assert.ok(has('hearts'));
});
test('клубок: гоняет, потом убирает', () => {
  const { b, run } = make(); b.stats.fun = 10; b.give('ball'); let top = 0;
  assert.ok(run(70, {}, () => { top = Math.max(top, b.item?.hits || 0); if (b.item) assert.ok(b.item.x >= 10 && b.item.x <= 1010); return !b.item; }));
  assert.ok(top >= 3, 'ударов ' + top); assert.ok(b.stats.fun > 20);
});
test('клубок в руке: кот прыгает за ним', () => {
  const { b, run } = make(); b.give('ball'); Object.assign(b.item, { held: true, x: 300, y: 560 }); assert.ok(run(8, {}, () => b.act === 'hop'));
});
test('поднять, бросить, приземлиться; над домиком — домой', () => {
  const { b, run, has } = make(); b.grab(); b.carry(400, 200); b.step(0.1); assert.equal(b.act, 'held'); b.drop(300, 0); assert.ok(run(3, {}, () => b.act === 'sit')); assert.equal(b.y, 700); assert.ok(b.x > 400);
  b.grab(); b.carry(905, 60 + 79); b.drop(); assert.ok(run(6, {}, () => has('home')));
});
test('домой и обратно', () => {
  const { b, run, has } = make(); b.goHome(); assert.ok(run(6, {}, () => has('home')));
  b.comeOut(); assert.ok(b.scale < 0.3); assert.ok(run(3, {}, () => has('hello'))); assert.equal(b.y, 700); assert.equal(b.scale, 1);
  const s = make(); s.b.step(0.01, { still: true }); s.b.goHome(); assert.ok(s.has('home'));
});
test('поле ввода внизу: запрыгивает на край, потом спускается', () => {
  const { b, run } = make(); b.x = 500; b.setLedge({ l: 100, r: 900, y: 640, b: 690 }); assert.ok(run(3, { roam: false }, () => b.y === 640 && b.act === 'sit'));
  b.setLedge(null); assert.ok(run(3, { roam: false }, () => b.y === 700 && b.act === 'sit'));
  b.setLedge({ l: 100, r: 900, y: 100, b: 150 }); assert.equal(b.ledge, null); // поле вверху коту не мешает
});
test('поглаживание, желания и окно поменьше', () => {
  const { b, ev, run } = make(); b.pet(); assert.equal(b.stats.love, 1); assert.equal(b.act, 'happy');
  b.stats.food = 5; run(40, { roam: false }); assert.equal(ev.filter((e) => e[0] === 'say').length, 1);
  b.area = { l: 0, r: 90, floor: 300 }; run(2); assert.equal(b.y, 300); assert.equal(b.x, 45);
});

/* ---------- Наглость ---------- */
const lure = (n, cheeky, c = { x: 300, y: 300 }) => { const m = make(n); m.b.cursor = c; m.b.next = 0; m.env = { cheeky, prank: true, roam: false }; return m; };
test('наглость: крадётся, хватает курсор, держит его внутри себя и отпускает сам', () => {
  for (const mode of [1, 2]) for (let n = 1; n < 6; n++) {
    const { b, run, has, env } = lure(n, mode); assert.ok(run(20, env, () => b.act === 'steal'), 'не украл'); const x = b.x; let far = 0;
    assert.ok(run(8, env, () => { if (b.act !== 'steal') return true; const j = b.jaws; assert.ok(Math.abs(j.x - b.x) < b.size.w / 2 && j.y < b.y && j.y > b.y - b.size.h); far = Math.max(far, Math.abs(b.x - x)); }));
    assert.ok(far > 80, 'утащил на ' + far); assert.ok(has('say')); assert.ok(b.next > b.clock + 10, 'сразу не нападает снова');
  }
});
test('наглость: рывок освобождает, медленное движение нет, нахала вырвать труднее', () => {
  const need = (mode) => { const { b, run, env } = lure(3, mode); run(20, env, () => b.act === 'steal'); let n = 0; while (!b.struggle(40)) { n++; b.step(1 / 60, env); } assert.notEqual(b.act, 'steal'); return n; };
  assert.ok(need(1) < 6); assert.ok(need(2) > need(1) * 3); const { b, run, env } = lure(3, 1); run(20, env, () => b.act === 'steal'); for (let i = 0; i < 60; i++) { assert.equal(b.struggle(1.5), false); b.step(1 / 60, env); }
});
test('наглость: не трогает курсор, когда нельзя', () => {
  for (const e of [{ cheeky: 0 }, { prank: false }, { quiet: true }, { still: true }]) { const { b, run, env } = lure(2, 2); assert.equal(run(40, { ...env, ...e }, () => ['sneak', 'pounce', 'steal'].includes(b.act)), false, JSON.stringify(e)); }
  const { b, run, env } = lure(2, 1); run(20, env, () => b.act === 'sneak'); run(1, { ...env, prank: false }); assert.equal(b.act, 'sit');
  const m = lure(4, 1, { x: 300, y: 300 }); m.run(20, m.env, () => m.b.act === 'pounce'); m.b.cursor = { x: 900, y: 100 }; assert.equal(m.run(2, m.env, () => m.b.act === 'steal'), false, 'промахнулся');
});

/* ---------- Кто бывает и цвета ---------- */
const P = require('../src/shared/pets'), fs = require('fs'), path = require('path');
test('у каждого питомца есть все картинки и слова', () => {
  const dir = path.join(__dirname, '../src/assets/art/pet'); for (const f of P.FILES) assert.ok(fs.existsSync(path.join(dir, f + '.webp')), f);
  for (const k in P.KINDS) { for (const pose of ['sit', 'lie', 'sleep', 'walk1', 'happy', 'eat', 'play', 'jump', 'held']) if (k === 'cat' || pose !== 'walk1') assert.ok(P.FILES.has(P.file(k, P.picOf(k, pose))), k + pose); for (const w of ['wake', 'hop', 'steal', 'tease']) assert.ok(P.KINDS[k].words[w].length); }
});
test('перекраска: шкура меняется, глаза и контур нет', () => {
  const px = (...c) => Uint8ClampedArray.from([...c, 255]), dragon = px(214, 64, 56), out = P.recolor(px(214, 64, 56), 'dragon', 'h250'); assert.ok(out[2] > out[0] + 60, [...out].join());
  assert.deepEqual([...P.recolor(px(230, 160, 40), 'snake', 'h20')], [230, 160, 40, 255]); assert.deepEqual([...P.recolor(px(255, 244, 214), 'frog', 'black')], [255, 244, 214, 255]);
  const w = P.recolor(px(214, 64, 56), 'dragon', 'white'); assert.ok(Math.min(w[0], w[1], w[2]) > 180); assert.deepEqual([...P.recolor(dragon.slice(), 'dragon', 'ерунда')], [...dragon]);
});
test('имя кота из прошлых версий не теряется', () => {
  const load = require('module')._load; require('module')._load = (r, ...a) => (r === 'electron' ? { app: {} } : load(r, ...a)); const S = require('../src/main/store'); require('module')._load = load;
  const s = S.merge(S.DEFAULTS, S.upgrade({ ver: 2, design: {}, pet: { name: 'Мурзик', size: 'l' } })); assert.equal(s.pet.names.cat, 'Мурзик'); assert.equal(s.pet.names.dragon, 'Лун'); assert.equal(s.pet.size, 'l'); assert.equal(P.nameOf(s.pet), 'Мурзик'); assert.equal(s.pet.cheeky, 'off');
  assert.equal(P.nameOf({ ...s.pet, names: { ...s.pet.names, cat: ' ' } }), 'Кот');
});
test('Google на странице входа видит имя Interia без слова Electron, остальные обычное', () => {
  const a = require('../src/main/agent'), stock = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Interia/1.4.1 Chrome/156.0.8078.159 Electron/45.8.2 Safari/537.36', plain = a.setup(stock, '1.4.1');
  assert.equal(plain, 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/156.0.0.0 Safari/537.36');
  assert.equal(a.agentFor('https://accounts.google.com/v3/signin'), plain + ' Interia/1.4.1');
  for (const u of ['https://mail.google.com/', 'https://accounts.google.com.evil.ru/', 'about:blank', '']) assert.equal(a.agentFor(u), plain);
  assert.ok(a.ours(stock) && a.ours(plain) && a.ours(plain + ' Interia/1.4.1') && !a.ours('curl'));
});
test('старый адрес упрощённого входа Google ведёт на обычный, но не по кругу', () => {
  const { fullSignIn: f } = require('../src/main/agent'), old = 'https://accounts.google.com/v3/signin/rejected?rhlk=js&flowName=WebLiteSignIn&hl=ru&continue=https%3A%2F%2Fwww.youtube.com%2F';
  for (const u of ['https://accounts.google.com/v3/signin/identifier?flowName=GlifWebSignIn', 'https://ya.ru/?flowName=WebLiteSignIn', 'https://accounts.google.com.evil.ru/?flowName=WebLiteSignIn', 'about:blank']) assert.equal(f(u, 0), '');
  assert.equal(f(old, 0), 'https://accounts.google.com/ServiceLogin?continue=https%3A%2F%2Fwww.youtube.com%2F&hl=ru');
  assert.equal(f(old, 5000), ''); assert.notEqual(f(old, 70000), '');
});
