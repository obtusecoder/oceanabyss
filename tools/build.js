// Inlines WGSL + JS into a single self-contained index.html (minified).
const fs = require('fs'), path = require('path');
const { minify } = require('terser');
const R = (p) => fs.readFileSync(path.join(__dirname, '..', p), 'utf8');
const wgslMin = (s) => s.replace(/\/\/[^\n]*/g, '').replace(/\s+/g, ' ')
  .replace(/ ?([{}()\[\];,:=<>+\-*\/&|!?@.]) ?/g, '$1').replace(/->/g, '->').trim();
(async () => {
  const dev = process.argv.includes('--dev');
  const W = {};
  for (const n of ['common', 'world', 'bake', 'scene', 'post']) W[n] = dev ? R(`src/wgsl/${n}.wgsl`) : wgslMin(R(`src/wgsl/${n}.wgsl`));
  let js = `const WGSL_COMMON=${JSON.stringify(W.common + '\n')},WGSL_WORLD=${JSON.stringify(W.world + '\n')},WGSL_BAKE=${JSON.stringify(W.bake)},WGSL_SCENE=${JSON.stringify(W.scene)},WGSL_POST=${JSON.stringify(W.post)};\n` + R('src/main.js');
  if (!dev) js = (await minify(js, { ecma: 2020, compress: { passes: 2 }, mangle: true })).code;
  let html = R('src/shell.html').replace('/*JS*/', () => js);
  if (!dev) html = html.replace(/\n/g, '').replace(/>\s+</g, '><');
  const out = path.join(__dirname, '..', dev ? 'dev.html' : 'index.html');
  fs.writeFileSync(out, html);
  const zlib = require('zlib');
  console.log(path.basename(out), html.length, 'bytes', '(gzip', zlib.gzipSync(html).length + ')');
})();
