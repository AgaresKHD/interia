// Окошко кота или игрушки: показывает позу и передаёт движения руки. Куда идти, решает главный процесс.
const hand = (w) => interia.call('pet-hand', w), toy = location.hash === '#toy', el = document.getElementById(toy ? 'toy' : 'cat');
if (toy) {
  const img = el.firstElementChild; let kind;
  interia.on('toy', (s) => { if (s.kind !== kind) { kind = s.kind; img.src = `../assets/art/pet/${kind}.webp`; el.className = kind; el.hidden = false; } img.style.transform = `rotate(${s.ang}deg)`; });
} else {
  const body = document.getElementById('body'), turn = document.getElementById('turn'), zz = document.getElementById('z'), pics = {}; let pose, step = 0, legs;
  for (const n of ['sit', 'walk1', 'walk2', 'lie', 'sleep', 'happy', 'eat', 'play', 'jump', 'held']) { const i = new Image(); i.src = `../assets/art/pet/${n}.webp`; i.draggable = false; body.append(i); pics[n] = i; }
  const pic = (n) => { for (const k in pics) pics[k].classList.toggle('on', k === n); };
  interia.on('pet', (s) => {
    // Картинки, где кот смотрит на нас, не отражаются: иначе звезда на хвосте прыгала бы из стороны в сторону.
    const side = ['walk', 'run', 'play', 'jump'].includes(s.pose); turn.style.transform = `scale(${(side && s.dir < 0 ? -1 : 1) * s.scale},${s.scale})`;
    if (s.pose === pose) return; const air = pose === 'held' || pose === 'jump'; pose = s.pose; clearInterval(legs); el.className = pose + (air && pose === 'sit' ? ' land' : ''); zz.hidden = pose !== 'sleep'; el.hidden = false;
    if (pose === 'walk' || pose === 'run') { pic('walk1'); legs = setInterval(() => pic('walk' + (1 + (step ^= 1))), pose === 'run' ? 105 : 190); } else pic(pose);
  });
}
let down = null, rub = 0, rubAt = 0, lx = 0, dirs = 0, sx = 0;
el.onpointerdown = (e) => { if (e.button) return; el.setPointerCapture(e.pointerId); down = { x: e.screenX, y: e.screenY, held: toy }; if (toy) hand('toy-grab'); };
el.onpointermove = (e) => {
  if (down) { if (!down.held && Math.hypot(e.screenX - down.x, e.screenY - down.y) > 6) { down.held = true; hand('grab'); } return; }
  if (toy) return;
  // Погладить: поводить мышью туда-сюда. Просто провести мимо недостаточно.
  if (e.timeStamp - rubAt > 500) rub = dirs = 0; const d = e.screenX - lx; if (d && Math.sign(d) !== sx) { sx = Math.sign(d); dirs++; } rub += Math.abs(d) < 60 ? Math.abs(d) : 0; lx = e.screenX; rubAt = e.timeStamp;
  if (rub > 170 && dirs > 3) { rub = dirs = 0; hand('stroke'); }
};
const up = () => { if (!down) return; const d = down; down = null; hand(d.held ? 'release' : 'click'); };
el.onpointerup = up; el.onpointercancel = up; el.onlostpointercapture = up;
document.oncontextmenu = (e) => { e.preventDefault(); if (!down) hand('menu'); };
