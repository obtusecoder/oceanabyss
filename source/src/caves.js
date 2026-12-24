// ============================================================================
// the caves: one connected network of tunnels and halls under the whole 5 km map, sinkholes that open into it from the
// seabed, and four chambers with air in them (puzzles.js). At load the GPU samples the rock around every tunnel in
// 30 m chunks (0.94 m voxels), surface nets turn it into meshes, and a coarse copy is kept for collision.
// ============================================================================
const CVS = 0.9375, CNC = 32, CCH = CNC * CVS, CNS = CNC + 4; // voxel, cells and metres per chunk, samples per axis (a cell of margin each side)
const CGX = 172, CGY = 10, CX0 = -2568, CY0 = -288;        // chunk table over the world
const CTAB = new Int16Array(CGX * CGX * CGY).fill(-1); // chunk index per table cell
const CAVE = { nc: 0, nodes: [], edges: [], ents: [], rooms: [], ch: [], grid: null, line: null };
const caveKey = (x, y, z) => { const i = floor((x - CX0) / CCH), j = floor((y - CY0) / CCH), k = floor((z - CX0) / CCH); return i < 0 || j < 0 || k < 0 || i >= CGX || j >= CGY || k >= CGX ? -1 : i + CGX * (j + CGY * k); };
const CCS = CCH / 16; // collision grid: 17 samples 1.9 m apart per axis, distance in 1/42 m, > 0 in rock
// distance to the cave wall (m) at a world point: > 0 in rock, < 0 in the cave; 3 where there is no cave. Allocation-free.
function caveD(x, y, z) {
  const i = floor((x - CX0) / CCH), j = floor((y - CY0) / CCH), k = floor((z - CX0) / CCH);
  if (i < 0 || j < 0 || k < 0 || i >= CGX || j >= CGY || k >= CGX) return 3;
  const c = CTAB[i + CGX * (j + CGY * k)]; if (c < 0) return 3;
  const u = (x - CX0 - i * CCH) / CCS, v = (y - CY0 - j * CCH) / CCS, w = (z - CX0 - k * CCH) / CCS, a = u | 0, b = v | 0, d = w | 0, fu = u - a, fv = v - b, fw = w - d, G = CAVE.grid, o = c * 4913 + a + 17 * (b + 17 * d);
  const p = G[o] + (G[o + 1] - G[o]) * fu, q = G[o + 17] + (G[o + 18] - G[o + 17]) * fu, r = G[o + 289] + (G[o + 290] - G[o + 289]) * fu, s = G[o + 306] + (G[o + 307] - G[o + 306]) * fu, t = p + (q - p) * fv;
  return (t + (r + (s - r) * fv - t) * fw) / 42;
}
// ---- the great caverns: kind, half size; their middle, turn, solid pieces (pillars, cones, bridges), lights and shafts of
// light are worked out in planCaves. Local x runs along the longest side.
const GREAT = [
  { name: 'Crystal cavern', t: 1, e: [46, 25, 38], haze: [0.030, 0.026, 0.060] }, { name: 'Hall of pillars', t: 0, e: [64, 25, 48], haze: [0.012, 0.046, 0.052] },
  { name: 'The chasm', t: 2, e: [88, 42, 13], haze: [0.008, 0.030, 0.056] }, { name: 'Cathedral cave', t: 3, e: [42, 34, 42], haze: [0.022, 0.078, 0.090] },
  { name: 'Stone forest', t: 4, e: [58, 23, 56], haze: [0.030, 0.040, 0.026] }, { name: 'Buried temple', t: 5, e: [50, 24, 38], haze: [0.040, 0.038, 0.026] },
  { name: 'The terraces', t: 6, e: [60, 30, 44], haze: [0.010, 0.056, 0.046] }];
const gL = (g, x, z, o) => { const a = x - g.x, b = z - g.z; o[0] = a * g.c + b * g.s; o[1] = b * g.c - a * g.s; return o; }, gW = (g, u, y, v) => [g.x + u * g.c - v * g.s, g.y + y, g.z + u * g.s + v * g.c];
// how far out of a cavern a point is: < 1 inside
const _g = [0, 0], gIn = (g, x, y, z) => { gL(g, x, z, _g); const a = _g[0] / g.e[0], b = (y - g.y) / g.e[1], c = _g[1] / g.e[2]; return sqrt(a * a + b * b + c * c); };
const greatAt = (x, y, z, m = 1) => { for (const g of GREAT) if (gIn(g, x, y, z) < m) return g; return null; };
// ---- layout: caverns and halls scattered unevenly, joined by winding passages (a loose spanning tree, some loops, dead
// ends) that change shape and cross at different depths; sinkholes; air chambers on side passages
function planCaves() {
  rseed(911); const N = CAVE.nodes, low = (x, z, r) => { let h = hAt(x, z); for (let a = 0; a < TAU; a += TAU / 12) for (const q of [0.5, 1]) h = min(h, hAt(x + cos(a) * r * q, z + sin(a) * r * q)); return h; };
  const clearOf = (x, z, d) => SITES.every((s) => hypot(x - s[0], z - s[1]) > s[2] + d), far = (x, z, L, d) => L.every((n) => hypot(n.x - x, n.z - z) > d);
  GREAT.forEach((g, i) => {
    let b = null; const R = max(g.e[0], g.e[2]) + 12;
    for (let t = 0; t < 500; t++) { const a = rnd() * TAU, d = i === 0 ? rr(560, 800) : 0, x = i ? rr(-2050, 2050) : cos(a) * d, z = i ? rr(-2050, 2050) : sin(a) * d; if (hypot(x, z) < 480 || !far(x, z, N, 830) || !clearOf(x, z, 70)) continue; const h = low(x, z, R), c = max(-70 - h, 0) + (g.t === 3 ? hypot(hAt(x + 8, z) - hAt(x - 8, z), hAt(x, z + 8) - hAt(x, z - 8)) * 9 + abs(h + 42) : 0) + rnd() * 50; if (!b || c < b[0]) b = [c, x, z, h]; }
    const [, x, z, h] = b, a = g.t === 3 ? 0 : rnd() * TAU; g.x = x; g.z = z; g.y = max(h - g.e[1] - 15, -276 + g.e[1]); g.a = a; g.c = cos(a); g.s = sin(a); g.cols = []; g.lamps = []; g.beams = []; N.push({ x, z, r: 12, y: g.y, g });
  });
  for (let t = 0; t < 4000 && N.length < 36; t++) { const x = rr(-2320, 2320), z = rr(-2320, 2320); if (hypot(x, z) < 200 || !far(x, z, N, 230 + 330 * rnd()) || !far(x, z, GREAT, 330)) continue; const r = rnd() < 0.3 ? rr(16, 23) : rr(9, 14); N.push({ x, z, r, y: max(low(x, z, r + 14) - r - (rnd() < 0.4 ? rr(50, 110) : rr(16, 40)), -228) }); }
  const M = N.length, E = [], D = (a, b) => hypot(N[a].x - N[b].x, N[a].z - N[b].z), W = new Map(), wt = (a, b) => { const k = min(a, b) * 99 + max(a, b); if (!W.has(k)) W.set(k, D(a, b) * rr(0.65, 1.5)); return W.get(k); }, inT = new Set([0]);
  while (inT.size < M) { let b = null, bd = 1e9; for (const a of inT) for (let c = 0; c < M; c++) if (!inT.has(c) && wt(a, c) < bd) { bd = wt(a, c); b = [a, c]; } E.push(b); inT.add(b[1]); }
  const has = (a, c) => E.some(([p, q]) => (p === a && q === c) || (p === c && q === a)); let extra = 0;
  for (let t = 0; t < 900 && extra < 9; t++) { const a = rnd() * M | 0, c = rnd() * M | 0; if (a !== c && D(a, c) < 1150 && !has(a, c)) { E.push([a, c]); extra++; } }
  // winding passage from A to B: [x, y, z, radius, shape] every ~11 m; shapes: 0 round, 1 tall and narrow, 2 low and wide
  const path = (A, B, ra, rb, wig, plain) => {
    const L = hypot(B[0] - A[0], B[2] - A[2]), n = max(2, round(L / 11)), P = [], s = rnd() * 99, px = -(B[2] - A[2]) / L, pz = (B[0] - A[0]) / L, bow = plain ? 0 : rr(-0.24, 0.24) * L;
    for (let k = 0; k <= n; k++) { const t = k / n, e = sin(PI * t), w = bow * e + ((fbm(t * L * 0.006, s, 1, 2) - 0.5) * 2.4 * wig + (fbm(t * L * 0.03, s, 7, 2) - 0.5) * 26) * min(1, e * 1.6), f = fbm(t * L * 0.009, s, 21, 2), sh = plain || k < 3 || k > n - 3 ? 0 : f > 0.56 ? 1 : f < 0.44 ? 2 : 0;
      let r = clamp(mix(ra, rb, t) + (fbm(t * L * 0.02, s, 3, 2) - 0.5) * 5.5 * e + (fbm(t * L * 0.011, s, 9, 2) > 0.66 ? 3.5 * e : 0), 3.4, 11); if (sh) r = clamp(r, 3.8, 6.4); P.push([clamp(mix(A[0], B[0], t) + px * w, -2460, 2460), mix(A[1], B[1], t) + (fbm(t * L * 0.012, s, 5, 2) - 0.5) * 34 * e, clamp(mix(A[2], B[2], t) + pz * w, -2460, 2460), r, sh]); }
    for (const p of P) p[1] = clamp(p[1], -240, hAt(p[0], p[2]) - p[3] * (p[4] === 1 ? 1.95 : 1) - 11); for (let q = 0; q < 6; q++) for (let k = 1; k < P.length - 1; k++) P[k][1] = min(P[k][1], (P[k - 1][1] + P[k][1] * 2 + P[k + 1][1]) / 4 + 0.6);
    return P.flatMap((p, k) => { const q = P[k + 1]; if (!q || !greatAt(p[0], p[1], p[2], 1.35)) return [p]; return [p, ...[1 / 3, 2 / 3].map((t) => [...[0, 1, 2, 3].map((i) => mix(p[i], q[i], t)), p[4]])]; }); // finer inside the caverns
  };
  for (const [a, b] of E) CAVE.edges.push(path([N[a].x, N[a].y, N[a].z], [N[b].x, N[b].y, N[b].z], 4.6, 4.6, 95));
  // dead ends, off the middle of long passages
  const main = CAVE.edges.slice(); for (let t = 0, n = 0; t < 200 && n < 11; t++) { const P = main[rnd() * main.length | 0], k = floor(P.length * rr(0.3, 0.7)), p = P[k], q = P[k + 1]; if (P.length < 24 || greatAt(p[0], p[1], p[2], 2.5)) continue; const a = atan2(q[2] - p[2], q[0] - p[0]) + (rnd() < 0.5 ? -1 : 1) * rr(0.9, 1.9), L = rr(110, 290), x = p[0] + cos(a) * L, z = p[2] + sin(a) * L; if (abs(x) > 2420 || abs(z) > 2420 || !far(x, z, N, 160) || !far(x, z, GREAT, 170)) continue; const r = rr(8, 12), y = max(min(p[1] - rr(-10, 45), low(x, z, r + 8) - r - 14), -232), Q = path(p, [x, y, z], p[3], 4.2, 30); CAVE.edges.push(Q); N.push({ x, z, r, y: Q[Q.length - 1][1], dead: 1 }); n++; }
  // sinkholes: down from open ground beside a hall, away from set pieces and the garden; one drops straight into the cathedral
  const halls = N.filter((n) => !n.g && !n.dead), pick = [halls.reduce((a, b) => abs(hypot(a.x, a.z) - 700) < abs(hypot(b.x, b.z) - 700) ? a : b), N.find((n) => n.g && n.g.t === 3)], spread = (L, from) => L.reduce((a, b) => { const f = (n) => from.reduce((m, q) => min(m, hypot(q.x - n.x, q.z - n.z)), 1e9); return f(a) > f(b) ? a : b; });
  while (pick.length < 15) pick.push(spread(halls.filter((n) => !pick.includes(n)), pick));
  for (const n of pick) { if (CAVE.ents.length > 9) break; let best = null; if (n.g) best = [0, n.x + 9, n.z + 4, hAt(n.x + 9, n.z + 4)]; else for (let t = 0; t < 60; t++) { const a = rnd() * TAU, d = rr(26, 60), x = n.x + cos(a) * d, z = n.z + sin(a) * d, h = hAt(x, z), sl = hypot(hAt(x + 6, z) - hAt(x - 6, z), hAt(x, z + 6) - hAt(x, z - 6)); if (abs(x) > 2400 || abs(z) > 2400 || hypot(x, z) < 330 || !clearOf(x, z, 60)) continue; const c = sl + abs(h + 45) * 0.05; if (!best || c < best[0]) best = [c, x, z, h]; }
    if (!best || best[0] > 9) continue; n.ent = 1; const [, x, z, h] = best, r = rr(6, 8.5); CAVE.ents.push({ x, z, r, h }); const P = [], k = max(9, ceil((h - n.y) / 9)); for (let q = 0; q <= k; q++) { const t = q / k, e = t * t * (3 - 2 * t); P.push([mix(x, n.x, e), mix(h + 7, n.y, pow(t, 0.8)), mix(z, n.z, e), mix(r, 5, min(1, t * 1.4)), 0]); } P.ent = CAVE.ents.length - 1; CAVE.edges.push(P); }
  // air chambers, on side passages off four halls far apart
  const homes = []; for (const name of ['Bell chamber', 'Mirror chamber', 'Column chamber', 'Animal chamber']) { const n = spread(halls.filter((q) => !q.ent && !homes.includes(q)), homes.length ? homes : [{ x: 0, z: 0 }]); homes.push(n); let b = null; for (let t = 0; t < 90; t++) { const a = rnd() * TAU, d = rr(95, 170), x = n.x + cos(a) * d, z = n.z + sin(a) * d, h = min(hAt(x, z), hAt(x + 18, z), hAt(x - 18, z), hAt(x, z + 18), hAt(x, z - 18)); let cl = 1e9; for (const P of CAVE.edges) for (const p of P) cl = min(cl, hypot(p[0] - x, p[2] - z)); const c = min(cl, 60) + min(h, -30) * 0.1; if (cl > 34 && far(x, z, GREAT, 125) && abs(x) < 2400 && abs(z) < 2400 && (!b || c > b[0])) b = [c, x, z, h, cos(a), sin(a)]; }
    const [, x, z, h, dx, dz] = b, W = max(min(n.y + 4, h - 30), -232); CAVE.ch.push({ name, x, z, W, dx, dz }); CAVE.edges.push(path([n.x, n.y, n.z], [x - dx * 13, W - 5, z - dz * 13], 4.4, 4, 14, true)); const P = CAVE.edges[CAVE.edges.length - 1]; for (const p of P) if (hypot(p[0] - x, p[2] - z) < 26) { p[1] = min(p[1], W - 4.6); p[3] = min(p[3], 4); } P[P.length - 1][1] = W - 5; }
  GREAT.forEach(furnish);
}
// ---- the way in: a rocky rise on the seabed with a cave mouth in its cliff. e: x, z, r, h (the ground in front), f (the way
// the mouth looks), k (0 arch, 1 tall cleft, 2 low and wide, 3 no hill but the broken rim of a fallen roof), T (height)
function mouthAt(e, x, z, h) {
  const a = x - e.x, b = z - e.z, u = a * e.f[0] + b * e.f[1], v = b * e.f[0] - a * e.f[1]; if (hypot(u + 12, v) > 50) return h;
  const n = fbm(x * 0.055 + 3, e.r, z * 0.055, 3) - 0.5, o = 1 - abs(2 * fbm(x * 0.075 + 9, e.r * 2, z * 0.075, 3) - 1), m = fbm(x * 0.17, e.r + 5, z * 0.17, 2) - 0.5;
  if (e.k === 3) { const r = hypot(u, v), g = sstep(0.75, 1.5, abs(atan2(v, u) + n)); return h + (6 + 14 * n + 5 * m) * g * Math.exp(-(((r - e.r - 6.5 + n * 5) / (r < e.r + 6.5 ? 2.6 : 6)) ** 2)); }
  const q = hypot((u + 14) / (u > -14 ? 23 : 30), v / 29) + n * 1.1, top = e.T * (1 - sstep(0.30, 1.08, q)) * (0.62 + n * 0.9 + o * 0.5), face = sstep(3.2, -2.6, u + n * 8 + m * 4 + v * v * 0.011), l = (top * 0.3) % 1;
  h = mix(h, e.h, sstep(17, 8, hypot(u - 5, v))); const y = h + (top + (sstep(0.5, 0.95, l) - l) * 1.3 * min(top / 4, 1) + m * 3 * min(top / 5, 1)) * face; return y > h ? max(h, min(y, -4.5)) : h;
}
// the first metres of the passage behind such a mouth, up to where it starts down
const mouthWay = (e) => { const p = (u, y, r, s) => [e.x + e.f[0] * u, e.h + y, e.z + e.f[1] * u, r, s], r = e.r; return e.k === 1 ? [p(10, 4, 4.3, 1), p(0, 3.6, 4, 1), p(-7, 2, 3.9, 1), p(-14, -2.5, 5, 0)] : e.k === 2 ? [p(10, 3.2, 5, 2), p(0, 2.7, 4.9, 2), p(-8, 1.4, 4.4, 2), p(-15, -3, 5, 0)] : [p(10, r * 0.75, r, 0), p(0, r * 0.62, r * 0.98, 0), p(-8, r * 0.35, r * 0.84, 0), p(-15, -3, 5.4, 0)]; };
function caveMouths() {
  CAVE.ents.forEach((e, i) => {
    const P = CAVE.edges.find((q) => q.ent === i), n = P[P.length - 1], l = hypot(n[0] - e.x, n[2] - e.z) || 1, g = greatAt(n[0], n[1], n[2], 1.3); e.f = [(e.x - n[0]) / l, (e.z - n[2]) / l]; e.k = g && g.t === 3 ? 3 : [0, 2, 1][i % 3]; e.T = rr(15, 19); e.d = e.r + 9;
    if (e.k !== 3) { const A = mouthWay(e), s = A[3], k = max(9, Math.ceil((s[1] - n[1]) / 9)); P.length = 0; P.push(...A); for (let q = 1; q <= k; q++) { const t = q / k, w = t * t * (3 - 2 * t), x = mix(s[0], n[0], w), z = mix(s[2], n[2], w), y = mix(s[1], n[1], pow(t, 0.85)); P.push(q === k ? n : [x, min(y, hAt(x, z) - 10), z, mix(s[3], 5, t), 0]); } }
    const R = 32, i0 = floor((e.x - e.f[0] * 12 - 50 - W0) / WC), j0 = floor((e.z - e.f[1] * 12 - 50 - W0) / WC), m = 51, ia = clamp(i0, 0, WN - m), ja = clamp(j0, 0, WN - m);
    for (let j = ja; j < ja + m; j++) for (let c = ia; c < ia + m; c++) { const o = (c + j * WN) * 2, h = HM[o], y = mouthAt(e, W0 + (c + 0.5) * WC, W0 + (j + 0.5) * WC, h); if (y !== h) { HM[o] = y; HM[o + 1] = max(HM[o + 1], sstep(0.4, 2, abs(y - h))); } }
    Q.writeTexture({ texture: tH, origin: [ia, ja] }, HM, { offset: (ia + ja * WN) * 8, bytesPerRow: WN * 8 }, [m, m]);
  });
}
// once the island stands: from the pool in its forest down to the terraces, and a branch that comes out in the bay
function isleCaves() {
  const g = GREAT[6], n = CAVE.nodes.find((q) => q.g === g), [px, pz] = LAND.pool, [bx, bz] = LAND.bay, J = [px - 34, -66, pz + 6, 6, 0]; CAVE.nc = CAVE.edges.length;
  const way = (x, z, r, K, e0) => { // straight down from the seabed at x, z, then through the points of K, bending as it goes
    const by = e0 ? e0.h : hAt(x, z), h = by, P = e0 ? mouthWay(e0) : [[x, h + 7, z, r, 0], [x, h, z, r, 0], [x, h - 9, z, r * 0.9, 0], [x, h - 18, z, 5.4, 0]], C = [P[2], P[3], ...K]; CAVE.ents.push(e0 || { x, z, r, h, k: 4, d: r + 5 });
    for (let i = 1; i < C.length - 1; i++) { const a = C[i - 1], b = C[i], c = C[i + 1], d = C[min(i + 2, C.length - 1)], m = max(2, round(hypot(c[0] - b[0], c[1] - b[1], c[2] - b[2]) / 10)); for (let k = 1; k <= m; k++) { const t = k / m, f = (j) => 0.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t * t * t), w = k === m ? 0 : 1; P.push(k === m ? [...c] : [f(0), min(f(1), hAt(f(0), f(2)) - 14), f(2), f(3) + w * (fbm(f(0) * 0.07, 6, f(2) * 0.07, 2) - 0.5) * 3.4, 0]); } }
    P.ent = CAVE.ents.length - 1; CAVE.edges.push(P);
  };
  way(px, pz, 6.2, [[px - 16, -48, pz + 2, 5.6, 0], J, [px - 62, -80, pz + 14, 5.4, 0], [n.x + 26, -92, n.z + 6, 5.6, 0], [n.x, n.y, n.z, 4.6, 0]]);
  way(bx, bz, 6.4, [[bx + 18, -33, bz - 24, 5.4, 0], [bx + 13, -47, bz - 48, 5.4, 0], [bx - 16, -57, bz - 84, 6.6, 0], [bx - 66, -60, bz - 128, 5, 0], [px + 6, -62, pz + 48, 6.4, 0], J], LAND.be);
}
// the solid pieces, lights and shafts of light of a cavern; nothing stands in the way of a passage
function furnish(g) {
  const [ex, ey, ez] = g.e, ways = [], o = [0, 0]; for (const P of CAVE.edges) for (let k = 0; k < P.length - 1; k++) { const a = P[k], b = P[k + 1]; if (hypot(a[0] - g.x, a[2] - g.z) > ex + 30) continue; for (let t = 0; t < 1; t += 0.25) { gL(g, mix(a[0], b[0], t), mix(a[2], b[2], t), o); ways.push([o[0], o[1]]); } }
  const free = (u, v, r) => ways.every((w) => hypot(w[0] - u, w[1] - v) > r) && g.cols.every((c) => hypot(c[0] - u, c[1] - v) > r + c[2] * 0.6), beam = (u, v, w, k, col, reach = 70) => { g.beams.push([gW(g, u, ey * 1.05, v), w, gW(g, u * 0.8, -ey * 0.72, v * 0.8), k]); g.lamps.push([gW(g, u, ey * 0.35, v), reach, col]); };
  if (g.t === 0) for (let t = 0; t < 900 && g.cols.length < 20; t++) { const a = rnd() * TAU, q = sqrt(rnd()) * 0.8, r = rr(2.4, 4.6), u = cos(a) * q * ex, v = sin(a) * q * ez; if (free(u, v, r + 6)) g.cols.push([u, v, r, 0]); }
  if (g.t === 1) for (let t = 0; t < 600 && g.cols.length < 12; t++) { const a = rnd() * TAU, q = sqrt(rnd()) * 0.75, r = rr(3, 5.5), u = cos(a) * q * ex, v = sin(a) * q * ez; if (free(u, v, r + 5)) g.cols.push([u, v, r, r * rr(0.7, 1.2)]); }
  if (g.t === 2) { // bridges, where no passage runs through them
    const pts = []; for (const P of CAVE.edges) for (const p of P) { gL(g, p[0], p[2], o); if (abs(o[0]) < ex + 20 && abs(o[1]) < 40) pts.push([o[0], p[1] - g.y, p[3] * (p[4] === 1 ? 1.8 : 1)]); }
    for (const u0 of [-48, -9, 34]) { const y0 = rr(-20, 16), r = rr(2.6, 4), q = (k) => fract(sin(k * 12.9898 + u0) * 43758.5453); let b = null, bs = -1e9; for (let t = 0; t < 150; t++) { const u = u0 + (t && q(t) * 30 - 15), y = t ? q(t + 500) * 46 - 24 : y0, s = min(5, pts.reduce((m, p) => min(m, hypot(p[0] - u, p[1] - y) - p[2] - r), 1e9)); if (s > bs) { bs = s; b = [u, y, r, 0]; } } g.cols.push(b); }
  }
  if (g.t === 4) for (let t = 0; t < 1500 && g.cols.length < 24; t++) { const a = rnd() * TAU, q = sqrt(rnd()) * 0.86, r = rr(2.6, 5.4), u = cos(a) * q * ex, v = sin(a) * q * ez; if (free(u, v, r + 2.5)) g.cols.push([u, v, r, (rnd() < 0.5 ? -1 : 1) * r * rr(4, 6.5)]); }
  if (g.t === 5) for (let i = 0; i < 6; i++) for (const s of [-1, 1]) { const u = -20 + i * 8, v = s * 8; if (free(u, v, 3.2)) g.cols.push([u, v, 1.25, rnd() < 0.3 ? rr(-8, -2) : 1.4]); }
  const C = { 0: [0.45, 0.95, 1], 1: [0.72, 0.62, 1], 2: [0.35, 0.72, 1], 3: [0.62, 0.95, 1], 4: [1, 0.86, 0.55], 5: [1, 0.88, 0.62], 6: [0.40, 1, 0.82] }[g.t], c = (k) => C.map((x) => x * k);
  if (g.t === 3) { beam(9, 4, 4.5, 0.32, c(7), 90); beam(4, 8, 2, 0.18, c(3)); beam(13, -2, 1.6, 0.14, c(2)); } else if (g.t === 5) { beam(18, 0, 2.6, 0.24, c(5.5)); beam(-16, 5, 1.4, 0.12, c(2.6)); beam(-2, -6, 1, 0.1, c(1.8)); } else { beam(-ex * 0.42, ez * 0.2, 2, 0.16, c(4)); beam(ex * 0.4, -ez * 0.25, 1.5, 0.13, c(3.4)); beam(ex * 0.02, ez * 0.3, 1, 0.09, c(2.4)); }
}
const W_CAVE = W_NOISE + W_HFN + /*wgsl*/`
struct S { a: vec4f, b: vec4f };            // capsule: ends and their radii
struct C { o: vec4f, s: vec4u };            // chunk: corner; first capsule, count, near the surface?, chamber + 1
@group(0) @binding(0) var<storage, read> SG: array<S>;
@group(0) @binding(1) var<storage, read> CK: array<C>;
@group(0) @binding(2) var<storage, read_write> O: array<f32>;
@group(0) @binding(3) var<uniform> CHM: array<vec4f, 8>; // chambers: x, water level, z, 0; direction inland x, z
@group(0) @binding(4) var<uniform> GR: array<vec4f, ${GREAT.length * 26}>; // caverns: middle + kind; half size + turn; 24 pieces
/*ENT*/
@group(0) @binding(5) var HT: texture_2d<f32>; // the seabed as it stands, island included
fn hT(p: vec2f) -> f32 { let q = (p - ${W0}.) / ${WC}. - .5; let i = vec2i(floor(q)); let f = fract(q); return mix(mix(textureLoad(HT, i, 0).x, textureLoad(HT, i + vec2i(1, 0), 0).x, f.x), mix(textureLoad(HT, i + vec2i(0, 1), 0).x, textureLoad(HT, i + vec2i(1, 1), 0).x, f.x), f.y); }
// ground at p; near a mouth the bare rock is cut deeper: cracks, ledges and hollows, none where the seabed grid takes over
fn Hc(p: vec2f) -> vec2f { return vec2f(hT(p)); }
fn cutK(p: vec2f) -> f32 { var k = 0.; for (var i = 0; i < NENT; i++) { let e = ENT[i]; k = max(k, ss(e.z - .5, e.z - 6., distance(p, e.xy))); } return k; }
// a great cavern: x distance to its rock, y how far inside its shell, z height over its floor
fn great(k: u32, p: vec3f, nz: f32) -> vec3f {
  let O = GR[k * 26u]; let E = GR[k * 26u + 1u]; let t = i32(O.w); let w = p - O.xyz; let ca = cos(E.w); let sa = sin(E.w);
  let q = vec3f(w.x * ca + w.z * sa, w.y, w.z * ca - w.x * sa); let big = (fbm(p * .035 + 9., 2) - .5) * 15.; let mn = min(E.x, min(E.y, E.z));
  var s = (length(q / E.xyz) - 1.) * mn + big + nz;
  if (t == 2) { // chasm: a winding cleft, narrowing downwards, crossed by bridges of rock
    s = max(abs(q.z + 8. * sin(q.x * .04)) - (E.z * .72 + q.y * .13 + 2.5 * sin(q.x * .11 + q.y * .05)), max(abs(q.y) - E.y, abs(q.x) - E.x)) + nz + big * .22;
    var b = s; for (var i = 0u; i < 24u; i++) { let c = GR[k * 26u + 2u + i]; if (c.z > 0.) { b = max(b, c.z - length(vec2f(q.x - c.x - 2. * sin(q.z * .2), (q.y - c.y - 1.5 * cos(q.z * .13)) * 1.3)) + nz * .4); } }
    return vec3f(b, s, 9.);
  }
  var fl = -E.y * .58 + (fbm(p * .09, 2) - .5) * 5.;
  if (t == 3) { fl += 11. * exp(-dot(q.xz - vec2f(9., 4.), q.xz - vec2f(9., 4.)) / 130.); }      // rubble under the fallen roof
  if (t == 6) { let u = (q.x + big * .8) / 9.; fl = -E.y * .74 + (floor(u) + ss(.72, 1., fract(u)) + 5.) * 3.1 + (vn(p * .4) - .5) * .5; }
  if (t == 5) { let r = max(abs(q.x) - 25., abs(q.z) - 12.); fl = mix(-10.9 - 1.1 * clamp(ceil(r / 1.2), 0., 3.), -13.6 + (fbm(p * .09, 2) - .5) * 4., ss(3.6, 7., r)); }
  s = max(s, fl - q.y); var d = s;
  for (var i = 0u; i < 24u; i++) { let c = GR[k * 26u + 2u + i]; if (c.z <= 0.) { continue; } let l = length(q.xz - c.xy);
    if (t == 0) { d = max(d, c.z * (.8 + 1.5 * pow(abs(q.y) / E.y, 2.5)) - l + nz * .5); }
    else if (t == 5) { d = max(d, min(c.z - l, c.w - q.y)); }
    else if (c.w > 0.) { d = max(d, min(c.z * pow(clamp(1.02 - (q.y - fl) / c.w, 0., 1.), .8) - l + nz * .25, 3.)); }
    else { d = max(d, c.z * pow(clamp(1.02 + (E.y * .95 - q.y) / c.w, 0., 1.), .8) - l + nz * .25); } }
  return vec3f(d, s, q.y - fl);
}
fn smn(a: f32, b: f32, k: f32) -> f32 { let h = max(k - abs(a - b), 0.) / k; return min(a, b) - h * h * k * .25; }
@compute @workgroup_size(4, 4, 4) fn main(@builtin(global_invocation_id) id: vec3u, @builtin(workgroup_id) wid: vec3u) {
  let n = ${CNS}u; let ci = id.z / n; let c = CK[ci]; let l = vec3u(id.xy, id.z % n); if (any(l.xy >= vec2u(n))) { return; }
  let p = c.o.xyz + (vec3f(l) - 1.) * ${CVS};
  var d = 60.;
  for (var i = c.s.x; i < c.s.x + c.s.y; i++) {
    let s = SG[i]; let ba = s.b.xyz - s.a.xyz; let h = clamp(dot(p - s.a.xyz, ba) / max(dot(ba, ba), 1e-3), 0., 1.);
    let q = p - s.a.xyz - ba * h; let sh = floor(s.b.w / 100.); let m = select(select(vec3f(1., 1.18, 1.), vec3f(1., .52, 1.), sh == 1.), vec3f(.56, 1.15, .56), sh == 2.);
    d = smn(d, length(q * m) - mix(s.a.w, s.b.w - sh * 100., h), 2.);
  }
  // rock: broad bulges, knobbly walls, bedding ledges; calmer just under the seabed, or it breaks through beside a sinkhole's rim
  var nz = (fbm(p * .10 + 5., 3) - .5) * 4. + (fbm(p * .42, 2) - .5) * 1.5 + abs(fract(p.y * .27 + vn(p * .06) * 2.) - .5) * .9 - .22;
  if (c.s.z > 0u) { nz *= mix(.25, 1., ss(1., 9., Hc(p.xz).x - p.y)); }
  if (c.s.w > 4u) { // in a cavern the passages only open its shell
    let e = great(c.s.w - 5u, p, nz); d = min(d + nz + 60. * ss(-3., -9., e.y) * ss(-3., 1.5, e.z), e.x);
  } else if (c.s.w > 0u) {
    let A = CHM[(c.s.w - 1u) * 2u]; let B = CHM[(c.s.w - 1u) * 2u + 1u]; let q = p - A.xyz; let u = dot(q.xz, B.xy);
    let dome = (length(q * vec3f(1. / 21., 1. / 14., 1. / 21.) - vec3f(0., .09, 0.)) - 1.) * 13. + nz * ss(1.5, 5., q.y) + (fbm(p * .3, 2) - .5) * .5;
    let fl = mix(-8.5, 1.1, ss(-8., 2., u)) + (vn(p * .5) - .5) * mix(1.2, .10, ss(-2., 2.5, u));
    let vc = max(dome, fl - q.y);
    let tn = d + nz * ss(17., 24., length(q.xz)) + 60. * ss(-6., -3., u);
    d = min(tn, vc);
  } else { d += nz; }
  if (c.s.z > 0u) { let k = cutK(p.xz); let h = Hc(p.xz).x - p.y; let gx = hT(p.xz + vec2f(2., 0.)) - hT(p.xz - vec2f(2., 0.)); let gz = hT(p.xz + vec2f(0., 2.)) - hT(p.xz - vec2f(0., 2.)); let steep = ss(.35, 1.6, length(vec2f(gx, gz)) / 4.);
    let cr = 3.6 * ss(.42, .72, fbm(p * vec3f(.24, .15, .24) + 3., 3)) + 1.5 * fbm(p * .6, 2) + 1.3 * abs(fract(p.y * .33 + vn(p * .09) * 2.5) - .5); d = min(d, h + 0. - k * steep * cr); }
  O[ci * n * n * n + l.x + n * (l.y + n * l.z)] = clamp(d, -4., 4.);
}
`;
const entList = () => `const NENT = ${CAVE.ents.length}; const ENT = array<vec3f, ${CAVE.ents.length}>(${CAVE.ents.map((e) => `vec3f(${e.x.toFixed(2)}, ${e.z.toFixed(2)}, ${e.d.toFixed(2)})`).join(', ')});\n`; // mouths: x, z, how far around them the caves' mesh stands in for the seabed
// chunks touched by the network, their capsules, the mesh and the collision copies
async function buildCaves() {
  const M = new Map(), SEG = [], add = (a, b, ent) => { const id = SEG.length / 8; SEG.push(a[0], a[1], a[2], a[3], b[0], b[1], b[2], b[3] + 100 * (a[4] || 0)); const R = max(a[3], b[3]) * (a[4] ? 1.95 : 1) + 3.4, n = max(1, Math.ceil(hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) / 6)); for (let q = 0; q <= n; q++) { const p = mix3(a, b, q / n); for (let x = p[0] - R; ; x = min(x + CCH, p[0] + R)) { for (let y = p[1] - R; ; y = min(y + CCH, p[1] + R)) { for (let z = p[2] - R; ; z = min(z + CCH, p[2] + R)) { const k = caveKey(x, y, z); if (k >= 0) { let c = M.get(k); if (!c) M.set(k, c = { s: new Set(), e: 0, c: 0 }); c.s.add(id); if (ent) c.e = 1; } if (z === p[2] + R) break; } if (y === p[1] + R) break; } if (x === p[0] + R) break; } } };
  for (const P of CAVE.edges) for (let k = 0; k < P.length - 1; k++) add(P[k], P[k + 1], P.ent !== undefined && P[k][1] > CAVE.ents[P.ent].h - 26);
  for (const n of CAVE.nodes) if (!n.g) { add([n.x - n.r * 0.5, n.y, n.z, n.r * 0.8], [n.x + n.r * 0.5, n.y + 1, n.z + 2, n.r], 0); }
  CAVE.ch.forEach((c, i) => { for (let x = -25; x <= 25; x += 5) for (let y = -13; y <= 19; y += 4) for (let z = -25; z <= 25; z += 5) { const k = caveKey(c.x + x, c.W + y, c.z + z); if (k < 0) continue; let q = M.get(k); if (!q) M.set(k, q = { s: new Set(), e: 0, c: 0 }); q.c = i + 1; } });
  GREAT.forEach((g, i) => { const [a, b, c] = g.e; for (let u = -a - 12; u <= a + 12; u += 7) for (let y = -b - 9; y <= b + 9; y += 7) for (let v = -c - 14; v <= c + 14; v += 7) { if (g.t !== 2 && hypot(u / (a + 11), y / (b + 9), v / (c + 11)) > 1.1) continue; const w = gW(g, u, y, v), k = caveKey(w[0], w[1], w[2]); if (k < 0) continue; let q = M.get(k); if (!q) M.set(k, q = { s: new Set(), e: 0, c: 0 }); q.c = i + 5; } });
  for (const e of CAVE.ents) for (let x = -20; x <= 20; x += 5) for (let z = -20; z <= 20; z += 5) for (let y = -10; y <= 10; y += 5) { const k = caveKey(e.x + x, hAt(e.x + x, e.z + z) + y, e.z + z); if (k >= 0) { const c = M.get(k); if (c) c.e = 1; else M.set(k, { s: new Set(), e: 1, c: 0 }); } }
  const keys = [...M.keys()].sort((a, b) => a - b), nC = keys.length, CK = new ArrayBuffer(nC * 32), cf = new Float32Array(CK), cu = new Uint32Array(CK), LS = [];
  // capsule lists are flattened per chunk (each chunk reads one contiguous run)
  keys.forEach((k, i) => { const c = M.get(k), x = k % CGX, y = floor(k / CGX) % CGY, z = floor(k / CGX / CGY); CTAB[k] = i; cf[i * 8] = CX0 + x * CCH; cf[i * 8 + 1] = CY0 + y * CCH; cf[i * 8 + 2] = CX0 + z * CCH; cu[i * 8 + 4] = LS.length / 8; cu[i * 8 + 5] = c.s.size; cu[i * 8 + 6] = c.e; cu[i * 8 + 7] = c.c; for (const s of c.s) for (let q = 0; q < 8; q++) LS.push(SEG[s * 8 + q]); });
  const CHM = new Float32Array(32); CAVE.ch.forEach((c, i) => { CHM.set([c.x, c.W, c.z, 0, c.dx, c.dz, 0, 0], i * 8); });
  const GRU = new Float32Array(GREAT.length * 104); GREAT.forEach((g, i) => { GRU.set([g.x, g.y, g.z, g.t, ...g.e, g.a], i * 104); g.cols.forEach((c, k) => GRU.set(c, i * 104 + 8 + k * 4)); });
  let hs = 7; for (const v of GRU) hs = Math.imul(hs ^ round(v * 100), 16777619); for (const v of LS) hs = Math.imul(hs ^ round(v * 100), 16777619); for (const v of CHM) hs = Math.imul(hs ^ round(v * 100), 16777619);
  for (const e of CAVE.ents) for (let k = -16; k <= 16; k += 4) hs = Math.imul(hs ^ round((hAt(e.x + k, e.z) + hAt(e.x, e.z + k)) * 100), 16777619);
  const pack = await memo('caves', W_CAVE + hs + nC, async () => {
    const N3 = CNS ** 3, B = 48, p = device.createComputePipeline({ layout: 'auto', compute: { module: mod(W_CAVE.replace('/*ENT*/', entList())), entryPoint: 'main' } }), bs = buf(new Float32Array(LS), BU.STORAGE), bu = buf(CHM, BU.UNIFORM), bg = buf(GRU, BU.UNIFORM), size = B * N3 * 4;
    const bo = device.createBuffer({ size, usage: BU.STORAGE | BU.COPY_SRC }), rd = [0, 1].map(() => device.createBuffer({ size, usage: BU.MAP_READ | BU.COPY_DST })), grid = new Int8Array(nC * 4913), info = new Uint32Array(nC * 4);
    let VB = new ArrayBuffer(1 << 24), vf = new Float32Array(VB), vs = new Int8Array(VB), nv = 0, IB = new Uint16Array(1 << 22), ni = 0;
    const run = (o) => { const n = min(B, nC - o), bc = buf(new Uint8Array(CK, o * 32, n * 32), BU.STORAGE), e = device.createCommandEncoder(), c = e.beginComputePass(); c.setPipeline(p); c.setBindGroup(0, device.createBindGroup({ layout: p.getBindGroupLayout(0), entries: [...[bs, bc, bo, bu, bg].map((buffer, binding) => ({ binding, resource: { buffer } })), { binding: 5, resource: tH.createView() }] })); c.dispatchWorkgroups(CNS / 4, CNS / 4, n * CNS / 4); c.end(); const r = rd[(o / B) & 1]; e.copyBufferToBuffer(bo, 0, r, 0, size); Q.submit([e.finish()]); return r.mapAsync(GPUMapMode.READ).then(() => [r, n, bc]); };
    let next = run(0);
    for (let o = 0; o < nC; o += B) {
      const [r, n, bc] = await next; if (o + B < nC) next = run(o + B); const all = new Float32Array(r.getMappedRange());
      for (let q = 0; q < n; q++) {
        const D = all.subarray(q * N3, (q + 1) * N3), i = o + q, ox = cf[i * 8], oy = cf[i * 8 + 1], oz = cf[i * 8 + 2], ent = cu[i * 8 + 6] ? CAVE.ents.reduce((a, b) => hypot(a.x - ox - 15, a.z - oz - 15) < hypot(b.x - ox - 15, b.z - oz - 15) ? a : b) : null;
        for (let z = 0; z < 17; z++) for (let y = 0; y < 17; y++) for (let x = 0; x < 17; x++) grid[i * 4913 + x + 17 * (y + 17 * z)] = clamp(round(D[1 + x * 2 + CNS * (1 + y * 2 + CNS * (1 + z * 2))] * 42), -127, 127);
        info[i * 4] = nv; info[i * 4 + 1] = ni; const sn = surfaceNets(D, CNS, CNS, CNS); if (!sn.ni) continue;
        const map = new Int32Array(sn.nv).fill(-1), P = sn.pos, S1 = (x, y, z) => { x = x < 0 ? 0 : x > CNS - 1.01 ? CNS - 1.01 : x; y = y < 0 ? 0 : y > CNS - 1.01 ? CNS - 1.01 : y; z = z < 0 ? 0 : z > CNS - 1.01 ? CNS - 1.01 : z; const a = x | 0, b = y | 0, c = z | 0, u = x - a, v = y - b, w = z - c, k = a + CNS * (b + CNS * c), s = CNS * CNS, e = D[k] + (D[k + 1] - D[k]) * u, f = D[k + CNS] + (D[k + CNS + 1] - D[k + CNS]) * u, g = D[k + s] + (D[k + s + 1] - D[k + s]) * u, h = D[k + s + CNS] + (D[k + s + CNS + 1] - D[k + s + CNS]) * u, m = e + (f - e) * v; return m + (g + (h - g) * v - m) * w; };
        for (let t = 0; t < sn.ni; t += 6) { // whole quads, each owned by the chunk its first corner's cell is in
          const a = sn.idx[t] * 3; const cx = floor(P[a]), cy = floor(P[a + 1]), cz = floor(P[a + 2]); if (cx < 1 || cy < 1 || cz < 1 || cx > CNC || cy > CNC || cz > CNC) continue;
          if (ent) { const wx = ox + (P[a] - 1) * CVS, wz = oz + (P[a + 2] - 1) * CVS, wy = oy + (P[a + 1] - 1) * CVS, rd2 = hypot(wx - ent.x, wz - ent.z); if (rd2 > ent.d + 1.2) { const hh = hAt(wx, wz), sl = hypot(hAt(wx + 1.5, wz) - hAt(wx - 1.5, wz), hAt(wx, wz + 1.5) - hAt(wx, wz - 1.5)) / 3; if (abs(wy - hh) < 2.5 + sl * 1.5) continue; } } // beyond the sinkhole's rim the seabed grid takes over
          if (ni + 6 > IB.length) { const b2 = new Uint16Array(IB.length * 2); b2.set(IB); IB = b2; }
          for (let j = 0; j < 6; j++) { const v = sn.idx[t + j]; if (map[v] < 0) { if ((nv + 1) * 16 > VB.byteLength) { const b2 = new ArrayBuffer(VB.byteLength * 2); new Uint8Array(b2).set(new Uint8Array(VB)); VB = b2; vf = new Float32Array(VB); vs = new Int8Array(VB); }
            const x = P[v * 3], y = P[v * 3 + 1], z = P[v * 3 + 2]; let nx = S1(x - 0.8, y, z) - S1(x + 0.8, y, z), ny = S1(x, y - 0.8, z) - S1(x, y + 0.8, z), nz = S1(x, y, z - 0.8) - S1(x, y, z + 0.8); const l = hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
            const ao = clamp((-S1(x + nx * 1.4, y + ny * 1.4, z + nz * 1.4) / 1.05) * 0.55 + (-S1(x + nx * 3.6, y + ny * 3.6, z + nz * 3.6) / 2.7) * 0.55, 0.12, 1);
            vf[nv * 4] = ox + (x - 1) * CVS; vf[nv * 4 + 1] = oy + (y - 1) * CVS; vf[nv * 4 + 2] = oz + (z - 1) * CVS; vs[nv * 16 + 12] = nx * 127; vs[nv * 16 + 13] = ny * 127; vs[nv * 16 + 14] = nz * 127; vs[nv * 16 + 15] = ao * 127; map[v] = nv++; } IB[ni++] = map[v] - info[i * 4]; }
        }
        info[i * 4 + 2] = ni - info[i * 4 + 1];
      }
      r.unmap(); bc.destroy();
    }
    for (const b of [bs, bu, bg, bo, ...rd]) b.destroy();
    const h = 16, u = new Uint8Array(h + nC * 16 + ni * 2 + nv * 16 + ((grid.length + 3) & ~3)); new Uint32Array(u.buffer, 0, 4).set([nC, nv, ni]); u.set(new Uint8Array(info.buffer), h); u.set(new Uint8Array(IB.buffer, 0, ni * 2), h + nC * 16); u.set(new Uint8Array(VB, 0, nv * 16), h + nC * 16 + ni * 2); u.set(new Uint8Array(grid.buffer), h + nC * 16 + ni * 2 + nv * 16); return u;
  });
  const [, nv, ni] = new Uint32Array(pack.buffer, 0, 3), h = 16; CAVE.info = new Uint32Array(pack.buffer.slice(h, h + nC * 16)); CAVE.org = new Float32Array(nC * 3); for (let i = 0; i < nC; i++) for (let k = 0; k < 3; k++) CAVE.org[i * 3 + k] = cf[i * 8 + k];
  CAVE.n = nC; CAVE.nv = nv; CAVE.ni = ni; CAVE.ib = buf(new Uint8Array(pack.buffer, h + nC * 16, ni * 2), BU.INDEX); CAVE.vb = buf(new Uint8Array(pack.buffer, h + nC * 16 + ni * 2, nv * 16), BU.VERTEX); CAVE.grid = new Int8Array(pack.buffer.slice(h + nC * 16 + ni * 2 + nv * 16));
}
// ---- shapes of the things that grow there, all inside the outline hardD() tests against. fine: for close by, on High
const NDRIP = 6, NCRYS = 5;
function dripMesh(kind, fine) { // 0 carrot, 1 a slim one with smaller ones at its foot, 2 stout, drip upon drip, 3 broken off blunt, 4 two grown together, 5 straws
  const m = new Mesh(), S = fine ? 22 : kind === 5 ? 5 : kind === 1 || kind === 4 ? 7 : 11, N = fine ? 26 : kind === 5 ? 3 : kind === 1 || kind === 4 ? 5 : 7;
  const one = (x, z, r0, h, lx, lz, sd, blunt, st) => { let pr = null; for (let k = 0; k <= N; k++) {
    const t = pow(k / N, 0.85), y = -0.4 + (h + 0.4) * t, R = [], ta = max(y, 0) / h, env = y < 0 ? r0 * (1 - 0.35 * y / 0.4) : r0 * (blunt ? 1 - 0.45 * ta : 0.12 + 0.88 * pow(1 - ta, 1.25)), tip = k === N ? (blunt ? 0.55 : 0.15) : 1;
    for (let s = 0; s < S; s++) { const a = s / S * TAU, c = cos(a), q = sin(a), rib = fine ? 0.11 * fbm(c * 3 + sd, y * 1.1, q * 3, 2) + 0.07 * (0.5 + 0.5 * cos(a * 9 + 3 * fbm(c + sd, y * 2, q, 2))) * (1 - ta) : 0.05 * cos(a * 5 + sd), ring = st * (fine ? (0.25 + 1.1 * fbm(c * 2.2, y * 3 + sd, q * 2.2, 2)) * pow(1 - fract(y * 4.3 + 0.5 * sin(y * 7 + sd) + 1.9 * fbm(c * 1.7, y * 1.5, q * 1.7 + sd, 2)), 1.3) : 0.4), w = env * tip * (0.78 + rib + ring + (fbm(c * 1.4 + sd, y * 2.6, q * 1.4, 2) - 0.5) * 0.5); R.push(m.v(x + lx * t + c * w, y, z + lz * t + q * w, 0.5 + 0.5 * min(1, (y + 0.4) * 1.6))); }
    if (pr) for (let s = 0; s < S; s++) { const e = (s + 1) % S; m.quad(pr[s], R[s], R[e], pr[e]); } pr = R; }
    const c = m.v(x + lx, h + (blunt ? -0.02 : 0.02), z + lz, 0.9); for (let s = 0; s < S; s++) m.tri(pr[s], c, pr[(s + 1) % S]); };
  if (kind === 0) one(0, 0, 0.34, 1.5, 0.03, 0.02, 1, 0, 0.12); else if (kind === 1) { one(0, 0, 0.24, 1.5, -0.03, 0.04, 2, 0, 0.1); one(0.2, 0.06, 0.12, 0.6, 0.02, 0, 3, 0, 0.1); one(-0.12, 0.18, 0.1, 0.42, 0, 0.01, 4, 0, 0.1); }
  else if (kind === 2) one(0, 0, 0.36, 1.12, 0.02, -0.03, 5, 0, 0.36); else if (kind === 3) one(0, 0, 0.33, 0.85, 0.02, 0.02, 6, 1, 0.16);
  else if (kind === 4) { one(-0.06, 0, 0.25, 1.45, 0.05, 0, 7, 0, 0.12); one(0.13, 0.05, 0.19, 0.95, -0.03, 0, 8, 0, 0.14); } else for (const [x, z, h, w] of [[0, 0, 1.4, 0.06], [0.12, 0.05, 0.9, 0.045], [-0.1, 0.09, 1.1, 0.05], [0.03, -0.13, 0.7, 0.045], [-0.15, -0.06, 0.55, 0.04]]) one(x, z, w, h, 0.01, 0, x * 9, 1, 0.05);
  return m;
}
function crysMesh(kind) { // flat faces, no two alike: 0 a stout point, 1 slim, 2 a chisel end, 3 a point with young ones at its foot, 4 two crossing
  const m = new Mesh(), one = (o, d, r, h, tip, sd, fl = 1) => { const [s, t] = frame3(d), H = (k) => fract(sin(sd * 12.9898 + k * 78.233) * 43758.5453), P = (x, y, z, ao) => m.v(...[0, 1, 2].map((k) => o[k] + s[k] * x + d[k] * y + t[k] * z), ao);
    const A = Array.from({ length: 6 }, (_, k) => (k + 0.36 * (H(k) - 0.5)) / 6 * TAU), R = (k) => r * (0.9 + 0.2 * H(k + 7)), sh = A.map((_, k) => h - tip * (0.75 + 0.55 * H(k + 20))), ax = [(H(40) - 0.5) * r * 0.7, (H(41) - 0.5) * r * 0.7 * fl];
    for (let k = 0; k < 6; k++) { const e = (k + 1) % 6, a = [cos(A[k]) * R(k), sin(A[k]) * R(k) * fl], b = [cos(A[e]) * R(e), sin(A[e]) * R(e) * fl], g = 0.96; m.quad(P(a[0], -0.2, a[1], 0.6), P(a[0] * g, sh[k], a[1] * g, 1), P(b[0] * g, sh[e], b[1] * g, 1), P(b[0], -0.2, b[1], 0.6)); const c = P(ax[0], h, ax[1], 1); m.tri(P(a[0] * g, sh[k], a[1] * g, 1), c, P(b[0] * g, sh[e], b[1] * g, 1)); } }, Y = [0, 1, 0], L = (x, z) => nrm3([x, 1, z]);
  if (kind === 0) one([0, 0, 0], Y, 0.13, 0.98, 0.2, 1); else if (kind === 1) one([0, 0, 0], Y, 0.085, 1.05, 0.14, 2); else if (kind === 2) one([0, 0, 0], Y, 0.145, 0.9, 0.07, 3, 0.62);
  else if (kind === 3) { one([0, 0, 0], Y, 0.115, 0.96, 0.18, 4); one([0.1, 0, 0.03], L(0.45, 0.1), 0.055, 0.42, 0.1, 5); one([-0.05, 0, 0.1], L(-0.2, 0.55), 0.05, 0.34, 0.09, 6); one([-0.08, 0, -0.07], L(-0.5, -0.3), 0.04, 0.27, 0.07, 7); } else { one([0, 0, 0], Y, 0.1, 0.98, 0.16, 8); one([-0.06, 0, 0.02], L(0.26, -0.12), 0.075, 0.76, 0.12, 9); }
  return m;
}
// ---- things in the caves: dripstone, fallen blocks, crystals on the rock; the divers' guideline along every passage
function dressCaves(meshIds) { // meshIds: [plain, close by] of every shape of dripstone, of two rocks, of every crystal
  rseed(901); const I = [[], [], [], []];
  const wall = (x, y, z, dx, dy, dz) => { for (let t = 0; t < 26; t += 0.5) if (caveD(x + dx * t, y + dy * t, z + dz * t) > 0) return t; return -1; };
  const put = (m, x, y, z, s, q, mat) => { // nothing hangs in the open sea over a sinkhole; crystals grow out of the rock, not beside it
    if (y > hAt(x, z) - (m === 0 && s > 0.4 ? 1.6 : 0.4) || (m === 0 && y > hAt(x, z) - 9 && caveD(x, y + 1.2, z) <= 0 && caveD(x, y - 1.2, z) <= 0)) return;
    if (m === 3) { const a = 2 * (q[0] * q[1] - q[3] * q[2]), b = 1 - 2 * (q[0] * q[0] + q[2] * q[2]), c = 2 * (q[1] * q[2] + q[3] * q[0]); let t = 0; while (t < 3 && caveD(x, y, z) < 0) { x -= a * 0.15; y -= b * 0.15; z -= c * 0.15; t += 0.15; } if (t >= 3) return; }
    I[m].push(x, y, z, s, q[0], q[1], q[2], q[3], mat, rnd(), 1, 0); };
  const reach = (x, y, z, s) => { for (let t = 0; t < 90; t += 0.6) if (caveD(x, y + s * t, z) > 0) return t; return -1; };
  const near = (x, z, W) => CAVE.ch.some((c) => hypot(c.x - x, c.z - z) < 26);
  for (const P of CAVE.edges) for (const p of P) { if (near(p[0], p[2])) continue; const k = rnd() < 0.4 ? 5 : 2; for (let j = 0; j < k; j++) {
    const x = p[0] + rr(-1, 1) * p[3] * 0.8, z = p[2] + rr(-1, 1) * p[3] * 0.8; if (caveD(x, p[1], z) > -0.8) continue; const u = wall(x, p[1], z, 0, 1, 0), d = wall(x, p[1], z, 0, -1, 0); if (u < 0 || d < 0) continue; const H = u + d, y1 = p[1] + u, y0 = p[1] - d;
    if (j < k - 1 || rnd() < 0.5) { const s = min(rr(0.5, 1.5) * (rnd() < 0.15 ? 2 : 1), H * 0.3); if (rnd() < 0.62) put(0, x, y1 + 0.35, z, s, qMul(qAxis(1, 0, 0, PI), qAxis(0, 1, 0, rnd() * 6)), 11); if (rnd() < 0.45) put(0, x + rr(-0.3, 0.3), y0 - 0.3, z + rr(-0.3, 0.3), s * 0.75, qAxis(0, 1, 0, rnd() * 6), 11); }
    else if (rnd() < 0.7) put(1 + (rnd() * 2 | 0), x, y0 + 0.1, z, rr(0.3, 1.2), qRand(), 11); } }
  for (const n of CAVE.nodes) if (!n.g) for (let k = 0; k < 46; k++) { const a = rnd() * TAU, r = n.r * sqrt(rnd()) * 1.1, x = n.x + cos(a) * r, z = n.z + sin(a) * r; if (caveD(x, n.y, z) > -0.8) continue; const u = wall(x, n.y, z, 0, 1, 0), d = wall(x, n.y, z, 0, -1, 0); if (u < 0 || d < 0) continue; if (rnd() < 0.6) put(0, x, n.y + u + 0.4, z, rr(0.8, 3.6), qMul(qAxis(1, 0, 0, PI), qAxis(0, 1, 0, rnd() * 6)), 11); else if (rnd() < 0.6) put(0, x, n.y - d - 0.4, z, rr(0.7, 2.6), qAxis(0, 1, 0, rnd() * 6), 11); else put(1 + (rnd() * 2 | 0), x, n.y - d + 0.2, z, rr(0.6, 2.2), qRand(), 11); }
  // the great caverns: dripstone on roof and floor, fallen blocks, and in one of them crystals as tall as a diver
  for (const g of GREAT) for (let k = 0; k < (g.t === 2 ? 260 : 330); k++) {
    const a = rnd() * TAU, r = sqrt(rnd()) * 0.95, u = g.t === 2 ? rr(-0.95, 0.95) * g.e[0] : cos(a) * r * g.e[0], w = gW(g, u, g.t === 2 ? rr(-0.8, 0.8) * g.e[1] : 0, g.t === 2 ? -8 * sin(u * 0.04) + rr(-6, 6) : sin(a) * r * g.e[2]), [x, y, z] = w; if (caveD(x, y, z) > -0.8) continue; const up = reach(x, y, z, 1), dn = reach(x, y, z, -1); if (up < 0 || dn < 0) continue;
    const top = rr(0.8, g.t === 4 || g.t === 0 ? 5 : 3.2); if (rnd() < 0.55 && !(g.t === 3 && r < 0.4)) put(0, x, y + up + 0.45, z, top, qMul(qAxis(1, 0, 0, PI), qAxis(0, 1, 0, rnd() * 6)), 11);
    if (g.t === 1) { if (rnd() < 0.62) for (let j = 0; j < 6; j++) { const f = rnd() < 0.35 ? 1 : -1, n = nrm3([rr(-0.7, 0.7), -f, rr(-0.7, 0.7)]); put(3, x + rr(-0.9, 0.9), f > 0 ? y + up + 0.4 : y - dn - 0.4, z + rr(-0.9, 0.9), rr(0.8, 2.4) * (j ? 1 : 1.9), qMul(qFromY(...n), qAxis(0, 1, 0, rnd() * 6)), 12); } }
    else if (g.t === 5 && r < 0.6) { if (rnd() < 0.12) put(1 + (rnd() * 2 | 0), x, y - dn + 0.1, z, rr(0.3, 0.8), qRand(), 11); }
    else if (rnd() < 0.4) put(0, x, y - dn - 0.4, z, rr(0.6, g.t === 4 ? 4 : 2.2), qAxis(0, 1, 0, rnd() * 6), 11); else if (rnd() < 0.5) put(1 + (rnd() * 2 | 0), x, y - dn + 0.15, z, rr(0.5, g.t === 3 ? 3 : 1.6), qRand(), 11); }
  // at the mouths: dripstone hanging in the opening, blocks fallen from the cliff
  for (const e of CAVE.ents) if (e.k < 4) for (let k = 0; k < (LV ? 34 : 70); k++) {
    const hang = k < (LV ? 14 : 34) && e.k !== 3, a = rr(-1.35, 1.35), r = rr(0.5, 1) * (e.r + 6), u = hang ? rr(-12, 1) : e.k === 3 ? cos(a * 2.3) * (e.r + rr(4, 13)) : 4 + cos(a) * r, v = hang ? rr(-7, 7) : e.k === 3 ? sin(a * 2.3) * (e.r + rr(4, 13)) : sin(a) * r * 1.25, x = e.x + e.f[0] * u - e.f[1] * v, z = e.z + e.f[1] * u + e.f[0] * v;
    if (hang) { const y = e.h + 1.5; if (caveD(x, y, z) > -0.6) continue; const t = wall(x, y, z, 0, 1, 0); if (t < 2.5 || y + t > hAt(x, z) - 1.6 || [0.8, 1.5, 2.2].some((q) => caveD(x, y + t + q, z) <= 0.2)) continue; put(0, x, y + t + 0.3, z, min(rr(0.6, 2.6), t * 0.42), qMul(qAxis(1, 0, 0, PI), qAxis(0, 1, 0, rnd() * 6)), 11); continue; }
    if (e.k !== 3 && abs(v) < 4.4) continue; const s = rnd() < 0.22 ? rr(1.1, 2.3) : rr(0.25, 0.9), y = hAt(x, z); if (y > e.h + 3) continue; I[1 + (rnd() * 2 | 0)].push(x, y + s * 0.1, z, s, ...qRand(), 1, rnd(), 1, 0); }
  // crystals: clusters growing out of the walls
  for (const P of CAVE.edges) if (P.ent === undefined) for (let k = 4; k < P.length - 3; k += 5 + (rnd() * 9 | 0)) { const p = P[k], a = rnd() * TAU, e = rr(-0.9, 0.7), d = nrm3([cos(a), e, sin(a)]), t = wall(p[0], p[1], p[2], ...d); if (t < 0 || near(p[0], p[2])) continue; for (let j = 0; j < 9; j++) { const o = [p[0] + d[0] * (t + 0.15) + rr(-0.7, 0.7), p[1] + d[1] * (t + 0.15) + rr(-0.6, 0.6), p[2] + d[2] * (t + 0.15) + rr(-0.7, 0.7)], n = nrm3([-d[0] + rr(-0.6, 0.6), -d[1] + rr(-0.6, 0.6), -d[2] + rr(-0.6, 0.6)]); put(3, ...o, rr(0.25, 1.1), qMul(qFromY(...n), qAxis(0, 1, 0, rnd() * 6)), 12); } }
  if (CAP) window.__dec = () => I.flatMap((a, m) => { const o = []; for (let i = 0; i < a.length; i += 12) o.push([m, a[i], a[i + 1], a[i + 2], a[i + 3], a[i + 4], a[i + 5], a[i + 6], a[i + 7]]); return o; });
  hardAdd(I[0], 1, 1); hardAdd(I[1], 0, HMIN); hardAdd(I[2], 0, HMIN); hardAdd(I[3], 2, 1.2);
  const V = [], of = (a, n, w) => { const o = Array.from({ length: n }, () => []); for (let i = 0; i < a.length; i += 12) { const x = a[i], z = a[i + 2], h = fract(sin(x * 12.9898 + z * 78.233) * 43758.5453), up = a[i + 5] * a[i + 5] + a[i + 7] * a[i + 7] > 0.5, k = n === NCRYS ? floor(h * n) : up ? [0, 1, 2, 2, 3, 4][floor(h * 6)] : [0, 0, 1, 4, 5, 2][floor(h * 6)]; for (let j = 0; j < 11; j++) o[k].push(a[i + j]); o[k].push(w); } V.push(...o); };
  of(I[0], NDRIP, 1); V.push(I[1], I[2]); of(I[3], NCRYS, 0);
  let n = 0; CAVE.dec = []; const all = []; V.forEach((a, m) => { // sorted by table cell so each chunk's are one run
    const K = []; for (let i = 0; i < a.length; i += 12) K.push([caveKey(a[i], a[i + 1], a[i + 2]), i]); K.sort((p, q) => p[0] - q[0]); const R = new Map(); for (const [k, i] of K) { let r = R.get(k); if (!r) R.set(k, r = [n, 0]); r[1]++; n++; for (let j = 0; j < 12; j++) all.push(a[i + j]); } CAVE.dec.push([...meshIds[m], [...R].map(([k, r]) => { const x = k % CGX, y = floor(k / CGX) % CGY, z = floor(k / CGX / CGY); return [CX0 + (x + 0.5) * CCH, CY0 + (y + 0.5) * CCH, CX0 + (z + 0.5) * CCH, r[0], r[1]]; })]); });
  CAVE.decB = buf(new Float32Array(all), BU.VERTEX);
}
// guideline geometry (ship vertex format): a white cord down every passage, pegged to the rock, with arrow markers pointing
// to the nearest way out. At a sinkhole it is tied to a stake on the rim and runs down the wall that becomes the floor.
const peg = (m, a, b) => { m.set(IRON, 0.5); m.tube([a, b], 0.022, 5); };
function lineArrow(m, q, t, n) { // both faces, so it reads from above and below; n = off the rock
  const w = nrm3(crs3(n, t)), o = [0, 1, 2].map((k) => q[k] + n[k] * 0.03), at = (a, b) => [0, 1, 2].map((k) => o[k] + t[k] * a + w[k] * b); m.set(OCHRE, 0.9);
  for (const u of [-1, 1]) { const A = [at(0.26, 0), at(-0.13, 0.16), at(-0.13, -0.16)].map((p) => m.v(...p, n[0] * u, n[1] * u, n[2] * u, 0, 0.1)); u > 0 ? m.i.push(A[0], A[1], A[2]) : m.i.push(A[0], A[2], A[1]); }
}
const floorY = (x, y, z, m) => { for (let t = 0; t < m; t += 0.4) { if (caveD(x, y - 0.9, z) > 0) break; y -= 0.4; } return y; };
function mouthLine(m, P) {
  const e = CAVE.ents[P.ent], end = P[P.length - 1], hx = end[0] - e.x, hz = end[2] - e.z, hl = hypot(hx, hz), H = [hx / hl, hz / hl], D = [], Z = [], N = [];
  for (let k = 0; k < P.length - 1; k++) { const a = P[k], b = P[k + 1], L = hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), n = Math.ceil(L / 1.5); for (let j = 0; j < n; j++) D.push(mix3(a, b, j / n)); } D.push(end.slice(0, 3));
  const K = D.filter((p) => p[1] < e.h - 2.5), n = K.length, off = [], nor = [];
  for (let k = 0; k < n; k++) { // the side of the shaft that turns into the floor lower down
    const a = K[max(k - 4, 0)], b = K[min(k + 4, n - 1)], th = (b[0] - a[0]) * H[0] + (b[2] - a[2]) * H[1], ty = b[1] - a[1], l = hypot(th, ty), q = mix(ty / l, 0, sstep(n - 8, n - 1, k)), v = mix(-th / l, -1, sstep(n - 8, n - 1, k)), u = nrm3([H[0] * q, v, H[1] * q]);
    let t = 0; const lim = k > n - 8 ? 3.1 : 11; while (t < lim && caveD(K[k][0] + u[0] * (t + 0.1), K[k][1] + u[1] * (t + 0.1), K[k][2] + u[2] * (t + 0.1)) < -0.35) t += 0.1; off.push(t); nor.push(u);
  }
  let ce = null; if (greatAt(end[0], end[1], end[2])) { ce = floorY(end[0], end[1], end[2], 80); }
  for (let k = 0; k < n; k++) { let o = off[k]; for (let j = -2; j <= 2; j++) o = min(o, off[clamp(k + j, 0, n - 1)] + abs(j) * 0.7); Z.push([0, 1, 2].map((q) => K[k][q] + nor[k][q] * o)); N.push([-nor[k][0], -nor[k][1], -nor[k][2]]); }
  if (ce !== null) { const l = K[n - 1]; for (let k = 0; k <= 8; k++) { Z.push([mix(Z[n - 1][0], l[0], min(1, k / 3)), mix(Z[n - 1][1], ce, k / 8), mix(Z[n - 1][2], l[2], min(1, k / 3))]); N.push([0, 1, 0]); } }
  // the stake on the rim, and the cord over the lip: lifted wherever it would cut the ground
  const r = e.r + 4.5, sx = e.x - H[0] * r, sz = e.z - H[1] * r, sy = hAt(sx, sz), top = [sx, sy + 1.05, sz]; m.set(OAK, 0.4); m.tube([[sx - H[0] * 0.15, sy - 0.8, sz - H[1] * 0.15], [sx, sy + 1.25, sz]], 0.07, 8); m.set(ROPE, 0.8); m.tube([[sx, sy + 0.98, sz], [sx, sy + 1.12, sz]], 0.1, 8);
  const Y = [top]; for (let k = 1; k < 10; k++) { const p = mix3(top, Z[0], k / 10); for (let j = 0; j < 40 && caveD(...p) > -0.2 && p[1] < hAt(p[0], p[2]) + 0.12; j++) p[1] += 0.1; Y.push(p); }
  const W = [...Y, ...Z], V = [...Y.map(() => [0, 1, 0]), ...N];
  for (let k = 0; k < W.length - 1; k += 12) { const i0 = m.i.length, Q = W.slice(k, k + 13); m.set(ROPE, 0.95); m.tube(Q, 0.024, 6);
    for (let j = 0; j < Q.length - 1; j += 4) { const i = k + j, t = nrm3([Q[j][0] - Q[j + 1][0], Q[j][1] - Q[j + 1][1], Q[j][2] - Q[j + 1][2]]); if (i < Y.length) continue; pin(m, Q[j], V[i]); lineArrow(m, mix3(Q[j], Q[j + 1], 0.5), t, V[i]); }
    CAVE.lineR.push([Q[Q.length >> 1], i0, m.i.length - i0]); }
  CAVE.mouths.push(W);
}
// an iron pin from the cord into the rock behind it (dir points off the rock), where there is rock within reach
function pin(m, p, dir) { for (let t = 0; t < 1.6; t += 0.1) if (caveD(p[0] - dir[0] * t, p[1] - dir[1] * t, p[2] - dir[2] * t) > 0) { peg(m, [0, 1, 2].map((k) => p[k] + dir[k] * 0.04), [0, 1, 2].map((k) => p[k] - dir[k] * (t + 0.25))); return; } }
function caveLine(m) {
  // distance to the nearest sinkhole along the network, by relaxation over passage points
  const pts = [], key = new Map(), at = (p) => { const k = `${round(p[0])},${round(p[2])},${round(p[1])}`; let i = key.get(k); if (i === undefined) { i = pts.length; key.set(k, i); pts.push([p, [], 1e9]); } return i; }, L = CAVE.edges.map((P) => P.map(at));
  for (const l of L) for (let k = 0; k < l.length - 1; k++) { const a = l[k], b = l[k + 1], d = hypot(pts[a][0][0] - pts[b][0][0], pts[a][0][1] - pts[b][0][1], pts[a][0][2] - pts[b][0][2]); pts[a][1].push([b, d]); pts[b][1].push([a, d]); }
  const Qe = []; CAVE.edges.forEach((P, i) => { if (P.ent !== undefined) { pts[L[i][0]][2] = 0; Qe.push(L[i][0]); } }); while (Qe.length) { const a = Qe.shift(); for (const [b, d] of pts[a][1]) if (pts[a][2] + d < pts[b][2] - 0.01) { pts[b][2] = pts[a][2] + d; Qe.push(b); } }
  CAVE.reach = pts.every((p) => p[2] < 1e8); CAVE.len = CAVE.edges.reduce((s, P) => s + P.reduce((t, p, k) => k ? t + hypot(p[0] - P[k - 1][0], p[1] - P[k - 1][1], p[2] - P[k - 1][2]) : 0, 0), 0);
  CAVE.lineR = []; CAVE.mouths = []; CAVE.cords = []; const UP = [0, 1, 0];
  // where the cord lies under a path point; between two of them it follows the floor, with more points where a straight cord would run into it
  const lay = (p) => { const [x, y0, z] = p, g = greatAt(x, y0, z, 1.08), m = g ? (g.t === 2 ? 3 : 80) : 14; let y = y0, t = 0; for (; t < m && caveD(x, y - 0.5, z) < 0; t += 0.1) y -= 0.1;
    if (t >= m) y = y0 - (g ? 3 : p[3] * 0.62); for (let j = 0; j < 20 && caveD(x, y, z) > -0.15; j++) y += 0.15; return [x, y, z]; }; // over a drop it hangs
  const cord = (a, b, d) => { const A = lay(a), B = lay(b); let bad = false; for (let t = 1; t < 8 && !bad; t++) bad = caveD(...mix3(A, B, t / 8)) > 0; if (!bad || d > 3) return [A]; const c = [0, 1, 2, 3].map((k) => (a[k] + b[k]) / 2); c.push(a[4]); return [...cord(a, c, d + 1), ...cord(c, b, d + 1)]; };
  for (let e = 0; e < L.length; e++) { const P = CAVE.edges[e], l = L[e]; if (P.ent !== undefined) { mouthLine(m, P); continue; }
    for (let k = 0; k < P.length - 1; k += 6) { const i0 = m.i.length, S = [], n = min(k + 6, P.length - 1); for (let j = k; j < n; j++) S.push(cord(P[j], P[j + 1], 0)); S.push([lay(P[n])]); const Z = S.flat(); m.set(ROPE, 0.95); m.tube(Z, 0.02, 5); CAVE.cords.push(Z);
      for (const z of Z.slice(0, -1)) pin(m, z, UP);
      for (let j = 0; j < S.length - 1; j += 2) { const a = pts[l[k + j]][2], b = pts[l[k + j + 1]][2], s = a > b ? 1 : -1, h = S[j].length >> 1, A = S[j][h], B = S[j][h + 1] || S[j + 1][0], t = nrm3([(B[0] - A[0]) * s, (B[1] - A[1]) * s, (B[2] - A[2]) * s]); lineArrow(m, mix3(A, B, 0.5), t, nrm3(crs3(t, crs3(UP, t)))); }
      CAVE.lineR.push([Z[Z.length >> 1], i0, m.i.length - i0]); } }
}

// the buried temple: paving, steps, columns (some broken off, their drums on the floor), lintels, an altar in the light
function caveTemple(m) {
  const g = GREAT.find((q) => q.t === 5), W = (u, y, v) => gW(g, u, y, v), i0 = m.i.length, up = (u, v, prof, sides) => m.lathe(prof, W(u, 0, v), [0, 1, 0], sides), slab = (a, b, w, h, chip = 0.06, lite = false, f) => LV ? m.beam([W(...a), W(...b)], w, h, [0, 1, 0], 0.05) : m.at(g.x, g.y, g.z, -g.a, 0, 0, 1, () => stoneBox(m, a[0], a[1] - h / 2, a[2] - w / 2, b[0], a[1] + h / 2, a[2] + w / 2, 0, chip, f, lite)),
    shaft = (u, v, y0, y1, R) => { const s0 = _seed; for (let y = y0, k = 0; y < y1 - 0.05; k++) { let h = rr(1.3, 1.9); if (y1 - y - h < 0.7) h = y1 - y; const last = y1 < -0.5 && y + h > y1 - 0.05; m.at(...W(u + rr(-0.03, 0.03), y, v + rr(-0.03, 0.03)), rnd() * 0.05, 0, 0, 1, () => drum(m, R(y), R(y + h), h - 0.012, last ? 0.8 : 0, last ? [-0.3, 0.2] : [0, 0])); y += h; } _seed = s0; }; // drums, as in the temple outside
  rseed(77); for (let u = -24; u < 25; u += 2) for (let v = -11; v < 12; v += 2) { if (rnd() < 0.09) continue; m.set(MARBLE, rnd()); const y = -10.78 + rr(-0.05, 0.03); slab([u + 0.03, y, v + 1], [u + 1.97, y, v + 1], 1.94, 0.24, 0.05, true, 'xXYzZ'); }
  for (const c of g.cols) { const [u, v, r, top] = c, whole = top > 0; m.set(MARBLE, rr(0.4, 1)); const P = [[1.9, -10.7], [1.9, -10.2], [1.62, -10.1], [1.62, -9.8], [1.42, -9.7], [1.38, -5], [1.26, whole ? 0 : top - 0.4], ...(whole ? [[1.3, 0.1], [1.75, 0.7], [1.9, 0.75], [1.9, 1.35], [0, 1.35]] : [[1.05, top - 0.12], [0.6, top], [0, top + 0.06]])]; if (LV) up(u, v, P, 18); else { const R = (y) => y < -5 ? mix(1.42, 1.38, (y + 9.7) / 4.7) : mix(1.38, 1.26, min((y + 5) / 5, 1)); up(u, v, P.slice(0, 5), 40); shaft(u, v, -9.72, whole ? 0.12 : top + 0.05, R);
      if (whole) up(u, v, [[1.26, 0.05], [1.32, 0.1], [1.3, 0.16], [1.4, 0.3], [1.62, 0.55], [1.78, 0.72], [1.8, 0.78]], 40), m.at(...W(u, 0, v), -g.a, 0, 0, 1, () => stoneBox(m, -1.75, 0.76, -1.75, 1.75, 1.35, 1.75, 0, 0.12)); }
    if (!whole) for (let k = 0; k < 2; k++) { const a = rnd() * TAU, U = u + cos(a) * rr(3, 5), V = v + (v > 0 ? 1 : -1) * rr(1.5, 3.4), b = rnd() * TAU; m.set(MARBLE, rnd()); const h = rr(1.4, 2.6); if (LV) m.lathe([[0, 0], [1.25, 0], [1.25, h], [0, 2.2]], W(U, -9.45, V), [cos(b), 0.02, sin(b)], 16); else { const s0 = _seed; m.at(...W(U, -9.45, V), -b, -PI / 2, 0, 1, () => drum(m, 1.27, 1.24, h, 0.3, [0.1, 0.1])); _seed = s0; } } }
  for (const s of [-8, 8]) for (let i = 0; i < 5; i++) { const at = (k) => g.cols.some((c) => abs(c[0] - (-20 + k * 8)) < 0.1 && c[1] === s && c[3] > 0); if (at(i) && at(i + 1)) { m.set(MARBLE, rnd()); slab([-20 + i * 8, 1.95, s], [-12 + i * 8, 1.95, s], 1.9, 1.2); m.set(MARBLE, rnd()); slab([-20.2 + i * 8, 2.75, s], [-11.8 + i * 8, 2.75, s], 2.5, 0.4); } }
  m.set(MARBLE, 0.9); slab([15.5, -10.3, 0], [20.5, -10.3, 0], 6, 0.7); slab([16.6, -9.4, 0], [19.4, -9.4, 0], 3.4, 1.1); m.set(MARBLE, 1); slab([16.2, -8.7, 0], [19.8, -8.7, 0], 4.2, 0.3);
  CAVE.sets = [[W(0, -6, 0), i0, m.i.length - i0]];
}
