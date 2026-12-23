// ============================================================================
// Lantern Mountain: the one place that stands out of the water, on the sandy plain in the east. Its ground is part of the
// seabed's height map (so it rises out of the plain below the surface too); above the surface it is drawn by the air pass
// (marched per pixel) with buildings, palms and grass on top. A beach to walk out on, a path to a keeper's light on the
// summit, a hut, and a plank over the cliff to dive back in.
// ============================================================================
const LX = 1550, LZ = -100, LN = 640, LHF = LN / 2, LIN = 300; // centre, texels of 1 m, half size, half of the part that counts
const LAND = { on: 0, H: null, M: null, tex: null, palms: [], rocks: [], box: [], tw: [0, 0, 0], hut: null, edge: null, start: null, near: 0, zone: 0 };
const inLand = (x, z) => LAND.on && x > LX - LIN && x < LX + LIN && z > LZ - LIN && z < LZ + LIN;
const TWH = 9, TWA = 3.5, TWB = 5.2, TWT = -0.5; // tower: height, core radius, outer edge of the stair, bearing where the stair starts
// smooth height (cubic B-spline over the 1 m texels), the same curve the shader draws; allocation-free
function landAt(x, z) {
  const u = x - LX + LHF - 0.5, v = z - LZ + LHF - 0.5, i = floor(u), j = floor(v), f = u - i, g = v - j, H = LAND.H;
  const a0 = (1 - f) * (1 - f) * (1 - f) / 6, a1 = (4 - 6 * f * f + 3 * f * f * f) / 6, a3 = f * f * f / 6, a2 = 1 - a0 - a1 - a3, b0 = (1 - g) * (1 - g) * (1 - g) / 6, b1 = (4 - 6 * g * g + 3 * g * g * g) / 6, b3 = g * g * g / 6, b2 = 1 - b0 - b1 - b3;
  const k = i - 1 + (j - 1) * LN, l = k + LN, m = l + LN, n = m + LN;
  return b0 * (a0 * H[k] + a1 * H[k + 1] + a2 * H[k + 2] + a3 * H[k + 3]) + b1 * (a0 * H[l] + a1 * H[l + 1] + a2 * H[l + 2] + a3 * H[l + 3]) + b2 * (a0 * H[m] + a1 * H[m + 1] + a2 * H[m + 2] + a3 * H[m + 3]) + b3 * (a0 * H[n] + a1 * H[n + 1] + a2 * H[n + 2] + a3 * H[n + 3]);
}
// called after the caves are laid out, so they stay where they were
function landInit() {
  const S = { beach: [[-130, 60], [-92, 41], [-60, 19], [-36, 7], [-18, 2.4], [0, 0], [22, -2.4], [46, -7], [84, -24], [135, -50], [175, -64]], rock: [[-130, 60], [-88, 42], [-48, 21], [-20, 8], [-5, 2.4], [0, -0.4], [9, -5], [42, -21], [92, -43], [150, -64]], cliff: [[-130, 60], [-82, 42], [-46, 27], [-16, 18.6], [-4, 17.2], [0, 15.5], [1.6, 2], [4, -16], [12, -25], [46, -40], [115, -64]] };
  const prof = (P, s) => { if (s <= P[0][0]) return P[0][1]; for (let i = 1; i < P.length; i++) if (s < P[i][0]) return mix(P[i - 1][1], P[i][1], (s - P[i - 1][0]) / (P[i][0] - P[i - 1][0])); return P[P.length - 1][1]; };
  const shore = (a) => 120 + (fbm(cos(a) * 1.5 + 5, sin(a) * 1.5 + 3, 3.3, 3) - 0.5) * 64;
  const SU = 4, SV = 0, HS = 54, hutU = -70, hutV = 32;
  const raw = (u, v) => {
    const a = atan2(v, u), s = hypot(u, v) - shore(a) + (fbm(u * 0.05, 2.2, v * 0.05, 2) - 0.5) * 9, wb = sstep(0.2, 0.7, -cos(a)), wc = sstep(0.6, 0.86, cos(a));
    let h = prof(S.beach, s) * wb + prof(S.cliff, s) * wc + prof(S.rock, s) * (1 - wb - wc);
    const n = 1 - abs(2 * fbm(u * 0.017 + 9, 4.1, v * 0.017, 4) - 1), top = sstep(5, 24, h);
    h += (n - 0.74) * 26 * top * (1 - 0.8 * wc * sstep(-50, -22, s)) + (fbm(u * 0.09, 7.7, v * 0.09, 3) - 0.5) * 3.4 * sstep(3, 12, h) + (fbm(u * 0.045, 1.9, v * 0.045, 4) - 0.5) * 13 * sstep(-6, -16, h);
    h += 17 * sstep(30, 3, hypot(u - 34, v - 30)) * (0.7 + 0.6 * fbm(u * 0.12, 3, v * 0.12, 3)); // the crag behind the light
    return mix(HS, h, sstep(8.5, 21, hypot(u - SU, v - SV)));
  };
  const Rw = shore(PI), Re = shore(0), hutH = raw(hutU, hutV), base = (u, v) => mix(hutH, raw(u, v), sstep(5, 11, hypot(u - hutU, v - hutV)));
  // paths: the beach to the light, a spur to the hut, a branch to the cliff. Cut into the slope, with an even gradient
  const cliffU = Re - 2, W = [[[-(Rw - 7), 8], [-88, 22], [-62, 14], [-56, -12], [-40, -34], [-14, -44], [10, -38], [23, -20], [18, -7], [11, -3]], [[-80, 21], [-71, 27]], [[10, -38], [38, -36], [66, -24], [cliffU - 12, -7], [cliffU, -4]]], PT = [];
  for (const P of W) {
    const Q = []; for (let i = 0; i < P.length - 1; i++) { const a = P[max(i - 1, 0)], b = P[i], c = P[i + 1], d = P[min(i + 2, P.length - 1)], n = Math.ceil(hypot(c[0] - b[0], c[1] - b[1]) / 0.5); for (let k = 0; k < n; k++) { const t = k / n, q = (j) => 0.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t * t * t); Q.push([q(0), q(1), 0]); } } Q.push([...P[P.length - 1], 0]);
    for (const q of Q) q[2] = base(q[0], q[1]); if (PT.length) { let b = null, m = 1e9; for (const q of PT[0]) { const d = hypot(q[0] - Q[0][0], q[1] - Q[0][1]); if (d < m) { m = d; b = q; } } Q[0][2] = b[2]; }
    for (let k = 0; k < 900; k++) for (let i = 1; i < Q.length - 1; i++) Q[i][2] += ((Q[i - 1][2] + Q[i + 1][2]) / 2 - Q[i][2]) * 0.9; PT.push(Q);
  }
  const N = LN, H = LAND.H = new Float32Array(N * N), D = new Float32Array(N * N).fill(99), PH = new Float32Array(N * N), M = LAND.M = new Float32Array(N * N);
  for (const Q of PT) for (const [u, v, h] of Q) { const i0 = floor(u + LHF), j0 = floor(v + LHF); for (let j = j0 - 7; j <= j0 + 7; j++) for (let i = i0 - 7; i <= i0 + 7; i++) { const d = hypot(i + 0.5 - LHF - u, j + 0.5 - LHF - v), k = i + j * N; if (d < D[k]) { D[k] = d; PH[k] = h; } } }
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const u = i + 0.5 - LHF, v = j + 0.5 - LHF, k = i + j * N, e = hAt(u + LX, v + LZ), r = hypot(u, v); let h = e;
    if (r < 330) { const b = base(u, v), q = max(7 - abs(b - e), 0) / 7; h = max(b, e) + q * q * 1.75; h = mix(h, e, sstep(260, 298, r)); }
    if (D[k] < 7) { h = mix(PH[k], h, sstep(1.3, 5.5, D[k])); M[k] = 1 - sstep(0.7, 1.7, D[k] + (fbm(u * 0.6, 5, v * 0.6, 2) - 0.5) * 1.2); }
    M[k] = max(M[k], 1 - sstep(2.6, 3.4, hypot(u - hutU, v - hutV))); H[k] = h;
  }
  LAND.on = 1; LAND.path = PT;
  // hollows are darker: how far a spot lies below the average around it
  const B = Float32Array.from(H), blur = (d) => { const o = new Float32Array(N); for (let q = 0; q < N; q++) { const at = (i) => d ? clamp(i, 0, N - 1) * N + q : clamp(i, 0, N - 1) + q * N; let s = 0; for (let i = -7; i <= 7; i++) s += B[at(i)]; for (let i = 0; i < N; i++) { o[i] = s / 15; s += B[at(i + 8)] - B[at(i - 7)]; } for (let i = 0; i < N; i++) B[at(i)] = o[i]; } }; blur(0); blur(1); blur(0); blur(1);
  const T = new Uint16Array(N * N * 4), T2 = new Uint16Array(N * N * 4), fv = new Float32Array(1), iv = new Int32Array(fv.buffer), half = (x) => { fv[0] = x; const b = iv[0], e = ((b >> 23) & 255) - 112; return e <= 0 ? 0 : ((b >> 16) & 0x8000) | (e << 10) | ((b >> 13) & 1023); };
  for (let k = 0; k < N * N; k++) { const r = round(H[k] * 2) / 2; T[k * 4] = half(r); T[k * 4 + 1] = half(H[k] - r); T2[k * 4 + 2] = half(M[k]); T2[k * 4 + 3] = half(clamp(1 - (B[k] - H[k]) * 0.075, 0.35, 1.15)); }
  for (let j = 3; j < N - 3; j++) for (let i = 3; i < N - 3; i++) { const x = LX + i + 0.5 - LHF, z = LZ + j + 0.5 - LHF, k = (i + j * N) * 4; T2[k] = half((landAt(x + 0.5, z) - landAt(x - 0.5, z))); T2[k + 1] = half((landAt(x, z + 0.5) - landAt(x, z - 0.5))); }
  LAND.tex2 = device.createTexture({ size: [N, N], format: 'rgba16float', usage: TU.TEXTURE_BINDING | TU.COPY_DST }); Q.writeTexture({ texture: LAND.tex2 }, T2, { bytesPerRow: N * 8 }, [N, N]);
  LAND.tex = device.createTexture({ size: [N, N], format: 'rgba16float', usage: TU.TEXTURE_BINDING | TU.COPY_DST }); Q.writeTexture({ texture: LAND.tex }, T, { bytesPerRow: N * 8 }, [N, N]);
  // the 2 m map of the seabed follows it
  const i0 = floor((LX - LIN - W0) / WC), j0 = floor((LZ - LIN - W0) / WC), n = floor(LIN * 2 / WC); for (let j = j0; j < j0 + n; j++) for (let i = i0; i < i0 + n; i++) { const x = W0 + (i + 0.5) * WC, z = W0 + (j + 0.5) * WC; if (hypot(x - LX, z - LZ) > 296) continue; const o = (i + j * WN) * 2, h = landAt(x, z), sl = hypot(landAt(x + 1, z) - landAt(x - 1, z), landAt(x, z + 1) - landAt(x, z - 1)) / 2; if (h > HM[o] + 1.5) HM[o + 1] = max(HM[o + 1], sstep(0.35, 0.9, sl)); HM[o] = h; }
  Q.writeTexture({ texture: tH, origin: [i0, j0] }, HM, { offset: (i0 + j0 * WN) * 8, bytesPerRow: WN * 8 }, [n, n]);
  // where things stand
  LAND.tw = [LX + SU, landAt(LX + SU, LZ + SV), LZ + SV]; LAND.start = [LX - (Rw - 7), LZ + 8]; LAND.hut = { x: LX + hutU, y: landAt(LX + hutU, LZ + hutV), z: LZ + hutV, a: -1.75 };
  let eu = cliffU - 14; while (landAt(LX + eu, LZ - 4) > 13 && eu < 200) eu += 0.25; LAND.edge = [LX + eu, landAt(LX + eu - 2.5, LZ - 4), LZ - 4];
  landStuff(D);
}
// solid boxes: centre, half sizes, turn about y
const lBox = (x, y, z, hx, hy, hz, a = 0) => LAND.box.push([x, y, z, hx, hy, hz, cos(a), sin(a)]);
const hutW = (u, y, v) => { const h = LAND.hut, c = cos(h.a), s = sin(h.a); return [h.x + u * c - v * s, h.y + y, h.z + u * s + v * c]; };
const HUT = [[-2.4, 1.1, 0, 0.2, 1.3, 2.1], [0, 1.1, -1.9, 2.6, 1.3, 0.2], [0, 1.1, 1.9, 2.6, 1.3, 0.2], [2.4, 1.1, -1.3, 0.2, 1.3, 0.8], [2.4, 1.1, 1.3, 0.2, 1.3, 0.8]], HTAB = [-1.55, 0.38, -0.6, 0.45, 0.4, 0.8];
function landStuff(D) {
  rseed(4417); const e = LAND.edge; for (const [x, y, z, a, b, c] of [...HUT, HTAB]) { const p = hutW(x, y, z); lBox(...p, a, b, c, LAND.hut.a); }
  lBox(e[0] + 0.6, e[1] + 0.12, e[2], 3.4, 0.1, 0.8); // the plank over the cliff
  const S = LAND.start; LAND.boat = [S[0] + 9, 0, S[1] - 11, 0.5]; LAND.boat[1] = landAt(LAND.boat[0], LAND.boat[2]); lBox(LAND.boat[0], LAND.boat[1] + 0.3, LAND.boat[2], 0.7, 0.45, 2, LAND.boat[3]);
  const sl = (x, z) => hypot(landAt(x + 1, z) - landAt(x - 1, z), landAt(x, z + 1) - landAt(x, z - 1)) / 2, off = (x, z) => D[floor(x - LX + LHF) + floor(z - LZ + LHF) * LN], clear = (x, z, r) => off(x, z) > r && hypot(x - LAND.hut.x, z - LAND.hut.z) > r + 3.6 && hypot(x - LAND.tw[0], z - LAND.tw[2]) > r + 7 && hypot(x - LAND.boat[0], z - LAND.boat[2]) > r + 2;
  for (let t = 0; t < 6000 && LAND.palms.length < 30; t++) { const a = PI + rr(-1.5, 1.5), r = rr(60, 150), x = LX + cos(a) * r, z = LZ + sin(a) * r, h = landAt(x, z); if (h < 1.7 || h > 13 || sl(x, z) > 0.55 || !clear(x, z, 2.4) || LAND.palms.some((p) => hypot(p[0] - x, p[2] - z) < 4.2)) continue; LAND.palms.push([x, h - 0.15, z, rr(6, 10.5), rr(0.8, 3), a + rr(-0.9, 0.9)]); }
  for (let t = 0; t < 9000 && LAND.rocks.length < 90; t++) { const a = rnd() * TAU, r = sqrt(rnd()) * 150, x = LX + cos(a) * r, z = LZ + sin(a) * r, h = landAt(x, z), s = t < 3000 ? rr(0.9, 2.3) : rr(0.25, 0.8); if (h < -0.4 || !clear(x, z, s + 1.4) || sl(x, z) < (h > 3 ? 0.35 : 0) || sl(x, z) > 1.5 || LAND.rocks.length > 26 && s > 0.85) continue; LAND.rocks.push([x, h - s * 0.12, z, s]); }
}
// how deep a point is in something built or lying on the island
function landSolid(x, y, z) {
  let w = -3; const tx = x - LAND.tw[0], tz = z - LAND.tw[2], ty = y - LAND.tw[1], r = sqrt(tx * tx + tz * tz);
  if (r < 9 && ty < 12) {
    let q = atan2(tz, tx) - TWT; if (q < 0) q += TAU; const top = TWH * min(1, q / 5.7); w = max(w, min(TWA - r, TWH - ty), min(TWB - r, (top - ty) * 0.9), min(0.55 - r, TWH + 1.25 - ty));
    if (q < 3) w = max(w, min(TWB - r, TWH - ty, -r * q)); if (q < 5.5) w = max(w, min(0.13 - abs(r - TWA + 0.13), TWH + 0.85 - ty)); if (q > 0.6) w = max(w, min(0.1 - abs(r - TWB + 0.1), top + 0.45 - ty));
    const bx = abs(tx + 1.5), bz = abs(tz - 1.3); w = max(w, min(0.32 - bx, 0.32 - bz, TWH + 0.55 - ty)); // a crate
  }
  for (const b of LAND.box) { const a = x - b[0], c = z - b[2]; if (a * a + c * c > 36) continue; w = max(w, min(b[3] - abs(a * b[6] + c * b[7]), b[4] - abs(y - b[1]), b[5] - abs(c * b[6] - a * b[7]))); }
  for (const p of LAND.palms) { const a = x - p[0], c = z - p[2]; if (a * a + c * c < 9 && y < p[1] + 4) w = max(w, 0.17 - sqrt(a * a + c * c)); }
  for (const p of LAND.rocks) if (p[3] > 0.6) { const a = x - p[0], b = y - p[1], c = z - p[2]; if (a * a + c * c < 16) w = max(w, p[3] * 0.88 - sqrt(a * a + b * b + c * c)); }
  return w;
}
function landD(x, y, z, w) {
  const h = landAt(x, z); if (y > h + 16) return w; const a = landAt(x + 0.7, z) - landAt(x - 0.7, z), b = landAt(x, z + 0.7) - landAt(x, z - 0.7), t = min((h - y) / sqrt(1 + (a * a + b * b) / 1.96), 0.8) + 0.3; if (t > w) w = t;
  if (y > -3) { const s = landSolid(x, y, z); if (s > w) w = s; } return w;
}
// ---- what stands on it: buildings, palm trunks and ribs in one mesh (galleon vertex format), leaves as blades
const LMAT = { stone: 0, wood: 1, brass: 2, thatch: 3, glass: 4, trunk: 5, rib: 6, plaster: 7 };
function landMesh() {
  const H = new Hard(), L = [], [tx, ty, tz] = LAND.tw; rseed(991);
  const cyl = (r, a, q) => [tx + cos(a) * r, q + ty, tz + sin(a) * r], top = (q) => TWH * min(1, q / 5.7);
  // the tower: a round core, the stair winding up around it, a parapet
  H.set(LMAT.stone, 0.3); H.lathe([[TWA + 0.12, -1.5], [TWA + 0.12, 0.4], [TWA + 0.12, 0.4], [TWA, 0.5], [TWA, TWH - 0.3], [TWA, TWH - 0.3], [TWA + 0.12, TWH - 0.2], [TWA + 0.12, TWH], [TWA + 0.12, TWH], [0, TWH]], [tx, ty, tz], [0, 1, 0], 48);
  const NS = 46; for (let k = 0; k < NS; k++) { const q0 = k / NS * TAU, q1 = (k + 1) / NS * TAU, y = top((q0 + q1) / 2) + 0.03, a = q0 + TWT, b = q1 + TWT, y0 = k ? top((q0 + q0 - TAU / NS) / 2 + 0) + 0.03 : -1.5; H.set(LMAT.stone, rnd());
    H.quad(cyl(TWA - 0.1, b, y), cyl(TWB, b, y), cyl(TWB, a, y), cyl(TWA - 0.1, a, y)); H.quad(cyl(TWB, a, y), cyl(TWB, b, y), cyl(TWB, b, -1.8), cyl(TWB, a, -1.8)); H.quad(cyl(TWA, a, y), cyl(TWB, a, y), cyl(TWB, a, y0 - 0.1), cyl(TWA, a, y0 - 0.1)); }
  H.quad(cyl(TWA, TWT, TWH), cyl(TWB, TWT, TWH), cyl(TWB, TWT, -1.5), cyl(TWA, TWT, -1.5));
  const wall = (r0, r1, qa, qb, y0, y1, n) => { for (let k = 0; k < n; k++) { const q = mix(qa, qb, k / n), p = mix(qa, qb, (k + 1) / n), a = q + TWT, b = p + TWT, lo = y0(q), lp = y0(p), hi = y1(q), hp = y1(p); H.set(LMAT.stone, rnd()); H.quad(cyl(r1, a, hi), cyl(r1, b, hp), cyl(r1, b, lp), cyl(r1, a, lo)); H.quad(cyl(r0, b, hp), cyl(r0, a, hi), cyl(r0, a, lo), cyl(r0, b, lp)); H.quad(cyl(r0, a, hi), cyl(r0, b, hp), cyl(r1, b, hp), cyl(r1, a, hi)); if (!k) H.quad(cyl(r0, a, hi), cyl(r1, a, hi), cyl(r1, a, lo), cyl(r0, a, lo)); if (k === n - 1) H.quad(cyl(r1, b, hp), cyl(r0, b, hp), cyl(r0, b, lp), cyl(r1, b, lp)); } };
  wall(TWA - 0.26, TWA, 0, 5.5, () => TWH - 0.1, () => TWH + 0.85, 40); wall(TWB - 0.2, TWB, 0.6, TAU, (q) => top(q) - 0.1, (q) => top(q) + 0.45, 44);
  // the light: a stone block, a lantern on it, four posts and a small roof
  H.set(LMAT.stone, 0.6); H.lathe([[0.62, 0], [0.62, 0.14], [0.62, 0.14], [0.5, 0.2], [0.46, 1.05], [0.46, 1.05], [0.6, 1.12], [0.6, 1.25], [0.6, 1.25], [0, 1.25]], [tx, ty + TWH, tz], [0, 1, 0], 24);
  H.set(LMAT.brass, 0.4); H.lathe([[0.42, 0], [0.42, 0.07], [0.42, 0.07], [0.34, 0.1]], [tx, ty + TWH + 1.25, tz], [0, 1, 0], 20); H.lathe([[0.36, 0.72], [0.4, 0.76], [0.4, 0.8], [0.4, 0.8], [0.16, 0.98], [0.07, 1], [0.07, 1.1], [0, 1.12]], [tx, ty + TWH + 1.25, tz], [0, 1, 0], 20); for (let k = 0; k < 6; k++) { const a = k / 6 * TAU, c = cos(a) * 0.35, s = sin(a) * 0.35; H.tube([[tx + c, ty + TWH + 1.33, tz + s], [tx + c, ty + TWH + 1.99, tz + s]], 0.018, 5); }
  H.set(LMAT.glass, 0.5); H.lathe([[0.3, 0.1], [0.32, 0.25], [0.32, 0.6], [0.28, 0.73]], [tx, ty + TWH + 1.25, tz], [0, 1, 0], 24);
  H.set(LMAT.wood); for (let k = 0; k < 4; k++) { const a = k * PI / 2 + 0.6, c = cos(a) * 2, s = sin(a) * 2; H.beam([[tx + c, ty + TWH, tz + s], [tx + c * 0.94, ty + TWH + 2.75, tz + s * 0.94]], 0.16, 0.16); H.beam([[tx + c * 0.94, ty + TWH + 2.7, tz + s * 0.94], [tx - s * 0.94, ty + TWH + 2.7, tz + c * 0.94]], 0.14, 0.16); H.beam([[tx + c * 1.18, ty + TWH + 2.66, tz + s * 1.18], [tx, ty + TWH + 3.9, tz]], 0.1, 0.13); }
  H.set(LMAT.thatch); H.lathe([[2.62, 2.5], [2.5, 2.72], [1.3, 3.42], [0.12, 4.1], [0, 4.16]], [tx, ty + TWH, tz], [0, 1, 0], 26, 0); H.lathe([[0, 3.98], [1.2, 3.3], [2.5, 2.56], [2.62, 2.5]], [tx, ty + TWH, tz], [0, 1, 0], 26);
  H.set(LMAT.wood); H.box(tx - 1.82, ty + TWH, tz + 0.98, tx - 1.18, ty + TWH + 0.55, tz + 1.62);
  // the hut: rubble walls, half a roof
  const O = H.at(LAND.hut.x, LAND.hut.y, LAND.hut.z, -LAND.hut.a, 0, 0, 1, () => {
    for (const [x, y, z, a, b, c] of HUT) { H.set(LMAT.stone); H.box(x - a, y - b, z - c, x + a, y + b, z + c, 0.05); } H.set(LMAT.wood); H.box(2.15, 2.3, -0.75, 2.65, 2.5, 0.75);
    for (const [x0, z0, x1, z1] of [[-0.45, -0.75, 0.45, 0.75]]) { H.box(HTAB[0] + x0, 0.7, HTAB[2] + z0, HTAB[0] + x1, 0.77, HTAB[2] + z1); for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) H.box(HTAB[0] + a * 0.36 - 0.04, 0, HTAB[2] + b * 0.64 - 0.04, HTAB[0] + a * 0.36 + 0.04, 0.7, HTAB[2] + b * 0.64 + 0.04); }
    H.beam([[-2.9, 3.6, 0], [2.7, 3.55, 0.05]], 0.14, 0.18); for (let k = 0; k < 7; k++) { const x = -2.7 + k * 0.88; if (k < 6) H.beam([[x, 2.3, -2.35], [x, 3.68, 0.02]], 0.08, 0.1); if (k !== 4 && k !== 5) H.beam([[x, 2.3, 2.35], [x, 3.68, -0.02]], 0.08, 0.1); }
    H.set(LMAT.thatch); for (const [s, x0, x1] of [[-1, -2.95, 1.5], [1, -2.95, -0.3]]) for (let k = 0; k < 5; k++) { const a = k / 5, b = (k + 1) / 5 + 0.05, P = (t, u, l) => [u, 3.78 - 1.52 * t + l, s * 2.55 * t], w = x1 - (k > 2 ? 0 : 0.3 * k); s < 0 ? H.quad(P(a, x0, 0.03), P(b, x0, 0.12), P(b, w, 0.12), P(a, w, 0.03)) : H.quad(P(a, w, 0.03), P(b, w, 0.12), P(b, x0, 0.12), P(a, x0, 0.03)); }
    H.set(LMAT.wood); H.box(-0.6, 0, 1, 1.3, 0.42, 1.65); H.set(LMAT.brass); H.lathe([[0.13, 0], [0.14, 0.3], [0.05, 0.38], [0.05, 0.42]], [-2, 0, 0.9], [0, 1, 0], 12);
  });
  // the Merrow's boat, drawn up on the beach
  H.at(LAND.boat[0], LAND.boat[1] + 0.02, LAND.boat[2], -LAND.boat[3], 0.12, 0, 1, () => {
    const P = (t, q) => { const w = 0.72 * pow(max(1 - pow(abs(2 * t - 1), 2.6), 0), 0.6), a = q * PI / 2; return [sin(a) * w, 0.62 * (1 - cos(a)) * (1 + 0.35 * pow(abs(2 * t - 1), 2)), (t - 0.5) * 4.1]; };
    for (const s of [-1, 1]) for (let j = 0; j < 5; j++) { H.set(LMAT.wood); for (let i = 0; i < 16; i++) { if (s > 0 && j === 3 && i > 8 && i < 13) continue; const a = P(i / 16, j / 5), b = P((i + 1) / 16, j / 5), c = P((i + 1) / 16, (j + 1) / 5), d = P(i / 16, (j + 1) / 5), f = (p) => [p[0] * s, p[1], p[2]]; H.quad(f(a), f(b), f(c), f(d)); H.quad(f(d), f(c), f(b), f(a)); } }
    H.set(LMAT.wood); for (const t of [0.3, 0.52, 0.74]) { const p = P(t, 0.8); H.box(-p[0], p[1], p[2] - 0.12, p[0], p[1] + 0.04, p[2] + 0.12); } H.beam([[0, 0, -2], [0, -0.03, 0], [0, 0, 2]], 0.08, 0.09); H.beam([[0.4, 0.5, -1.6], [0.9, 0.12, 1.4]], 0.05, 0.05);
  });
  // the plank over the cliff, on two props, and a coil of rope beside it
  const E = LAND.edge; for (let k = 0; k < 4; k++) { H.set(LMAT.wood); const z = E[2] - 0.6 + k * 0.4; H.beam([[E[0] - 2.8, E[1] + 0.17, z], [E[0] + 4 - (k === 1 ? 0.35 : k === 3 ? 0.15 : 0), E[1] + 0.17, z]], 0.38, 0.07); } H.set(LMAT.wood); for (const x of [-2.2, 0.1, 2.4]) H.beam([[E[0] + x, E[1] + 0.06, E[2] - 0.95], [E[0] + x, E[1] + 0.06, E[2] + 0.95]], 0.16, 0.16); for (const s of [-0.7, 0.7]) H.beam([[E[0] + 2.3, E[1], E[2] + s], [E[0] - 0.3, E[1] - 3.2, E[2] + s]], 0.15, 0.15);
  const cx = E[0] - 3.4, cz = E[2] + 1.9, cy = landAt(cx, cz); H.box(cx - 0.07, cy - 0.5, cz - 0.07, cx + 0.07, cy + 1.35, cz + 0.07); H.set(LMAT.thatch); for (let k = 0; k < 4; k++) { const P = []; for (let q = 0; q <= 14; q++) { const a = q / 14 * TAU; P.push([cx + cos(a) * 0.15, cy + 0.85 + k * 0.06, cz + sin(a) * 0.15]); } H.tube(P, 0.03, 5); }
  // palms: a curved trunk, a crown of ribs with leaflets hanging from them
  const leaf = (p, len, yaw, tilt, w, kind) => L.push(p[0], p[1], p[2], len, yaw, tilt, w, kind + rnd() * 0.98);
  for (const [x, y, z, h, lean, a] of LAND.palms) {
    const at = (t) => [x + cos(a) * lean * t * t, y + h * t, z + sin(a) * lean * t * t], P = []; for (let k = 0; k <= 10; k++) P.push(at(k / 10)); H.set(LMAT.trunk); H.tube(P, (t) => 0.2 - 0.09 * t + 0.1 * pow(1 - t, 6), 9); const T = at(1), nf = 15 + rnd() * 5 | 0;
    for (let f = 0; f < nf; f++) { const b = f * 2.4 + rr(-0.2, 0.2), up = mix(1.15, -0.35, f / nf), R = rr(2.6, 3.5), cu = cos(up), su = sin(up), Z = (t) => [T[0] + cos(b) * cu * R * t, T[1] + su * R * t - 1.75 * t * t, T[2] + sin(b) * cu * R * t], V = []; for (let k = 0; k <= 6; k++) V.push(Z(k / 6)); H.set(LMAT.rib); H.tube(V, (t) => 0.032 * (1 - 0.8 * t), 4);
      for (let k = 2; k < 24; k++) { const t = k / 24, p = Z(t), len = 0.95 * sin(PI * pow(t, 0.75)) * rr(0.85, 1.1) + 0.12; for (const s of [-1, 1]) leaf(p, len, b + PI / 2 + s * (PI / 2 - 0.75 * t - 0.25) + (s < 0 ? 0 : 0), -0.35 - 0.55 * t + rr(-0.12, 0.12), 0.05, 0); } }
  }
  // bushes on the slopes, and dune grass above the beach
  const sl = (x, z) => hypot(landAt(x + 1, z) - landAt(x - 1, z), landAt(x, z + 1) - landAt(x, z - 1)) / 2; let nb = 0;
  for (let t = 0; t < 9000 && nb < 260; t++) { const a = rnd() * TAU, r = sqrt(rnd()) * 128, x = LX + cos(a) * r, z = LZ + sin(a) * r, h = landAt(x, z), k = floor(x - LX + LHF) + floor(z - LZ + LHF) * LN; if (h < 3 || sl(x, z) > 0.95 || LAND.M[k] > 0.02 || hypot(x - LAND.hut.x, z - LAND.hut.z) < 5 || hypot(x - tx, z - tz) < 8 || hypot(x - E[0], z - E[2]) < 4 || fbm(x * 0.06, 3, z * 0.06, 2) < 0.47) continue; nb++; const s = rr(0.5, 1.25); for (let q = 0; q < 64; q++) { const b = q * 2.4 + rr(-0.2, 0.2), el = 1.45 - 1.25 * sqrt(q / 64) + rr(-0.1, 0.1), k = rr(0.02, 0.16) * s; leaf([x + cos(b) * k, h - 0.12, z + sin(b) * k], s * rr(0.75, 1.15), b, el, 0.042 * s, 1); } }
  const n = H.n, u = new Uint8Array(n * 28), f = new Float32Array(u.buffer), b = new Uint8Array(H.b.buffer); for (let i = 0; i < n; i++) { const q = i * 28, s = i * 8; for (let k = 0; k < 3; k++) { f[i * 7 + k] = H.p[i * 5 + k]; u[q + 12 + k] = b[s + k]; } u[q + 15] = 127; f[i * 7 + 4] = H.p[i * 5 + 3]; f[i * 7 + 5] = H.p[i * 5 + 4]; u[q + 24] = b[s + 4]; u[q + 25] = b[s + 5]; }
  const R = new Float32Array(LAND.rocks.length * 12); LAND.rocks.forEach(([x, y, z, s], i) => { let a = rr(-1, 1), b = rr(-1, 1), c = rr(-1, 1), d = rr(-1, 1); const l = hypot(a, b, c, d); R.set([x, y, z, s, a / l, b / l, c / l, d / l, 1, rnd(), 0, 0], i * 12); });
  return { vb: u, ib: new Uint32Array(H.i), leaves: new Float32Array(L), rocks: R };
}
// ---- drawing. This is compiled as one module with the air pass, which shares its sky, noise and light
const W_LAND = /*wgsl*/`
struct LU { m: mat4x4f, a: vec4f, b: vec4f }; // shadow view; a: lamp 0..1, beam bearing, seconds since it was lit, the island is near; b: lamp position, how dark it is
@group(1) @binding(0) var tL: texture_2d<f32>;
@group(1) @binding(1) var tLS: texture_depth_2d;
@group(1) @binding(2) var<uniform> l: LU;
@group(1) @binding(3) var tLN: texture_2d<f32>; // slope along x and z, path, openness
fn lN(p: vec2f) -> vec4f { return textureSampleLevel(tLN, sC, (p - LC) / ${LN}. + .5, 0.); }
const LC = vec2f(${LX}., ${LZ}.);
fn lin(p: vec2f) -> bool { return max(abs(p.x - LC.x), abs(p.y - LC.y)) < 296.; }
fn lh0(p: vec2f) -> f32 { let s = textureSampleLevel(tL, sC, (p - LC) / ${LN}. + .5, 0.); return s.x + s.y; }
fn lhB(p: vec2f) -> f32 { // cubic B-spline
  let u = p - LC + ${LHF}. - .5; let i = floor(u); let f = u - i; let g = 1. - f; let w0 = g * g * g / 6.; let w1 = (4. - 6. * f * f + 3. * f * f * f) / 6.; let w3 = f * f * f / 6.; let w2 = 1. - w0 - w1 - w3;
  let s0 = w0 + w1; let s1 = w2 + w3; let a = (i - .5 + w1 / s0) / ${LN}.; let b = (i + 1.5 + w3 / s1) / ${LN}.;
  let v = (textureSampleLevel(tL, sC, a, 0.) * s0.x + textureSampleLevel(tL, sC, vec2f(b.x, a.y), 0.) * s1.x) * s0.y + (textureSampleLevel(tL, sC, vec2f(a.x, b.y), 0.) * s0.x + textureSampleLevel(tL, sC, b, 0.) * s1.x) * s1.y; return v.x + v.y;
}
fn landHit(ro: vec3f, rd: vec3f, tm: f32) -> f32 {
  if (l.a.w < .5) { return -1.; }
  let iv = 1. / select(rd, vec3f(1e-5), abs(rd) < vec3f(1e-5)); let a0 = (LC - vec2f(200.) - ro.xz) * iv.xz; let a1 = (LC + vec2f(200.) - ro.xz) * iv.xz; let n = min(a0, a1); let f = max(a0, a1);
  var a = max(max(n.x, n.y), 0.); var e = min(min(f.x, f.y), tm); let y1 = (76. - ro.y) * iv.y; if (ro.y > 76.) { if (rd.y > 0.) { return -1.; } a = max(a, y1); } else if (rd.y > 0.) { e = min(e, y1); } if (e <= a) { return -1.; }
  var t = a; var pt = a; let N = select(150, 80, LOW);
  for (var i = 0; i < N; i++) {
    let p = ro + rd * t; let d = p.y - lh0(p.xz);
    if (d < .0006 * t) { var x = pt; var y = t; for (var k = 0; k < 7; k++) { let m = (x + y) * .5; let q = ro + rd * m; if (q.y < lhB(q.xz)) { y = m; } else { x = m; } } return y; }
    pt = t; t += max(d * .42, (.03 + .0025 * t) * (1. + f32(i) * .04)); if (t > e) { return -1.; }
  }
  return select(-1., t, (ro + rd * t).y - lh0((ro + rd * t).xz) < .06 * t);
}
// sun or moon reaching a point: the mountain's own shadow, then what stands on it
fn lsun(p: vec3f, n: i32) -> f32 {
  let s = g.sa.xyz; if (s.y < .01) { return 0.; } var k = 1.; var t = .8; for (var i = 0; i < n; i++) { let q = p + s * t; k = min(k, .5 + (q.y - lh0(q.xz)) * 9. / t); if (k < 0. || q.y > 76.) { break; } t *= select(1.42, 1.75, n < 10); } k = sat(k); if (k <= 0.) { return 0.; }
  let c = l.m * vec4f(p, 1.); let u = vec2f(c.x * .5 + .5, .5 - c.y * .5); if (any(abs(u - .5) > vec2f(.495)) || c.z > 1.) { return k; }
  var a = 0.; for (var i = 0; i < 4; i++) { a += textureSampleCompareLevel(tLS, sS, u + (vec2f(f32(i & 1), f32(i >> 1)) - .5) * 1.7 / 2048., c.z - .0012); } return k * mix(1., a * .25, ss(.495, .44, max(abs(u.x - .5), abs(u.y - .5))));
}
fn litL(al: vec3f, n: vec3f, p: vec3f, sh: f32, ao: f32, tr: f32, gl: f32) -> vec3f {
  let s = g.sa.xyz; let v = normalize(g.cam.xyz - p); let ks = vec3f(3.1, 2.5, 1.8) * g.sn.rgb; let nl = dot(n, s);
  var c = al * (ks * (max(nl, 0.) + tr * max(-nl, 0.)) * sh + (vec3f(.34, .46, .64) * g.dn.rgb * (.6 + .4 * n.y) + ks * vec3f(.10, .09, .06) * (.6 - .4 * n.y)) * ao + vec3f(.25, .3, .42) * g.sa.w * (.5 + .5 * n.y));
  c += ks * sh * gl * pow(max(dot(n, normalize(s + v)), 0.), 40.);
  let q = p - g.cam.xyz; let d = length(q); let co = ss(.86, .975, dot(q / max(d, .01), g.fwd.xyz)); c += al * vec3f(1., .93, .8) * g.mis.w * (.30 * co + .02) * (max(dot(n, v), 0.) * .85 + .15) / (1. + d * d * .035);
  let b = l.b.xyz - p; let bd = length(b); c += al * vec3f(1., .62, .26) * l.a.x * l.b.w * 5. * (max(dot(n, b / bd), 0.) * .8 + .2) / (1. + bd * bd * .06);
  return c;
}
fn haze(c: vec3f, p: vec3f) -> vec3f { let q = p - g.cam.xyz; let d = length(q); return mix(c, dome(normalize(vec3f(q.x, .02 * d, q.z))) * vec3f(.86, .93, 1.), 1. - exp(-d * (1. + 2.2 * g.sn.w) / 7800.)); }
fn grassK(p: vec3f, ny: f32, path: f32) -> f32 { return ss(2.3, 4.4, p.y + (vn2(p.xz * .35) - .5) * 1.6) * ss(.70, .86, ny + (vn2(p.xz * .21 + 7.) - .5) * .16) * (1. - ss(.1, .7, path)); }
fn grassC(p: vec2f) -> vec3f { let v = vn2(p / 11.); let w = vn2(p / 2.7 + 4.); return mix(mix(vec3f(.052, .088, .022), vec3f(.120, .132, .040), v), vec3f(.205, .172, .078), ss(.45, .95, w) * .7) * (.7 + .6 * vn2(p * 1.9)); }
fn landShade(p: vec3f, t: f32) -> vec3f {
  let H = lN(p.xz); let n0 = normalize(vec3f(-H.x, 1., -H.y));
  let near = ss(90., 8., t); let mid = ss(500., 60., t); let ny = n0.y;
  let gk = grassK(p, ny, H.z); let rk = ss(.80, .62, ny + (vn2(p.xz * .5) - .5) * .14) * ss(.1, 1.2, p.y + 1.); let sand = (1. - gk) * (1. - rk);
  // relief too small for the height map: cracks and ledges in the rock, ripples and pebbles elsewhere
  let q = vec3f(p.x, p.y * 1.9, p.z); let c1 = vn3(q * .55); let c2 = vn3(q * 1.7 + 5.); let c3 = vn3(q * 5.3 + 9.); let h1 = .06; var gr = vec3f(0.);
  if (mid > 0.) { let k = q * 1.7 + 5.; let m = q * 5.3 + 9.; let r = q * .55; gr = (vec3f(vn3(r + vec3f(.15, 0., 0.)), vn3(r + vec3f(0., .15, 0.)), vn3(r + vec3f(0., 0., .15))) - c1) * 6. * rk + (vec3f(vn3(k + vec3f(.15, 0., 0.)), vn3(k + vec3f(0., .15, 0.)), vn3(k + vec3f(0., 0., .15))) - c2) * mix(.9, 4., rk) + (vec3f(vn3(m + vec3f(.2, 0., 0.)), vn3(m + vec3f(0., .2, 0.)), vn3(m + vec3f(0., 0., .2))) - c3) * mix(.8, 1.9, rk) * near; }
  let n = normalize(n0 - gr * mid * .55);
  let c4 = mix(.5, vn3(q * 15. + 3.), near); let cr = ss(.0, .10, abs(vn3(vec3f(p.x * .8, p.y * .32, p.z * .8) + 11.) - .5) + .02 * c3) * ss(.0, .14, abs(vn3(q * 2.6 + 21.) - .5) + .03); let ly = vn2(vec2f(p.y * 1.3 + c1 * 1.6, 3.));
  var ro = mix(vec3f(.115, .098, .080), vec3f(.245, .212, .168), ly * .6 + c2 * .4) * (.55 + .75 * c1) * (.72 + .56 * c3) * (.8 + .4 * c4) * mix(.42, 1., cr); ro = mix(ro, vec3f(.20, .21, .10), ss(.55, .8, vn3(q * .23 + 2.)) * .45 * ss(.2, .7, n.y)); ro = mix(ro, vec3f(.055, .060, .045), ss(2.1, .5, p.y + c1 * 1.4));
  var sa = mix(vec3f(.47, .39, .275), vec3f(.56, .48, .355), vn2(p.xz * .4)) * (.80 + .22 * vn2(p.xz * 9.) * near + .10 * c3); let pb = ss(.70, .80, vn2(p.xz * 9.)) * near * .6; let dirt = mix(vec3f(.20, .150, .098), vec3f(.30, .232, .155), c2) * (.7 + .5 * c3) * (.8 + .4 * c4) + vec3f(.10, .09, .075) * pb; sa = mix(sa, dirt, ss(2.6, 5., p.y));
  let wt = ss(.75, .15, p.y + .35 * sin(g.cam.w * .55 + vn2(p.xz * .12) * 6.) * .5 + (vn2(p.xz * .3) - .5) * .3); sa *= mix(1., .42, wt);
  var al = ro * rk + sa * sand + grassC(p.xz) * gk * (.62 + .34 * c3 + .34 * c4 - .25 * near); al = mix(al, dirt, H.z * (1. - rk) * .85 * ss(1.6, 3.5, p.y));
  let sh = lsun(p + n0 * .12, select(16, 9, LOW)); let ao = H.w * mix(1., .72 + .5 * c2, rk);
  return haze(litL(al, n, p, sh, ao, 0., wt * sand * .5 + .02), p);
}
// ---- things in the mesh
fn sway(p: vec3f, up: f32) -> vec3f { let t = g.cam.w; let w = .35 + 1.5 * g.sn.w; let k = up * up * .0022 * w; return vec3f(.8, 0., .4) * k * (1. + .8 * sin(t * 1.1 + p.x * .05 + p.z * .07)) + vec3f(.3, .0, -.5) * k * sin(t * 1.9 + p.x * .21); }
struct LO { @builtin(position) cp: vec4f, @location(0) wp: vec3f, @location(1) n: vec3f, @location(2) uv: vec2f, @location(3) @interpolate(flat) m: vec2f };
@vertex fn vsLM(@location(0) p0: vec3f, @location(1) n: vec4f, @location(2) uv: vec2f, @location(3) m: vec4u) -> LO { var o: LO; var p = p0; if (m.x == 5u || m.x == 6u) { p += sway(p, max(p.y - lh0(p.xz), 0.)); } o.wp = p; o.n = n.xyz; o.uv = uv; o.m = vec2f(f32(m.x), f32(m.y) / 255.); o.cp = g.vp * vec4f(p, 1.); return o; }
@vertex fn vsLMs(@location(0) p0: vec3f, @location(1) n: vec4f, @location(2) uv: vec2f, @location(3) m: vec4u) -> @builtin(position) vec4f { var p = p0; if (m.x == 5u || m.x == 6u) { p += sway(p, max(p.y - lh0(p.xz), 0.)); } return l.m * vec4f(p, 1.); }
@fragment fn fsLM(i: LO, @builtin(front_facing) ff: bool) -> @location(0) vec4f {
  let p = i.wp; let k = i32(i.m.x + .5); let r = i.m.y; let t = distance(p, g.cam.xyz); let near = ss(60., 4., t); var n = normalize(i.n); if (dot(n, g.cam.xyz - p) < 0.) { n = -n; } var al = vec3f(.4); var gl = .03; var tr = 0.; let q = p * 7.; let c = vn3(q); let c2 = vn3(p * 1.6 + 3.);
  if (k == 0) { // rubble masonry: courses of uneven stones with mortar between
    let T = p - vec3f(l.b.x, 0., l.b.z); let a = select(select(p.x, p.z, abs(n.x) > abs(n.z)), atan2(T.z, T.x) * select(4.4, .55, length(T.xz) < 1.), length(T.xz) < 7.); var u = vec2f(a, p.y); if (abs(n.y) > .7) { u = p.xz * 1.1; } let row = floor(u.y / .34 + .10 * vn2(vec2f(u.x * .7, 2.))); let w = .52 + .3 * ha(vec3f(row, 1., 2.)); let x = u.x / w + ha(vec3f(row, 5., 1.)) * 7.; let f = vec2f(fract(x), fract(u.y / .34 + .10 * vn2(vec2f(u.x * .7, 2.)))); let id = ha(vec3f(floor(x), row, 4.)); let ed = min(min(f.x, 1. - f.x) * w, min(f.y, 1. - f.y) * .34); let mo = ss(.012, .045, ed + (c - .5) * .03);
    al = mix(vec3f(.155, .135, .105), mix(vec3f(.17, .150, .122), vec3f(.36, .325, .265), id) * (.55 + .8 * c) * (.75 + .5 * vn3(p * 19.)), mo) * (.75 + .45 * c2); al = mix(al, vec3f(.085, .105, .040), ss(.42, .75, c2) * ss(9., 0., p.y - lh0(p.xz)) * .55); if (near > 0.) { let e = .1; n = normalize(n - near * (vec3f(vn3(q + vec3f(e, 0., 0.)), vn3(q + vec3f(0., e, 0.)), vn3(q + vec3f(0., 0., e))) - c) * 2.2); } al *= mix(1., mix(.5, 1., mo), near);
  } else if (k == 1) { let g1 = vn2(vec2f(i.uv.x * 2.2, i.uv.y * 34. + r * 60.)); al = mix(vec3f(.22, .175, .125), vec3f(.43, .37, .29), g1 * .7 + r * .3) * (.75 + .5 * c2); }
  else if (k == 2) { al = mix(vec3f(.34, .22, .08), vec3f(.16, .24, .17), ss(.45, .75, c2)); gl = 1.2; }
  else if (k == 3) { let g1 = vn3(vec3f(p.x * 14., p.y * 9., p.z * 14.)); al = mix(vec3f(.20, .155, .085), vec3f(.46, .37, .21), g1) * (.7 + .5 * c2); n = normalize(n + (vec3f(g1, c, vn3(q * 2.)) - .5) * .7); }
  else if (k == 4) { al = vec3f(.16, .18, .17); gl = 1.6; }
  else if (k == 5) { let b = fract(i.uv.x * 5.2 + c * .3); al = mix(vec3f(.17, .135, .10), vec3f(.36, .30, .23), ss(.0, .35, b)) * (.75 + .5 * c); }
  else if (k == 6) { al = vec3f(.22, .26, .07); tr = .2; }
  var o = litL(al, n, p, lsun(p + n * .06, 9), .85, tr, gl); if (k == 4) { o += vec3f(1., .60, .22) * l.a.x * (9. + 4. * sin(g.cam.w * 11.) * vn2(vec2f(g.cam.w * 3., 1.))); } return fin(haze(o, p));
}
// stones, and the two pages' finds
@vertex fn vsLR(@location(0) p: vec3f, @location(1) n: vec4f, @location(2) a: vec4f, @location(3) q: vec4f, @location(4) c: vec4f) -> LO { var o: LO; let f = p + 2. * cross(q.xyz, cross(q.xyz, p) + q.w * p); let m = n.xyz + 2. * cross(q.xyz, cross(q.xyz, n.xyz) + q.w * n.xyz); o.wp = a.xyz + f * a.w; o.n = m; o.m = c.xy; o.cp = g.vp * vec4f(o.wp, 1.); return o; }
@vertex fn vsLRs(@location(0) p: vec3f, @location(1) n: vec4f, @location(2) a: vec4f, @location(3) q: vec4f, @location(4) c: vec4f) -> @builtin(position) vec4f { return l.m * vec4f(a.xyz + (p + 2. * cross(q.xyz, cross(q.xyz, p) + q.w * p)) * a.w, 1.); }
@fragment fn fsLR(i: LO) -> @location(0) vec4f { let p = i.wp; var n = normalize(i.n); let c = vn3(p * 2.3); let d = vn3(p * 8.); if (i.m.x > 5.) { return fin(litL(mix(vec3f(.62, .40, .13), vec3f(.36, .30, .16), c), n, p, lsun(p + n * .05, 9), 1., 0., 2.5)); }
  let q = p * 3.1 + 5.; let k = vn3(q); let h = p * 11.; let m = vn3(h); n = normalize(n - (vec3f(vn3(q + vec3f(.2, 0., 0.)), vn3(q + vec3f(0., .2, 0.)), vn3(q + vec3f(0., 0., .2))) - k) * 1.9 - (vec3f(vn3(h + vec3f(.25, 0., 0.)), vn3(h + vec3f(0., .25, 0.)), vn3(h + vec3f(0., 0., .25))) - m) * .9 * ss(40., 5., distance(p, g.cam.xyz)));
  let cr = ss(0., .09, abs(vn3(vec3f(p.x, p.y * 1.7, p.z) * 1.9 + 21.) - .5) + .02 * m); var al = mix(vec3f(.145, .125, .102), vec3f(.30, .262, .21), c * .7 + i.m.y * .3) * (.55 + .5 * d + .35 * m) * mix(.45, 1., cr); al = mix(al, vec3f(.05, .055, .04), ss(1.6, .3, p.y)); return fin(haze(litL(al, n, p, lsun(p + n * .1, 9), .55 + .45 * sat(n.y + .5), 0., .03), p)); }
// ---- leaves (from a buffer) and grass (placed by the shader around the eye)
struct BO { @builtin(position) cp: vec4f, @location(0) wp: vec3f, @location(1) n: vec3f, @location(2) c: vec3f, @location(3) s: vec2f };
fn blade(vi: u32, p0: vec3f, len: f32, yaw: f32, tilt: f32, wd: f32, droop: f32, w0: f32) -> array<vec3f, 2> {
  return bladeT(f32(vi >> 1u) / 4., f32(vi & 1u) * 2. - 1., p0, len, yaw, tilt, wd, droop, w0);
}
fn bladeT(t: f32, s: f32, p0: vec3f, len: f32, yaw: f32, tilt: f32, wd: f32, droop: f32, w0: f32) -> array<vec3f, 2> {
  let d = vec3f(cos(yaw) * cos(tilt), sin(tilt), sin(yaw) * cos(tilt)); let sd = vec3f(-sin(yaw), 0., cos(yaw)); let w = wd * (1. - t * t) * (w0 + (1. - w0) * min(t * 4., 1.));
  let p = p0 + d * len * t - vec3f(0., droop * len * t * t, 0.); let tg = d - vec3f(0., 2. * droop * t, 0.); return array<vec3f, 2>(p + sd * s * w, normalize(cross(sd, tg) + sd * s * .35));
}
@vertex fn vsLB(@builtin(vertex_index) vi: u32, @location(0) a: vec4f, @location(1) b: vec4f) -> BO {
  var o: BO; let k = b.w >= 1.; let r = fract(b.w); let d = distance(a.xyz, g.cam.xyz); let up = max(a.y - lh0(a.xz), 0.); let fl = sin(g.cam.w * (3. + r * 2.) + r * 40.) * (.05 + .16 * g.sn.w); let q = blade(vi, a.xyz + sway(a.xyz, select(up, 0., k)), a.w, b.x + fl, b.y + fl * .6, max(b.z, d * .0011), select(.55, .15, k), select(.5, .1, k));
  o.wp = q[0]; o.n = q[1]; o.c = select(mix(vec3f(.075, .145, .026), vec3f(.20, .24, .055), r), mix(vec3f(.055, .098, .030), vec3f(.15, .17, .055), r), k); o.s = vec2f(select(.75, .5, k), select(1., .55 + .45 * r, k)); o.cp = g.vp * vec4f(o.wp, 1.); return o;
}
@vertex fn vsLBs(@builtin(vertex_index) vi: u32, @location(0) a: vec4f, @location(1) b: vec4f) -> @builtin(position) vec4f { let k = b.w >= 1.; let up = max(a.y - lh0(a.xz), 0.); let q = blade(vi * 2u + (vi & 1u), a.xyz + sway(a.xyz, select(up, 0., k)), a.w, b.x, b.y, b.z * 1.5, select(.55, .15, k), .5); return l.m * vec4f(q[0], 1.); }
const GN = ${LV > 1 ? 96 : LV ? 176 : 256};
const GS = ${LV > 1 ? '.30' : LV ? '.20' : '.17'};
@vertex fn vsLG(@builtin(vertex_index) v0: u32, @builtin(instance_index) ii: u32) -> BO {
  var o: BO; let bl = v0 / 8u; let vi = clamp(v0 % 8u, 1u, 6u) - 1u; let c = floor(g.cam.xz / GS) + vec2f(f32(ii % u32(GN)), f32(ii / u32(GN))) - f32(GN / 2); let r = vec4f(ha(vec3f(c, 1.)), ha(vec3f(c, 2.)), ha(vec3f(c, 3.)), ha(vec3f(c, 4.))); let bf = f32(bl); let xz = (c + r.xy + .42 * vec2f(sin(bf * 2.1 + r.x * 9.), cos(bf * 2.1 + r.x * 9.))) * GS; let d = distance(xz, g.cam.xz); let R = f32(GN) * GS * .5; o.cp = vec4f(0., 0., 2., 1.); if (d > R || !lin(xz)) { return o; }
  let h = lhB(xz); if (h < 1.8) { return o; } let H = lN(xz); let ny = 1. / length(vec3f(H.x, 1., H.y)); let p = vec3f(xz.x, h, xz.y); let k = grassK(p, ny, H.z); if (k < .15 + .6 * r.z || distance(xz, l.b.xz) < 5.3) { return o; }
  let tall = vn2(xz * .16 + 3.); let len = (.11 + .40 * tall * tall + .13 * r.w) * (.7 + .45 * fract(bf * .618 + r.z)) * ss(R, R * .6, d) * (.6 + .4 * k); let wi = .28 * sin(g.cam.w * 1.7 + xz.x * .35 + xz.y * .22) + .12 * sin(g.cam.w * 4.3 + r.x * 9.);
  let ti = f32(vi >> 1u) * .5; let q = bladeT(ti, f32(vi & 1u) * 2. - 1., p - vec3f(0., .03, 0.), len, r.z * 6.283 + bf * 2.3, 1.3 - .55 * fract(r.w + bf * .37), max(.007 + .005 * r.x, d * .0011), .35, .8); let t = ti; o.wp = q[0] + vec3f(.8, 0., .4) * wi * (.4 + 1.4 * g.sn.w) * len * t * t; o.n = normalize(mix(q[1], vec3f(-H.x, 1., -H.y), .75)); o.c = grassC(xz) * mix(.6, 1.7, t); o.s = vec2f(.5, mix(.5, 1., t)); o.cp = g.vp * vec4f(o.wp, 1.); return o;
}
@fragment fn fsLB(i: BO) -> @location(0) vec4f { var n = normalize(i.n); if (dot(n, g.cam.xyz - i.wp) < 0.) { n = -n; } return fin(haze(litL(i.c, n, i.wp, lsun(i.wp + vec3f(0., .05, 0.), select(9, 5, LOW)), i.s.y, i.s.x, .06), i.wp)); }
// ---- the lamp: its glare, two beams turning after dark, and the lights that answer it out over the wreck
struct GO2 { @builtin(position) cp: vec4f, @location(0) uv: vec2f, @location(1) @interpolate(flat) c: vec4f };
@vertex fn vsLL(@builtin(vertex_index) vi: u32, @builtin(instance_index) ii: u32) -> GO2 {
  var o: GO2; o.cp = vec4f(0., 0., 2., 1.); let u = vec2f(f32(vi & 1u), f32(vi >> 1u)) * 2. - 1.; let L = l.b.xyz; let on = l.a.x; o.uv = u; let dk = l.b.w;
  if (ii == 0u) { if (on <= 0.) { return o; } let d = distance(L, g.cam.xyz); let r = max(.9 + 1.5 * dk, d * (.006 + .012 * dk)); o.cp = g.vp * vec4f(L + (g.right.xyz * u.x + g.up.xyz * u.y) * r + normalize(g.cam.xyz - L) * .45, 1.); o.c = vec4f(vec3f(1., .66, .30) * on * (.25 + 2.2 * dk), 0.); return o; }
  if (ii < 3u) { if (on * dk < .02) { return o; } let a = l.a.y + f32(ii) * 3.14159; let ax = vec3f(cos(a), -.012, sin(a)); let t = u.y * .5 + .5; let c = L + ax * (t * 420. + .6); let sd = normalize(cross(ax, g.cam.xyz - c)); o.uv = vec2f(u.x, t); o.cp = g.vp * vec4f(c + sd * u.x * (.35 + t * 24.), 1.); o.c = vec4f(vec3f(1., .74, .42) * on * dk * (.16 + .5 * g.sn.w), 1.); return o; }
  if (ii < 31u) { let k = f32(ii - 3u); let t = l.a.z - 5. - k * .62; if (l.a.z < 0. || t < 0.) { return o; } let q = k * 2.4; let R = 26. * sqrt(k + 1.); let P = vec3f(61. + cos(q) * R * .55, .6 + .5 * sin(g.cam.w * .7 + k), sin(q) * R * 1.5); let d = distance(P, g.cam.xyz); let f = ss(0., 1.5, t) * ss(75., 62., l.a.z) * (.8 + .2 * sin(g.cam.w * 2. + k * 5.)); o.cp = g.vp * vec4f(P + (g.right.xyz * u.x + g.up.xyz * u.y) * d * .0085, 1.); o.c = vec4f(vec3f(1., .72, .36) * 2.2 * f, 0.); return o; }
  return o;
}
@vertex fn vsLK(@builtin(vertex_index) vi: u32, @location(0) a: vec4f, @location(1) b: vec4f) -> GO2 { var o: GO2; o.cp = vec4f(0., 0., 2., 1.); let u = vec2f(f32(vi & 1u), f32(vi >> 1u)) * 2. - 1.; o.uv = u; if (a.w <= 0.) { return o; } let d = distance(a.xyz, g.cam.xyz); o.cp = g.vp * vec4f(a.xyz + (g.right.xyz * u.x + g.up.xyz * u.y) * max(.28, d * .010), 1.); o.c = vec4f(vec3f(1., .82, .42) * (.25 + .75 * pow(.5 + .5 * sin(g.cam.w * 2.2 + b.x * 9.), 6.)) * (.5 + .9 * g.wx.z), 2.); return o; }
@fragment fn fsLL(i: GO2) -> @location(0) vec4f { let r = dot(i.uv, i.uv);
  if (i.c.w > 1.5) { let s = max(0., 1. - abs(i.uv.x) * 18.) * (1. - abs(i.uv.y)) + max(0., 1. - abs(i.uv.y) * 18.) * (1. - abs(i.uv.x)); return vec4f(i.c.rgb * (s * .9 + exp(-r * 30.) * 1.6) * ss(1., .6, r), 0.); }
  if (i.c.w > .5) { return vec4f(i.c.rgb * pow(max(1. - i.uv.x * i.uv.x, 0.), 2.) * pow(1. - i.uv.y, 1.6), 0.); } return vec4f(i.c.rgb * (exp(-r * 26.) * 5. + exp(-r * 5.) * .35) * ss(1., .6, r), 0.); }
`;
const LUB = new Float32Array(24), LT = { on: 0, t: -1, k: 0, told: 0 }; let ldr = null;
function landGpu() {
  const G = landMesh(), b = device.createBindGroupLayout({ entries: [{ binding: 0, visibility: SS.VERTEX | SS.FRAGMENT, texture: {} }, { binding: 1, visibility: SS.FRAGMENT, texture: { sampleType: 'depth' } }, { binding: 2, visibility: SS.VERTEX | SS.FRAGMENT, buffer: {} }, { binding: 3, visibility: SS.VERTEX | SS.FRAGMENT, texture: {} }] });
  const u = device.createBuffer({ size: 96, usage: BU.UNIFORM | BU.COPY_DST }), T = tex(2048, 2048, DEPTH, TU.RENDER_ATTACHMENT | TU.TEXTURE_BINDING), D = tex(1, 1, DEPTH, TU.RENDER_ATTACHMENT | TU.TEXTURE_BINDING), bg = (t) => device.createBindGroup({ layout: b, entries: [{ binding: 0, resource: LAND.tex.createView() }, { binding: 1, resource: t.createView() }, { binding: 2, resource: { buffer: u } }, { binding: 3, resource: LAND.tex2.createView() }] });
  const m = mod(W_AIR + W_LAND), L = device.createPipelineLayout({ bindGroupLayouts: [bgl0, b] }), P = (v, f, bufs, o = {}) => device.createRenderPipeline({ layout: L, vertex: { module: m, entryPoint: v, buffers: bufs }, fragment: f ? { module: m, entryPoint: f, targets: [{ format: HDR, blend: o.blend }] } : undefined, primitive: { topology: o.strip ? 'triangle-strip' : 'triangle-list' }, depthStencil: f ? { format: DEPTH, depthWriteEnabled: !o.blend, depthCompare: 'greater' } : { format: DEPTH, depthWriteEnabled: true, depthCompare: 'less', depthBias: 2, depthBiasSlopeScale: 2 }, multisample: { count: f ? AA : 1 } });
  const add = { color: { srcFactor: 'one', dstFactor: 'one' }, alpha: { srcFactor: 'one', dstFactor: 'one' } }, hard = { arrayStride: 28, attributes: [A(0, 0, 'float32x3'), A(1, 12, 'snorm8x4'), A(2, 16, 'float32x2'), A(3, 24, 'uint8x4')] };
  ldr = { u, bg: bg(T), bg0: bg(D), pass: { colorAttachments: [], depthStencilAttachment: { view: T.createView(), depthClearValue: 1, depthLoadOp: 'clear', depthStoreOp: 'store' } },
    air: P('vs', 'fs', [], { strip: true }), hard: P('vsLM', 'fsLM', [hard]), hardS: P('vsLMs', null, [hard]), rock: P('vsLR', 'fsLR', [vbSolid, ibSolid]), rockS: P('vsLRs', null, [vbSolid, ibSolid]), leaf: P('vsLB', 'fsLB', [ibBub], { strip: true }), leafS: P('vsLBs', null, [ibBub], { strip: true }), grass: P('vsLG', 'fsLB', [], { strip: true }), glow: P('vsLL', 'fsLL', [], { strip: true, blend: add }), mark: P('vsLK', 'fsLL', [ibBub], { strip: true, blend: add }),
    vb: buf(G.vb, BU.VERTEX), ib: buf(G.ib, BU.INDEX), n: G.ib.length, lb: buf(G.leaves, BU.VERTEX), ln: G.leaves.length / 8, rb: buf(G.rocks, BU.VERTEX), rn: LAND.rocks.length, gn: (LV > 1 ? 96 : LV ? 176 : 256) ** 2 };
}
// once a frame with the eye above the water: the light's uniforms, the shadow of what stands on the island
function landFrame(e, cx, cy, cz) {
  const d = hypot(cx - LX, cz - LZ), near = d < 4200, U = LUB; LAND.near = d < 420 ? 2 : near ? 1 : 0; const T = LAND.tw, s = 136; let sx = UB[s], sy = max(UB[s + 1], 0.03), sz = UB[s + 2]; const q = sqrt(sx * sx + sy * sy + sz * sz); sx /= q; sy /= q; sz /= q;
  // view along the sun: right (horizontal), up, depth
  const h = sqrt(sx * sx + sz * sz) || 1, rx = sz / h, rz = -sx / h, ux = -rz * sy, uy = rz * sx - rx * sz, uz = rx * sy, R = 62, x = cx + F[FX] * 34, z = cz + F[FZ] * 34, y = inLand(x, z) ? landAt(x, z) : 0, k = R / 1024;
  U[0] = rx / R; U[4] = 0; U[8] = rz / R; U[12] = -floor((rx * x + rz * z) / k) * k / R; U[1] = ux / R; U[5] = uy / R; U[9] = uz / R; U[13] = -floor((ux * x + uy * y + uz * z) / k) * k / R; const D = 260; U[2] = -sx / D; U[6] = -sy / D; U[10] = -sz / D; U[14] = 0.5 + (sx * x + sy * y + sz * z) / D; U[3] = U[7] = U[11] = 0; U[15] = 1;
  const dk = clamp(1.15 * (1 - SKY.day) + 0.35 * SKY.s, 0, 1); U[16] = LT.k; U[17] = F[TIME] * 0.42; U[18] = LT.t; U[19] = near ? 1 : 0; U[20] = T[0]; U[21] = T[1] + TWH + 1.65; U[22] = T[2]; U[23] = dk; Q.writeBuffer(ldr.u, 0, U);
  if (LAND.near < 2) return; const r = e.beginRenderPass(ldr.pass); r.setBindGroup(0, bg0s2); r.setBindGroup(1, ldr.bg0); r.setPipeline(ldr.hardS); r.setVertexBuffer(0, ldr.vb); r.setIndexBuffer(ldr.ib, 'uint32'); r.drawIndexed(ldr.n); r.setPipeline(ldr.rockS); landRocks(r); r.setPipeline(ldr.leafS); r.setVertexBuffer(0, ldr.lb); r.draw(4, ldr.ln); r.end();
}
function landRocks(r) { const m = meshes[1]; r.setVertexBuffer(0, vbMesh); r.setVertexBuffer(1, ldr.rb); r.setIndexBuffer(ibMesh, 'uint32'); r.drawIndexed(m.ib.length, ldr.rn, m.i0, m.v0); }
function landDraw(r) {
  r.setBindGroup(1, ldr.bg); r.setPipeline(ldr.air); r.draw(4); if (!LAND.near) return;
  r.setPipeline(ldr.hard); r.setVertexBuffer(0, ldr.vb); r.setIndexBuffer(ldr.ib, 'uint32'); r.drawIndexed(ldr.n);
  r.setPipeline(ldr.rock); landRocks(r); if (LAND.near > 1) { r.setVertexBuffer(1, ibRel); for (let i = 28; i < 30; i++) if (!RELGOT[i]) { const k = i & 1, m = meshes[RELI + k]; r.drawIndexed(m.ib.length, 1, m.i0, m.v0, RELICS[i].slot); } }
  r.setPipeline(ldr.leaf); r.setVertexBuffer(0, ldr.lb); r.draw(10, ldr.ln); if (LAND.zone) { r.setPipeline(ldr.grass); r.draw(24, ldr.gn); }
  if (LT.k > 0) { r.setPipeline(ldr.glow); r.draw(4, LT.t >= 0 ? 31 : 3); } if (LAND.near > 1) { r.setPipeline(ldr.mark); r.setVertexBuffer(0, bMark); r.draw(4, 2, 0, 28); }
}
// ---- on foot, and the story up there
const R_LAMP = { reel: 1, label: 'Light the lamp', use() {
  if (LT.on || LT.t >= 0) return; if (!RELGOT[28]) { card('', '', 'The lamp is dry. There may be oil in the keeper\'s hut, down by the beach.', 7); return; }
  LT.on = 1; LT.t = 0; sfx |= 16 | 2; SKY.left = 0; SKY.hold = 21.6; reelPrompt(null); gameSave(); } };
const landUse = () => { if (LT.on || !LAND.zone) return null; const T = LAND.tw, x = T[0] - F[CX], z = T[2] - F[CZ], y = T[1] + TWH + 1.6 - F[CY]; return x * x + y * y + z * z < 5.5 && x * sin(F[YAW]) - z * cos(F[YAW]) > 0 ? R_LAMP : null; };
function landTick(dt) {
  LT.k += ((LT.on ? 1 : 0) - LT.k) * (1 - exp(-dt * 1.2)); const E = LAND.edge;
  if (LAND.zone && !LT.told && hypot(E[0] - F[CX], E[2] - F[CZ]) < 5 && F[CY] > 10) { LT.told = 1; toast('Deep water below', say2('Run off the end of the plank to dive back in', 'Run off the end of the plank to dive back in', 'Run off the end of the plank to dive back in')); }
  if (LT.t < 0) return; const a = LT.t, t = LT.t += dt; if (a < 2 && t >= 2) card('', '', 'The wick takes. The light goes out over the water, as far as the galleon.', 7); if (a < 5 && t >= 5) sfx |= 16384; if (a < 14 && t >= 14) card('', '', 'Out where the Merrow lies, one lamp answers. Then another. Twenty-eight of them.', 9); if (a < 26 && t >= 26) sfx |= 8192; if (a < 34 && t >= 34) { toast('The lamp is lit', 'It will burn here every night from now on'); } if (t > 78) LT.t = -1;
}
