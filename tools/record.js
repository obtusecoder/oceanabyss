// Renders fly-through segments frame-by-frame (fixed dt) and encodes mp4 + keeps PNG frames.
// usage: node tools/record.js <page> <w> <h> <outdir> <fps> <start:dur,...>
const { chromium } = require('playwright'); const fs = require('fs'); const cp = require('child_process');
(async () => {
  const [pg, w, h, out, fps, segs] = process.argv.slice(2);
  fs.mkdirSync(out, { recursive: true });
  const b = await chromium.launch({ args: ['--enable-unsafe-webgpu', '--enable-unsafe-swiftshader'] });
  const p = await b.newPage({ viewport: { width: 640, height: 360 } });
  p.on('console', (m) => { if (m.type() === 'error') console.log('console:', m.text().slice(0, 200)); });
  await p.goto(`http://localhost:8124/${pg}?capture&w=${w}&h=${h}${process.env.QS || ''}`);
  await p.waitForFunction(() => window.__ready || window.__err, null, { timeout: 900000, polling: 500 });
  const dt = 1 / +fps; let n = 0;
  for (const s of segs.split(',')) {
    const [t0, dur] = s.split(':').map(Number);
    for (let k = 90; k > 0; k--) await p.evaluate((a) => window.__fly(a[0], a[1], 1), [t0 - k * dt, dt]); // settle fish
    for (let t = t0; t < t0 + dur - 1e-6; t += dt) {
      const b64 = await p.evaluate((a) => window.__fly(a[0], a[1], 0), [t, dt]);
      const raw = `${out}/f.rgba`; fs.writeFileSync(raw, Buffer.from(b64, 'base64'));
      const name = `${out}/frame_${String(n++).padStart(4, '0')}.png`;
      cp.execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', `${w}x${h}`, '-i', raw, '-frames:v', '1', name]);
      if (n % 10 === 0) console.log('frame', n, 't', t.toFixed(2));
    }
  }
  fs.rmSync(`${out}/f.rgba`, { force: true });
  cp.execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', fps, '-i', `${out}/frame_%04d.png`, '-c:v', 'libx264', '-crf', '16', '-pix_fmt', 'yuv420p', `${out}/flythrough.mp4`]);
  console.log('done', n); await b.close();
})();
