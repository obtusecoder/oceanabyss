// ============================================================================
// what the sea grows on things and lays round them, as geometry: barnacles, cushions, sponges, soft coral, hanging weed,
// drifts of silt and rubble. Shared by the galleon and any other wreck or ruin built with Hard (galleon.js); the flat
// part of the same story (crust, film, dust) is seaGrowth() in shaders.js. Everything goes into the mesh m as it stands.
// Materials: 12 things that grow (colour from the random number, growHue()), 15 weed (sways, see vsShip), 16 silt
// ============================================================================
const GROW = 12, WEED = 15, SAND = 16;
const GHUE = { barnacle: 0.2, mussel: 0.4, orange: 0.56, yellow: 0.67, coral: 0.77, purple: 0.86, white: 0.95 };
const frame3 = (n) => { const s = nrm3(crs3(abs(n[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], n)); return [s, crs3(n, s)]; };
const onP = (p, s, t, n, a, b, c) => [p[0] + s[0] * a + t[0] * b + n[0] * c, p[1] + s[1] * a + t[1] * b + n[1] * c, p[2] + s[2] * a + t[2] * b + n[2] * c];
// a ring of points joined to the one before; prof: [radius, height] from the foot up, wob: how uneven
function growRings(m, p, n, prof, sides, wob, seed) {
  const [s, t] = frame3(n); let pr = -1;
  for (let k = 0; k < prof.length; k++) {
    const [r, h] = prof[k], a = prof[max(k - 1, 0)], b = prof[min(k + 1, prof.length - 1)], dr = b[0] - a[0], dh = b[1] - a[1], l = hypot(dr, dh) || 1, nr = dh / l, nh = -dr / l, first = m.n;
    for (let q = 0; q < sides; q++) { const A = q / sides * TAU, w = 1 + wob * (ihash(q, k >> 1, seed) - 0.5), c = cos(A), d = sin(A), v = onP(p, s, t, n, c * r * w, d * r * w, h * (1 + wob * 0.5 * (ihash(q, 7, seed) - 0.5))); m.v(v[0], v[1], v[2], s[0] * c * nr + t[0] * d * nr + n[0] * nh, s[1] * c * nr + t[1] * d * nr + n[1] * nh, s[2] * c * nr + t[2] * d * nr + n[2] * nh, A * r + seed, h); }
    if (pr >= 0) for (let q = 0; q < sides; q++) { const e = (q + 1) % sides; m.i.push(pr + q, pr + e, first + e, pr + q, first + e, first + q); }
    pr = first;
  }
}
const sd3 = () => rnd() * 1e6 | 0;
// a bed of barnacles: little cones, open at the top, over a disc of radius r
function growBarnacles(m, p, n, r, count) {
  const [s, t] = frame3(n);
  for (let k = 0; k < count; k++) { const a = rnd() * TAU, d = sqrt(rnd()) * r, z = rr(0.014, 0.034) * (1.25 - 0.5 * d / r), q = onP(p, s, t, n, cos(a) * d, sin(a) * d, -0.006), lean = nrm3([n[0] + rr(-0.25, 0.25), n[1] + rr(-0.25, 0.25), n[2] + rr(-0.25, 0.25)]); m.set(GROW, rnd() < 0.82 ? GHUE.barnacle : GHUE.white); growRings(m, q, lean, [[z, 0], [z * 0.62, z * 0.95], [z * 0.34, z * 0.6]], 6, 0.35, sd3()); }
}
// a low, lumpy cushion of sponge or encrusting coral
function growCushion(m, p, n, r, hue) { m.set(GROW, hue); const h = r * rr(0.28, 0.5), q = onP(p, n, n, n, 0, 0, -0.012); growRings(m, q, n, [[r, 0], [r * 0.93, h * 0.55], [r * 0.6, h * 0.95], [r * 0.12, h * 1.02]], 9, 0.55, sd3()); }
// a cluster of tube sponges, each with a rim and a dark mouth
function growSponge(m, p, n, h, hue) {
  const [s, t] = frame3(n), N = 1 + (rnd() * 4 | 0);
  for (let k = 0; k < N; k++) { const a = rnd() * TAU, d = k ? h * rr(0.16, 0.3) : 0, H = h * (k ? rr(0.4, 0.85) : 1), r = H * rr(0.13, 0.2), lean = nrm3([n[0] * 0.75 + rr(-0.3, 0.3), n[1] * 0.75 + 0.35 + rr(-0.1, 0.1), n[2] * 0.75 + rr(-0.3, 0.3)]); m.set(GROW, hue); growRings(m, onP(p, s, t, n, cos(a) * d, sin(a) * d, -0.02), lean, [[r * 0.75, 0], [r * 0.9, H * 0.35], [r * 1.12, H * 0.8], [r, H], [r * 0.72, H * 0.99], [r * 0.5, H * 0.6]], 8, 0.3, sd3()); }
}
// soft coral or a sea fan: a stem that forks; flat = 1 spreads it in one plane
function growCoral(m, p, n, h, hue, flat = 0) {
  const [s] = frame3(n), ax = nrm3([n[0] * 0.6, n[1] * 0.6 + 0.6, n[2] * 0.6]), f = nrm3([s[0] + rr(-0.4, 0.4), s[1], s[2] + rr(-0.4, 0.4)]);
  const arm = (a, d, L, r, g) => {
    const e = [a[0] + d[0] * L, a[1] + d[1] * L, a[2] + d[2] * L], mid = [(a[0] + e[0]) / 2 + rr(-0.05, 0.05) * L, (a[1] + e[1]) / 2 - 0.04 * L, (a[2] + e[2]) / 2 + rr(-0.05, 0.05) * L]; m.set(GROW, hue); m.tube([a, mid, e], (t) => r * (1 - 0.35 * t) * (g ? 1 : 1.25 - 0.5 * abs(t - 0.6)), 4); if (!g) return;
    for (let k = 0; k < (g > 1 ? 3 : 2); k++) { const w = (k - (g > 1 ? 1 : 0.5)) * rr(0.55, 0.85), u = flat ? 0 : rr(-0.7, 0.7), z = crs3(f, d); arm(e, nrm3([d[0] + f[0] * w + z[0] * u, d[1] + f[1] * w + z[1] * u + 0.12, d[2] + f[2] * w + z[2] * u]), L * rr(0.6, 0.85), r * 0.68, g - 1); }
  };
  arm([p[0] - n[0] * 0.02, p[1] - n[1] * 0.02, p[2] - n[2] * 0.02], ax, h * 0.36, h * 0.05, 2);
}
// weed: ribbons that hang (up = -1) or stand (up = 1) from p; v of the texture is the length, which the shader sways
function growWeed(m, p, n, len, count, up = -1) {
  for (let k = 0; k < count; k++) {
    const L = len * rr(0.45, 1.1), w = rr(0.012, 0.034), a = rnd() * TAU, sx = cos(a), sz = sin(a), q = [p[0] + rr(-0.09, 0.09), p[1], p[2] + rr(-0.09, 0.09)], K = L > 0.5 ? 5 : 3, cu = rr(-0.25, 0.25), ph = rnd() * 7, u0 = rnd() * 9; m.set(WEED, rnd()); let pr = -1;
    for (let j = 0; j <= K; j++) { const t = j / K, W = w * (0.5 + 1.1 * sin(PI * min(t * 0.8 + 0.12, 1))), o = 0.10 * sin(PI * min(t * 1.4, 1)), x = q[0] + n[0] * o + sx * sin(t * 5 + ph) * 0.03 * L + cu * t * t * L * sz, y = q[1] + up * t * L, z = q[2] + n[2] * o + sz * sin(t * 5 + ph) * 0.03 * L - cu * t * t * L * sx, i = m.v(x - sx * W, y, z - sz * W, -sz, 0.15, sx, u0, t * L); m.v(x + sx * W, y, z + sz * W, -sz, 0.15, sx, u0 + W * 9, t * L); if (pr >= 0) m.i.push(pr, pr + 1, i + 1, pr, i + 1, i); pr = i; }
  }
}
// whatever would settle at p on a surface facing n. l: light and open water, 0 to 1. Little grows in the dark.
// big and fine: index lists for what carries some way and for the barnacles, which only show from close by
function growSpot(m, p, n, l, big, fine) {
  const u = rnd(), up = n[1]; m.i = l < 0.3 ? (u < 0.6 ? fine : big) : up >= -0.4 && u < 0.42 ? fine : big; const  warm = () => { const h = rnd(); return h < 0.4 ? GHUE.orange : h < 0.62 ? GHUE.yellow : h < 0.8 ? GHUE.purple : GHUE.white; };
  if (l < 0.3) { if (u < 0.6) growBarnacles(m, p, n, rr(0.08, 0.2), 3 + rnd() * 6 | 0); else growCushion(m, p, n, rr(0.05, 0.12), GHUE.white); return; }
  if (up < -0.4) { if (u < 0.55) growCushion(m, p, n, rr(0.06, 0.16), warm()); else growWeed(m, p, n, rr(0.2, 0.6), 3 + rnd() * 3 | 0); return; }
  if (u < 0.42) growBarnacles(m, p, n, rr(0.12, 0.3), 9 + rnd() * 14 | 0);
  else if (u < 0.66) { const h = warm(); for (let k = 1 + rnd() * 3 | 0; k > 0; k--) { const [s, t] = frame3(n); growCushion(m, onP(p, s, t, n, rr(-0.2, 0.2), rr(-0.2, 0.2), 0), n, rr(0.07, 0.2), h); } }
  else if (u < 0.8) growSponge(m, p, n, rr(0.16, 0.42), warm());
  else if (u < 0.92 && l > 0.5) growCoral(m, p, n, rr(0.22, 0.5), rnd() < 0.6 ? GHUE.coral : rnd() < 0.5 ? GHUE.purple : GHUE.yellow, rnd() < 0.4 ? 1 : 0);
  else growWeed(m, p, n, rr(0.15, 0.45), 4 + rnd() * 5 | 0, up > 0.4 ? 1 : -1);
}
// count points spread evenly over the triangles of an index list: each(p, n, material). ok(x, y, z, material) says which count
function overMesh(m, list, count, ok, each) {
  const A = new Float32Array(list.length / 3), P = m.p, B = m.b; let sum = 0;
  for (let t = 0; t < A.length; t++) {
    const a = list[t * 3] * 5, b = list[t * 3 + 1] * 5, c = list[t * 3 + 2] * 5; if (ok((P[a] + P[b] + P[c]) / 3, (P[a + 1] + P[b + 1] + P[c + 1]) / 3, (P[a + 2] + P[b + 2] + P[c + 2]) / 3, B[list[t * 3] * 8 + 4])) { const e = P[b] - P[a], f = P[b + 1] - P[a + 1], g = P[b + 2] - P[a + 2], h = P[c] - P[a], i = P[c + 1] - P[a + 1], j = P[c + 2] - P[a + 2]; sum += hypot(f * j - g * i, g * h - e * j, e * i - f * h); }
    A[t] = sum;
  }
  if (!sum) return; const T = Array.from({ length: count }, () => rnd() * sum).sort((a, b) => a - b); let t = 0;
  for (const v of T) { while (t < A.length - 1 && A[t] < v) t++; let u = rnd(), w = rnd(); if (u + w > 1) { u = 1 - u; w = 1 - w; } const a = list[t * 3], b = list[t * 3 + 1], c = list[t * 3 + 2], q = (k) => m.p[a * 5 + k] * (1 - u - w) + m.p[b * 5 + k] * u + m.p[c * 5 + k] * w; each([q(0), q(1), q(2)], nrm3([m.b[a * 8], m.b[a * 8 + 1], m.b[a * 8 + 2]]), m.b[a * 8 + 4]); }
}
// a heap of silt: the top of an ellipsoid on a sloping plane, uneven, its edge running out under the ground it lies on.
// d: centre x, y, z, radii x, y, z, slope along x and z. keep(x, y, z) false: that part is left out. W_DRIFT is the same for collision
function growDrift(m, [x, y, z, rx, ry, rz, sx, sz], keep) {
  m.set(SAND, 0.5); const NA = 28, NR = 9, at = (a, r) => { const X = x + cos(a) * rx * r, Z = z + sin(a) * rz * r, f = fbm(X * 0.9, 5, Z * 0.9, 3) - 0.5; return [X, y + sx * (X - x) + sz * (Z - z) + ry * (pow(max(1 - r * r, 0), 0.7) * (1 + 0.45 * f)) - 0.1 * r * r, Z]; };
  const id = [], on = []; for (let j = 0; j <= NR; j++) for (let k = 0; k <= NA; k++) { const r = j / NR, a = k / NA * TAU, p = at(a, r), e = at(a, min(r + 0.06, 1.05)), c = at(a, max(r - 0.06, 0)), f = at(a + 0.12, max(r, 0.05)), g = at(a - 0.12, max(r, 0.05)); let n = crs3([f[0] - g[0], f[1] - g[1], f[2] - g[2]], [e[0] - c[0], e[1] - c[1], e[2] - c[2]]); if (n[1] < 0) n = [-n[0], -n[1], -n[2]]; id.push(m.v(p[0], p[1], p[2], n[0], n[1], n[2], p[0], 1 + p[2])); on.push(!keep || keep(p[0], p[1], p[2])); }
  for (let j = 0; j < NR; j++) for (let k = 0; k < NA; k++) { const a = j * (NA + 1) + k, b = a + NA + 1; if (on[a] || on[b] || on[a + 1] || on[b + 1]) m.i.push(id[a], id[b], id[b + 1], id[a], id[b + 1], id[a + 1]); }
}
const W_DRIFT = /*wgsl*/`
fn drift(q: vec3f, c: vec3f, r: vec3f, s: vec2f) -> f32 { let p = q - c; let y = p.y - s.x * p.x - s.y * p.z; return max(sdEll(vec3f(p.x, y, p.z), r), -y - .15) * .75; }
`;
