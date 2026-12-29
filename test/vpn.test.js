const test = require('node:test');
const assert = require('node:assert/strict');
const vpn = require('../src/main/vpn');

const U = '11111111-2222-3333-4444-555555555555';
test('подписка в base64 разбирается построчно', () => {
  const links = [`vless://${U}@example.com:443?encryption=none&type=ws&path=%2Fws&security=tls&sni=example.com#Тест`, `trojan://pass@example.org:443#T2`];
  const s = vpn.parseSubscription(Buffer.from(links.join('\n')).toString('base64'));
  assert.equal(s.length, 2);
  assert.equal(s[0].outbound.protocol, 'vless');
  assert.equal(s[0].outbound.settings.id, U);
  assert.equal(s[0].outbound.settings.address, 'example.com');
  assert.equal(s[1].outbound.protocol, 'trojan');
});
test('VMess разбирается из base64-JSON', () => {
  const j = Buffer.from(JSON.stringify({ v: '2', ps: 'vm', add: 'example.com', port: '443', id: U, aid: '0', net: 'tcp', tls: 'tls' })).toString('base64');
  const s = vpn.parseLink('vmess://' + j);
  assert.equal(s.outbound.protocol, 'vmess');
  assert.equal(s.outbound.settings.port, 443);
});
test('битые ссылки не падают и отбрасываются', () => {
  assert.deepEqual(vpn.parseSubscription('мусор\nhttps://example.com'), []);
});
test('конфиг ядра: socks на 127.0.0.1 и маршрут через proxy', () => {
  const c = vpn.configFor({ protocol: 'trojan', settings: {} }, 1080);
  assert.equal(c.inbounds[0].listen, '127.0.0.1');
  assert.equal(c.inbounds[0].port, 1080);
  assert.equal(c.routing.rules[0].outboundTag, 'proxy');
});
