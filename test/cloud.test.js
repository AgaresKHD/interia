const test = require('node:test');
const assert = require('node:assert');
const Module = require('module');
const fs = require('fs'), os = require('os'), path = require('path');
const M = require('../src/main/sync-merge');

/* ---------- Чистое слияние ---------- */
test('настройки: побеждает та сторона, что изменила', () => {
  const base = { 'design.hue': 305, 'design.radius': 12, a: 1 };
  assert.deepEqual(M.mergeSettings(base, { 'design.hue': 10, 'design.radius': 12, a: 1 }, { 'design.hue': 305, 'design.radius': 4, a: 1, future: 7 }), { 'design.hue': 10, 'design.radius': 4, a: 1, future: 7 });
  assert.deepEqual(M.mergeSettings(null, { a: 1, b: 2 }, { a: 5 }), { a: 5, b: 2 }); // первый вход: облако важнее
  assert.deepEqual(M.mergeSettings(null, { a: 1 }, undefined), { a: 1 });
});
test('закладки: добавления складываются, удаления не воскресают', () => {
  const b = (n, time = 1) => ({ url: 'https://' + n + '/', title: n, time }), urls = (l) => l.map((x) => new URL(x.url).host);
  assert.deepEqual(urls(M.mergeBookmarks(null, [b('a')], [b('c', 5)])).sort(), ['a', 'c']);
  const base = ['https://a/', 'https://b/', 'https://c/'];
  assert.deepEqual(urls(M.mergeBookmarks(base, [b('a'), b('c'), b('new', 9)], [b('a'), b('b'), b('far', 10)])), ['far', 'a', 'new']); // b удалили здесь, c там
  assert.equal(M.mergeBookmarks(null, [], [{ url: 'javascript:alert(1)', title: 'x' }]).length, 0);
});

/* ---------- Два компьютера и одно облако ---------- */
function computer(config) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'interia-')), load = Module._load, f = require.resolve('../src/main/store');
  Module._load = (r, ...a) => (r === 'electron' ? { app: { getPath: () => dir } } : load(r, ...a)); delete require.cache[f]; const store = require(f); delete require.cache[f]; Module._load = load;
  const safeStorage = { encryptStringAsync: async (s) => Buffer.from('x' + s), decryptStringAsync: async (b) => ({ result: String(b).slice(1) }) };
  const pc = { store, dir, changes: 0, boot() { pc.cloud?.stop(); pc.cloud = require('../src/main/cloud')({ store, safeStorage, fetch, config, set: (p, v) => { store.setSetting(p, v); pc.cloud.touch(); }, bookmarksChanged: () => store.save('bookmarks'), changed: () => pc.changes++ }); return pc.cloud; } };
  pc.boot(); return pc;
}
async function server() {
  const users = [], rows = new Map(), log = []; let n = 0, confirm = false, tokens = new Map(), before = null;
  const give = (u) => { const a = 'a' + ++n, r = 'r' + n; tokens.set(a, u); tokens.set(r, u); return { access_token: a, refresh_token: r, expires_in: 3600, user: { id: u.id, email: u.email } }; };
  const srv = require('http').createServer(async (q, s) => {
    let b = ''; for await (const c of q) b += c; b = b ? JSON.parse(b) : {}; const u = new URL(q.url, 'http://x'), p = u.pathname, end = (c, j) => { s.statusCode = c; s.end(j === undefined ? '' : JSON.stringify(j)); };
    log.push(q.method + ' ' + p); if (q.headers.apikey !== 'k'.repeat(24)) return end(401, { message: 'Invalid API key' });
    const me = tokens.get((q.headers.authorization || '').slice(7));
    if (p === '/auth/v1/settings') return end(200, {});
    if (p === '/auth/v1/signup') { if (users.some((x) => x.email === b.email)) return end(422, { error_code: 'user_already_exists' }); const x = { id: 'u' + users.length, ...b }; users.push(x); return end(200, confirm ? { id: x.id, email: x.email, identities: [1] } : give(x)); }
    if (p === '/auth/v1/token') { if (u.searchParams.get('grant_type') === 'password') { const x = users.find((y) => y.email === b.email && y.password === b.password); return x ? end(200, give(x)) : end(400, { error_code: 'invalid_credentials' }); } const x = tokens.get(b.refresh_token); tokens.delete(b.refresh_token); return x ? end(200, give(x)) : end(400, { error_code: 'refresh_token_not_found' }); }
    if (!me) return end(401, { code: 'PGRST301' });
    if (p === '/auth/v1/user') { me.password = b.password; return end(200, {}); } if (p === '/auth/v1/logout') return end(204);
    if (p === '/rest/v1/rpc/interia_forget') { rows.delete(me.id); users.splice(users.indexOf(me), 1); for (const [k, v] of tokens) if (v === me) tokens.delete(k); return end(204); }
    if (before && q.method !== 'GET') { const f = before; before = null; f(rows.get(me.id)); }
    const row = rows.get(me.id);
    if (q.method === 'GET') return end(200, row ? [{ data: row.data, rev: row.rev }] : []);
    if (q.method === 'POST') { if (row) return end(409, { code: '23505' }); rows.set(me.id, b); return end(201, [{ rev: b.rev }]); }
    if (!row || 'eq.' + row.rev !== u.searchParams.get('rev')) return end(200, []); Object.assign(row, b); return end(200, [{ rev: b.rev }]);
  });
  await new Promise((r) => srv.listen(0, r)); const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'interia-')), 'cloud.json'); fs.writeFileSync(file, JSON.stringify({ url: 'http://localhost:' + srv.address().port, key: 'k'.repeat(24) }));
  return { file, rows, users, log, tokens, close: () => srv.close(), set confirm(v) { confirm = v; }, set before(f) { before = f; } };
}
const mark = (pc, ...n) => pc.store.read('bookmarks', []).unshift(...n.map((x) => ({ url: `https://${x}/`, title: x, time: Date.now(), favicon: '' })));
const marks = (pc) => pc.store.read('bookmarks', []).map((b) => b.title).sort().join();

test('два компьютера: вход, обмен, удаление, одновременная запись, выход', async (t) => {
  const s = await server(), a = computer(s.file), b = computer(s.file); t.after(() => { a.cloud.stop(); b.cloud.stop(); s.close(); });
  await a.cloud.start(); assert.equal(s.log.length, 0, 'без входа запросов нет');
  assert.match((await a.cloud.signIn('кто', '12345678')).error, /почту/); assert.match((await a.cloud.signUp('me@x.ru', '123')).error, /8/); assert.equal(s.log.length, 0);
  assert.equal((await a.cloud.signIn('me@x.ru', 'password1')).error, 'Неверная почта или пароль');
  mark(a, 'one', 'two'); a.store.setSetting('design.hue', 140); a.store.setSetting('pet.kind', 'dragon'); a.store.setSetting('pet.out', false);
  assert.ok((await a.cloud.signUp('me@x.ru', 'password1')).ok); await a.cloud.sync(); assert.equal(a.cloud.state().email, 'me@x.ru');
  assert.match((await b.cloud.signUp('me@x.ru', 'password2')).error, /уже есть/);
  mark(b, 'three'); assert.ok((await b.cloud.signIn('me@x.ru', 'password1')).ok); await b.cloud.sync();
  assert.equal(marks(b), 'one,three,two'); const sb = b.store.getSettings(); assert.equal(sb.design.hue, 140); assert.equal(sb.pet.kind, 'dragon'); assert.equal(sb.pet.out, true, 'гуляет ли питомец, у каждого своё');
  // Разные настройки меняют на разных компьютерах, закладку удаляют.
  a.store.setSetting('design.radius', 3); b.store.setSetting('general.engine', 'yandex'); const l = b.store.read('bookmarks', []); l.splice(l.findIndex((x) => x.title === 'one'), 1);
  await b.cloud.sync(); await a.cloud.sync(); await b.cloud.sync();
  for (const pc of [a, b]) { assert.equal(marks(pc), 'three,two'); assert.equal(pc.store.getSettings().design.radius, 3); assert.equal(pc.store.getSettings().general.engine, 'yandex'); }
  const w = s.log.filter((x) => /PATCH|POST \/rest/.test(x)).length; await a.cloud.sync(); await b.cloud.sync(); assert.equal(s.log.filter((x) => /PATCH|POST \/rest/.test(x)).length, w, 'без изменений ничего не пишется');
  // Между чтением и записью облако изменил кто-то третий.
  mark(a, 'four'); s.before = (row) => { row.rev++; row.data.bookmarks.unshift({ url: 'https://five/', title: 'five', time: 1 }); }; await a.cloud.sync(); assert.equal(a.cloud.state().error, ''); assert.equal(marks(a), 'five,four,three,two');
  assert.doesNotMatch(JSON.stringify([...s.rows.values()]), /password1|perms/);
  // Вход переживает перезапуск, а просроченный пропуск продлевается сам.
  const f = path.join(a.dir, 'cloud.dat'), saved = JSON.parse(String(fs.readFileSync(f)).slice(1)); saved.until = 0; fs.writeFileSync(f, 'x' + JSON.stringify(saved)); a.boot(); await a.cloud.start(); await a.cloud.sync(); assert.equal(a.cloud.state().error, ''); assert.ok(s.log.at(-1).startsWith('GET'));
  // Закладки выключены: в облаке они остаются.
  a.store.setSetting('account.bookmarks', false); a.store.read('bookmarks', []).length = 0; await a.cloud.sync(); await b.cloud.sync(); assert.equal(marks(b), 'five,four,three,two');
  // Файл закладок пропал: это не удаление, они возвращаются.
  const b2 = b.store.read('bookmarks', []); b2.length = 0; b.store.found('bookmarks'); const real = b.store.lost; b.store.lost = (n) => n === 'bookmarks'; await b.cloud.sync(); b.store.lost = real; assert.equal(marks(b), 'five,four,three,two');
  assert.ok((await b.cloud.password('newpass99')).ok); assert.ok((await b.cloud.signOut()).ok); assert.equal(b.cloud.state().email, ''); await new Promise((r) => setTimeout(r, 30)); assert.ok(!fs.existsSync(path.join(b.dir, 'cloud.dat'))); assert.equal(marks(b), 'five,four,three,two');
  assert.ok((await b.cloud.signIn('me@x.ru', 'newpass99')).ok); assert.ok((await b.cloud.forget()).ok); assert.equal(s.rows.size, 0); assert.equal(s.users.length, 0);
  // Аккаунт удалён на другом компьютере: этот выходит, а не падает.
  await a.cloud.sync(); s.tokens.clear(); await a.cloud.sync(); assert.ok(a.cloud.state().error);
});
test('подключение своего облака: секретный ключ не принимается', async (t) => {
  const s = await server(), none = path.join(os.tmpdir(), 'нет.json'), c = computer(none); t.after(() => { c.cloud.stop(); s.close(); }); const url = JSON.parse(fs.readFileSync(s.file)).url;
  assert.equal(c.cloud.state().ready, false); assert.match((await c.cloud.connect('ерунда', 'k')).error, /supabase\.co/); assert.match((await c.cloud.connect(url, 'sb_secret_1234567890123456')).error, /секретный/);
  const jwt = 'x.' + Buffer.from('{"role":"service_role"}').toString('base64url') + '.yyyyyyyyyyyy'; assert.match((await c.cloud.connect(url, jwt)).error, /секретный/);
  assert.match((await c.cloud.connect(url, 'z'.repeat(24))).error, /Ключ/); assert.equal(c.cloud.state().ready, false); assert.ok((await c.cloud.connect(url + '/rest/v1/', 'k'.repeat(24))).ok); assert.equal(c.cloud.state().ready, true); assert.equal(c.cloud.state().url, url);
  s.confirm = true; assert.match((await c.cloud.signUp('q@x.ru', 'password1')).note, /письмо/); assert.equal(c.cloud.state().email, '');
});
