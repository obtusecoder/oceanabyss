// Draws the game's icon (the Merrow's bell in a shaft of light) and writes ../icon-*.png: node tools/icon.mjs
import { deflateSync, crc32 } from 'node:zlib'; import { writeFileSync } from 'node:fs';
const cl = (x, a = 0, b = 1) => Math.min(Math.max(x, a), b), ss = (a, b, x) => { const t = cl((x - a) / (b - a)); return t * t * (3 - 2 * t); }, mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
// half the bell's width at height y (-1 rim, 1 crown), or -1 outside
const prof = (y) => (y < -1 || y > 1 ? -1 : y > 0.72 ? 0.46 * Math.sqrt(cl(1 - ((y - 0.72) / 0.28) ** 2)) : 0.46 + 0.05 * (0.72 - y) + 0.36 * Math.pow(cl((0.1 - y) / 1.1), 2.2));
function px(u, v) { // u, v: -1 to 1, v up
  let c = mix([2, 14, 24], [10, 84, 104], ss(-1.1, 1.1, v)); const sh = Math.exp(-(((u - 0.12 * (v - 1)) / (0.34 + 0.22 * (1 - v))) ** 2)) * ss(-1.2, 1, v); c = mix(c, [150, 232, 226], sh * 0.62);
  for (const [a, w, k] of [[-0.62, 0.07, 0.16], [0.66, 0.09, 0.14]]) c = mix(c, [150, 232, 226], Math.exp(-(((u - a - 0.35 * a * (1 - v)) / w) ** 2)) * ss(-0.6, 1, v) * k);
  const X = u / 0.56, Y = (v + 0.02) / 0.56, w = prof(Y), ring = Math.abs(Math.hypot(X, Y - 1.13) - 0.13) - 0.05, clap = Math.hypot(X, Y + 1.06) - 0.17; const gold = (l) => mix([54, 30, 14], [255, 214, 120], cl(l));
  if (clap < 0) c = gold(0.35 - X * 1.4); if (ring < 0) c = gold(0.62 - X * 1.6);
  if (Math.abs(X) < w) { const n = X / w; let l = 0.55 - 0.42 * n - 0.35 * n * n + 0.35 * Math.exp(-(((n + 0.42) / 0.16) ** 2)); if (Math.abs(Y + 0.62) < 0.035 || Math.abs(Y - 0.5) < 0.028) l -= 0.24; if (Y < -0.86) l += 0.14; c = gold(l + 0.12 * Y); }
  return c;
}
for (const n of [180, 192, 512]) {
  const raw = Buffer.alloc((n * 3 + 1) * n), q = 4; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const s = [0, 0, 0]; for (let i = 0; i < q * q; i++) { const c = px((x + ((i % q) + 0.5) / q) / n * 2 - 1, 1 - (y + ((i / q | 0) + 0.5) / q) / n * 2); for (let k = 0; k < 3; k++) s[k] += c[k] / q / q; } for (let k = 0; k < 3; k++) raw[y * (n * 3 + 1) + 1 + x * 3 + k] = cl(Math.round(s[k]), 0, 255); }
  const ch = (t, d) => { const b = Buffer.concat([Buffer.from(t), d]), l = Buffer.alloc(4), c = Buffer.alloc(4); l.writeUInt32BE(d.length); c.writeUInt32BE(crc32(b)); return Buffer.concat([l, b, c]); }, h = Buffer.alloc(13); h.writeUInt32BE(n, 0); h.writeUInt32BE(n, 4); h[8] = 8; h[9] = 2;
  writeFileSync(new URL(`../icon-${n}.png`, import.meta.url), Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), ch('IHDR', h), ch('IDAT', deflateSync(raw, { level: 9 })), ch('IEND', Buffer.alloc(0))]));
}
