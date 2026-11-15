// Renders camera poses with the ?capture hooks and writes PNGs (SwiftShader WebGPU, no display needed).
// usage: node tools/shot.js <page> <w> <h> <outdir> <poses.json>
//   pose: { name, pose: i } (one of the built-in viewpoints) or { name, x, y, z, yaw, pitch }, optional t (time, s)
const { chromium } = require('playwright'); const fs = require('fs'); const cp = require('child_process');
(async () => {
  const [pg, w, h, out, pf] = process.argv.slice(2);
  const poses = JSON.parse(fs.readFileSync(pf, 'utf8'));
  fs.mkdirSync(out, { recursive: true });
  const b = await chromium.launch({ args: ['--enable-unsafe-webgpu', '--enable-unsafe-swiftshader'] });
  const p = await b.newPage({ viewport: { width: 640, height: 360 } });
  p.on('console', (m) => { if (m.type() === 'error') console.log('console:', m.text().slice(0, 300)); });
  p.on('pageerror', (e) => console.log('pageerror:', e.message));
  const t0 = Date.now();
  await p.goto(`http://localhost:8124/${pg}?capture&w=${w}&h=${h}${process.env.QS || ''}`, { timeout: 120000 });
  await p.waitForFunction(() => window.__ready, null, { timeout: 1800000, polling: 1000 });
  console.log('ready in', (Date.now() - t0) / 1000, 's');
  const base = await p.evaluate(() => window.__poses());
  console.log('ship', JSON.stringify(await p.evaluate(() => window.__ship && window.__ship())));
  for (const ps of poses) {
    const t1 = Date.now();
    let a;
    if (ps.pose !== undefined) { const q = base[ps.pose]; const dx = q[3] - q[0], dy = q[4] - q[1], dz = q[5] - q[2]; a = [q[0], q[1], q[2], Math.atan2(dx, -dz), Math.atan2(dy, Math.hypot(dx, dz))]; }
    else if (ps.tx !== undefined) { // above: metres over the seabed; look at (tx, ty above its seabed, tz)
      const y = ps.above !== undefined ? await p.evaluate((q) => window.__h(q[0], q[1]) + q[2], [ps.x, ps.z, ps.above]) : ps.y;
      const ty = await p.evaluate((q) => window.__h(q[0], q[1]) + q[2], [ps.tx, ps.tz, ps.ty]);
      const dx = ps.tx - ps.x, dy = ty - y, dz = ps.tz - ps.z; a = [ps.x, y, ps.z, Math.atan2(dx, -dz), Math.atan2(dy, Math.hypot(dx, dz))];
    } else a = [ps.x, ps.above !== undefined ? await p.evaluate((q) => window.__h(q[0], q[1]) + q[2], [ps.x, ps.z, ps.above]) : ps.y, ps.z, ps.yaw, ps.pitch];
    const b64 = await p.evaluate((a) => window.__shot(...a), [...a, ps.t ?? 30, ps.torch ?? 0]);
    const raw = `${out}/${ps.name}.rgba`; fs.writeFileSync(raw, Buffer.from(b64, 'base64'));
    cp.execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', `${w}x${h}`, '-i', raw, '-frames:v', '1', `${out}/${ps.name}.png`]);
    fs.unlinkSync(raw);
    console.log(ps.name, (Date.now() - t1) / 1000, 's');
  }
  await b.close();
})();
