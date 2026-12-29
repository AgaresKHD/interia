// node scripts/pack.mjs <win32|darwin|linux> <x64|arm64> [папка]
import { packager } from '@electron/packager';
import path from 'node:path';
const [platform = 'win32', arch = 'x64', out = 'release'] = process.argv.slice(2);
const root = path.resolve(import.meta.dirname, '..');
const res = await packager({
  dir: root, name: 'Interia', platform, arch, out: path.resolve(root, out), overwrite: true, asar: { unpack: '*.node' }, prune: true,
  icon: path.join(root, 'src/assets/icon'), appBundleId: 'app.interia.browser',
  ignore: [/^\/(cloud|test|scripts|release|screenshots)($|\/)/, /^\/(README|package-lock)/, /^\/src\/vendor($|\/)/],
  // ядро VPN для Windows и Linux лежит рядом с программой, а не в архиве: его нужно запускать как файл
  extraResource: platform === 'win32' || platform === 'linux' ? [path.join(root, 'src/vendor/xray', platform === 'win32' ? 'win' : 'linux')] : [],
  protocols: [{ name: 'Interia', schemes: ['http', 'https'] }],
  win32metadata: { ProductName: 'Interia', FileDescription: 'Interia' },
});
console.log('Готово:', res.join(', '));
