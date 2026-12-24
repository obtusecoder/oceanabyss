// ============================================================================
// Lantern Mountain: the one place that stands out of the water, on the sandy plain in the east. Its ground is part of the
// seabed's height map (so it rises out of the plain below the surface too); above the surface it is drawn by the air pass
// (marched per pixel) with buildings, palms and grass on top. A beach to walk out on, a path to a keeper's light on the
// summit, a hut, and a plank over the cliff to dive back in.
// ============================================================================
const LX = 1550, LZ = -100, IMX = 1420, IMZ = -304, LN = 1024, LHF = LN / 2, LIN = 488; // the light; middle of the map of the island, its texels of 1 m, half size, half of the part that counts
const LAND = { bay: [1378, -112], be: { x: 1378, z: -112, r: 6.6, h: -19, f: [-0.7071, 0.7071], k: 0, T: 13, d: 15.6 }, on: 0, H: null, M: null, tex: null, trees: [], gr: new Map(), palms: [], rocks: [], box: [], blk: [], ord: null, dst: null, tw: [0, 0, 0], hut: null, edge: null, start: null, near: 0, zone: 0 };
const inLand = (x, z) => LAND.on && x > IMX - LIN && x < IMX + LIN && z > IMZ - LIN && z < IMZ + LIN;
// ground you can stand on; and a height there that is clear of it (a spot on the tower or the plank is left alone)
const dryAt = (x, z) => inLand(x, z) && landAt(x, z) > -2, landUp = (x, y, z) => max(y, landAt(x, z) + 1.7, 0.9);
const TWH = 9, TWA = 3.5, TWB = 5.2, TWT = -0.5; // tower: height, core radius, outer edge of the stair, bearing where the stair starts
// smooth height (cubic B-spline over the 1 m texels), the same curve the shader draws; allocation-free
function landAt(x, z) {
  const u = x - IMX + LHF - 0.5, v = z - IMZ + LHF - 0.5, i = floor(u), j = floor(v), f = u - i, g = v - j, H = LAND.H;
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
  // the north-west: low forest land round a bay, and a long easy ridge from the middle of it up to the light
  const NU = -190, NV = -285, pool = LAND.pool = [LX - 262, LZ - 236], pu = pool[0] - LX, pv = pool[1] - LZ;
  const crags = [[-330, -190, 13, 26], [-95, -360, 17, 34], [-205, -405, 12, 24], [30, -245, 15, 28], [-150, -170, 10, 20], [-385, -330, 9, 20], [-40, -190, 9, 17]];
  const RH = 34, north = (u, v) => {
    const c = 0.966, k = 0.259, a = u - NU, b = v - NV, x = (a * c - b * k) / 292, z = (a * k + b * c) / 212, e = hypot(x, z) || 1e-3, R = hypot(a, b) / e; if (e > 1.75) return -99;
    const s = (e - 1) * R + (fbm(u * 0.011 + 4, 6.2, v * 0.011, 3) - 0.5) * 78 + (fbm(u * 0.05, 2.9, v * 0.05, 2) - 0.5) * 12, inl = sstep(6, 150, -s), rk = sstep(0.60, 0.68, fbm(u * 0.012 + 21, 8.4, v * 0.012, 2));
    let h = mix(prof(S.beach, max(s, -18)), prof(S.rock, max(s, -26)) * 0.8, rk) + 15 * inl + (fbm(u * 0.013 + 2, 3.3, v * 0.013, 3) - 0.5) * 17 * sstep(8, 70, -s) + (fbm(u * 0.06, 7.1, v * 0.06, 2) - 0.5) * 1.6 * sstep(3, 20, -s);
    const EU = -14 - NU, EV = -50 - NV, t = clamp(((u - NU) * EU + (v - NV) * EV) / (EU * EU + EV * EV), 0, 1), d = hypot(u - NU - EU * t, v - NV - EV * t), w = mix(120, 60, t), rd = mix(17, RH, pow(t, 1.15)) * Math.exp(-d * d / (w * w)) - 1.5 - 70 * sstep(1.25, 2.4, d / w); { const q = clamp(0.5 + (rd - h) / 16, 0, 1); if (s < 30 || t > 0.5) h = mix(h, rd, q) + 8 * q * (1 - q); }
    for (const [cu, cv, H, r] of crags) { const g0 = hypot(u - cu, v - cv); if (g0 > r + 8) continue; const g = g0 + (fbm(u * 0.07, cu, v * 0.07, 3) - 0.5) * 22; if (g < r) h += H * pow(1 - max(g, 0) / r, 0.75); }
    return h - 55 * sstep(1.42, 1.75, e);
  };
  const Rw = shore(PI), Re = shore(0), hutH = raw(hutU, hutV), old = (u, v) => mix(hutH, raw(u, v), sstep(5, 11, hypot(u - hutU, v - hutV)));
  // the two meet softly; nothing changes near the hut, the old beach, the light and the cliff
  const base = (u, v, n = north(u, v)) => { const a = hypot(u, v) < 335 ? old(u, v) : -99, keep = max(sstep(26, 15, hypot(u - SU, v - SV)), sstep(44, 24, hypot(u - hutU, v - hutV)), sstep(70, 40, hypot(u + Rw - 7, v - 24))); if (n < -90) return a; const b = mix(n, min(n, a), keep), q = clamp(0.5 + (b - a) / 12, 0, 1); return mix(a, b, q) + 6 * q * (1 - q) * (1 - keep); };
  // the green pool: a sheer-sided hole down to the sea's level and below it, with one side trodden into a slope
  const PA = 2.5, PG = 6.5, sink = (u, v, h) => { const bu = LAND.bay[0] - LX, bv = LAND.bay[1] - LZ, rb = hypot(u - bu, v - bv); if (rb < 30) h = mix(-19 + (fbm(u * 0.1, 3, v * 0.1, 2) - 0.5) * 1.5, h, sstep(12, 30, rb)); const r = hypot(u - pu, v - pv); if (r > 46) return h; let a = atan2(v - pv, u - pu) - PA; a -= TAU * round(a / TAU); const n = (fbm(u * 0.16, 4.4, v * 0.16, 2) - 0.5) * 3.4, w = sstep(0.62, 0.3, abs(a)); h = mix(PG + n * 0.3, h, sstep(24, 46, r));
    const wall = r + n > 12.6 ? h : mix(-6, h, sstep(9.8, 12.6, r + n)), ramp = r > 27 ? h : mix(-2.2, h, clamp((r - 9.5) / 17.5, 0, 1)); h = mix(wall, min(ramp, h), w); return min(h, mix(-15, h, sstep(6.5, 10.8, r + n * 0.5))); };
  // paths: the beach to the light, a spur to the hut, a branch to the cliff. Cut into the slope, with an even gradient
  const cliffU = Re - 2, W = [[[-(Rw - 7), 8], [-88, 22], [-62, 14], [-56, -12], [-40, -34], [-14, -44], [10, -38], [23, -20], [18, -7], [11, -3]], [[-80, 21], [-71, 27]], [[10, -38], [38, -36], [66, -24], [cliffU - 12, -7], [cliffU, -4]], [[-14, -44], [-34, -72], [-58, -100], [-74, -138], [-112, -172], [-128, -214], [-176, -240], [-222, -246], [-268, -268], [-318, -262], [-362, -284], [-412, -292], [-470, -300]]], PT = [];
  for (const P of W) {
    const Q = []; for (let i = 0; i < P.length - 1; i++) { const a = P[max(i - 1, 0)], b = P[i], c = P[i + 1], d = P[min(i + 2, P.length - 1)], n = Math.ceil(hypot(c[0] - b[0], c[1] - b[1]) / 0.5); for (let k = 0; k < n; k++) { const t = k / n, q = (j) => 0.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t * t * t); Q.push([q(0), q(1), 0]); } } Q.push([...P[P.length - 1], 0]);
    for (const q of Q) q[2] = (PT.length < 3 ? old : base)(q[0], q[1]); if (PT.length) { let b = null, m = 1e9; for (const q of PT[0]) { const d = hypot(q[0] - Q[0][0], q[1] - Q[0][1]); if (d < m) { m = d; b = q; } } Q[0][2] = b[2]; }
    for (let k = 0; k < 900; k++) for (let i = 1; i < Q.length - 1; i++) Q[i][2] += ((Q[i - 1][2] + Q[i + 1][2]) / 2 - Q[i][2]) * 0.9; while (Q.length > 30 && Q[Q.length - 1][2] < 0.4 && base(Q[Q.length - 1][0], Q[Q.length - 1][1]) < 0.4) Q.pop(); PT.push(Q);
  }
  const N = LN, H = LAND.H = new Float32Array(N * N), D = new Float32Array(N * N).fill(99), PH = new Float32Array(N * N), M = LAND.M = new Float32Array(N * N);
  for (const Q of PT) for (const [u, v, h] of Q) { const i0 = floor(u + LX - IMX + LHF), j0 = floor(v + LZ - IMZ + LHF); for (let j = j0 - 7; j <= j0 + 7; j++) for (let i = i0 - 7; i <= i0 + 7; i++) { const d = hypot(i + 0.5 - LHF + IMX - LX - u, j + 0.5 - LHF + IMZ - LZ - v), k = i + j * N; if (d < D[k]) { D[k] = d; PH[k] = h; } } }
  const G2 = N / 2 + 1, NG = new Float32Array(G2 * G2); for (let j = 0; j < G2; j++) for (let i = 0; i < G2; i++) NG[i + j * G2] = north(i * 2 + 0.5 - LHF + IMX - LX, j * 2 + 0.5 - LHF + IMZ - LZ); // every other metre is enough
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const u = i + 0.5 - LHF + IMX - LX, v = j + 0.5 - LHF + IMZ - LZ, k = i + j * N, e = hAt(u + LX, v + LZ), r = min(hypot(u, v) / 298, max(abs(i + 0.5 - LHF), abs(j + 0.5 - LHF)) / 482); let h = e;
    { const o = (i >> 1) + (j >> 1) * G2, fi = (i & 1) / 2, fj = (j & 1) / 2, b = base(u, v, mix(mix(NG[o], NG[o + 1], fi), mix(NG[o + G2], NG[o + G2 + 1], fi), fj)); if (b > -90) { const q = max(7 - abs(b - e), 0) / 7; h = max(b, e) + q * q * 1.75; h = mix(h, e, max(sstep(0.86, 1, max(abs(i + 0.5 - LHF), abs(j + 0.5 - LHF)) / 482), sstep(236, 274, v))); h = mouthAt(LAND.be, u + LX, v + LZ, sink(u, v, h)); } }
    if (D[k] < 7) { h = mix(PH[k], h, sstep(1.3, 5.5, D[k])); M[k] = 1 - sstep(0.7, 1.7, D[k] + (fbm(u * 0.6, 5, v * 0.6, 2) - 0.5) * 1.2); }
    M[k] = max(M[k], 1 - sstep(2.6, 3.4, hypot(u - hutU, v - hutV))); H[k] = h;
  }
  // steep ground is bare rock: gullies, ribs and ledges cut into it (never close to a path or a building)
  { const C = Float32Array.from(H), rg = (x) => 1 - abs(2 * x - 1); for (let j = 90; j < N - 90; j++) for (let i = 90; i < N - 90; i++) { const k = i + j * N, h = C[k]; if (h < 1) continue; const s = hypot(C[k + 2] - C[k - 2], C[k + 2 * N] - C[k - 2 * N]) / 4, u = i + 0.5 - LHF + IMX - LX, v = j + 0.5 - LHF + IMZ - LZ, w = sstep(0.5, 0.95, s) * sstep(17, 24, hypot(u - pu, v - pv)) * sstep(1, 5, h) * sstep(3.5, 8, D[k]) * sstep(6, 11, hypot(u - hutU, v - hutV)) * sstep(9, 15, hypot(u - SU, v - SV)); if (w <= 0) continue;
    const y = h * 0.34 + 2.4 * fbm(u * 0.05, 8, v * 0.05, 2), t = y - floor(y); H[k] = h + w * ((rg(fbm(u * 0.075 + 3, 1.3, v * 0.075, 3)) - 0.75) * 6.5 + (rg(fbm(u * 0.21, 6.1, v * 0.21, 3)) - 0.75) * 2.6 + (sstep(0.55, 0.95, t) - t) * 1.5); } }
  LAND.on = 1; LAND.path = PT;
  // hollows are darker: how far a spot lies below the average around it
  const B = Float32Array.from(H), blur = (d) => { const o = new Float32Array(N); for (let q = 0; q < N; q++) { const at = (i) => d ? clamp(i, 0, N - 1) * N + q : clamp(i, 0, N - 1) + q * N; let s = 0; for (let i = -7; i <= 7; i++) s += B[at(i)]; for (let i = 0; i < N; i++) { o[i] = s / 15; s += B[at(i + 8)] - B[at(i - 7)]; } for (let i = 0; i < N; i++) B[at(i)] = o[i]; } }; blur(0); blur(1); blur(0); blur(1);
  const AO = LAND.AO = new Float32Array(N * N), T = new Uint16Array(N * N * 4), T2 = new Uint16Array(N * N * 4), fv = new Float32Array(1), iv = new Int32Array(fv.buffer), half = (x) => { fv[0] = x; const b = iv[0], e = ((b >> 23) & 255) - 112; return e <= 0 ? 0 : ((b >> 16) & 0x8000) | (e << 10) | ((b >> 13) & 1023); };
  for (let k = 0; k < N * N; k++) { const r = round(H[k] * 2) / 2; T[k * 4] = half(r); T[k * 4 + 1] = half(H[k] - r); T2[k * 4 + 2] = half(M[k]); AO[k] = clamp(1 - (B[k] - H[k]) * 0.075, 0.35, 1.15); }
  for (let j = 3; j < N - 3; j++) for (let i = 3; i < N - 3; i++) { const x = IMX + i + 0.5 - LHF, z = IMZ + j + 0.5 - LHF, k = (i + j * N) * 4; T2[k] = half((landAt(x + 0.5, z) - landAt(x - 0.5, z))); T2[k + 1] = half((landAt(x, z + 0.5) - landAt(x, z - 0.5))); }
  LAND.tex2 = device.createTexture({ size: [N, N], format: 'rgba16float', usage: TU.TEXTURE_BINDING | TU.COPY_DST }); LAND.T2 = T2; LAND.half = half; LAND.D = D; // uploaded by landGpu, once everything that stands on it has left its shade
  LAND.tex = device.createTexture({ size: [N, N], format: 'rgba16float', usage: TU.TEXTURE_BINDING | TU.COPY_DST }); Q.writeTexture({ texture: LAND.tex }, T, { bytesPerRow: N * 8 }, [N, N]);
  // the 2 m map of the seabed follows it
  const i0 = floor((IMX - LIN - W0) / WC), j0 = floor((IMZ - LIN - W0) / WC), n = floor(LIN * 2 / WC); for (let j = j0; j < j0 + n; j++) for (let i = i0; i < i0 + n; i++) { const x = W0 + (i + 0.5) * WC, z = W0 + (j + 0.5) * WC; const o = (i + j * WN) * 2, h = landAt(x, z), sl = hypot(landAt(x + 1, z) - landAt(x - 1, z), landAt(x, z + 1) - landAt(x, z - 1)) / 2; if (h > HM[o] + 1.5) HM[o + 1] = max(HM[o + 1], sstep(0.35, 0.9, sl)); HM[o] = h; }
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
  const sl = (x, z) => hypot(landAt(x + 1, z) - landAt(x - 1, z), landAt(x, z + 1) - landAt(x, z - 1)) / 2, off = (x, z) => D[floor(x - IMX + LHF) + floor(z - IMZ + LHF) * LN], clear = (x, z, r) => off(x, z) > r && hypot(x - LAND.hut.x, z - LAND.hut.z) > r + 3.6 && hypot(x - LAND.tw[0], z - LAND.tw[2]) > r + 7 && hypot(x - LAND.boat[0], z - LAND.boat[2]) > r + 2;
  for (let t = 0; t < 6000 && LAND.palms.length < 44; t++) { const a = PI + rr(-1.5, 1.5), r = rr(60, 150), x = LX + cos(a) * r, z = LZ + sin(a) * r, h = landAt(x, z); if (h < 1.7 || h > 24 || sl(x, z) > 0.55 || !clear(x, z, 2.4) || LAND.palms.some((p) => hypot(p[0] - x, p[2] - z) < 4.2)) continue; LAND.palms.push([x, h - 0.15, z, rr(6, 10.5), rr(0.8, 3), a + rr(-0.9, 0.9)]); }
  for (let t = 0; t < 9000 && LAND.rocks.length < 90; t++) { const a = rnd() * TAU, r = sqrt(rnd()) * 150, x = LX + cos(a) * r, z = LZ + sin(a) * r, h = landAt(x, z), s = t < 3000 ? rr(0.9, 2.3) : rr(0.25, 0.8); if (h < -0.4 || !clear(x, z, s + 1.4) || sl(x, z) < (h > 3 ? 0.35 : 0) || sl(x, z) > 1.5 || LAND.rocks.length > 26 && s > 0.85) continue; LAND.rocks.push([x, h - s * 0.12, z, s]); }
  // boulders all over the new land; everything solid is filed by place, so that finding what is near stays quick
  const G = LAND.gr, E = LAND.edge, any = () => { do { const x = IMX + rr(-430, 430), z = IMZ + rr(-430, 430); if (landAt(x, z) > 0.5) return [x, z]; } while (true); }, near = (x, z, d) => { const L = G.get(gKey(x, z)); if (L) for (const o of L) if (hypot(o[0] - x, o[2] - z) < d + (o.length === 4 ? o[3] : 0)) return true; return false; };
  rseed(6150); for (let t = 0; t < 4000 && LAND.rocks.length < 230; t++) { const [x, z] = any(), s = rnd() < 0.3 ? rr(1, 2.6) : rr(0.25, 0.9), h = landAt(x, z); if (h < 0.6 || !clear(x, z, s + 1.6) || sl(x, z) > 1.4 || hypot(x - LAND.pool[0], z - LAND.pool[1]) < 16 || LAND.rocks.some((q) => hypot(q[0] - x, q[2] - z) < q[3] + s)) continue; LAND.rocks.push([x, h - s * 0.22, z, s]); }
  LAND.palms.forEach(gAdd); LAND.rocks.forEach((q) => { if (q[3] > 0.6) gAdd(q); });
  // groves of broad-leaved trees [x, y, z, height, crown radius], and more palms where the sand ends
  rseed(6151);
  for (let t = 0; t < 26000 && LAND.trees.length < 880; t++) { const [x, z] = any(), h = landAt(x, z), H = rr(5.5, 10.5), R = H * rr(0.3, 0.42); if (h < 4 || h > 40 || sl(x, z) > 0.72 || !clear(x, z, 3.1) || hypot(x - LAND.tw[0], z - LAND.tw[2]) < 24 || hypot(x - E[0], z - E[2]) < 15 || fbm(x * 0.022 + 11, 2, z * 0.022, 2) < 0.47 || hypot(x - LAND.pool[0], z - LAND.pool[1]) < 17 || near(x, z, 3.4)) continue; const T = [x, h - 0.2, z, H, R]; LAND.trees.push(T); gAdd(T); }
  for (let t = 0; t < 26000 && LAND.palms.length < 270; t++) { const [x, z] = any(), h = landAt(x, z); if (h < 1.9 || h > 20 || rnd() > (h < 6 ? 1 : 0.16) || hypot(x - LAND.pool[0], z - LAND.pool[1]) < 14 || sl(x, z) > 0.5 || !clear(x, z, 2.2) || near(x, z, 3)) continue; const T = [x, h - 0.15, z, rr(4, 10), rr(0.6, 3), rnd() * TAU]; LAND.palms.push(T); gAdd(T); }
}
// trees (5 numbers), palms (6) and boulders (4) by 8 m cell, each also in the cells around it
const gKey = (x, z) => floor((x - IMX) / 8) * 4096 + floor((z - IMZ) / 8), gAdd = (o) => { const k = gKey(o[0], o[2]); for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) { const q = k + i * 4096 + j; let L = LAND.gr.get(q); if (!L) LAND.gr.set(q, L = []); L.push(o); } };
// how deep a point is in something built or lying on the island
function landSolid(x, y, z) {
  let w = -3; const tx = x - LAND.tw[0], tz = z - LAND.tw[2], ty = y - LAND.tw[1], r = sqrt(tx * tx + tz * tz);
  if (r < 9 && ty < 12) {
    let q = atan2(tz, tx) - TWT; if (q < 0) q += TAU; const top = TWH * min(1, q / 5.7); w = max(w, min(TWA - r, TWH - ty), min(TWB - r, (top - ty) * 0.9), min(0.55 - r, TWH + 1.25 - ty));
    if (q < 3) w = max(w, min(TWB - r, TWH - ty, -r * q)); if (q < 5.5) w = max(w, min(0.13 - abs(r - TWA + 0.13), TWH + 0.85 - ty)); if (q > 0.6) w = max(w, min(0.1 - abs(r - TWB + 0.1), top + 0.45 - ty));
    const bx = abs(tx + 1.5), bz = abs(tz - 1.3); w = max(w, min(0.32 - bx, 0.32 - bz, TWH + 0.55 - ty)); // a crate
  }
  for (const b of LAND.box) { const a = x - b[0], c = z - b[2]; if (a * a + c * c > 36) continue; w = max(w, min(b[3] - abs(a * b[6] + c * b[7]), b[4] - abs(y - b[1]), b[5] - abs(c * b[6] - a * b[7]))); }
  const L = LAND.gr.get(gKey(x, z)); if (L) for (let i = 0; i < L.length; i++) { const p = L[i], a = x - p[0], c = z - p[2], n = p.length; if (a * a + c * c > 16) continue; if (n === 4) { const b = y - p[1]; w = max(w, p[3] * 0.88 - sqrt(a * a + b * b + c * c)); } else if (y < p[1] + (n === 6 ? 4 : 3)) w = max(w, (n === 6 ? 0.17 : 0.026 * p[3]) - sqrt(a * a + c * c)); }
  return w;
}
function landD(x, y, z, w, cd) {
  const h = landAt(x, z); if (y > h + 16) return w; const a = landAt(x + 0.7, z) - landAt(x - 0.7, z), b = landAt(x, z + 0.7) - landAt(x, z - 0.7), t = min((h - y) / sqrt(1 + (a * a + b * b) / 1.96), 0.8, cd < 3 ? cd : 3) + 0.3; if (t > w) w = t;
  if (y > -3) { const s = landSolid(x, y, z); if (s > w) w = s; } return w;
}
// ---- rubble, old timber and thatch (High; the other settings keep the plain shapes)
// a dry-stone wall between two points of a frame, th thick; top(d): its height at d metres along; every stone its own
function rubbleWall(H, x0, z0, x1, z1, th, top, y0 = -0.2) {
  const L = hypot(x1 - x0, z1 - z0); H.at((x0 + x1) / 2, 0, (z0 + z1) / 2, -atan2(z1 - z0, x1 - x0), 0, 0, 1, () => { const h = L / 2;
    for (let y = y0, k = 0; y < 3.7; k++) { const dy = rr(0.17, 0.29); for (let x = -h - (k & 1 ? rr(0, 0.2) : 0); x < h - 0.05;) { let l = rr(0.24, 0.6); if (h - x - l < 0.18) l = h - x; const m = x + l / 2 + h, t = top(m), a = max(x, -h); if (y + dy * 0.6 < t) { STN = rnd(); stone(H, a + 0.007, y + 0.006, -th / 2 - rr(-0.02, 0.05), x + l - 0.007, y + dy - 0.006, th / 2 + rr(-0.02, 0.05), 0.075, 'xXYzZ', true); } x += l; } y += dy; }
    H.set(LMAT.mortar, 0.5); for (let x = -h + 0.07; x < h - 0.08; x += 0.3) { const e = min(x + 0.3, h - 0.07), t = min(top(x + h), top(e + h)) - 0.16; if (t > y0) H.box(x, y0, -th / 2 + 0.035, e, t, th / 2 - 0.035, 0); } }); STN = null;
}
// timber that has stood in the weather: soft edges, splits, ends eaten away
function oldBeam(H, a, b, w, h, rot = 0.5) {
  const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], L = hypot(...d), t = nrm3(d), s = nrm3(crs3(abs(t[1]) > 0.9 ? [0, 0, 1] : [0, 1, 0], t)), n = crs3(t, s), sd = rnd() * 99, N = max(4, min(round(L / 0.22), 14)); H.set(LMAT.wood, rnd());
  const at = (A, x, sh) => { const c = cos(A), q = sin(A), k = pow(pow(abs(c), 5) + pow(abs(q), 5), -0.2), f = 1 - 0.16 * rot * fbm(c * 1.4 + sd, x * 2.1, q * 1.4, 3) - 0.14 * pow(max(cos(A * 2 + 1.1 + sd), 0), 24) * (0.4 + rot), e = min(x, L - x), z = sh * (1 - rot * 0.35 * exp(-e * 9) * (0.4 + fbm(c * 3, sd, q * 3, 2))), y = e < 0.02 ? (x < L / 2 ? 1 : -1) * rot * 0.22 * max(fbm(c * 2.4 + sd, 4, q * 2.4, 2) - 0.36, 0) : 0; return [0, 1, 2].map((i) => a[i] + t[i] * (x + y) + s[i] * c * k * f * z * w / 2 + n[i] * q * k * f * z * h / 2).concat([x, A * w * 0.6]); };
  plateOf(H, 14, N, (u, v) => at(u * TAU, v * L, 1)); for (const x of [0, L]) plateOf(H, 14, 1, (u, v) => at(u * TAU, x, 1 - 0.97 * v));
}
// what stands on High in place of the plain walls, steps and roofs
function landRubble(H, leaf) {
  const s0 = _seed; rseed(8801); STM = LMAT.rubble; const [tx, ty, tz] = LAND.tw, top = (q) => TWH * min(1, q / 5.7), straw = (p, len, yaw, tilt, w = 0.007) => leaf(p, len, yaw, tilt, w, 4);
  const ring = (R, q, y, f) => { const a = q + TWT; H.at(tx + cos(a) * R, ty + y, tz + sin(a) * R, -a, 0, 0, 1, f); }; // local x points outwards
  for (let k = 0; k < 46; k++) { const q = (k + 0.5) / 46 * TAU, y = top(q) + 0.036; STN = rnd(); ring(0, q, y, () => stone(H, TWA - 0.04, -0.21, -0.34 - rr(0, 0.02), TWB - 0.17, 0, 0.34, rnd() < 0.25 ? 0.14 : 0.06, 'xXYzZ')); } // worn steps
  const coping = (r0, r1, qa, qb, yf) => { for (let q = qa; q < qb - 0.02;) { const l = rr(0.3, 0.62), dq = l / r1; if (rnd() > 0.09) { const h = rr(0.09, 0.2), y = min(yf(q), yf(min(q + dq, qb))) - 0.05; STN = rnd(); ring(0, min(q + dq / 2, qb - 0.05), y, () => stone(H, r0 - rr(0.01, 0.05), 0, -l / 2 + 0.01, r1 + rr(0.01, 0.06), h, l / 2 - 0.01, 0.08, 'xXYzZ', true)); } q += dq; } };
  coping(TWA - 0.26, TWA, 0, 5.5, () => TWH + 0.85); coping(TWB - 0.2, TWB, 0.62, TAU, (q) => top(q) + 0.45);
  for (let k = 0; k < 170; k++) { const outer = k < 125, q = outer ? rr(0.7, TAU - 0.03) : rr(0.2, 5.2), R = outer ? TWB : TWA, lo = outer ? -0.4 : top(q) + 0.5, hi = outer ? top(q) + 0.12 : TWH + 0.5; if (hi - lo < 0.4) continue; const l = rr(0.14, 0.32), h = rr(0.1, 0.19); STN = rnd(); ring(0, q, rr(lo, hi), () => stone(H, R - 0.12, -h, -l, R + rr(0.05, 0.1), h, l, 0.09, 'XYyzZ', true)); } // stones standing proud of the wall
  for (let k = 0; k < 30; k++) { const a = rnd() * TAU, r = TWB + rr(0.1, 1.6), x = tx + cos(a) * r, z = tz + sin(a) * r, w = rr(0.09, 0.26); STN = rnd(); H.at(x, landAt(x, z) + w * 0.15, z, rnd() * 6, rr(-0.3, 0.3), rr(-0.3, 0.3), 1, () => stone(H, -w, -w * 0.6, -w * 0.75, w, w * 0.6, w * 0.75, w * 0.3, 'xXYzZ', true)); }
  for (let k = 0; k < 4; k++) { const a = k * PI / 2 + 0.6, c = cos(a) * 2, s = sin(a) * 2, y = ty + TWH; oldBeam(H, [tx + c, y, tz + s], [tx + c * 0.94, y + 2.75, tz + s * 0.94], 0.17, 0.17, 0.6); oldBeam(H, [tx + c * 0.94, y + 2.7, tz + s * 0.94], [tx - s * 0.94, y + 2.7, tz + c * 0.94], 0.14, 0.16, 0.6); oldBeam(H, [tx + c * 1.18, y + 2.66, tz + s * 1.18], [tx, y + 3.9, tz], 0.1, 0.13, 0.4); }
  // thatch: courses of straw lapping over one another, sunk between the rafters; f(u, v) -> point, v down the slope
  const lay = (nu, nv, f, th, courses) => { H.set(LMAT.thatch); plateOf(H, nu, nv, (u, v) => { const p = f(u, v), e = min(min(v * nv, (1 - v) * nv), 1), c = fract(v * courses + 0.25 * fbm(u * 14, v * 3, 7, 2)); p[1] += e * (th * (0.55 + 0.6 * c) + 0.09 * (fbm(u * 26, v * 9, 2, 3) - 0.5)); return [...p, u * 5, v * 3]; }); plateOf(H, nu >> 1, 6, (u, v) => { const p = f(u, v); return [...p, u * 5, v * 3]; }); };
  lay(64, 26, (u, v) => { const a = u * TAU, r = 0.03 + 2.68 * v + (v > 0.99 ? 0.12 * (fbm(cos(a) * 5, 3, sin(a) * 5, 2) - 0.5) : 0), sg = 0.13 * sin(PI * v) * (0.55 + 0.45 * cos((a - 0.6) * 4 + PI)) + 0.2 * pow(max(cos(a - 2.2), 0), 3) * v * v; return [tx + cos(a) * r, ty + TWH + 4.08 - 1.55 * v - sg, tz + sin(a) * r]; }, 0.14, 5);
  for (let k = 0; k < 620; k++) { const a = rnd() * TAU, v = k < 380 ? rr(0.94, 1) : 0.2 * (1 + (rnd() * 4 | 0)) + rr(-0.03, 0.03), r = 0.03 + 2.68 * v, sg = 0.13 * sin(PI * v) * (0.55 + 0.45 * cos((a - 0.6) * 4 + PI)) + 0.2 * pow(max(cos(a - 2.2), 0), 3) * v * v; straw([tx + cos(a) * r, ty + TWH + 4.08 - 1.55 * v - sg + (k < 380 ? rr(0, 0.1) : 0.15), tz + sin(a) * r], rr(0.14, 0.38), a + rr(-0.4, 0.4), k < 380 ? rr(-1.3, -0.5) : rr(-0.65, -0.35)); }
  // the hut
  const h = LAND.hut, hw = (u, y, v) => hutW(u, y, v); H.at(h.x, h.y, h.z, -h.a, 0, 0, 1, () => {
    const rag = (d) => 0.34 * (fbm(d * 1.9, 3, 8, 2) - 0.5); rubbleWall(H, -2.6, -1.9, 2.6, -1.9, 0.4, (d) => 2.4 - (d > 4.4 ? 1.1 * sstep(4.4, 5.2, d) + rag(d) : 0)); rubbleWall(H, -2.6, 1.9, 2.6, 1.9, 0.4, (d) => 2.4 - 0.95 * sstep(2.5, 3.4, d) * sstep(5.0, 4.4, d) - (d > 2.5 && d < 4.8 ? rag(d) : 0));
    rubbleWall(H, -2.4, -1.72, -2.4, 1.72, 0.4, (d) => 2.4 + 1.2 * (1 - abs(d - 1.72) / 2.2)); rubbleWall(H, 2.4, -1.72, 2.4, -0.5, 0.4, () => 2.36); rubbleWall(H, 2.4, 0.5, 2.4, 1.72, 0.4, () => 2.36); STM = LMAT.rubble;
    for (let k = 0; k < 34; k++) { const o = k < 20, u = o ? rr(-0.1, 2.4) : rr(1.4, 3.4), v = o ? 2.15 + abs(rr(-1, 1)) * rr(0, 1.3) : rnd() < 0.5 ? rr(-3, -2.2) : rr(1.1, 1.6), w = rr(0.08, 0.22), p = hw(u, 0, v); STN = rnd(); H.at(u, landAt(p[0], p[2]) - h.y + w * 0.2, v, rnd() * 6, rr(-0.4, 0.4), rr(-0.4, 0.4), 1, () => stone(H, -w, -w * 0.6, -w * 0.75, w, w * 0.6, w * 0.75, w * 0.3, 'xXYzZ', true)); }
    oldBeam(H, [2.4, 2.42, -0.95], [2.42, 2.36, 0.95], 0.34, 0.17, 0.8); oldBeam(H, [-2.95, 3.6, 0], [2.75, 3.5, 0.05], 0.15, 0.18, 0.7);
    for (let k = 0; k < 7; k++) { const x = -2.7 + k * 0.88; if (k < 6) oldBeam(H, [x, 2.3, -2.35], [x + rr(-0.04, 0.04), 3.66, 0.02], 0.09, 0.1, 0.7); if (k !== 4 && k !== 5) oldBeam(H, [x, 2.3, 2.35], [x + rr(-0.04, 0.04), 3.66, -0.02], 0.09, 0.1, 0.7); } oldBeam(H, [0.85, 0.06, 1.2], [1.7, 1.75, 1.75], 0.09, 0.1, 1); // one has come down inside
    for (const [s, x1, dn] of [[-1, 1.5, 0.4], [1, -0.3, 0.75]]) { const P = (u, t) => { const e = x1 - dn * t * t + 0.5 * (fbm(t * 5, s * 3, 4, 3) - 0.5), x = mix(-3 + 0.16 * (fbm(t * 6, 9, s, 2) - 0.5), e, u), sg = 0.075 * (0.5 - 0.5 * cos((x + 2.7) / 0.88 * TAU)) * sin(PI * min(t, 1)) + 0.22 * pow(max(0, 1 - (e - x) / 0.6), 2) * (0.3 + t); return [x, 3.79 - 1.52 * t - sg, s * (0.03 + 2.6 * t)]; };
      lay(48, 24, (u, v) => P(u, v * 1.05), 0.15, 5); for (let k = 0; k < 420; k++) { const m = k % 3, u = m === 1 ? rr(0.96, 1) : rnd(), t = m === 0 ? rr(0.98, 1.05) : m === 1 ? rnd() : 0.21 * (1 + (rnd() * 4 | 0)), p = P(u, t), q = hw(p[0], p[1] + (m === 2 ? 0.16 : rr(0, 0.12)), p[2]); straw(q, rr(0.14, 0.4), h.a + (m === 1 ? 0 : s * PI / 2) + rr(-0.5, 0.5), m === 2 ? -0.5 + rr(-0.15, 0.15) : rr(-1.35, -0.4)); } }
    for (let k = 0; k < 60; k++) { const p = hw(rr(-0.2, 2), 0.02, rr(-1.4, 1.5)); straw([p[0], landAt(p[0], p[2]) + 0.02, p[2]], rr(0.15, 0.4), rnd() * 6, rr(-0.05, 0.12)); } // straw on the floor
  }); STM = MARBLE; STN = null; _seed = s0;
}
// what the sea leaves on the beach: driftwood, and weed along the last tide's line
function landWrack(H, leaf) {
  const s0 = _seed; rseed(8802); const line = (a, y) => { for (let r = 175; r > 70; r -= 0.4) { const x = LX + cos(a) * r, z = LZ + sin(a) * r; if (landAt(x, z) > y) return [x, z]; } return null; };
  for (let k = 0; k < 14; k++) { const a = PI + rr(-0.95, 0.95), q = line(a, rr(0.75, 1.7)); if (!q || hypot(q[0] - LAND.start[0], q[1] - LAND.start[1]) < 4) continue; const L = k < 5 ? rr(1.6, 3.2) : rr(0.5, 1.2), r = L * rr(0.03, 0.045), b = a + PI / 2 + rr(-0.6, 0.6), bend = rr(-0.25, 0.25), sd = rnd() * 50, at = (t) => { const x = q[0] + cos(b) * L * (t - 0.5) - sin(b) * bend * L * sin(PI * t), z = q[1] + sin(b) * L * (t - 0.5) + cos(b) * bend * L * sin(PI * t); return [x, landAt(x, z) + r * 0.55 + 0.05 * L * max(t - 0.7, 0), z]; };
    H.set(LMAT.wood, 0.95); const P = []; for (let j = 0; j <= 9; j++) P.push(at(j / 9)); H.tube(P, (t) => r * (1.15 - 0.55 * t) * (0.8 + 0.5 * fbm(t * 6 + sd, 1, 2, 2)) * (t > 0.99 || t < 0.01 ? 0.45 : 1), 8); if (k < 5) for (let j = 0; j < 3; j++) { const p = at(rr(0.3, 0.85)), c = b + rr(-1.2, 1.2), l = rr(0.2, 0.5); H.tube([p, [p[0] + cos(c) * l * 0.5, p[1] + l * 0.3, p[2] + sin(c) * l * 0.5], [p[0] + cos(c) * l, p[1] + l * rr(0.2, 0.7), p[2] + sin(c) * l]], (t) => r * 0.42 * (1 - 0.7 * t), 6); } }
  const N = HIQ ? 1500 : LV > 1 ? 260 : 420; for (let k = 0, n = 0; k < N * 5 && n < N; k++) { const a = PI + rr(-1.15, 1.15), d = fbm(cos(a) * 34, 3, sin(a) * 34, 3), q = d > 0.5 && line(a, 0.62 + 0.3 * fbm(cos(a) * 9, 5, sin(a) * 9, 2) + rr(-0.05, 0.05)); if (!q) continue; n++; leaf([q[0], landAt(q[0], q[1]) + rr(0.008, 0.05), q[1]], rr(0.14, 0.5), a + PI / 2 + rr(-1.1, 1.1), rr(-0.05, 0.25), rr(0.012, 0.034), 5); }
  _seed = s0;
}
// ---- what stands on it: buildings, palm trunks and ribs in one mesh (galleon vertex format), leaves as blades
// the soft shade under something standing on the ground: radius, strength
function landAO(x, z, rad, k) {
  const i0 = floor(x - IMX + LHF), j0 = floor(z - IMZ + LHF), n = Math.ceil(rad) + 1; for (let j = j0 - n; j <= j0 + n; j++) for (let i = i0 - n; i <= i0 + n; i++) { if (i < 0 || j < 0 || i >= LN || j >= LN) continue; const d = hypot(i + 0.5 - LHF + IMX - x, j + 0.5 - LHF + IMZ - z), o = i + j * LN; LAND.AO[o] *= 1 - k * sstep(rad, rad * 0.25, d); }
}
const LMAT = { stone: 0, wood: 1, brass: 2, thatch: 3, glass: 4, trunk: 5, rib: 6, plaster: 7, silver: 8, rubble: 9, mortar: 10, bark: 11 };
// trees, banana plants, ferns and ground cover, thickest in the shade of the groves
function jungle(H, leaf, sl) {
  rseed(7177); const E = LAND.edge, any = () => { do { const x = IMX + rr(-430, 430), z = IMZ + rr(-430, 430); if (landAt(x, z) > 2.5) return [x, z]; } while (true); }, [tx, , tz] = LAND.tw, Dk = (x, z) => LAND.D[floor(x - IMX + LHF) + floor(z - IMZ + LHF) * LN], q3 = LV > 1 ? 0.3 : LV ? 0.4 : 1, solid = (x, z) => { const L = LAND.gr.get(gKey(x, z)); if (L) for (const q of L) if (hypot(q[0] - x, q[2] - z) < (q.length === 4 ? q[3] : 0.3)) return true; return false; };
  const free = (x, z, d) => Dk(x, z) > d && hypot(x - LAND.hut.x, z - LAND.hut.z) > d + 3.4 && hypot(x - tx, z - tz) > d + 6.5 && hypot(x - E[0], z - E[2]) > d + 4;
  for (const [x, y, z, h, R] of LAND.trees) {
    landAO(x, z, R * 1.25, 0.5); const a = rnd() * TAU, ln = h * rr(0.02, 0.12), bz = h * rr(0.42, 0.55), at = (t) => [x + cos(a) * ln * t * t, y + h * t, z + sin(a) * ln * t * t], T = []; for (let k = 0; k <= 7; k++) T.push(at(k / 7 * 0.8)); const r0 = 0.024 * h;
    H.set(LMAT.bark, rnd()); H.tube(T, (t) => r0 * (1 - 0.72 * t + 0.9 * pow(1 - t, 9)), LV > 1 ? 6 : 9);
    const nl = 5 + rnd() * 4 | 0, lobes = [[at(0.9), R * 0.72]]; for (let q = 0; q < nl; q++) { const b = q * 2.4 + rnd(), u = rr(0.5, 0.86), r = R * rr(0.42, 0.62), d = R * rr(0.55, 0.85) * (1.25 - u * 0.6), c = at(u), p = [c[0] + cos(b) * d, c[1] + rr(-0.2, 0.5), c[2] + sin(b) * d], s = at(max(u - 0.24, 0.28)); lobes.push([p, r]); H.tube([s, [mix(s[0], p[0], 0.5), mix(s[1], p[1], 0.62), mix(s[2], p[2], 0.5)], p], (t) => r0 * 0.36 * (1 - 0.75 * t), 5); }
    const top = y + h * 0.95, area = lobes.reduce((s, l) => s + l[1] * l[1], 0), n = (LV ? 150 : 560) * h / 8, C = at(0.72);
    for (const [c, r] of lobes) for (let k = n * r * r / area | 0; k--;) {
      const b = rnd() * TAU, cy = rr(-0.55, 1), sy = sqrt(1 - cy * cy), f = pow(rnd(), 0.35), nx = cos(b) * sy, nz = sin(b) * sy, p = [c[0] + nx * r * f, c[1] + cy * r * 0.78 * f, c[2] + nz * r * f];
      let ox = p[0] - C[0], oy = (p[1] - C[1]) * 1.3, oz = p[2] - C[2]; const l = hypot(ox, oy, oz) || 1; ox = nx * 0.6 + ox / l * 0.5; oy = cy * 0.6 + oy / l * 0.5 + 0.2; oz = nz * 0.6 + oz / l * 0.5; const m = hypot(ox, oy, oz);
      const s = rr(0.55, 0.95) * (LV ? 1.55 : 1); leaf(p, s, b + rr(-1.1, 1.1), rr(-0.55, 0.7), 0.40 * s, 9, ox / m, oy / m, oz / m, clamp(0.22 + 0.5 * f * f + 0.42 * (p[1] - y - bz) / (top - y - bz), 0.16, 1));
    }
  }
  const spot = (n, tries, d, hs, slope, f, put) => { for (let t = 0, k = 0; t < tries && k < n; t++) { const a = rnd() * TAU, g = rnd(), P = g < 0.34 ? LAND.path[rnd() < 0.55 ? 3 : rnd() * 3 | 0] : rnd() < 0.75 ? LAND.trees : LAND.palms, T = P[rnd() * P.length | 0], w = g < 0.34, r = w ? 2 + rnd() * 5 : 0.5 + rnd() * 5.5, o = g < 0.76 ? null : any(), x = o ? o[0] : (w ? LX + T[0] : T[0]) + cos(a) * r, z = o ? o[1] : (w ? LZ + T[1] : T[2]) + sin(a) * r, h = landAt(x, z); if (h < hs || h > 46 || sl(x, z) > slope || !free(x, z, d) || solid(x, z) || rnd() > f(x, z) + (w ? 0.22 : 0)) continue; k++; put(x, h, z); } };
  const G = new Uint8Array(256 * 256), gi = (x, z) => floor((x - IMX) / 4 + 128) + floor((z - IMZ) / 4 + 128) * 256; for (const T of LAND.trees) for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) G[gi(T[0] + i * 4, T[2] + j * 4)] = 1; for (const T of LAND.palms) G[gi(T[0], T[2])] |= 2;
  const shade = (x, z) => G[gi(x, z)], lush = (x, z) => sstep(0.44, 0.6, fbm(x * 0.055 + 3, 9, z * 0.055, 2));
  spot(LV > 1 ? 620 : 900, 40000, 2.1, 3, 0.7, (x, z) => 0.15 + (shade(x, z) ? 0.5 : 0) + 0.4 * lush(x, z), (x, h, z) => { // bananas: a soft stem, broad torn leaves arching out of it
    const s = rr(0.7, 1.5), st = s * rr(0.7, 1.3), n = 7 + rnd() * 4 | 0; landAO(x, z, s * 1.3, 0.45); H.set(LMAT.rib, 0.7); H.tube([[x, h - 0.1, z], [x, h + st * 0.6, z], [x, h + st, z]], (t) => 0.085 * s * (1 - 0.45 * t), 6);
    for (let q = 0; q < n; q++) { const b = q * 2.4 + rr(-0.25, 0.25), u = q / n; leaf([x, h + st * (0.86 + 0.14 * u), z], s * rr(1.25, 1.75), b, mix(0.35, 1.2, u) + rr(-0.12, 0.12), s * rr(0.2, 0.27), 6, 0, 0, 0, 0.6 + 0.4 * u); }
  });
  spot(5200 * max(q3, 0.4) | 0, 60000, 1.5, 3, 0.95, (x, z) => 0.12 + (shade(x, z) ? 0.6 : 0) + 0.3 * lush(x, z), (x, h, z) => { const s = rr(0.5, 1.25), n = 9 + rnd() * 5 | 0; landAO(x, z, s * 0.9, 0.35); for (let q = 0; q < n; q++) leaf([x, h - 0.03, z], s * rr(0.75, 1.1), q * 2.4 + rr(-0.2, 0.2), mix(0.45, 1.25, q / n) + rr(-0.1, 0.1), s * rr(0.15, 0.2), 7, 0, 0, 0, 0.55 + 0.45 * q / n); });
  spot(42000 * q3 | 0, 260000, 1.25, 2.9, 0.8, (x, z) => (shade(x, z) ? 0.95 : 0.55 * lush(x, z) * lush(x, z)), (x, h, z) => { const s = rr(0.7, 1.3) / sqrt(max(q3, 0.5)), n = 4 + rnd() * 3 | 0; for (let q = 0; q < n; q++) { const b = q * 2.4 + rnd() * 0.6; leaf([x + cos(b) * 0.05, h + rr(0.05, 0.2) * s, z + sin(b) * 0.05], s * rr(0.2, 0.34), b, rr(0.05, 0.6), s * rr(0.09, 0.13), 8, 0, 0, 0, rr(0.5, 1)); } });
}
// everything built or grown of wood and stone, its triangles sorted by 40 m cell: [middle, reach, first index, how many]
function woodCells(H) {
  const I = H.i, p = H.p, n = I.length / 3, C = new Map(); for (let t = 0; t < n; t++) { const v = I[t * 3] * 5, k = floor((p[v] - IMX) / 40) * 4096 + floor((p[v + 2] - IMZ) / 40); let c = C.get(k); if (!c) C.set(k, c = []); c.push(t); }
  const out = new Uint32Array(n * 3); let o = 0; LAND.wc = []; for (const c of C.values()) { let ax = 1e9, ay = 1e9, az = 1e9, bx = -1e9, by = -1e9, bz = -1e9; const at = o; for (const t of c) for (let k = 0; k < 3; k++) { const v = I[t * 3 + k], q = v * 5; out[o++] = v; const x = p[q], y = p[q + 1], z = p[q + 2]; ax = min(ax, x); bx = max(bx, x); ay = min(ay, y); by = max(by, y); az = min(az, z); bz = max(bz, z); } LAND.wc.push([(ax + bx) / 2, (ay + by) / 2, (az + bz) / 2, hypot(bx - ax, by - ay, bz - az) / 2 + 0.5, at, o - at]); }
  return out;
}
// leaves by 20 m cell, shuffled within it, so that only cells in view are drawn and far ones with fewer, wider leaves
function leafCells(L, LS, n) {
  const W = 20, C = new Map(), s0 = _seed; rseed(99); for (let i = 0; i < n; i++) { const k = floor((L[i * 8] - LX) / W) * 4096 + floor((L[i * 8 + 2] - LZ) / W); let c = C.get(k); if (!c) C.set(k, c = []); c.push(i); }
  const u = new ArrayBuffer(n * 36), f = new Float32Array(u), b = new Int8Array(u); let o = 0; LAND.lc = [];
  for (const c of C.values()) { let lo = 1e9, hi = -1e9, x = 0, z = 0; for (let i = c.length - 1; i > 0; i--) { const j = rnd() * (i + 1) | 0, t = c[i]; c[i] = c[j]; c[j] = t; } const at = o; for (const i of c) { for (let k = 0; k < 8; k++) f[o * 9 + k] = L[i * 8 + k]; for (let k = 0; k < 4; k++) b[o * 36 + 32 + k] = LS[i * 4 + k]; lo = min(lo, L[i * 8 + 1]); hi = max(hi, L[i * 8 + 1]); x += L[i * 8]; z += L[i * 8 + 2]; o++; } LAND.lc.push([x / c.length, (lo + hi) / 2, z / c.length, hypot(15, (hi - lo) / 2 + 1), at, c.length]); }
  _seed = s0; return { leaves: f, nl: n };
}
function landMesh() {
  const H = new Hard(), [tx, ty, tz] = LAND.tw; rseed(991);
  let L = new Float32Array(8 << 18), LS = new Int8Array(4 << 18), nl = 0; // for each leaf the way its crown faces there, and how much daylight reaches it (0, 0, 0: its own way)
  const leaf = (p, len, yaw, tilt, w, kind, nx = 0, ny = 0, nz = 0, ao = 1) => { if (nl * 8 === L.length) { const a = new Float32Array(L.length * 2), b = new Int8Array(LS.length * 2); a.set(L); b.set(LS); L = a; LS = b; } const o = nl * 8, q = nl++ * 4; L[o] = p[0]; L[o + 1] = p[1]; L[o + 2] = p[2]; L[o + 3] = len; L[o + 4] = yaw; L[o + 5] = tilt; L[o + 6] = w; L[o + 7] = kind + rnd() * 0.98; LS[q] = nx * 127; LS[q + 1] = ny * 127; LS[q + 2] = nz * 127; LS[q + 3] = ao * 127; }; // kinds: 0 palm, 1 dune grass, 2 bush, 3 dead palm, 4 straw, 5 seaweed, 6 banana, 7 fern, 8 broad leaves on the ground, 9 a twig of a tree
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
  H.set(LMAT.wood); if (!HIQ) for (let k = 0; k < 4; k++) { const a = k * PI / 2 + 0.6, c = cos(a) * 2, s = sin(a) * 2; H.beam([[tx + c, ty + TWH, tz + s], [tx + c * 0.94, ty + TWH + 2.75, tz + s * 0.94]], 0.16, 0.16); H.beam([[tx + c * 0.94, ty + TWH + 2.7, tz + s * 0.94], [tx - s * 0.94, ty + TWH + 2.7, tz + c * 0.94]], 0.14, 0.16); H.beam([[tx + c * 1.18, ty + TWH + 2.66, tz + s * 1.18], [tx, ty + TWH + 3.9, tz]], 0.1, 0.13); }
  H.set(LMAT.thatch); if (!HIQ) H.lathe([[2.62, 2.5], [2.5, 2.72], [1.3, 3.42], [0.12, 4.1], [0, 4.16]], [tx, ty + TWH, tz], [0, 1, 0], 26, 0); if (!HIQ) H.lathe([[0, 3.98], [1.2, 3.3], [2.5, 2.56], [2.62, 2.5]], [tx, ty + TWH, tz], [0, 1, 0], 26);
  H.set(LMAT.wood); H.box(tx - 1.82, ty + TWH, tz + 0.98, tx - 1.18, ty + TWH + 0.55, tz + 1.62);
  // the hut: rubble walls, half a roof
  const O = H.at(LAND.hut.x, LAND.hut.y, LAND.hut.z, -LAND.hut.a, 0, 0, 1, () => {
    if (!HIQ) { for (const [x, y, z, a, b, c] of HUT) { H.set(LMAT.stone); H.box(x - a, y - b, z - c, x + a, y + b, z + c, 0.05); } H.set(LMAT.wood); H.box(2.15, 2.3, -0.75, 2.65, 2.5, 0.75); }
    for (const [x0, z0, x1, z1] of [[-0.45, -0.75, 0.45, 0.75]]) { H.box(HTAB[0] + x0, 0.7, HTAB[2] + z0, HTAB[0] + x1, 0.77, HTAB[2] + z1); for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) H.box(HTAB[0] + a * 0.36 - 0.04, 0, HTAB[2] + b * 0.64 - 0.04, HTAB[0] + a * 0.36 + 0.04, 0.7, HTAB[2] + b * 0.64 + 0.04); }
    if (!HIQ) H.beam([[-2.9, 3.6, 0], [2.7, 3.55, 0.05]], 0.14, 0.18); if (!HIQ) for (let k = 0; k < 7; k++) { const x = -2.7 + k * 0.88; if (k < 6) H.beam([[x, 2.3, -2.35], [x, 3.68, 0.02]], 0.08, 0.1); if (k !== 4 && k !== 5) H.beam([[x, 2.3, 2.35], [x, 3.68, -0.02]], 0.08, 0.1); }
    H.set(LMAT.thatch); if (!HIQ) for (const [s, x0, x1] of [[-1, -2.95, 1.5], [1, -2.95, -0.3]]) for (let k = 0; k < 5; k++) { const a = k / 5, b = (k + 1) / 5 + 0.05, P = (t, u, l) => [u, 3.78 - 1.52 * t + l, s * 2.55 * t], w = x1 - (k > 2 ? 0 : 0.3 * k); s < 0 ? H.quad(P(a, x0, 0.03), P(b, x0, 0.12), P(b, w, 0.12), P(a, w, 0.03)) : H.quad(P(a, w, 0.03), P(b, w, 0.12), P(b, x0, 0.12), P(a, x0, 0.03)); }
    H.set(LMAT.wood); H.box(-0.6, 0, 1, 1.3, 0.42, 1.65); H.set(LMAT.brass); H.lathe([[0.13, 0], [0.14, 0.3], [0.05, 0.38], [0.05, 0.42]], [-2, 0, 0.9], [0, 1, 0], 12);
  });
  if (HIQ) landRubble(H, leaf); landWrack(H, leaf);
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
  for (const [x, y, z, h, lean, a] of LAND.palms) { landAO(x, z, 1.7, 0.45);
    const at = (t) => [x + cos(a) * lean * t * t, y + h * t, z + sin(a) * lean * t * t], P = []; const NP = HIQ ? 44 : 10; for (let k = 0; k <= NP; k++) P.push(at(k / NP)); H.set(LMAT.trunk, rnd()); H.tube(P, (t) => (0.2 - 0.09 * t + 0.1 * pow(1 - t, 6)) * (!HIQ ? 1 : 1 + 0.09 * (fract(t * NP / 2 + 0.01) - 0.5) + 0.07 * (ihash(round(t * NP), 5, 1) - 0.5)), HIQ ? 12 : 9);
    if (HIQ) { const s1 = _seed, T1 = at(0.985); H.set(LMAT.wood, 0.1); for (let q = 0; q < 6; q++) { const b = q * 1.1 + rnd(), r = rr(0.1, 0.13); H.lathe([[0, -r], [r * 0.7, -r * 0.75], [r, 0], [r * 0.75, r * 0.75], [0, r * 1.05]], [T1[0] + cos(b) * 0.24, T1[1] - rr(0.12, 0.34), T1[2] + sin(b) * 0.24], [0, 1, 0], 9); } _seed = s1; } const T = at(1), nf = 15 + rnd() * 5 | 0;
    for (let f = 0; f < nf; f++) { const b = f * 2.4 + rr(-0.2, 0.2), dead = f >= nf - 2 - (h > 8 ? 1 : 0), up = dead ? rr(-1.25, -0.95) : mix(1.15, -0.35, f / nf), R = dead ? rr(2, 2.7) : rr(2.6, 3.5), cu = cos(up), su = sin(up), Z = (t) => [T[0] + cos(b) * cu * R * t, T[1] + su * R * t - (dead ? 0.35 : 1.75) * t * t, T[2] + sin(b) * cu * R * t], V = []; for (let k = 0; k <= 6; k++) V.push(Z(k / 6)); H.set(dead ? LMAT.wood : LMAT.rib, 0.4); H.tube(V, (t) => 0.032 * (1 - 0.8 * t), 4);
      for (let k = 2; k < 24; k++) { const t = k / 24, p = Z(t), len = 0.95 * sin(PI * pow(t, 0.75)) * rr(0.85, 1.1) * (dead ? 0.7 : 1) + 0.12; for (const s of [-1, 1]) if (!dead || rnd() > 0.25) leaf(p, len, b + PI / 2 + s * (PI / 2 - 0.75 * t - 0.25) + (s < 0 ? 0 : 0), -0.35 - 0.55 * t + rr(-0.12, 0.12) - (dead ? 0.35 : 0), dead ? 0.03 : 0.05, dead ? 3 : 0); } }
  }
  // bushes on the slopes, and dune grass above the beach
  const sl = (x, z) => hypot(landAt(x + 1, z) - landAt(x - 1, z), landAt(x, z + 1) - landAt(x, z - 1)) / 2; let nb = 0;
  for (let t = 0; t < 9000 && nb < (LV > 1 ? 380 : 640); t++) { const a = rnd() * TAU, r = sqrt(rnd()) * 128, nw = t & 1, x = nw ? IMX + rr(-430, 430) : LX + cos(a) * r, z = nw ? IMZ + rr(-430, 430) : LZ + sin(a) * r, h = landAt(x, z), k = floor(x - IMX + LHF) + floor(z - IMZ + LHF) * LN; if (h < 3 || sl(x, z) > 0.95 || LAND.M[k] > 0.02 || hypot(x - LAND.hut.x, z - LAND.hut.z) < 5 || hypot(x - tx, z - tz) < 8 || hypot(x - E[0], z - E[2]) < 4 || fbm(x * 0.06, 3, z * 0.06, 2) < 0.47) continue; nb++; const s = rr(0.5, 1.25); landAO(x, z, s * 1.3, 0.5); for (let q = 0; q < 64; q++) { const b = q * 2.4 + rr(-0.2, 0.2), el = 1.45 - 1.25 * sqrt(q / 64) + rr(-0.1, 0.1), k = rr(0.02, 0.16) * s; leaf([x + cos(b) * k, h - 0.12, z + sin(b) * k], s * rr(0.75, 1.15), b, el, 0.042 * s, 1); } }
  // leafy shrubs in thickets: a few stems, then leaves out to a rounded, uneven crown
  let ns = 0; for (let t = 0; t < 20000 && ns < (LV > 1 ? 330 : 720); t++) { const a = rnd() * TAU, r = sqrt(rnd()) * 126, nw = t & 1, x = nw ? IMX + rr(-430, 430) : LX + cos(a) * r, z = nw ? IMZ + rr(-430, 430) : LZ + sin(a) * r, h = landAt(x, z), s = rr(0.55, 1.35), k = floor(x - IMX + LHF) + floor(z - IMZ + LHF) * LN; if (h < 3.4 || sl(x, z) > 0.75 || LAND.D[k] < s + 1.5 || hypot(x - LAND.hut.x, z - LAND.hut.z) < s + 4 || hypot(x - tx, z - tz) < s + 7 || hypot(x - E[0], z - E[2]) < s + 5 || fbm(x * 0.045 + 7, 5, z * 0.045, 2) < 0.49) continue; ns++; landAO(x, z, s * 1.7, 0.62);
    H.set(LMAT.rib); for (let q = 0; q < 5; q++) { const b = q * 1.26 + rnd(), c = s * rr(0.35, 0.6); H.tube([[x, h - 0.1, z], [x + cos(b) * c * 0.4, h + s * 0.4, z + sin(b) * c * 0.4], [x + cos(b) * c, h + s * 0.72, z + sin(b) * c]], (t) => 0.02 * (1 - 0.6 * t) * s, 4); }
    const m = (LV > 1 ? 130 : 200) * (0.5 + 0.5 * s) | 0, w = (LV > 1 ? 0.062 : 0.05) * (0.7 + 0.3 * s); for (let q = 0; q < m; q++) { const b = rnd() * TAU, cy = rnd(), sy = sqrt(1 - cy * cy), R = s * (0.72 + 0.28 * sin(b * 3 + s * 9) * sy) * rr(0.62, 1), p = [x + cos(b) * sy * R, h + 0.06 + cy * R * 0.95, z + sin(b) * sy * R]; leaf(p, rr(0.16, 0.27) * (0.75 + 0.3 * s), b + rr(-0.9, 0.9), Math.asin(cy) * 0.8 + rr(-0.5, 0.35), w, 2); } }
  jungle(H, leaf, sl);
  for (const q of LAND.rocks) landAO(q[0], q[2], q[3] * 1.5 + 0.3, 0.5); for (const q of LAND.box) if (q[1] < 16 || q[4] > 0.5) landAO(q[0], q[2], max(q[3], q[5]) * 0.7 + 0.7, 0.25); landAO(tx, tz, 7.6, 0.6); landAO(LAND.boat[0], LAND.boat[2], 1.9, 0.55);
  for (let k = 0; k < LN * LN; k++) LAND.T2[k * 4 + 3] = LAND.half(max(LAND.AO[k], 0.12)); Q.writeTexture({ texture: LAND.tex2 }, LAND.T2, { bytesPerRow: LN * 8 }, [LN, LN]); LAND.T2 = LAND.AO = null;
  const n = H.n, u = new Uint8Array(n * 28), f = new Float32Array(u.buffer), b = new Uint8Array(H.b.buffer); for (let i = 0; i < n; i++) { const q = i * 28, s = i * 8; for (let k = 0; k < 3; k++) { f[i * 7 + k] = H.p[i * 5 + k]; u[q + 12 + k] = b[s + k]; } u[q + 15] = 127; f[i * 7 + 4] = H.p[i * 5 + 3]; f[i * 7 + 5] = H.p[i * 5 + 4]; u[q + 24] = b[s + 4]; u[q + 25] = b[s + 5]; }
  const R = new Float32Array(LAND.rocks.length * 12); LAND.rocks.forEach(([x, y, z, s], i) => { let a = rr(-1, 1), b = rr(-1, 1), c = rr(-1, 1), d = rr(-1, 1); const l = hypot(a, b, c, d); R.set([x, y, z, s, a / l, b / l, c / l, d / l, 1, rnd(), 0, 0], i * 12); });
  return { vb: u, ib: woodCells(H), ...leafCells(L, LS, nl), rocks: R };
}
// ---- drawing. This is compiled as one module with the air pass, which shares its sky, noise and light
// Ground materials, baked once: slope of the relief (xy), its height (z) and a tint (w), each one a tile that repeats
const LMS = LV > 1 ? 512 : 1024;
const W_LMAT = W_NOISE + W_FS + /*wgsl*/`
fn hq(p: vec2f, per: f32, s: f32) -> vec3f { return h33(vec3f(p - per * floor(p / per), per + s)); }
fn tn(p: vec2f, per: f32) -> f32 { let i = floor(p); let f = fract(p); let u = f * f * (3. - 2. * f); return mix(mix(hq(i, per, 0.).x, hq(i + vec2f(1., 0.), per, 0.).x, u.x), mix(hq(i + vec2f(0., 1.), per, 0.).x, hq(i + vec2f(1., 1.), per, 0.).x, u.x), u.y); }
fn tf(uv: vec2f, per: f32, n: i32) -> f32 { var a = .5; var s = 0.; var p = per; for (var i = 0; i < n; i++) { s += a * tn(uv * p + f32(i) * 7., p); p *= 2.; a *= .5; } return s / (1. - 2. * a); }
fn tw(p: vec2f, per: f32) -> vec3f { let i = floor(p); let f = fract(p); var d = vec2f(9.); var id = 0.; for (var x = -1; x <= 1; x++) { for (var y = -1; y <= 1; y++) { let o = vec2f(f32(x), f32(y)); let h = hq(i + o, per, 3.); let q = o + .1 + .8 * h.xy - f; let l = dot(q, q); if (l < d.x) { d.y = d.x; d.x = l; id = h.z; } else if (l < d.y) { d.y = l; } } } return vec3f(sqrt(d), id); }
// a mat of short blades lying every way, the later layers on top
fn grass(uv: vec2f) -> vec2f {
  var b = vec2f(.12 * tf(uv, 16., 3), .5);
  for (var k = 0; k < 4; k++) { let per = 11. + f32(k) * 3.; let p = uv * per; let i = floor(p); let f = fract(p);
    for (var x = -1; x <= 1; x++) { for (var y = -1; y <= 1; y++) { for (var q = 0; q < 3; q++) { let o = vec2f(f32(x), f32(y)); let h = hq(i + o, per, 11. + f32(k * 3 + q)); let h2 = hq(i + o, per, 41. + f32(k * 3 + q)); let a = h.z * 6.2832; let d = vec2f(cos(a), sin(a)); let r = f - o - h.xy; let u = dot(r, d) / .85; if (abs(u) > 1.) { continue; }
      let v = abs(dot(r, vec2f(-d.y, d.x)) + (h2.x - .5) * .5 * u * u); let w = .062 * (1. - u * u * .85); if (v < w) { let z = .22 + .13 * f32(k) + .28 * h2.y + .16 * u - .20 * (v / w) * (v / w); if (z > b.x) { b = vec2f(z, h2.z); } } } } } }
  return b;
}
fn sand(uv: vec2f) -> vec2f { let w = tf(uv, 3., 4) - .5; let v = tf(uv + .37, 2., 3); let s = sin(6.2832 * (uv.y * 11. + uv.x * 2. + w * 2.6)); let rp = 1. - pow(abs(s * .5 + .5), .7); return vec2f(.35 + rp * .26 * ss(.35, .62, v) + .18 * tf(uv + .1, 24., 4) + .11 * tn(uv * 256., 256.), tn(uv * 128., 128.)); }
fn rock(uv: vec2f) -> vec2f {
  let q = uv + .13 * (vec2f(tf(uv, 3., 5), tf(uv + .5, 3., 5)) - .5); let f = tf(q, 3., 9); let r1 = 1. - abs(2. * tf(q + 1.7, 5., 7) - 1.); let r2 = 1. - abs(2. * tf(q.yx + .3, 11., 5) - 1.);
  let c1 = min(abs(tf(q + 4.1, 4., 6) * 2. - 1.) * 9., 1.); let c2 = min(abs(tf(q.yx + 2.3, 9., 5) * 2. - 1.) * 8., 1.); let A = tw(q * 7. + .8 * f, 7.);
  return vec2f(sat1(f * .62 + (r1 * r1 - .4) * .34 + (r2 * r2 - .4) * .13 + (A.z - .5) * .10 + .12) * mix(.55, 1., c1) * mix(.80, 1., c2), tf(uv + 3.3, 5., 6));
}
fn sat1(x: f32) -> f32 { return clamp(x, 0., 1.); }
fn dirt(uv: vec2f) -> vec2f {
  let wq = uv + .022 * (vec2f(tf(uv, 16., 3), tf(uv + .5, 16., 3)) - .5); var h = .12 + .52 * tf(uv, 5., 8); var t = .12 + .22 * tf(uv + .3, 9., 4); for (var k = 0; k < 3; k++) { let per = array<f32, 3>(19., 37., 71.)[k]; let c = tw(wq * per + 3. * f32(k), per); let rad = .16 + .26 * fract(c.z * 7.3); if (c.z > array<f32, 3>(.80, .62, .5)[k] && c.x < rad) { let z = .30 + sqrt(1. - c.x * c.x / (rad * rad)) * array<f32, 3>(.34, .24, .17)[k] * (.6 + .4 * fract(c.z * 19.)); if (z > h) { h = z; t = .52 + .48 * fract(c.z * 31.); } } } return vec2f(h, t);
}
override LAY: u32 = 0u;
fn hh(uv: vec2f) -> vec2f { switch LAY { case 0u: { return grass(uv); } case 1u: { return sand(uv); } case 2u: { return rock(uv); } default: { return dirt(uv); } } }
@fragment fn fs(@builtin(position) fc: vec4f) -> @location(0) vec4f { let e = 1. / ${LMS}.; let uv = fc.xy * e; let h = hh(uv); let k = array<f32, 4>(.020, .040, .050, .030)[LAY]; let s = vec2f(hh(uv + vec2f(e, 0.)).x - hh(uv - vec2f(e, 0.)).x, hh(uv + vec2f(0., e)).x - hh(uv - vec2f(0., e)).x) * .5 / e * k; return vec4f(clamp(s, vec2f(-1.), vec2f(1.)) * .5 + .5, h); }
`;
const W_LAND = /*wgsl*/`
struct LU { m: mat4x4f, a: vec4f, b: vec4f, c: vec4f, d: vec4f, e: vec4f }; // shadow view; a: lamp 0..1, beam bearing, seconds since it was lit, the island is near; b: lamp position, how dark it is
@group(1) @binding(0) var tL: texture_2d<f32>;
@group(1) @binding(1) var tLS: texture_depth_2d;
@group(1) @binding(2) var<uniform> l: LU;
@group(1) @binding(3) var tLN: texture_2d<f32>; // slope along x and z, path, openness
@group(1) @binding(4) var tLM: texture_2d_array<f32>;
@group(1) @binding(5) var sA: sampler;
fn mt(uv: vec2f, k: i32, dx: vec2f, dy: vec2f) -> vec4f { let v = textureSampleGrad(tLM, sA, uv, k, dx, dy); return vec4f(v.xy * 2. - 1., v.zw); }
fn mac(p: vec2f) -> f32 { return sat((textureSampleLevel(tD, sR, p, 0.).w - .5) * 1.9 + .5); } // slow, soft variation
fn lN(p: vec2f) -> vec4f { return textureSampleLevel(tLN, sC, (p - LC) / ${LN}. + .5, 0.); }
const LC = vec2f(${IMX}., ${IMZ}.);
fn lin(p: vec2f) -> bool { return max(abs(p.x - LC.x), abs(p.y - LC.y)) < ${LIN - 4}.; }
fn lh0(p: vec2f) -> f32 { let s = textureSampleLevel(tL, sC, (p - LC) / ${LN}. + .5, 0.); return s.x + s.y; }
fn lhB(p: vec2f) -> f32 { // cubic B-spline
  let u = p - LC + ${LHF}. - .5; let i = floor(u); let f = u - i; let g = 1. - f; let w0 = g * g * g / 6.; let w1 = (4. - 6. * f * f + 3. * f * f * f) / 6.; let w3 = f * f * f / 6.; let w2 = 1. - w0 - w1 - w3;
  let s0 = w0 + w1; let s1 = w2 + w3; let a = (i - .5 + w1 / s0) / ${LN}.; let b = (i + 1.5 + w3 / s1) / ${LN}.;
  let v = (textureSampleLevel(tL, sC, a, 0.) * s0.x + textureSampleLevel(tL, sC, vec2f(b.x, a.y), 0.) * s1.x) * s0.y + (textureSampleLevel(tL, sC, vec2f(a.x, b.y), 0.) * s0.x + textureSampleLevel(tL, sC, b, 0.) * s1.x) * s1.y; return v.x + v.y;
}
// sun or moon reaching a point: past the mountain itself (worked out per vertex), and past what stands on it
fn lmt(p: vec3f) -> f32 { let s = g.sa.xyz; if (s.y < .01) { return 0.; } var k = 1.; var t = 1.2; for (var i = 0; i < 15; i++) { let q = p + s * t; k = min(k, .5 + (q.y - lh0(q.xz)) * 9. / t); if (k < 0. || q.y > 76.) { break; } t *= 1.42; } return sat(k); }
fn lsh(p: vec3f) -> f32 {
  let c = l.m * vec4f(p, 1.); let u = vec2f(c.x * .5 + .5, .5 - c.y * .5); if (any(abs(u - .5) > vec2f(.495)) || c.z > 1.) { return 1.; }
  var a = 0.; for (var i = 0; i < 4; i++) { a += textureSampleCompareLevel(tLS, sS, u + (vec2f(f32(i & 1), f32(i >> 1)) - .5) * 1.7 / 2048., c.z - .0012); } return mix(1., a * .25, ss(.495, .44, max(abs(u.x - .5), abs(u.y - .5))));
}
fn litL(al: vec3f, n: vec3f, p: vec3f, sh: f32, ao: f32, tr: f32, gl: f32) -> vec3f {
  let s = g.sa.xyz; let v = normalize(g.cam.xyz - p); let ks = vec3f(3.1, 2.5, 1.8) * g.sn.rgb; let nl = dot(n, s);
  var c = al * (ks * (max(nl, 0.) + tr * max(-nl, 0.)) * sh + (vec3f(.43, .54, .70) * g.dn.rgb * (.62 + .38 * n.y) + ks * vec3f(.125, .110, .070) * (.75 - .25 * n.y)) * ao + vec3f(.25, .3, .42) * g.sa.w * (.5 + .5 * n.y));
  c += ks * sh * gl * pow(max(dot(n, normalize(s + v)), 0.), 40.);
  let q = p - g.cam.xyz; let d = length(q); let co = ss(.86, .975, dot(q / max(d, .01), g.fwd.xyz)); c += al * vec3f(1., .93, .8) * g.mis.w * (.30 * co + .02) * (max(dot(n, v), 0.) * .85 + .15) / (1. + d * d * .035);
  let b = l.b.xyz - p; let bd = length(b); c += al * vec3f(1., .62, .26) * l.a.x * l.b.w * 5. * (max(dot(n, b / bd), 0.) * .8 + .2) / (1. + bd * bd * .06);
  return c;
}
fn haze(c: vec3f, p: vec3f) -> vec3f { let q = p - g.cam.xyz; let d = length(q); return mix(c, dome(normalize(vec3f(q.x, .02 * d, q.z))) * vec3f(.86, .93, 1.), 1. - exp(-d * (1. + 2.2 * g.sn.w) / 7800. - d * g.wx.y / 5200.)); }
fn grassK(p: vec3f, ny: f32, path: f32) -> f32 { return ss(2.3, 4.4, p.y + (mac(p.xz / 47.) - .5) * 2.2) * ss(.70, .86, ny + (mac(p.xz / 29. + .3) - .5) * .16) * (1. - ss(.25, .62, path + (mac(p.xz / 1.9) - .5) * .7 * ss(.02, .2, path))); }
fn grassC(p: vec2f) -> vec3f { let v = mac(p / 97.); let w = mac(p.yx / 31. + .4); let u = mac(p / 7.3); return mix(mix(vec3f(.046, .070, .017), vec3f(.112, .114, .030), v), vec3f(.225, .180, .078), ss(.30, .95, w) * .55) * (.72 + .56 * u); }
// rain standing in the hollows of flat ground, 0 to 1: higher ground dries out, sand drains
fn puddle(p: vec3f, ny: f32, micro: f32) -> f32 {
  if (g.wg.y < .01 || ny < .975 || p.y < 1.7) { return 0.; }
  let c = (lh0(p.xz + vec2f(1.6, 0.)) + lh0(p.xz - vec2f(1.6, 0.)) + lh0(p.xz + vec2f(0., 1.6)) + lh0(p.xz - vec2f(0., 1.6))) * .25 - lh0(p.xz);
  let hi = mac(p.xz / 9.7 + .17) * .62 + mac(p.zx / 3.1 + .53) * .28 + micro * .22 - clamp(c * 5., -.3, .3) + ss(.995, .975, ny) * .35 + ss(5.4, 2.2, p.y) * .24; let lv = .14 + .40 * g.wg.y;
  return ss(-.012, .030, lv - hi) * ss(0., .08, g.wg.y);
}
struct RK { al: vec3f, gr: vec3f, h: f32 };
// layered, cracked rock seen along whichever axes it faces
fn rockM(p: vec3f, n: vec3f, dx: vec3f, dy: vec3f, t: f32) -> RK {
  var w = abs(n); w = w * w * w * w; w = max(w / (w.x + w.y + w.z) - .12, vec3f(0.)); w /= w.x + w.y + w.z; var a = vec4f(0.); var gr = vec3f(0.); let nr = ss(34., 7., t); let fr = .25 + .45 * ss(12., 70., t);
  for (var k = 0; k < 3; k++) { let s = array<f32, 3>(1. / 5.7, 1. / 1.45, 1. / 23.)[k]; let m = array<f32, 3>(.62 * (1. - fr), .38 * nr, .62 * fr)[k]; if (m < .01) { continue; }
    if (w.x > 0.) { let v = mt(p.zy * s, 2, dx.zy * s, dy.zy * s) * w.x * m; a += v; gr += vec3f(0., v.y, v.x); }
    if (w.y > 0.) { let v = mt(p.xz * s + .37, 2, dx.xz * s, dy.xz * s) * w.y * m; a += v; gr += vec3f(v.x, 0., v.y); }
    if (w.z > 0.) { let v = mt(p.xy * s + .71, 2, dx.xy * s, dy.xy * s) * w.z * m; a += v; gr += vec3f(v.x, v.y, 0.); } }
  let q = 1. / (.62 + .38 * nr); a *= q; let big = mac(vec2f(p.x + p.z, p.y * 1.7) / 41.); let ly = mac(vec2f((p.x - p.z) / 210., p.y / 13. + big * .25)); let ly2 = mac(vec2f((p.x + p.z) / 90. + .5, p.y / 3.7 + big * .4));
  var al = mix(vec3f(.112, .104, .096), vec3f(.275, .252, .216), sat(ly * .55 + ly2 * .30 + (a.w - .5) * .5)); al = mix(al, vec3f(.27, .185, .115), ss(.62, .95, big) * .45) * (.22 + 1.45 * a.z);
  al = mix(al, vec3f(.33, .33, .27) * (.6 + .6 * a.z), ss(.60, .82, a.w + (big - .5) * .3) * .35); // lichen
  al = mix(al, vec3f(.062, .076, .028) * (.45 + 1.1 * a.z), ss(.45, .9, n.y) * ss(.50, .80, mac(p.xz / 9.) * .55 + mac(p.xz / 1.7) * .35 + (.5 - a.z) * .7 + .08) * .7 * ss(2., 6., p.y)); al = mix(al, vec3f(.040, .044, .034) * (.6 + .8 * a.z), ss(2.3, .6, p.y + (big - .5) * 1.6)); return RK(al, gr, a.z);
}
struct LTO { @builtin(position) cp: vec4f, @location(0) wp: vec3f, @location(1) sm: f32 };
// the ground: 32 m blocks at three densities, each with a skirt so that no gap can open between two of them
@vertex fn vsLT(@builtin(vertex_index) vi: u32, @builtin(instance_index) ii: u32) -> LTO {
  let n = i32(64u >> (vi >> 16u)); let id = i32(vi & 65535u); let r = vec2i(id % (n + 3), id / (n + 3)) - 1; let c = clamp(r, vec2i(0), vec2i(n)); let xz = LC - ${LHF}. + (vec2f(f32(ii % ${LN / 32}u), f32(ii / ${LN / 32}u)) + vec2f(c) / f32(n)) * 32.;
  var o: LTO; let y = lhB(xz); o.wp = vec3f(xz.x, y, xz.y); o.sm = lmt(o.wp + vec3f(0., .25, 0.)); if (any(c != r)) { o.wp.y -= 1.5; } o.cp = g.vp * vec4f(o.wp, 1.); return o;
}
@fragment fn fsLT(i: LTO) -> @location(0) vec4f {
  let p = i.wp; let dx = dpdx(p); let dy = dpdy(p); let t = distance(p, g.cam.xyz); let H = lN(p.xz); let n0 = normalize(vec3f(-H.x, 1., -H.y)); let ny = n0.y;
  let m1 = mac(p.xz / 23.); let m2 = mac(p.xz / 5.1 + .2); let near = ss(60., 10., t);
  var w = vec4f(0.); w.x = grassK(p, ny, H.z); w.z = ss(.82, .64, ny + (m1 - .5) * .16) * ss(.1, 1.2, p.y + 1.); let rest = (1. - w.x) * (1. - w.z); let up = max(ss(2.4, 4.6, p.y + (m1 - .5) * 1.5), ss(1.5, 3.2, p.y) * H.z); w.y = rest * (1. - up); w.w = rest * up; w.x *= 1. - w.z;
  // each material pushes through where it stands proud: gravel between blades, sand in the cracks
  var hs = vec4f(.5); var G: vec4f; var S: vec4f; var D: vec4f; var R: RK; let ga = p.xz / 1.7; let gb = vec2f(p.x * .8 - p.z * .6, p.x * .6 + p.z * .8) / 5.3;
  if (w.x > .02) { G = mt(ga, 0, dx.xz / 1.7, dy.xz / 1.7); let q = mt(gb, 0, vec2f(dx.x * .8 - dx.z * .6, dx.x * .6 + dx.z * .8) / 5.3, vec2f(dy.x * .8 - dy.z * .6, dy.x * .6 + dy.z * .8) / 5.3); G = mix(q, G, .35 + .45 * near); hs.x = G.z; }
  if (w.y > .02) { S = mt(p.xz / 2.9, 1, dx.xz / 2.9, dy.xz / 2.9) * .6 + mt(gb * .57, 1, dx.xz / 9.3, dy.xz / 9.3) * .4; hs.y = S.z; }
  if (w.w > .02) { D = mt(p.xz / 2.1, 3, dx.xz / 2.1, dy.xz / 2.1); if (!LOW) { D = mix(D, mt(gb * .9, 3, dx.xz / 5.9, dy.xz / 5.9), .35); } hs.w = D.z; }
  if (w.z > .02) { R = rockM(p, n0, dx, dy, t); hs.z = R.h; }
  let e = w + (hs - .5) * .55 * ss4(w); let mx = max(max(e.x, e.y), max(e.z, e.w)) - .22; w = max(e - mx, vec4f(0.)) * step(vec4f(.02), w); w /= w.x + w.y + w.z + w.w;
  var al = vec3f(0.); var gr = vec3f(0.); var cv = 0.; var gl = .02; var tr = 0.;
  if (w.x > 0.) { let c = grassC(p.xz); al += w.x * mix(c, vec3f(.155, .135, .055), (G.w - .5) * .35 * ss(.4, .9, m2)) * (.30 + 1.55 * G.z); gr += w.x * vec3f(G.x, 0., G.y) * .55; cv += w.x * (.45 + .75 * G.z); tr += w.x * .25; }
  if (w.y > 0.) { let wt = ss(.75, .12, p.y + .18 * sin(g.cam.w * .55 + m1 * 6.) + (m2 - .5) * .3); al += w.y * mix(vec3f(.37, .300, .205), vec3f(.48, .405, .295), m1 * .6 + S.w * .4) * (.62 + .66 * S.z) * mix(1., .40, wt); gr += w.y * vec3f(S.x, 0., S.y) * mix(.62, .15, wt); cv += w.y * (.75 + .4 * S.z); gl += w.y * wt * .7;
    if (p.y < 1.1) { let sw = .30 + .20 * sin(g.cam.w * .55 + m1 * 6.) + (m2 - .5) * .22; let lc = S.z * .5 + mac(p.xz / 1.3) * .5; let fo = ss(.10, .0, abs(p.y - sw)) * ss(.40, .62, lc) + ss(.03, .0, abs(p.y - sw - .015)) * .8; al = mix(al, vec3f(.62, .64, .63), sat(fo) * .75 * w.y * near); // the foam a wave leaves as it runs back
      al *= 1. - .30 * w.y * ss(.045, .0, abs(p.y - .80 - (m2 - .5) * .22)) * ss(.35, .6, S.z); // the last tide's line
    }
    if (${HIQ} && t < 13.) { for (var q = 0; q < 2; q++) { let z = select(2.3, 5.9, q > 0); let g0 = p.xz * z + f32(q) * 7.7; let id = floor(g0); let h1 = ha(vec3f(id, 3.)); let h2 = ha(vec3f(id, 5.)); if (h1 > .05 + .30 * ss(.55, .1, abs(p.y - .85))) { continue; } // shells
      let an = h2 * 6.283; let q0 = fract(g0) - .3 - .4 * vec2f(h2, fract(h2 * 9.3)); let v = vec2f(q0.x * cos(an) + q0.y * sin(an), q0.y * cos(an) - q0.x * sin(an)) / (.09 + .10 * fract(h2 * 5.1)); let fa = abs(atan2(v.y, v.x + 1.)); let ex = select(length(v + vec2f(1., 0.)) / 1.75 + ss(.62, .78, fa), length(vec2f(v.x, v.y * 2.2)), fract(h2 * 13.) > .6); let m = ss(1., .84, ex) * ss(13., 6., t); al = mix(al * (1. - .4 * ss(1.4, 1., ex) * (1. - m) * ss(13., 6., t)), mix(vec3f(.62, .57, .49), vec3f(.50, .32, .25), step(.55, fract(h2 * 7.))) * (.65 + .4 * (.5 + .5 * cos(fa * 26.))), m * w.y); } } }
  if (w.w > 0.) { al += w.w * mix(mix(mix(vec3f(.125, .088, .055), vec3f(.205, .152, .098), m2), mix(vec3f(.300, .225, .140), vec3f(.420, .330, .215), m2), ss(.15, .7, H.z)), mix(vec3f(.125, .110, .092), vec3f(.235, .212, .178), ss(.55, 1., D.w)), ss(.44, .54, D.w)) * (.45 + 1.1 * D.z); gr += w.w * vec3f(D.x, 0., D.y) * .8; cv += w.w * (.5 + .75 * D.z); }
  if (w.z > 0.) { al += w.z * R.al; gr += w.z * R.gr * 1.05; cv += w.z * (.42 + .95 * R.h); gl += w.z * .05; }
  al *= 1. - .34 * g.wg.x * (1. - w.z * .4); gl += .12 * g.wg.x; var n = normalize(n0 - gr * mix(.8, 1.05, near)); let sh = i.sm * lsh(p + n0 * .08); let pu = puddle(p, ny, dot(w, hs)); if (pu < .01) { return fin(haze(litL(al, n, p, sh, H.w * min(cv, 1.1), tr, gl), p)); }
  // still water a finger deep: mud beneath it, the sky in it, rings where drops land
  var rp = vec2f(0.); if (g.wx.y > .02 && t < 22.) { for (var q = 0; q < ${LV > 1 ? 1 : 3}; q++) { let z = p.xz * (3.1 + f32(q) * 1.3) + f32(q) * 5.3; let id = floor(z); let T = g.cam.w * 1.7 + ha(vec3f(id, 9.)) * 7.; let a = fract(T); let e = floor(T) % 512.; let v = fract(z) - .3 - .4 * vec2f(ha(vec3f(id, e)), ha(vec3f(id.yx, e + 3.))); let r = length(v); if (ha(vec3f(id, e + 7.)) < g.wx.y * 1.1) { rp += v / max(r, .01) * sin((r - a * .30) * 70.) * ss(.07, .0, abs(r - a * .30)) * (1. - a) * .26; } } rp *= ss(22., 8., t); }
  rp += (vec2f(vn2(p.xz * 6. + g.cam.w * vec2f(.9, .5)), vn2(p.zx * 6. - g.cam.w * .7)) - .5) * .05 * g.wv.x; let wn = normalize(vec3f(rp.x, 1., rp.y)); let V = normalize(p - g.cam.xyz); var Rf = reflect(V, wn); Rf.y = max(Rf.y, .02); Rf = normalize(Rf); let F = .02 + .98 * pow(1. - sat(-dot(V, wn)), 5.);
  var rf = dome(Rf); rf = mix(rf, vec3f(1.15, 1.05, .95) * g.dn.rgb, (1. - g.sn.w) * ss(.44, .68, fb2(Rf.xz * (2000. / (Rf.y + .06)) / 2900. + 3.7 + g.cam.w * vec2f(.0014, .0007), 3)) * .5 * ss(0., .2, Rf.y)); rf += vec3f(1., .82, .55) * g.sn.rgb * pow(max(dot(Rf, g.sa.xyz), 0.), 500.) * 22. * sh;
  var hid = 0.; for (var q = 0; q < 5; q++) { let u = p + Rf * array<f32, 5>(4., 10., 24., 55., 120.)[q]; hid = max(hid, ss(-.4, .6, lh0(u.xz) - u.y)); } rf = mix(rf, vec3f(.075, .085, .050) * (g.dn.rgb + g.sn.rgb), hid * .85); // the hill stands in it too
  n = normalize(mix(n, n0, pu)); let b = litL(al * mix(1., .52, pu), n, p, sh, H.w * mix(min(cv, 1.1), .9, pu), tr * (1. - pu), gl * (1. - pu)); return fin(haze(mix(b, b * (1. - F) + rf * F, pu), p));
}
fn ss4(x: vec4f) -> vec4f { let t = clamp(x * 5., vec4f(0.), vec4f(1.)); return t; }
// ---- things in the mesh
fn sway(p: vec3f, up: f32) -> vec3f { let t = g.cam.w; let w = .35 + 1.5 * g.wv.x; let k = up * up * .0022 * w; return vec3f(.8, 0., .4) * k * (1. + .8 * sin(t * 1.1 + p.x * .05 + p.z * .07)) + vec3f(.3, .0, -.5) * k * sin(t * 1.9 + p.x * .21); }
struct LO { @builtin(position) cp: vec4f, @location(0) wp: vec3f, @location(1) n: vec3f, @location(2) uv: vec2f, @location(3) @interpolate(flat) m: vec2f, @location(4) sm: f32 };
@vertex fn vsLM(@location(0) p0: vec3f, @location(1) n: vec4f, @location(2) uv: vec2f, @location(3) m: vec4u) -> LO { var o: LO; var p = p0; if (m.x == 5u || m.x == 6u || m.x == 11u) { p += sway(p, max(p.y - lh0(p.xz), 0.)); } o.wp = p; o.n = n.xyz; o.uv = uv; o.m = vec2f(f32(m.x), f32(m.y) / 255.); o.sm = lmt(p + vec3f(0., .1, 0.)); o.cp = g.vp * vec4f(p, 1.); return o; }
@vertex fn vsLMs(@location(0) p0: vec3f, @location(1) n: vec4f, @location(2) uv: vec2f, @location(3) m: vec4u) -> @builtin(position) vec4f { var p = p0; if (m.x == 5u || m.x == 6u || m.x == 11u) { p += sway(p, max(p.y - lh0(p.xz), 0.)); } return l.m * vec4f(p, 1.); }
@fragment fn fsLM(i: LO, @builtin(front_facing) ff: bool) -> @location(0) vec4f {
  let p = i.wp; let ddx = dpdx(p); let ddy = dpdy(p); let k = i32(i.m.x + .5); let r = i.m.y; let t = distance(p, g.cam.xyz); let near = ss(60., 4., t); var n = normalize(i.n); if (dot(n, g.cam.xyz - p) < 0.) { n = -n; } var al = vec3f(.4); var gl = .03; var tr = 0.; let q = p * 7.; let c = vn3(q); let c2 = vn3(p * 1.6 + 3.);
  if (k == 0) { // rubble masonry: courses of uneven stones with mortar between
    let T = p - vec3f(l.b.x, 0., l.b.z); let a = select(select(p.x, p.z, abs(n.x) > abs(n.z)), atan2(T.z, T.x) * select(4.4, .55, length(T.xz) < 1.), length(T.xz) < 7.); var u = vec2f(a, p.y); if (abs(n.y) > .7) { u = p.xz * 1.1; }
    if (${HIQ}) { // stones of all sizes, fitted together
      let U = u / vec2f(.50, .31); let I = floor(U); let F = fract(U); var d1 = 9.; var d2 = 9.; var id = 0.; for (var a0 = -1; a0 <= 1; a0++) { for (var b0 = -1; b0 <= 1; b0++) { let o = vec2f(f32(a0), f32(b0)); let j = vec2f(ha(vec3f(I + o, 2.)), ha(vec3f(I + o, 7.))); let q = abs(o + .12 + .76 * j - F); let e = pow(q.x * q.x * q.x + q.y * q.y * q.y, .3333); if (e < d1) { d2 = d1; d1 = e; id = ha(vec3f(I + o, 4.)); } else if (e < d2) { d2 = e; } } }
      let ed = (d2 - d1) * .30; let mo = ss(.010, .060, ed + (c - .5) * .035); let R = rockM(p + id * 5., n, ddx, ddy, t * .4); al = mix(vec3f(.155, .137, .112), vec3f(.355, .325, .270), fract(id * 7.3)) * mix(vec3f(1.), vec3f(1.12, .95, .78), fract(id * 3.1)) * (.5 + .95 * R.h) * (.75 + .5 * c2);
      al = mix(al, vec3f(.36, .36, .29) * (.6 + .6 * R.h), ss(.62, .74, vn3(p * 6.5) * .6 + c2 * .4) * .5); al = mix(vec3f(.070, .058, .043) * (.6 + .8 * c), al, mo); al = mix(al, vec3f(.075, .100, .035), ss(.45, .75, c2 + .25 * n.y) * ss(7., 0., p.y - lh0(p.xz)) * .6); n = normalize(n - R.gr * .9 * near * mo - vec3f(0., (1. - mo) * -.3, 0.)); }
    else { let row = floor(u.y / .34 + .10 * vn2(vec2f(u.x * .7, 2.))); let w = .52 + .3 * ha(vec3f(row, 1., 2.)); let x = u.x / w + ha(vec3f(row, 5., 1.)) * 7.; let f = vec2f(fract(x), fract(u.y / .34 + .10 * vn2(vec2f(u.x * .7, 2.)))); let id = ha(vec3f(floor(x), row, 4.)); let ed = min(min(f.x, 1. - f.x) * w, min(f.y, 1. - f.y) * .34); let mo = ss(.012, .045, ed + (c - .5) * .03);
    al = mix(vec3f(.155, .135, .105), mix(vec3f(.17, .150, .122), vec3f(.36, .325, .265), id) * (.55 + .8 * c) * (.75 + .5 * vn3(p * 19.)), mo) * (.75 + .45 * c2); al = mix(al, vec3f(.085, .105, .040), ss(.42, .75, c2) * ss(9., 0., p.y - lh0(p.xz)) * .55); let R = rockM(p + id * 3., n, ddx, ddy, t * .4); al *= .55 + .9 * R.h; n = normalize(n - R.gr * .75 * near - near * (1. - mo) * vec3f(0., -.25, 0.)); al *= mix(1., mix(.42, 1., mo), near); }
  } else if (k == 1) { // timber bleached grey by sun and salt: open grain, long splits, soft dark rot, moss where it stays wet
    let gv = vec2f(i.uv.x * 2.2, i.uv.y * 34. + r * 60.); let g1 = vn2(gv); let g2 = vn2(vec2f(i.uv.x * 5., i.uv.y * 120. + r * 31.)); let sp = ss(.72, .84, vn2(vec2f(i.uv.x * .9 + r * 7., i.uv.y * 26.))); let rt = ss(.50, .74, c2 * .7 + vn3(p * 5.) * .3);
    al = mix(vec3f(.105, .088, .070), vec3f(.315, .290, .250), g1 * .5 + g2 * .25 + r * .25) * (.8 + .4 * c2); al = mix(al, vec3f(.060, .044, .030), rt * .75); al = mix(al, vec3f(.070, .090, .030), ss(.55, .75, c) * ss(.2, .8, n.y) * rt * .7); al *= 1. - .75 * sp * near; n = normalize(n + (g1 - .5 + (g2 - .5) * .6 - sp * .5) * .55 * near * normalize(cross(n, vec3f(.31, .9, .17)))); }
  else if (k == 9 || k == 10) { // one stone of a wall; and what is packed behind them
    let R = rockM(p + r * 9., n, ddx, ddy, t * .35); al = mix(vec3f(.155, .137, .112), vec3f(.355, .325, .270), fract(r * 7.3)) * mix(vec3f(1.), vec3f(1.12, .95, .78), fract(r * 3.1)) * (.5 + .95 * R.h) * (.75 + .5 * c2); if (k == 10) { al = vec3f(.115, .095, .070) * (.5 + .9 * c); }
    al = mix(al, vec3f(.36, .36, .29) * (.6 + .6 * R.h), ss(.62, .74, vn3(p * 6.5) * .6 + c2 * .4) * .5); al = mix(al, vec3f(.075, .100, .035), ss(.45, .75, c2 + .25 * n.y) * ss(7., 0., p.y - lh0(p.xz)) * .6); n = normalize(n - R.gr * .9 * near); }
  else if (k == 2) { al = mix(vec3f(.34, .22, .08), vec3f(.16, .24, .17), ss(.45, .75, c2)); gl = 1.2; }
  else if (k == 3) { let g1 = vn3(vec3f(p.x * 14., p.y * 9., p.z * 14.)); al = mix(vec3f(.20, .155, .085), vec3f(.46, .37, .21), g1) * (.7 + .5 * c2); n = normalize(n + (vec3f(g1, c, vn3(q * 2.)) - .5) * .7);
    if (${HIQ}) { let wv = i.uv.x + .05 * vn2(i.uv * vec2f(9., 6.)); let s1 = vn2(vec2f(wv * 62., i.uv.y * 2.3)); let s2 = vn2(vec2f(wv * 170. + 5., i.uv.y * 4.)); al = mix(vec3f(.115, .090, .055), vec3f(.400, .335, .215), sat(s1 * .6 + s2 * .55 - .1)) * (.65 + .6 * c2); al = mix(al, vec3f(.085, .095, .040), ss(.58, .78, c2 * .6 + c * .4) * .55); n = normalize(i.n + (vec3f(s1, s2, vn2(vec2f(wv * 62. + 7., i.uv.y * 2.3))) - .5) * .55 * near); } }
  else if (k == 4) { al = vec3f(.16, .18, .17); gl = 1.6; }
  else if (k == 8) { al = mix(vec3f(.42, .41, .385), vec3f(.085, .072, .066), ss(.40, .68, c2 * .3 + vn3(p * 31.) * .4 + (1. - n.y) * .25)); gl = 1.8; }
  else if (k == 5) { // palm bark: a scar where every frond has been, fibres between, pale lichen, darker towards the foot
    let b = fract(i.uv.x * 5.2 + c * .3); let fb = vn2(vec2f(i.uv.x * 3., i.uv.y * 90.)); al = mix(vec3f(.115, .088, .064), vec3f(.325, .280, .225), ss(.0, .35, b) * (.55 + .45 * fb)) * (.75 + .5 * c); al = mix(al, vec3f(.34, .35, .29), ss(.60, .72, vn3(p * 4.1) * .7 + c * .3) * .55); al *= mix(.62, 1., ss(.0, 1.6, p.y - lh0(p.xz))); n = normalize(n + (vec3f(fb, b, vn2(vec2f(i.uv.x * 3. + 9., i.uv.y * 90.))) - .5) * .5 * near); }
  else if (k == 6) { al = mix(vec3f(.22, .26, .07), mix(vec3f(.20, .22, .075), vec3f(.16, .105, .055), ss(.45, .7, vn2(vec2f(i.uv.x * 5., i.uv.y * 40.)) * .6 + c * .4)), step(.6, r)); tr = .2; }
  else if (k == 11) { let fu = vn2(vec2f(i.uv.x * 2.1, i.uv.y * 26. + r * 40.)); let f2 = vn2(vec2f(i.uv.x * 7., i.uv.y * 80.)); al = mix(vec3f(.060, .048, .036), vec3f(.235, .205, .165), fu * .65 + f2 * .35) * (.75 + .5 * c2); al = mix(al, vec3f(.30, .31, .25), ss(.62, .74, vn3(p * 3.7) * .7 + c * .3) * .5); al = mix(al, vec3f(.055, .080, .022), ss(.45, .75, c2) * ss(3., 0., p.y - lh0(p.xz)) * .6); n = normalize(n + (vec3f(fu, f2, vn2(vec2f(i.uv.x * 2.1 + 9., i.uv.y * 26.))) - .5) * .7 * near); }
  var o = litL(al, n, p, i.sm * lsh(p + n * .06), .85, tr, gl); if (k == 4) { o += vec3f(1., .60, .22) * l.a.x * (9. + 4. * sin(g.cam.w * 11.) * vn2(vec2f(g.cam.w * 3., 1.))); } return fin(haze(o, p));
}
// stones, and the two pages' finds
@vertex fn vsLR(@location(0) p: vec3f, @location(1) n: vec4f, @location(2) a: vec4f, @location(3) q: vec4f, @location(4) c: vec4f) -> LO { var o: LO; let f = p + 2. * cross(q.xyz, cross(q.xyz, p) + q.w * p); let m = n.xyz + 2. * cross(q.xyz, cross(q.xyz, n.xyz) + q.w * n.xyz); o.wp = a.xyz + f * a.w; o.n = m; o.m = c.xy; o.sm = lmt(o.wp + vec3f(0., .3, 0.)); o.cp = g.vp * vec4f(o.wp, 1.); return o; }
@vertex fn vsLRs(@location(0) p: vec3f, @location(1) n: vec4f, @location(2) a: vec4f, @location(3) q: vec4f, @location(4) c: vec4f) -> @builtin(position) vec4f { return l.m * vec4f(a.xyz + (p + 2. * cross(q.xyz, cross(q.xyz, p) + q.w * p)) * a.w, 1.); }
@fragment fn fsLR(i: LO) -> @location(0) vec4f { let p = i.wp; let dx = dpdx(p); let dy = dpdy(p); let n = normalize(i.n); let sh = i.sm * lsh(p + n * .1); if (i.m.x > 5.) { return fin(litL(mix(vec3f(.62, .40, .13), vec3f(.36, .30, .16), vn3(p * 2.3)), n, p, sh, 1., 0., 2.5)); }
  let R = rockM(p + i.m.y * 7., n, dx, dy, distance(p, g.cam.xyz) * .7); return fin(haze(litL(R.al * (.85 + .4 * i.m.y), normalize(n - R.gr * 1.1), p, sh, (.35 + .65 * sat(n.y * .7 + .6)) * (.5 + .8 * R.h), 0., .05), p)); }
// ---- crabs on the beach (more.js), legs stepping as in vsSwim
fn crabP(l0: vec3f, a: vec4f, b: vec4f, c: vec4f, n: vec3f) -> array<vec3f, 2> {
  let T = vec3f(sin(b.x) * cos(b.y), sin(b.y), -cos(b.x) * cos(b.y)); let S0 = normalize(cross(vec3f(0., 1., 0.), T)); let U0 = cross(T, S0); let S = S0 * cos(b.z) + U0 * sin(b.z); let U = U0 * cos(b.z) - S0 * sin(b.z);
  var l = l0; let ax = abs(l.x); let g1 = ss(.17, .44, ax) * step(l.z, .2); let q = a.w + step(0., l.x) * 3.1 + floor((l.z + .3) * 9.) * 2.2; l.y += max(sin(q), 0.) * .09 * g1 * c.z; l.x += cos(q) * .05 * g1 * c.z; l *= b.w;
  return array<vec3f, 2>(a.xyz + S * l.x + U * l.y + T * l.z, S * n.x + U * n.y + T * n.z);
}
@vertex fn vsLC(@location(0) p: vec3f, @location(1) n: vec4f, @location(2) a: vec4f, @location(3) b: vec4f, @location(4) c: vec4f) -> BO { var o: BO; let q = crabP(p, a, b, c, n.xyz); o.wp = q[0]; o.n = q[1]; o.c = p; o.s = vec3f(c.x, 0., lmt(q[0] + vec3f(0., .1, 0.))); o.cp = g.vp * vec4f(o.wp, 1.); return o; }
@vertex fn vsLCs(@location(0) p: vec3f, @location(1) n: vec4f, @location(2) a: vec4f, @location(3) b: vec4f, @location(4) c: vec4f) -> @builtin(position) vec4f { return l.m * vec4f(crabP(p, a, b, c, n.xyz)[0], 1.); }
@fragment fn fsLC(i: BO) -> @location(0) vec4f {
  let p = i.c; let n = normalize(i.n); let v = vn3(p * 26. + i.s.x * 40.); let w = vn3(p * 90.); var al = mix(vec3f(.42, .31, .17), vec3f(.36, .12, .045), ss(.35, .7, i.s.x)); al = mix(al, vec3f(.13, .10, .055), ss(.45, .8, v) * .7 * ss(-.02, .03, p.y)); al = mix(vec3f(.62, .52, .38), al, ss(-.05, .02, p.y)) * (.75 + .5 * w); al = mix(al, vec3f(.60, .50, .38), ss(.30, .36, p.z) * .6);
  let e = ss(.018, .013, distance(vec3f(abs(p.x), p.yz), vec3f(.055, .086, .17))); al = mix(al, vec3f(.008), e); return fin(haze(litL(al, n, i.wp, i.s.z * lsh(i.wp + n * .01), .45 + .55 * sat(p.y * 6. + .6), .1, .35 + 2. * e), i.wp)); // damp shell, black bead eyes
}
// ---- leaves (from a buffer) and grass (placed by the shader around the eye)
struct BO { @builtin(position) cp: vec4f, @location(0) wp: vec3f, @location(1) n: vec3f, @location(2) c: vec3f, @location(3) s: vec3f, @location(4) u: vec4f };
fn blade(vi: u32, p0: vec3f, len: f32, yaw: f32, tilt: f32, wd: f32, droop: f32, w0: f32) -> array<vec3f, 2> {
  return bladeT(f32(vi >> 1u) / 4., f32(vi & 1u) * 2. - 1., p0, len, yaw, tilt, wd, droop, w0);
}
fn bladeT(t: f32, s: f32, p0: vec3f, len: f32, yaw: f32, tilt: f32, wd: f32, droop: f32, w0: f32) -> array<vec3f, 2> {
  let d = vec3f(cos(yaw) * cos(tilt), sin(tilt), sin(yaw) * cos(tilt)); let sd = vec3f(-sin(yaw), 0., cos(yaw)); let w = wd * (1. - t * t) * (w0 + (1. - w0) * min(t * 4., 1.));
  let p = p0 + d * len * t - vec3f(0., droop * len * t * t, 0.); let tg = d - vec3f(0., 2. * droop * t, 0.); return array<vec3f, 2>(p + sd * s * w, normalize(cross(sd, tg) + sd * s * .35));
}
// far cells are drawn with fewer leaves (landLeaves): the rest grow to fill in
fn leafW(d: f32) -> f32 { return clamp(sqrt(d / ${LV > 1 ? 18 : LV ? 22 : 50}.), 1., 3.6); }
// plants with leaves of their own outline: a strip the width of the leaf, cut to shape in fsLF
fn frond(vi: u32, p0: vec3f, len: f32, yaw: f32, tilt: f32, wd: f32, droop: f32, fold: f32) -> array<vec3f, 2> {
  let t = f32(vi >> 1u) / 4.; let s = f32(vi & 1u) * 2. - 1.; let d = vec3f(cos(yaw) * cos(tilt), sin(tilt), sin(yaw) * cos(tilt)); let sd = vec3f(-sin(yaw), 0., cos(yaw)); let p = p0 + d * len * t - vec3f(0., droop * len * t * t, 0.); let tg = normalize(d - vec3f(0., 2. * droop * t, 0.)); let n = cross(sd, tg);
  return array<vec3f, 2>(p + (sd * s + n * fold) * wd, normalize(n + sd * s * .3));
}
@vertex fn vsLF(@builtin(vertex_index) v0: u32, @location(0) a: vec4f, @location(1) b: vec4f, @location(2) c: vec4f) -> BO {
  let vi = select(v0, ((v0 - 16u) >> 1u) * 4u + (v0 & 1u), v0 >= 16u); // from 16: three rows instead of five, for leaves far off
  var o: BO; let kd = i32(b.w); if (kd < 6) { return vsLB(vi, a, b); } let r = fract(b.w); let d = distance(a.xyz, g.cam.xyz); let tree = kd == 9; var up = 0.; if (tree) { up = max(a.y - lh0(a.xz), 0.); } let w = leafW(d);
  let fl = sin(g.cam.w * (2.2 + r * 2.) + r * 40.) * (.03 + .13 * g.wv.x); let q = frond(vi, a.xyz + sway(a.xyz, up), a.w * mix(1., w, .6), b.x + fl, b.y + fl * .7, b.z * w, array<f32, 4>(.62, .60, .25, .22)[kd - 6], select(0., .22, kd == 6));
  let t = f32(vi >> 1u) / 4.; o.wp = q[0]; o.n = select(q[1], normalize(c.xyz + q[1] * select(-.35, .35, dot(q[1], c.xyz) > 0.)), dot(c.xyz, c.xyz) > .1); o.u = vec4f(t, f32(vi & 1u) * 2. - 1., b.w, d);
  if (kd == 6) { o.c = mix(vec3f(.095, .165, .024), vec3f(.200, .245, .045), r); } else if (kd == 7) { o.c = mix(vec3f(.060, .120, .018), vec3f(.150, .195, .034), r) * (.6 + .6 * t); } else if (kd == 8) { o.c = mix(vec3f(.030, .088, .024), vec3f(.085, .150, .034), r * r); } else { let sp = mac(a.xz / 31.); o.c = mix(mix(vec3f(.040, .078, .016), vec3f(.105, .135, .026), sp), vec3f(.150, .170, .034), r * r * .7); }
  o.s = vec3f(select(.75, .55, tree), c.w, lmt(a.xyz + vec3f(0., .2, 0.))); o.cp = g.vp * vec4f(o.wp, 1.); return o;
}
@vertex fn vsLFs(@builtin(vertex_index) vi: u32, @location(0) a: vec4f, @location(1) b: vec4f, @location(2) c: vec4f) -> @builtin(position) vec4f { let kd = i32(b.w); if (kd < 6) { return vsLBs(vi, a, b); } var up = 0.; if (kd == 9) { up = max(a.y - lh0(a.xz), 0.); } let w = leafW(distance(a.xyz, g.cam.xyz)); let q = frond((vi >> 1u) * 4u + (vi & 1u), a.xyz + sway(a.xyz, up), a.w * mix(1., w, .6), b.x, b.y, b.z * w * array<f32, 4>(.8, .6, .8, .72)[kd - 6] * (1. - .8 * pow(abs(f32(vi >> 1u) - 1.), 3.)), array<f32, 4>(.62, .60, .25, .22)[kd - 6], 0.); return l.m * vec4f(q[0], 1.); }
// leaflets in pairs along a rib: n of them, swept forward by k, each b as wide as its gap; below 0 is leaf
fn pinnae(t: f32, s: f32, n: f32, k: f32, b: f32, len: f32) -> f32 { let x = abs(s); let y = (t - x * k) * n + select(0., .5, s > 0.); let f = abs(fract(y) - .5) * 2.; let e = x / max(len, .02); return f - b * sqrt(max(1. - e * e, 0.)) * ss(-.02, .10, e) - step(1., 0.) + ss(.98, 1.02, e); }
@fragment fn fsLF(i: BO) -> @location(0) vec4f {
  let kd = i32(i.u.z); let t = i.u.x; let s = i.u.y; let x = abs(s); var al = i.c; var n = normalize(i.n); var gl = .06; let fwt = fwidth(t); let fws = fwidth(s); let near = ss(26., 6., i.u.w);
  if (kd >= 6) {
    var m = -1.; let r = fract(i.u.z); let rib = ss(.055 + fws, .02, x);
    if (kd == 6) { let ed = pow(sin(3.1416 * min(t * .90 + .075, 1.)), .55); let id = floor(t * 17. + x * 1.6 + r * 9.); let h = ha(vec3f(id, floor(s + 1.), floor(r * 50.))); let g0 = abs(fract(t * 17. + x * 1.6 + r * 9.) - .5) * 2.; m = max(x - ed, select(-1., g0 * -1. + .86 + .5 * (1. - x), h > .55)); if (h > .55) { m = max(x - ed, (g0 - .86 + (1. - x) * -.25) * step(.3 + .4 * fract(h * 7.), x)); }
      al *= .86 + .22 * sin((t * 17. + x * 1.6) * 25.) * near * .5 + .12; al = mix(al, vec3f(.34, .36, .12), rib * .8); al = mix(al, vec3f(.30, .20, .07), ss(ed - .16, ed, x) * .55 * step(.4, r)); al = mix(al, al * vec3f(1.5, 1.05, .5), ss(.8, 1., r)); gl = .22; }
    else if (kd == 7) { let len = sin(3.1416 * pow(clamp(t * .93 + .06, 0., 1.), .62)); m = min(pinnae(t, s, 19., .12, .82, len), x - .035); al = mix(al, vec3f(.13, .11, .04), ss(.05, .02, x) * .6); }
    else if (kd == 8) { let ed = pow(max(1. - pow(abs(t * 1.9 - .72), 2.2) * .72, 0.), .7) * ss(0., .12, t) * ss(1., .86, t); m = x - ed; al = mix(al, al * 1.9, max(rib, ss(.16, .02, abs(fract((t - x * .32) * 6.) - .5)) * .45) * near * .6); gl = .16; }
    else { let len = .98 * sin(3.1416 * clamp(t * .80 + .16, 0., 1.)); m = min(pinnae(t, s, 6., .24, .90, len), x - .02); let id = ha(vec3f(floor((t - x * .24) * 6. + select(0., .5, s > 0.)), floor(s + 1.), floor(r * 90.))); al *= .72 + .56 * id; gl = .10; }
    if (m > .10 * ss(12., 40., i.u.w) + .22 * ss(40., 110., i.u.w)) { discard; }
  }
  let bent = kd == 9; if (!bent && dot(n, g.cam.xyz - i.wp) < 0.) { n = -n; } al *= 1. - .15 * g.wg.x; gl += .12 * g.wg.x;
  return fin(haze(litL(al, n, i.wp, i.s.z * lsh(i.wp + vec3f(0., .05, 0.)), i.s.y, i.s.x, gl), i.wp));
}
fn vsLB(vi: u32, a: vec4f, b: vec4f) -> BO {
  var o: BO; let kd = i32(b.w); let k = kd != 0 && kd != 3; let bu = kd == 2; let r = fract(b.w); let d = distance(a.xyz, g.cam.xyz); let up = max(a.y - lh0(a.xz), 0.); let fl = sin(g.cam.w * (3. + r * 2.) + r * 40.) * (.05 + .16 * g.wv.x); let q = blade(vi, a.xyz + sway(a.xyz, select(up, 0., k)), a.w, b.x + fl, b.y + fl * .6, max(b.z, d * .0011), select(.55, .15, k), select(.5, select(.1, .25, bu), k));
  o.wp = q[0]; o.n = q[1]; o.c = select(mix(vec3f(.075, .145, .026), vec3f(.20, .24, .055), r), mix(vec3f(.055, .098, .030), vec3f(.15, .17, .055), r), k); let tp = f32(vi >> 1u) / 4.; if (bu) { o.c = mix(vec3f(.032, .072, .018), vec3f(.105, .145, .034), r * r) * (.8 + .4 * mac(a.xz / 19.)); } else if (kd == 3) { o.c = mix(vec3f(.165, .115, .062), vec3f(.330, .255, .150), r); } else if (kd == 4) { o.c = mix(vec3f(.215, .165, .090), vec3f(.450, .370, .225), r); } else if (kd == 5) { o.c = mix(vec3f(.028, .024, .012), vec3f(.105, .070, .026), r * r); } else if (k) { o.c *= .55 + .75 * tp; } else { o.c = mix(o.c, vec3f(.29, .26, .07), ss(.86, 1., r) * ss(.3, 1., tp)); }
  if (bu) { let sp = fract(mac(a.xz / 71.) * 3.7); if (sp < .33) { o.c = o.c * vec3f(1.25, 1.02, 1.3) + vec3f(.018, .020, .016); } else if (sp > .7) { o.c *= vec3f(.75, .92, .8); } o.c = mix(o.c, vec3f(.24, .17, .06), ss(.95, 1., r) * .8); } o.s = vec3f(select(.75, .5, k), select(1., select(.55 + .45 * r, .28 + .72 * ss(.05, .9, up), bu), k), lmt(a.xyz + vec3f(0., .2, 0.))); o.cp = g.vp * vec4f(o.wp, 1.); return o;
}
fn vsLBs(vi: u32, a: vec4f, b: vec4f) -> vec4f { let k = b.w >= 1. && i32(b.w) != 3; let up = max(a.y - lh0(a.xz), 0.); let q = blade((vi >> 1u) * 4u + (vi & 1u), a.xyz + sway(a.xyz, select(up, 0., k)), a.w, b.x, b.y, b.z * 1.5, select(.55, .15, k), .5); return l.m * vec4f(q[0], 1.); }
// two rings, both pushed ahead of the eye: fine blades underfoot, broader tufts beyond, thinned with the detail setting
const GNA = ${LV > 1 ? 96 : LV ? 104 : 176}u; const GSA = ${LV > 1 ? '.235' : LV ? '.23' : '.15'};
const GNB = ${LV > 1 ? 100 : LV ? 112 : 196}u; const GSB = ${LV > 1 ? '.60' : LV ? '.58' : '.42'};
@vertex fn vsLG(@builtin(vertex_index) v0: u32, @builtin(instance_index) i0: u32) -> BO {
  var o: BO; let far = i0 >= 1048576u; let GN = select(GNA, GNB, far); let S = select(GSA, GSB, far); let ii = ((i0 & 1048575u) * 7919u) % (GN * GN); let bl = v0 / 8u; let vi = clamp(v0 % 8u, 1u, 6u) - 1u; let R = f32(GN) * S * .5; let fw = normalize(g.fwd.xz + vec2f(1e-4, 0.));
  let c = floor((g.cam.xz + fw * R * .72) / S) + vec2f(f32(ii % GN), f32(ii / GN)) - f32(GN / 2u); let r = vec4f(ha(vec3f(c, 1.)), ha(vec3f(c, 2.)), ha(vec3f(c, 3.)), ha(vec3f(c, 4.))); let bf = f32(bl); let xz = (c + r.xy + .5 * vec2f(sin(bf * 2.1 + r.x * 9.), cos(bf * 2.1 + r.x * 9.))) * S; let to = xz - g.cam.xz; let d = length(to); let E = R * 1.33; let Ea = f32(GNA) * GSA * .5 * 1.33;
  o.cp = vec4f(0., 0., 2., 1.); if (d > E || dot(to, fw) < -1.5 || !lin(xz) || (far && d < Ea * .5)) { return o; }
  let h = lhB(xz); if (h < 1.8) { return o; } let H = lN(xz); let ny = 1. / length(vec3f(H.x, 1., H.y)); let p = vec3f(xz.x, h, xz.y); let k = grassK(p, ny, H.z); if (k < .12 + .55 * r.z || distance(xz, l.b.xz) < 5.3) { return o; }
  let pu = puddle(p, ny, .5); if (pu > .5 && r.w > .22) { return o; } let tall = mac(xz / 13. + .1); let fade = ss(E, E * .72, d) * select(1., ss(Ea * .5, Ea * .85, d), far); let len = (.15 + .46 * tall * tall + .15 * r.w) * select(1., 1.25, far) * (.65 + .55 * fract(bf * .618 + r.z)) * fade * (.6 + .4 * k); let gu = mac(xz / 26. - vec2f(.8, .4) * g.cam.w * .045); let wi = (.5 + 1.2 * g.wv.x) * (gu * gu * 1.1 + .16 * sin(g.cam.w * 3.7 + r.x * 9. + xz.x)); 
  let bro = f32(fract(mac(xz / 37.) * 5. + r.w * .5) > .72); // some patches are a broader, shorter herb
  let ti = f32(vi >> 1u) * .5; let q = bladeT(ti, f32(vi & 1u) * 2. - 1., p - vec3f(0., .03, 0.), len * (1. - .35 * bro), r.z * 6.283 + bf * 2.3, 1.36 - .62 * fract(r.w + bf * .37) - .35 * bro, max((select(.0065, .013, far) + .005 * r.x) * (1. + 1.5 * bro), d * .0010), .38, .8); let t = ti; let dry = ss(.80, 1., fract(r.y * 7. + bf * .21));
  o.wp = q[0] + vec3f(.8, 0., .4) * wi * len * t * t; o.n = normalize(mix(q[1], vec3f(-H.x, 1., -H.y), .72)); o.c = mix(grassC(xz) * mix(.55, 2.3, t) * (.8 + .4 * r.w), vec3f(.26, .21, .095) * (.5 + .7 * t), dry * .6); o.s = vec3f(.6, mix(.38, 1., t) * min(H.w, 1.), lmt(p + vec3f(0., .25, 0.))); o.cp = g.vp * vec4f(o.wp, 1.); return o;
}
@fragment fn fsLB(i: BO) -> @location(0) vec4f { var n = normalize(i.n); if (dot(n, g.cam.xyz - i.wp) < 0.) { n = -n; } return fin(haze(litL(i.c, n, i.wp, i.s.z * lsh(i.wp + vec3f(0., .05, 0.)), i.s.y, i.s.x, .06), i.wp)); }
// ---- the lamp: its glare, two beams turning after dark, and the lights that answer it out over the wreck
struct GO2 { @builtin(position) cp: vec4f, @location(0) uv: vec2f, @location(1) @interpolate(flat) c: vec4f };
@vertex fn vsLL(@builtin(vertex_index) vi: u32, @builtin(instance_index) ii: u32) -> GO2 {
  var o: GO2; o.cp = vec4f(0., 0., 2., 1.); let u = vec2f(f32(vi & 1u), f32(vi >> 1u)) * 2. - 1.; let L = l.b.xyz; let on = l.a.x; o.uv = u; let dk = l.b.w;
  if (ii == 0u) { if (on <= 0.) { return o; } let d = distance(L, g.cam.xyz); let r = max(.9 + 1.5 * dk, d * (.006 + .012 * dk)); o.cp = g.vp * vec4f(L + (g.right.xyz * u.x + g.up.xyz * u.y) * r + normalize(g.cam.xyz - L) * .45, 1.); o.c = vec4f(vec3f(1., .66, .30) * on * (.25 + 2.2 * dk), 0.); return o; }
  if (ii < 3u) { if (on * dk < .02) { return o; } let a = l.a.y + f32(ii) * 3.14159; let ax = vec3f(cos(a), -.012, sin(a)); let t = u.y * .5 + .5; let c = L + ax * (t * 420. + .6); let sd = normalize(cross(ax, g.cam.xyz - c)); o.uv = vec2f(u.x * (.35 + t * 24.), t); o.cp = g.vp * vec4f(c + sd * u.x * (.35 + t * 24.), 1.); o.c = vec4f(vec3f(1., .74, .42) * on * dk * (.16 + .5 * g.sn.w), 1.); return o; }
  if (ii < 31u) { let k = f32(ii - 3u); let t = l.a.z - 5. - k * .62; if (l.a.z < 0. || t < 0.) { return o; } let q = k * 2.4; let R = 26. * sqrt(k + 1.); let P = vec3f(61. + cos(q) * R * .55, .6 + .5 * sin(g.cam.w * .7 + k), sin(q) * R * 1.5); let d = distance(P, g.cam.xyz); let f = ss(0., 1.5, t) * ss(75., 62., l.a.z) * (.8 + .2 * sin(g.cam.w * 2. + k * 5.)); o.cp = g.vp * vec4f(P + (g.right.xyz * u.x + g.up.xyz * u.y) * d * .0085, 1.); o.c = vec4f(vec3f(1., .72, .36) * 2.2 * f, 0.); return o; }
  return o;
}
@vertex fn vsLK(@builtin(vertex_index) vi: u32, @location(0) a: vec4f, @location(1) b: vec4f) -> GO2 { var o: GO2; o.cp = vec4f(0., 0., 2., 1.); let u = vec2f(f32(vi & 1u), f32(vi >> 1u)) * 2. - 1.; o.uv = u; if (a.w <= 0.) { return o; } let d = distance(a.xyz, g.cam.xyz); o.cp = g.vp * vec4f(a.xyz + (g.right.xyz * u.x + g.up.xyz * u.y) * max(.28, d * .010), 1.); o.c = vec4f(vec3f(1., .82, .42) * (.25 + .75 * pow(.5 + .5 * sin(g.cam.w * 2.2 + b.x * 9.), 6.)) * (.5 + .9 * g.wx.z), 2.); return o; }
@fragment fn fsLL(i: GO2) -> @location(0) vec4f { let r = dot(i.uv, i.uv);
  if (i.c.w > 1.5) { let s = max(0., 1. - abs(i.uv.x) * 18.) * (1. - abs(i.uv.y)) + max(0., 1. - abs(i.uv.y) * 18.) * (1. - abs(i.uv.x)); return vec4f(i.c.rgb * (s * .9 + exp(-r * 30.) * 1.6) * ss(1., .6, r), 0.); }
  if (i.c.w > .5) { let x = i.uv.x / (.35 + i.uv.y * 24.); return vec4f(i.c.rgb * pow(max(1. - x * x, 0.), 2.) * pow(1. - i.uv.y, 1.6), 0.); } return vec4f(i.c.rgb * (exp(-r * 26.) * 5. + exp(-r * 5.) * .35) * ss(1., .6, r), 0.); }
// ---- rain: every streak is a drop with a place in the world, wrapped round the eye in three boxes (12, 36 and 108 m), so that
// hills, trees and walls hide what is behind them. l.c: how far the rain has fallen, l.d: its speed past the eye, l.e: the hut
fn roofed(p: vec3f) -> bool {
  let a = p - l.b.xyz; if (dot(a.xz, a.xz) < 6.6 && a.y < 1.6) { return true; }
  let q = p - l.e.xyz; let c = cos(l.e.w); let s = sin(l.e.w); let u = q.x * c + q.z * s; let v = q.z * c - q.x * s;
  return u > -2.95 && u < select(-.3, 1.5, v < 0.) && abs(v) < 2.6 && q.y < 3.78 - .6 * abs(v);
}
fn h3(n: f32, k: f32) -> vec3f { let q = vec3f(fract(n * .1371) * 91.7, floor(n / 97.) * .37, k); return vec3f(ha(q + 1.3), ha(q + 5.9), ha(q + 11.7)); }
struct RNO { @builtin(position) cp: vec4f, @location(0) uv: vec2f, @location(1) @interpolate(flat) c: vec4f, @location(2) @interpolate(flat) k: f32 };
@vertex fn vsRN(@builtin(vertex_index) vi: u32, @builtin(instance_index) ii: u32) -> RNO {
  var o: RNO; o.cp = vec4f(0., 0., 2., 1.); let u = vec2f(f32(vi & 1u), f32(vi >> 1u)) * 2. - 1.; let y = array<i32, 5>(0, 1, 1, 2, 2)[ii % 5u]; let W = array<f32, 3>(12., 36., 108.)[y]; let h = h3(f32(ii), 2.);
  let p = (fract((h * W + l.c.xyz - g.cam.xyz) / W) - .5) * W; let d = length(p); let P = g.cam.xyz + p; let fz = dot(p, g.fwd.xyz); if (fz < .25 || d > W * .5) { return o; }
  if (l.a.w > .5 && roofed(P)) { return o; }
  let e = l.d.xyz * (.017 + .010 * fract(h.y * 31.7)) * (1. + .5 * f32(y)); let sd = normalize(cross(e, p)); let px = fz * g.up.w * 2. / g.res.y; let w0 = array<f32, 3>(.0012, .0026, .0060)[y]; let w = max(w0, px * .75);
  o.uv = u; o.cp = g.vp * vec4f(P + e * (u.y * .5) + sd * (u.x * w), 1.); let rd = p / d;
  let tc = ss(.86, .975, dot(rd, g.fwd.xyz)) * g.mis.w * .5 / (1. + d * d * .05); // the torch picks them out at night
  o.c = vec4f(dome(normalize(vec3f(rd.x, .45, rd.z))) * 1.35 + vec3f(1., .93, .8) * tc + vec3f(1.6, 1.35, 1.) * g.sn.rgb * (.12 + 1.6 * pow(max(dot(rd, g.sa.xyz), 0.), 8.)), array<f32, 3>(.46, .46, .42)[y] * min(w0 / w * 2.2, 1.) * ss(W * .5, W * .36, d) * ss(.25, 1.1, fz)); o.k = 0.; return o;
}
// where drops land: a small crown of spray on the ground, a widening ring on the sea
@vertex fn vsRS(@builtin(vertex_index) vi: u32, @builtin(instance_index) ii: u32) -> RNO {
  var o: RNO; o.cp = vec4f(0., 0., 2., 1.); let u = vec2f(f32(vi & 1u), f32(vi >> 1u)) * 2. - 1.; let n = f32(ii); let T = g.cam.w * 2.6 + ha(vec3f(n * .37, 3., 1.)) * 9.; let a = fract(T); let h = h3(n, floor(T) % 4096.); let W = 22.;
  let q = (fract((h.xy * W - g.cam.xz) / W) - .5) * W; let d = length(q); if (d > W * .5) { return o; } let xz = g.cam.xz + q; var y = 0.; var wet = true; shoal = l.a.w > .5;
  if (shoal && lin(xz)) { y = lhB(xz); wet = false; } if (wet || y < 1.4) { let s = sea(xz, 12); if (wet || s > y) { y = s; wet = true; } } if (!wet) { let H = lN(xz); if (puddle(vec3f(xz.x, y, xz.y), 1. / length(vec3f(H.x, 1., H.y)), .5) > .5) { wet = true; y += .004; } } let P = vec3f(xz.x, y, xz.y); if (dot(P - g.cam.xyz, g.fwd.xyz) < .2 || (l.a.w > .5 && roofed(P + vec3f(0., .2, 0.)))) { return o; }
  o.uv = u; let f = ss(W * .5, W * .3, d); let li = dome(vec3f(0., 1., 0.)) * 1.5 + vec3f(1., .93, .8) * g.mis.w * .3 / (1. + d * d * .05);
  if (wet) { let r = .03 + .11 * a; o.cp = g.vp * vec4f(P + vec3f(u.x * r, .015, u.y * r), 1.); o.c = vec4f(li, (1. - a) * .50 * f); o.k = 1.; return o; }
  let b = min(a * 3.2, 1.); let r = (.014 + .030 * b) * (.7 + .6 * h.z); o.cp = g.vp * vec4f(P + g.right.xyz * (u.x * r) + vec3f(0., (u.y * .5 + .5) * r * 1.5 + .004, 0.), 1.); o.c = vec4f(li, (1. - b) * .55 * f); o.k = 2. + b; return o;
}
@fragment fn fsRN(i: RNO) -> @location(0) vec4f {
  var a = i.c.a; let u = i.uv;
  if (i.k < .5) { a *= (1. - u.x * u.x) * ss(1., .35, abs(u.y)); } else if (i.k < 1.5) { let r = length(u); a *= ss(.30, .06, abs(r - .72)); }
  else { let b = i.k - 2.; let y = u.y * .5 + .5; let x = abs(u.x); a *= ss(.20, .05, abs(x - (.25 + .6 * y * (.4 + b)))) * ss(1., .5, y) + ss(.16, .03, length(vec2f(x - .55, (y - .75) * .8))) * .8; }
  let c = fin(i.c.rgb); return vec4f(c.rgb * a, a);
}
`;
const log2i = (x) => round(Math.log2(x));
const RAIN = [LV > 1 ? 6000 : LV ? 18000 : 36000, LV > 1 ? 350 : LV ? 900 : 2200], RNF = [0, 0, 0, 0]; // drops, splashes; how far the rain has fallen, and when that was
const LUB = new Float32Array(36), LT = { on: 0, t: -1, k: 0, told: 0 }; let ldr = null;
function landGpu() {
  const LM = log2i(LMS) + 1, tm = device.createTexture({ size: [LMS, LMS, 4], format: 'rgba8unorm', mipLevelCount: LM, usage: TU.RENDER_ATTACHMENT | TU.TEXTURE_BINDING }), sA = device.createSampler({ addressModeU: 'repeat', addressModeV: 'repeat', magFilter: 'linear', minFilter: 'linear', mipmapFilter: 'linear', maxAnisotropy: LV > 1 ? 4 : 12 });
  { const m = mod(W_LMAT), e = device.createCommandEncoder(); for (let k = 0; k < 4; k++) { const V = (i) => tm.createView({ dimension: '2d', baseArrayLayer: k, arrayLayerCount: 1, baseMipLevel: i, mipLevelCount: 1 }), p = device.createRenderPipeline({ layout: 'auto', vertex: { module: m, entryPoint: 'vs' }, fragment: { module: m, entryPoint: 'fs', constants: { LAY: k }, targets: [{ format: 'rgba8unorm' }] } }); for (let i = 0; i < LM; i++) { const r = e.beginRenderPass({ colorAttachments: [colorAtt(V(i), true)] }); r.setPipeline(i ? pMip8 : p); if (i) r.setBindGroup(0, blitBG(V(i - 1))); r.draw(3); r.end(); } } Q.submit([e.finish()]); }
  // the ground's index lists (64, 32 and 16 cells across) and the blocks that reach out of the water
  const ix = [], at = []; for (let l = 0; l < 3; l++) { const n = 64 >> l, w = n + 3; at.push(ix.length); for (let j = 0; j < w - 1; j++) for (let i = 0; i < w - 1; i++) { const a = i + j * w; ix.push(a, a + w, a + 1, a + 1, a + w, a + w + 1); } } at.push(ix.length);
  for (let j = 0; j < LN / 32; j++) for (let i = 0; i < LN / 32; i++) { let lo = 1e9, hi = -1e9; for (let v = 0; v <= 16; v++) for (let u = 0; u <= 16; u++) { const x = IMX - LHF + i * 32 + u * 2, z = IMZ - LHF + j * 32 + v * 2; if (!inLand(x, z)) continue; const h = landAt(x, z); lo = min(lo, h); hi = max(hi, h); } if (hi > -2.5) LAND.blk.push([IMX - LHF + i * 32 + 16, (lo + hi) / 2, IMZ - LHF + j * 32 + 16, hypot(23, (hi - lo) / 2 + 2), i + j * LN / 32]); }
  LAND.ord = new Int32Array(LAND.blk.length); LAND.dst = new Float32Array(LAND.blk.length);
  const G = landMesh(), b = device.createBindGroupLayout({ entries: [{ binding: 0, visibility: SS.VERTEX | SS.FRAGMENT, texture: {} }, { binding: 1, visibility: SS.FRAGMENT, texture: { sampleType: 'depth' } }, { binding: 2, visibility: SS.VERTEX | SS.FRAGMENT, buffer: {} }, { binding: 3, visibility: SS.VERTEX | SS.FRAGMENT, texture: {} }, { binding: 4, visibility: SS.FRAGMENT, texture: { viewDimension: '2d-array' } }, { binding: 5, visibility: SS.FRAGMENT, sampler: {} }] });
  const u = device.createBuffer({ size: 144, usage: BU.UNIFORM | BU.COPY_DST }), T = tex(2048, 2048, DEPTH, TU.RENDER_ATTACHMENT | TU.TEXTURE_BINDING), D = tex(1, 1, DEPTH, TU.RENDER_ATTACHMENT | TU.TEXTURE_BINDING), bg = (t) => device.createBindGroup({ layout: b, entries: [{ binding: 0, resource: LAND.tex.createView() }, { binding: 1, resource: t.createView() }, { binding: 2, resource: { buffer: u } }, { binding: 3, resource: LAND.tex2.createView() }, { binding: 4, resource: tm.createView() }, { binding: 5, resource: sA }] });
  const m = mod(W_AIR + W_LAND), L = device.createPipelineLayout({ bindGroupLayouts: [bgl0, b] }), P = (v, f, bufs, o = {}) => device.createRenderPipeline({ layout: L, vertex: { module: m, entryPoint: v, buffers: bufs }, fragment: f ? { module: m, entryPoint: f, targets: [{ format: HDR, blend: o.blend }] } : undefined, primitive: { topology: o.strip ? 'triangle-strip' : 'triangle-list' }, depthStencil: f ? { format: DEPTH, depthWriteEnabled: !o.blend, depthCompare: 'greater' } : { format: DEPTH, depthWriteEnabled: true, depthCompare: 'less', depthBias: 2, depthBiasSlopeScale: 2 }, multisample: { count: f ? AA : 1 } });
  const add = { color: { srcFactor: 'one', dstFactor: 'one' }, alpha: { srcFactor: 'one', dstFactor: 'one' } }, over = { color: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha' }, alpha: { srcFactor: 'zero', dstFactor: 'one' } }, hard = { arrayStride: 28, attributes: [A(0, 0, 'float32x3'), A(1, 12, 'snorm8x4'), A(2, 16, 'float32x2'), A(3, 24, 'uint8x4')] };
  const lfb = { arrayStride: 36, stepMode: 'instance', attributes: [A(0, 0, 'float32x4'), A(1, 16, 'float32x4'), A(2, 32, 'snorm8x4')] };
  ldr = { u, bg: bg(T), bg0: bg(D), pass: { colorAttachments: [], depthStencilAttachment: { view: T.createView(), depthClearValue: 1, depthLoadOp: 'clear', depthStoreOp: 'store' } },
    ix: buf(new Uint32Array(ix), BU.INDEX), at, ground: P('vsLT', 'fsLT', []), air: P('vs', 'fs', [], { strip: true }), hard: P('vsLM', 'fsLM', [hard]), hardS: P('vsLMs', null, [hard]), rock: P('vsLR', 'fsLR', [vbSolid, ibSolid]), rockS: P('vsLRs', null, [vbSolid, ibSolid]), leaf: P('vsLF', 'fsLF', [lfb], { strip: true }), leafS: P('vsLFs', null, [lfb], { strip: true }), grass: P('vsLG', 'fsLB', [], { strip: true }), crab: P('vsLC', 'fsLC', [vbSolid, ibSwim]), crabS: P('vsLCs', null, [vbSolid, ibSwim]), glow: P('vsLL', 'fsLL', [], { strip: true, blend: add }), rain: P('vsRN', 'fsRN', [], { strip: true, blend: over }), splash: P('vsRS', 'fsRN', [], { strip: true, blend: over }), mark: P('vsLK', 'fsLL', [ibBub], { strip: true, blend: add }),
    vb: buf(G.vb, BU.VERTEX), ib: buf(G.ib, BU.INDEX), n: G.ib.length, lb: buf(G.leaves, BU.VERTEX), ln: G.nl, rb: buf(G.rocks, BU.VERTEX), rn: LAND.rocks.length, ga: (LV > 1 ? 96 : LV ? 104 : 176) ** 2, gb: (LV > 1 ? 100 : LV ? 112 : 196) ** 2 };
}
// once a frame with the eye above the water: the light's uniforms, the shadow of what stands on the island
function landFrame(e, cx, cy, cz) {
  const d = max(abs(cx - IMX), abs(cz - IMZ)), near = d < 4200, U = LUB; LAND.near = d < 640 ? 2 : near ? 1 : 0; const T = LAND.tw, s = 136; let sx = UB[s], sy = max(UB[s + 1], 0.03), sz = UB[s + 2]; const q = sqrt(sx * sx + sy * sy + sz * sz); sx /= q; sy /= q; sz /= q;
  // view along the sun: right (horizontal), up, depth
  const h = sqrt(sx * sx + sz * sz) || 1, rx = sz / h, rz = -sx / h, ux = -rz * sy, uy = rz * sx - rx * sz, uz = rx * sy, R = 62, x = cx + F[FX] * 34, z = cz + F[FZ] * 34, y = inLand(x, z) ? landAt(x, z) : 0, k = R / 1024;
  U[0] = rx / R; U[4] = 0; U[8] = rz / R; U[12] = -floor((rx * x + rz * z) / k) * k / R; U[1] = ux / R; U[5] = uy / R; U[9] = uz / R; U[13] = -floor((ux * x + uy * y + uz * z) / k) * k / R; const D = 260; U[2] = -sx / D; U[6] = -sy / D; U[10] = -sz / D; U[14] = 0.5 + (sx * x + sy * y + sz * z) / D; U[3] = U[7] = U[11] = 0; U[15] = 1;
  const dk = clamp(1.15 * (1 - SKY.day) + 0.35 * SKY.s, 0, 1); U[16] = LT.k; U[17] = F[TIME] * 0.42; U[18] = LT.t; U[19] = near ? 1 : 0; U[20] = T[0]; U[21] = T[1] + TWH + 1.65; U[22] = T[2]; U[23] = dk;
  { const t = F[TIME], dt = clamp(t - RNF[3], 0, 0.1), g = (0.7 + 3 * SKY.w) * (1 + 0.38 * sin(t * 0.37) + 0.2 * sin(t * 1.13 + 2)), v = [g * 0.88, -8.8, g * 0.47]; RNF[3] = t; for (let i = 0; i < 3; i++) { RNF[i] = (RNF[i] + v[i] * dt) % 108; U[24 + i] = RNF[i]; U[28 + i] = v[i] - clamp(F[VX + i], -14, 14); } const H = LAND.hut; U[32] = H.x; U[33] = H.y; U[34] = H.z; U[35] = H.a; }
  Q.writeBuffer(ldr.u, 0, U);
  if (LAND.near < 2) return; const r = e.beginRenderPass(ldr.pass); r.setBindGroup(0, bg0s2); r.setBindGroup(1, ldr.bg0); r.setPipeline(ldr.hardS); landWood(r, x, z); r.setPipeline(ldr.rockS); landRocks(r, 1); r.setPipeline(ldr.leafS); landLeaves(r, 6, x, z); r.setPipeline(ldr.crabS); shoreDraw(r); r.end();
}
function landRocks(r, sh) { const m = meshes[1]; r.setVertexBuffer(0, vbMesh); r.setVertexBuffer(1, ldr.rb); r.setIndexBuffer(ibMesh, 'uint32'); const cx = F[CX], cy = F[CY], cz = F[CZ]; for (let i = 0; i < ldr.rn; i++) { const q = LAND.rocks[i], x = q[0] - cx, y = q[1] - cy, z = q[2] - cz, d = x * x + y * y + z * z, f = q[3] * 190; if (d < f * f && (sh ? d < 14000 : inView(x, y, z, q[3] * 1.4))) r.drawIndexed(m.ib.length, 1, m.i0, m.v0, i); } }
// the blocks in view, nearest first, so that hidden ground is not shaded
function landGround(r) {
  const cx = F[CX], cy = F[CY], cz = F[CZ], O = LAND.ord, D = LAND.dst; let n = 0;
  for (let k = 0; k < LAND.blk.length; k++) { const b = LAND.blk[k], x = b[0] - cx, y = b[1] - cy, z = b[2] - cz; if (!inView(x, y, z, b[3])) continue; const d = sqrt(x * x + y * y + z * z); let j = n++; while (j > 0 && D[j - 1] > d) { D[j] = D[j - 1]; O[j] = O[j - 1]; j--; } D[j] = d; O[j] = k; }
  r.setPipeline(ldr.ground); r.setIndexBuffer(ldr.ix, 'uint32'); for (let j = 0; j < n; j++) { const l = D[j] < 62 && LV < 2 ? 0 : D[j] < 260 ? 1 : 2; r.drawIndexed(ldr.at[l + 1] - ldr.at[l], 1, ldr.at[l], l << 16, LAND.blk[O[j]][4]); }
}
// what stands on the island and is in view; or, with x, z, what is within the shadow's reach of them
function landWood(r, x, z) {
  r.setVertexBuffer(0, ldr.vb); r.setIndexBuffer(ldr.ib, 'uint32'); const cx = F[CX], cy = F[CY], cz = F[CZ];
  for (const c of LAND.wc) if (x !== undefined ? hypot(c[0] - x, c[2] - z) < 74 + c[3] : inView(c[0] - cx, c[1] - cy, c[2] - cz, c[3])) r.drawIndexed(c[5], 1, c[4]);
}
// the cells of leaves in view, nearest first so that they hide what is behind them; or, for the shadow, all within its reach of x, z
let LO = null, LQ = null; // order of the cells, kept from frame to frame, and their distances
function landLeaves(r, nv, x, z) {
  r.setVertexBuffer(0, ldr.lb); const L = LAND.lc, m = L.length, cx = F[CX], cy = F[CY], cz = F[CZ], sh = nv === 6, D0 = LV > 1 ? 18 : LV ? (sh ? 9 : 14) : 50, lo = LV ? 0.04 : 0.07;
  if (!LO) { LO = new Uint16Array(m); LQ = new Float32Array(m); for (let i = 0; i < m; i++) LO[i] = i; }
  if (!sh) { for (let i = 0; i < m; i++) { const c = L[i]; LQ[i] = max(hypot(c[0] - cx, c[1] - cy, c[2] - cz) - c[3], 1); } for (let i = 1; i < m; i++) { const o = LO[i], d = LQ[o]; let j = i - 1; while (j >= 0 && LQ[LO[j]] > d) { LO[j + 1] = LO[j]; j--; } LO[j + 1] = o; } }
  for (let i = 0; i < m; i++) { const c = L[LO[i]]; if (sh ? hypot(c[0] - x, c[2] - z) > 74 + c[3] : !inView(c[0] - cx, c[1] - cy, c[2] - cz, c[3])) continue; const d = sh ? max(hypot(c[0] - cx, c[1] - cy, c[2] - cz) - c[3], 1) : LQ[LO[i]]; const far = !sh && d > (LV ? 9 : 45); r.draw(far ? 6 : nv, Math.ceil(c[5] * clamp(D0 / d, lo, 1)), far ? 16 : 0, c[4]); }
}
function landDraw(r) {
  r.setBindGroup(1, ldr.bg); if (!LAND.near) { r.setPipeline(ldr.air); r.draw(4); rainDraw(r); return; }
  r.setPipeline(ldr.hard); landWood(r);
  r.setPipeline(ldr.rock); landRocks(r); if (LAND.near > 1 && !(RELGOT[28] && RELGOT[29])) { const R = ldr.rel; r.setPipeline(ldr.hard); r.setVertexBuffer(0, R.vb); r.setIndexBuffer(R.ib, 'uint32'); for (let i = 0; i < 2; i++) if (!RELGOT[28 + i]) r.drawIndexed(R.at[i][1], 1, R.at[i][0]); }
  r.setPipeline(ldr.leaf); landLeaves(r, 10, F[CX], F[CZ]); if (LAND.zone) { r.setPipeline(ldr.grass); const k = min(1, det * det); r.draw(48, ldr.ga * k | 0); r.draw(40, ldr.gb * k | 0, 0, 1048576); }
  if (LAND.near > 1) { r.setPipeline(ldr.crab); shoreDraw(r); }
  landGround(r); r.setPipeline(ldr.air); r.draw(4);
  if (LT.k > 0) { r.setPipeline(ldr.glow); r.draw(4, LT.t >= 0 ? 31 : 3); } if (LAND.near > 1) { r.setPipeline(ldr.mark); r.setVertexBuffer(0, bMark); r.draw(4, 2, 0, 28); }
  rainDraw(r);
}
function rainDraw(r) { const k = UB[141]; if (k < 0.01) return; r.setPipeline(ldr.splash); r.draw(4, RAIN[1] * k | 0); r.setPipeline(ldr.rain); r.draw(4, RAIN[0] * k | 0); }
// ---- on foot, and the story up there
const R_LAMP = { reel: 1, label: 'Light the lamp', use() {
  if (LT.on || LT.t >= 0) return; if (!RELGOT[28]) { card('', '', 'The lamp is dry. There may be oil in the keeper\'s hut, down by the beach.', 7); return; }
  LT.on = 1; LT.t = 0; sfx |= 16 | 2; fairSky(); SKY.hold = 21.6; reelPrompt(null); gameSave(); } };
const landUse = () => { if (LT.on || !LAND.zone) return null; const T = LAND.tw, x = T[0] - F[CX], z = T[2] - F[CZ], y = T[1] + TWH + 1.6 - F[CY]; return x * x + y * y + z * z < 5.5 && x * sin(F[YAW]) - z * cos(F[YAW]) > 0 ? R_LAMP : null; };
function landTick(dt) {
  LT.k += ((LT.on ? 1 : 0) - LT.k) * (1 - exp(-dt * 1.2)); const E = LAND.edge;
  if (LAND.zone && !LT.told && hypot(E[0] - F[CX], E[2] - F[CZ]) < 5 && F[CY] > 10) { LT.told = 1; toast('Deep water below', say2('Run off the end of the plank to dive back in', 'Run off the end of the plank to dive back in', 'Run off the end of the plank to dive back in')); }
  if (LT.t < 0) return; const a = LT.t, t = LT.t += dt; if (a < 2 && t >= 2) card('', '', 'The wick takes. The light goes out over the water, as far as the galleon.', 7); if (a < 5 && t >= 5) sfx |= 16384; if (a < 14 && t >= 14) card('', '', 'Out where the Merrow lies, one lamp answers. Then another. Twenty-eight of them.', 9); if (a < 26 && t >= 26) sfx |= 8192; if (a < 34 && t >= 34) { toast('The lamp is lit', 'It will burn here every night from now on'); } if (t > 78) LT.t = -1;
}
// ---- steep ground: slower going uphill, and past about 42 degrees no footing at all, the diver slides back down
const LS = { on: 0, x: 0, z: 0, s: 0 }, STEEP = 0.9;
function landSlope(ax, az, dt) {
  const x = F[CX], z = F[CZ], h = landAt(x, z), gx = (landAt(x + 0.6, z) - landAt(x - 0.6, z)) / 1.2, gz = (landAt(x, z + 0.6) - landAt(x, z - 0.6)) / 1.2, s = sqrt(gx * gx + gz * gz), a = sqrt(ax * ax + az * az); LS.on = 0;
  if (F[CY] - h > 2.6 || F[CY] < 1.2 || s < 0.2 || landSolid(x, F[CY] - 1.55, z) > -0.15) return 1; // in the air, wading, on the flat, or on something built
  LS.x = gx / s; LS.z = gz / s; LS.s = s; if (s > STEEP) { LS.on = 1; return 1; } const u = a > 0.01 ? (ax * gx + az * gz) / a : 0; return u > 0.25 ? 1 - 0.5 * min((u - 0.25) / 0.65, 1) : 1;
}
function landSlide(ax, az, dt) {
  const v = min(1.6 + (LS.s - STEEP) * 7, 7), up = ax * LS.x + az * LS.z, lx = ax - up * LS.x, lz = az - up * LS.z, k = 1 - exp(-dt * 5); F[VX] += (lx * 1.6 - LS.x * v - F[VX]) * k; F[VZ] += (lz * 1.6 - LS.z * v - F[VZ]) * k;
}
