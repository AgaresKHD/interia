// Профили на этом компьютере: у каждого своя папка с закладками, настройками, куками и паролями сайтов.
// Первый профиль живёт прямо в папке браузера, поэтому после обновления прежние данные остаются на месте. Остальные лежат в profiles/<id>.
// Пароль закрывает вход в профиль, но файлы на диске не шифрует: от того, кто сидит под той же учётной записью Windows, он не спасает.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const PICS = ['cat', 'rabbit', 'frog', 'snake', 'dragon'], HUES = [305, 350, 40, 95, 150, 200, 255];
const LIMIT = { name: 30, hint: 80, pass: 200 };
const hash = (pass, salt) => crypto.scryptSync(String(pass), Buffer.from(salt, 'hex'), 32).toString('hex');
const same = (a, b) => { const x = Buffer.from(String(a), 'hex'), y = Buffer.from(String(b), 'hex'); return x.length === y.length && x.length > 0 && crypto.timingSafeEqual(x, y); };
const newId = () => 'p' + crypto.randomBytes(5).toString('hex');
const okId = (id) => id === 'main' || /^p[0-9a-f]{10}$/.test(id);

module.exports = function makeProfiles(root, now = Date.now) {
  const file = path.join(root, 'profiles.json');
  let cur = 'main', tries = 0, until = 0, d = load();

  function clean(x) {
    if (!x || typeof x !== 'object' || !Array.isArray(x.list)) return null;
    const list = x.list.filter((p) => p && okId(p.id) && typeof p.name === 'string').map((p) => ({ id: p.id, name: p.name, pic: PICS.includes(p.pic) ? p.pic : 'cat', hue: +p.hue || 305, salt: p.salt || '', hash: p.hash || '', hint: String(p.hint || '') }));
    return { seen: !!x.seen, ask: x.ask !== false, last: okId(x.last) ? x.last : '', anon: okId(x.anon) ? x.anon : 'main', list, doomed: (Array.isArray(x.doomed) ? x.doomed : []).filter(okId), ticket: x.ticket || null, reg: String(x.reg || '') };
  }
  function load() {
    for (const f of [file, file + '.bak']) try { const x = clean(JSON.parse(fs.readFileSync(f, 'utf8'))); if (x) return x; } catch {}
    // Список пропал, но папки целы: люди важнее красоты, поэтому показываем их хотя бы под номерами.
    let dirs = []; try { dirs = fs.readdirSync(path.join(root, 'profiles')).filter((n) => okId(n) && n !== 'main'); } catch {}
    const blank = { seen: false, ask: true, last: '', anon: 'main', list: [], doomed: [], ticket: null, reg: '' };
    if (dirs.length) { blank.seen = true; blank.list = ['main', ...dirs].map((id, i) => ({ id, name: `Профиль ${i + 1}`, pic: PICS[i % PICS.length], hue: HUES[i % HUES.length], salt: '', hash: '', hint: '' })); }
    return blank;
  }
  function save() {
    fs.mkdirSync(root, { recursive: true });
    try { fs.copyFileSync(file, file + '.bak'); } catch {}
    fs.writeFileSync(file + '.tmp', JSON.stringify(d, null, 1)); fs.renameSync(file + '.tmp', file);
  }
  const dir = (id) => (id === 'main' ? root : path.join(root, 'profiles', id));
  const find = (id) => d.list.find((p) => p.id === id);
  const view = (p) => p && { id: p.id, name: p.name, pic: p.pic, hue: p.hue, locked: !!p.hash };

  /** Стереть папки удалённых профилей. Это можно только до запуска, пока файлы никем не заняты. */
  function sweep() {
    if (!d.doomed.length) return;
    const opt = { recursive: true, force: true, maxRetries: 8, retryDelay: 150 };
    d.doomed = d.doomed.filter((id) => {
      try {
        if (id !== 'main') fs.rmSync(dir(id), opt);
        else for (const n of fs.readdirSync(root)) if (!/^(profiles|profiles\.json.*)$/.test(n)) fs.rmSync(path.join(root, n), opt);
        return false;
      } catch { return true; }
    });
    save();
  }
  /** Решить, чья папка открывается и что показать перед окном: welcome, pick или ничего. */
  function boot(args = []) {
    sweep();
    const t = args.find((a) => a.startsWith('--ticket='))?.slice(9), k = d.ticket;
    if (t && k) {
      d.ticket = null; const ok = k.till > now() && same(crypto.createHash('sha256').update(t).digest('hex'), k.hash) && find(k.id);
      if (ok) d.last = k.id; save(); if (ok) { cur = k.id; return { id: cur, dir: dir(cur), need: '' }; }
    }
    if (!d.list.length) { cur = d.anon; return { id: cur, dir: dir(cur), need: d.seen ? '' : 'welcome' }; }
    cur = find(d.last) ? d.last : d.list[0].id;
    return { id: cur, dir: dir(cur), need: args.includes('--pick') || find(cur).hash || (d.list.length > 1 && d.ask) ? 'pick' : '' };
  }

  function look(o, id) {
    const name = String(o.name || '').trim().slice(0, LIMIT.name);
    if (!name) return { error: 'Напишите имя' };
    if (d.list.some((p) => p.id !== id && p.name.toLowerCase() === name.toLowerCase())) return { error: 'Такое имя уже занято' };
    return { name, pic: PICS.includes(o.pic) ? o.pic : 'cat', hue: HUES.includes(+o.hue) ? +o.hue : 305 };
  }
  function secret(pass, hint) {
    pass = String(pass || ''); if (!pass) return { salt: '', hash: '', hint: '' };
    if (pass.length < 4) return { error: 'Пароль короче 4 знаков' };
    if (pass.length > LIMIT.pass) return { error: 'Пароль слишком длинный' };
    hint = String(hint || '').trim().slice(0, LIMIT.hint);
    if (hint.toLowerCase().includes(pass.toLowerCase())) return { error: 'Подсказка не должна содержать сам пароль' };
    const salt = crypto.randomBytes(16).toString('hex'); return { salt, hash: hash(pass, salt), hint };
  }
  /** Проверка пароля. После пяти промахов подряд приходится ждать. */
  function check(id, pass) {
    const p = find(id); if (!p) return { error: 'Такого профиля нет' };
    if (!p.hash) return { ok: true };
    const left = Math.ceil((until - now()) / 1000); if (left > 0) return { error: `Слишком много попыток. Подождите ${left} с`, hint: p.hint };
    if (pass && same(hash(pass, p.salt), p.hash)) { tries = 0; return { ok: true }; }
    if (++tries >= 5) { until = now() + 30000; tries = 3; }
    return { error: pass ? 'Пароль не подошёл' : 'Введите пароль', hint: pass ? p.hint : '' };
  }

  return {
    PICS, HUES, boot, check, dir,
    state: () => ({ id: cur, me: view(find(cur)) || null, list: d.list.map(view), ask: d.ask, pics: PICS, hues: HUES }),
    skip() { d.seen = true; save(); },
    enter(id) { if (!find(id)) return; d.last = id; d.seen = true; save(); },
    /** Регистрация. Пока профилей нет, имя получают нынешние данные; дальше каждый новый профиль начинается с чистой папки. */
    create(o) {
      const a = look(o); if (a.error) return a; const s = secret(o.pass, o.hint); if (s.error) return s;
      const first = !d.list.length && !o.fresh;
      // Гость заводит второй профиль: его собственные данные тоже должны остаться в списке.
      if (!d.list.length && o.fresh) d.list.push({ id: cur, name: a.name === 'Основной' ? 'Первый' : 'Основной', pic: 'cat', hue: 305, salt: '', hash: '', hint: '' });
      const id = first ? cur : newId(); d.list.push({ id, ...a, ...s }); d.seen = true; if (first) d.last = id;
      // Питомец в новом профиле такой же, как на портрете.
      if (!first) { fs.mkdirSync(dir(id), { recursive: true }); fs.writeFileSync(path.join(dir(id), 'settings.json'), JSON.stringify({ ver: 3, pet: { kind: a.pic } })); }
      save(); return { id };
    },
    edit(o) { const p = find(cur); if (!p) return { error: 'Сначала создайте профиль' }; const a = look(o, cur); if (a.error) return a; Object.assign(p, a); save(); return {}; },
    password(old, pass, hint) { const p = find(cur); if (!p) return { error: 'Сначала создайте профиль' }; const c = check(cur, old); if (!c.ok) return c; const s = secret(pass, hint); if (s.error) return s; Object.assign(p, s); save(); return {}; },
    ask(v) { d.ask = !!v; save(); },
    /** Удаление: из списка сразу, с диска при следующем запуске. */
    remove(id) {
      if (!find(id)) return { error: 'Такого профиля нет' };
      d.list = d.list.filter((p) => p.id !== id); d.doomed.push(id);
      if (!d.list.length) { d.seen = false; d.anon = newId(); } if (d.last === id) d.last = d.list[0]?.id || '';
      save(); return { self: id === cur };
    },
    /** Одноразовый пропуск на перезапуск: пароль уже проверен, второй раз его не спрашиваем. */
    ticket(id) { const t = crypto.randomBytes(18).toString('hex'); d.ticket = { id, hash: crypto.createHash('sha256').update(t).digest('hex'), till: now() + 60000 }; save(); return '--ticket=' + t; },
    get reg() { return d.reg; }, set reg(v) { d.reg = v; save(); },
  };
};
