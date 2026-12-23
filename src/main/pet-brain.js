// Характер питомца: что он делает, куда идёт, как падает и гоняет клубок. Без Electron, поэтому легко проверяется тестами.
// x — середина кота, y — где стоят лапы, в координатах окна. Время в секундах, скорость в пикселях в секунду.
const { KINDS } = require('../shared/pets');
const G = 2100, WALK = 58, RUN = 250, LEAP = 0.75;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const AIR = new Set(['held', 'fall', 'hop', 'leap', 'out', 'pounce', 'steal']);
const MOVING = new Set([...AIR, 'walk', 'chase', 'gohome', 'sneak']);
// Наглость: как быстро крадётся, сколько секунд держит курсор, как бежит с ним, сколько надо дёргать мышь, сколько попыток и какой перерыв.
const CHEEK = { 1: { creep: 150, hold: 2.2, run: 130, fight: 160, tries: 1, rest: [80, 190] }, 2: { creep: 330, hold: 6, run: 260, fight: 900, tries: 3, rest: [22, 55] } };

class Brain {
  constructor({ rnd = Math.random, emit = () => {}, stats = {}, size = { w: 132, h: 110 } } = {}) {
    this.rnd = rnd; this.emit = emit; this.size = size;
    this.stats = Object.assign(stats, { food: stats.food ?? 70, fun: stats.fun ?? 60, energy: stats.energy ?? 80, love: stats.love ?? 0 });
    this.area = { l: 0, r: 1000, floor: 700 }; this.ledge = null; this.house = null; this.env = {};
    this.x = 500; this.y = 700; this.vx = this.vy = 0; this.dir = 1; this.scale = 1; this.item = null; this.asked = 0; this.clock = 0;
    this.words = KINDS.cat.words; this.cursor = null; this.next = 12; this.tries = 0;
    this.go('sit', 3);
  }
  between(a, b) { return a + (b - a) * this.rnd(); }
  go(act, dur = Infinity, o = {}) { this.act = act; this.t = 0; this.dur = dur; this.scale = 1; Object.assign(this, o); }
  get edges() { const h = this.size.w / 2, { l, r } = this.area; return r - l > h * 2 ? [l + h, r - h] : [(l + r) / 2, (l + r) / 2]; }
  floorAt(x) { const p = this.ledge; return p && x > p.l - 20 && x < p.r + 20 ? p.y : this.area.floor; }
  get moving() { return MOVING.has(this.act) || (this.item && (this.item.held || this.item.vx || this.item.vy || !this.item.rest)) || this.act === 'play'; }
  get pose() {
    return { sit: 'sit', lie: 'lie', sleep: 'sleep', walk: 'walk', gohome: 'run', chase: 'run', happy: 'happy', eat: 'eat', play: 'play', held: 'held', fall: 'held', hop: 'jump', leap: 'jump', out: 'jump', pounce: 'jump', steal: 'run', sneak: this.env.cheeky > 1 ? 'run' : 'walk' }[this.act];
  }

  /* ---------- Что делает человек ---------- */
  pet() {
    if (AIR.has(this.act) || this.act === 'gohome') return;
    const s = this.stats; s.love++; s.fun = Math.min(100, s.fun + 4);
    this.emit('hearts'); if (this.act !== 'eat') this.go('happy', 2.6);
  }
  click() {
    if (AIR.has(this.act) || this.act === 'gohome' || this.act === 'eat') return;
    if (this.act === 'sleep') { this.go('sit', 5); return this.emit('say', this.pick(this.words.wake)); }
    if (this.rnd() < 0.3) { this.hop(this.y - 70); this.emit('say', this.pick(this.words.hop)); } else this.pet();
  }
  grab() { this.go('held'); this.vx = this.vy = 0; }
  carry(x, y) { this.x = x; this.y = y; }
  drop(vx = 0, vy = 0) {
    if (this.act !== 'held') return;
    const h = this.house; if (h && Math.abs(this.x - h.x) < 45 && this.y - this.size.h * 0.72 < h.y + 45) { this.go('sit'); return this.goHome(); }
    this.high = this.floorAt(this.x) - this.y; this.go('fall', Infinity, { vx: clamp(vx, -900, 900), vy: clamp(vy, -900, 900) });
  }
  hop(top, vx = 0) { this.go('hop', Infinity, { vx, vy: -Math.sqrt(2 * G * Math.max(12, this.y - top)) }); }
  call(x) { if (AIR.has(this.act)) return; const [a, b] = this.edges; this.item = null; this.go('chase', Infinity, { target: clamp(x, a, b) }); }
  give(kind) {
    const [a, b] = [this.area.l + 30, this.area.r - 30], side = this.x > (a + b) / 2 ? -1 : 1;
    this.item = { kind, x: clamp(this.x + side * this.between(150, 280), a, b), y: this.area.floor - Math.min(260, this.area.floor * 0.5), vx: kind === 'ball' ? side * 160 : 0, vy: 0, ang: 0, r: kind === 'ball' ? 22 : 18, hits: 0, age: 0, held: false, rest: false };
    this.emit('item'); if (!AIR.has(this.act)) this.go('sit', 0.45);
  }
  goHome() {
    if (this.act === 'leap' || this.act === 'gohome') return;
    if (this.item) { this.item = null; this.emit('item'); }
    if (this.env.still || !this.house) return this.emit('home');
    if (this.y < this.floorAt(this.x) - 50) return this.go('leap', LEAP, { from: { x: this.x, y: this.y } }); // уже в воздухе
    const [a, b] = this.edges; this.go('gohome', Infinity, { target: clamp(this.house.x, a, b) });
  }
  comeOut() {
    const [a, b] = this.edges; this.item = null;
    if (this.env.still || !this.house) { this.x = b - 60; this.y = this.floorAt(this.x); return this.go('sit', 6); }
    const x = clamp(this.house.x - this.between(120, 260), a, b);
    this.go('out', LEAP, { from: { ...this.house }, to: { x, y: this.floorAt(x) }, dir: x < this.house.x ? -1 : 1 }); this.x = this.house.x; this.y = this.house.y; this.scale = 0.2;
  }

  /* ---------- Режим наглости: охота на курсор ---------- */
  get cheek() { return CHEEK[this.env.cheeky]; }
  rest() { const [a, b] = (this.cheek || CHEEK[1]).rest; this.tries = 0; this.next = this.clock + this.between(a, b); }
  // Где курсор в зубах. Точка внутри самого питомца: щелчок по ней не попадёт в страницу.
  get jaws() { return { x: this.x + this.dir * this.size.w * 0.2, y: this.y - this.size.h * 0.36 }; }
  get tempted() { return !!(this.cheek && this.env.prank && this.cursor && !this.env.quiet && !this.env.still && !this.item && this.clock > this.next); }
  sneak(dt) {
    const c = this.cursor, k = this.cheek; if (!k || !c || !this.env.prank || this.t > 14) { this.next = this.clock + 12; return this.go('sit', 3); }
    const [a, b] = this.edges, to = clamp(c.x, a, b), d = Math.abs(to - this.x); if (Math.abs(c.x - this.x) > 4) this.dir = Math.sign(c.x - this.x);
    if (d > this.size.w * 0.9) this.walkTo(to, k.creep, dt);
    else if (this.t > 0.6) this.go('pounce', 0.42, { from: { x: this.x, y: this.y }, aim: { x: c.x, y: c.y } });
  }
  pounce() {
    const k = Math.min(1, this.t / this.dur), c = this.cursor; if (this.env.cheeky > 1 && c) this.aim = { x: c.x, y: c.y }; // нахал поворачивает прямо в полёте
    const [a, b] = this.edges, x = clamp(this.aim.x - this.dir * this.size.w * 0.2, a, b), y = Math.min(this.floorAt(x), this.aim.y + this.size.h * 0.36);
    this.x = this.from.x + (x - this.from.x) * k; this.y = this.from.y + (y - this.from.y) * k - Math.sin(Math.PI * k) * 34;
    if (k < 1) return;
    const j = this.jaws, near = c && this.env.prank && Math.hypot(c.x - j.x, c.y - j.y) < this.size.w * 0.55;
    if (near) { const f = this.cheek; this.rest(); this.next += f.hold; this.fight = 0; this.goal = null; this.vy = 0; this.go('steal', f.hold); return this.emit('say', this.pick(this.words.steal)); }
    this.tries++; if (this.tries < (this.cheek?.tries || 1)) this.next = this.clock + 1.6; else this.rest();
    this.high = 0; this.go('fall', Infinity, { vx: 0, vy: 0 });
  }
  steal(dt) {
    const k = this.cheek, [a, b] = this.edges; if (!k) return this.free();
    if (this.goal == null || Math.abs(this.goal - this.x) < 6) { const d = this.between(180, 420), right = this.goal == null ? this.x < (a + b) / 2 : this.dir < 0; this.goal = clamp(this.x + (right ? d : -d), a, b); if (Math.abs(this.goal - this.x) < 60) this.goal = clamp(this.x + (right ? -d : d), a, b); }
    const f = this.floorAt(this.x); if (this.y < f) { this.vy = Math.min(900, this.vy + G * 0.6 * dt); this.y = Math.min(f, this.y + this.vy * dt); } else { this.y = f; this.vy = 0; }
    this.walkTo(this.goal, k.run, dt); this.fight *= Math.exp(-1.4 * dt);
    if (this.t > this.dur) { this.free(); this.emit('say', this.pick(this.words.tease)); }
  }
  /** Человек тянет мышь к себе. Возвращает, вырвался ли. */
  struggle(px) { if (this.act !== 'steal') return true; this.fight += px; if (this.fight < (this.cheek || CHEEK[1]).fight) return false; this.free(); this.emit('say', this.pick(['Ой!', 'Ладно-ладно', 'Сдаюсь!'])); return true; }
  free() { if (this.act !== 'steal') return; this.stats.fun = Math.min(100, this.stats.fun + 12); this.high = 0; if (this.y < this.floorAt(this.x) - 3) this.go('fall', Infinity, { vx: 0, vy: 0 }); else this.go('happy', 1.8); }

  /* ---------- Что решает сам ---------- */
  pick(l) { return l[Math.floor(this.rnd() * l.length) % l.length]; }
  decide() {
    const s = this.stats, e = this.env, [a, b] = this.edges;
    if (this.item) return this.go('chase', Infinity, { target: null });
    if (this.clock > this.asked && !e.quiet) {
      const wish = s.food < 30 ? ['Хочу печенье', 'А что у нас вкусного?'] : s.fun < 25 ? ['Поиграем?', 'Где мой клубок?'] : null;
      if (wish) { this.asked = this.clock + 1500; this.emit('say', this.pick(wish)); return this.go('sit', 8); }
    }
    // Играет музыка или видео: не мельтешит, лежит рядом.
    if (e.quiet) return this.go(this.act === 'lie' || s.energy < 40 ? 'sleep' : 'lie', this.between(30, 70));
    if (s.energy < 12 || (e.night && this.rnd() < 0.75)) return this.go('sleep', this.between(80, 200));
    const r = this.rnd();
    if (e.roam === false || e.still) return this.go(r < 0.5 ? 'sit' : r < 0.85 ? 'lie' : 'sleep', this.between(20, 60));
    if (r < 0.36 && b - a > 60) {
      let to = this.x + (this.rnd() < 0.5 ? -1 : 1) * this.between(110, 420);
      if (to < a || to > b) to = this.x * 2 - to; // вместо стены идёт в другую сторону
      return this.go('walk', Infinity, { target: clamp(to, a, b) });
    }
    if (r < 0.66) return this.go('sit', this.between(6, 18));
    if (r < 0.86) return this.go('lie', this.between(14, 40));
    if (r < 0.92) return this.go('play', 1.4);
    if (r < 0.95) return this.hop(this.y - 45, this.dir * 70);
    this.go('sleep', this.between(50, 130));
  }
  land() {
    const was = this.act, high = this.high || 0; this.high = 0; this.vx = this.vy = 0;
    this.go('sit', this.item ? 0.25 : this.between(3, 7)); this.emit('land');
    if (was === 'fall' && high > 320) this.emit('say', this.pick(['Уф!', 'Ещё раз!', 'Я лечу-у!']));
  }
  step(dt, env) {
    if (env) this.env = env;
    this.clock += dt; this.t += dt;
    const s = this.stats, h = dt / 3600, [a, b] = this.edges;
    s.food = Math.max(0, s.food - 8 * h); s.fun = Math.max(0, s.fun - 12 * h);
    s.energy = clamp(s.energy + (this.act === 'sleep' ? 70 : -7) * h, 0, 100);
    if (this.item) this.moveItem(dt);
    const act = this.act;
    if (act === 'held') return;
    if (act === 'pounce') return this.pounce();
    if (act === 'steal') return this.steal(dt);
    if (act === 'fall' || act === 'hop') {
      this.vy += G * dt; this.y += this.vy * dt; this.x += this.vx * dt;
      if (this.x < a || this.x > b) { this.x = clamp(this.x, a, b); this.vx *= -0.45; }
      if (act === 'hop' && this.vx) this.dir = Math.sign(this.vx);
      const f = this.floorAt(this.x); if (this.vy >= 0 && this.y >= f) { this.y = f; this.land(); } return;
    }
    if (act === 'out' || act === 'leap') {
      const k = Math.min(1, this.t / LEAP), u = act === 'out' ? k : 1 - k, near = act === 'out' ? this.to : this.from, p = act === 'out' ? this.from : this.house || this.from;
      this.x = p.x + (near.x - p.x) * u; this.y = p.y + (near.y - p.y) * u * u - Math.sin(Math.PI * u) * 40; this.scale = 0.2 + 0.8 * u;
      if (k === 1) { if (act === 'leap') { this.scale = 1; this.emit('home'); this.go('sit'); } else { this.y = this.floorAt(this.x); this.land(); this.emit('hello'); } }
      return;
    }
    // Стоит на полу: пол мог сдвинуться вместе с окном, а под лапами могло появиться поле ввода.
    this.x = clamp(this.x, a, b);
    const f = this.floorAt(this.x);
    if (f < this.y - 3) { if (this.ledge && f === this.ledge.y) return this.hop(f - 26, 0); this.y = f; }
    else if (f > this.y + 3) return this.go('fall', Infinity, { vx: 0, vy: 0 });
    else this.y = f;
    if (act === 'sneak') return this.sneak(dt);
    if (this.tempted && (act === 'sit' || act === 'lie' || act === 'walk')) return this.go('sneak');
    if (act === 'walk') { if (this.walkTo(this.target, WALK, dt)) this.decide(); if (this.env.quiet || this.env.roam === false) this.decide(); return; }
    if (act === 'gohome') { if (this.walkTo(this.target, RUN, dt)) this.go('leap', LEAP, { from: { x: this.x, y: this.y } }); return; }
    if (act === 'chase') return this.chase(dt);
    if (this.item && (act === 'sit' || act === 'lie' || act === 'sleep' || act === 'happy') && this.t > 0.4) return this.go('chase', Infinity, { target: null });
    if (this.t < this.dur) return;
    if (act === 'eat') { s.food = Math.min(100, s.food + 35); s.love++; this.emit('hearts'); this.emit('say', this.pick(['Вкусно!', 'Спасибо!', 'Ням'])); return this.go('happy', 2.2); }
    if (act === 'play' && this.item?.kind === 'ball') {
      const i = this.item; if (!i.held && Math.abs(i.x - this.x) < this.size.w) { i.vx = this.dir * this.between(320, 620); i.vy = -this.between(260, 520); i.rest = false; i.hits++; s.fun = Math.min(100, s.fun + 5); s.energy = Math.max(0, s.energy - 0.6); }
      return this.go('sit', 0.3);
    }
    this.decide();
  }
  walkTo(x, v, dt) { const d = x - this.x; if (Math.abs(d) <= v * dt + 1) { this.x = x; return true; } this.dir = Math.sign(d); this.x += this.dir * v * dt; return false; }
  chase(dt) {
    const i = this.item;
    if (!i) { if (this.target == null || this.walkTo(this.target, RUN, dt)) this.go('sit', 6); return; }
    const reach = this.size.w * 0.42 + i.r, d = i.x - this.x, low = this.floorAt(i.x) - i.y;
    if (Math.abs(d) > reach) { const [a, b] = this.edges, to = clamp(i.x - Math.sign(d) * reach * 0.9, a, b); if (!this.walkTo(to, RUN, dt)) return; }
    if (d) this.dir = Math.sign(d);
    if (i.held) { // человек дразнит: кот прыгает за игрушкой
      if (this.t > 0.7 && low < 420) { this.stats.fun = Math.min(100, this.stats.fun + 2); this.hop(this.y - clamp(low, 40, 130), clamp(d * 2, -120, 120)); } else if (this.t > 0.7) this.go('sit', 0.3);
      return;
    }
    if (low > 45) return;
    if (i.kind === 'cookie') { this.item = null; this.emit('item'); this.x = clamp(i.x, ...this.edges); return this.go('eat', 3.4); }
    this.go('play', 0.42);
  }
  moveItem(dt) {
    const i = this.item; i.age += dt; if (i.held) { i.age = 0; i.hits = 0; i.rest = false; return; }
    i.vy += G * dt; i.y += i.vy * dt; i.x += i.vx * dt;
    const { l, r } = this.area; if (i.x < l + i.r || i.x > r - i.r) { i.x = clamp(i.x, l + i.r, r - i.r); i.vx *= -0.7; }
    const f = this.floorAt(i.x);
    if (i.y >= f) { i.y = f; i.vy = i.vy > 140 ? -i.vy * (i.kind === 'ball' ? 0.58 : 0.25) : 0; i.vx *= Math.exp(-(i.kind === 'ball' ? 1 : 9) * dt); if (Math.abs(i.vx) < 8) i.vx = 0; }
    if (i.kind === 'ball') i.ang += (i.vx * dt / i.r) * 57.3;
    i.rest = i.y === f && !i.vx && !i.vy;
    if (i.kind === 'ball' && (i.hits >= 9 || i.age > 45)) { this.item = null; this.emit('item'); if (!AIR.has(this.act)) this.go('happy', 2.4); this.emit('say', this.pick(['Вот это игра!', 'Победа!', 'Клубок повержен'])); }
  }
  // Поле, в котором печатают, оказалось под котом: он запрыгивает на его край и не мешает.
  setLedge(p) {
    const f = this.area.floor; this.ledge = p && p.b > f - this.size.h && p.y < f - 8 && p.y > f - 260 && p.y > this.size.h ? { l: p.l, r: p.r, y: Math.round(p.y) } : null;
  }
  mood() {
    const s = this.stats; if (this.act === 'sleep') return 'спит';
    if (s.food < 30) return 'хочет есть'; if (s.fun < 25) return 'скучает'; if (s.energy < 20) return 'хочет спать'; return s.food > 70 && s.fun > 60 ? 'в отличном настроении' : 'в хорошем настроении';
  }
}
module.exports = { Brain };
