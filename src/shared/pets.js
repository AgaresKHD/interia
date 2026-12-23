// Питомцы: кто бывает, как зовут, что говорят и как перекрасить картинку. Работает и в браузере, и в тестах.
(function (root, make) { if (typeof module === 'object' && module.exports) module.exports = make(); else root.InteriaPets = make(); })(typeof self !== 'undefined' ? self : this, () => {
  // hue: оттенок шкуры в OKLCH, near и far: насколько далеко от него цвет ещё считается шкурой. pale: насколько блёклый цвет уже не шкура, а живот. Глаза, румянец и живот не перекрашиваются.
  const KINDS = {
    cat: { title: 'Кот', name: 'Ирис', gait: 'legs', hue: 312, near: 34, far: 50, words: { wake: ['Мр-р?', 'А? Я не сплю', 'Ещё пять минуточек'], hop: ['Мяу!', 'Оп!'], steal: ['Цап!', 'Моя мышка!', 'Мышь поймана!'], tease: ['Мур-хи-хи', 'Мышки мои', 'Ладно, держи'] } },
    rabbit: { title: 'Кролик', name: 'Персик', gait: 'hop', hue: 36, near: 15, far: 23, pale: 0.03, words: { wake: ['Фыр?', 'А? Уже утро?', 'Ещё пять минуточек'], hop: ['Прыг!', 'Скок!'], steal: ['Цап!', 'Это морковка?', 'Моё!'], tease: ['Хи-хи', 'Скок-скок!', 'Не морковка… держи'] } },
    frog: { title: 'Лягушка', name: 'Квакша', gait: 'hop', hue: 126, near: 28, far: 42, pale: 0.05, words: { wake: ['Ква?', 'А? Я не сплю', 'Ещё пять минуточек'], hop: ['Ква!', 'Прыг!'], steal: ['Ам!', 'Поймала!', 'Ква-хвать!'], tease: ['Ква-ха-ха', 'Лови меня!', 'Не муха… держи'] } },
    snake: { title: 'Змея', name: 'Бирюза', gait: 'slide', hue: 188, near: 26, far: 45, words: { wake: ['С-с?', 'Я не с-сплю', 'Ещё пять минуточек'], hop: ['Ш-ш!', 'Оп!'], steal: ['Моё с-сокровище!', 'Хвать!', 'С-сцапала!'], tease: ['Хи-с-с', 'С-спасибо за игру', 'Ладно, з-забирай'] } },
    dragon: { title: 'Дракон', name: 'Лун', gait: 'float', hue: 27, near: 13, far: 21, words: { wake: ['Р-р?', 'Я медитировал', 'Ещё пять минуточек'], hop: ['Вжух!', 'Полетели!'], steal: ['В сокровищницу!', 'Моя жемчужина!', 'Хвать!'], tease: ['Хо-хо!', 'Догони!', 'Ладно, это не жемчужина'] } },
  };
  // Картинки одной позы у кота свои, остальным хватает пяти.
  const own = ['sit', 'walk1', 'walk2', 'lie', 'sleep', 'happy', 'eat', 'play', 'jump', 'held'], few = ['sit', 'move', 'sleep', 'happy', 'eat'];
  const pics = (kind) => (kind === 'cat' ? own : few);
  const file = (kind, pic) => (kind === 'cat' ? pic : kind + '/' + pic);
  const picOf = (kind, pose) => (kind === 'cat' ? pose : { lie: 'sit', held: 'sit', play: 'move', jump: 'move', walk: 'move', run: 'move' }[pose] || pose);
  const FILES = new Set(['house', ...Object.keys(KINDS).flatMap((k) => ['in-' + k, ...pics(k).map((p) => file(k, p))])]);

  const TINTS = { '': 'Свой цвет', h20: 'Красный', h55: 'Оранжевый', h95: 'Жёлтый', h140: 'Зелёный', h190: 'Бирюзовый', h250: 'Синий', h305: 'Фиолетовый', h355: 'Розовый', white: 'Белый', gray: 'Серый', black: 'Чёрный' };
  const okTint = (t) => (t in TINTS || /^h\d{1,3}$/.test(t) ? t : '');
  const kindOf = (p) => (Object.hasOwn(KINDS, p?.kind) ? p.kind : 'cat');
  const nameOf = (p) => { const k = kindOf(p); return p.names[k].trim() || KINDS[k].title; };

  const lin = Float32Array.from({ length: 256 }, (_, i) => { const v = i / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
  const gam = (v) => Math.max(0, Math.min(255, Math.round(255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055))));
  const RAD = Math.PI / 180;
  /** Перекрасить пиксели (RGBA) на месте. Светлота сохраняется, поэтому тени и блики остаются на своих местах. */
  function recolor(d, kind, tint) {
    if (!okTint(tint)) return d;
    const { hue, near, far, pale = 0.012 } = KINDS[kind], mono = tint[0] !== 'h', turn = tint[0] === 'h' ? (+tint.slice(1) - hue) * RAD : 0, cos = Math.cos(turn), sin = Math.sin(turn), seen = new Map();
    for (let i = 0; i < d.length; i += 4) {
      if (!d[i + 3]) continue;
      const key = (d[i] << 16) | (d[i + 1] << 8) | d[i + 2]; let to = seen.get(key);
      if (to === undefined) {
        const r = lin[d[i]], g = lin[d[i + 1]], b = lin[d[i + 2]];
        const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b), m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b), s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
        let L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
        const C = Math.hypot(A, B), away = Math.abs(((Math.atan2(B, A) / RAD - hue + 540) % 360) - 180), part = (v) => Math.max(0, Math.min(1, v));
        let w = part((far - away) / (far - near)) * part((C - pale) / 0.02);
        if (tint === 'white') w *= part((L - 0.42) / 0.16); else if (mono && L < 0.6) w = Math.max(w, part((44 - away) / 10) * part((0.6 - L) / 0.1)); // контур темнеет вместе со шкурой, но не светлеет
        if (!w) to = key;
        else {
          let L2 = L, A2 = A * cos - B * sin, B2 = A * sin + B * cos;
          if (tint === 'white') { L2 = 1 - (1 - L) * 0.38; A2 = A * 0.12; B2 = B * 0.12; } else if (tint === 'gray') { L2 = L * 0.9; A2 = A * 0.1; B2 = B * 0.1; } else if (tint === 'black') { L2 = L * 0.5; A2 = A * 0.16; B2 = B * 0.16; }
          L += (L2 - L) * w; A += (A2 - A) * w; B += (B2 - B) * w;
          const p = (L + 0.3963377774 * A + 0.2158037573 * B) ** 3, q = (L - 0.1055613458 * A - 0.0638541728 * B) ** 3, z = (L - 0.0894841775 * A - 1.291485548 * B) ** 3;
          to = (gam(4.0767416621 * p - 3.3077115913 * q + 0.2309699292 * z) << 16) | (gam(-1.2684380046 * p + 2.6097574011 * q - 0.3413193965 * z) << 8) | gam(-0.0041960863 * p - 0.7034186147 * q + 1.707614701 * z);
        }
        seen.set(key, to);
      }
      d[i] = to >> 16; d[i + 1] = (to >> 8) & 255; d[i + 2] = to & 255;
    }
    return d;
  }

  // Дальше только для страниц. load отдаёт содержимое файла картинки.
  /** Нарисовать картинку питомца нужного цвета на холсте шириной w. */
  async function draw(load, cv, name, kind, tint, w) {
    const bmp = await createImageBitmap(new Blob([await load(name)])), k = (w || bmp.width) / bmp.width, x = cv.getContext('2d', { willReadFrequently: true });
    const c = Object.assign(document.createElement('canvas'), { width: bmp.width, height: bmp.height }), y = c.getContext('2d', { willReadFrequently: true }); y.drawImage(bmp, 0, 0);
    if (okTint(tint)) { const im = y.getImageData(0, 0, c.width, c.height); recolor(im.data, kind, tint); y.putImageData(im, 0, 0); }
    return () => { cv.width = Math.round(bmp.width * k); cv.height = Math.round(bmp.height * k); x.imageSmoothingQuality = 'high'; x.drawImage(c, 0, 0, cv.width, cv.height); };
  }
  /** Домик: пустой, если питомец гуляет, или со спящим хозяином. Старый рисунок держится, пока новый не готов. */
  async function drawHouse(load, cv, p, w) {
    const key = JSON.stringify([p.out, kindOf(p), p.tints[kindOf(p)]]); if (cv.dataset.key === key) return; cv.dataset.key = key;
    const k = kindOf(p), a = document.createElement('canvas'), b = document.createElement('canvas'); (await draw(load, a, 'house', k, '', w))(); if (!p.out) (await draw(load, b, 'in-' + k, k, p.tints[k], w))();
    if (cv.dataset.key !== key) return; cv.width = a.width; cv.height = a.height; const x = cv.getContext('2d'); x.drawImage(a, 0, 0); if (!p.out) x.drawImage(b, 0, 0);
  }
  return { KINDS, TINTS, FILES, pics, file, picOf, okTint, kindOf, nameOf, recolor, draw, drawHouse };
});
