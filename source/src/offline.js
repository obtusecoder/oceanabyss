// ============================================================================
// playing without a connection: on the web page (not in a downloaded index.html) a small service worker, ../sw.js, keeps the
// last version seen. It also makes the game installable: a phone's home screen, or an app window on a computer.
// ============================================================================
const PWA = { on: /^https?:$/.test(location.protocol) && isSecureContext && 'serviceWorker' in navigator && (!/[?&]capture/.test(location.search) || /[?&]pwa/.test(location.search)), ask: null, ready: false, app: matchMedia('(display-mode: standalone)').matches || !!navigator.standalone, draw() {} };
if (PWA.on) {
  for (const [rel, href] of [['manifest', 'manifest.webmanifest'], ['icon', 'icon-192.png'], ['apple-touch-icon', 'icon-180.png']]) { const l = document.createElement('link'); l.rel = rel; l.href = href; document.head.append(l); }
  navigator.serviceWorker.register('sw.js').then(() => navigator.serviceWorker.ready).then(() => { PWA.ready = true; PWA.draw(); }).catch(() => 0);
  addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); PWA.ask = e; PWA.draw(); }); addEventListener('appinstalled', () => { PWA.app = true; PWA.ask = null; PWA.draw(); });
  if (PWA.app) navigator.storage?.persist?.().catch(() => 0); // an installed game's saves are not cleared to make room
}
