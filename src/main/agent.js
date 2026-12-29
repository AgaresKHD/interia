// Как браузер называет себя сайтам. Обычно это имя Chromium без лишних подписей.
// На странице входа Google к нему добавлено Interia/<версия>, и это важно:
//  - без добавки Google проверяет, настоящий ли это Chrome, не верит и пишет «браузер небезопасен»;
//  - со словом Electron он даёт упрощённую страницу (WebLiteSignIn), которая после почты пишет «JavaScript отключён».
const HONEST = new Set(['accounts.google.com', 'accounts.youtube.com', 'store.steampowered.com', 'steamcommunity.com', 'login.steampowered.com']);
// Steam сам решает, как назвать браузер, по строке User-Agent. Для его сайтов тоже отдаём имя Interia.
let real = '', plain = '', stock = '';
function setup(ua, version) {
  stock = ua; plain = ua.replace(/\s(Electron|interia)\/\S+/gi, '').replace(/Chrome\/(\d+)[\d.]+/, 'Chrome/$1.0.0.0');
  real = `${plain} Interia/${version}`; return plain;
}
/** Имя для адреса: с добавкой Interia для входа Google, обычное для остальных. */
function agentFor(url) { try { return HONEST.has(new URL(url).hostname) ? real : plain; } catch { return plain; } }
const ours = (ua) => ua === real || ua === plain || ua === stock;
/** Старый адрес упрощённого входа (из истории или прошлого сеанса) → обычный вход. Не чаще раза в минуту, чтобы не ходить по кругу, если Google сам вернёт туда. */
let last = -Infinity;
function fullSignIn(url, now = Date.now()) {
  if (!url.startsWith('https://accounts.google.com/') || now - last < 60000) return '';
  const u = new URL(url); if (u.searchParams.get('flowName') !== 'WebLiteSignIn') return '';
  const to = new URL('https://accounts.google.com/ServiceLogin');
  for (const k of ['continue', 'service', 'hl']) if (u.searchParams.get(k)) to.searchParams.set(k, u.searchParams.get(k));
  last = now; return to.href;
}
module.exports = { setup, agentFor, ours, fullSignIn };
