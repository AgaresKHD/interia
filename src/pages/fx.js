// Живой воздух над фоном: лепестки, снег, дождь, светлячки. Около 30 кадров в секунду, в скрытой вкладке стоит.
const Fx = (() => {
  const c = document.getElementById('fx'), g = c.getContext('2d'), R = (a, b) => a + Math.random() * (b - a), still = matchMedia('(prefers-reduced-motion:reduce)');
  let kind = null, ps = [], W, H, last = 0, raf = 0;
  const N = { petals: 26, snow: 80, rain: 90, flies: 24, dust: 34, stars: 30 };
  function born(first) {
    const p = { x: R(0, W), y: first ? R(0, H) : -20, s: R(0.5, 1), a: R(0, 6.28), w: R(0.4, 1.3), f: R(0, 6.28) };
    if (kind === 'flies') { p.x = R(W * 0.4, W); p.y = R(H * 0.5, H * 0.97); }
    if (kind === 'dust') { p.x = R(W * 0.3, W); p.y = first ? R(0, H) : H + 10; }
    if (kind === 'stars') { p.x = R(0, W); p.y = R(0, H * 0.45); }
    return p;
  }
  const dot = (x, y, r, col, a) => { const q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, `rgba(${col},${a})`); q.addColorStop(1, `rgba(${col},0)`); g.fillStyle = q; g.beginPath(); g.arc(x, y, r, 0, 6.3); g.fill(); };
  const draw = {
    petals(p, d, t) { p.y += d * 34 * p.s; p.x -= d * (22 + 16 * Math.sin(t * p.w + p.f)); p.a += d * p.w; g.save(); g.translate(p.x, p.y); g.rotate(p.a); g.scale(p.s * 0.9, p.s * (0.45 + 0.5 * Math.abs(Math.sin(t * p.w + p.f)))); g.fillStyle = 'rgba(255,190,226,.86)'; g.beginPath(); g.moveTo(0, -9); g.bezierCurveTo(9, -8, 8, 5, 0, 9); g.bezierCurveTo(-8, 5, -9, -8, 0, -9); g.fill(); g.restore(); },
    snow(p, d, t) { p.y += d * 38 * p.s; p.x += d * 14 * Math.sin(t * p.w + p.f); g.fillStyle = `rgba(255,255,255,${0.35 + p.s * 0.5})`; g.beginPath(); g.arc(p.x, p.y, p.s * 2.4, 0, 6.3); g.fill(); },
    rain(p, d) { p.y += d * 620 * p.s; p.x -= d * 60 * p.s; g.strokeStyle = `rgba(214,190,255,${0.1 + p.s * 0.2})`; g.lineWidth = 1; g.beginPath(); g.moveTo(p.x, p.y); g.lineTo(p.x + 2, p.y - 18 * p.s); g.stroke(); },
    flies(p, d, t) { p.x += d * 15 * Math.sin(t * p.w * 0.7 + p.f); p.y += d * 11 * Math.cos(t * p.w + p.f * 2); const a = 0.5 + 0.5 * Math.sin(t * p.w * 1.6 + p.f); dot(p.x, p.y, 13 * p.s, '255,208,120', 0.5 * a); g.fillStyle = `rgba(255,244,205,${a})`; g.beginPath(); g.arc(p.x, p.y, 1.7 * p.s, 0, 6.3); g.fill(); },
    dust(p, d, t) { p.y -= d * 11 * p.s; p.x += d * 8 * Math.sin(t * p.w * 0.6 + p.f); dot(p.x, p.y, 5 * p.s, '255,222,240', 0.3 + 0.3 * Math.sin(t * p.w + p.f)); },
    stars(p, _d, t) { const a = Math.max(0, Math.sin(t * p.w * 0.8 + p.f)), r = 5 * p.s * a; g.fillStyle = `rgba(255,246,255,${a * 0.9})`; g.beginPath(); for (let i = 0; i < 8; i++) { const q = (i * Math.PI) / 4, z = i % 2 ? r * 0.22 : r; g.lineTo(p.x + Math.cos(q) * z, p.y + Math.sin(q) * z); } g.fill(); },
  };
  function size() { W = innerWidth; H = innerHeight; const k = Math.min(devicePixelRatio || 1, 1.5); c.width = W * k; c.height = H * k; g.setTransform(k, 0, 0, k, 0, 0); }
  function frame(now) {
    raf = requestAnimationFrame(frame); if (now - last < 32) return; const d = Math.min(0.1, (now - last) / 1000); last = now;
    g.clearRect(0, 0, W, H); ps.forEach((p, i) => { draw[kind](p, d, now / 1000); if (p.y > H + 24 || p.y < -30 || p.x < -40 || p.x > W + 40) ps[i] = born(); });
  }
  function run() { cancelAnimationFrame(raf); size(); g.clearRect(0, 0, W, H); if (!kind || still.matches) return; ps = Array.from({ length: Math.round(N[kind] * Math.min(1.3, Math.max(0.5, W / 1300))) }, () => born(true)); last = performance.now(); raf = requestAnimationFrame(frame); }
  addEventListener('resize', run); still.addEventListener('change', run);
  return { set(k) { if (k !== kind) { kind = k; run(); } } };
})();
