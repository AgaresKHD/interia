// Таймер «работа — отдых». Живёт в главном процессе, поэтому не сбивается при закрытии вкладок.
module.exports = function timer({ settings, changed, done }) {
  let s = { phase: 'work', end: 0, left: 0 }, wake;
  const len = (p) => settings().timer[p] * 6e4;
  const api = {
    state: () => ({ ...s, total: len(s.phase), left: s.end ? Math.max(0, s.end - Date.now()) : s.left || len(s.phase) }),
    toggle() { if (s.end) { s.left = Math.max(1000, s.end - Date.now()); s.end = 0; clearTimeout(wake); } else run(s.left || len(s.phase)); changed(); },
    reset() { clearTimeout(wake); s = { phase: 'work', end: 0, left: 0 }; changed(); },
  };
  function run(ms) { s.end = Date.now() + ms; s.left = 0; clearTimeout(wake); wake = setTimeout(finish, ms); }
  function finish() { const was = s.phase; s = { phase: was === 'work' ? 'rest' : 'work', end: 0, left: 0 }; if (was === 'work') run(len('rest')); done(was); changed(); }
  return api;
};
