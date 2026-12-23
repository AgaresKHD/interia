const list = document.getElementById('list'), toast = document.getElementById('toast'); let icons = {};
interia.call('init').then((d) => (icons = d.icons));
function ic(n) { const NS = 'http://www.w3.org/2000/svg', s = document.createElementNS(NS, 'svg'); s.setAttribute('viewBox', '0 0 256 256'); for (const [t, a] of icons[n] || []) { const c = document.createElementNS(NS, t); for (const k in a) c.setAttribute(k, a[k]); s.append(c); } return s; }
function drawPet(p, d) {
  p.style.setProperty('--at', d.at + 'px');
  if (d.text) {
    const b = document.createElement('div'); b.id = 'say'; b.setAttribute('role', 'status'); b.textContent = d.text; p.replaceChildren(b);
    const w = b.offsetWidth / 2 + 4, x = Math.max(w, Math.min(innerWidth - w, d.at)); if (innerWidth > 100) p.style.setProperty('--at', x + 'px'); return;
  }
  p.replaceChildren(...[-34, -12, 14, 36].map((dx, i) => { const s = ic('heart'); s.style.setProperty('--dx', dx + 'px'); s.style.animationDelay = [0.12, 0, 0.22, 0.06][i] + 's'; return s; }));
}
interia.on('overlay', (mode, data, tokens, design) => {
  for (const k in tokens) document.documentElement.style.setProperty('--' + k, tokens[k]);
  document.documentElement.style.setProperty('--font', design.font === 'system' ? 'system-ui' : 'Onest,system-ui');
  list.hidden = mode !== 'suggest'; toast.hidden = mode !== 'toast'; const p = document.getElementById('pet'); p.hidden = mode !== 'pet';
  if (mode === 'pet') return void drawPet(p, data);
  if (mode === 'toast') return void (toast.lastElementChild.textContent = data);
  list.replaceChildren(...data.items.map((it, i) => {
    const d = document.createElement('div'), b = document.createElement('b'), s = document.createElement('span'); d.className = 'i' + (i === data.pick ? ' on' : ''); b.textContent = it.title; s.textContent = it.sub; d.append(ic(it.icon), b, s);
    d.addEventListener('mousedown', (e) => { e.preventDefault(); if (e.button === 0) interia.call('suggest-pick', it); }); return d;
  }));
});
