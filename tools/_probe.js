const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch({ args: ['--enable-unsafe-webgpu', '--enable-unsafe-swiftshader'] });
  const p = await b.newPage();
  await p.goto('http://localhost:8124/dev.html?capture&w=320&h=180');
  await p.waitForFunction(() => window.__ready || window.__err, null, { timeout: 600000 });
  console.log(await p.evaluate(() => [[0,0],[0,20],[100,0],[0,100],[-100,0],[0,-100],[300,300],[-800,500],[420,-560]].map(([x,z]) => [x,z,+window.__gnd(x,z).toFixed(1)].join(':')).join('  ')));
  await b.close();
})();
