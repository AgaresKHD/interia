/* Правая панель: дизайн, выделение, общие, приватность, закладки, история, загрузки, заметки. */
const SECTIONS = { tools: ['tools', 'Инструменты'], design: ['palette', 'Дизайн'], pet: ['cat', 'Питомец'], select: ['text-select', 'Выделенный текст'], general: ['settings-2', 'Общие'], account: ['user', 'Аккаунт'], privacy: ['shield-check', 'Приватность'], vpn: ['globe', 'VPN'], adblock: ['sparkles', 'Реклама'], bookmarks: ['bookmark', 'Закладки'], history: ['history', 'История'], downloads: ['download', 'Загрузки'], notes: ['notebook-pen', 'Заметки'], passwords: ['key', 'Пароли'], import: ['import', 'Перенос'] };
let petTimer, syncs = [], drawn = null, query = '';
const get = (p) => p.split('.').reduce((o, k) => o[k], S);
const syncPanel = () => syncs.forEach((f) => f());
const bind = (f) => { syncs.push(f); f(); };

function initPanel() {
  Object.entries(SECTIONS).forEach(([k, [i, name]], n) => { if (n === 1 || n === 7) $('#rail').append(h('hr')); $('#rail').append(ib(i, name, () => (S.panel.open && S.panel.section === k ? togglePanel(false) : openPanel(k)), { id: 'r-' + k, role: 'tab' })); });
}
function togglePanel(v = !S.panel.open) { set('panel.open', v); showPanel(); }
function openPanel(k, toggle) { if (toggle && S.panel.open && S.panel.section === k) return togglePanel(false); set('panel.section', k); set('panel.open', true); showPanel(); }
function showPanel() {
  const p = S.panel, k = SECTIONS[p.section] ? p.section : 'design', el = $('#panel');
  el.classList.toggle('open', p.open); el.classList.toggle('rail', S.design.rail); $('#pt').classList.toggle('on', p.open); $('#pt').setAttribute('aria-expanded', p.open);
  for (const x in SECTIONS) { const b = $('#r-' + x); b.classList.toggle('cur', p.open && x === k); b.setAttribute('aria-selected', p.open && x === k); }
  if (!p.open) { if (drawn) { drawn = null; syncs = []; $('#pbody').replaceChildren(); } }
  else if (drawn !== k) { drawn = k; syncs = []; query = ''; const list = k in LISTS; const sc = h('div', { className: 'sc' }); $('#pbody').replaceChildren(h('div', { className: 'ph', style: 'background-image:var(--thumb)' }, h('span', { className: 'bdg' }, ic(SECTIONS[k][0])), h('h2', {}, SECTIONS[k][1]), (k === 'design' || k === 'pet') && k === 'design' && S.design.cat && h('img', { className: 'kot', src: '../assets/art/cat.webp', alt: '' }), ib('x', 'Спрятать панель (Ctrl+B)', () => togglePanel(false))), ...((list && k !== 'notes') || k === 'passwords' ? [h('div', { className: 'srch' }, h('input', { className: 'f', placeholder: 'Найти', ariaLabel: 'Найти: ' + SECTIONS[k][1], oninput: (e) => { query = e.target.value; k === 'passwords' ? fillPass() : fill(); } }))] : []), sc); if (list) { if (k === 'notes') noteEditor(sc); sc.append(h('div', { id: 'list' })); fill(); } else sc.append(...PAGES[k]()); }
  reportSlot();
}

/* Элементы управления */
const H = (t, i) => h('h3', {}, i && ic(i), t), hint = (t) => h('p', { className: 'hint' }, t);
function sw(label, path) { const i = h('input', { type: 'checkbox', className: 'sw', role: 'switch', onchange: () => set(path, i.checked) }); bind(() => (i.checked = get(path))); return h('label', { className: 'opt' }, h('span', {}, label), i); }
function sel(label, path, opts) { const s = h('select', { onchange: () => set(path, typeof get(path) === 'number' ? +s.value : s.value) }, Object.entries(opts).map(([v, t]) => h('option', { value: v }, t))); bind(() => (s.value = get(path))); return h('label', { className: 'opt' }, h('span', {}, label), s); }
function seg(label, path, opts) { const b = Object.entries(opts).map(([v, t]) => { const x = h('button', { type: 'button', onclick: () => { set(path, v); syncPanel(); } }, t); bind(() => { x.classList.toggle('cur', get(path) === v); x.setAttribute('aria-pressed', get(path) === v); }); return x; }); return h('div', { className: 'stack' }, h('label', {}, label), h('div', { className: 'seg', role: 'group', ariaLabel: label }, b)); }
function rng(label, path, min, max, unit, track) {
  const o = h('output'), i = h('input', { type: 'range', min, max, ariaLabel: label, oninput: () => { const v = +i.value; set(path, v); if (/hue|vivid|depth/.test(path)) S.design.preset = ''; syncPanel(); } });
  bind(() => { i.value = get(path); o.textContent = get(path) + unit; if (track) i.style.setProperty('--track', track()); }); return h('div', { className: 'rng' }, h('span', {}, label), o, i);
}
function field(label, path, ph) { const i = h('input', { className: 'f', placeholder: ph, onchange: () => set(path, i.value.trim()) }); bind(() => { if (document.activeElement !== i) i.value = get(path); }); return h('label', { className: 'stack' }, label, i); }
const btn = (t, f, i, c = '') => h('button', { type: 'button', className: 'btn ' + c, onclick: f }, i && ic(i), t);
const ramp = (f) => 'linear-gradient(90deg,' + Array.from({ length: 13 }, (_, i) => f(i / 12)).join(',') + ')';
const mix = (o) => InteriaTheme.build({ ...S.design, ...o });

// Кнопки действий с открытой страницей. Включённые подсвечиваются.
const TOOLS = [['reader', 'reader', 'Режим чтения', 'F9', (t) => t.reader], ['translate', 'languages', 'Перевести страницу', 'Ctrl+Shift+E', (t) => t.translated], ['split', 'split', 'Две страницы рядом', 'Ctrl+Shift+D', () => st.split?.on], ['dark', 'dark', 'Тёмный вид сайта', 'Ctrl+Shift+K', (t) => t.dark], ['fullShot', 'scroll', 'Снимок всей страницы', ''], ['shot', 'camera', 'Снимок экрана', 'Ctrl+Shift+S'], ['pip', 'pip', 'Видео поверх окон', ''], ['pdf', 'pdf', 'Сохранить как PDF', '']];
let qrURL, qrSeq = 0;
function toolsChanged() {
  if (drawn !== 'tools') return; const t = active(); if (!t) return;
  for (const [k, , , , on] of TOOLS) $('#t-' + k)?.classList.toggle('on', !!on?.(t));
  if (t.url !== qrURL) { qrURL = t.url; drawQR(t.url); }
}
async function drawQR(url) {
  const box = $('#qr'), my = ++qrSeq; if (!/^https?:/.test(url)) return box.replaceChildren(hint('Откройте сайт, и здесь появится код: наведите на него камеру телефона, чтобы открыть ту же страницу.'));
  const q = await api.call('qr', url); if (my !== qrSeq) return; if (!q) return box.replaceChildren(hint('Адрес слишком длинный для кода.'));
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), p = document.createElementNS('http://www.w3.org/2000/svg', 'path'); s.setAttribute('viewBox', `0 0 ${q.n} ${q.n}`); s.setAttribute('shape-rendering', 'crispEdges'); s.setAttribute('role', 'img'); s.setAttribute('aria-label', 'QR-код страницы'); p.setAttribute('d', q.d); s.append(p);
  const b = btn('Копировать', () => { api.call('copy', url); b.lastChild.data = 'Скопировано'; setTimeout(() => (b.lastChild.data = 'Копировать'), 1400); }, 'copy');
  box.replaceChildren(h('div', { className: 'qr' }, s, h('div', {}, h('p', {}, pretty(url)), b)));
}
function checker() {
  const out = h('div', { className: 'chk', role: 'status', hidden: true }), b = btn('Проверить переводчики', async () => {
    b.disabled = true; out.hidden = false; out.replaceChildren(h('span', { className: 'spin' }), h('span', {}, 'Проверяю…'), h('span'));
    const l = await api.call('translate-test'); b.disabled = false;
    out.replaceChildren(...l.flatMap((x) => [ic(x.ok ? 'check' : 'x'), h('span', { className: x.ok ? '' : 'no' }, x.ok ? x.name : `${x.name}: ${x.err}`), h('span', {}, x.ok ? (x.ms / 1000).toFixed(1).replace('.', ',') + ' с' : '')]));
  }, 'rotate-cw'); return h('div', {}, h('div', { className: 'two' }, b), out);
}
function cityField() {
  const i = h('input', { className: 'f', placeholder: 'Например, Казань', onchange: async () => { const v = i.value.trim(); if (!v) { set('weather', { name: '', lat: 0, lon: 0 }); return; } n.textContent = 'Ищу…'; const r = await api.call('city', v); n.textContent = r.error || 'Город сохранён'; } }), n = hint('');
  bind(() => { if (document.activeElement !== i) i.value = S.weather.name; }); return h('div', {}, h('label', { className: 'stack' }, 'Город для погоды', i), n);
}

const PAGES = {
  tools: () => {
    qrURL = null; setTimeout(toolsChanged);
    return [h('div', { className: 'grid' }, TOOLS.map(([k, i, t, key]) => h('button', { type: 'button', className: 'tool', id: 't-' + k, onclick: () => api.call('act', k) }, ic(i), h('span', {}, t, key && h('small', {}, key))))),
      H('Открыть на телефоне', 'qr'), h('div', { id: 'qr' }),
      H('Новая вкладка', 'browsers'), sw('Погода', 'widgets.weather'), sw('Дела', 'widgets.tasks'), sw('Таймер', 'widgets.timer'), cityField(),
      sel('Работать без перерыва', 'timer.work', Object.fromEntries([15, 20, 25, 30, 45, 50, 60].map((x) => [x, x + ' мин']))), sel('Отдыхать', 'timer.rest', Object.fromEntries([3, 5, 10, 15, 20].map((x) => [x, x + ' мин'])))];
  },
  design: () => [
    H('Тема', 'palette'),
    h('div', { className: 'themes' }, Object.entries(InteriaTheme.presets).map(([k, p]) => { const t = InteriaTheme.build(p); const b = h('button', { type: 'button', className: 'th', onclick: () => { const { name, ...v } = p; set('design', { ...S.design, ...v, preset: k }); syncPanel(); } }, h('i', { style: `--a:${t.frame};--b:${t.frame};--c:${t.accent};background-image:url(../assets/thumbs/${p.wallpaper}.jpg)` }), p.name); bind(() => b.classList.toggle('cur', S.design.preset === k)); return b; })),
    H('Фон новой вкладки', 'image'),
    h('div', { className: 'walls' }, [...Object.entries(InteriaTheme.walls).map(([k, w]) => [k, w.name]), ['daily', 'Каждый день новый', 'sun'], ['custom', 'Свой фон…', 'upload'], ['none', 'Без фона', 'moon']].map(([k, t, i]) => { const b = h('button', { type: 'button', ariaLabel: 'Фон: ' + t, className: i ? 'plain' : '', style: i ? '' : `background-image:url(../assets/thumbs/${k}.jpg)`, onclick: () => (k === 'custom' ? api.call('wallpaper') : (set('design.wallpaper', k), syncPanel())) }, i && ic(i), h('span', {}, t)); bind(() => { const c = S.design.wallpaper.split(':')[0] === k; b.classList.toggle('cur', c); b.setAttribute('aria-pressed', c); }); return b; })),
    sw('Лепестки, снег и огоньки на фоне', 'design.fx'), sw('Рисунок за вкладками и в этой панели', 'design.art'), sw('Рисунки кота в оформлении', 'design.cat'), sw('Часы', 'design.clock'),
    H('Цвет', 'brush'),
    seg('Яркость фона', 'design.mode', { dark: 'Тёмная', light: 'Светлая' }),
    rng('Оттенок', 'design.hue', 0, 360, '°', () => ramp((x) => InteriaTheme.hex(0.66, 0.15, x * 360))),
    rng('Насыщенность', 'design.vivid', 0, 100, '%', () => ramp((x) => mix({ vivid: x * 100 }).accent)),
    rng('Глубина', 'design.depth', 0, 100, '%', () => ramp((x) => mix({ depth: x * 100 }).raise)),
    H('Форма', 'shapes'),
    seg('Вкладки', 'design.tabs', { top: 'Сверху', left: 'Слева' }),
    seg('Вид вкладок', 'design.tabShape', { arch: 'Арки', pill: 'Капсулы', flat: 'Строгие' }),
    seg('Плотность', 'design.density', { cozy: 'Свободно', compact: 'Компактно' }),
    rng('Рамка вокруг страницы', 'design.frame', 0, 24, ' px'), rng('Скругление', 'design.radius', 0, 28, ' px'), rng('Ширина этой панели', 'design.panelWidth', 300, 480, ' px'),
    sw('Оставлять полоску значков, когда панель спрятана', 'design.rail'),
    H('Кнопки', 'buttons'), sw('Домой', 'design.buttons.home'), sw('Режим чтения', 'design.buttons.reader'), sw('Перевод страницы', 'design.buttons.translate'), sw('Закладка', 'design.buttons.star'), sw('Счётчик блокировок', 'design.buttons.shield'), sw('Загрузки', 'design.buttons.downloads'), sw('Заметки', 'design.buttons.notes'), sw('Домик кота', 'design.buttons.pet'),
    H('Текст интерфейса', 'font'), seg('Шрифт', 'design.font', { onest: 'Onest', unbounded: 'Unbounded', system: 'Системный' }),
    H('Свой CSS', 'code'), (() => { let t; const a = h('textarea', { className: 'code', spellcheck: false, ariaLabel: 'Свой CSS', placeholder: '#address { border-radius: 4px }', oninput: () => { clearTimeout(t); t = setTimeout(() => set('design.css', a.value), 300); } }); bind(() => { if (document.activeElement !== a) a.value = S.design.css; }); return a; })(), hint('Меняет оформление самого браузера, сайты не затрагивает. Если что-то сломалось, выберите в меню браузера «Сбросить дизайн».'),
    H('Сохранить тему', 'save'), h('div', { className: 'two' }, btn('В файл', () => api.call('theme-export')), btn('Из файла', () => api.call('theme-import'))), h('div', { className: 'two' }, btn('Сбросить дизайн', () => api.call('design-reset'), 'rotate-ccw')),
  ],
  pet: () => {
    const bars = h('div', { className: 'mood' }), draw = (s) => { if (!bars.isConnected) return clearInterval(petTimer); bars.replaceChildren(...[['food', 'cookie', 'Сытость'], ['fun', 'sparkles', 'Веселье'], ['energy', 'moon', 'Бодрость']].flatMap(([k, i, t]) => [ic(i), h('span', {}, t), h('div', { className: 'pb', role: 'meter', ariaLabel: t, ariaValueNow: s[k], style: `--part:${s[k]}%` })]), ic('heart'), h('span', {}, 'Дружба'), h('b', {}, String(s.love))); };
    let canMove = true; const ask = (w) => api.call('pet', w).then((s) => { draw(s); if (canMove !== s.cheekyOK) { canMove = s.cheekyOK; syncPanel(); } }); clearInterval(petTimer); setTimeout(ask); petTimer = setInterval(ask, 3000);
    const treat = (t, k) => h('button', { type: 'button', className: 'btn', onclick: () => ask(k) }, h('img', { src: `../assets/art/pet/${k}.webp`, alt: '', style: 'width:20px;height:20px;object-fit:contain' }), t), go = h('span'); bind(() => (go.textContent = S.pet.out ? 'Отправить в домик' : 'Выпустить погулять'));
    const P = InteriaPets, kind = () => P.kindOf(S.pet), tint = () => S.pet.tints[kind()], paint = (v) => { set('pet.tints.' + kind(), v); syncPanel(); };
    const cards = h('div', { className: 'pets', role: 'group', ariaLabel: 'Кто живёт в браузере' }, Object.entries(P.KINDS).map(([k, v]) => {
      const c = h('canvas'), b = h('button', { type: 'button', onclick: () => { set('pet.kind', k); syncPanel(); } }, c, v.title); let was;
      bind(() => { b.classList.toggle('cur', kind() === k); b.setAttribute('aria-pressed', kind() === k); const t = S.pet.tints[k]; if (was !== t) { was = t; P.draw(petArt, c, P.file(k, 'sit'), k, t, 210).then((f) => was === t && f(), () => {}); } }); return b;
    }));
    const dots = h('div', { className: 'tints', role: 'group', ariaLabel: 'Цвет питомца' }, Object.entries(P.TINTS).map(([t, name]) => { const b = h('button', { type: 'button', title: name, ariaLabel: name, onclick: () => paint(t) }); bind(() => { b.style.setProperty('--c', { white: '#f7f3f8', gray: '#a9a5ad', black: '#3c3841' }[t] || `oklch(.74 .14 ${t ? t.slice(1) : P.KINDS[kind()].hue})`); b.classList.toggle('cur', tint() === t); b.setAttribute('aria-pressed', tint() === t); }); return b; }));
    let later; const hue = h('input', { type: 'range', min: 0, max: 359, ariaLabel: 'Свой оттенок', oninput: () => { clearTimeout(later); later = setTimeout(() => paint('h' + hue.value), 140); } }); hue.style.setProperty('--track', `linear-gradient(90deg in oklch longer hue,oklch(.74 .14 0),oklch(.74 .14 359))`); bind(() => { if (document.activeElement !== hue) hue.value = /^h/.test(tint()) ? tint().slice(1) : P.KINDS[kind()].hue; });
    const nm = h('input', { className: 'f', onchange: () => set('pet.names.' + kind(), nm.value.trim()) }); bind(() => { if (document.activeElement !== nm) nm.value = S.pet.names[kind()]; nm.placeholder = P.KINDS[kind()].title; });
    const cheekNote = hint(''); const cheek = seg('Режим наглости', 'pet.cheeky', { off: 'Выключен', soft: 'Игриво', bold: 'Нагло' });
    bind(() => { cheekNote.textContent = !canMove ? 'Здесь система не даёт двигать курсор, поэтому режим не сработает.' : { off: 'Питомец не трогает курсор.', soft: 'Иногда крадётся к курсору и утаскивает его на пару секунд. Дёрните мышь, и он отпустит.', bold: 'Нападает часто, держит крепко. Дёргайте мышь изо всех сил или нажмите Escape, и он сразу отпустит.' }[S.pet.cheeky] + (S.pet.cheeky !== 'off' ? ' Пока вы печатаете, листаете или смотрите видео, он не мешает.' : ''); });
    return [sw('Питомец живёт в браузере', 'pet.on'), cards, h('div', { className: 'stack' }, h('label', {}, 'Цвет'), dots, h('div', { className: 'rng' }, h('span', {}, 'Свой оттенок'), h('output'), hue)), h('label', { className: 'stack' }, 'Имя', nm), bars,
      h('div', { className: 'two' }, treat('Печенье', 'cookie'), treat('Клубок', 'ball')), h('div', { className: 'two' }, h('button', { type: 'button', className: 'btn', onclick: () => ask('toggle') }, ic('house'), go)),
      H('Режим наглости', 'hand'), cheek, cheekNote,
      H('Поведение', 'settings-2'), sw('Гуляет сам', 'pet.roam'), sw('Говорит', 'pet.talk'), seg('Рост', 'pet.size', { s: 'Маленький', m: 'Средний', l: 'Большой' }), hint('Когда на странице играет звук, питомец ложится и не отвлекает. Ночью спит. Во время видео на весь экран прячется.'),
      H('Как с ним играть', 'heart'), h('div', { className: 'howto' }, [['Щелчок или движения мышью туда-сюда', 'погладить'], ['Потянуть', 'взять на руки; над домиком отпустить — уйдёт спать'], ['Правая кнопка', 'печенье, клубок, домик'], ['Потянуть клубок', 'подразнить и бросить']].map(([a, b]) => h('p', {}, h('b', {}, a), b)))];
  },
  select: () => [
    sw('Показывать панель над выделенным текстом', 'sel.enabled'), sw('Сразу переводить чужой язык', 'sel.auto'), hint('Язык определяется на компьютере. Если текст уже на вашем языке, он никуда не отправляется. В приватных вкладках перевод только по кнопке.'),
    H('Перевод', 'languages'), sel('Переводить на', 'sel.target', { ru: 'Русский', en: 'Английский', pl: 'Польский', uk: 'Украинский', be: 'Белорусский', de: 'Немецкий', fr: 'Французский', es: 'Испанский', it: 'Итальянский', cs: 'Чешский', tr: 'Турецкий', kk: 'Казахский', 'zh-CN': 'Китайский' }), sel('Переводчик', 'sel.provider', { auto: 'Кто ответит', google: 'Google', yandex: 'Яндекс', mymemory: 'MyMemory' }), hint('Если переводчик молчит, через пару секунд подключается следующий.'), checker(),
    H('Подсказки', 'calculator'), sw('Считать примеры и переводить единицы', 'sel.smart'), sel('Валюта', 'sel.currency', { RUB: 'Рубль', PLN: 'Злотый', EUR: 'Евро', USD: 'Доллар', UAH: 'Гривна', BYN: 'Белорусский рубль', KZT: 'Тенге', GBP: 'Фунт' }), hint('Выделите «$120», «10 miles» или «15*24», и ответ появится прямо в панели.'),
    H('Кнопки в панели', 'buttons'), ...Object.entries({ translate: 'Перевести', copy: 'Копировать', search: 'Искать', speak: 'Прочитать вслух', mark: 'Маркер', note: 'В заметки', quote: 'Цитата со ссылкой', wiki: 'Википедия', layout: 'Исправить раскладку' }).map(([k, t]) => sw(t, 'sel.buttons.' + k)),
    H('Не показывать на сайтах', 'eye-slash'), siteList('sel.off', 'Пока таких сайтов нет. Отключить панель на сайте можно правой кнопкой мыши.'),
  ],
  general: () => { setTimeout(async () => { brow = await api.call('browser', 'state'); drawBrowser(); }); setTimeout(async () => { upd = await api.call('update'); drawUpdate(); }); return [
    h('div', { id: 'brow' }), sel('Поисковик', 'general.engine', engines), sw('Подсказки поисковика при вводе', 'general.suggest'),
    seg('При запуске', 'general.startup', { restore: 'Прежние вкладки', new: 'Новая вкладка' }), field('Домашняя страница', 'general.home', 'Пусто — новая вкладка'), sw('Спрашивать, куда сохранять файлы', 'general.askDownload'),
    H('Обновления', 'update'), sw('Скачивать новые версии самому', 'general.update'), h('div', { id: 'upd' }),
    H('Клавиши', 'keyboard'), h('div', {}, [['Ctrl+B', 'спрятать или показать панель'], ['Ctrl+T', 'новая вкладка'], ['Ctrl+Shift+N', 'приватная вкладка'], ['Ctrl+Shift+T', 'вернуть закрытую'], ['Ctrl+Shift+E', 'перевести страницу'], ['F9', 'режим чтения'], ['Ctrl+Shift+D', 'две страницы рядом'], ['Ctrl+Shift+K', 'тёмный вид сайта'], ['Ctrl+Shift+S', 'снимок страницы'], ['Ctrl+F', 'найти на странице'], ['Ctrl+L', 'адресная строка']].map(([k, t]) => h('div', { className: 'opt' }, h('span', {}, t), h('span', { style: 'color:var(--muted);white-space:nowrap' }, k)))),
  ]; },
  account: () => { const box = h('div', { id: 'acc' }); setTimeout(() => drawProfile(true)); setTimeout(async () => { cloudState = (await api.call('cloud', 'state')).state; accNote = ''; drawAccount(true); }); return [h('div', { id: 'prof' }), h('details', { className: 'fold', open: !!cloudState.email }, h('summary', {}, ic('cloud'), 'Обмен между компьютерами'), box)]; },
  passwords: () => { setTimeout(fillPass); return [h('div', { id: 'pwtop' }), h('div', { id: 'pwlist' }),
    H('Настройки', 'settings-2'), sw('Предлагать сохранить пароль после входа', 'passwords.ask'), sw('Подсказывать сохранённые логины в полях входа', 'passwords.fill'), h('div', { className: 'two' }, btn('Перенести из браузера', () => openPanel('import'), 'import')), h('div', { className: 'two' }, sure('Сохранить все в файл CSV', () => api.call('pw-export'), 'Файл не зашифрован. Сохранить?')),
    H('Не предлагать на сайтах', 'eye-slash'), siteList('passwords.never', 'Сюда попадут сайты, для которых вы нажали «Никогда».')]; },
  import: () => { const box = h('div'); drawImport(box); return [box]; },
  adblock: () => {
    const box = h('div', { id: 'ab' });
    const stat = h('div', { className: 'it' }); const lists = h('div');
    const ruleBox = h('textarea', { className: 'f', rows: 4, placeholder: 'example.com##.banner\n||ads.example.net^', ariaLabel: 'Свои правила' });
    const note = h('p', { className: 'hint' });
    const paint = async () => {
      const st = await api.call('adblock', 'stats');
      stat.replaceChildren(h('span', { className: 'bd' }, h('div', {}, `Заблокировано: ${st.total}`), h('small', {}, `Сегодня: ${st.today} · правил: ${st.rules}` + (st.updated ? ` · списки от ${st.updated}` : ' · списки встроены в программу'))));
      lists.replaceChildren(...st.lists.map((l) => sw2(l)));
    };
    const sw2 = (l) => { const i = h('input', { type: 'checkbox', className: 'sw', role: 'switch', checked: l.on, onchange: () => { set('adblock.lists', { ...S.adblock.lists, [l.id]: i.checked }); } }); return h('label', { className: 'opt' }, h('span', {}, h('div', {}, l.name), h('small', { style: 'color:var(--muted)' }, l.desc)), i); };
    const upd = btn('Обновить списки', async () => { upd.disabled = true; note.textContent = 'Скачиваю…'; const r = await api.call('adblock', 'update'); upd.disabled = false; note.textContent = r.ok ? `Обновлено списков: ${r.ok}` + (r.failed.length ? '. Не удалось: ' + r.failed.join(', ') : '') : 'Не удалось скачать: ' + (r.failed.join(', ') || 'нет связи'); paint(); }, 'rotate-cw');
    setTimeout(paint);
    bind(() => {
      if (document.activeElement !== ruleBox) ruleBox.value = S.adblock.custom;
    });
    return [
      sw('Блокировать рекламу и трекеры', 'adblock.on'), sw('Скрывать рекламные блоки на страницах', 'adblock.cosmetic'),
      h('div', { className: 'two' }, stat),
      H('Списки фильтров', 'shield-check'), lists,
      h('div', { className: 'two' }, upd),
      note,
      H('Свои правила', 'notebook-pen'), hint('Формат как в AdGuard и uBlock: ||домен^ — блокировать, @@||домен^ — разрешить, домен##селектор — скрыть элемент. Выбрать элемент на странице можно через правый клик → «Заблокировать элемент».'),
      ruleBox, h('div', { className: 'two' }, btn('Сохранить правила', () => { set('adblock.custom', ruleBox.value); note.textContent = 'Правила сохранены'; })),
      H('Не блокировать на сайтах', 'shield-check'), siteList('adblock.allow', 'Сайтов-исключений нет. Добавить сайт можно через замок в адресной строке или через меню.'),
    ].map((x) => x);
  },
  vpn: () => {
    const note = h('p', { className: 'hint' });
    const ta = h('textarea', { className: 'f', rows: 3, placeholder: 'Вставьте ссылку-подписку', ariaLabel: 'Ссылка-подписка' });
    const list = h('div');
    const st = h('div', { className: 'it' });
    const tog = h('input', { type: 'checkbox', className: 'sw', role: 'switch', onchange: async () => { tog.disabled = true; const r = await api.call('vpn', tog.checked ? 'connect' : 'disconnect'); tog.disabled = false; show(r); } });
    const show = (r) => {
      tog.checked = !!r.on;
      note.textContent = r.error || (r.on ? 'Сервер: ' + r.active : r.hasSub ? 'Выберите сервер и включите VPN' : 'Добавьте ссылку-подписку');
      st.replaceChildren(h('span', { className: 'bd' }, h('div', {}, r.on ? 'VPN включён' : 'VPN выключен'), h('small', {}, r.on ? 'Обычные вкладки идут через сервер' : 'Вкладки работают напрямую')));
      list.replaceChildren(...r.servers.map((s) => h('label', { className: 'opt' }, h('span', {}, h('div', {}, s.name), h('small', { style: 'color:var(--muted)' }, s.protocol.toUpperCase())), h('input', { type: 'radio', name: 'vpn-srv', checked: s.i === r.pick, onchange: async () => show(await api.call('vpn', 'pick', s.i)) }))));
    };
    setTimeout(async () => show(await api.call('vpn', 'state')));
    return [
      H('VPN', 'globe'),
      hint('Ссылка-подписка хранится в настройках Interia в зашифрованном виде и не передаётся никому, кроме ядра VPN на этом компьютере.'),
      h('label', { className: 'opt' }, h('span', {}, 'Включить VPN'), tog), st,
      ta, h('div', { className: 'two' }, btn('Сохранить подписку', async () => { const r = await api.call('vpn', 'setSub', ta.value); ta.value = ''; show(r); }), btn('Удалить подписку', async () => show(await api.call('vpn', 'setSub', '')), undefined, 'ghost')),
      list, note,
    ];
  },
  privacy: () => [
    sw('Открывать сайты только по HTTPS', 'privacy.httpsOnly'), sw('Просить сайты не продавать мои данные', 'privacy.gpc'), sw('Удалять историю и куки при выходе', 'privacy.clearOnExit'),
    H('Тёмный вид включён', 'dark'), siteList('dark.sites', 'Таких сайтов нет. Включить тёмный вид можно в «Инструментах».'),
    H('Разрешения сайтов', 'hand'), (() => { const b = h('div'); bind(() => { const e = Object.keys(S.privacy.perms); b.replaceChildren(...(e.length ? e.map((o) => h('div', { className: 'it' }, h('span', { className: 'bd' }, h('div', {}, o.replace(/^https?:\/\//, '')), h('small', {}, `Настроено: ${Object.keys(S.privacy.perms[o]).length}`)), ib('x', 'Забыть разрешения', () => { const p = { ...S.privacy.perms }; delete p[o]; set('privacy.perms', p); syncPanel(); }))) : [hint('Ни один сайт пока ничего не просил.')])); }); return b; })(),
    H('Удалить данные', 'cookie'), h('div', { className: 'two' }, sure('История', 'history'), sure('Куки', 'cookies'), sure('Кэш', 'cache')), hint('После удаления кук придётся заново войти на сайты.'),
  ],
};
// Двойное нажатие вместо диалога: первое взводит, второе удаляет.
function sure(t, what, ask = 'Точно удалить?') { let armed; const b = btn(t, () => { if (!armed) { b.textContent = ask; armed = setTimeout(() => { armed = null; b.textContent = t; }, 2500); } else { clearTimeout(armed); armed = null; b.textContent = t; typeof what === 'function' ? what() : api.call('clear', what); } }); return b; }
function siteList(path, empty) { const b = h('div'); bind(() => { const l = get(path); b.replaceChildren(...(l.length ? l.map((x) => h('div', { className: 'it' }, h('span', { className: 'bd' }, x), ib('x', 'Убрать', () => { set(path, l.filter((y) => y !== x)); syncPanel(); }))) : [hint(empty)])); }); return b; }

/* Списки */
const size = (n) => { const u = ['Б', 'КБ', 'МБ', 'ГБ']; let i = 0; while (n >= 1000 && i < 3) { n /= 1000; i++; } return n.toFixed(i && n < 10 ? 1 : 0).replace('.', ',') + ' ' + u[i]; };
const fav = (x) => h('span', { className: 'fv' }, x.favicon ? h('img', { src: x.favicon, alt: '', onerror: (e) => e.target.replaceWith(ic('globe')) }) : ic('globe'));
const openIt = (url) => (e) => api.call('open', url, { background: e.ctrlKey || e.metaKey || e.button === 1 });
const LISTS = {
  bookmarks: { empty: 'Закладок пока нет. Нажмите звёздочку в адресной строке или Ctrl+D.', row: (x) => h('div', { className: 'it' }, fav(x), h('button', { className: 'bd', title: x.url, onclick: openIt(x.url), onauxclick: openIt(x.url) }, h('div', {}, x.title), h('small', {}, pretty(x.url))), ib('trash-2', 'Удалить', () => api.call('list-remove', 'bookmarks', x.url))) },
  history: { empty: 'Здесь появятся посещённые страницы.', group: (x) => { const d = new Date(x.time), t = new Date(), y = new Date(Date.now() - 864e5); return d.toDateString() === t.toDateString() ? 'Сегодня' : d.toDateString() === y.toDateString() ? 'Вчера' : d.toLocaleDateString('ru', { day: 'numeric', month: 'long', ...(d.getFullYear() !== t.getFullYear() && { year: 'numeric' }) }); }, row: (x) => h('div', { className: 'it' }, h('button', { className: 'bd', title: x.url, onclick: openIt(x.url), onauxclick: openIt(x.url) }, h('div', {}, x.title || pretty(x.url)), h('small', {}, new Date(x.time).toLocaleTimeString('ru', { hour: '2-digit', minute: '2-digit' }) + ' · ' + pretty(x.url))), ib('x', 'Удалить из истории', () => api.call('list-remove', 'history', x.url))) },
  downloads: { empty: 'Скачанные файлы появятся здесь.', row: (x) => {
    const live = x.state === 'progress' || x.state === 'paused', part = x.size ? Math.round((x.got / x.size) * 100) : 0, a = (w) => () => api.call('download', x.id, w);
    const sub = live ? `${x.state === 'paused' ? 'Пауза, ' : ''}${size(x.got)}${x.size ? ' из ' + size(x.size) : ''}` : x.state === 'done' ? size(x.size || x.got) : x.state === 'cancelled' ? 'Отменено' : 'Прервано';
    return h('div', { className: 'it' }, h('span', { className: 'fv' }, ic('file')), h('button', { className: 'bd', title: x.path || x.url, onclick: a('open') }, h('div', {}, x.name), h('small', {}, sub), live && h('div', { className: 'pb', style: `--part:${part}%` })),
      ...(live ? [ib(x.state === 'paused' ? 'play' : 'pause', x.state === 'paused' ? 'Продолжить' : 'Пауза', a(x.state === 'paused' ? 'resume' : 'pause'), { className: 'ib keep' }), ib('x', 'Отменить', a('cancel'), { className: 'ib keep' })] : [x.state === 'done' ? ib('folder-open', 'Показать в папке', a('show')) : ib('rotate-cw', 'Скачать заново', a('retry')), ib('x', 'Убрать из списка', a('remove'))])); } },
  notes: { empty: 'Выделите текст на странице и нажмите «Сохранить в заметки» или «Маркер».', row: (x) => {
    const tx = h('div', { className: 'tx' }, x.kind === 'mark' ? h('mark', {}, x.text) : x.text);
    return h('div', { className: 'note' }, tx, h('div', { className: 'ft' }, h('button', { className: 'src', disabled: !x.url, title: x.url, onclick: openIt(x.url) }, x.url ? x.title || pretty(x.url) : new Date(x.time).toLocaleDateString('ru', { day: 'numeric', month: 'long' })),
      x.kind !== 'mark' && ib('replace', 'Изменить', () => { const a = h('textarea', { value: x.text, onblur: async () => { await api.call('note', x.id, a.value); fill(); } }); tx.replaceWith(a); a.focus(); }), ib('copy', 'Копировать', () => navigator.clipboard.writeText(x.text)), ib('trash-2', 'Удалить', () => api.call('list-remove', 'notes', x.id)))); } },
};
function noteEditor(sc) { const a = h('textarea', { placeholder: 'Новая заметка', ariaLabel: 'Новая заметка', onkeydown: (e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) add(); } }), add = async () => { if (!a.value.trim()) return a.focus(); await api.call('note', null, a.value.trim()); a.value = ''; }; sc.append(a, h('div', { className: 'two', style: 'margin:8px 0 6px' }, btn('Добавить заметку', add, 'plus'))); }
// Содержимое папки рисуется при открытии: перенесённых закладок бывают тысячи.
const openDirs = new Set();
function folder(name, xs, row) {
  const box = h('div'), d = h('details', { className: 'dir', ontoggle: () => { if (d.open) { openDirs.add(name); if (!box.childElementCount) box.append(...xs.map(row)); } else if (!query) openDirs.delete(name); } }, h('summary', {}, ic('folder-open'), h('span', {}, name), h('small', {}, xs.length)), box); d.open = !!query || openDirs.has(name); return d;
}
let fillSeq = 0;
async function fill() {
  const k = drawn, L = LISTS[k]; if (!L) return; const my = ++fillSeq, l = await api.call('list', k, query); if (my !== fillSeq || drawn !== k) return;
  if (k === 'bookmarks' && l.some((x) => x.folder)) { const by = new Map([['', []]]); for (const x of l) { const f = x.folder || ''; by.has(f) || by.set(f, []); by.get(f).push(x); } return $('#list')?.replaceChildren(...[...by].flatMap(([f, xs]) => (!f ? xs.map(L.row) : [folder(f, xs, L.row)]))); }
  const out = []; let g; for (const x of l) { if (L.group) { const n = L.group(x); if (n !== g) { g = n; out.push(h('div', { className: 'day' }, n)); } } out.push(L.row(x)); }
  if (!l.length) out.push(h('p', { className: 'empty' }, S.design.cat && h('img', { src: '../assets/art/cat-sleep.webp', alt: '' }), query ? `Ничего не нашлось по запросу «${query}».` : L.empty));
  if (l.length && !query && k === 'history') out.push(h('div', { className: 'two' }, sure('Очистить историю', 'history')));
  if (l.length && !query && k === 'downloads') out.push(h('div', { className: 'two' }, btn('Очистить список', () => api.call('clear', 'downloads'))));
  $('#list')?.replaceChildren(...out);
}
function listChanged(n) { if (n === 'passwords' && drawn === n && !$('#pwform')) fillPass(); if (LISTS[n] && drawn === n && !$('#list textarea')) fill(); }

/* Обновления */
let upd = { on: false };
/* ---------- Основной браузер ---------- */
let brow = null;
function drawBrowser() {
  const box = $('#brow'), b = brow; if (!box || !b) return;
  box.replaceChildren(h('div', { className: 'who', style: 'margin:0 0 12px' }, h('span', { className: 'bdg' }, ic(b.on ? 'check' : 'browsers')), h('div', {}, h('b', {}, b.on ? 'Interia — основной браузер' : 'Основной браузер'), hint(b.on ? 'Ссылки из других программ открываются здесь.' : b.why || (b.opened ? 'Нажмите «По умолчанию» рядом с Interia в открывшихся параметрах. В Windows 10 выберите Interia в строке «Веб-браузер».' : 'Сейчас ссылки из других программ открывает другой браузер.')), b.error && h('p', { className: 'hint no' }, b.error))),
    ...(b.can && !b.on ? [h('div', { className: 'two', style: 'margin:0 0 14px' }, btn('Сделать основным', async () => { brow = await api.call('browser', 'make'); drawBrowser(); }, 'star', 'pri'))] : []));
}
/* ---------- Профиль на этом компьютере ---------- */
let prof = null, profView = '';
function drawMe() { const b = $('#me'), me = prof?.me; if (!b) return; b.querySelector('.ava')?.remove(); if (me) b.prepend(ava(me)); b.title = me ? me.name : 'Аккаунт'; b.setAttribute('aria-label', b.title); }
async function profAct(err, what, ...a) { const r = await api.call('profile', what, ...a); if (r.state) prof = r.state; if (r.error) { err?.replaceChildren(r.error, r.hint ? ' Подсказка: ' + r.hint : ''); return r; } drawMe(); return r; }
function drawProfile(force) {
  const box = $('#prof'), p = prof; if (!box || !p) return; const key = JSON.stringify(p); if (!force && key === profView) return; profView = key;
  const err = () => h('p', { className: 'hint no', role: 'alert' }), pri = (t, i) => h('button', { type: 'submit', className: 'btn pri' }, i && ic(i), t), form = (f, ...k) => h('form', { className: 'accform', noValidate: true, onsubmit: (e) => { e.preventDefault(); f(); } }, k);
  const f = (o) => h('input', { className: 'f', type: 'password', ...o }), again = () => drawProfile(true);
  const maker = (first) => { const e = err(), x = profileFields(p); return form(async () => { const bad = x.bad(); if (bad) return e.replaceChildren(bad); const r = await profAct(e, 'create', { ...x.value(), fresh: !first }); if (!r.error) again(); }, x.el, e, h('div', { className: 'two' }, pri(first ? 'Зарегистрироваться' : 'Создать и открыть', 'user'))); };
  const fold = (icon, t, make) => { const d = h('details', { className: 'fold', ontoggle: () => { if (d.open && d.childElementCount < 2) d.append(make()); } }, h('summary', {}, ic(icon), t)); return d; };
  if (!p.me) return box.replaceChildren(h('p', {}, 'Создайте профиль с именем, портретом и паролем. Нынешние закладки, вкладки и настройки останутся в нём.'), maker(true), hint('Профиль хранится только на этом компьютере. Почта и интернет не нужны.'),
    fold('plus', 'Профиль для другого человека', () => maker(false)));
  const others = p.list.filter((x) => x.id !== p.id);
  const openRow = (x) => { const e = err(), row = h('div', {}, h('div', { className: 'it' }, ava(x), h('button', { type: 'button', className: 'bd', title: 'Открыть профиль', onclick: async () => {
    if (!x.locked) return profAct(e, 'open', x.id); if (row.querySelector('form')) return; const i = f({ placeholder: 'Пароль', ariaLabel: 'Пароль: ' + x.name }); row.append(form(async () => { await profAct(e, 'open', x.id, i.value); i.select(); }, i, e, h('div', { className: 'two' }, pri('Войти')))); i.focus();
  } }, h('div', {}, x.name)), x.locked && ic('lock')), e); return row; };
  box.replaceChildren(h('div', { className: 'who' }, ava(p.me, 'big'), h('div', {}, h('b', {}, p.me.name), hint(p.me.locked ? 'Вход по паролю' : 'Вход без пароля'))),
    h('div', { className: 'two' }, btn(p.me.locked ? 'Заблокировать' : 'Сменить профиль', () => profAct(null, 'lock'), p.me.locked ? 'lock' : 'user')), hint('Браузер перезапустится и покажет окно входа. Вкладки вернутся.'),
    ...(others.length ? [H('Другие профили', 'browsers'), h('div', { className: 'others' }, others.map(openRow)), (() => { const i = h('input', { type: 'checkbox', className: 'sw', role: 'switch', checked: p.ask, onchange: () => profAct(null, 'ask', i.checked) }); return h('label', { className: 'opt' }, h('span', {}, 'Спрашивать при запуске, кто пользуется'), i); })()] : []),
    fold('plus', 'Добавить профиль', () => maker(false)),
    fold('palette', 'Имя и портрет', () => { const e = err(), x = profileFields(p, p.me, { pass: false }); return form(async () => { const r = await profAct(e, 'edit', x.value()); if (!r.error) again(); }, x.el, e, h('div', { className: 'two' }, pri('Сохранить'))); }),
    fold('lock', p.me.locked ? 'Сменить или убрать пароль' : 'Поставить пароль', () => { const e = err(), old = f({ ariaLabel: 'Нынешний пароль' }), a = f({ autocomplete: 'new-password', placeholder: p.me.locked ? 'Пусто — войти можно будет без пароля' : 'Не меньше 4 знаков' }), b = f({ autocomplete: 'new-password' }), n = h('input', { className: 'f', maxLength: 80 });
      return form(async () => { if (a.value !== b.value) return e.replaceChildren('Пароли не совпадают'); if (!a.value && !p.me.locked) return e.replaceChildren('Введите пароль'); const r = await profAct(e, 'password', old.value, a.value, n.value); if (!r.error) again(); }, p.me.locked && h('label', { className: 'stack' }, 'Нынешний пароль', old), h('label', { className: 'stack' }, 'Новый пароль', a), h('label', { className: 'stack' }, 'Ещё раз', b), h('label', { className: 'stack' }, 'Подсказка для себя', n), e, h('div', { className: 'two' }, pri('Сохранить')), hint('Пароль закрывает вход в профиль, но не шифрует файлы на диске. Восстановить забытый пароль нельзя.')); }),
    fold('trash-2', 'Удалить профиль', () => { const e = err(), i = p.me.locked && f({ placeholder: 'Пароль', ariaLabel: 'Пароль' }); return h('div', {}, hint('Закладки, история, вкладки, настройки и сохранённые пароли этого профиля сотрутся с компьютера.'), i, e, h('div', { className: 'two' }, sure('Удалить', () => profAct(e, 'remove', i ? i.value : ''), 'Удалить навсегда?'))); }));
}
/* ---------- Аккаунт ---------- */
let cloudState = {}, accNote = '', accBad = false, accView = '';
async function cloudAct(b, what, ...a) {
  if (b) b.disabled = true; const r = await api.call('cloud', what, ...a).catch(() => ({ error: 'Не получилось' })); if (b) b.disabled = false;
  if (r.state) cloudState = r.state; accNote = r.error || r.note || ''; accBad = !!r.error; drawAccount(!r.error && !r.note); return r;
}
function drawAccount(force) {
  const box = $('#acc'), c = cloudState; if (!box) return; const view = !c.ready ? 'setup' : c.email ? 'in' : 'out';
  // Форму с введённым текстом не перерисовываем из-за фоновых событий, меняем только строку сообщения.
  const line = () => { const n = $('#accnote'); if (n) { n.textContent = accNote || (view === 'in' ? c.status === 'busy' ? 'Обмениваюсь с облаком…' : c.error || (c.at ? 'Последний обмен: ' + new Date(c.at).toLocaleString('ru', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }) : 'Обмена ещё не было') : c.error || ''); n.classList.toggle('bad', !!(accNote ? accBad : c.error)); n.hidden = !n.textContent; } };
  if (!force && accView === view && box.childElementCount) return line(); accView = view;
  const inp = (o) => h('input', { className: 'f', ...o }), note = h('p', { className: 'hint', id: 'accnote', role: 'status' }), form = (f, ...k) => h('form', { className: 'accform', noValidate: true, onsubmit: (e) => { e.preventDefault(); f(e.submitter); } }, k);
  const pri = (t, i) => h('button', { type: 'submit', className: 'btn pri' }, i && ic(i), t);
  if (view === 'setup') {
    const u = inp({ placeholder: 'https://….supabase.co', ariaLabel: 'Адрес проекта', spellcheck: false }), k = inp({ placeholder: 'sb_publishable_…', ariaLabel: 'Ключ publishable', spellcheck: false });
    box.replaceChildren(h('p', {}, 'С аккаунтом закладки, оформление, питомец и остальные настройки одинаковы на всех ваших компьютерах. Без него браузер работает так же.'), H('Подключить облако', 'cloud'), hint('Нужен бесплатный проект Supabase, один на всех. Как его создать, написано в README, раздел «Обмен между компьютерами».'),
      form((b) => cloudAct(b, 'connect', u.value, k.value), h('label', { className: 'stack' }, 'Адрес проекта', u), h('label', { className: 'stack' }, 'Ключ publishable', k), h('div', { className: 'two' }, pri('Подключить')), note));
  } else if (view === 'out') {
    const e = inp({ type: 'email', autocomplete: 'username', ariaLabel: 'Почта', placeholder: 'name@example.com' }), p = inp({ type: 'password', autocomplete: 'current-password', ariaLabel: 'Пароль', placeholder: 'Не меньше 8 знаков' });
    box.replaceChildren(h('p', {}, 'Войдите, и закладки с настройками станут одинаковыми на всех ваших компьютерах. Это необязательно: браузер работает и без аккаунта.'),
      form((b) => cloudAct(b, 'in', e.value, p.value), h('label', { className: 'stack' }, 'Почта', e), h('label', { className: 'stack' }, 'Пароль', p), h('div', { className: 'two' }, pri('Войти', 'user'), h('button', { type: 'button', className: 'btn', onclick: (x) => cloudAct(x.currentTarget, 'up', e.value, p.value) }, 'Создать аккаунт')), note),
      hint('Если в облаке уже есть ваши настройки, они заменят настройки этого компьютера. Закладки сложатся вместе. Пароли сайтов, история и куки в облако не попадают.'),
      ...(c.builtin ? [] : [H('Облако', 'cloud'), hint(c.url), h('div', { className: 'two' }, btn('Отключить облако', () => cloudAct(null, 'disconnect')))]));
  } else {
    const p = inp({ type: 'password', autocomplete: 'new-password', ariaLabel: 'Новый пароль', placeholder: 'Не меньше 8 знаков' });
    box.replaceChildren(h('div', { className: 'who' }, h('span', { className: 'bdg' }, ic('user')), h('div', {}, h('b', {}, c.email), note)), h('div', { className: 'two' }, h('button', { type: 'button', className: 'btn pri', onclick: (x) => cloudAct(x.currentTarget, 'sync') }, ic('rotate-cw'), 'Обменяться сейчас')),
      H('Что держать одинаковым', 'browsers'), sw('Закладки', 'account.bookmarks'), sw('Настройки, оформление и питомца', 'account.settings'), hint('Пароли сайтов, история и куки остаются только на этом компьютере. Своя картинка на фоне тоже.'),
      H('Новый пароль', 'key'), form((b) => cloudAct(b, 'pass', p.value).then((r) => { if (!r.error) p.value = ''; }), p, h('div', { className: 'two' }, h('button', { type: 'submit', className: 'btn' }, 'Сменить'))),
      H('Выход', 'user'), h('div', { className: 'two' }, btn('Выйти', () => cloudAct(null, 'out')), sure('Удалить аккаунт', () => cloudAct(null, 'forget'), 'Удалить навсегда?')), hint('После выхода закладки и настройки останутся на этом компьютере.'));
  }
  line();
}
function drawUpdate() {
  const box = $('#upd'); if (!box) return; const u = upd, ver = `Interia ${info.version}, Chromium ${info.chrome}`;
  if (u.store) return box.replaceChildren(hint(ver), hint('Эту копию обновляет Microsoft Store.'));
  if (!u.on) return box.replaceChildren(hint(ver), hint('Эта копия не обновляется сама: она распакована из архива. Обновления работают в копии, поставленной установщиком. Как его получить, написано в файле README в архиве с исходниками.'));
  const t = { checking: 'Проверяю…', fresh: 'У вас последняя версия.', found: `Вышла версия ${u.version}.`, loading: `Скачиваю ${u.version}: ${u.part}%`, ready: `Версия ${u.version} скачана и установится, когда вы закроете браузер.`, error: u.error }[u.phase] || '';
  box.replaceChildren(hint(ver), h('p', { className: 'hint', role: 'status' }, t), u.phase === 'loading' && h('div', { className: 'pb', style: `--part:${u.part}%` }) || '', h('div', { className: 'two' }, u.phase === 'ready' ? btn('Перезапустить и обновить', () => api.call('update', 'install'), 'update', 'pri') : u.phase === 'found' ? btn('Скачать', () => api.call('update', 'load'), 'download', 'pri') : btn('Проверить сейчас', () => api.call('update', 'check'), 'rotate-cw')));
}

/* Пароли */
let passSeq = 0;
async function fillPass() {
  const my = ++passSeq, r = await api.call('pw-list', query); if (my !== passSeq || drawn !== 'passwords') return;
  $('#pwtop').replaceChildren(...(r.ok ? [h('div', { className: 'two', style: 'margin:0 0 8px' }, btn('Добавить', () => passForm(), 'plus'))] : [h('p', { className: 'hint no' }, r.error)]), ...(r.weak ? [hint('В системе нет хранилища ключей, поэтому файл с паролями защищён слабо. Установите GNOME Keyring или KWallet.')] : []));
  const rows = r.items.slice(0, 500).map((x) => { const n = h('div', { className: 'it' }, h('span', { className: 'fv' }, ic('key')), h('button', { className: 'bd', title: 'Показать и изменить', onclick: () => passForm(x.id, n) }, h('div', {}, x.host), h('small', {}, x.user || 'Без логина')), ib('user', 'Копировать логин', () => api.call('pw-copy', x.id, 'user')), ib('copy', 'Копировать пароль', () => api.call('pw-copy', x.id, 'pass')), ib('external-link', 'Открыть сайт', openIt(x.url))); return n; });
  if (r.items.length > 500) rows.push(hint(`Показаны первые 500 из ${r.items.length}. Остальные найдёт поиск.`));
  $('#pwlist').replaceChildren(...(rows.length ? rows : [h('p', { className: 'empty' }, S.design.cat && h('img', { src: '../assets/art/cat-sleep.webp', alt: '' }), query ? `Ничего не нашлось по запросу «${query}».` : 'Паролей пока нет. Войдите на сайт, и браузер предложит сохранить пароль, или перенесите их из другого браузера.')]));
}
async function passForm(id, row) {
  $('#pwform')?.remove(); const e = (id && await api.call('pw-get', id)) || { url: '', user: '', pass: '', note: '' }, f = (label, v, p = {}) => { const i = h('input', { className: 'f', value: v, spellcheck: false, autocomplete: 'off', ...p }); return [h('label', { className: 'stack' }, label, i), i]; };
  const [a, url] = f('Сайт', e.url, { placeholder: 'vk.com' }), [b, user] = f('Логин', e.user), pass = h('input', { className: 'f', type: 'password', value: e.pass, ariaLabel: 'Пароль', autocomplete: 'off' }), [d, note] = f('Заметка', e.note || ''), err = h('p', { className: 'hint no', role: 'alert' });
  const eye = ib('eye', 'Показать пароль', () => { const on = pass.type === 'password'; pass.type = on ? 'text' : 'password'; eye.replaceChildren(ic(on ? 'eye-slash' : 'eye')); eye.title = on ? 'Скрыть пароль' : 'Показать пароль'; });
  const close = () => { form.remove(); fillPass(); };
  const form = h('form', { id: 'pwform', onsubmit: async (ev) => { ev.preventDefault(); const r = await api.call('pw-put', { id, url: url.value.trim(), user: user.value.trim(), pass: pass.value, note: note.value }); if (r.error) err.textContent = r.error; else close(); } }, a, b,
    h('div', { className: 'stack' }, 'Пароль', h('div', { className: 'pwrow' }, pass, eye, ib('sparkles', 'Придумать надёжный', async () => { pass.value = await api.call('pw-invent'); pass.type = 'text'; }))), d, err,
    h('div', { className: 'two' }, h('button', { className: 'btn pri' }, 'Сохранить'), h('button', { type: 'button', className: 'btn', onclick: close }, 'Закрыть')), id && h('div', { className: 'two' }, sure('Удалить пароль', async () => { await api.call('pw-remove', id); close(); })));
  if (row) row.after(form); else $('#pwtop').append(form); (id ? pass : url).focus(); form.scrollIntoView({ block: 'nearest' });
}

/* Перенос из другого браузера */
const num = (n, a, b, c) => n.toLocaleString('ru') + ' ' + (n % 10 === 1 && n % 100 !== 11 ? a : n % 10 > 1 && n % 10 < 5 && (n % 100 < 10 || n % 100 > 20) ? b : c);
const PATHS = {
  yandex: ['Откройте Яндекс Браузер, нажмите ☰ и выберите «Пароли и данные».', 'Откройте «Пароли». Если стоит мастер-пароль, введите его.', 'Нажмите ⋮ справа вверху, затем «Экспортировать пароли» и «В текстовый файл».'],
  chrome: ['Откройте в Chrome адрес chrome://password-manager/settings.', 'В строке «Экспорт паролей» нажмите «Скачать файл».'],
  edge: ['Откройте в Edge адрес edge://wallet/passwords.', 'Найдите там кнопку «Экспорт паролей» и нажмите её.'],
  firefox: ['Откройте в Firefox адрес about:logins.', 'Нажмите ⋯ справа вверху и выберите «Экспорт паролей».'],
  other: ['Откройте в прежнем браузере раздел с паролями.', 'Найдите в его меню «Экспорт паролей» и сохраните файл CSV.'],
};
const logo = (x) => { if (!x.brand) return h('b', { className: 'lg', style: `background:${{ yandex: '#fc3f1d', edge: '#0f7ebf', atom: '#1b63e8' }[x.browser] || 'var(--soft)'}` }, { yandex: 'Я', edge: 'e' }[x.browser] || x.name[0]); const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), p = document.createElementNS('http://www.w3.org/2000/svg', 'path'); s.setAttribute('viewBox', '0 0 24 24'); p.setAttribute('d', x.brand[1]); s.append(p); return h('b', { className: 'lg', style: `background:${x.brand[0]}` }, s); };
async function drawImport(box) {
  const l = await api.call('import-sources'), step = h('div');
  const cards = l.map((x) => h('button', { type: 'button', className: 'from', ariaPressed: 'false', onclick: (e) => { cards.forEach((c) => { c.classList.toggle('cur', c === e.currentTarget); c.setAttribute('aria-pressed', c === e.currentTarget); }); chooseImport(x, step); } }, logo(x), h('span', {}, x.name, x.profile && h('small', {}, x.profile))));
  box.replaceChildren(H('Откуда перенести', 'browsers'), l.length ? h('div', { className: 'srcs' }, cards) : hint('Других браузеров на этом компьютере не нашлось. Перенести данные можно файлами.'), step,
    H('Из файла', 'file'), h('div', { className: 'two' }, btn('Закладки (HTML)', () => takeFile('bookmarks', out)), btn('Пароли (CSV)', () => takeFile('passwords', out))), hint('Подходит, если прежний браузер стоит на другом компьютере.'));
  const out = h('div', { className: 'done', role: 'status' }); box.append(out);
  if (l.length === 1) cards[0].click(); else if (!l.length) step.append(...passSteps({ browser: 'other', name: 'другого браузера' }));
}
function passSteps(x) { const out = h('div', { className: 'done', role: 'status' }); return [H('Пароли', 'key'), hint('Браузеры не отдают пароли другим программам, поэтому их нужно сохранить в файл самому:'), h('ol', { className: 'steps' }, (PATHS[x.browser] || PATHS.other).map((t) => h('li', {}, t))), h('div', { className: 'two' }, btn('Выбрать файл с паролями', () => takeFile('passwords', out), 'key')), out]; }
async function takeFile(what, out) {
  const r = await api.call('import-file', what); if (!r) return;
  if (r.error) return out.replaceChildren(h('p', { className: 'no' }, r.error));
  const line = (t) => h('p', {}, ic('check'), h('span', {}, t));
  if (what === 'bookmarks') return out.replaceChildren(line(r.added ? 'Добавлено: ' + num(r.added, 'закладка', 'закладки', 'закладок') : 'Все эти закладки уже есть'));
  const b = btn('Удалить файл с паролями', async () => { const ok = await api.call('import-forget'); note.textContent = ok ? 'Файл удалён.' : 'Файл не удалился. Удалите его вручную.'; if (ok) b.remove(); }, 'trash-2'), note = hint('В файле пароли лежат открытым текстом. Он больше не нужен.');
  out.replaceChildren(line((r.added ? 'Добавлено: ' + num(r.added, 'пароль', 'пароля', 'паролей') : 'Новых паролей в файле нет') + (r.skipped ? `. Уже были: ${r.skipped}` : '')), note, h('div', { className: 'two' }, b));
}
async function chooseImport(x, step) {
  const my = (step.my = {}); step.replaceChildren(h('p', { className: 'hint' }, 'Смотрю, что можно взять…')); const r = await api.call('import-look', x.id); if (step.my !== my) return;
  if (r.error) return step.replaceChildren(h('p', { className: 'hint no' }, r.error));
  const KINDS = [['bookmarks', 'Закладки с папками', (n) => num(n, 'закладка', 'закладки', 'закладок')], ['history', 'История', (n) => (n >= 5000 ? 'последние 5 000 страниц' : num(n, 'страница', 'страницы', 'страниц'))], ['sites', 'Частые сайты на новую вкладку', (n) => num(n, 'плитка', 'плитки', 'плиток')]];
  const box = {}, out = h('div', { className: 'done', role: 'status' });
  const rows = KINDS.map(([k, t, f]) => { const n = r[k]; box[k] = h('input', { type: 'checkbox', className: 'sw', role: 'switch', checked: !!n && k !== 'sites', disabled: !n, onchange: () => { b.disabled = !Object.values(box).some((i) => i.checked); } }); return h('label', { className: 'opt' }, h('span', {}, t, h('small', { className: n === null ? 'no' : '' }, n === null ? 'Не читается. Закройте ' + x.name + ' и выберите его снова' : n ? f(n) : 'Пусто')), box[k]); });
  const b = btn('Перенести', async () => {
    b.disabled = true; const d = await api.call('import-run', x.id, Object.fromEntries(Object.entries(box).map(([k, i]) => [k, i.checked]))); b.disabled = false;
    if (d.error) return out.replaceChildren(h('p', { className: 'no' }, d.error));
    out.replaceChildren(...KINDS.filter(([k]) => k in d).map(([k, t, f]) => h('p', { className: d[k] === null ? 'no' : '' }, ic(d[k] === null ? 'x' : 'check'), h('span', {}, d[k] === null ? t + ': не получилось' : d[k] ? `${t}: добавлено ${d[k].toLocaleString('ru')}` : t + ': всё уже здесь'))));
  }, 'import', 'pri'); b.disabled = !Object.values(box).some((i) => i.checked);
  step.replaceChildren(H('Что перенести', 'import'), ...rows, h('div', { className: 'two' }, b), out, ...passSteps(x));
}
