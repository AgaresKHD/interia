// Аккаунт Interia: вход по почте и обмен закладками и настройками между компьютерами. Облако — проект Supabase владельца сборки.
// Без входа отсюда не уходит ни одного запроса. Пароли сайтов, история и куки в облако не попадают.
const fs = require('fs');
const path = require('path');
const M = require('./sync-merge');

const TEXT = {
  invalid_credentials: 'Неверная почта или пароль', user_already_exists: 'Аккаунт с такой почтой уже есть. Нажмите «Войти»', email_exists: 'Аккаунт с такой почтой уже есть. Нажмите «Войти»',
  email_not_confirmed: 'Почта не подтверждена. Откройте ссылку из письма, потом войдите', weak_password: 'Пароль слишком простой. Возьмите длиннее, с цифрами', same_password: 'Это прежний пароль, придумайте новый',
  over_email_send_rate_limit: 'Облако временно не отправляет письма. Попробуйте через час', over_request_rate_limit: 'Слишком много попыток. Подождите пару минут', signup_disabled: 'Регистрация в этом облаке закрыта', email_provider_disabled: 'В облаке выключен вход по почте',
  email_address_invalid: 'Такая почта не подходит', validation_failed: 'Проверьте почту и пароль', email_address_not_authorized: 'Облако не может отправить письмо на эту почту. Выключите подтверждение почты в Supabase', reauthentication_needed: 'Для смены пароля выйдите и войдите заново',
};
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

module.exports = function makeCloud(ctx) {
  const { store, safeStorage, fetch } = ctx, A = () => store.getSettings().account, file = path.join(store.dir(), 'cloud.dat');
  let session = null, status = 'idle', error = '', timer, every, running = null, again = false, quiet = false, dead = false, writing = Promise.resolve();
  const memo = () => store.read('cloud', {}); // { uid, at, settings, bookmarks }: итог прошлого обмена
  let built = { url: '', key: '' }; try { built = JSON.parse(fs.readFileSync(ctx.config, 'utf8')); } catch {}
  const conf = () => (built.url && built.key ? built : { url: A().url, key: A().key });
  const ready = () => { const c = conf(); return !!(c.url && c.key); };
  const say = () => { if (!dead) ctx.changed(); };
  const state = () => ({ ready: ready(), builtin: !!(built.url && built.key), url: A().url, email: session?.email || '', status, error, at: memo().at || 0 });

  /* ---------- Запросы ---------- */
  async function call(p, { method = 'GET', body, auth = true, headers = {} } = {}) {
    const c = conf(); let r;
    try { r = await fetch(c.url.replace(/\/+$/, '') + p, { method, signal: AbortSignal.timeout(20000), credentials: 'omit', cache: 'no-store', headers: { apikey: c.key, 'Content-Type': 'application/json', ...(auth && session ? { Authorization: 'Bearer ' + session.access } : {}), ...headers }, body: body === undefined ? undefined : JSON.stringify(body) }); }
    catch { throw Object.assign(new Error('Облако не отвечает. Проверьте интернет'), { net: true }); }
    const text = await r.text(); let j = null; try { j = text ? JSON.parse(text) : null; } catch {}
    if (r.ok) return j;
    const code = j?.error_code || j?.code || j?.error;
    const msg = TEXT[code] || (r.status === 429 ? TEXT.over_request_rate_limit : r.status >= 500 ? 'Облако временно не работает' : code === '42P01' || code === 'PGRST205' || code === 'PGRST202' ? 'В облаке нет таблицы Interia. Выполните файл cloud/supabase.sql' : code === '42501' ? 'Облако не пускает к таблице. Выполните файл cloud/supabase.sql ещё раз' : r.status === 401 && !auth ? 'Ключ облака не подходит' : `Облако ответило ошибкой ${r.status}`);
    throw Object.assign(new Error(msg), { status: r.status, code });
  }

  /* ---------- Вход ---------- */
  function keep() {
    const s = session, job = async () => {
      if (!s) return fs.rmSync(file, { force: true });
      const buf = await safeStorage.encryptStringAsync(JSON.stringify(s)); fs.mkdirSync(store.dir(), { recursive: true }); fs.writeFileSync(file + '.tmp', buf, { mode: 0o600 }); fs.renameSync(file + '.tmp', file);
    };
    return (writing = writing.then(job, job).catch((e) => console.error('Вход не сохранился:', e.message)));
  }
  function enter(j) {
    session = { access: j.access_token, refresh: j.refresh_token, until: Date.now() + (j.expires_in || 3600) * 1000, uid: j.user?.id || session?.uid, email: j.user?.email || session?.email || '' };
    if (memo().uid !== session.uid) { for (const k in memo()) delete memo()[k]; memo().uid = session.uid; store.save('cloud'); }
    return keep();
  }
  function leave(why = '') { session = null; status = 'idle'; error = why; clearTimeout(timer); for (const k in memo()) delete memo()[k]; store.save('cloud'); say(); return keep(); }
  let renewing = null;
  function fresh() {
    if (!session) throw new Error('Нужно войти');
    if (session.until - Date.now() > 60000) return;
    return (renewing ??= (async () => {
      try { await enter(await call('/auth/v1/token?grant_type=refresh_token', { method: 'POST', body: { refresh_token: session.refresh }, auth: false })); }
      catch (e) { if (e.status === 400 || e.status === 401 || e.status === 403) { await leave('Вход устарел, войдите ещё раз'); e.out = true; } throw e; }
    })().finally(() => { renewing = null; }));
  }
  const pair = (email, pass) => { email = String(email || '').trim(); pass = String(pass || ''); if (!/^\S+@\S+\.\S+$/.test(email)) throw new Error('Проверьте почту'); if (pass.length < 8) throw new Error('В пароле должно быть не меньше 8 знаков'); return { email, password: pass }; };
  const safe = (f) => async (...a) => { try { return { ok: true, ...(await f(...a)) }; } catch (e) { return { error: e.message }; } };

  const api = {
    signIn: safe(async (email, pass) => { await enter(await call('/auth/v1/token?grant_type=password', { method: 'POST', body: pair(email, pass), auth: false })); error = ''; say(); sync(); }),
    signUp: safe(async (email, pass) => {
      const j = await call('/auth/v1/signup', { method: 'POST', body: pair(email, pass), auth: false });
      if (j?.access_token) { await enter(j); error = ''; say(); sync(); return {}; }
      if (Array.isArray((j?.user || j)?.identities) && !(j.user || j).identities.length) throw new Error(TEXT.user_already_exists);
      return { note: 'Мы отправили письмо. Откройте ссылку из него, потом нажмите «Войти»' };
    }),
    signOut: safe(async () => { try { await fresh(); await call('/auth/v1/logout?scope=local', { method: 'POST' }); } catch {} await leave(); }),
    password: safe(async (pass) => { if (String(pass || '').length < 8) throw new Error('В пароле должно быть не меньше 8 знаков'); await fresh(); await call('/auth/v1/user', { method: 'PUT', body: { password: String(pass) } }); return { note: 'Пароль изменён' }; }),
    forget: safe(async () => { await fresh(); await call('/rest/v1/rpc/interia_forget', { method: 'POST', body: {} }); await leave(); return { note: 'Аккаунт и данные в облаке удалены. На этом компьютере всё осталось' }; }),
    connect: safe(async (url, key) => {
      let u; try { u = new URL(String(url).trim()); } catch { throw new Error('Адрес проекта выглядит так: https://….supabase.co'); }
      key = String(key).trim(); if (u.protocol !== 'https:' && u.hostname !== 'localhost') throw new Error('Адрес должен начинаться с https://');
      let role = ''; try { role = JSON.parse(Buffer.from(key.split('.')[1], 'base64url')).role; } catch {}
      if (/^sb_secret_/.test(key) || role === 'service_role') throw new Error('Это секретный ключ, его нельзя никому показывать. Нужен publishable');
      if (key.length < 20) throw new Error('Вставьте ключ publishable целиком');
      const was = { ...A() }; store.setSetting('account.url', u.origin); store.setSetting('account.key', key);
      try { await call('/auth/v1/settings', { auth: false }); } catch (e) { store.setSetting('account.url', was.url); store.setSetting('account.key', was.key); throw e; } say();
    }),
    disconnect: safe(async () => { if (session) await leave(); store.setSetting('account.url', ''); store.setSetting('account.key', ''); say(); }),
    sync: safe(async () => { await sync(); if (error) throw new Error(error); }),
  };

  /* ---------- Обмен ---------- */
  const mySettings = () => M.flat(store.DEFAULTS, store.getSettings()), myBookmarks = () => store.read('bookmarks', []);
  async function round() {
    await fresh(); const uid = session.uid, me = 'user_id=eq.' + encodeURIComponent(uid);
    for (let i = 0; i < 5; i++) {
      const rows = await call(`/rest/v1/interia_sync?select=data,rev&${me}`), row = rows?.[0], far = row?.data || {}, was = memo(), use = A();
      const s0 = mySettings(), b0 = [...myBookmarks()];
      const data = { ...far, v: 1 }; // если свой файл пропал или испортился, пустоту за удаление не считаем
      if (use.settings) data.settings = M.mergeSettings(store.lost('settings') ? null : was.settings, s0, far.settings);
      if (use.bookmarks) data.bookmarks = M.mergeBookmarks(store.lost('bookmarks') ? null : was.bookmarks, b0, far.bookmarks);
      if (!row || !M.eq(sorted(data), sorted(far))) {
        let done; const body = { data, rev: (row?.rev || 0) + 1, updated_at: new Date().toISOString() }, headers = { Prefer: 'return=representation' };
        // Пока мы сливали, другой компьютер мог записать своё: тогда читаем и сливаем заново.
        if (row) done = await call(`/rest/v1/interia_sync?select=rev&${me}&rev=eq.${row.rev}`, { method: 'PATCH', body, headers });
        else try { done = await call('/rest/v1/interia_sync?select=rev', { method: 'POST', body: { user_id: uid, ...body }, headers }); } catch (e) { if (e.status !== 409) throw e; }
        if (!done?.length) { await wait(300 + Math.random() * 700); continue; }
      }
      if (session?.uid !== uid) return;
      // Что человек успел изменить за время запроса, не затираем: оно уйдёт следующим обменом.
      quiet = true;
      try {
        if (use.settings) { const now = mySettings(); for (const k in data.settings) if (!M.eq(data.settings[k], s0[k]) && M.eq(now[k], s0[k])) ctx.set(k, data.settings[k]); }
        if (use.bookmarks) {
          const l = myBookmarks(), before = new Set(b0.map((b) => b.url)), now = new Map(l.map((b) => [b.url, b]));
          const next = [...l.filter((b) => !before.has(b.url)), ...data.bookmarks.filter((b) => now.has(b.url) || !before.has(b.url)).map((b) => now.get(b.url) || { favicon: '', ...b })];
          if (next.length !== l.length || next.some((b, n) => b.url !== l[n].url)) { l.splice(0, l.length, ...next); ctx.bookmarksChanged(); }
        }
      } finally { quiet = false; }
      Object.assign(was, { uid, at: Date.now(), settings: use.settings ? data.settings : null, bookmarks: use.bookmarks ? data.bookmarks.map((b) => b.url) : null }); store.save('cloud'); if (use.settings) store.found('settings'); if (use.bookmarks) store.found('bookmarks'); return;
    }
    throw new Error('Другой компьютер пишет в облако одновременно. Попробуем позже');
  }
  // Postgres хранит ключи в своём порядке, поэтому сравниваем с отсортированными.
  const sorted = (x) => (Array.isArray(x) ? x.map(sorted) : x && typeof x === 'object' ? Object.fromEntries(Object.keys(x).sort().map((k) => [k, sorted(x[k])])) : x);
  function sync() {
    if (dead || !session || !ready()) return Promise.resolve();
    if (running) { again = true; return running; }
    clearTimeout(timer); status = 'busy'; say();
    return (running = round().then(() => { status = 'idle'; error = ''; }, (e) => { status = 'idle'; if (session || !e.out) error = e.message; }).finally(() => { running = null; say(); if (again) { again = false; touch(1500); } }));
  }
  /** Здесь что-то изменили: отправить, когда человек закончит. */
  function touch(ms = 4000) { if (dead || quiet || !session) return; clearTimeout(timer); timer = setTimeout(sync, ms); }
  async function start() {
    every = setInterval(sync, 10 * 60000); every.unref?.();
    let raw; try { raw = fs.readFileSync(file); } catch { return; }
    try { const s = JSON.parse((await safeStorage.decryptStringAsync(raw)).result); if (s?.refresh && s.uid) session = s; } catch { error = 'Вход не прочитался, войдите ещё раз'; }
    say(); if (session) timer = setTimeout(sync, 4000);
  }
  function stop() { dead = true; clearTimeout(timer); clearInterval(every); }
  return { ...api, state, start, stop, touch, run: sync };
};
