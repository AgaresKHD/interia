// «Сделать основным браузером». Windows не даёт программе назначить себя самой: Interia записывается в список браузеров
// и открывает нужную страницу параметров, а последнюю кнопку нажимает человек.
const { app, shell } = require('electron');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFile } = require('child_process');

const PROG = 'InteriaHTML', EXT = ['.htm', '.html', '.shtml', '.xhtml', '.pdf', '.svg'], VER = 1;
const ABOUT = 'Фиолетовый браузер с питомцем, переводчиком и настройкой дизайна';
/** Записи реестра в виде .reg-файла. Всё в HKCU, права администратора не нужны. Удаляет их scripts/installer.nsh. */
function regText(exe) {
  const q = (s) => '"' + String(s).replace(/\\/g, '\\\\').replace(/"/g, '\\"') + '"', out = ['Windows Registry Editor Version 5.00', ''];
  const key = (k, v) => { out.push(`[HKEY_CURRENT_USER\\Software\\${k}]`); for (const [n, x] of Object.entries(v)) out.push(`${n ? q(n) : '@'}=${typeof x === 'number' ? 'dword:' + x.toString(16).padStart(8, '0') : q(x)}`); out.push(''); };
  const C = 'Clients\\StartMenuInternet\\Interia', icon = `${exe},0`;
  key('RegisteredApplications', { Interia: `Software\\${C}\\Capabilities` });
  key(C, { '': 'Interia' }); key(C + '\\DefaultIcon', { '': icon }); key(C + '\\shell\\open\\command', { '': `"${exe}"` }); key(C + '\\InstallInfo', { IconsVisible: 1 });
  key(C + '\\Capabilities', { ApplicationName: 'Interia', ApplicationDescription: ABOUT, ApplicationIcon: icon });
  key(C + '\\Capabilities\\StartMenu', { StartMenuInternet: 'Interia' });
  key(C + '\\Capabilities\\URLAssociations', { http: PROG, https: PROG });
  key(C + '\\Capabilities\\FileAssociations', Object.fromEntries(EXT.map((e) => [e, PROG])));
  key(`Classes\\${PROG}`, { '': 'Interia', 'URL Protocol': '' }); key(`Classes\\${PROG}\\DefaultIcon`, { '': icon });
  key(`Classes\\${PROG}\\Application`, { ApplicationName: 'Interia', ApplicationIcon: icon, AppUserModelId: 'app.interia.browser' });
  // После «--» браузер не примет параметров: в адресе из чужой программы они могли бы оказаться.
  key(`Classes\\${PROG}\\shell\\open\\command`, { '': `"${exe}" -- "%1"` });
  for (const e of EXT) key(`Classes\\${e}\\OpenWithProgids`, { [PROG]: '' });
  return out.join('\r\n');
}
const run = (f, a) => new Promise((ok, no) => execFile(f, a, { windowsHide: true, timeout: 15000 }, (e) => (e ? no(e) : ok())));

module.exports = function makeDefault({ profiles, installed }) {
  const win = process.platform === 'win32', exe = process.execPath, mark = `${VER}|${exe}`;
  async function register() {
    const f = path.join(os.tmpdir(), `interia-${process.pid}.reg`);
    try { fs.writeFileSync(f, '\ufeff' + regText(exe), 'utf16le'); await run(path.join(process.env.SystemRoot || 'C:\\Windows', 'System32\\reg.exe'), ['import', f]); }
    finally { fs.rm(f, { force: true }, () => {}); }
    try { require('koffi').load('shell32.dll').func('void __stdcall SHChangeNotify(int, uint, void *, void *)')(0x08000000, 0, null, null); } catch {} // Windows сразу перечитает список
    profiles.reg = mark;
  }
  /** Установленная копия записывается сама, чтобы Interia была в списке браузеров Windows. Распакованная из архива только по кнопке. */
  function start() {
    if (!win || !app.isPackaged || process.windowsStore) return;
    const old = profiles.reg, gone = old && !fs.existsSync(old.slice(old.indexOf('|') + 1));
    if ((installed && old !== mark) || gone) register().catch((e) => console.error('Не удалось записаться в список браузеров:', e.message));
  }
  async function state() {
    if (!app.isPackaged) return { can: false, why: 'Работает в собранном браузере, а не при запуске из исходников.' };
    let on = false;
    try { on = process.platform === 'linux' ? app.isDefaultProtocolClient('https') : path.resolve((await app.getApplicationInfoForProtocol('https://')).path).toLowerCase() === path.resolve(process.platform === 'darwin' ? exe.replace(/\/Contents\/MacOS\/.*$/, '') : exe).toLowerCase(); } catch {}
    return { can: true, on, win };
  }
  async function make() {
    if (!app.isPackaged) return state();
    if (!win) { for (const p of ['http', 'https']) app.setAsDefaultProtocolClient(p); return state(); }
    if (!process.windowsStore) try { await register(); } catch (e) { console.error(e.message); return { ...(await state()), error: 'Windows не дала записать Interia в список браузеров' }; }
    await shell.openExternal('ms-settings:defaultapps' + (process.windowsStore ? '' : '?registeredAppUser=Interia')).catch(() => shell.openExternal('ms-settings:defaultapps'));
    return { ...(await state()), opened: true };
  }
  return { state, make, start };
};
module.exports.regText = regText; module.exports.EXT = EXT; module.exports.PROG = PROG;
