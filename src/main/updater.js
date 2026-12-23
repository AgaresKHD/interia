// Обновления. Работают в копии, поставленной установщиком: рядом с ней лежит app-update.yml с адресом репозитория.
const { app } = require('electron');
const fs = require('fs');
const path = require('path');

module.exports = function makeUpdater({ settings, changed, toast, updater }) {
  const st = { on: false, store: !!process.windowsStore, phase: '', version: '', part: 0, error: '', time: 0 };
  const go = (x) => { Object.assign(st, x); changed(); };
  let up = updater || null;
  if (!up && app.isPackaged && !process.windowsStore && process.platform === 'win32' && fs.existsSync(path.join(process.resourcesPath, 'app-update.yml'))) try { up = require('electron-updater').autoUpdater; } catch (e) { console.error('Обновления недоступны:', e.message); }
  if (up) {
    app.setAppUserModelId('app.interia.browser'); // как у ярлыка установщика, иначе Windows не покажет уведомления
    st.on = true; up.autoDownload = false; up.autoInstallOnAppQuit = true; up.logger = null;
    up.on('checking-for-update', () => go({ phase: 'checking', error: '' }));
    up.on('update-not-available', () => go({ phase: 'fresh', time: Date.now() }));
    up.on('update-available', (i) => { go({ phase: 'found', version: i.version, time: Date.now() }); if (settings().general.update) load(); });
    up.on('download-progress', (p) => { const part = Math.round(p.percent); if (part !== st.part) go({ phase: 'loading', part }); });
    up.on('update-downloaded', (i) => { go({ phase: 'ready', version: i.version, part: 100 }); toast(`Interia ${i.version} скачана и установится, когда вы закроете браузер`); });
    up.on('error', () => go({ phase: 'error', error: st.phase === 'loading' ? 'Новая версия не скачалась. Попробую ещё раз позже' : 'Не удалось проверить обновления' }));
  }
  function load() { if (st.phase !== 'found') return; go({ phase: 'loading', part: 0 }); up.downloadUpdate().catch(() => {}); }
  function check() { if (up && !['checking', 'loading', 'ready'].includes(st.phase)) up.checkForUpdates()?.catch(() => {}); }
  if (up) { setTimeout(() => settings().general.update && check(), 15e3); setInterval(() => settings().general.update && check(), 6 * 36e5); }
  return { state: () => st, check, load, install: () => { if (st.phase === 'ready') up.quitAndInstall(true, true); } };
};
