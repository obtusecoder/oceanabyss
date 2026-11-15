// compile all WGSL modules in SwiftShader and print every diagnostic
const { chromium } = require('playwright'); const fs = require('fs');
(async () => {
  const R = (n) => fs.readFileSync(__dirname + '/../src/wgsl/' + n + '.wgsl', 'utf8');
  const c = R('common');
  const wd = R('world'); const mods = { bake: c + wd + R('bake'), scene: c + wd + R('scene'), post: c + wd + R('post') };
  const b = await chromium.launch({ args: ['--enable-unsafe-webgpu', '--enable-unsafe-swiftshader'] });
  const p = await b.newPage(); await p.goto('http://localhost:8124/src/shell.html');
  const out = await p.evaluate(async (mods) => {
    const a = await navigator.gpu.requestAdapter(); const d = await a.requestDevice(); const r = [];
    for (const k in mods) { const m = d.createShaderModule({ code: mods[k] }); const i = await m.getCompilationInfo(); for (const x of i.messages) r.push(`${k}:${x.lineNum - (k==='bake'||k==='scene'||k==='post' ? mods[k].split('\n').length - mods[k].split('\n').length : 0)}:${x.linePos} ${x.type} ${x.message}`); }
    return r;
  }, mods);
  const cl = c.split('\n').length - 1;
  console.log('(common has', cl, 'lines)'); console.log(out.join('\n') || 'OK'); await b.close();
})();
