// usage: node tools/shot.js <page> <w> <h> <outdir> <poses.json>
const { chromium } = require('playwright');
const fs = require('fs');
(async () => {
  const [page_, w, h, out, posesF] = process.argv.slice(2);
  const poses = JSON.parse(fs.readFileSync(posesF, 'utf8'));
  fs.mkdirSync(out, { recursive: true });
  const b = await chromium.launch({ args: ['--enable-unsafe-webgpu', '--enable-unsafe-swiftshader', '--use-webgpu-adapter=swiftshader', '--ignore-gpu-blocklist', ...(process.env.CLOG ? ['--enable-logging=stderr'] : [])], ...(process.env.CLOG ? { dumpio: true } : {}) });
  const p = await b.newPage({ viewport: { width: +w, height: +h }, deviceScaleFactor: 1 });
  p.on('console', (m) => { if (m.type() === 'error' || m.text().startsWith('BENCH')) console.log('console:', m.text()); });
  p.on('pageerror', (e) => console.log('pageerror:', e.message));
  const t0 = Date.now();
  await p.goto(`http://localhost:8124/${page_}?capture&w=${w}&h=${h}${process.env.QS || ''}`);
  await p.waitForFunction(() => window.__ready || window.__err, null, { timeout: 900000, polling: 500 });
  const err = await p.evaluate(() => window.__err);
  if (err) { console.log('ERR', err); await b.close(); process.exit(1); }
  console.log('ready in', (Date.now() - t0) / 1000, 's');
  for (const ps of poses) {
    const t1 = Date.now();
    if (ps.pre_js) await p.evaluate(ps.pre_js);
    let b64;
    if (ps.fly !== undefined) {
      for (let k = ps.pre ?? 90; k > 0; k--) await p.evaluate((a) => window.__fly(a[0], a[1], 1), [ps.fly - k * (ps.dt || 1 / 30), ps.dt || 1 / 30]);
      b64 = await p.evaluate((a) => window.__fly(a[0], a[1], 0), [ps.fly, ps.dt || 1 / 30]);
    } else if (ps.poi !== undefined) b64 = await p.evaluate((a) => window.__poi(...a), [ps.poi, ps.t || 20, ps.warm ?? 60]);
    else b64 = await p.evaluate((a) => window.__shot(...a), [ps.x, ps.y, ps.z, ps.yaw, ps.pitch, ps.t || 20, ps.warm ?? 60]);
    const raw = `${out}/${ps.name}.rgba`;
    fs.writeFileSync(raw, Buffer.from(b64, 'base64'));
    require('child_process').execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', `${w}x${h}`, '-i', raw, '-frames:v', '1', `${out}/${ps.name}.png`]);
    fs.unlinkSync(raw);
    console.log(ps.name, (Date.now() - t1) / 1000, 's');
  }
  await b.close();
})();
