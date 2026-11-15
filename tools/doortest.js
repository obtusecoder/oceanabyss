// Swims the camera through galleon doorways in the live loop (offscreen mode) and reports progress.
const { chromium } = require('playwright');
// [name, start (ship-local), target, axis index, plane value to cross, sign]
const tests = [
  ['gun deck aft door (x=-14)', [-9, -1.9, 0], [-18.5, -1.9, 0], 0, -15, -1],
  ['wardroom door (x=-12, weather deck)', [-8, 1.1, 0], [-16, 1.1, 0], 0, -13, -1],
  ['great cabin door (x=-20)', [-16.5, 1.1, 0], [-23.5, 1.1, 0], 0, -21, -1],
  ['corridor cabin door', [-17.5, -2.1, 0.5], [-17.5, -2.1, 3.2], 2, 2.0, 1],
  ['hold fore door (x=12)', [8, -5.0, 0], [16, -5.0, 0], 0, 13, 1],
  ['hold breach out to the sand (port)', [5, -4.4, -2.0], [5, -4.4, -12.0], 2, -7.5, -1],
  ['empty gun port out of the gun deck (starboard)', [1.0, -1.9, 3.5], [1.0, -1.9, 10.0], 2, 7.0, 1],
  ['great cabin stern window', [-26.0, 1.65, 0.0], [-34.0, 1.65, 0.0], 0, -29.5, -1],
  ['gap between frames in the breach', [6.3, -4.6, -3.0], [6.3, -4.6, -11.0], 2, -7.0, -1],
];
(async () => {
  for (const [name, a, z, ax, pl, sg] of tests.slice(+(process.argv[2] || 0), +(process.argv[3] || 99))) {
    const b = await chromium.launch({ args: ['--enable-unsafe-webgpu', '--enable-unsafe-swiftshader'] });
    const p = await b.newPage({ viewport: { width: 320, height: 180 } });
    await p.goto('http://localhost:8124/dev.html?offscreen&w=64&h=36&nots', { timeout: 120000 });
    await p.waitForFunction(() => window.__cam && document.getElementById('msg').style.display === 'none', null, { timeout: 600000 });
    const r = await p.evaluate(async ([a, z]) => {
      const A = window.__toWorld(...a), Z = window.__toWorld(...z);
      const c = window.__cam; c[0] = A[0]; c[1] = A[1]; c[2] = A[2]; c[5] = c[6] = c[7] = 0;
      const dx = Z[0] - A[0], dy = Z[1] - A[1], dz = Z[2] - A[2];
      c[3] = Math.atan2(dx, -dz); c[4] = Math.atan2(dy, Math.hypot(dx, dz));
      await new Promise((r) => setTimeout(r, 1500));
      return [A, Z];
    }, [a, z]);
    await p.keyboard.down('KeyW');
    await p.waitForTimeout(2600);
    await p.keyboard.up('KeyW');
    const end = await p.evaluate(() => Array.from(window.__cam).slice(0, 3));
    const loc = await p.evaluate((e) => window.__toLocal(...e), end);
    const ok = (loc[ax] - pl) * sg > 0;
    console.log(name.padEnd(36), 'end local', loc.map((v) => v.toFixed(2)).join(','), ok ? 'PASSED THROUGH' : 'BLOCKED');
    await b.close();
  }
})();
