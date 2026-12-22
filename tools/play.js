// Plays the game headless through the ?capture hooks: node tools/play.js <page> <script.js> <outdir> [w h]
// The script is a module exporting async ({ page, sim, put, shot, log }) => {}
const { chromium } = require('playwright'); const fs = require('fs'), cp = require('child_process'), path = require('path');
(async () => {
  const [pg, sc, out, w = 960, h = 540] = process.argv.slice(2); fs.mkdirSync(out, { recursive: true });
  const b = await chromium.launch({ args: ['--enable-unsafe-webgpu', '--enable-unsafe-swiftshader'] });
  const [vw, vh] = (process.env.PHONE || '').split('x').map(Number); // PHONE=844x390: a touch screen of that size
  const page = await b.newPage(vw ? { viewport: { width: vw, height: vh }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 } : { viewport: { width: 1280, height: 720 } }); const seen = new Set();
  const log = (...a) => console.log(...a);
  page.on('console', (m) => { const t = m.text().slice(0, 600); if (m.type() === 'error' && !seen.has(t)) { seen.add(t); log('console:', t); } });
  page.on('pageerror', (e) => log('pageerror:', e.stack.slice(0, 500)));
  // generated terrain and meshes are kept by tools/serve.js between runs, keyed by the shader that made them
  if (!process.env.NOCACHE) await page.addInitScript(() => {
    window.__memo = async (name, key, f) => {
      let h = 2166136261; for (let i = 0; i < key.length; i++) h = Math.imul(h ^ key.charCodeAt(i), 16777619); const u = `/.cache/${name}-${(h >>> 0).toString(36)}`;
      const F32 = name === 'dens' || name === 'height', r = await fetch(u);
      if (r.ok) { const b = await r.arrayBuffer(); return F32 ? new Float32Array(b) : new Uint8Array(b); }
      const a = await f(); for (let o = 0; o < a.byteLength || !o; o += 1 << 24) await fetch(`${u}?at=${o}`, { method: 'PUT', body: new Uint8Array(a.buffer, a.byteOffset + o, Math.min(1 << 24, a.byteLength - o)) }); await fetch(`${u}?done=${a.byteLength}`, { method: 'PUT' }); return a;
    };
  });
  if (process.env.LVL) await page.addInitScript((l) => { try { localStorage.abyssal = l; } catch {} }, process.env.LVL); // LVL=2: Low quality, much faster here
  const t0 = Date.now();
  await page.goto(`http://localhost:8124/${pg}?capture&w=${w}&h=${h}${process.env.FULL ? '' : '&quick'}${process.env.QS || ''}`);
  let last = ''; const tm = setInterval(async () => { try { const x = await page.evaluate(() => document.getElementById('s').textContent); if (x !== last) { log(((Date.now() - t0) / 1000).toFixed(0) + ' s', last = x); } } catch {} }, 500);
  await page.waitForFunction(() => window.__ready || document.body.className === 'l e', null, { timeout: 1800000, polling: 1000 });
  clearInterval(tm); log('ready in', (Date.now() - t0) / 1000, 's', await page.evaluate(() => document.getElementById('s').textContent));
  const sim = (n, dt, keys, draw) => page.evaluate((a) => window.__sim(...a), [n, dt, keys, draw]);
  const put = (...a) => page.evaluate((a) => window.__put(...a), a);
  const shot = async (name, x, y, z, yaw, pitch, t = 30, torch = 0) => {
    const s = await page.evaluate((a) => window.__shot(...a), [x, y, z, yaw, pitch, t, torch]); const raw = path.join(out, name + '.rgba');
    fs.writeFileSync(raw, Buffer.from(s, 'base64'));
    cp.execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', `${w}x${h}`, '-i', raw, '-frames:v', '1', path.join(out, name + '.png')]); fs.unlinkSync(raw); log('shot', name);
  };
  try { await require(path.resolve(sc))({ page, sim, put, shot, log, out }); } catch (e) { log('script failed:', e.stack); }
  await b.close();
})();
