// Единственный источник цвета: из пары ползунков строится вся палитра браузера.
(function (root, make) {
  if (typeof module === 'object' && module.exports) module.exports = make();
  else root.InteriaTheme = make();
})(typeof self !== 'undefined' ? self : this, function () {
  function rgb(L, C, H) {
    const a = C * Math.cos((H * Math.PI) / 180), b = C * Math.sin((H * Math.PI) / 180);
    const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
    const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
    const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
    return [
      4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
      -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
      -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
    ];
  }
  // OKLCH -> hex; если цвет не помещается в sRGB, снижаем насыщенность, а не яркость.
  function hex(L, C, H) {
    let c = C, v = rgb(L, c, H);
    while (c > 0 && v.some((x) => x < -0.0005 || x > 1.0005)) { c = Math.max(0, c - 0.004); v = rgb(L, c, H); }
    return '#' + v.map((x) => {
      x = Math.min(1, Math.max(0, x));
      x = x <= 0.0031308 ? 12.92 * x : 1.055 * x ** (1 / 2.4) - 0.055;
      return Math.round(x * 255).toString(16).padStart(2, '0');
    }).join('');
  }
  function build(d) {
    const h = +d.hue, v = d.vivid / 100, k = d.depth / 100;
    if (d.mode === 'light') {
      const f = 0.93 - k * 0.12;
      return {
        frame: hex(f, 0.06 * v, h), surface: hex(Math.min(0.985, f + 0.055), 0.02 * v, h),
        raise: hex(f - 0.005, 0.045 * v, h), hover: hex(f - 0.045, 0.06 * v, h),
        line: hex(f - 0.07, 0.05 * v, h), text: hex(0.24, 0.06 * v, h), muted: hex(0.4, 0.06 * v, h),
        accent: hex(0.48, 0.06 + 0.19 * v, h), onAccent: '#ffffff',
        soft: hex(f - 0.06, 0.12 * v, h), onSoft: hex(0.3, 0.14 * v, h), danger: hex(0.5, 0.19, 18),
      };
    }
    const f = 0.27 - k * 0.15;
    return {
      frame: hex(f, 0.075 * v, h), surface: hex(f + 0.06, 0.075 * v, h),
      raise: hex(f + 0.11, 0.08 * v, h), hover: hex(f + 0.15, 0.09 * v, h),
      line: hex(f + 0.17, 0.08 * v, h), text: hex(0.96, 0.015, h), muted: hex(0.79, 0.05 * v, h),
      accent: hex(0.78, 0.05 + 0.13 * v, h), onAccent: hex(0.2, 0.08 * v, h),
      soft: hex(f + 0.2, 0.13 * v, h), onSoft: hex(0.95, 0.04, h), danger: hex(0.76, 0.14, 18),
    };
  }
  const presets = {
    amethyst: { name: 'Аметист', mode: 'dark', hue: 305, vivid: 70, depth: 55, wallpaper: 'sakura' },
    neon: { name: 'Неон', mode: 'dark', hue: 296, vivid: 100, depth: 88, wallpaper: 'city' },
    plum: { name: 'Слива', mode: 'dark', hue: 334, vivid: 72, depth: 45, wallpaper: 'shrine' },
    dusk: { name: 'Сумерки', mode: 'dark', hue: 284, vivid: 80, depth: 30, wallpaper: 'comet' },
    lavender: { name: 'Лаванда', mode: 'light', hue: 302, vivid: 65, depth: 25, wallpaper: 'clouds' },
    lilac: { name: 'Сирень', mode: 'light', hue: 325, vivid: 85, depth: 60, wallpaper: 'sea' },
    moss: { name: 'Мох', mode: 'dark', hue: 146, vivid: 60, depth: 60, wallpaper: 'forest' },
    tea: { name: 'Чай', mode: 'dark', hue: 168, vivid: 45, depth: 50, wallpaper: 'bamboo' },
    aurora: { name: 'Сияние', mode: 'dark', hue: 157, vivid: 95, depth: 85, wallpaper: 'aurora' },
  };
  // Фоны новой вкладки. tone: каким должен быть текст поверх, fx: что движется в воздухе, green: карточки поверх зелёные, а не фиолетовые.
  const walls = {
    sakura: { name: 'Станция в сакуре', tone: 'dark', fx: 'petals' },
    city: { name: 'Неоновый дождь', tone: 'dark', fx: 'rain' },
    room: { name: 'Комната ночью', tone: 'dark', fx: 'dust' },
    clouds: { name: 'Летние облака', tone: 'light', fx: 'petals' },
    shrine: { name: 'Лисий храм', tone: 'dark', fx: 'flies' },
    sea: { name: 'Поезд по морю', tone: 'dark', fx: 'dust' },
    comet: { name: 'Комета', tone: 'dark', fx: 'stars' },
    alley: { name: 'Вечерний переулок', tone: 'dark', fx: 'flies' },
    winter: { name: 'Зимняя деревня', tone: 'dark', fx: 'snow' },
    lavender: { name: 'Лавандовая ночь', tone: 'dark', fx: 'flies' },
    forest: { name: 'Лес духов', tone: 'dark', green: true, fx: 'flies' },
    bamboo: { name: 'Чайный дом', tone: 'dark', green: true, fx: 'rain' },
    aurora: { name: 'Северное сияние', tone: 'dark', green: true, fx: 'stars' },
  };
  // Имя картинки для текущих настроек: «daily» каждый день берёт следующую, у своего фона и пустого имени нет.
  function wall(w, day = Math.floor((Date.now() - new Date().getTimezoneOffset() * 6e4) / 864e5)) {
    if (w === 'daily') { const k = Object.keys(walls); return k[day % k.length]; }
    return walls[w] ? w : null;
  }
  return { build, hex, presets, walls, wall };
});
