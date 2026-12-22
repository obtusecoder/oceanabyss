// Opens the real page (no ?capture), dives in, swims and reports errors: node tools/live.js <page> <screenshot.png>
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch({ args: ['--enable-unsafe-webgpu', '--enable-unsafe-swiftshader'] }), page = await b.newPage({ viewport: { width: 256, height: 144 } }), seen = new Set(), log = console.log;
  page.on('console', (m) => { const t = m.text().slice(0, 400); if (m.type() === 'error' && !/404/.test(t) && !seen.has(t)) { seen.add(t); log('console:', t); } }); page.on('pageerror', (e) => log('pageerror:', e.stack.slice(0, 400)));
  await page.addInitScript(() => { window.__memo = async (name, key, f) => { let h = 2166136261; for (let i = 0; i < key.length; i++) h = Math.imul(h ^ key.charCodeAt(i), 16777619); const u = `/.cache/${name}-${(h >>> 0).toString(36)}`, r = await fetch(u); if (r.ok) { const b = await r.arrayBuffer(); return name === 'dens' || name === 'height' ? new Float32Array(b) : new Uint8Array(b); } const a = await f(); await fetch(u, { method: 'PUT', body: a }); return a; }; });
  const t0 = Date.now(), at = () => ((Date.now() - t0) / 1000).toFixed(0) + ' s';
  await page.goto(`http://localhost:8124/${process.argv[2]}?quick`);
  await page.waitForFunction(() => /^(m|m f|l e)$/.test(document.body.className), null, { timeout: 400000, polling: 500 });
  log(at(), await page.evaluate(() => [document.body.className, document.getElementById('s').textContent].join(' | ')));
  await page.evaluate(() => document.getElementById('d').click()); await page.keyboard.press('KeyH'); await page.keyboard.down('KeyW');
  await page.waitForTimeout(+process.env.SECS * 1000 || 25000); await page.keyboard.up('KeyW');
  log(at(), await page.evaluate(() => [document.body.className, document.getElementById('i').textContent, document.getElementById('dp').textContent + ' m', document.getElementById('pg').textContent].join(' | ')));
  if (process.argv[3]) await page.screenshot({ path: process.argv[3], timeout: 60000 }).catch((e) => log('no screenshot:', e.message.slice(0, 80)));
  await b.close();
})();
