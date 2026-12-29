// Сервис VPN: хранение подписки в зашифрованном виде, выбор сервера,
// запуск ядра Xray и направление трафика браузера через его SOCKS-порт.
// Ссылка-подписка не пишется в открытом виде ни в настройки, ни в журнал.
const path = require('path');
const { safeStorage, session } = require('electron');
const vpn = require('./vpn');

let core = null;
let active = null; // { name, port }

function binPath() {
  const { app } = require('electron');
  const exe = process.platform === 'win32' ? 'xray.exe' : 'xray';
  const dir = process.platform === 'win32' ? 'win' : 'linux';
  return app.isPackaged
    ? path.join(process.resourcesPath, dir, exe)
    : path.join(__dirname, '..', 'vendor', 'xray', dir, exe);
}

function coreOf() { return core || (core = new vpn.Xray(binPath())); }

// Подписка хранится шифрованной средствами ОС (safeStorage). Без шифрования не сохраняем.
function seal(text) {
  if (!safeStorage.isEncryptionAvailable()) throw new Error('Шифрование недоступно в этой системе: подписку не сохранить');
  return safeStorage.encryptString(text).toString('base64');
}
function unseal(blob) {
  if (!blob) return '';
  try { return safeStorage.decryptString(Buffer.from(blob, 'base64')); } catch { return ''; }
}

function servers(text) { return text ? vpn.parseSubscription(text) : []; }

function setProxy(port) {
  const cfg = port ? { mode: 'fixed_servers', proxyRules: `socks5://127.0.0.1:${port}`, proxyBypassRules: '<-loopback>' } : { mode: 'direct' };
  for (const ses of [session.defaultSession, session.fromPartition('persist:interia-private')]) {
    ses.setProxy(cfg).catch(() => {});
  }
}

// deps: { S, set } — чтение и запись настроек (как в blocker.init)
function init({ S, set }) {
  const read = () => S().vpn || {};
  const list = () => servers(unseal(read().sub));

  return {
    state() {
      const v = read();
      const items = list();
      return {
        on: !!active,
        hasSub: !!v.sub,
        pick: Math.min(v.pick || 0, Math.max(items.length - 1, 0)),
        servers: items.map((s, i) => ({ i, name: s.name, protocol: s.protocol })),
        active: active ? active.name : '',
        error: '',
      };
    },
    setSub(text) {
      const t = String(text || '').trim();
      if (!t) { set('vpn.sub', ''); set('vpn.pick', 0); return this.state(); }
      const items = servers(t);
      if (!items.length) return { ...this.state(), error: 'В ссылке не найдено ни одного сервера' };
      set('vpn.sub', seal(t));
      set('vpn.pick', 0);
      return this.state();
    },
    pick(i) { set('vpn.pick', Number(i) || 0); return this.state(); },
    async connect() {
      const items = list();
      const s = items[read().pick || 0];
      if (!s) return { ...this.state(), error: 'Сначала добавьте ссылку-подписку' };
      try {
        const port = await coreOf().start(s.outbound);
        active = { name: s.name, port };
        setProxy(port);
        set('vpn.on', true);
        return this.state();
      } catch (e) {
        active = null; setProxy(0);
        return { ...this.state(), error: 'Не удалось подключиться: ' + e.message };
      }
    },
    async disconnect() {
      setProxy(0);
      await coreOf().stop();
      active = null;
      set('vpn.on', false);
      return this.state();
    },
    async stop() { setProxy(0); await coreOf().stop(); active = null; },
  };
}

module.exports = { init, binPath };
