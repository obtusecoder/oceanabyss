// Bundles src/*.js into the single self-contained ../index.html
//   npm run build            minified
//   npm run build:readable   unminified, for debugging
//   npm run build:dev        ../dev.html: unminified, for debugging and the verification tools
import { readFileSync, writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { transformSync } from 'esbuild';

const here = path.dirname(fileURLToPath(import.meta.url));
const FILES = ['quality.js', 'offline.js', 'math.js', 'shaders.js', 'air.js', 'reef.js', 'fish.js', 'outer.js', 'world.js', 'ship.js', 'growth.js', 'galleon.js', 'wrecks.js', 'relics.js', 'village.js', 'monuments.js', 'caves.js', 'puzzles.js', 'life.js', 'fauna.js', 'school.js', 'critters.js', 'hard.js', 'game.js', 'saves.js', 'keys.js', 'sky.js', 'deep.js', 'more.js', 'story.js', 'land.js', 'map.js', 'reel.js', 'quest.js', 'pad.js', 'touch.js', 'photo.js', 'wild.js', 'main.js', 'audio.js', 'bench.js']; // concatenation order matters
const dev = process.argv.includes('--dev'), readable = dev || process.argv.includes('--readable');
const out = dev ? 'dev.html' : 'index.html';

let js = FILES.map((f) => readFileSync(path.join(here, 'src', f), 'utf8')).join('\n');
// the version on the start screen: raise it in package.json with every update that is pushed (1.4.0-test.1 shows as 1.4 test 1)
const version = JSON.parse(readFileSync(path.join(here, 'package.json'), 'utf8')).version.replace('.0', '').replace('-test.', ' test ');
const tpl = readFileSync(path.join(here, 'template.html'), 'utf8').replace('__VERSION__', version);
// everything runs inside one async function; startup errors are shown on screen
const wrap = (body) => `(async()=>{${body}\n})().catch(e=>{console.error(e);document.body.className='l e';document.getElementById('s').textContent=(e.cause?'':'Failed to start: ')+e.message});`;

let html;
if (readable) {
  html = tpl.replace('/*SCRIPT*/', () => wrap(js));
} else {
  // shrink the WGSL inside /*wgsl*/ template literals, then minify the JS and the page's CSS
  const minWgsl = (s) => s.replace(/\/\/[^\n]*/g, '').replace(/\s+/g, ' ').replace(/([-+]) (?=[-+])/g, '$1\u0001').replace(/ ?([{}()\[\];,:=+\-*\/<>&|!%@]) ?/g, '$1').replace(/\u0001/g, ' ').trim(); // '- -x' keeps its space: '--' is a token of its own, and Firefox refuses it
  js = js.replace(/\/\*wgsl\*\/`([^`]*)`/g, (_, w) => '`' + minWgsl(w) + '`');
  const code = transformSync(wrap(js), { minify: true, target: 'es2022', legalComments: 'none' }).code.trim();
  const css = (_, s) => '<style>' + transformSync(s, { loader: 'css', minify: true }).code.trim();
  html = tpl.replace(/<style>([^]*?)(?=<\/style>)/, css).replace(/>\s+</g, '><').replace('/*SCRIPT*/', () => code).replace(/<script>\s+/, '<script>').replace(/\s+<\/script>/, '</script>');
}
writeFileSync(path.join(here, '..', out), html);
const gz = gzipSync(Buffer.from(html), { level: 9 }).length;
console.log(`${out}: ${(html.length / 1024).toFixed(1)} kB${readable ? ' (readable)' : ''}, ${(gz / 1024).toFixed(1)} kB gzipped`);
