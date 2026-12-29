// Установщик для Windows с обновлениями. На GitHub адрес репозитория подставляется сам.
// Если заданы STORE_*, собирается пакет для Microsoft Store: подпись и обновления тогда берёт на себя магазин.
const [owner, repo] = (process.env.GITHUB_REPOSITORY || '').split('/');
const { STORE_IDENTITY, STORE_PUBLISHER, STORE_PUBLISHER_NAME, STORE_APP_NAME } = process.env;
module.exports = {
  appId: 'app.interia.browser', productName: 'Interia', asar: true, npmRebuild: false,
  asarUnpack: ['node_modules/koffi/**', 'node_modules/@koromix/**'], // библиотека, которая двигает курсор в режиме наглости: системный модуль нельзя запустить из архива
  directories: { output: 'release', buildResources: 'src/assets' },
  files: ['src/**/*', '!src/assets/appx', '!src/vendor/**', 'licenses/**/*', 'package.json'], // ядро VPN кладётся рядом с программой, а не в архив
  linux: { extraResources: [{ from: 'src/vendor/xray/linux', to: 'linux' }] },
  win: { target: [{ target: 'nsis', arch: ['x64'] }], icon: 'src/assets/icon.ico', extraResources: [{ from: 'src/vendor/xray/win', to: 'win' }] },
  nsis: { oneClick: true, perMachine: false, deleteAppDataOnUninstall: false, artifactName: 'Interia-Setup-${version}.${ext}', shortcutName: 'Interia', include: 'scripts/installer.nsh' },
  ...(STORE_IDENTITY ? { appx: { identityName: STORE_IDENTITY, publisher: STORE_PUBLISHER, publisherDisplayName: STORE_PUBLISHER_NAME, displayName: STORE_APP_NAME || 'Interia', applicationId: 'Interia', backgroundColor: '#231534', languages: ['ru-RU'], artifactName: 'Interia-Store-${version}.${ext}' } } : {}),
  publish: owner && repo && !STORE_IDENTITY ? { provider: 'github', owner, repo, releaseType: 'release' } : null,
};
