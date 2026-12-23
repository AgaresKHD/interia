// Как браузер называет себя сайтам. Обычно это имя Chromium без лишних подписей.
// На странице входа Google имя настоящее: если назваться Chrome, Google это проверяет, не верит и пишет «браузер небезопасен».
const HONEST = new Set(['accounts.google.com', 'accounts.youtube.com']);
let real = '', plain = '';
function setup(ua) { real = ua; return (plain = ua.replace(/\s(Electron|interia)\/\S+/gi, '').replace(/Chrome\/(\d+)[\d.]+/, 'Chrome/$1.0.0.0')); }
/** Имя для адреса: настоящее для входа Google, обычное для остальных. */
function agentFor(url) { try { return HONEST.has(new URL(url).hostname) ? real : plain; } catch { return plain; } }
const ours = (ua) => ua === real || ua === plain;
module.exports = { setup, agentFor, ours };
