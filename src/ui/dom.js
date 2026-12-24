/* Мелочи, общие для окна браузера и окна входа: значки, разметка, портрет профиля. */
const $ = (s) => document.querySelector(s);
const api = window.interia;
let icons = {};
function ic(name, cls) {
  const NS = 'http://www.w3.org/2000/svg', s = document.createElementNS(NS, 'svg'); s.setAttribute('viewBox', '0 0 256 256'); s.setAttribute('aria-hidden', 'true'); if (cls) s.setAttribute('class', cls);
  for (const [t, a] of icons[name] || []) { const c = document.createElementNS(NS, t); for (const k in a) c.setAttribute(k, a[k]); s.append(c); }
  return s;
}
function h(tag, p = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(p)) { if (v == null || v === false) continue; if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (k === 'style') e.style.cssText = v; else if (k in e && k !== 'list') e[k] = v; else e.setAttribute(k, v === true ? '' : v); }
  e.append(...kids.flat().filter((x) => x != null && x !== false)); return e;
}
const ib = (icon, title, onclick, p = {}) => h('button', { type: 'button', className: 'ib', title, ariaLabel: title.replace(/ \(.*\)$/, ''), onclick, ...p }, ic(icon));

const petPic = (kind, pose = 'sit') => `../assets/art/pet/${InteriaPets.file(kind, pose)}.webp`;
const ava = (p, cls = '') => h('span', { className: 'ava ' + cls, style: `--hue:${p.hue}` }, h('img', { src: petPic(p.pic), alt: '' }));
/** Поля профиля: имя, портрет, цвет, пароль. value() отдаёт введённое, seen вызывается при смене портрета. */
function profileFields({ pics, hues }, v = {}, { pass = true, seen = () => {} } = {}) {
  let pic = v.pic || pics[0], hue = v.hue || hues[0];
  const f = (o) => h('input', { className: 'f', autocomplete: 'off', spellcheck: false, ...o });
  const name = f({ value: v.name || '', maxLength: 30, placeholder: 'Как вас зовут' }), one = f({ type: 'password', placeholder: 'Не меньше 4 знаков', autocomplete: 'new-password' }), two = f({ type: 'password', autocomplete: 'new-password' }), hint = f({ maxLength: 80, placeholder: 'Например: кличка первой кошки' });
  const faces = pics.map((k) => h('button', { type: 'button', ariaLabel: InteriaPets.KINDS[k].title, title: InteriaPets.KINDS[k].title, onclick: () => { pic = k; mark(); } }, ava({ pic: k, hue })));
  const dots = hues.map((x) => h('button', { type: 'button', ariaLabel: 'Цвет портрета', style: `--hue:${x}`, onclick: () => { hue = x; mark(); } }));
  const mark = () => { faces.forEach((b, i) => { b.classList.toggle('cur', pics[i] === pic); b.setAttribute('aria-pressed', pics[i] === pic); b.firstChild.style.setProperty('--hue', hue); }); dots.forEach((b, i) => { b.classList.toggle('cur', hues[i] === hue); b.setAttribute('aria-pressed', hues[i] === hue); }); seen(pic, hue); };
  const extra = h('div', { className: 'more', hidden: true }, h('label', { className: 'stack' }, 'Ещё раз', two), h('label', { className: 'stack' }, 'Подсказка для себя', hint));
  one.oninput = () => { extra.hidden = !one.value; }; mark();
  return {
    name, el: h('div', { className: 'pf' }, h('label', { className: 'stack' }, 'Имя', name), h('div', { className: 'stack' }, 'Портрет', h('div', { className: 'faces', role: 'group', ariaLabel: 'Портрет' }, faces), h('div', { className: 'dots', role: 'group', ariaLabel: 'Цвет портрета' }, dots)), pass && h('label', { className: 'stack' }, 'Пароль, если нужен', one), pass && extra),
    value: () => ({ name: name.value, pic, hue, pass: one.value, hint: hint.value }), bad: () => (pass && one.value !== two.value ? 'Пароли не совпадают' : ''),
  };
}
