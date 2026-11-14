const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch({ args: ['--enable-unsafe-webgpu', '--enable-unsafe-swiftshader'] });
  const p = await b.newPage({ viewport: { width: 640, height: 360 } });
  p.on('console', (m) => console.log('console:', m.text().slice(0, 300)));
  p.on('pageerror', (e) => console.log('pageerror:', e.message));
  await p.goto('http://localhost:8124/dev.html?capture&w=640&h=360' + (process.argv[2] || ''));
  await p.waitForFunction(() => window.__ready || window.__err, null, { timeout: 900000, polling: 500 });
  console.log('ready'); try { console.log(await p.evaluate(process.argv[3] || '1')); } catch (e) { console.log('EVALERR', e.message.slice(0,300)); } await new Promise((r) => setTimeout(r, 3000)); console.log('idle ok', await p.evaluate(() => window.__err));
  await b.close();
})();
