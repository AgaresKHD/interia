const list = document.getElementById('list'), toast = document.getElementById('toast'); let icons = {};
interia.call('init').then((d) => (icons = d.icons));
function ic(n) { const NS = 'http://www.w3.org/2000/svg', s = document.createElementNS(NS, 'svg'); s.setAttribute('viewBox', '0 0 256 256'); for (const [t, a] of icons[n] || []) { const c = document.createElementNS(NS, t); for (const k in a) c.setAttribute(k, a[k]); s.append(c); } return s; }
interia.on('overlay', (mode, data, tokens, design) => {
  for (const k in tokens) document.documentElement.style.setProperty('--' + k, tokens[k]);
  document.documentElement.style.setProperty('--font', design.font === 'system' ? 'system-ui' : 'Onest,system-ui');
  list.hidden = mode !== 'suggest'; toast.hidden = mode !== 'toast';
  if (mode === 'toast') return void (toast.lastElementChild.textContent = data);
  list.replaceChildren(...data.items.map((it, i) => {
    const d = document.createElement('div'), b = document.createElement('b'), s = document.createElement('span'); d.className = 'i' + (i === data.pick ? ' on' : ''); b.textContent = it.title; s.textContent = it.sub; d.append(ic(it.icon), b, s);
    d.addEventListener('mousedown', (e) => { e.preventDefault(); if (e.button === 0) interia.call('suggest-pick', it); }); return d;
  }));
});
