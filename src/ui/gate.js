/* Окно входа: приветствие, регистрация, выбор профиля. */
let G, face = 'cat';
const card = $('#card');
const pri = (t) => h('button', { type: 'submit', className: 'btn pri' }, t), plain = (t, f) => h('button', { type: 'button', className: 'btn', onclick: f }, t);
function look(kind, words) { const p = $('#pet'); if (kind && (kind !== face || !p.src)) { face = kind; p.src = petPic(kind); p.classList.remove('hop'); void p.offsetWidth; p.classList.add('hop'); } if (words) $('#say').textContent = words; }
const say = (box, r) => box.replaceChildren(r.error || '', r.hint ? h('small', {}, 'Подсказка: ' + r.hint) : '');
/** Форма, которая на время ответа не даёт нажать второй раз. */
function form(f, ...k) { const e = h('form', { noValidate: true, onsubmit: async (ev) => { ev.preventDefault(); const b = e.querySelectorAll('button'); b.forEach((x) => (x.disabled = true)); try { await f(); } finally { b.forEach((x) => (x.disabled = false)); } } }, k); return e; }

function register(first) {
  const err = h('p', { className: 'err', role: 'alert' }), f = profileFields(G, {}, { seen: (k) => look(k) });
  look(null, first ? 'Привет! Давай знакомиться' : 'Кто к нам пришёл?');
  card.replaceChildren(h('h1', {}, first ? 'Добро пожаловать в Interia' : 'Новый профиль'), h('p', {}, first ? 'У каждого профиля свои закладки, вкладки и оформление. Он хранится только на этом компьютере, почта не нужна.' : 'Закладки, вкладки, история и настройки будут отдельными.'),
    form(async () => { const bad = f.bad(); if (bad) return say(err, { error: bad }); const r = await api.call('gate', 'create', f.value()); if (r.error) return say(err, r); if (first) ready(f.value().name.trim()); }, f.el, err,
      h('div', { className: 'end' }, first ? plain('Пропустить', () => api.call('gate', 'skip')) : plain('Назад', pick), pri('Создать профиль'))));
  f.name.focus();
}

let fresh = () => {};
function ready(name) {
  look(null, `Рад знакомству, ${name}!`); const slot = h('div');
  const draw = (b) => slot.replaceChildren(...(b.on ? [h('p', { className: 'ok' }, ic('check'), 'Interia — основной браузер')] : b.can ? [h('p', {}, b.opened ? 'Открылись параметры Windows. Нажмите там «По умолчанию» рядом с Interia. В Windows 10 выберите Interia в строке «Веб-браузер».' : 'Ссылки из других программ будут открываться здесь.'), plain('Сделать основным', async () => draw(await api.call('gate', 'browser-make'))), b.error && h('p', { className: 'err' }, b.error)].filter(Boolean) : [h('p', {}, b.why)]));
  fresh = async () => { const b = await api.call('gate', 'browser'); if (b.on) draw(b); }; api.call('gate', 'browser').then(draw);
  card.replaceChildren(h('h1', {}, 'Профиль готов'), h('p', {}, 'Ещё два дела. К обоим можно вернуться позже в правой панели.'),
    h('div', { className: 'step' }, ic('browsers'), h('div', {}, h('b', {}, 'Основной браузер'), slot)),
    h('div', { className: 'step' }, ic('import'), h('div', {}, h('b', {}, 'Закладки и история'), h('p', {}, 'Заберите их из прежнего браузера.'), plain('Начать с переноса', () => api.call('gate', 'finish', { import: true })))),
    h('div', { className: 'end' }, h('button', { type: 'button', className: 'btn pri', onclick: () => api.call('gate', 'finish') }, 'Открыть Interia')));
  card.querySelector('.pri').focus();
}

function pick() {
  const box = h('div', { className: 'lst' }); look(G.list.find((p) => p.id === G.id)?.pic, 'С возвращением!');
  const rows = G.list.map((p) => { const row = h('div', { className: 'who1' }, h('button', { type: 'button', className: 'top', onclick: () => choose(p, row) }, ava(p, 'big'), h('b', {}, p.name), p.locked && ic('lock'))); return row; });
  function choose(p, row) {
    look(p.pic, `Привет, ${p.name}!`); rows.forEach((r) => { r.classList.toggle('cur', r === row); r.querySelector('form')?.remove(); });
    const err = h('p', { className: 'err', role: 'alert' }); if (!p.locked) return api.call('gate', 'open', p.id).then((r) => { if (r.error) row.append(form(() => {}, err)), say(err, r); });
    const pass = h('input', { className: 'f', type: 'password', placeholder: 'Пароль', ariaLabel: 'Пароль: ' + p.name, autocomplete: 'current-password' });
    row.append(form(async () => { const r = await api.call('gate', 'open', p.id, pass.value); if (r.error) { say(err, r); pass.select(); } }, pass, err, h('div', { className: 'two', style: 'margin-top:4px' }, h('button', { type: 'button', className: 'link', onclick: () => forgot(p) }, 'Забыли пароль?'), pri('Войти'))));
    pass.focus(); row.scrollIntoView({ block: 'nearest' });
  }
  box.append(...rows);
  card.replaceChildren(h('h1', {}, 'Кто пользуется Interia?'), h('p', {}, 'Выберите свой профиль.'), box, h('div', { className: 'end' }, plain('Новый профиль', () => register(false))));
  const mine = G.list.findIndex((p) => p.id === G.id); if (G.list[mine]?.locked) choose(G.list[mine], rows[mine]); else rows[Math.max(0, mine)]?.querySelector('button').focus();
}
function forgot(p) {
  const err = h('p', { className: 'err', role: 'alert' }), n = h('input', { className: 'f', ariaLabel: 'Имя профиля', placeholder: p.name, spellcheck: false }); look(null, 'Ой…');
  card.replaceChildren(h('h1', {}, 'Пароль не восстановить'), h('p', {}, `Он хранится только на этом компьютере и только в виде отпечатка. Можно удалить профиль «${p.name}» вместе с его закладками, историей и сохранёнными паролями и завести новый.`),
    form(async () => { const r = await api.call('gate', 'forget', p.id, n.value); if (r.error) return say(err, r); Object.assign(G, r); if (G.list.length) pick(); }, h('label', { className: 'stack' }, 'Чтобы удалить, напишите имя профиля', n), err, h('div', { className: 'end' }, plain('Назад', pick), pri('Удалить профиль'))));
  n.focus();
}

addEventListener('DOMContentLoaded', async () => {
  G = await api.call('gate', 'state'); icons = G.icons; const r = document.documentElement;
  for (const k in G.tokens) r.style.setProperty('--' + k, G.tokens[k]);
  r.style.colorScheme = G.design.mode; r.style.setProperty('--font', G.design.font === 'system' ? 'system-ui' : 'Onest,system-ui'); r.style.setProperty('--radius', G.design.radius + 'px'); r.style.setProperty('--art', `url(../assets/walls/${InteriaTheme.wall(G.design.wallpaper) || 'sakura'}.jpg)`);
  document.body.className = 'cozy'; api.on('focus', () => fresh());
  if (G.mode === 'welcome') register(true); else pick();
});
