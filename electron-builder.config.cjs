// Установщик для Windows с обновлениями. На GitHub адрес репозитория подставляется сам.
const [owner, repo] = (process.env.GITHUB_REPOSITORY || '').split('/');
module.exports = {
  appId: 'app.interia.browser', productName: 'Interia', asar: true, npmRebuild: false,
  directories: { output: 'release', buildResources: 'src/assets' },
  files: ['src/**/*', 'licenses/**/*', 'package.json'],
  win: { target: [{ target: 'nsis', arch: ['x64'] }], icon: 'src/assets/icon.ico' },
  nsis: { oneClick: true, perMachine: false, deleteAppDataOnUninstall: false, artifactName: 'Interia-Setup-${version}.${ext}', shortcutName: 'Interia' },
  publish: owner && repo ? { provider: 'github', owner, repo, releaseType: 'release' } : null,
};
