// Действия со страницей: режим чтения, снимок целиком, QR-код.
const fs = require('fs');
const path = require('path');
const vendor = (f) => fs.readFileSync(path.join(__dirname, '../vendor', f), 'utf8');
let lib;
// Разбор идёт в отдельном мире страницы: её собственные скрипты его не видят и не могут подменить.
async function article(wc) {
  lib = lib || vendor('readability.js');
  return wc.executeJavaScriptInIsolatedWorld(1901, [{ code: `(()=>{${lib};
    const d=document.cloneNode(true);d.querySelectorAll('interia-panel').forEach(x=>x.remove());
    const a=new Readability(d,{charThreshold:300}).parse();
    if(!a||!a.content||(a.textContent||'').trim().length<300)return null;
    return {title:a.title||document.title,byline:a.byline||'',site:a.siteName||location.hostname,lang:a.lang||document.documentElement.lang||'',dir:a.dir||'',html:a.content,words:a.textContent.trim().split(/\\s+/).length}})()` }]);
}
// Снимок всей страницы через протокол отладки: Chromium рисует и то, что не помещается на экран.
const MAX = 16000;
async function fullShot(wc) {
  const d = wc.debugger, own = !d.isAttached();
  if (own) d.attach('1.3');
  try {
    const m = await d.sendCommand('Page.getLayoutMetrics'), s = m.cssContentSize;
    const height = Math.min(MAX, Math.ceil(s.height)), r = await d.sendCommand('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true, clip: { x: 0, y: 0, width: Math.ceil(s.width), height, scale: 1 } });
    return { png: Buffer.from(r.data, 'base64'), cut: s.height > MAX };
  } finally { if (own) try { d.detach(); } catch {} }
}
let make;
// QR-код одним контуром SVG: чёткий при любом размере.
function qr(text) {
  make = make || require('../vendor/qrcode.js');
  make.stringToBytes = make.stringToBytesFuncs['UTF-8'];
  const q = make(0, text.length > 300 ? 'L' : 'M'); q.addData(text); q.make();
  const n = q.getModuleCount(); let d = '';
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (q.isDark(y, x)) d += `M${x} ${y}h1v1h-1z`;
  return { n, d };
}
module.exports = { article, fullShot, qr };
