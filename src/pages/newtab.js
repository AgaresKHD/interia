const $ = (s) => document.querySelector(s); let D;
const NS = 'http://www.w3.org/2000/svg';
function ic(n, svg = document.createElementNS(NS, 'svg')) { svg.setAttribute('viewBox', '0 0 256 256'); svg.setAttribute('aria-hidden', 'true'); svg.replaceChildren(...(D.icons[n] || []).map(([t, a]) => { const c = document.createElementNS(NS, t); for (const k in a) c.setAttribute(k, a[k]); return c; })); return svg; }
function el(tag, p = {}, ...kids) { const e = document.createElement(tag); for (const k in p) if (k.startsWith('on')) e.addEventListener(k.slice(2), p[k]); else if (k in e) e[k] = p[k]; else e.setAttribute(k, p[k]); e.append(...kids.filter((x) => x != null && x !== false)); return e; }
const tick = () => { const n = new Date(); $('#time').textContent = n.toLocaleTimeString('ru', { hour: '2-digit', minute: '2-digit' }); $('#date').textContent = n.toLocaleDateString('ru', { weekday: 'long', day: 'numeric', month: 'long' }); drawRing(); };
// Светлый значок на светлой плитке не виден, поэтому цвет значка зависит от яркости плитки.
const bright = (h) => { const [r, g, b] = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)); return r * 0.299 + g * 0.587 + b * 0.114 > 165; };
function draw(d) {
  D = d; for (const k in d.tokens) document.documentElement.style.setProperty('--' + k, d.tokens[k]);
  const raw = d.private ? 'none' : d.design.wallpaper, custom = raw.startsWith('custom:'), w = InteriaTheme.wall(raw), meta = InteriaTheme.walls[w];
  $('#wall').style.backgroundImage = custom ? `linear-gradient(rgb(20 8 34/.4),rgb(20 8 34/.4)),url(/wallpaper?v=${raw.slice(7)})` : w ? `linear-gradient(90deg,rgb(${meta.tone === 'light' ? '255 250 255/.42' : meta.green ? '3 18 12/.5' : '18 6 32/.5'}),transparent 62%),url(/assets/walls/${w}.jpg)` : '';
  document.body.className = ['ready', custom ? 'wdark' : w ? 'w' + meta.tone + (meta.green ? ' green' : '') : 'none', !d.design.cat && 'nocat', d.pet?.on && 'pet'].filter(Boolean).join(' ');
  if (d.pet?.on) { const src = `/assets/art/pet/${d.pet.out ? 'house' : 'house-in'}.webp`, n = d.pet.name || 'Кот'; if ($('#hut').getAttribute('src') !== src) $('#hut').src = src; $('#cat').title = d.pet.out ? `${n} гуляет. Позвать домой` : `${n} спит. Выпустить погулять`; }
  Fx.set(d.design.fx && !d.private && !custom && meta ? meta.fx : null);
  $('#clock').hidden = !d.design.clock; $('#q').placeholder = `Искать в ${d.engine} или ввести адрес`; $('#priv').hidden = !d.private; document.title = d.private ? 'Приватная вкладка' : 'Новая вкладка'; ic('search', $('#sic'));
  $('#links').replaceChildren(...d.shortcuts.map((x, i) => {
    const t = el('i');
    if (x.brand) { const s = document.createElementNS(NS, 'svg'), p = document.createElementNS(NS, 'path'); s.setAttribute('viewBox', '0 0 24 24'); p.setAttribute('d', x.brand[1]); s.append(p); t.append(s); t.className = 'b'; t.style.setProperty('--bg', x.brand[0] === '#000000' ? '#17131c' : x.brand[0]); t.style.setProperty('--fg', bright(x.brand[0]) ? '#1b1024' : '#fff'); }
    else t.textContent = [...x.title][0]?.toUpperCase() || '?';
    return el('div', { className: 'w' }, el('a', { className: 'l', href: x.url, title: x.url }, t, el('span', {}, x.title)), el('button', { className: 'del', title: 'Убрать', 'aria-label': 'Убрать ' + x.title, onclick: () => save(D.shortcuts.filter((_, k) => k !== i)) }, '×'));
  }), el('button', { className: 'l', onclick: () => { $('#add').hidden = false; $('#add').url.focus(); } }, (() => { const t = el('i'); t.append(ic('plus')); return t; })(), el('span', {}, 'Добавить')));
  $('#cards').hidden = d.private || !Object.values(d.widgets).some(Boolean);
  for (const k of ['weather', 'tasks', 'timer']) $('#' + k).hidden = !d.widgets[k];
  if (d.widgets.weather && !d.private) weather(); if (d.widgets.tasks) tasks(); if (d.widgets.timer) timer();
}
const save = (l) => interiaPage.shortcuts(l.map(({ title, url }) => ({ title, url })));

/* Погода */
let wKey;
async function weather(ask) {
  const box = $('#weather'); if (!ask && wKey === D.city && box.childElementCount && (box.contains(document.activeElement) || Date.now() - weather.at < 6e5)) return;
  wKey = D.city; weather.at = Date.now();
  if (!D.city || ask) {
    const err = el('p', { className: 'err', role: 'alert' }), f = el('form', { onsubmit: async (e) => { e.preventDefault(); const v = i.value.trim(); if (!v) return; err.textContent = 'Ищу…'; const r = await interiaPage.city(v); if (r.error) err.textContent = r.error; else if (v) { wKey = null; weather(); } } }), i = el('input', { placeholder: 'Ваш город', 'aria-label': 'Ваш город', value: D.city || '' });
    f.append(i, err); box.replaceChildren(el('div', { className: 'ask' }, ic('cloud-sun'), el('span', {}, 'Погода в вашем городе')), f); if (ask) i.focus(); return;
  }
  const w = await interiaPage.weather(); if (!w) return;
  const place = el('button', { className: 'place', title: 'Сменить город', onclick: () => weather(true) }, D.city);
  if (w.error) { weather.at = 0; return box.replaceChildren(el('div', { className: 'ask' }, ic('cloud'), el('span', {}, 'Сервис погоды не ответил')), place); }
  const deg = (n) => (n > 0 ? '+' : '') + n + '°';
  box.replaceChildren(el('div', { className: 'now' }, ic(w.icon), el('div', {}, el('b', {}, deg(w.t)), el('span', { title: `${w.text}, ощущается как ${deg(w.feels)}, ветер ${w.wind} м/с` }, w.text))), place, el('div', { className: 'days' }, ...w.days.map((x) => el('div', { title: x.text }, el('span', {}, x.day), ic(x.icon), el('b', {}, deg(x.max))))));
}

/* Дела */
function tasks() {
  const box = $('#tasks'), put = (l) => interiaPage.tasks(l); let i = box.querySelector('input');
  if (!i) { i = el('input', { placeholder: 'Новое дело', 'aria-label': 'Новое дело', maxLength: 200 }); box.replaceChildren(el('ul'), el('form', { onsubmit: (e) => { e.preventDefault(); if (i.value.trim()) { put([...D.tasks, { text: i.value.trim() }]); i.value = ''; } } }, i)); }
  box.querySelector('ul').replaceChildren(...(D.tasks.length ? D.tasks.map((t, n) => el('li', { className: t.done ? 'd' : '' }, el('button', { className: 'ck', role: 'checkbox', ariaChecked: String(t.done), 'aria-label': t.text, onclick: () => put(D.tasks.map((x, k) => (k === n ? { ...x, done: !x.done } : x))) }, t.done && ic('check')), el('span', {}, t.text), el('button', { className: 'rm', 'aria-label': 'Удалить: ' + t.text, title: 'Удалить', onclick: () => put(D.tasks.filter((_, k) => k !== n)) }, ic('x')))) : [el('li', {}, (() => { const s = ic('tasks'); s.style.cssText = 'width:44px;height:44px;color:var(--glow)'; return s; })(), el('span', { style: 'align-self:center' }, 'Запишите, что сделать сегодня'))]));
}

/* Таймер */
let tAt = 0;
function timer() {
  tAt = Date.now(); const t = D.timer, box = $('#timer'), work = t.phase === 'work', on = !!t.end;
  if (!box.childElementCount) box.innerHTML = '<div id="ring"><svg viewBox="0 0 112 112" aria-hidden="true"><circle class="bg" cx="56" cy="56" r="50"/><circle class="fg" cx="56" cy="56" r="50" pathLength="100" stroke-dasharray="0 200"/></svg><b></b></div><div class="r"></div>';
  box.querySelector('.r').replaceChildren(el('span', {}, work ? (on ? 'Работаем' : 'Таймер работы') : 'Отдыхаем'), el('div', { className: 'bt' }, el('button', { className: 'rb', 'aria-label': on ? 'Пауза' : 'Запустить таймер', title: on ? 'Пауза' : 'Запустить', onclick: () => interiaPage.timer() }, ic(on ? 'pause' : 'play')), (on || !work || t.left < t.total) && el('button', { className: 'rb s', 'aria-label': 'Сбросить таймер', title: 'Сбросить', onclick: () => interiaPage.timer('reset') }, ic('rotate-ccw'))));
  drawRing();
}
function drawRing() {
  const t = D?.timer, b = $('#ring b'); if (!t || !b) return; const left = Math.max(0, t.end ? t.left - (Date.now() - tAt) : t.left), s = Math.ceil(left / 1000);
  b.textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; const p = (left / t.total) * 100, fg = $('#ring .fg'); fg.setAttribute('stroke-dasharray', `${p} 200`); fg.style.opacity = p > 0.5 ? 1 : 0;
}

/* Кот: ночью спит, днём моргает, на щелчок просыпается или засыпает */
const cat = $('#cat'), hour = new Date().getHours(); let asleep = hour >= 23 || hour < 7;
cat.classList.toggle('z', asleep);
cat.onclick = () => { if (D.pet?.on) return interiaPage.pet(); asleep = !asleep; cat.classList.toggle('z', asleep); cat.classList.remove('hop'); void cat.offsetWidth; cat.classList.add('hop'); setTimeout(() => cat.classList.remove('hop'), 520); };
if (!matchMedia('(prefers-reduced-motion:reduce)').matches) (function blink() { setTimeout(() => { if (!asleep && !document.hidden) { cat.classList.add('z'); setTimeout(() => cat.classList.toggle('z', asleep), 150); } blink(); }, 3000 + Math.random() * 4500); })();

$('#s').onsubmit = (e) => { e.preventDefault(); if ($('#q').value.trim()) interiaPage.go($('#q').value); };
const close = () => { $('#add').reset(); $('#add').hidden = true; $('#err').textContent = ''; };
$('#no').onclick = close;
$('#add').onsubmit = (e) => {
  e.preventDefault(); const f = e.target; let u; try { u = new URL(/^https?:\/\//.test(f.url.value) ? f.url.value : 'https://' + f.url.value.trim()); if (!u.hostname.includes('.') && u.hostname !== 'localhost') throw 0; } catch { $('#err').textContent = 'Проверьте адрес, например example.com'; return; }
  save([...D.shortcuts, { url: u.href, title: f.elements.title.value.trim() || u.hostname.replace(/^www\./, '') }]); close();
};
tick(); setInterval(tick, 1000); interiaPage.onData(draw); interiaPage.data().then(draw);
