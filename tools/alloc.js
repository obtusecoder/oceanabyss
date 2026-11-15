// Measures JS heap allocations made by the steady-state render loop (sampling heap profiler via CDP).
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch({ args: ['--enable-unsafe-webgpu', '--enable-unsafe-swiftshader'] });
  const p = await b.newPage({ viewport: { width: 320, height: 180 } });
  p.on('pageerror', (e) => console.log('pageerror', e.message));
  await p.goto('http://localhost:8124/dev.html?offscreen&w=128&h=72&nots' + (process.argv[2] || ''));
  await p.waitForFunction(() => document.getElementById('msg').style.display === 'none', null, { timeout: 600000 });
  await p.evaluate(() => new Promise((r) => { let n = 0; const k = () => (++n < 7000 ? requestAnimationFrame(k) : r()); requestAnimationFrame(k); })); // JIT warm-up (long enough for V8 to fully tier up the per-frame functions)
  const c = await p.context().newCDPSession(p);
  await c.send('HeapProfiler.enable');
  await c.send('HeapProfiler.collectGarbage');
  const f0 = await p.evaluate(() => new Promise((r) => { let n = 0; const s = performance.now(); const k = () => (++n < 30 ? requestAnimationFrame(k) : r(n / ((performance.now() - s) / 1000))); requestAnimationFrame(k); }));
  console.log('loop fps (swiftshader, 128x72):', f0.toFixed(1));
  await c.send('HeapProfiler.startSampling', { samplingInterval: 16, includeObjectsCollectedByMajorGC: true, includeObjectsCollectedByMinorGC: true });
  const frames = await p.evaluate(() => new Promise((r) => { let n = 0; const k = () => (++n < 600 ? requestAnimationFrame(k) : r(n)); requestAnimationFrame(k); }));
  const { profile } = await c.send('HeapProfiler.stopSampling');
  const by = {};
  const walk = (n, stack) => {
    const name = (n.callFrame.functionName || '(anon)') + (n.callFrame.url ? ':' + (n.callFrame.lineNumber + 1) + ':' + n.callFrame.columnNumber : '[native]');
    const st = stack.concat(name);
    if (n.selfSize) { const key = st.slice(-3).join(' > '); by[key] = (by[key] || 0) + n.selfSize; }
    n.children.forEach((ch) => walk(ch, st));
  };
  walk(profile.head, []);
  const tot = Object.values(by).reduce((a, b2) => a + b2, 0);
  console.log('frames measured:', frames, ' total sampled bytes:', tot, ' per frame ≈', (tot / frames).toFixed(1));
  Object.entries(by).sort((a, b2) => b2[1] - a[1]).slice(0, 25).forEach(([k, v]) => console.log(String(v).padStart(8), k));
  await b.close();
})();
