// Двигает настоящий курсор. Нужно только питомцу в режиме наглости, поэтому библиотека загружается при первом включении.
const { screen } = require('electron');
let push = null, tried = false;
function open() {
  if (tried) return push; tried = true;
  try {
    const koffi = require('koffi');
    if (process.platform === 'win32') {
      const f = koffi.load('user32.dll').func('int __stdcall SetCursorPos(int x, int y)');
      push = (x, y) => { const p = screen.dipToScreenPoint({ x: Math.round(x), y: Math.round(y) }); return !!f(p.x, p.y); };
    } else if (process.platform === 'darwin') {
      const cg = koffi.load('/System/Library/Frameworks/CoreGraphics.framework/CoreGraphics'), P = koffi.struct('CGPoint', { x: 'double', y: 'double' }), f = cg.func('CGWarpMouseCursorPosition', 'int', [P]), g = cg.func('CGAssociateMouseAndMouseCursorPosition', 'int', ['int']);
      push = (x, y) => { const r = f({ x, y }); g(1); return r === 0; };
    } else if (process.env.DISPLAY && !process.env.WAYLAND_DISPLAY) {
      const x11 = koffi.load('libX11.so.6'), d = x11.func('void *XOpenDisplay(const char *)')(null), root = x11.func('unsigned long XDefaultRootWindow(void *)')(d), f = x11.func('int XWarpPointer(void *, unsigned long, unsigned long, int, int, unsigned int, unsigned int, int, int)'), flush = x11.func('int XFlush(void *)');
      push = (x, y) => { const p = screen.dipToScreenPoint ? screen.dipToScreenPoint({ x: Math.round(x), y: Math.round(y) }) : { x, y }; f(d, 0, root, 0, 0, 0, 0, Math.round(p.x), Math.round(p.y)); flush(d); return true; };
    }
  } catch (e) { console.error('Курсор двигать не получится:', e.message); push = null; }
  return push;
}
module.exports = { can: () => !!open(), move(x, y) { try { return !!open()?.(x, y); } catch { push = null; return false; } } };
