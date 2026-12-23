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
