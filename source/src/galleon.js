// ============================================================================
// the galleon's visible model: hard-edged geometry built plank by plank over the hull functions in ship.js (which also
// feed the collision grid, so what you see is what you bump into). Ship-local metres: +x bow, +y up, +z port.
// Vertex: position, normal + open-water visibility, uv in metres (u along the grain, v across the plank from its edge),
// material, a random number per piece, and two spare bytes.
// Materials: 0 tarred hull oak, 1 deck oak, 2 iron, 3 rope, 4 canvas, 5 gilded carving, 6 cabin wood, 7 glass, 8 brass,
// 9 stone, 10 ochre paint, 11 cloth / leather / books (colour from the random number)
// ============================================================================
const OAK = 0, DECK = 1, IRON = 2, ROPE = 3, CANVAS = 4, GILT = 5, FINE = 6, GLASS = 7, BRASS = 8, STONE = 9, OCHRE = 10, CLOTH = 11;
// openings in the sides, both sides alike: x centre, half width, y from, y to
const SIDEPORTS = [...[-9.5, -6, -2.5, 1, 4.5, 8, 11.5].map((x) => [x, 0.45, -2.3, -1.5]), ...[-23.5, -17.5].map((x) => [x, 0.4, -2.25, -1.55]), ...[-24.5, -22.3].map((x) => [x, 0.6, 1.1, 2.3]), ...[-25, -23.1, -21.2].map((x) => [x, 0.5, 4.25, 5.35])];
// stern windows: z centre, half width, y from, y to, leaded (closed) or broken out (open)
const STERNW = [[-3.2, 0.5, 0.9, 2.4, 1], [-1.6, 0.5, 0.9, 2.4, 0], [0, 0.5, 0.9, 2.4, 1], [1.6, 0.5, 0.9, 2.4, 0], [3.2, 0.5, 0.9, 2.4, 1], [-1.7, 0.5, 4.15, 5.35, 1], [0, 0.5, 4.15, 5.35, 0], [1.7, 0.5, 4.15, 5.35, 1], [-1.6, 0.45, -2.3, -1.5, 0], [1.6, 0.45, -2.3, -1.5, 0]];
// breaches: side, x, y, half length, half height. ship.js cuts the same ones into the collision shape: two holes in the
// hull, the planking gone from the ribs on the port quarter, and two places where the bulwark and its rail are smashed
const BREACH = [[-1, 5, -4.7, 3.1, 2.3], [1, 20.5, -1.4, 2.3, 1.8], [1, -16.6, -4.7, 2.5, 1.5], [1, -3.9, 1.25, 1.8, 0.95], [-1, 10.2, 1.3, 1.7, 0.9]];
const inBreach = (x, y, sd, k = 1) => BREACH.some(([s, a, b, c, d]) => s === sd && ((x - a) / (c * k)) ** 2 + ((y - b) / (d * k)) ** 2 < 1);
// the deck droops towards the places where it has rotted through (the same in ship.js)
const droop = (x, y, z) => { let d = 0; for (const [a, b, c, e, f] of DECKROT) if (f === y) d = min(d, -0.26 * sstep(1.9, 0.95, hypot((x - a) / c, (z - b) / e))); return d; };
const GUNX = [-9.5, -2.5, 4.5, 11.5]; // ports that still have their gun run out
const HATCHES = [[2.5, 6.5, 1.7, 0], [9.4, 12, 1.3, 0], [9.4, 12, 1.3, -3.3], [-10.6, -8.2, 1.2, 0], [-10.6, -8.2, 1.2, -3.3], [2.8, 6.2, 1.5, -3.3], [-24.6, -22.4, 1, 3.2]]; // x from, x to, half width, deck
const DECKROT = [[-4, -3.4, 2.1, 1.5, 0], [20, 2.2, 2.3, 1.9, 2.8]]; // rotted through: x, z, rx, rz, deck
// posts on the centreline: x, foot, head. They stand on solid deck between the hatches, each under a deck beam
const POSTS = [[-17.5, -3.18, -0.4], ...[-7.7, -3.5, 2.1, 7.7].flatMap((x) => [[x, -6.18, -3.7], [x, -3.18, -0.4]])];
const BULKS = [[14, 0, 2.8], [-12, 0, 3.2], [-20, 0, 3.2], [-20, 3.2, 6.1], [-14, -3.3, 0], [13, -3.3, 0], [-12, -6.3, -3.3], [12, -6.3, -3.3]]; // bulkheads: x, y from, y to; doorway 2.2 m wide
// hold cargo: x, z, kind (0 crate, 1 barrel, 2 two barrels), turn
const CARGO = (() => { rseed(77); const L = []; for (let i = -7; i <= 7; i++) for (const j of [-3, -2, -1, 1, 2, 3]) { const h = rnd(), x = i * 1.45 + rr(-0.1, 0.1), z = j * 1.42 + rr(-0.1, 0.1), t = rr(-0.25, 0.25); if (h > 0.4 && abs(z) < shb(x, -5.6) - 0.95 && !(x > 2 && x < 7 && abs(j) < 2)) L.push([x, z, h > 0.88 ? 2 : h > 0.66 ? 1 : 0, t]); } return L; })();

class Hard {
  constructor() { this.n = 0; this.cap = 1 << 18; this.p = new Float32Array(this.cap * 5); this.b = new Int8Array(this.cap * 8); this.g = [[], []]; this.i = this.g[0]; this.M = null; this.mat = 0; this.rn = 0; }
  // position, normal, uv
  v(x, y, z, nx, ny, nz, u, w) {
    if (this.n === this.cap) { this.cap *= 2; const p = new Float32Array(this.cap * 5), b = new Int8Array(this.cap * 8); p.set(this.p); b.set(this.b); this.p = p; this.b = b; }
    const m = this.M; if (m) { const a = x, c = y, d = z, e = nx, f = ny, h = nz; x = m[0] * a + m[3] * c + m[6] * d + m[9]; y = m[1] * a + m[4] * c + m[7] * d + m[10]; z = m[2] * a + m[5] * c + m[8] * d + m[11]; nx = m[0] * e + m[3] * f + m[6] * h; ny = m[1] * e + m[4] * f + m[7] * h; nz = m[2] * e + m[5] * f + m[8] * h; }
    const k = this.n * 5, q = this.n * 8, l = 127 / (sqrt(nx * nx + ny * ny + nz * nz) || 1);
    this.p[k] = x; this.p[k + 1] = y; this.p[k + 2] = z; this.p[k + 3] = u; this.p[k + 4] = w;
    this.b[q] = nx * l; this.b[q + 1] = ny * l; this.b[q + 2] = nz * l; this.b[q + 4] = this.mat; this.b[q + 5] = this.rn * 255; return this.n++;
  }
  // flat quad a b c d (counter-clockwise seen from outside); uv: u along a->b, v along a->d
  quad(a, b, c, d, v0 = 0, u0 = null) {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], wx = d[0] - a[0], wy = d[1] - a[1], wz = d[2] - a[2], sx = c[0] - b[0], sy = c[1] - b[1], sz = c[2] - b[2];
    let nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx; if (nx * nx + ny * ny + nz * nz < 1e-14) { nx = uy * sz - uz * sy; ny = uz * sx - ux * sz; nz = ux * sy - uy * sx; }
    const lu = hypot(ux, uy, uz), lw = hypot(wx, wy, wz), u = u0 ?? a[0] + a[1] + a[2];
    const A = this.v(...a, nx, ny, nz, u, v0), B = this.v(...b, nx, ny, nz, u + lu, v0), C = this.v(...c, nx, ny, nz, u + lu, v0 + lw), D = this.v(...d, nx, ny, nz, u, v0 + lw); this.i.push(A, B, C, A, C, D);
  }
  set(mat, rn = rnd()) { this.mat = mat; this.rn = rn; return this; }
  // timber of w x h along a polyline, chamfered by ch, split so shading follows its length; up = direction of h
  beam(pts, w, h, up = [0, 1, 0], ch = 0.02, caps = true, seg = 1.1) {
    const P = []; for (let k = 0; k < pts.length - 1; k++) { const a = pts[k], b = pts[k + 1], n = max(1, Math.ceil(hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) / seg)); for (let j = 0; j < n; j++) P.push(mix3(a, b, j / n)); } P.push(pts[pts.length - 1]);
    const c = min(ch, w * 0.3, h * 0.3), W = w / 2, H = h / 2, X = c > 0.004 ? [[-W + c, -H], [W - c, -H], [W, -H + c], [W, H - c], [W - c, H], [-W + c, H], [-W, H - c], [-W, -H + c]] : [[-W, -H], [W, -H], [W, H], [-W, H]], K = X.length;
    let pr = null, len = rnd() * 7, sv = this.mat;
    for (let k = 0; k < P.length; k++) {
      const a = P[max(k - 1, 0)], b = P[min(k + 1, P.length - 1)], t = nrm3([b[0] - a[0], b[1] - a[1], b[2] - a[2]]), s = nrm3(crs3(up, t)), n = crs3(t, s), p = P[k];
      const R = X.map(([e, f]) => [p[0] + s[0] * e + n[0] * f, p[1] + s[1] * e + n[1] * f, p[2] + s[2] * e + n[2] * f]);
      if (pr) { const L = hypot(p[0] - P[k - 1][0], p[1] - P[k - 1][1], p[2] - P[k - 1][2]); for (let q = 0; q < K; q++) { const q2 = (q + 1) % K; this.quad(pr[q2], R[q2], R[q], pr[q], q * 0.13, len); } len += L; }
      if (caps && (k === 0 || k === P.length - 1)) { const Z = k ? R : [...R].reverse(), nn = k ? t : [-t[0], -t[1], -t[2]], c0 = this.v(...p, ...nn, len, 0); let f0 = -1, l0 = -1; for (const q of Z) { const i = this.v(...q, ...nn, len + 0.01, 0.1); if (l0 >= 0) this.i.push(c0, l0, i); else f0 = i; l0 = i; } this.i.push(c0, l0, f0); }
      pr = R;
    }
    this.mat = sv;
  }
  box(x0, y0, z0, x1, y1, z1, ch = 0.015) { const dx = x1 - x0, dy = y1 - y0, dz = z1 - z0, cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, cz = (z0 + z1) / 2; if (dx >= dy && dx >= dz) this.beam([[x0, cy, cz], [x1, cy, cz]], dz, dy, [0, 1, 0], ch); else if (dz >= dy) this.beam([[cx, cy, z0], [cx, cy, z1]], dx, dy, [0, 1, 0], ch); else this.beam([[cx, y0, cz], [cx, y1, cz]], dx, dz, [0, 0, 1], ch); }
  // turned part: profile [radius, height], around the axis from p along ax; creases where a profile point repeats
  lathe(prof, p, ax = [0, 1, 0], seg = 16, jag = 0) {
    const s = nrm3(crs3(abs(ax[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], ax)), t = crs3(ax, s); let h0 = 0;
    for (let k = 0; k < prof.length - 1; k++) {
      const [r0, a0] = prof[k], [r1, a1] = prof[k + 1], dr = r1 - r0, da = a1 - a0; if (abs(dr) + abs(da) < 1e-5) continue; const l = hypot(dr, da), R = []; h0 += l;
      const sm = (i, j) => { const q = prof[i], w = prof[j]; if (!q || !w) return null; const e = w[0] - q[0], f = w[1] - q[1], m = hypot(e, f); return m < 1e-5 ? null : [f / m, -e / m]; };
      const c = [da / l, -dr / l], n0 = av2(sm(k - 1, k), c), n1 = av2(sm(k + 1, k + 2), c);
      for (let q = 0; q <= seg; q++) { const A = q / seg * TAU, cs = cos(A), sn = sin(A), jj = jag && k === prof.length - 2 ? jag * (ihash(q % seg, 3, 9) - 0.3) : 0; for (const [r, a, n] of [[r0, a0, n0], [r1, a1 + jj, n1]]) { const x = s[0] * cs + t[0] * sn, y = s[1] * cs + t[1] * sn, z = s[2] * cs + t[2] * sn; R.push(this.v(p[0] + x * r + ax[0] * a, p[1] + y * r + ax[1] * a, p[2] + z * r + ax[2] * a, x * n[0] + ax[0] * n[1], y * n[0] + ax[1] * n[1], z * n[0] + ax[2] * n[1], a, A * max(r0, r1, 0.05))); } }
      for (let q = 0; q < seg; q++) { const a = R[q * 2], b = R[q * 2 + 1], d = R[q * 2 + 2], e = R[q * 2 + 3]; this.i.push(a, b, e, a, e, d); }
    }
  }
  // round spar or rope along points; rad number or function of 0..1
  tube(pts, rad, sides = 6) {
    let pr = null, len = rnd() * 5; const K = pts.length; let s = null;
    for (let k = 0; k < K; k++) {
      const a = pts[max(k - 1, 0)], b = pts[min(k + 1, K - 1)], t = nrm3([b[0] - a[0], b[1] - a[1], b[2] - a[2]]); s = nrm3(crs3(s ? crs3(t, s) : abs(t[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], t)); const n = crs3(t, s), r = typeof rad === 'function' ? rad(k / (K - 1)) : rad, R = [], p = pts[k];
      if (k) len += hypot(p[0] - pts[k - 1][0], p[1] - pts[k - 1][1], p[2] - pts[k - 1][2]);
      for (let q = 0; q <= sides; q++) { const A = q / sides * TAU, c = cos(A), d = sin(A), x = s[0] * c + n[0] * d, y = s[1] * c + n[1] * d, z = s[2] * c + n[2] * d; R.push(this.v(p[0] + x * r, p[1] + y * r, p[2] + z * r, x, y, z, len, A * r)); }
      if (pr) for (let q = 0; q < sides; q++) this.i.push(pr[q], pr[q + 1], R[q + 1], pr[q], R[q + 1], R[q]); pr = R;
    }
  }
  // rope hanging between two points
  rope(a, b, sag, r = 0.03, n = 6, sides = 4) { const P = []; for (let k = 0; k <= n; k++) { const t = k / n, q = mix3(a, b, t); q[1] -= sag * 4 * t * (1 - t); P.push(q); } this.tube(P, r, sides); }
  at(x, y, z, ry = 0, rz = 0, rx = 0, s = 1, f) { const q = qMul(qAxis(0, 1, 0, ry), qMul(qAxis(0, 0, 1, rz), qAxis(1, 0, 0, rx))), b = { m: new Float64Array(9) }; bodySet(b, 0, 0, 0, q); const o = this.M, m = [...b.m].map((v) => v * s).concat([x, y, z]); if (o) { const r = []; for (let c = 0; c < 4; c++) for (let q = 0; q < 3; q++) r.push(o[q] * m[c * 3] + o[3 + q] * m[c * 3 + 1] + o[6 + q] * m[c * 3 + 2] + (c === 3 ? o[9 + q] : 0)); this.M = r; } else this.M = m; f(this); this.M = o; }
}
const mix3 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const nrm3 = (a) => { const l = hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const crs3 = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const av2 = (a, c) => { if (!a || a[0] * c[0] + a[1] * c[1] < 0.55) return c; const x = a[0] + c[0], y = a[1] + c[1], l = hypot(x, y); return [x / l, y / l]; };
// removes [h0, h1] from every interval in L
const cutI = (L, h0, h1) => { const o = []; for (const [a, b] of L) { if (h1 <= a || h0 >= b) o.push([a, b]); else { if (h0 > a + 0.01) o.push([a, h0]); if (h1 < b - 0.01) o.push([h1, b]); } } return o; };

// a point on the hull's skin, `off` metres out along its normal; side +1 port, -1 starboard
function skin(x, y, sd, off) {
  const xe = sxb(y), X = clamp(x, x < -27.95 ? strn(y) : -28, xe), e = 0.05, b = shb(X, y), dx = (shb(min(X + e, xe), y) - shb(X - e, y)) / (2 * e), dy = (shb(X, y + e) - shb(X, y - e)) / (2 * e), l = 1 / hypot(clamp(dx, -3, 3), clamp(dy, -2.5, 2.5), 1);
  return [X - clamp(dx, -3, 3) * l * off, y - clamp(dy, -2.5, 2.5) * l * off, sd * (max(b, 0) + l * off)];
}

// what lies on her decks and round her on the seabed, in her own frame. drift: see growDrift(), the last number 1 where the
// silt is heaped against the outside of the hull; timber: from, to, radius (these and the drifts are solid, ship.js)
let WRECKAGE = null;
function shipGround(x, z) { let y = -6; for (let k = 0; k < 4; k++) { const p = shipW(x, y, z); y += hAt(p[0], p[2]) - p[1]; } return y; }
function layWreckage() {
  const drift = [ // aboard: under the holes, in the corners the current leaves quiet
    [-16.4, -6.2, 4.1, 2.6, 0.6, 1.5, 0, 0.05, 0], [5.2, -6.2, -4.4, 2.6, 0.55, 1.4, 0, -0.05, 0], [-25.2, -6.2, -1.2, 1.7, 0.4, 1.5, 0, 0, 0], [18.6, -3.2, 3.1, 1.9, 0.34, 1.3, 0, 0, 0], [-4.2, -3.2, -4.4, 1.7, 0.3, 1.2, 0, 0, 0], [-11.2, 0.1, 4, 0.9, 0.26, 1.7, 0, 0, 0], [13.1, 0.1, -3.4, 1, 0.24, 1.6, 0, 0, 0]], timber = [];
  for (const [x, sd, rx, ry, rz] of [[-22.5, 1, 2.8, 0.9, 1.6], [2.5, 1, 3.2, 1.1, 1.9], [12, 1, 3.6, 1.3, 1.9], [-20, -1, 3, 0.9, 1.7], [-8, -1, 3.2, 0.9, 1.7], [15.5, -1, 2.6, 0.8, 1.5]]) {
    let z = 0, y = -6; for (let k = 0; k < 4; k++) { z = sd * (max(shb(x, y + 0.3), 0) + 0.5); y = shipGround(x, z); } const e = 1.2, c = (v) => clamp(v, -0.5, 0.5);
    drift.push([x, y - 0.12, z, rx, ry, rz, c((shipGround(x + e, z) - shipGround(x - e, z)) / (2 * e)), c((shipGround(x, z + e) - shipGround(x, z - e)) / (2 * e)), 1]);
  }
  for (const [x, z, a, L, r] of [[-7.4, 8.7, 0.5, 3.6, 0.17], [-3.2, 9.2, 2.5, 4.2, 0.18], [-0.4, 8.3, 1.1, 2.4, 0.15], [-18.6, 7.7, 0.25, 3.2, 0.17], [-13.8, 8.4, 2.2, 2.8, 0.15], [8.6, -9, 2.7, 3, 0.16], [-14.5, -8.6, 0.35, 3.8, 0.18], [-27, 5.6, 1.9, 3, 0.16]]) {
    const q = [-1, 1].map((s) => { const X = x + cos(a) * L * 0.5 * s, Z = z + sin(a) * L * 0.5 * s; return [X, shipGround(X, Z) + r * 0.5 + (s > 0 ? 0.18 : 0), Z]; }); timber.push([q[0], q[1], r + 0.08]);
  }
  return { drift, timber };
}
function meshGalleon() {
  WRECKAGE = layWreckage();
  rseed(700); const m = new Hard(), EXT = m.g[0], INT = m.g[1];
  const sheer = (x) => (x < 0 ? 1.7 : 1.2) * (x / 28) * (x / 28), holeAt = (row, sd, y) => { const L = []; for (const [s, hx, hy, rx, ry] of BREACH) if (s === sd) { const d = (y - hy) / ry; if (abs(d) < 1) { const w = rx * sqrt(1 - d * d); L.push([hx - w * (0.75 + 0.5 * ihash(row, 1, s + 5)), hx + w * (0.75 + 0.5 * ihash(row, 2, s + 5))]); } } return L; };
  // ---- side planking, outside and in
  let xs = []; for (let x = -28; x <= 28.8; x += 0.72) xs.push(x); for (const [x, w] of SIDEPORTS) xs.push(x - w, x + w); xs.sort((a, b) => a - b); xs = xs.filter((x, i) => !i || x - xs[i - 1] > 0.06 || SIDEPORTS.some(([c, w]) => abs(abs(x - c) - w) < 1e-6));
  const RH = 0.29, gaps = Array.from({ length: 26 }, () => [rr(-26, 24), rnd() * 40 | 0, rr(0.7, 2.6), rnd() < 0.5 ? 1 : -1]);
  // planks sprung from the frames at one end: middle of the bay they leave open, row, half its length, side, which end is loose
  const loose = []; for (let k = 0; k < 30; k++) { const h = (n) => ihash(k, n, 71), sd = k & 1 ? 1 : -1, len = 1.1 + 1.3 * h(1), x = mix(-23, 20, (k + h(2)) / 30), row = 11 + floor(h(3) * 25), y = -8.4 + (row + 0.5) * 0.29 + sheer(x);
    if (abs(y + 0.75) < 0.45 || abs(y + 3.05) < 0.45 || y > stopY(x) - 0.5 || inBreach(x, y, sd, 1.4) || SIDEPORTS.some((q) => abs(q[0] - x) < q[1] + len + 0.3 && y > q[2] - 0.3 && y < q[3] + 0.3)) continue; loose.push([x, row, len, sd, h(4) < 0.5 ? 1 : -1, h(5)]); }
  for (const sd of [-1, 1]) for (let row = -4; row < 56; row++) {
    const v0 = -8.4 + row * RH, vc = v0 + RH / 2, wale = abs(vc + 0.75) < 0.3 || abs(vc + 3.05) < 0.3 || abs(vc - 0.95) < 0.15, band = vc > -2.5 && vc < -1.05;
    for (let k = 0; k < xs.length - 1; k++) {
      let X = [[xs[k], xs[k + 1]]]; const xm = (xs[k] + xs[k + 1]) / 2, ym = vc + sheer(xm); if (ym < -7.6 || v0 + sheer(xm) > stopY(xm) + 0.3) continue;
      if (xs[k] > sxb(ym)) continue; for (const h of holeAt(row, sd, ym)) X = cutI(X, h[0], h[1]);
      for (const [x0, x1] of X) {
        const lo = (x) => max(v0 + sheer(x), -7.4), hi = (x) => min(v0 + RH + sheer(x), stopY(x)); let Y = [[0, 1]];
        const a0 = lo(x0), a1 = lo(x1), b0 = hi(x0), b1 = hi(x1); if (b0 - a0 < 0.02 && b1 - a1 < 0.02) continue;
        let parts = [[a0, a1, max(b0, a0), max(b1, a1)]];
        for (const [px, pw, y0, y1] of SIDEPORTS) if (x0 > px - pw - 0.01 && x1 < px + pw + 0.01) parts = parts.flatMap(([p, q, r, s]) => { const o = []; if (p < y0 || q < y0) o.push([min(p, y0), min(q, y0), min(r, y0), min(s, y0)]); if (r > y1 || s > y1) o.push([max(p, y1), max(q, y1), max(r, y1), max(s, y1)]); return o.filter((t) => t[2] - t[0] > 0.015 || t[3] - t[1] > 0.015); });
        const id = floor((xm + ihash(row, sd, 1) * 5.5) / 5.5), rn = ihash(id, row, sd + 3), gap = gaps.some((g) => g[3] === sd && g[1] === row - 12 && abs(xm - g[0]) < g[2]) || loose.some((g) => g[3] === sd && g[1] === row && abs(xm - g[0]) < g[2]);
        for (const [p, q, r, s] of parts) {
          // outside: a face standing proud with its edges chamfered down to the skin
          const off = (wale ? 0.15 : 0.035) + rn * 0.022, c = 0.02; m.i = EXT; m.set(band && !wale ? OCHRE : OAK, rn);
          if (!gap || wale) {
            const A = skin(x0, p + c, sd, off), B = skin(x1, q + c, sd, off), C = skin(x1, s - c, sd, off), D = skin(x0, r - c, sd, off), A2 = skin(x0, p, sd, 0), B2 = skin(x1, q, sd, 0), C2 = skin(x1, s, sd, 0), D2 = skin(x0, r, sd, 0);
            if (sd > 0) { m.quad(A, B, C, D, 0.01, x0); m.quad(A2, B2, B, A, 0, x0); m.quad(D, C, C2, D2, RH - 0.01, x0); } else { m.quad(D, C, B, A, 0.01, x0); m.quad(A, B, B2, A2, 0, x0); m.quad(D2, C2, C, D, RH - 0.01, x0); }
          }
          if (r > -6.9) { m.i = INT; m.set(DECK, rn * 0.7); const A = skin(x0, p, sd, -0.3), B = skin(x1, q, sd, -0.3), C = skin(x1, s, sd, -0.3), D = skin(x0, r, sd, -0.3); if (sd > 0) m.quad(D, C, B, A, 0, x0); else m.quad(A, B, C, D, 0, x0); }
        }
      }
    }
  }
  m.i = EXT;
  for (const [x, row, len, sd, e, h] of loose) { // the sprung planks themselves: nailed at one end, split and standing off at the other
    const P = [], y0 = -8.4 + (row + 0.5) * RH; for (let k = 0; k <= 6; k++) { const t = k / 6, X = x - e * len + e * t * len * 1.9; P.push(skin(X, y0 + sheer(X) - (0.1 + 0.3 * h) * t * t, sd, 0.05 + (0.12 + 0.24 * h) * t * t)); }
    m.set(OAK, h); m.beam(P, 0.055, 0.265, [0, 1, 0], 0.012); const a = P[5], b = P[6]; // splinters
    for (let k = 0; k < 3; k++) { const o = -0.09 + k * 0.09, l = 0.12 + 0.3 * ihash(k, row, 5), q = (p, f) => [p[0] + (b[0] - a[0]) * f, p[1] + o + (b[1] - a[1]) * f, p[2] + (b[2] - a[2]) * f]; m.beam([q(b, -0.05), q(b, l / len * 1.6)], 0.035, 0.075, [0, 1, 0], 0.01); }
  }
  // ---- port frames, lids
  const frame = (x, w, y0, y1, sd, mat, t = 0.09) => { m.set(mat); const zc = (y) => { const a = skin(x, y, sd, -0.33)[2], b = skin(x, y, sd, 0.09)[2]; return [(a + b) / 2, abs(b - a)]; }, [z0, d0] = zc(y0), [z1, d1] = zc(y1); m.beam([[x - w - t, y0, z0], [x + w + t, y0, z0]], d0, t); m.beam([[x - w - t, y1, z1], [x + w + t, y1, z1]], d1, t); for (const s of [-1, 1]) m.beam([[x + s * w, y0, z0], [x + s * w, y1, z1]], t, d0, [0, 0, 1]); };
  for (const sd of [-1, 1]) {
    for (const [x, w, y0, y1] of SIDEPORTS) {
      if (sd > 0 && abs(x - 20.5) < 3) continue; frame(x, w, y0, y1, sd, y0 < 0 ? OAK : GILT);
      if (y0 < 0) { // lid, hinged at the top and hanging open at different angles; some torn off
        const r = ihash(round(x * 7), sd, 4); if (r < 0.2) continue; const a = 0.9 + r * 0.75, p = skin(x, y1 + 0.06, sd, 0.12), L = y1 - y0 + 0.12, d = [0, -cos(a), sd * sin(a)], e = mix3(p, [p[0], p[1] + d[1] * L, p[2] + d[2] * L], 1);
        for (let k = 0; k < 3; k++) { const z = x - w - 0.02 + (k + 0.5) * (2 * w + 0.04) / 3; m.set(OCHRE); m.beam([[z, p[1], p[2]], [z, e[1], e[2]]], (2 * w) / 3, 0.07, [0, sd * d[2] * sd, -d[1] * sd * sd]); }
        m.set(IRON); for (const s of [-0.28, 0.28]) m.beam([[x + s, p[1] + 0.02, p[2] + sd * 0.045], [x + s, e[1], e[2] + sd * 0.045]], 0.06, 0.025, [0, 0, 1], 0.005); m.set(ROPE); m.rope([x, e[1], e[2]], skin(x, y1 + 0.7, sd, 0.05), 0.08, 0.018, 4);
      }
    }
    // ---- frames (ribs), seen inside and through the breaches
    for (let x = -27.3; x < 26.8; x += 1.4) { const P = [], top = stopY(x) - 0.05; if (shb(x, -3) < 0.5) continue; for (let k = 0; k <= 14; k++) { const y = mix(-6.95, top, k / 14); if (shb(x, y) > 0.35) P.push(skin(x, y, sd, -0.23)); } if (P.length > 2 && !SIDEPORTS.some((q) => abs(q[0] - x) < q[1] + 0.1)) { m.set(OAK); m.i = INT; m.beam(P, 0.34, 0.2, [1, 0, 0], 0.02); m.i = EXT; } }
    // ---- cap rail and its mouldings, swept over the steps between the decks
    const along = (f, x0, x1) => { const P = []; for (let x = x0; x <= x1 + 1e-6; x += 0.45) P.push(f(x)); return P; }, xE = 27.4;
    let runs = [[-27.9, xE]]; for (const [s, x, , w] of BREACH.slice(3)) if (s === sd) runs = cutI(runs, x - w * 0.95, x + w * 0.95); for (const k of [0, 1]) { const x = mix(-9, 20, ihash(k, sd, 88)); runs = cutI(runs, x, x + 0.5 + 0.7 * ihash(k, sd, 89)); }
    for (const [a, b] of runs) { const tip = (x) => (a > -27 ? 0.16 * sstep(a + 1.1, a, x) : 0) + (b < 27 ? 0.16 * sstep(b - 1.1, b, x) : 0); // broken ends sag
      m.set(OAK, 0.2); m.beam(along((x) => { const p = skin(x, stopY(x) + 0.05 - tip(x), sd, -0.14); return p; }, a, b), 0.5, 0.13, [0, 1, 0], 0.03, true, 9);
      m.set(GILT, 0.5); m.beam(along((x) => skin(x, stopY(x) - 0.12, sd, 0.075), a, b), 0.07, 0.1, [0, 1, 0], 0.02, true, 9); }
    for (const [s, x, , w] of BREACH.slice(3)) if (s === sd) for (let k = 0; k < 5; k++) { const h = ihash(k, round(x), 90), X = x - w + 2 * w * (k + 0.5) / 5, p = skin(X, 0.35, sd, -0.16); m.set(OAK, h); m.beam([p, [p[0] + (h - 0.5) * 0.3, 0.55 + 0.55 * h, p[2] + sd * (0.05 + 0.25 * h)]], 0.2, 0.18, [1, 0, 0], 0.03); } // stumps of the timbers m.beam(along((x) => skin(x, stopY(x) - 0.62, sd, 0.07), -27.9, -11), 0.05, 0.07, [0, 1, 0], 0.015, true, 9);
    // channels, deadeyes and shrouds
    for (const [mx, ty, tz, n, x0] of [[0, 17.4, 1.55, 7, -1.6], [16.4, 14.9, 1.3, 6, 15.2], [-16, 12.4, 1.05, 5, -17.4]]) {
      const yb = 0.85 + sheer(mx) + (mx > 10 ? 1.4 : mx < -10 ? 1.9 : 0), c0 = skin(x0 - 0.3, yb, sd, 0.42), c1 = skin(x0 + n * 0.62, yb, sd, 0.42); m.set(OAK); m.beam([c0, c1], 0.75, 0.12); const top = [], bot = [];
      for (let k = 0; k < n; k++) {
        const x = x0 + 0.2 + k * 0.6, b = skin(x, yb + 0.12, sd, 0.68), t = [mx - 0.5 - k * 0.12, ty, sd * tz], q = mix3(b, t, 0.075), broke = ihash(k, round(mx), sd) < 0.16;
        m.set(IRON); m.beam([[b[0], b[1] - 0.1, b[2]], [b[0], b[1] - 1.05, skin(x, yb - 0.95, sd, 0.05)[2]]], 0.05, 0.025, [1, 0, 0], 0.004);
        m.set(OAK, 0.9); for (const w of [b, q]) m.lathe([[0, -0.05], [0.1, -0.05], [0.13, 0], [0.1, 0.05], [0, 0.05]], w, [0, 0, 1], 9); m.set(ROPE); for (const s of [-0.05, 0.05]) m.tube([[b[0] + s, b[1], b[2]], [q[0] + s, q[1], q[2]]], 0.012, 3);
        const P = []; for (let j = 0; j <= 10; j++) { const w = j / 10, e = mix3(q, t, w); e[2] -= sd * 0.25 * sin(PI * w); P.push(e); } if (broke) { const cut = 4 + k % 3, e = P[cut]; m.tube(P.slice(0, cut + 1).concat([[e[0] + 0.2, e[1] - 0.5, e[2] + sd * 0.25], [e[0] + 0.3, e[1] - 1.6, e[2] + sd * 0.3]]), 0.032, 4); } else m.tube(P, 0.034, 4);
        top.push(P); bot.push(broke);
      }
      m.i = INT; for (let w = 0.05; w < 0.93; w += 0.42 / (ty - yb)) for (let k = 0; k < n - 1; k++) { if (bot[k] || bot[k + 1] || rnd() < 0.09) continue; const f = (P) => { const j = min(floor(w * 10), 9); return mix3(P[j], P[j + 1], w * 10 - j); }; m.set(ROPE, 0.6); m.rope(f(top[k]), f(top[k + 1]), 0.035, 0.014, 2, 3); } m.i = EXT;
    }
  }
  // ---- keel, stem, sternpost, rudder
  m.set(OAK, 0.1); m.beam([[-27.6, -7.65, 0], [23.6, -7.65, 0]], 0.46, 0.72, [0, 1, 0], 0.04);
  { const P = []; for (let k = 0; k <= 16; k++) { const y = mix(-7.7, 5.35, k / 16); P.push([sxb(y) + 0.12, y, 0]); } m.beam(P, 0.42, 0.62, [1, 0, 0], 0.05); }
  m.beam([[-28.05, -7.7, 0], [-28.05, -1.1, 0]], 0.4, 0.45, [1, 0, 0], 0.03);
  for (let k = 0; k < 4; k++) { m.set(OAK); m.beam([[-28.5 - k * 0.36, -7.5 + k * 0.12, 0], [-28.5 - k * 0.3, k < 2 ? 0.1 : -2.4 - k * 0.5, 0]], 0.26, 0.35, [1, 0, 0]); } m.set(IRON); for (const y of [-6.6, -4.8, -3, -1.3]) m.beam([[-27.9, y, 0], [-29.6 + (y > -3.5 ? 0.6 : 0), y, 0]], 0.34, 0.12, [0, 1, 0], 0.01);

  // ---- stern: planked transom, windows, gallery, carving, lanterns
  const crown = (z) => stopY(-28) + 0.95 * cos(PI / 2 * clamp(z / 4.4, -1, 1)), W0 = 5.4;
  for (let row = 0; row < 46; row++) {
    const y0 = -2.6 + row * 0.28, y1 = y0 + 0.28, zs = [-W0]; for (let z = -4; z <= 4.01; z += 0.8) zs.push(z); zs.push(W0); let Z = zs.slice(1).map((z, k) => [zs[k], z]);
    for (const [zc, w, a, b] of STERNW) if (y0 + 0.14 > a && y0 + 0.14 < b) Z = Z.flatMap((q) => cutI([q], zc - w, zc + w));
    for (const [z0, z1] of Z) { const hw = shb(-28, y0 + 0.14), a = clamp(z0, -hw, hw), b = clamp(z1, -hw, hw); if (b - a < 0.02 || y0 > crown((a + b) / 2)) continue; const t = (z) => min(y1, crown(z)) - 0.012, rn = ihash(row, 9, 9), o = 0.03 + rn * 0.02; m.set(row > 7 && row < 13 ? OCHRE : OAK, rn); m.i = EXT; m.quad([strn(y0) - o, y0 + 0.012, a], [strn(y0) - o, y0 + 0.012, b], [strn(y1) - o, t(b), b], [strn(y1) - o, t(a), a], 0.01, a); m.i = INT; m.set(FINE, rn); m.quad([strn(y1) + 0.3, t(a), a], [strn(y1) + 0.3, t(b), b], [strn(y0) + 0.3, y0, b], [strn(y0) + 0.3, y0, a], 0, a); }
  }
  // below the transom the planking has gone, leaving broken ends on the frames: a way into the hold (cut in the SDF too)
  m.i = EXT; for (const s of [-1, 1]) {
    const P = []; for (let k = 0; k <= 9; k++) { const y = mix(-7.1, -2.5, k / 9); P.push([strn(y) + 0.02, y, s * max(shb(-28, y) - 0.1, 0.2)]); } m.set(OAK, 0.3); m.beam(P, 0.24, 0.3, [1, 0, 0], 0.03);
    for (let row = 0; row < 16; row++) { const y = -7.0 + row * 0.275, hw = shb(-28, y) - 0.05, rn = ihash(row, 31, s + 2), full = y < -6.3, L = full ? hw : min(hw * 0.4, 0.2 + rn * 0.75); if (hw < 0.35) continue; m.set(OAK, rn);
      m.beam([[strn(y) - 0.05, y, s * hw], [strn(y) - 0.05 - (full ? 0 : 0.05 * rn), y + (full ? 0 : (rn - 0.6) * 0.1), s * (hw - L)]], 0.05, 0.262, [0, 1, 0], 0.012); if (!full && ihash(row, 7, s + 5) > 0.55) m.beam([[strn(y) - 0.05, y, s * 0.12], [strn(y) - 0.07, y - 0.04, s * (0.3 + rn * 0.5)]], 0.05, 0.262, [0, 1, 0], 0.012); }
  }
  m.i = EXT;
  const X = (y, o = 0) => strn(y) - o, cross = (y, w, h, mat, o = 0.1, z = null) => { m.set(mat, 0.4); const hw = z ?? shb(-28, y) + 0.12; m.beam([[X(y, o), y, -hw], [X(y, o), y, hw]], w, h, [0, 1, 0], 0.03); };
  cross(0.22, 0.26, 0.22, GILT); cross(2.95, 0.34, 0.26, GILT, 0.14); cross(3.3, 0.16, 0.14, OAK, 0.1); cross(5.95, 0.3, 0.24, GILT, 0.12); cross(-0.9, 0.3, 0.2, OAK); cross(-2.55, 0.34, 0.24, OAK, 0.05);
  for (const [zc, w, a, b, shut] of STERNW) {
    const x = X((a + b) / 2, 0.05); m.set(a < 0 ? OAK : GILT); for (const s of [-1, 1]) m.beam([[X(a, 0.05), a - 0.08, zc + s * (w + 0.04)], [X(b, 0.05), b + 0.08, zc + s * (w + 0.04)]], 0.12, 0.42, [1, 0, 0]); m.beam([[X(a, 0.05), a, zc - w], [X(a, 0.05), a, zc + w]], 0.44, 0.09); m.beam([[X(b, 0.05), b, zc - w], [X(b, 0.05), b, zc + w]], 0.44, 0.09);
    if (a < 0) continue; m.lathe([[0, 0], [0.2, 0.03], [0.17, 0.1], [0, 0.13]], [X(b + 0.18, 0.24), b + 0.2, zc], [-1, 0, 0], 10); // boss over the window
    m.set(FINE, 0.2); const nz = 3, ny = 4; // leaded casement: glazing bars, panes missing at random; broken-out windows keep a few stubs
    for (let k = 1; k < nz; k++) { const z = zc - w + 2 * w * k / nz; if (shut) m.beam([[x, a, z], [x - 0.02, b, z]], 0.035, 0.05, [1, 0, 0], 0.006); else if (k === 1) m.beam([[x, a, z], [x, a + 0.35, z + 0.03]], 0.035, 0.05, [1, 0, 0], 0.006); }
    if (shut) for (let j = 1; j < ny; j++) { const y = mix(a, b, j / ny); m.beam([[x, y, zc - w], [x, y, zc + w]], 0.05, 0.035, [0, 1, 0], 0.006); }
    if (shut) for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) if (rnd() < 0.62) { const z0 = zc - w + 2 * w * k / nz + 0.02, z1 = z0 + 2 * w / nz - 0.04, y0 = mix(a, b, j / ny) + 0.02, y1 = y0 + (b - a) / ny - 0.04; m.set(GLASS); m.quad([x, y0, z0], [x, y0, z1], [x, y1, z1], [x, y1, z0]); }
  }
  // pilasters between the windows, carved with a volute top and bottom
  const volute = (x, y, z, s, up, mat = GILT, ax = 1) => { const P = []; for (let k = 0; k <= 22; k++) { const t = k / 22, a = t * 8.2, r = s * (1 - t * 0.82); P.push([x, y + up * (sin(a) * r), z + ax * (cos(a) * r - s)]); } m.set(mat, 0.6); m.tube(P, (t) => s * 0.2 * (1 - t * 0.55), 5); };
  for (const z of [-4.05, -2.4, -0.8, 0.8, 2.4, 4.05]) { m.set(GILT, 0.7); m.lathe([[0.13, 0], [0.13, 0.12], [0.08, 0.17], [0.065, 0.3], [0.085, 0.9], [0.06, 1.75], [0.09, 1.82], [0.12, 1.9], [0.12, 2.15]], [X(1.6, 0.22), 0.55, z], [-0.05, 1, 0], 10); }
  for (const z of [-2.55, -0.85, 0.85, 2.55]) { m.set(GILT, 0.3); m.lathe([[0.11, 0], [0.07, 0.12], [0.08, 0.8], [0.055, 1.5], [0.1, 1.62], [0.1, 1.9]], [X(4.6, 0.18), 3.75, z], [-0.08, 1, 0], 9); }
  for (const s of [-1, 1]) { volute(X(6.7, 0.18), 6.75, s * 2.3, 0.55, 1, GILT, s); volute(X(6.7, 0.18), 6.75, s * 1.2, 0.42, 1, GILT, -s); volute(X(7.4, 0.2), 7.2, s * 3.7, 0.42, 1, GILT, s); volute(X(3.7, 0.2), 4.6, s * 3.55, 0.45, 1, GILT, s); volute(X(-1.5, 0.12), -1.7, s * 3, 0.5, -1, GILT, s); }
  m.set(GILT, 0.8); m.lathe([[0, 0.28], [0.3, 0.24], [0.5, 0.1], [0.5, 0.1], [0.62, 0.14], [0.72, 0], [0.66, -0.1]], [X(7.2, 0.1), 7.25, 0], [-1, 0, 0], 22); // cartouche: a sun with rays
  for (let k = 0; k < 16; k++) { const a = k / 16 * TAU; m.beam([[X(7.2, 0.18), 7.25 + sin(a) * 0.68, cos(a) * 0.68], [X(7.2, 0.12), 7.25 + sin(a) * (k & 1 ? 0.9 : 1.08), cos(a) * (k & 1 ? 0.9 : 1.08)]], 0.09, 0.05, [1, 0, 0], 0.012); }
  { const P = []; for (let k = 0; k <= 26; k++) { const z = mix(-4.3, 4.3, k / 26); P.push([X(crown(z), 0.02), crown(z) + 0.06, z]); } m.set(GILT, 0.2); m.beam(P, 0.42, 0.18, [0, 1, 0], 0.04, true, 9); }
  for (const s of [-1, 1]) { const P = []; for (let k = 0; k <= 14; k++) { const y = mix(-2.6, stopY(-28) + 0.1, k / 14); P.push([X(y, 0.02), y, s * (shb(-28, y) + 0.03)]); } m.set(GILT, 0.45); m.beam(P, 0.24, 0.26, [1, 0, 0], 0.06, true, 9); } // corner posts
  // gallery: floor, brackets, turned balusters, rail
  m.set(DECK); for (let k = 0; k < 5; k++) m.beam([[-28.35 - k * 0.24, 0.48, -4.3], [-28.35 - k * 0.24, 0.48, 4.3]], 0.23, 0.1);
  const baluster = (x, y, z, h, mat) => { m.set(mat); m.lathe([[0.055, 0], [0.055, h * 0.08], [0.028, h * 0.14], [0.06, h * 0.36], [0.03, h * 0.62], [0.042, h * 0.7], [0.028, h * 0.86], [0.055, h * 0.93], [0.055, h]], [x, y, z], [0, 1, 0], 8); };
  for (let z = -4.2; z <= 4.21; z += 0.3) if (ihash(round(z * 10), 1, 1) > 0.12) baluster(-29.25, 0.53, z, 0.98, GILT); m.set(GILT); m.beam([[-29.25, 1.58, -4.35], [-29.25, 1.58, 4.35]], 0.16, 0.12); for (const s of [-1, 1]) { m.beam([[-29.25, 1.58, s * 4.3], [-28.2, 1.58, s * 4.3]], 0.14, 0.11); for (let x = -28.9; x < -28.3; x += 0.3) baluster(x, 0.53, s * 4.3, 0.98, GILT); }
  for (const z of [-3.9, -2, 0, 2, 3.9]) { const P = []; for (let k = 0; k <= 6; k++) { const a = k / 6 * PI / 2; P.push([-29.3 + 1.1 * sin(a) * 1, 0.42 - 0.95 * (1 - cos(a)), z]); } m.set(GILT); m.beam(P, 0.2, 0.16, [0, 1, 0], 0.03, true, 9); }
  // stern lanterns
  const lantern = (x, y, z, s) => m.at(x, y, z, 0, 0, 0, s, () => { m.set(BRASS, 0.5); m.lathe([[0.05, -0.8], [0.05, -0.1], [0.2, 0], [0.24, 0.08], [0.24, 0.12]], [0, 0, 0], [0, 1, 0], 8); for (let k = 0; k < 6; k++) { const a = k / 6 * TAU, b = (k + 1) / 6 * TAU, p = [cos(a) * 0.24, 0.12, sin(a) * 0.24], q = [cos(a) * 0.31, 0.72, sin(a) * 0.31], p2 = [cos(b) * 0.24, 0.12, sin(b) * 0.24], q2 = [cos(b) * 0.31, 0.72, sin(b) * 0.31]; m.set(BRASS, 0.5); m.beam([p, q], 0.035, 0.035, [1, 0, 0], 0.005); m.beam([mix3(p, q, 0.5), mix3(p2, q2, 0.5)], 0.02, 0.02, [0, 1, 0], 0); if (ihash(k, round(z * 9), 2) > 0.25) { m.set(GLASS); m.quad(p2, p, q, q2); } } m.set(BRASS, 0.5); m.lathe([[0.36, 0.72], [0.36, 0.76], [0.36, 0.76], [0.26, 0.9], [0.12, 1], [0.1, 1.08], [0.14, 1.12], [0.05, 1.2], [0, 1.34]], [0, 0, 0], [0, 1, 0], 12); });
  for (const z of [-2.6, 0, 2.6]) lantern(-28.9, crown(z) + 0.85, z, z ? 1 : 1.35);
  // quarter galleries: glazed bays on both sides of the great cabin
  for (const s of [-1, 1]) {
    const o = (x, y, d) => { const p = skin(x, y, s, 0); return [x, y, p[2] + s * d]; }, bay = (x) => 0.95 * sqrt(max(0, 1 - pow(abs((x + 23.5) / 2.75), 3)));
    for (const [y, h, mat, d] of [[0.42, 0.24, GILT, 0.08], [0.72, 0.1, OAK, 0], [2.72, 0.1, OAK, 0], [2.95, 0.26, GILT, 0.12], [3.25, 0.2, OAK, -0.1], [3.5, 0.2, OAK, -0.3], [0.15, 0.22, OAK, -0.12], [-0.1, 0.22, OAK, -0.32], [-0.35, 0.2, GILT, -0.5]]) for (let q = 0; q < 1; q++) { const P = []; for (let k = 0; k <= 14; k++) { const x = mix(-26.25, -20.75, k / 14); P.push(o(x, y, max(bay(x) + d, 0.02) * 0.5)); } const w = [0.98 + d * 1.2]; m.set(mat, 0.35); m.beam(P, w[0], h, [0, 1, 0], 0.03, true, 9); }
    for (const x of [-26, -25.1, -24, -23, -21.9, -21]) { m.set(GILT); m.beam([o(x, 0.5, bay(x) + 0.02), o(x, 2.85, bay(x) + 0.02)], 0.13, 0.13, [1, 0, 0], 0.03); } for (const [a, b] of [[-26, -25.1], [-21.9, -21]]) for (let j = 1; j < 4; j++) { m.set(FINE); m.beam([o(a, 0.5 + j * 0.58, bay(a)), o(b, 0.5 + j * 0.58, bay(b))], 0.04, 0.04, [0, 1, 0], 0); }
  }

  // ---- decks: planks with chamfered edges above, plain beneath, beams and knees below
  for (const [y, x0, x1] of [[-6.3, -27.4, 24.5], [-3.3, -27.5, 26.2], [0, -27.6, 27], [2.8, 14, 27.4], [3.2, -27.8, -12], [6.1, -28, -20]]) {
    const HH = HATCHES.filter((h) => h[3] === y), RT = DECKROT.filter((h) => h[4] === y), up = y >= 0; m.i = y > -1 ? EXT : INT;
    for (let row = -26; row < 26; row++) {
      const z0 = row * 0.27, z1 = z0 + 0.27, zm = z0 + 0.135; let I = [[x0, x1]]; for (const h of HH) if (abs(zm) < h[2]) I = cutI(I, h[0], h[1]);
      for (const [hx, hz, rx, rz] of RT) { const d = (zm - hz) / rz; if (abs(d) < 1) { const w = rx * sqrt(1 - d * d); I = cutI(I, hx - w * (0.7 + 0.6 * ihash(row, 5, 1)), hx + w * (0.7 + 0.6 * ihash(row, 6, 1))); } }
      for (const [a, b] of I) { const n = max(1, Math.ceil((b - a) / 0.85)); for (let k = 0; k < n; k++) {
        const xa = mix(a, b, k / n), xb = mix(a, b, (k + 1) / n), la = shb(xa, y) - 0.28, lb = shb(xb, y) - 0.28; const c = (z, l) => clamp(z, -l, l); if (la < 0.1 && lb < 0.1) continue; const za0 = c(z0, max(la, 0)), za1 = c(z1, max(la, 0)), zb0 = c(z0, max(lb, 0)), zb1 = c(z1, max(lb, 0)); if (za1 - za0 < 0.02 && zb1 - zb0 < 0.02) continue;
        const id = floor(((xa + xb) / 2 + ihash(row, 7, round(y)) * 6) / 6), rn = ihash(id, row, 11 + round(y)), t = y + 0.115 + rn * 0.008, e = 0.012; m.set(DECK, rn); const T0 = t + droop(xa, y, (za0 + za1) / 2), T1 = t + droop(xb, y, (zb0 + zb1) / 2), U0 = T0 - 0.225, U1 = T1 - 0.225;
        m.quad([xa, T0, za1 - e], [xb, T1, zb1 - e], [xb, T1, zb0 + e], [xa, T0, za0 + e], 0.012, xa); m.quad([xa, T0 - 0.02, za1], [xb, T1 - 0.02, zb1], [xb, T1, zb1 - e], [xa, T0, za1 - e], 0, xa); m.quad([xa, T0, za0 + e], [xb, T1, zb0 + e], [xb, T1 - 0.02, zb0], [xa, T0 - 0.02, za0], 0.26, xa);
        const g = m.i; m.i = INT; m.quad([xa, U0, za0], [xb, U1, zb0], [xb, U1, zb1], [xa, U0, za1], 0, xa); m.i = g;
      } }
    }
    // round the rotted holes: plank ends that broke and hang, and the beam below cracked through
    for (const [hx, hz, rx, rz] of RT) for (let k = 0; k < 14; k++) { const h = ihash(k, round(hx), 41), a = k / 14 * TAU, c = cos(a), X = hx + c * rx * 0.86, Z = hz + sin(a) * rz * 0.9; if (abs(c) < 0.35 || abs(Z) > shb(X, y) - 0.4) continue; const L = 0.35 + 0.75 * h, q = -0.35 - 0.9 * h, sx = c > 0 ? -1 : 1; m.set(DECK, h); m.i = EXT;
      m.beam([[X - sx * 0.25, y - 0.17, Z], [X + sx * L * cos(q), y - 0.17 + L * sin(q), Z + (h - 0.5) * 0.1]], 0.24, 0.05, [0, 1, 0], 0.012); }
    // coamings and gratings
    m.i = up ? EXT : INT; for (const [a, b, w] of HH) { const h = y === 0 ? 0.42 : 0.16, c = y + h / 2; m.set(OAK, 0.5); for (const s of [-1, 1]) { m.beam([[a - 0.12, c, s * (w + 0.06)], [b + 0.12, c, s * (w + 0.06)]], 0.2, h + 0.24); m.beam([[s < 0 ? a - 0.06 : b + 0.06, c, -w], [s < 0 ? a - 0.06 : b + 0.06, c, w]], 0.2, h + 0.24); } }
    if (y > -6) { m.i = INT; for (let x = Math.ceil((x0 - 0.7) / 1.4) * 1.4 + 0.7; x < x1; x += 1.4) { const l = shb(x, y - 0.3) - 0.25; if (l < 0.5) continue; let I = [[-l, l]]; for (const h of HH) if (x > h[0] && x < h[1]) I = cutI(I, -h[2], h[2]); for (const [hx, hz, rx, rz] of RT) if (abs(x - hx) < rx * 0.6) I = cutI(I, hz - rz * 0.7, hz + rz * 0.7);
      for (const [a, b] of I) { m.set(OAK); m.beam([[x, y - 0.27, a], [x, y - 0.27, b]], 0.2, 0.3, [0, 1, 0], 0.025); } for (const s of [-1, 1]) if (l > 1.6 && !SIDEPORTS.some((q) => abs(q[0] - x) < q[1] + 0.25 && y < 1)) { const P = []; for (let k = 0; k <= 5; k++) { const t = k / 5 * PI / 2; P.push([x, y - 0.42 - 0.95 * (1 - sin(t)), s * (l - 0.05 - 0.75 * (1 - cos(t)))]); } m.set(OAK); m.beam(P, 0.15, 0.2, [1, 0, 0], 0.02, true, 9); } } }
  }
  m.i = EXT; m.set(OAK); // gratings: one slid half off the main hatch, one broken over the fore hatch
  for (let k = 0; k < 9; k++) { m.beam([[6.2 + k * 0.16, 0.56 + k * 0.004, -1.5], [6.2 + k * 0.16, 0.56 + k * 0.004, 1.2]], 0.07, 0.07, [0, 1, 0], 0.008); } for (let k = 0; k < 14; k++) m.beam([[6.12, 0.6, -1.45 + k * 0.2], [7.56, 0.63, -1.45 + k * 0.2]], 0.05, 0.05, [0, 1, 0], 0.006);
  // the frame below each hatch: the cut beams end in it
  m.i = INT; for (const [a, b, w, y] of HATCHES) { m.set(OAK, 0.45); for (const s of [-1, 1]) { m.beam([[a - 0.14, y - 0.27, s * (w + 0.08)], [b + 0.14, y - 0.27, s * (w + 0.08)]], 0.16, 0.34); m.beam([[s < 0 ? a - 0.08 : b + 0.08, y - 0.27, -w], [s < 0 ? a - 0.08 : b + 0.08, y - 0.27, w]], 0.16, 0.34); } }
  // ---- bulkheads: upright boards in a frame with a doorway
  for (const [x, y0, y1] of BULKS) {
    m.i = y0 >= 0 && (x === 14 || x === -12 || y0 > 3) ? EXT : INT; const dh = y0 + min(y1 - y0 - 0.35, 2.6), fine = x < -11 && y0 >= 0;
    for (let k = -26; k < 26; k++) { const z0 = k * 0.28, z1 = z0 + 0.28, zm = z0 + 0.14, rn = ihash(k, round(x), round(y0) + 9), t = 0.07 + rn * 0.02; const ya = abs(zm) < 1.12 ? dh : y0 + 0.1, yb = y1 - 0.1; if (abs(x + 12) < 0.1 && y0 === 0 && abs(abs(zm) - 3) < 0.55 && ya < 1) { /* window */ const w = m.M; for (const [a, b] of [[ya, 1.3], [2.3, yb]]) { if (shb(x, a) - 0.3 < abs(zm)) continue; m.set(fine ? FINE : OAK, rn); m.beam([[x, a, zm], [x, b, zm]], 0.27, t * 2, [1, 0, 0], 0.015); } continue; }
      let a = ya; while (a < yb && shb(x, a) - 0.32 < abs(zm)) a += 0.15; if (yb - a < 0.2) continue; if (rnd() < 0.03) continue; m.set(fine ? FINE : OAK, rn); m.beam([[x, a, zm], [x, yb, zm]], 0.272, t * 2, [1, 0, 0], 0.015); }
    m.set(fine ? GILT : OAK, 0.6); for (const s of [-1, 1]) m.beam([[x, y0 + 0.1, s * 1.16], [x, dh + 0.08, s * 1.16]], 0.14, 0.32, [1, 0, 0]); m.beam([[x, dh + 0.05, -1.3], [x, dh + 0.05, 1.3]], 0.34, 0.16);
    if (y0 >= 0 || x === -14) { // the door itself, swung back flat against the wall
      const w = 0.98, h = dh - y0 - 0.25, z = 1.32, X0 = x + (x > 0 ? -0.18 : 0.18) * (y0 >= 0 && x > -13 ? 1 : 1); m.at(X0, y0 + 0.16, z, 0, 0, 0, 1, () => { m.set(fine ? FINE : OAK); m.box(-0.03, 0, 0, 0.03, h, w); m.set(fine ? FINE : OAK, 0.9); for (const [a, b, c, d] of [[0, 0, 0.14, h], [w - 0.14, 0, w, h], [0, 0, w, 0.16], [0, h - 0.16, w, h], [0, h * 0.45, w, h * 0.45 + 0.14]]) m.box(-0.055, b, a, 0.055, d, c); m.set(BRASS); m.lathe([[0, 0], [0.04, 0.02], [0.05, 0.06], [0, 0.09]], [0.05, h * 0.42, w - 0.1], [1, 0, 0], 8); });
    }
  }
  // aft gun-deck corridor and its cabins
  m.i = INT; for (const s of [-1, 1]) for (let k = 0; k < 48; k++) { const x = -14.1 - k * 0.28; if (x < -27.3) break; const dx = [-17.5, -23.5].some((d) => abs(x - d) < 0.87), rn = rnd(); m.set(FINE, rn); if (dx) m.beam([[x, -0.92, s * 1.4], [x, -0.12, s * 1.4]], 0.272, 0.14, [0, 0, 1], 0.014); else m.beam([[x, -3.2, s * 1.4], [x, -0.12, s * 1.4]], 0.272, 0.13 + rn * 0.03, [0, 0, 1], 0.014); }
  for (const s of [-1, 1]) for (const d of [-17.5, -23.5]) { m.set(FINE, 0.8); for (const q of [-0.9, 0.9]) m.beam([[d + q, -3.2, s * 1.4], [d + q, -0.85, s * 1.4]], 0.12, 0.24, [0, 0, 1]); m.beam([[d - 0.95, -0.9, s * 1.4], [d + 0.95, -0.9, s * 1.4]], 0.24, 0.14); }
  for (const s of [-1, 1]) for (let k = 0; k < 16; k++) { const z = s * (1.6 + k * 0.28), l = shb(-20.7, -1.5) - 0.3; if (abs(z) > l) break; m.set(FINE); m.beam([[-20.7, abs(z) > shb(-20.7, -3) - 0.4 ? -2.2 : -3.2, z], [-20.7, -0.12, z]], 0.272, 0.14, [1, 0, 0], 0.014); }
  // cabin bunks, sea chests
  for (const s of [-1, 1]) for (const x of [-15.4, -26.4]) { const z = s * (shb(x, -2.6) - 1.0); m.at(x, -3.18, z, 0, 0, 0, 1, () => { m.set(FINE); m.box(-1, 0.35, -0.42, 1, 0.47, 0.42); for (const q of [-1, 1]) m.box(q * 1 - 0.05, 0, -0.45, q * 1 + 0.05, 0.95, 0.45); m.box(-1, 0.45, -s * 0.42 - 0.04, 1, 0.72, -s * 0.42 + 0.04); m.set(CLOTH, 0.12); for (let k = 0; k < 6; k++) m.beam([[-0.95 + k * 0.32, 0.53 + (k ? 0.03 * sin(k * 2.1) : 0.08), -0.36], [-0.95 + k * 0.32, 0.53, 0.36]], 0.33, 0.14, [0, 1, 0], 0.05); }); }
  // ---- stairs with strings, treads and a handrail
  m.i = EXT; for (const s of [-1, 1]) for (const [xa, xb, y1, zc, w, n] of [[-8.6, -12, 3.2, 3.85, 1.1, 8], [10.8, 14, 2.8, 3.15, 1.1, 7]]) { for (let k = 0; k < n; k++) { const x = mix(xa, xb, (k + 0.5) / n), y = (k + 1) * y1 / n; m.set(DECK); m.box(min(x - 0.24, x + 0.24), y - 0.05, s * zc - w / 2, max(x - 0.24, x + 0.24), y + 0.02, s * zc + w / 2); } for (const q of [-1, 1]) { const z = s * zc + q * (w / 2 + 0.03); m.set(OAK); m.beam([[xa, 0.1, z], [xb, y1 - 0.05, z]], 0.08, 0.34); if (q === -s) { m.beam([[xa, 1.05, z], [xb, y1 + 0.95, z]], 0.09, 0.08); for (const t of [0.03, 0.5, 0.97]) m.beam([[mix(xa, xb, t), y1 * t, z], [mix(xa, xb, t), y1 * t + 1, z]], 0.09, 0.09, [1, 0, 0]); } } }
  // balustrades at the breaks of the decks
  for (const [x, y, l] of [[-12, 3.32, 3.15], [14, 2.92, 2.5], [-20, 6.22, 3.6]]) { for (let z = -l; z <= l + 0.01; z += 0.29) if (rnd() > 0.24) baluster(x, y, z, 0.92, OAK); m.set(OAK); m.beam([[x, y + 0.98, -l - 0.1], [x, y + 0.98, l + 0.1]], 0.2, 0.12); m.beam([[x, y + 0.02, -l], [x, y + 0.02, l]], 0.18, 0.08); }
  // ---- masts, tops, yards, sails
  const mast = (a, b, r0, r1, yEnd) => { const P = [], n = 26; for (let k = 0; k <= n; k++) { const t = k / n; P.push(mix3(a, b, t)); } const ax = nrm3([b[0] - a[0], b[1] - a[1], b[2] - a[2]]), L = hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), pr = []; for (let k = 0; k <= n; k++) pr.push([mix(r0, r1, k / n), L * k / n]); m.set(OAK, 0.45); m.lathe(pr, a, ax, 18, 0.9); m.lathe([[r1 * 0.9, L - 0.1], [0, L - 0.35]], a, ax, 18); for (let y = 2; y < L - 1; y += 2.6) { const r = mix(r0, r1, y / L) + 0.018; m.set(y % 5.2 < 2.6 ? IRON : ROPE); m.lathe([[r - 0.02, y - 0.09], [r, y - 0.09], [r, y - 0.09], [r, y + 0.09], [r, y + 0.09], [r - 0.02, y + 0.09]], a, ax, 18); } };
  mast([0, -7, 0], [0, 29.6, 0], 0.6, 0.23); mast([16, -6.5, 0], [16.84, 23.6, 0], 0.52, 0.22); mast([-16, -3.3, 0], [-16, 18.6, 0], 0.42, 0.26);
  const spar = (a, b, r) => { const P = []; for (let k = 0; k <= 12; k++) P.push(mix3(a, b, k / 12)); m.set(OAK, 0.35); m.tube(P, (t) => r * (1 - 0.55 * pow(abs(t * 2 - 1), 2)), 12); for (const t of [0.02, 0.98]) m.lathe([[0, -0.03], [r * 0.5, 0], [0, 0.05]], mix3(a, b, t), [0, 0, 1], 8); const ax = nrm3([b[0] - a[0], b[1] - a[1], b[2] - a[2]]); m.set(OAK, 0.35); for (const [p, s] of [[a, -1], [b, 1]]) m.lathe([[r * 0.45, 0], [r * 0.45, 0.04], [r * 0.3, 0.07], [0, 0.08]], p, ax.map((v) => v * s), 12); };
  const YARDS = [[[0, 15, -9.5], [0.6, 16.4, 9.5], 0.3, 6.6], [[0.2, 24, -6.5], [0, 24.6, 6.5], 0.2, 5], [[16.5, 13.5, -8], [16.4, 12, 8], 0.26, 5.6], [[-16, 10.5, -6], [-15.8, 9.2, 6], 0.2, 0]];
  YARDS.forEach(([a, b, r, drop], yi) => {
    spar(a, b, r); m.set(ROPE); for (const s of [0, 1]) m.rope(mix3(a, b, 0.05 + s * 0.5), mix3(a, b, 0.45 + s * 0.5), 0.7, 0.02, 7, 4); for (let k = 1; k < 10; k++) { const p = mix3(a, b, k / 10); m.lathe([[r * 1.02, -0.05], [r * 1.1, 0], [r * 1.02, 0.05]], p, [0, 0, 1], 10); }
    // rolled canvas on the yard and torn cloth still hanging from it
    if (!drop) return; m.set(CANVAS); const R = []; for (let k = 0; k <= 40; k++) { const t = 0.06 + 0.88 * k / 40, p = mix3(a, b, t); R.push([p[0] + 0.12, p[1] - r - 0.02 + 0.05 * sin(k * 1.9), p[2]]); } m.tube(R, (t) => (0.13 + 0.07 * abs(sin(t * 31)) + 0.04 * sin(t * 83)) * (0.6 + 0.4 * sin(PI * t)), 8);
    const NU = 46, NV = 26, id = new Int32Array((NU + 1) * (NV + 1)).fill(-1), at = (u, w) => { const p = mix3(a, b, 0.07 + 0.86 * u), f = fbm(u * 6 + yi * 9, w * 1.2, 3, 3) - 0.5; return [p[0] + 0.1 + w * w * 0.9 + f * w * 2.2 + 0.18 * sin(u * 40 + w * 2) * w, p[1] - r - w * drop, p[2] + (fbm(u * 5, w * 3, yi * 7, 2) - 0.5) * w * 0.8]; }, alive = (u, w) => min((0.12 + 1.35 * fbm(u * 7 + yi * 3, 2, yi, 3) * (0.55 + 0.45 * sin(u * 17 + yi)) - w) * 2.2, (0.66 - fbm(u * 13, w * 7, yi + 5, 2)) * 4, min(u, 1 - u) * 12 - 0.1);
    for (let j = 0; j < NV; j++) for (let k = 0; k < NU; k++) if (max(alive(k / NU, j / NV), alive((k + 1) / NU, j / NV), alive(k / NU, (j + 1) / NV), alive((k + 1) / NU, (j + 1) / NV)) > -0.15) { const V = (kk, jj) => { const q = kk + jj * (NU + 1); if (id[q] < 0) { const u = kk / NU, w = jj / NV, p = at(u, w), e = at(u + 0.01, w), f = at(u, w + 0.01), n = crs3([f[0] - p[0], f[1] - p[1], f[2] - p[2]], [e[0] - p[0], e[1] - p[1], e[2] - p[2]]); id[q] = m.v(...p, ...n, u * 16, w * drop); m.b[id[q] * 8 + 6] = clamp(64 + alive(u, w) * 63, 1, 127); } return id[q]; }; const A = V(k, j), B = V(k + 1, j), C = V(k + 1, j + 1), D = V(k, j + 1); m.i.push(A, B, C, A, C, D); }
  });
  spar([-15.75, 18.2, 0.1], [-3.2, 0.2, 6.95], 0.26); spar([4, 0.4, -4.2], [12.5, 0.36, 3.2], 0.2); spar([24.5, 1.5, 0], [34, 5.25, 0], 0.4);
  for (const [x, y, r] of [[0, 17.5, 1.9], [0, 26.5, 1.1], [16.6, 15, 1.6], [-16, 12.5, 1.3]]) { m.set(OAK, 0.6); m.lathe([[0.3, -0.12], [r, -0.12], [r, -0.12], [r + 0.05, -0.08], [r + 0.05, 0.14], [r + 0.05, 0.14], [r - 0.06, 0.14], [r - 0.06, 0.14], [r - 0.06, 0.06], [r - 0.06, 0.06], [0.3, 0.06]], [x, y, 0], [0, 1, 0], 26); for (let k = 0; k < 8; k++) { const a = k / 8 * TAU; m.set(OAK); m.beam([[x + cos(a) * 0.35, y - 0.55, sin(a) * 0.35], [x + cos(a) * r * 0.92, y - 0.14, sin(a) * r * 0.92]], 0.1, 0.12); if (r > 1.2) baluster(x + cos(a) * (r - 0.02), y + 0.12, sin(a) * (r - 0.02), 0.8, OAK); } if (r > 1.2) { const P = []; for (let k = 0; k <= 24; k++) { const a = 0.4 + k / 24 * 5; P.push([x + cos(a) * (r - 0.02), y + 0.96, sin(a) * (r - 0.02)]); } m.set(OAK); m.beam(P, 0.1, 0.08, [0, 1, 0], 0.015, true, 9); } }
  m.set(ROPE); m.rope([0.3, 26, 0], [16.4, 15.4, 0], 0.6, 0.045, 14, 5); m.rope([0.4, 17, 0], [15.6, 3.4, 0.4], 0.8, 0.055, 14, 5); m.rope([16.9, 21.5, 0], [33.4, 5.2, 0], 1, 0.045, 16, 5); m.rope([16.6, 14.6, 0], [29.5, 3.7, 0], 0.6, 0.05, 14, 5); m.rope([-16, 17, 0], [-0.4, 9, 0], 0.7, 0.04, 12, 5);
  for (const [a, b] of [[[0, 24.3, 6.2], [0.4, 9.5, 7]], [[0.6, 16.4, 9.2], [-6, 2.1, 6]], [[16.4, 12, 7.6], [9, 1.4, 6.3]], [[0, 15, -9.2], [1.5, 3, -8.2]]]) m.rope(a, b, 0.35, 0.028, 8, 4);
  // ---- beakhead: knee of the head, rails sweeping up to the figurehead, grating, catheads, anchor
  { const P = []; for (let k = 0; k <= 10; k++) { const t = k / 10; P.push([mix(27.2, 32.6, t), -1.9 + 4.1 * pow(t, 1.5), 0]); } for (let j = 0; j < 4; j++) { m.set(OAK, 0.1 + j * 0.2); m.beam(P.map((p, k) => [p[0], p[1] + j * 0.34 * (1 - k / 14), 0]), 0.36, 0.36, [0, 1, 0], 0.03, true, 9); }
    for (const s of [-1, 1]) for (const [y, dy, mat] of [[2.9, 0.1, GILT], [1.7, 0.9, OAK], [0.7, 1.6, GILT]]) { const R = []; for (let k = 0; k <= 12; k++) { const t = k / 12, st = skin(25.6, y, s, 0.12); R.push([mix(25.6, 32.3, t), y + dy * t - 0.9 * sin(PI * t) * (1 - 0.35 * t), mix(st[2], s * 0.2, pow(t, 0.75))]); } m.set(mat, 0.4); m.beam(R, 0.15, 0.2, [0, 1, 0], 0.035, true, 9); }
    for (const s of [-1, 1]) for (let k = 1; k < 5; k++) { const t = 0.12 + k * 0.17, x = mix(25.6, 32.3, t); const zt = mix(abs(skin(25.6, 2.9, s, 0.12)[2]), 0.2, pow(t, 0.75)), zb = mix(abs(skin(25.6, 0.7, s, 0.12)[2]), 0.2, pow(t, 0.75)); m.set(OAK); m.beam([[x, 0.7 + 1.6 * t - 0.9 * sin(PI * t) * (1 - 0.35 * t), s * zb], [x, 2.9 + 0.1 * t - 0.9 * sin(PI * t) * (1 - 0.35 * t), s * zt]], 0.13, 0.13, [1, 0, 0]); }
    for (let k = 0; k < 12; k++) { const x = 28.1 + k * 0.28, w = max(1.35 * (1 - k / 13), 0.2); m.set(DECK); m.beam([[x, 1.35 + k * 0.05, -w], [x, 1.35 + k * 0.05, w]], 0.12, 0.08); } for (const s of [-1, 1]) { m.set(OAK); m.beam([[27, 1.07, s * 0.16], [31.3, 1.84, s * 0.16]], 0.1, 0.14); m.beam([[31.2, 1.8, s * 0.16], [31.35, 1.3, s * 0.1]], 0.1, 0.1, [1, 0, 0]); }
    for (const s of [-1, 1]) { const c = skin(22.6, 3.6, s, 0); m.set(OAK); m.beam([[21.2, 3.35, c[2] - s * 1.4], [23, 3.85, c[2] + s * 1.6]], 0.34, 0.36); if (s > 0) { m.set(ROPE); m.rope([23, 3.7, c[2] + 1.5], [23, 1.35, c[2] + 1.45], 0, 0.045, 3, 5); m.at(23, 0.2, c[2] + 1.4, 0.2, 0, 0.12, 1, () => { m.set(IRON); m.lathe([[0.09, -2.3], [0.1, 0.9], [0.07, 1]], [0, 0, 0], [0, 1, 0], 10); const R = []; for (let k = 0; k <= 14; k++) { const a = mix(-1.15, 1.15, k / 14); R.push([sin(a) * 1.35, -0.95 - cos(a) * 1.35, 0]); } m.tube(R, (t) => 0.12 - 0.05 * abs(t * 2 - 1), 8); for (const q of [-1, 1]) m.beam([[q * 1.02, -1.72, 0], [q * 1.36, -1.22, 0]], 0.5, 0.07, [q, -0.6, 0], 0.02); m.set(OAK); m.beam([[0, 0.85, -1.3], [0, 0.85, 1.3]], 0.2, 0.2); m.set(IRON); const Q = []; for (let k = 0; k <= 14; k++) { const a = k / 14 * TAU; Q.push([cos(a) * 0.2, 1.18 + sin(a) * 0.2, 0]); } m.tube(Q, 0.035, 6); }); } } }

  // figurehead: a gilded sea serpent rearing from the knee of the head
  { const S = [[31.4, 0.9, 0], [32.2, 1.5, 0.05], [33, 2.0, 0.1], [33.45, 2.65, 0.02], [33.3, 3.3, -0.1], [32.95, 3.75, -0.06], [33.0, 4.15, 0], [33.35, 4.35, 0]], P = []; for (let k = 0; k <= 42; k++) { const t = k / 42 * 6.999, i = min(floor(t), 6), f = t - i, q = (j) => S[clamp(j, 0, 7)]; P.push([0, 1, 2].map((c) => 0.5 * (2 * q(i)[c] + (q(i + 1)[c] - q(i - 1)[c]) * f + (2 * q(i - 1)[c] - 5 * q(i)[c] + 4 * q(i + 1)[c] - q(i + 2)[c]) * f * f + (3 * q(i)[c] - q(i - 1)[c] - 3 * q(i + 1)[c] + q(i + 2)[c]) * f * f * f))); }
    m.set(GILT, 0.6); m.tube(P, (t) => (0.34 - 0.17 * t) * (1 + 0.05 * sin(t * 150)), 14); for (let k = 3; k < 38; k += 2) { const p = P[k], a = P[k - 1], b = P[k + 1], t = nrm3([b[0] - a[0], b[1] - a[1], 0]), n = [-t[1], t[0], 0], r = 0.33 - 0.16 * k / 42, h = 0.2 + 0.1 * sin(k * 0.35); m.beam([[p[0] + n[0] * r * 0.8, p[1] + n[1] * r * 0.8, p[2]], [p[0] + n[0] * (r + h) - t[0] * 0.14, p[1] + n[1] * (r + h) - t[1] * 0.14, p[2]]], 0.16, 0.05, [0, 0, 1], 0.015); } // spines
    m.lathe([[0, -0.28], [0.15, -0.2], [0.24, -0.02], [0.22, 0.14], [0.13, 0.36], [0.13, 0.58], [0.1, 0.68], [0, 0.71]], [33.3, 4.42, 0], nrm3([1, -0.12, 0]), 16); m.lathe([[0, -0.05], [0.12, 0], [0.09, 0.3], [0.07, 0.5], [0, 0.55]], [33.35, 4.2, 0], nrm3([1, -0.5, 0]), 12);
    for (const s of [-1, 1]) { m.lathe([[0.07, -0.02], [0.055, 0.03], [0, 0.05]], [33.46, 4.52, s * 0.19], [0.3, 0.3, s], 10); for (const [dx, dy, l] of [[-0.35, 0.3, 0.55], [-0.5, 0.05, 0.5], [-0.42, -0.22, 0.4]]) m.beam([[33.2, 4.4, s * 0.17], [33.2 + dx * l * 1.5, 4.4 + dy * l * 1.6, s * (0.2 + l * 0.75)]], 0.15, 0.035, [0.3, 1, 0], 0.012); volute(31.6, 0.8, s * 0.35, 0.3, 1, GILT, s); } }
  // ---- guns: barrel with its mouldings on a stepped truck carriage
  const gun = (x, y, z, ry, rz = 0, rx = 0) => m.at(x, y, z, ry, rz, rx, 1, () => {
    m.set(IRON, 0.5); m.lathe([[0, -0.32], [0.05, -0.3], [0.075, -0.24], [0.05, -0.18], [0.05, -0.18], [0.12, -0.14], [0.2, -0.08], [0.225, 0], [0.225, 0], [0.225, 0.07], [0.205, 0.09], [0.205, 0.09], [0.195, 0.62], [0.195, 0.62], [0.215, 0.64], [0.215, 0.7], [0.185, 0.72], [0.185, 0.72], [0.172, 1.22], [0.172, 1.22], [0.19, 1.24], [0.19, 1.29], [0.158, 1.31], [0.158, 1.31], [0.125, 2.25], [0.13, 2.3], [0.175, 2.43], [0.175, 2.47], [0.15, 2.5], [0.15, 2.5], [0.085, 2.5], [0.085, 2.5], [0.08, 2.1], [0, 2.1]], [-0.9, 0.86, 0], [1, 0.03, 0], 20);
    m.lathe([[0, -0.36], [0.07, -0.36], [0.07, -0.36], [0.07, 0.36], [0.07, 0.36], [0, 0.36]], [0.12, 0.86, 0], [0, 0, 1], 10);
    for (const s of [-1, 1]) { m.set(OAK, 0.3); m.box(-0.95, 0.22, s * 0.27 - 0.055, 0.5, 0.52, s * 0.27 + 0.055); m.box(-0.6, 0.52, s * 0.27 - 0.055, 0.5, 0.68, s * 0.27 + 0.055); m.box(-0.22, 0.68, s * 0.27 - 0.055, 0.5, 0.84, s * 0.27 + 0.055); m.set(IRON); m.box(0.02, 0.9, s * 0.27 - 0.06, 0.24, 0.94, s * 0.27 + 0.06); for (const q of [-0.72, 0.3]) { m.set(OAK, 0.8); m.lathe([[0.03, -0.055], [0.17, -0.055], [0.17, -0.055], [0.185, -0.03], [0.185, 0.03], [0.17, 0.055], [0.17, 0.055], [0.03, 0.055]], [q, 0.185, s * 0.42], [0, 0, 1], 14); } }
    m.set(OAK); for (const q of [-0.72, 0.3]) m.box(q - 0.07, 0.13, -0.45, q + 0.07, 0.25, 0.45); m.box(-0.5, 0.5, -0.24, -0.1, 0.62, 0.24, 0.03); m.set(ROPE); m.rope([-1.05, 0.86, 0.05], [0.4, 0.55, 0.75], 0.4, 0.035, 8, 5); m.rope([-1.05, 0.86, -0.05], [0.4, 0.55, -0.75], 0.4, 0.035, 8, 5);
  });
  m.i = INT; for (const s of [-1, 1]) for (const x of GUNX) gun(x, -3.18, s * (shb(x, -2) - 1.35), -s * PI / 2); gun(-5.5, -3.12, 1.5, 0.7, 0, 0); gun(9, -3.02, -3.2, 2.5, 0.05, 1.35);
  m.set(IRON); for (const [x, z] of [[-4.2, 5.4], [6.2, -5.4], [-8, -5.1]]) { m.set(OAK); m.box(x - 0.6, -3.18, z - 0.13, x + 0.6, -3.02, z + 0.13); m.set(IRON); for (let k = 0; k < 7; k++) if (rnd() > 0.2) m.lathe([[0, -0.08], [0.057, -0.057], [0.08, 0], [0.057, 0.057], [0, 0.08]], [x - 0.5 + k * 0.165, -2.96, z], [0, 1, 0], 8); }
  // stanchions, hammocks slung between the beams
  for (const [x, y, t] of POSTS) { const h = t - y; m.set(OAK, 0.4); m.box(x - 0.13, y, -0.13, x + 0.13, y + 0.35, 0.13); m.lathe([[0.125, 0.34], [0.09, 0.45], [0.115, h * 0.45], [0.09, h - 0.42], [0.125, h - 0.28]], [x, y, 0], [0, 1, 0], 14); m.box(x - 0.13, t - 0.3, -0.13, x + 0.13, t - 0.12, 0.13); m.box(x - 0.13, t - 0.14, -0.42, x + 0.13, t + 0.02, 0.42, 0.04); }
  for (const [x, z, l] of [[-7.4, 2.6, 2.4], [-1, -2.7, 2.4], [6.8, 2.9, 2.2], [-12.4, -3, 1.4]]) { m.set(CANVAS, rnd()); const NU = 14, NV = 6, V = []; for (let j = 0; j <= NV; j++) for (let k = 0; k <= NU; k++) { const u = k / NU, w = j / NV * 2 - 1, g = sin(PI * u), y = -0.55 - 0.95 * g + 0.34 * w * w * g, dz = 0.38 * w * pow(g, 0.6); V.push(m.v(x + (u - 0.5) * l, y, z + dz, 0.2 * cos(PI * u), 1, -w * 0.9, u * l, w * 0.4)); } for (let j = 0; j < NV; j++) for (let k = 0; k < NU; k++) { const a = k + j * (NU + 1); m.i.push(V[a], V[a + 1], V[a + NU + 2], V[a], V[a + NU + 2], V[a + NU + 1]); } m.set(ROPE); for (const s of [-1, 1]) { const e = x + s * (l / 2 + 0.1), n = (e - 0.7) / 1.4, bx = (s > 0 ? Math.ceil(n) : floor(n)) * 1.4 + 0.7; m.rope([x + s * l / 2, -0.55, z], [bx, -0.36, z], 0, 0.02, 2, 4); m.lathe([[0.03, -0.09], [0.05, -0.05], [0.05, 0.02]], [bx, -0.4, z], [0, 1, 0], 7); } }
  // ---- hold: staved barrels with iron hoops, battened crates
  const barrel = (x, y, z, t, tilt = 0) => m.at(x, y, z, t, tilt, 0, 1, () => { const f = (h) => 0.4 + 0.085 * sin(PI * clamp(h / 1.16, 0, 1)); for (let k = 0; k < 14; k++) { const a = k / 14 * TAU, b = (k + 0.94) / 14 * TAU, rn = rnd(); m.set(DECK, rn * 0.6); for (let j = 0; j < 5; j++) { const h0 = 1.16 * j / 5, h1 = 1.16 * (j + 1) / 5, r0 = f(h0) + rn * 0.008, r1 = f(h1) + rn * 0.008; m.quad([cos(b) * r0, h0, sin(b) * r0], [cos(a) * r0, h0, sin(a) * r0], [cos(a) * r1, h1, sin(a) * r1], [cos(b) * r1, h1, sin(b) * r1]); } } m.set(DECK, 0.7); m.lathe([[0.36, 1.1], [0, 1.1]], [0, 0, 0], [0, 1, 0], 14); m.lathe([[0.42, 1.16], [0.36, 1.16], [0.36, 1.16], [0.36, 1.09]], [0, 0, 0], [0, 1, 0], 14); m.set(IRON); for (const h of [0.06, 0.3, 0.86, 1.1]) m.lathe([[f(h - 0.03) + 0.004, h - 0.03], [f(h) + 0.02, h - 0.03], [f(h) + 0.02, h - 0.03], [f(h) + 0.02, h + 0.03], [f(h) + 0.02, h + 0.03], [f(h + 0.03) + 0.004, h + 0.03]], [0, 0, 0], [0, 1, 0], 18); });
  const crate = (x, y, z, t, s = 0.46) => m.at(x, y, z, t, 0, 0, 1, () => { for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) for (let k = 0; k < 4; k++) { const h = s * 2 * (k + 0.5) / 4; m.set(DECK); if (a) m.beam([[a * (s - 0.02), h, -s + 0.03], [a * (s - 0.02), h, s - 0.03]], 0.03, s / 2 - 0.012, [0, 1, 0], 0.006); else m.beam([[-s + 0.03, h, b * (s - 0.02)], [s - 0.03, h, b * (s - 0.02)]], 0.03, s / 2 - 0.012, [0, 1, 0], 0.006); } for (let k = 0; k < 4; k++) { m.set(DECK); if (rnd() > 0.12) m.beam([[-s, s * 2, -s + s / 2 * (k + 0.5)], [s, s * 2, -s + s / 2 * (k + 0.5)]], s / 2 - 0.012, 0.035); } m.set(OAK); for (const a of [-1, 1]) for (const b of [-1, 1]) m.box(a * s - 0.04, 0, b * s - 0.04, a * s + 0.04, s * 2, b * s + 0.04); for (const a of [-1, 1]) { m.beam([[a * (s + 0.01), 0.08, -s], [a * (s + 0.01), s * 2 - 0.08, s]], 0.03, 0.1); m.beam([[-s, 0.08, a * (s + 0.01)], [s, s * 2 - 0.08, a * (s + 0.01)]], 0.03, 0.1); } });
  for (const [x, z, k, t] of CARGO) { if (k) { barrel(x, -6.17, z, t * 9); if (k > 1) barrel(x, -5, z, t * 5); } else crate(x, -6.17, z, t); }
  // rope coils and sacks
  const coil = (x, y, z, r) => { m.set(ROPE); for (let j = 0; j < 4; j++) { const P = []; for (let k = 0; k <= 18; k++) { const a = k / 18 * TAU; P.push([x + cos(a) * (r + rr(-0.012, 0.012)), y + 0.05 + j * 0.075, z + sin(a) * (r + rr(-0.012, 0.012))]); } m.tube(P, 0.04, 6); } };
  coil(-10.8, -6.18, 1.4, 0.4); coil(8.7, -3.18, 4.4, 0.42); m.i = EXT; coil(-6.5, 0.12, 4.9, 0.45); coil(12.6, 0.12, -4.4, 0.4); coil(18.4, 2.92, -2.2, 0.38);
  // ---- deck fittings: capstan, wheel, binnacle, bell, pin rails
  m.set(OAK, 0.6); m.lathe([[0.62, 0], [0.62, 0.14], [0.62, 0.14], [0.4, 0.2], [0.34, 0.6], [0.42, 0.98], [0.42, 0.98], [0.76, 1], [0.8, 1.08], [0.8, 1.22], [0.76, 1.3], [0.76, 1.3], [0.2, 1.36], [0, 1.36]], [8, 0.1, 0], [0, 1, 0], 24); for (let k = 0; k < 8; k++) { const a = k / 8 * TAU + 0.2; m.set(OAK); m.beam([[8 + cos(a) * 0.38, 0.3, sin(a) * 0.38], [8 + cos(a) * 0.44, 1.05, sin(a) * 0.44]], 0.1, 0.1, [cos(a), 0, sin(a)]); if (k % 3 === 0) m.beam([[8 + cos(a) * 0.5, 1.26, sin(a) * 0.5], [8 + cos(a) * 2.3, 1.24, sin(a) * 2.3]], 0.09, 0.09); }
  m.at(-14.2, 4.47, 0, 0, 0, 0, 1, () => { for (const x of [-0.12, 0.42]) { m.set(FINE); m.beam([[x, -1.2, -0.28], [x, 0.08, 0]], 0.09, 0.12, [1, 0, 0]); m.beam([[x, -1.2, 0.28], [x, 0.08, 0]], 0.09, 0.12, [1, 0, 0]); } m.set(FINE, 0.8); m.lathe([[0, -0.1], [0.05, -0.1], [0.05, 0.12], [0.14, 0.14], [0.14, 0.44], [0.05, 0.46], [0.05, 0.62], [0, 0.62]], [-0.2, 0, 0], [1, 0, 0], 12); for (const [r, w] of [[0.7, 0.1], [0.62, 0.06]]) m.lathe([[r - 0.04, -w / 2], [r + 0.04, -w / 2], [r + 0.04, -w / 2], [r + 0.04, w / 2], [r + 0.04, w / 2], [r - 0.04, w / 2], [r - 0.04, w / 2], [r - 0.04, -w / 2]], [-0.16, 0, 0], [1, 0, 0], 30); for (let k = 0; k < 8; k++) { const a = k / 8 * TAU; m.lathe([[0.03, 0.08], [0.045, 0.3], [0.025, 0.42], [0.035, 0.6], [0.035, 0.76], [0.02, 0.78], [0.035, 0.86], [0.025, 0.98], [0, 1]], [-0.16, 0, 0], [0, cos(a), sin(a)], 7); } m.set(BRASS); m.lathe([[0.12, -0.03], [0.1, 0.03], [0, 0.05]], [-0.22, 0, 0], [-1, 0, 0], 12); });
  m.at(-15.6, 3.32, 0.95, 0, 0, 0, 1, () => { m.set(FINE); m.box(-0.28, 0, -0.35, 0.28, 0.95, 0.35, 0.03); m.box(-0.33, 0.95, -0.4, 0.33, 1.03, 0.4, 0.02); m.set(BRASS); m.lathe([[0.17, 0], [0.18, 0.08], [0.13, 0.17], [0, 0.22]], [0, 1.03, 0], [0, 1, 0], 14); });
  m.at(14.35, 2.92, 0, 0, 0, 0, 1, () => { m.set(OAK); for (const s of [-1, 1]) m.box(-0.09, 0, s * 0.5 - 0.09, 0.09, 1.9, s * 0.5 + 0.09); m.beam([[0, 1.95, -0.75], [0, 1.95, 0.75]], 0.26, 0.16); m.set(GILT); m.lathe([[0.1, 0], [0.13, 0.08], [0, 0.22]], [0, 2.03, 0], [0, 1, 0], 10); m.set(BRASS, 0.4); m.lathe([[0.04, 0.34], [0.12, 0.31], [0.15, 0.2], [0.17, 0.06], [0.24, 0], [0.22, -0.01], [0.14, 0.06]], [0, 1.45, 0], [0, 1, 0], 18); });
  for (const s of [-1, 1]) for (const x of [-3, 2.2, 7.2]) { const z = s * (shb(x, 1) - 0.5); m.set(OAK); m.beam([[x - 1, 0.95, z], [x + 1, 0.95, z]], 0.2, 0.1); for (let k = 0; k < 7; k++) { m.set(FINE); m.lathe([[0.02, -0.22], [0.02, 0.05], [0.034, 0.08], [0.03, 0.2], [0, 0.23]], [x - 0.85 + k * 0.28, 0.98, z], [0, 1, 0], 6); if (k % 2) { m.set(ROPE); m.rope([x - 0.85 + k * 0.28, 1, z], [x - 0.8 + k * 0.28, 0.35, z - s * 0.06], 0, 0.045, 3, 5); } } }
  // ---- great cabin, wardroom, poop cabin
  m.i = INT; const table = (x, y, z, L, D, H) => { m.set(FINE, 0.7); for (let k = 0; k < 5; k++) m.beam([[x - L / 2, y + H, z - D / 2 + D * (k + 0.5) / 5], [x + L / 2, y + H, z - D / 2 + D * (k + 0.5) / 5]], D / 5 - 0.006, 0.07); m.box(x - L / 2 + 0.12, y + H - 0.17, z - D / 2 + 0.1, x + L / 2 - 0.12, y + H - 0.04, z + D / 2 - 0.1); for (const a of [-1, 1]) for (const b of [-1, 1]) m.lathe([[0.05, 0], [0.085, 0.05], [0.045, 0.14], [0.09, 0.36], [0.05, 0.56], [0.07, 0.62], [0.07, H - 0.1]], [x + a * (L / 2 - 0.2), y, z + b * (D / 2 - 0.18)], [0, 1, 0], 10); };
  const chair = (x, y, z, t) => m.at(x, y, z, t, 0, 0, 1, () => { m.set(FINE); m.box(-0.24, 0.42, -0.24, 0.24, 0.48, 0.24); for (const a of [-1, 1]) for (const b of [-1, 1]) m.box(a * 0.2 - 0.03, 0, b * 0.2 - 0.03, a * 0.2 + 0.03, a < 0 ? 1.15 : 0.42, b * 0.2 + 0.03); m.box(-0.23, 0.98, -0.2, -0.17, 1.12, 0.2); m.box(-0.225, 0.68, -0.05, -0.18, 1, 0.05); m.set(CLOTH, 0.85); m.box(-0.2, 0.48, -0.2, 0.2, 0.53, 0.2, 0.03); });
  const candle = (x, y, z) => { m.set(BRASS); m.lathe([[0.12, 0], [0.12, 0.02], [0.02, 0.05], [0.03, 0.16], [0.02, 0.2], [0.05, 0.25], [0.05, 0.27], [0, 0.27]], [x, y, z], [0, 1, 0], 12); m.set(CLOTH, 0.13); m.lathe([[0.022, 0.26], [0.02, 0.36], [0, 0.37]], [x, y, z], [0, 1, 0], 7); };
  const chest = (x, y, z, t, w = 1.1) => m.at(x, y, z, t, 0, 0, 1, () => { m.set(FINE); m.box(-w / 2, 0, -0.36, w / 2, 0.46, 0.36); m.set(FINE, 0.3); for (let k = 0; k < 7; k++) { const a = PI * (k + 0.5) / 7, r = 0.36; m.beam([[-w / 2, 0.48 + sin(a) * 0.24, cos(a) * r * 0.97], [w / 2, 0.48 + sin(a) * 0.24, cos(a) * r * 0.97]], 0.165, 0.04, [0, sin(a), cos(a) * 0.7], 0.008); } m.set(BRASS, 0.6); for (const q of [-0.36, 0, 0.36]) { const P = []; for (let k = 0; k <= 10; k++) { const a = PI * k / 10; P.push([q * w, 0.48 + sin(a) * 0.265, cos(a) * 0.385]); } m.beam([[q * w, 0.02, 0.385], ...P, [q * w, 0.02, -0.385]], 0.06, 0.018, [0, 0, 1], 0.003, false, 9); } m.box(-0.07, 0.34, 0.36, 0.07, 0.54, 0.41); });
  table(-23.7, 0.12, 0, 3.4, 1.8, 0.93); for (const [x, z, t] of [[-24.6, 1.35, 1.7], [-23, 1.4, 1.5], [-24.2, -1.4, -1.6], [-22.8, -1.35, -1.4], [-21.4, 0.2, 3.4]]) chair(x, 0.12, z, t);
  candle(-24.3, 1.09, 0.1); candle(-22.7, 1.09, -0.3); m.set(CLOTH, 0.13); m.beam([[-24, 1.1, -0.45], [-23.1, 1.1, -0.35]], 0.62, 0.012, [0, 1, 0], 0); m.set(BRASS); m.lathe([[0.16, 0], [0.16, 0.03], [0.02, 0.04], [0.02, 0.1]], [-22.9, 1.09, 0.35], [0, 1, 0], 14); m.at(-22.9, 1.38, 0.35, 0, 0.35, 0, 1, () => { m.set(CLOTH, 0.45); m.lathe([[0, -0.2], [0.14, -0.14], [0.2, 0], [0.14, 0.14], [0, 0.2]], [0, 0, 0], [0, 1, 0], 18); m.set(BRASS); const P = []; for (let k = 0; k <= 20; k++) { const a = k / 20 * TAU; P.push([cos(a) * 0.24, sin(a) * 0.24, 0]); } m.tube(P, 0.012, 5); });
  chest(-26.45, 0.12, -3, 0, 1.05); chest(-26.6, 3.32, 2.2, 1.2); // bookshelf
  m.set(FINE); m.box(-20.62, 0.12, 1.6, -20.1, 2.9, 1.66); m.box(-20.62, 0.12, 3.74, -20.1, 2.9, 3.8); m.box(-20.16, 0.12, 1.6, -20.11, 2.9, 3.8); for (let j = 0; j < 5; j++) { const y = 0.16 + j * 0.68; m.set(FINE); m.box(-20.62, y - 0.02, 1.62, -20.1, y + 0.02, 3.78); if (j < 4) for (let z = 1.72; z < 3.68;) { const w = rr(0.04, 0.09), h = rr(0.32, 0.52); if (rnd() < 0.8) { m.set(CLOTH); m.at(-20.36, y + 0.02, z + w / 2, 0, 0, rnd() < 0.15 ? 0.25 : 0, 1, () => { m.box(-0.17, 0, -w / 2, 0.17, h, w / 2, 0.008); }); } z += w + 0.008; } } m.set(GILT); m.box(-20.68, 2.88, 1.52, -20.04, 3, 3.88, 0.03);
  table(-16, 0.12, 0, 3.2, 2, 0.87); for (const [x, z, t] of [[-17, 1.5, 1.6], [-15.2, -1.5, -1.7], [-16.7, -1.55, -1.4]]) chair(x, 0.12, z, t); candle(-16.7, 1.03, 0.3); m.set(BRASS); for (let k = 0; k < 4; k++) m.lathe([[0.05, 0], [0.012, 0.02], [0.012, 0.07], [0.05, 0.1], [0.06, 0.17], [0.052, 0.17], [0.03, 0.11], [0, 0.1]], [-15.8 + k * 0.33, 1.03, k % 2 ? -0.55 : 0.6], [0, 1, 0], 10);
  table(-24, 3.32, -1.9, 1.6, 0.9, 0.78); chair(-24, 3.32, -1.32, 1.5); candle(-24.4, 4.14, -2); { const s = 1; m.at(-22, 3.32, 2.7, 0, 0, 0, 1, () => { m.set(FINE); m.box(-1.05, 0.3, -0.5, 1.05, 0.45, 0.5); for (const q of [-1, 1]) for (const r of [-1, 1]) m.lathe([[0.06, 0], [0.05, 0.5], [0.07, 1.1], [0.09, 1.15], [0, 1.28]], [q * 1.02, 0, r * 0.48], [0, 1, 0], 9); m.set(CLOTH, 0.88); m.box(-1, 0.45, -0.46, 1, 0.62, 0.46, 0.06); m.set(CLOTH, 0.13); m.box(-0.95, 0.6, -0.32, -0.55, 0.76, 0.32, 0.07); }); }
  // hanging lanterns
  for (const [x, y, z] of [[-21.7, 2.7, 0], [-16.9, 2.75, 0.8], [-8, -0.75, 1.9], [2, -0.75, -2], [-21.8, -0.8, 0], [0.8, -4, 1.6], [-7, -4, -1.7]]) { m.set(IRON); m.tube([[x, y + 0.68, z], [x, y - 0.05, z]], 0.014, 5); lantern(x, y - 0.62, z, 0.45); }
  // ballast in the bilge breach, splinters and fallen planks on the hold and gun decks
  for (let k = 0; k < 60; k++) { const x = rr(-11, 11.5), z = rr(-1, 1) * (shb(x, -6) - 0.6); m.set(STONE); m.at(x, -6.14, z, rnd() * 6, rnd() * 3, rnd() * 3, rr(0.07, 0.2), () => m.lathe([[0, -0.8], [0.75, -0.55], [1, 0.05], [0.7, 0.6], [0, 0.85]], [0, 0, 0], [0, 1, 0], 7)); }
  for (let k = 0; k < 34; k++) { const g = rnd() < 0.5, x = rr(-13, 12), z = rr(-1, 1) * (g ? 3.6 : 4.8), y = g ? -6.165 : -3.165, a = rnd() * TAU, L = rr(0.6, 2.2); m.set(rnd() < 0.5 ? DECK : OAK); if (!g && HATCHES.some((h) => h[3] === -3.3 && [0, 0.25, 0.5, 0.75, 1].some((t) => { const X = x + cos(a) * L * t, Z = z + sin(a) * L * t; return X > h[0] - 0.3 && X < h[1] + 0.3 && abs(Z) < h[2] + 0.3; }))) continue; m.beam([[x, y, z], [x + cos(a) * L, y + rr(0, 0.12), z + sin(a) * L]], rr(0.12, 0.26), 0.05); }

  // ---- silt, and what fell off her
  const seed0 = _seed; rseed(2207); m.i = EXT; for (const d of WRECKAGE.drift) { m.i = d[8] || d[1] > -0.5 ? EXT : INT; growDrift(m, d, d[8] ? (x, y, z) => abs(z) > shb(x, y) - 0.2 : null); }
  m.i = EXT; for (const [a, b, R] of WRECKAGE.timber) { const r = R - 0.08; // (solid a little beyond the wood: the grid is coarse)
    m.set(OAK, rnd()); const w = mix3(a, b, 0.5); w[1] += rr(-0.04, 0.06); m.beam([a, w, b], r * 1.8, r * 1.7, [0, 1, 0], 0.03); for (let k = 0; k < 3; k++) { const e = rr(-0.1, 0.1), f = rr(-0.08, 0.08), l = rr(0.15, 0.5); m.beam([[b[0], b[1] + e, b[2] + f], [b[0] + (b[0] - a[0]) * l * 0.25, b[1] + e + rr(-0.05, 0.05), b[2] + f + (b[2] - a[2]) * l * 0.25]], 0.08, 0.07, [0, 1, 0], 0.015); } }
  for (const [cx, cz, sx, sz, n] of [[-3.9, 8.9, 5, 1.6, 22], [10.2, -8.8, 3.4, 1.4, 14], [-16.6, 8.2, 3.6, 1.7, 18], [5, -8.4, 3.4, 1.2, 12], [-28.5, 0, 2, 4, 12]]) for (let k = 0; k < n; k++) {
    const x = cx + rr(-1, 1) * sx, z = cz + rr(-1, 1) * sz, y = shipGround(x, z), a = rnd() * TAU, L = rr(0.4, 2.1); if (abs(z) < shb(x, y) + 0.4 && x > -28) continue;
    if (rnd() < 0.3) { m.set(STONE); m.at(x, y + 0.02, z, rnd() * 6, rnd() * 3, rnd() * 3, rr(0.09, 0.24), () => m.lathe([[0, -0.8], [0.75, -0.55], [1, 0.05], [0.7, 0.6], [0, 0.85]], [0, 0, 0], [0, 1, 0], 7)); }
    else { const X = x + cos(a) * L, Z = z + sin(a) * L; if (abs(Z) < shb(X, y) + 0.2 && X > -28) continue; m.set(rnd() < 0.5 ? DECK : OAK); m.beam([[x, y + 0.03, z], [X, shipGround(X, Z) + rr(0.02, 0.2), Z]], rr(0.14, 0.28), 0.055, [0, 1, 0], 0.012); }
  }
  // ---- what grows on her: thick where there is light and moving water, thin on the gun deck, next to nothing in the hold.
  // Fewer pieces on Medium, fewer still on Low (?lush: the verification tools see them all)
  const BIG = [], FINE_ = Array.from({ length: 8 }, () => []), amt = CAPQ.has('lush') ? 1 : [1, 0.34, 0.12][LV], fineAt = (x) => FINE_[clamp(floor((x + 32) / 8), 0, 7)], bare = new Set([ROPE, CANVAS, GLASS, CLOTH, BRASS, SAND, GROW, WEED]);
  const aboard = [[-23.4, 1.1, 0.4], [-23, 3.34, 1.6], [-16.6, 1.04, -0.5], [5, -3.16, 3.4], [19, -3.16, -1], [9.8, -6.16, 0.5], [-18, -6.16, 0.8]]; // the relics: nothing on top of them
  const light = (p, n) => { const x = p[0] + n[0] * 0.3, y = p[1] + n[1] * 0.3, z = p[2] + n[2] * 0.3; if (abs(z) > shb(x, y) + 0.05 || y > stopY(x) || x < strn(y) || x > sxb(y)) return n[1] < -0.5 ? 0.6 : 1; if (y > (x < -20 ? 6.1 : x < -12 ? 3.2 : x > 14 ? 2.8 : 0)) return 0.8; let l = 0.12; for (const [s, a, b, c, d] of BREACH.slice(0, 3)) l = max(l, 0.75 - 0.22 * hypot(max(abs(x - a) - c, 0), y - b, z - s * shb(a, b))); return l; };
  const grow = (list, n) => overMesh(m, list, round(n * amt), (x, y, z, t) => !bare.has(t), (p, q) => {
    const l = light(p, q); const pt = sstep(0.44, 0.6, fbm(p[0] * 0.45, p[1] * 0.45, p[2] * 0.45 + 9, 2)); if (rnd() > pow(l, 1.4) * (0.12 + 0.95 * pt)) return; // in colonies if (aboard.some((a) => hypot(p[0] - a[0], p[1] - a[1], p[2] - a[2]) < 0.9)) return;
    if (l === 0.8 && q[1] > 0.7 && rnd() < 0.75) return; growSpot(m, p, q, l, BIG, fineAt(p[0]));
    if (l === 1 && abs(q[2]) > 0.6) for (let k = 0; k < 4 * pt; k++) { const x = p[0] + rr(-0.7, 0.7), y = p[1] + rr(-0.45, 0.45), sd = p[2] > 0 ? 1 : -1; if (x > -27 && x < 25 && y < stopY(x) - 0.2 && !inBreach(x, y, sd, 1.1) && !SIDEPORTS.some((a) => abs(a[0] - x) < a[1] + 0.1 && y > a[2] - 0.1 && y < a[3] + 0.1)) growSpot(m, skin(x, y, sd, 0.05), q, l, BIG, fineAt(x)); } });
  grow([...EXT], 3400); grow([...INT], 1100);
  // weed hanging from the rails, the port sills and lintels, the channels and the rigging
  m.i = BIG; const hang = (n, f) => { for (let k = 0; k < round(n * amt); k++) f(rnd() < 0.5 ? 1 : -1); };
  hang(420, (sd) => { const x = rr(-27, 26), y = stopY(x); if (!inBreach(x, 1, sd, 1.1) && fbm(x * 0.6, 3, sd * 7, 2) > 0.44) growWeed(m, skin(x, y - 0.02, sd, 0.13), [0, 0, sd], rr(0.4, 1.5), 4 + rnd() * 4 | 0); });
  for (const q of SIDEPORTS) for (const sd of [1, -1]) hang(2.4, () => { const x = q[0] + rr(-0.9, 0.9) * q[1]; growWeed(m, skin(x, rnd() < 0.55 ? q[2] - 0.08 : q[3] + 0.06, sd, 0.12), [0, 0, sd], rr(0.2, 0.55), 3 + rnd() * 3 | 0); });
  for (const L of [EXT, INT]) overMesh(m, [...L], round(150 * amt), (x, y, z, t) => t === ROPE && y > 0.8 && (y > stopY(x) || abs(z) > shb(x, y)), (p, n) => { if (rnd() < 0.25) growCushion(m, p, n, rr(0.04, 0.1), GHUE.orange); else growWeed(m, p, [0, 0, 0], rr(0.25, 1), 2 + rnd() * 4 | 0); });

  // ---- one buffer: exterior first, then what only shows from closer by, then the barnacles in slices along her length
  const parts = [EXT, INT, BIG, ...FINE_], ib = new Uint32Array(parts.reduce((a, b) => a + b.length, 0)), at = []; let o = 0; for (const p of parts) { ib.set(p, o); at.push([o, p.length]); o += p.length; }
  _seed = seed0; return { n: m.n, p: m.p.subarray(0, m.n * 5), b: m.b.subarray(0, m.n * 8), ib, nExt: EXT.length, nBig: at[3][0], fine: at.slice(3) };
}
