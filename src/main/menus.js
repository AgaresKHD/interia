const { Menu, clipboard, shell, app } = require('electron');
const { searchURL, ENGINES } = require('./address');

const short = (s, n = 32) => { s = s.replace(/\s+/g, ' ').trim(); return (s.length > n ? s.slice(0, n - 1) + '…' : s).replace(/&/g, '&&'); };
const SEP = { type: 'separator' };

module.exports = function menus(ctx) {
  const T = () => ctx.tabs;
  const popup = (tpl, at) => Menu.buildFromTemplate(tpl.filter(Boolean)).popup({ window: ctx.win, ...(at || {}) });
  const host = (u) => { try { return new URL(u).hostname; } catch { return ''; } };
  const toggle = (path, arr, h) => ctx.set(path, arr.includes(h) ? arr.filter((x) => x !== h) : [...arr, h]);

  function application() {
    const act = (label, accelerator, click, extra) => ({ label, accelerator, click: () => click(), ...extra });
    const nums = Array.from({ length: 9 }, (_, i) => act('Вкладка ' + (i + 1), 'CmdOrCtrl+' + (i + 1), () => { const l = T().list, t = i === 8 ? l.at(-1) : l[i]; if (t) T().activate(t.id); }, { visible: false }));
    const alias = (acc, f) => act(acc, acc, f, { visible: false });
    Menu.setApplicationMenu(Menu.buildFromTemplate([
      ...(process.platform === 'darwin' ? [{ role: 'appMenu' }] : []),
      { label: 'Файл', submenu: [
        act('Новая вкладка', 'CmdOrCtrl+T', () => T().create()), act('Юля Громова (помощник)', undefined, () => T().create('interia://assistant/')), act('Приватная вкладка', 'CmdOrCtrl+Shift+N', () => T().create(null, { private: true })),
        act('Вернуть закрытую', 'CmdOrCtrl+Shift+T', () => T().reopen()), act('Закрыть вкладку', 'CmdOrCtrl+W', () => T().active && T().close(T().activeId)),
        SEP, act('Печать', 'CmdOrCtrl+P', () => T().active?.view.webContents.print()), act('Снимок страницы', 'CmdOrCtrl+Shift+S', () => ctx.shot()),
        ...nums, alias('CmdOrCtrl+F4', () => T().close(T().activeId)),
      ] },
      { role: 'editMenu', label: 'Правка' },
      { label: 'Вид', submenu: [
        act('Адресная строка', 'CmdOrCtrl+L', () => ctx.focusAddress()), alias('Alt+D', () => ctx.focusAddress()), alias('F6', () => ctx.focusAddress()),
        act('Найти на странице', 'CmdOrCtrl+F', () => ctx.find()), alias('F3', () => ctx.find()),
        act('Обновить', 'CmdOrCtrl+R', () => T().reload()), alias('F5', () => T().reload()), act('Обновить без кэша', 'CmdOrCtrl+Shift+R', () => T().reload(true)),
        act('Назад', 'Alt+Left', () => T().back()), act('Вперёд', 'Alt+Right', () => T().forward()),
        act('Следующая вкладка', 'Ctrl+Tab', () => T().step(1)), act('Предыдущая вкладка', 'Ctrl+Shift+Tab', () => T().step(-1)),
        SEP, act('Крупнее', 'CmdOrCtrl+Plus', () => T().zoom(T().active, 1)), alias('CmdOrCtrl+=', () => T().zoom(T().active, 1)), act('Мельче', 'CmdOrCtrl+-', () => T().zoom(T().active, -1)), act('Обычный размер', 'CmdOrCtrl+0', () => T().zoom(T().active, 0)),
        SEP, act('Боковая панель', 'CmdOrCtrl+B', () => ctx.toUI('panel-toggle')), act('Дизайн', 'CmdOrCtrl+,', () => ctx.toUI('panel-open', 'design')),
        act('История', 'CmdOrCtrl+H', () => ctx.toUI('panel-open', 'history')), act('Загрузки', 'CmdOrCtrl+J', () => ctx.toUI('panel-open', 'downloads')),
        act('Закладки', 'CmdOrCtrl+Shift+O', () => ctx.toUI('panel-open', 'bookmarks')), act('В закладки', 'CmdOrCtrl+D', () => ctx.star()),
        act('Перевести страницу', 'CmdOrCtrl+Shift+E', () => ctx.translatePage()), act('Режим чтения', 'F9', () => ctx.reader()), act('Две страницы рядом', 'CmdOrCtrl+Shift+D', () => ctx.split()), act('Тёмный вид сайта', 'CmdOrCtrl+Shift+K', () => ctx.dark()),
        act('Во весь экран', 'F11', () => ctx.win.setFullScreen(!ctx.win.isFullScreen())),
        act('Инструменты разработчика', 'F12', () => T().active?.view.webContents.toggleDevTools()), alias('CmdOrCtrl+Shift+I', () => T().active?.view.webContents.toggleDevTools()),
      ] },
    ]));
  }
  function main(at) {
    const t = T().active, wc = t?.view?.webContents;
    popup([
      { label: 'Новая вкладка', accelerator: 'CmdOrCtrl+T', click: () => T().create() },
      { label: 'Приватная вкладка', accelerator: 'CmdOrCtrl+Shift+N', click: () => T().create(null, { private: true }) },
      { label: 'Вернуть закрытую вкладку', accelerator: 'CmdOrCtrl+Shift+T', enabled: T().closed.length > 0, click: () => T().reopen() }, SEP,
      { label: 'Найти на странице', accelerator: 'CmdOrCtrl+F', click: () => ctx.find() },
      { label: 'Масштаб: ' + Math.round((wc?.getZoomFactor() || 1) * 100) + '%', submenu: [{ label: 'Крупнее', click: () => T().zoom(t, 1) }, { label: 'Мельче', click: () => T().zoom(t, -1) }, { label: '100%', click: () => T().zoom(t, 0) }] },
      { label: t?.translated ? 'Вернуть оригинал страницы' : 'Перевести страницу', accelerator: 'CmdOrCtrl+Shift+E', click: () => ctx.translatePage() },
      { label: t?.reader ? 'Закрыть режим чтения' : 'Режим чтения', accelerator: 'F9', click: () => ctx.reader() },
      { label: T().paired(t?.id) ? 'Убрать вторую страницу' : 'Две страницы рядом', accelerator: 'CmdOrCtrl+Shift+D', click: () => ctx.split() },
      { label: t?.dark ? 'Обычный вид сайта' : 'Тёмный вид сайта', accelerator: 'CmdOrCtrl+Shift+K', click: () => ctx.dark() },
      { label: 'Видео поверх окон', click: () => ctx.pip() }, SEP,
      { label: 'Снимок всей страницы', click: () => ctx.fullShot() },
      { label: 'Снимок страницы', accelerator: 'CmdOrCtrl+Shift+S', click: () => ctx.shot() },
      { label: 'Сохранить как PDF', click: () => ctx.pdf() },
      { label: 'Печать…', accelerator: 'CmdOrCtrl+P', click: () => wc?.print() }, SEP,
      ...[['tools', 'Инструменты'], ['design', 'Дизайн браузера'], ['bookmarks', 'Закладки'], ['history', 'История'], ['downloads', 'Загрузки'], ['notes', 'Заметки'], ['passwords', 'Пароли'], ['import', 'Перенос из другого браузера']].map(([k, label]) => ({ label, click: () => ctx.toUI('panel-open', k) })), SEP,
      { label: 'Инструменты разработчика', accelerator: 'F12', click: () => wc?.toggleDevTools() },
      { label: 'Сбросить дизайн', click: () => ctx.resetDesign() },
      { label: 'О браузере', click: () => ctx.about() },
      { label: 'Выйти', click: () => app.quit() },
    ], at);
  }
  function tab(id, at) {
    const t = T().get(id); if (!t) return;
    const i = T().list.indexOf(t), others = T().list.filter((x) => x !== t && !x.pinned), right = T().list.slice(i + 1).filter((x) => !x.pinned);
    popup([
      { label: 'Новая вкладка рядом', click: () => T().create(null, { index: i + 1, private: t.private }) },
      { label: 'Дублировать', click: () => T().duplicate(t) },
      { label: 'Показать рядом с открытой', enabled: id !== T().activeId && !T().paired(id), click: () => ctx.split(id) },
      { label: t.pinned ? 'Открепить' : 'Закрепить', click: () => T().pin(t) },
      { label: t.muted ? 'Включить звук' : 'Выключить звук', click: () => T().mute(t) }, SEP,
      { label: ctx.settings().design.tabs === 'top' ? 'Показать вкладки слева' : 'Показать вкладки сверху', click: () => ctx.set('design.tabs', ctx.settings().design.tabs === 'top' ? 'left' : 'top') }, SEP,
      { label: 'Закрыть', click: () => T().close(id) },
      { label: 'Закрыть остальные', enabled: others.length > 0, click: () => { T().activate(id); others.forEach((x) => T().close(x.id)); } },
      { label: 'Закрыть те, что дальше', enabled: right.length > 0, click: () => right.forEach((x) => T().close(x.id)) },
    ], at);
  }
  function site(at) {
    const t = T().active, h = host(t?.url || ''), s = ctx.settings(); if (!h || t.url.startsWith('interia:')) return;
    const origin = new URL(t.url).origin, perms = s.privacy.perms[origin] || {}, on = !s.adblock.allow.includes(h);
    const names = ctx.permNames;
    popup([
      { label: t.error ? 'Страница не загрузилась' : t.url.startsWith('https:') ? 'Соединение защищено' : 'Соединение не защищено', enabled: false },
      { label: `Заблокировано запросов: ${t.blocked}`, enabled: false }, SEP,
      { label: 'Блокировать рекламу здесь', type: 'checkbox', checked: on && s.adblock.on, enabled: s.adblock.on, click: () => { toggle('adblock.allow', s.adblock.allow, h); T().reload(); } },
      { label: 'Панель над выделенным текстом здесь', type: 'checkbox', checked: !s.sel.off.includes(h) && s.sel.enabled, enabled: s.sel.enabled, click: () => toggle('sel.off', s.sel.off, h) },
      ...(Object.keys(perms).length ? [SEP, ...Object.entries(perms).map(([k, v]) => ({ label: `${names[k] || k}: ${v === 'allow' ? 'разрешено' : 'запрещено'}`, submenu: [['allow', 'Разрешить'], ['deny', 'Запретить'], [null, 'Спрашивать']].map(([val, label]) => ({ label, type: 'radio', checked: val === v, click: () => ctx.setPerm(origin, k, val) })) }))] : []), SEP,
      { label: 'Удалить данные этого сайта', click: async () => { await t.view.webContents.session.clearStorageData({ origin }); T().reload(); ctx.toast('Куки и данные сайта удалены'); } },
    ], at);
  }
  function page(t, p) {
    const wc = t.view.webContents, sel = p.selectionText.trim(), s = ctx.settings(), h = host(t.url), ed = p.editFlags, open = (url, o) => T().create(url, { index: T().list.indexOf(t) + 1, private: t.private, opener: t.id, ...o });
    const web = /^https?:/.test(p.linkURL), tpl = [];
    if (p.misspelledWord) tpl.push(...(p.dictionarySuggestions.length ? p.dictionarySuggestions.slice(0, 5).map((w) => ({ label: w, click: () => wc.replaceMisspelling(w) })) : [{ label: 'Нет вариантов', enabled: false }]), { label: 'Добавить в словарь', click: () => wc.session.addWordToSpellCheckerDictionary(p.misspelledWord) }, SEP);
    if (web) tpl.push({ label: 'Открыть в новой вкладке', click: () => open(p.linkURL, { active: false }) }, { label: 'Открыть рядом', click: () => { const x = open(p.linkURL, { active: false }); T().activate(t.id); ctx.split(x.id); } }, { label: 'Открыть в приватной вкладке', click: () => open(p.linkURL, { private: true }) }, { label: 'Скачать по ссылке', click: () => wc.downloadURL(p.linkURL) });
    if (p.linkURL) tpl.push({ label: 'Копировать ссылку', click: () => clipboard.writeText(p.linkURL) }, SEP);
    if (p.mediaType === 'image' && p.srcURL) tpl.push({ label: 'Открыть картинку', enabled: /^https?:/.test(p.srcURL), click: () => open(p.srcURL) }, { label: 'Сохранить картинку', click: () => wc.downloadURL(p.srcURL) }, { label: 'Копировать картинку', click: () => wc.copyImageAt(p.x, p.y) }, SEP);
    if (p.mediaType === 'video') tpl.push({ label: 'Видео поверх окон', click: () => ctx.pip() }, SEP);
    if (p.isEditable) tpl.push({ label: 'Отменить', enabled: ed.canUndo, click: () => wc.undo() }, { label: 'Вырезать', enabled: ed.canCut, click: () => wc.cut() }, { label: 'Копировать', enabled: ed.canCopy, click: () => wc.copy() }, { label: 'Вставить', enabled: ed.canPaste, click: () => wc.paste() }, { label: 'Вставить без оформления', enabled: ed.canPaste, click: () => wc.pasteAndMatchStyle() }, { label: 'Выделить всё', click: () => wc.selectAll() }, SEP);
    else if (sel) tpl.push({ label: 'Копировать', click: () => wc.copy() });
    if (sel) tpl.push({ label: `Перевести «${short(sel, 24)}»`, click: () => p.frame?.send('page:cmd', 'translate-selection') }, { label: `Искать «${short(sel, 24)}» в ${ENGINES[s.general.engine].name}`, click: () => open(searchURL(sel, s.general.engine)) }, SEP);
    if (!sel && !p.linkURL && !p.isEditable && p.mediaType === 'none') tpl.push(
      { label: 'Назад', enabled: wc.navigationHistory.canGoBack(), click: () => T().back(t) }, { label: 'Вперёд', enabled: wc.navigationHistory.canGoForward(), click: () => T().forward(t) }, { label: 'Обновить', click: () => T().reload() }, SEP,
      { label: t.translated ? 'Вернуть оригинал' : 'Перевести страницу', click: () => ctx.translatePage() }, { label: t.reader ? 'Закрыть режим чтения' : 'Режим чтения', click: () => ctx.reader() }, { label: 'Сохранить страницу…', click: () => ctx.savePage(t) }, { label: 'Снимок страницы', click: () => ctx.shot() }, SEP);
    if (h && /^http/.test(t.url)) {
      tpl.push({ label: 'Панель над выделенным текстом', type: 'checkbox', checked: s.sel.enabled && !s.sel.off.includes(h), enabled: s.sel.enabled, click: () => toggle('sel.off', s.sel.off, h) });
      if (s.adblock.on && !s.adblock.allow.includes(h)) tpl.push({ label: 'Заблокировать элемент', click: () => ctx.blockElement(t, p.x, p.y) });
    }
    tpl.push({ label: 'Посмотреть код', click: () => { wc.inspectElement(p.x, p.y); } });
    popup(tpl);
  }
  return { application, main, tab, site, page, popup };
};
