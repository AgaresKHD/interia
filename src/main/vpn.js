// VPN по ссылке-подписке. Разбор ссылок (VLESS, VMess, Trojan, Shadowsocks),
// сборка конфигурации для ядра Xray (MPL-2.0) и запуск ядра как локального SOCKS-прокси.
// Конфигурация уходит в ядро через stdin: ключи не пишутся на диск.
const { spawn } = require('child_process');
const net = require('net');

const PROTOCOLS = /^(vless|vmess|trojan|ss):\/\//;

function b64(s) {
  const t = s.replace(/\s/g, '').replace(/-/g, '+').replace(/_/g, '/');
  return Buffer.from(t + '='.repeat((4 - (t.length % 4)) % 4), 'base64').toString('utf8');
}

// Подписка: либо набор ссылок построчно, либо base64 от него.
function parseSubscription(text) {
  let t = String(text || '').trim();
  if (!PROTOCOLS.test(t) && !t.includes('\n')) { try { t = b64(t); } catch {} }
  if (!/(vless|vmess|trojan|ss):\/\//.test(t)) {
    try { const d = b64(t); if (/(vless|vmess|trojan|ss):\/\//.test(d)) t = d; } catch {}
  }
  return t.split(/\r?\n/).map((s) => s.trim()).filter((s) => PROTOCOLS.test(s)).map(parseLink).filter(Boolean);
}

function parseLink(link) {
  try {
    const hash = link.indexOf('#');
    const name = hash >= 0 ? decodeURIComponent(link.slice(hash + 1)) : '';
    const body = hash >= 0 ? link.slice(0, hash) : link;
    const proto = body.slice(0, body.indexOf('://'));
    let out;
    if (proto === 'vmess') out = parseVmess(body.slice(8));
    else if (proto === 'ss') out = parseSS(body.slice(5));
    else out = parseUrl(proto, body);
    if (!out) return null;
    return { name: name || out.address, protocol: proto, outbound: out.outbound };
  } catch { return null; }
}

function parseUrl(proto, link) {
  const u = new URL(link);
  const q = Object.fromEntries(u.searchParams);
  const address = u.hostname.replace(/^\[|\]$/g, ''), port = Number(u.port);
  if (!address || !port) return null;
  const stream = streamOf(q, address);
  if (proto === 'vless') {
    return { address, outbound: { protocol: 'vless', settings: { address, port, id: decodeURIComponent(u.username), encryption: 'none', ...(q.flow ? { flow: q.flow } : {}) }, streamSettings: stream } };
  }
  if (proto === 'trojan') {
    return { address, outbound: { protocol: 'trojan', settings: { servers: [{ address, port, password: decodeURIComponent(u.username) }] }, streamSettings: stream } };
  }
  return null;
}

function parseVmess(b) {
  const j = JSON.parse(b64(b));
  const address = String(j.add || ''), port = Number(j.port);
  if (!address || !port || !j.id) return null;
  const q = { type: j.net, host: j.host, path: j.path, security: j.tls, sni: j.sni, alpn: j.alpn, fp: j.fp, serviceName: j.path };
  return { address, outbound: { protocol: 'vmess', settings: { address, port, id: String(j.id), security: j.scy || 'auto' }, streamSettings: streamOf(q, address) } };
}

function parseSS(rest) {
  let method, password, address, port;
  const at = rest.lastIndexOf('@');
  if (at >= 0) {
    const cred = rest.slice(0, at), hp = rest.slice(at + 1);
    const pair = cred.includes(':') ? cred : b64(cred);
    [method, password] = [pair.slice(0, pair.indexOf(':')), pair.slice(pair.indexOf(':') + 1)];
    const i = hp.lastIndexOf(':');
    address = hp.slice(0, i).replace(/^\[|\]$/g, ''); port = Number(hp.slice(i + 1).split('?')[0]);
  } else {
    const d = b64(rest); const at2 = d.lastIndexOf('@'), i = d.lastIndexOf(':');
    [method, password] = [d.slice(0, d.indexOf(':')), d.slice(d.indexOf(':') + 1, at2)];
    address = d.slice(at2 + 1, i); port = Number(d.slice(i + 1));
  }
  if (!method || !password || !address || !port) return null;
  return { address, outbound: { protocol: 'shadowsocks', settings: { servers: [{ address, port, method, password: decodeURIComponent(password) }] } } };
}

// Параметры ссылки → настройки транспорта и защиты Xray.
function streamOf(q, address) {
  const net_ = ({ tcp: 'tcp', ws: 'ws', grpc: 'grpc', h2: 'h2', http: 'h2' })[q.type || 'tcp'] || 'tcp';
  const s = { network: net_ };
  const sec = q.security || 'none';
  if (sec === 'tls') {
    s.security = 'tls';
    s.tlsSettings = { serverName: q.sni || q.host || address, ...(q.alpn ? { alpn: String(q.alpn).split(',') } : {}), ...(q.fp ? { fingerprint: q.fp } : {}), ...(q.allowInsecure === '1' || q.allowInsecure === 'true' ? { allowInsecure: true } : {}) };
  } else if (sec === 'reality') {
    s.security = 'reality';
    s.realitySettings = { serverName: q.sni || address, fingerprint: q.fp || 'chrome', publicKey: q.pbk || '', shortId: q.sid || '', spiderX: q.spx || '/' };
  }
  if (net_ === 'ws') s.wsSettings = { path: q.path || '/', ...(q.host ? { headers: { Host: q.host } } : {}) };
  if (net_ === 'grpc') s.grpcSettings = { serviceName: q.serviceName || q.path || '' };
  if (net_ === 'h2') s.httpSettings = { path: q.path || '/', ...(q.host ? { host: [q.host] } : {}) };
  return s;
}

// Полная конфигурация: локальный SOCKS на порту, всё через один выходной сервер.
function configFor(outbound, port) {
  return {
    log: { loglevel: 'warning' },
    inbounds: [{ tag: 'in', listen: '127.0.0.1', port, protocol: 'socks', settings: { auth: 'noauth', udp: false } }],
    outbounds: [{ tag: 'proxy', ...outbound }, { tag: 'direct', protocol: 'freedom' }],
    routing: { rules: [{ type: 'field', inboundTag: ['in'], outboundTag: 'proxy' }] },
  };
}

function freePort() {
  return new Promise((ok, bad) => { const s = net.createServer(); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => ok(p)); }); s.on('error', bad); });
}
function portOpen(port) {
  return new Promise((ok) => { const s = net.connect(port, '127.0.0.1'); s.once('connect', () => { s.destroy(); ok(true); }); s.once('error', () => ok(false)); });
}

class Xray {
  constructor(bin) { this.bin = bin; this.proc = null; this.port = 0; this.log = ''; }
  async start(outbound) {
    await this.stop();
    this.port = await freePort();
    this.log = '';
    const proc = spawn(this.bin, ['run', '-c', 'stdin:'], { windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'] });
    this.proc = proc;
    const keep = (d) => { this.log = (this.log + d).slice(-2000); };
    proc.stdout.on('data', keep); proc.stderr.on('data', keep);
    proc.on('exit', () => { if (this.proc === proc) { this.proc = null; this.port = 0; } });
    proc.stdin.end(JSON.stringify(configFor(outbound, this.port)));
    for (let i = 0; i < 40; i++) {
      if (!this.proc) break;
      if (await portOpen(this.port)) return this.port;
      await new Promise((r) => setTimeout(r, 150));
    }
    const err = this.log.trim().split('\n').pop() || 'ядро не запустилось';
    await this.stop();
    throw new Error(err);
  }
  async stop() {
    const p = this.proc; this.proc = null; this.port = 0;
    if (p && p.exitCode === null) { try { p.kill(); } catch {} }
  }
  get running() { return !!this.proc; }
}

module.exports = { parseSubscription, parseLink, configFor, Xray, freePort, portOpen };
