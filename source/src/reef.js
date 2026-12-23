// ============================================================================
// what stands on the reef: corals, sponges and small bottom life, as meshes of about 1 m that world.js (the garden) and
// outer.js (the open ocean) scatter as instances. Each kind has a fine mesh for close by and a plain one (lo) for further
// away; Low uses the plain ones throughout. The number of a kind (SP) also tells the shader its colours and surface.
// The mesh's aux channel is 0 at the foot or in a hollow, 1 at growing tips and thin edges
// ============================================================================
const SP = { barrel: 0, vase: 1, bowl: 2, stag: 3, fan: 4, tubes: 5, table: 6, brain: 7, pillar: 8, leaf: 9, leather: 10, tree: 11, bush: 12, rubble: 13, rope: 14, ear: 15, ball: 16 };
const NPROP = 17, NTINY = 4, isSponge = (s) => s < 3 || s === 5 || s > 13; // small life: 0 urchin, 1 starfish, 2 anemone, 3 sea cucumber
// which kind stands at a spot: mostly the one that rules that patch of reef, with strangers in between
const CORALS = [[SP.stag, 0.18], [SP.table, 0.32], [SP.brain, 0.43], [SP.pillar, 0.53], [SP.leaf, 0.65], [SP.bush, 0.77], [SP.leather, 0.84], [SP.tree, 0.91], [SP.fan, 0.97], [SP.rubble, 1]];
const SPONGES = [[SP.barrel, 0.15], [SP.vase, 0.28], [SP.bowl, 0.39], [SP.tubes, 0.62], [SP.rope, 0.79], [SP.ear, 0.9], [SP.ball, 1]];
function spPick(coral, x, z) {
  const o = ihash(round(x * 50), round(z * 50), 9), u = o < 0.62 ? ihash(floor(x / 3.2), floor(z / 3.2), coral ? 5 : 6) : (o * 37.7) % 1;
  for (const [s, p] of coral ? CORALS : SPONGES) if (u < p) return s; return coral ? SP.stag : SP.tubes;
}
const nz3 = (v) => { const l = hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
// a sheet of nu x nv cells: f(u, v) -> [x, y, z, aux], both from 0 to 1; wrap joins u = 1 to u = 0
function sheet(m, nu, nv, f, wrap = false) {
  const id = [], U = wrap ? nu : nu + 1; for (let j = 0; j <= nv; j++) for (let i = 0; i < U; i++) id.push(m.v(...f(i / nu, j / nv)));
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * U + i, b = j * U + (i + 1) % U; m.quad(id[a], id[a + U], id[b + U], id[b]); }
}
// a finger with a rounded, knobbly end
function finger(m, a, d, len, r, sides, segs, knob, a0 = 0.2, a1 = 1) {
  const pts = [], n = segs + 1; let q = a, dir = d; for (let k = 0; k <= segs; k++) { pts.push(q); dir = nz3([dir[0] + rr(-knob, knob), dir[1] + rr(-0.02, knob), dir[2] + rr(-knob, knob)]); q = [q[0] + dir[0] * len / segs, q[1] + dir[1] * len / segs, q[2] + dir[2] * len / segs]; }
  const e = pts[segs], g = rr(0, 9); pts.push([e[0] + dir[0] * r * 0.55, e[1] + dir[1] * r * 0.55, e[2] + dir[2] * r * 0.55]);
  m.tube(pts, (k) => r * (k > segs ? 0.42 : (1 + knob * 0.9 * sin(k * 2.4 + g)) * (1 - 0.12 * k / n)), sides, true, (k) => mix(a0, a1, min(k / segs, 1)));
}
// branching coral. o: sides, segments, depth, branch radius, length, spread, flat (0 bushy .. 1 all in one plane)
function branches(m, o, root, dir, r, len, depth) {
  const pts = [root]; let q = root, d = dir; for (let i = 0; i < o.seg; i++) { d = nz3([d[0] + rr(-0.16, 0.16), d[1] + rr(0, 0.12), d[2] + rr(-0.16, 0.16) * (1 - o.flat)]); q = [q[0] + d[0] * len / o.seg, q[1] + d[1] * len / o.seg, q[2] + d[2] * len / o.seg]; pts.push(q); }
  const K = o.seg, D = o.depth + 1; if (!depth) pts.push([q[0] + d[0] * r * 2, q[1] + d[1] * r * 2, q[2] + d[2] * r * 2]);
  m.tube(pts, (k) => k > K ? r * 0.3 : r * (1 - 0.2 * k / K), o.sides, !depth, (k) => clamp((D - depth - 1 + min(k / K, 1)) / D, 0, 1)); if (!depth) return;
  const n = 2 + (rnd() < o.fork ? 1 : 0), w0 = rnd() * TAU; for (let i = 0; i < n; i++) { const w = w0 + i * TAU / n + rr(-0.5, 0.5), s = o.spread * rr(0.7, 1.2); let e; if (o.flat) { const t = (n > 2 ? i - 1 : i ? 0.6 : -0.6) * s * 1.3; e = [d[0] + t * d[1], d[1] - t * d[0] * 0.8, d[2] + rr(-0.06, 0.06)]; } else e = [d[0] + cos(w) * s, d[1] + 0.25, d[2] + sin(w) * s]; branches(m, o, q, nz3(e), r * 0.8, len * rr(0.72, 0.95), depth - 1); }
}
// a hollow body turned round the y axis with an uneven, torn lip; prof: [radius, height, aux]
function pot(prof, seg, lump, ribs, tear, sd) {
  const m = new Mesh(), top = prof.reduce((a, p) => max(a, p[1]), 0);
  sheet(m, seg, prof.length - 1, (u, v) => { const k = round(v * (prof.length - 1)), [r, h, ao] = prof[k], a = u * TAU, c = cos(a), s = sin(a), n = fbm(c * 1.6 + sd, h * 0.8, s * 1.6, 2) - 0.5, lip = pow(h / top, 4), t = (fbm(c * 2 + sd, 2, s * 2, 2) - 0.5) * tear * lip;
    const R = r * (1 + lump * n + ribs[1] * (1.4 * pow(abs(cos(ribs[0] * a / 2 + n)), 0.6) - 0.8) * (ao > 0.55 ? 1 : 0.4) + 0.12 * lip * sin(2 * a + sd)); return [c * R, h + t, s * R, ao]; }, true);
  return m;
}
function propMesh(sp, lo) {
  rseed(400 + sp); const m = new Mesh();
  if (sp === SP.barrel) return pot([[0.36, -0.12, 0.35], [0.4, 0.04, 0.6], [0.54, 0.24, 0.85], [0.61, 0.55, 0.95], [0.58, 0.88, 1], [0.52, 1.06, 1], [0.45, 1.12, 1], [0.38, 1.05, 0.7], [0.33, 0.85, 0.35], [0.26, 0.5, 0.12], [0, 0.32, 0.05]], lo ? 16 : 38, 0.32, [13, 0.13], 0.14, 3);
  if (sp === SP.vase) return pot([[0.17, -0.12, 0.35], [0.19, 0.1, 0.6], [0.25, 0.45, 0.85], [0.35, 0.95, 1], [0.42, 1.3, 1], [0.44, 1.47, 1], [0.39, 1.47, 1], [0.33, 1.25, 0.5], [0.24, 0.8, 0.16], [0, 0.5, 0.05]], lo ? 14 : 32, 0.4, [10, 0.09], 0.16, 8);
  if (sp === SP.bowl) return pot([[0.2, -0.12, 0.35], [0.24, 0.05, 0.55], [0.5, 0.2, 0.9], [0.74, 0.42, 1], [0.82, 0.55, 1], [0.78, 0.57, 1], [0.6, 0.4, 0.7], [0.36, 0.22, 0.4], [0, 0.16, 0.25]], lo ? 16 : 36, 0.3, [12, 0.04], 0.36, 5);
  if (sp === SP.tubes) { // a clump of chimneys grown together at the foot, thick walls, dark throats
    const n = lo ? 7 : 10, S = lo ? 7 : 14; for (let i = 0; i < n; i++) { const a = i * 2.4 + rr(-0.4, 0.4), r0 = 0.09 * sqrt(i) * 1.15, h = rr(0.4, 1.15) * (1 - 0.25 * r0), R = rr(0.075, 0.12), ln = rr(0.05, 0.32), g = rnd() * 9;
      const P = [[1.25, -0.08, 0.2], [1.05, h * 0.3, 0.55], [1, h * 0.65, 0.85], [1.12, h * 0.95, 1], [1.0, h, 1], [0.72, h * 0.985, 0.8], [0.6, h * 0.86, 0.25], [0.3, h * 0.6, 0.04]];
      sheet(m, S, P.length - 1, (u, v) => { const [q, y, ao] = P[round(v * 7)], b = u * TAU, w = 1 + 0.45 * (fbm(cos(b) * 1.4 + g, y * 1.5, sin(b) * 1.4, 2) - 0.5), c = ln * y; return [cos(a) * (r0 + c) + cos(b) * R * q * w, y + (ao > 0.75 ? 0.024 * sin(b * 2 + g) + 0.012 * sin(b * 5 + g * 2) : 0) * (y > h * 0.9 ? 1 : 0), sin(a) * (r0 + c) + sin(b) * R * q * w, ao]; }, true); }
    return m;
  }
  if (sp === SP.rope) { const n = lo ? 8 : 11; for (let i = 0; i < n; i++) { const a = i * 2.4, r0 = 0.05 * sqrt(i), t = rr(0.08, 0.5); finger(m, [cos(a) * r0, -0.08, sin(a) * r0], nz3([cos(a) * t, 1, sin(a) * t]), rr(0.55, 1.3), rr(0.034, 0.056), lo ? 4 : 8, lo ? 4 : 11, 0.17, 0.35, 1); } return m; }
  if (sp === SP.ear) { for (let i = 0; i < 3; i++) { const a0 = i * 2.1 + 0.3, R = rr(0.55, 0.85), g = rnd() * 9; for (const s of [0, 1]) sheet(m, lo ? 9 : 22, lo ? 4 : 11, (u, v) => { const a = a0 + (u - 0.5) * (1.6 + 0.8 * v), f = 0.12 * sin(u * 9 + g) * v * v, r = 0.08 + v * R * 0.45 + f + s * 0.035 * (1 - v * v), y = -0.08 + v * R * (1.25 - 0.55 * pow(abs(u * 2 - 1), 2.2)) + v * v * 0.13 * (fbm(u * 7, g, v, 2) - 0.5); return [cos(a) * r, y, sin(a) * r, mix(0.4, 1, v)]; }); } return m; }
  if (sp === SP.ball) { for (let i = 0; i < 4; i++) { const a = i * 1.9, d = i ? 0.3 : 0, R = i ? rr(0.18, 0.3) : 0.36, g = rnd() * 9, b = icosphere(lo ? 1 : 3, (x, y, z) => { const w = 1 + (fbm(x * 2 + g, y * 2, z * 2, 2) - 0.5) * 0.6, o = max(y - 0.86, 0) * 2.6; return [x * R * w + cos(a) * d, (y * 0.85 - o) * R * w + R * 0.5, z * R * w + sin(a) * d]; }), n = m.p.length / 3; for (let k = 0; k < b.p.length; k += 3) { const y = (b.p[k + 1] - R * 0.5) / R; m.v(b.p[k], b.p[k + 1], b.p[k + 2], clamp(0.55 + 0.6 * y, 0.2, 1)); } for (const k of b.i) m.i.push(k + n); } return m; }
  if (sp === SP.stag) { const o = { sides: lo ? 3 : 6, seg: lo ? 1 : 3, depth: 3, spread: 0.75, fork: 0.55, flat: 0 }; for (let i = 0; i < 4; i++) { const a = i * TAU / 4 + rr(-0.3, 0.3); branches(m, o, [cos(a) * 0.07, -0.08, sin(a) * 0.07], nz3([cos(a) * 0.75, 1, sin(a) * 0.75]), lo ? 0.05 : 0.046, 0.33, lo ? 2 + (i & 1) : 3); } return m; }
  if (sp === SP.fan) { const o = { sides: lo ? 3 : 4, seg: lo ? 1 : 2, depth: lo ? 5 : 6, spread: 0.72, fork: lo ? 0 : 0.22, flat: 1 }; branches(m, o, [0, -0.08, 0], [0, 1, 0], lo ? 0.034 : 0.03, 0.27, o.depth); return m; }
  if (sp === SP.table) { // a stalk under a broad, ragged plate, set with short upright branchlets
    const g = 4, edge = (a) => 0.78 * (1 + 0.5 * (fbm(cos(a) * 1.7 + g, 1, sin(a) * 1.7, 3) - 0.5)), top = (a, r) => 0.42 + 0.07 * r * r + 0.03 * sin(a * 3) * r + 0.05 * (fbm(cos(a) * r * 4, 3, sin(a) * r * 4, 2) - 0.5);
    m.tube([[0, -0.1, 0], [0.02, 0.12, 0], [0, 0.4, 0]], (k) => [0.17, 0.09, 0.22][k], lo ? 6 : 10, false, (k) => [0.2, 0.35, 0.3][k]);
    for (const s of [0, 1]) sheet(m, lo ? 18 : 40, lo ? 3 : 7, (u, v) => { const a = u * TAU, r = max(v, 0.02), R = edge(a); return [cos(a) * R * r, top(a, r) - s * 0.05 * (1.15 - v), sin(a) * R * r, s ? 0.25 + 0.3 * v : 0.62 + 0.38 * v * v]; }, true);
    for (let i = 0; i < (lo ? 34 : 190); i++) { const r = sqrt((i + 0.5) / (lo ? 34 : 190)), a = i * 2.39996, R = edge(a) * r * 0.97, y = top(a, r); m.tube([[cos(a) * R, y - 0.02, sin(a) * R], [cos(a) * (R + 0.02 * r), y + rr(0.035, 0.075), sin(a) * (R + 0.02 * r)]], (k) => (lo ? 0.034 : 0.018) * (k ? 0.45 : 1), lo ? 3 : 4, true, (k) => k ? 1 : 0.6); }
    return m;
  }
  if (sp === SP.brain) return ((b) => { b.p.forEach((_, i) => { if (i % 3 === 1) b.aux[i / 3 | 0] = clamp(0.35 + 0.9 * b.p[i], 0.2, 1); }); return b; })(icosphere(lo ? 2 : 4, (x, y, z) => { const w = 0.58 * (1 + 0.42 * (fbm(x * 1.3 + 5, y * 1.3, z * 1.3, 2) - 0.5)); return [x * w, max(y, -0.35) * w * 0.82 + 0.08, z * w]; }));
  if (sp === SP.pillar) { const n = lo ? 7 : 10; for (let i = 0; i < n; i++) { const a = i * 2.4, r0 = 0.12 * sqrt(i), t = 0.12 + 0.16 * r0; finger(m, [cos(a) * r0, -0.12, sin(a) * r0], nz3([cos(a) * t, 1, sin(a) * t]), rr(0.45, 0.95) * (1 - 0.5 * r0), rr(0.08, 0.12), lo ? 6 : 11, lo ? 3 : 7, 0.1, 0.3, 1); } return m; }
  if (sp === SP.leaf) { const n = lo ? 7 : 11; for (let i = 0; i < n; i++) { const a0 = i * 2.4, g = rnd() * 9, d = 0.06 + 0.05 * sqrt(i), R = rr(0.32, 0.62), op = rr(0.25, 0.75); sheet(m, lo ? 5 : 14, lo ? 3 : 7, (u, v) => { const a = a0 + (u - 0.5) * 1.5 * (0.5 + 0.7 * v), w = 0.07 * sin(u * 11 + g) * v * v, r = d + v * R * op + w, y = -0.06 + v * R * (1.05 - 0.7 * pow(abs(u * 2 - 1), 2)) + 0.05 * v * sin(u * 17 + g * 2); return [cos(a) * r, y, sin(a) * r, mix(0.15, 1, v)]; }); } return m; }
  if (sp === SP.leather) { // toadstool leather coral: a thick stalk, a soft folded cap
    const P = [[0.2, -0.12, 0.3], [0.16, 0.12, 0.45], [0.18, 0.3, 0.4], [0.36, 0.4, 0.5], [0.56, 0.46, 0.9], [0.62, 0.52, 1], [0.54, 0.56, 1], [0.34, 0.55, 0.8], [0.16, 0.5, 0.65], [0.01, 0.48, 0.6]];
    sheet(m, lo ? 16 : 40, 9, (u, v) => { const [r, y, ao] = P[round(v * 9)], a = u * TAU, e = sstep(0.25, 0.6, r); return [cos(a) * r * (1 + 0.16 * e * sin(a * 3 + 1) + 0.06 * e * sin(a * 7)), y + e * (0.11 * sin(a * 5 + 2) + 0.05 * sin(a * 9)), sin(a) * r * (1 + 0.16 * e * sin(a * 3 + 1)), ao]; }, true);
    if (!lo) for (let i = 0; i < 90; i++) { const r = 0.56 * sqrt((i + 0.5) / 90), a = i * 2.39996, e = sstep(0.25, 0.6, r), y = 0.5 + 0.06 * e + e * (0.11 * sin(a * 5 + 2) + 0.05 * sin(a * 9)); m.tube([[cos(a) * r, y - 0.01, sin(a) * r], [cos(a) * r * 1.05, y + rr(0.05, 0.08), sin(a) * r * 1.05]], (k) => k ? 0.011 : 0.006, 3, true, () => 1); }
    return m;
  }
  if (sp === SP.tree) { // soft tree coral: a fleshy, see-through trunk that forks, bunches of polyps at the ends
    const o = { sides: lo ? 4 : 8, seg: lo ? 1 : 2, depth: 2, spread: 0.85, fork: 0.7, flat: 0 }, tips = []; const save = m.tube.bind(m); m.tube = (p, r, s, c, a) => { if (c) tips.push(p[p.length - 1]); save(p, r, s, c, (k) => 0.3 + 0.3 * a(k)); };
    branches(m, o, [0, -0.1, 0], [0.05, 1, 0], 0.085, 0.34, 2); m.tube = save;
    for (const t of tips) for (let k = 0; k < (lo ? 2 : 6); k++) { const c = [t[0] + rr(-0.09, 0.09), t[1] + rr(-0.12, 0.05), t[2] + rr(-0.09, 0.09)], R = (lo ? 0.085 : 0.058) * rr(0.7, 1.25), b = icosphere(lo ? 0 : 1, (x, y, z) => { const w = R * (1 + (lo ? 0 : 0.5 * (ihash(round(x * 90), round(y * 90), round(z * 90)) - 0.5))); return [x * w + c[0], y * w + c[1], z * w + c[2]]; }), n = m.p.length / 3; for (let q = 0; q < b.p.length; q += 3) m.v(b.p[q], b.p[q + 1], b.p[q + 2], 0.85 + 0.15 * (b.p[q + 1] > c[1] ? 1 : -1)); for (const q of b.i) m.i.push(q + n); }
    return m;
  }
  if (sp === SP.bush) { const n = lo ? 30 : 74; for (let i = 0; i < n; i++) { const y = 1 - 0.92 * (i + 0.5) / n, r = sqrt(1 - y * y), a = i * 2.39996, d = nz3([cos(a) * r + rr(-0.1, 0.1), y + 0.1, sin(a) * r + rr(-0.1, 0.1)]), L = rr(0.36, 0.5), q = rr(0.034, 0.05) * (lo ? 1.4 : 1); m.tube([[d[0] * 0.05, 0, d[2] * 0.05], [d[0] * L * 0.6, d[1] * L * 0.6, d[2] * L * 0.6], [d[0] * L, d[1] * L, d[2] * L], [d[0] * (L + 0.02), d[1] * (L + 0.02), d[2] * (L + 0.02)]], (k) => q * [0.6, 0.85, 1.15, 0.6][k], lo ? 3 : 6, true, (k) => [0.05, 0.4, 0.95, 1][k]); } return m; }
  // rubble: broken staghorn, dead sticks lying in a heap
  const n = lo ? 12 : 26; for (let i = 0; i < n; i++) { const a = rnd() * TAU, d = sqrt(rnd()) * 0.5, b = rnd() * TAU, L = rr(0.14, 0.42), p = [cos(a) * d, 0.12 * (1 - d) + rr(0, 0.05), sin(a) * d], e = [cos(b), rr(-0.15, 0.3), sin(b)], r = rr(0.022, 0.04); finger(m, p, nz3(e), L, r, lo ? 3 : 5, lo ? 1 : 3, 0.12, 0.35, 0.8); if (rnd() < 0.6) finger(m, [p[0] + e[0] * L * 0.5, p[1] + e[1] * L * 0.5, p[2] + e[2] * L * 0.5], nz3([e[2] + e[0] * 0.5, rr(0.1, 0.6), -e[0] + e[2] * 0.5]), L * 0.4, r * 0.8, lo ? 3 : 5, lo ? 1 : 2, 0.1, 0.35, 0.8); }
  return m;
}
// small bottom life, about 1 m across; instances are 0.1 to 0.4 m
function tinyMesh(k, lo) {
  rseed(440 + k); const m = new Mesh();
  if (k === 0) { // long-spined urchin
    const b = icosphere(lo ? 1 : 2, (x, y, z) => [x * 0.3, y * 0.2 + 0.14, z * 0.3]); m.p = b.p; m.i = b.i; m.aux = b.p.filter((_, i) => i % 3 === 0).map(() => 0.1);
    const n = lo ? 34 : 120; for (let i = 0; i < n; i++) { const y = 1 - 1.25 * (i + 0.5) / n, r = sqrt(1 - y * y), a = i * 2.39996, d = nz3([cos(a) * r + rr(-0.12, 0.12), y + rr(-0.1, 0.12), sin(a) * r + rr(-0.12, 0.12)]), L = rr(0.55, 1) * (y < 0 ? 0.6 : 1); m.tube([[d[0] * 0.26, 0.14 + d[1] * 0.17, d[2] * 0.26], [d[0] * L, 0.14 + d[1] * L * 0.9, d[2] * L]], (q) => (lo ? 0.024 : 0.015) * (q ? 0.15 : 1), 3, false, (q) => 0.3 + 0.7 * q); } return m;
  }
  if (k === 1) { // starfish: five tapering arms that lie over the ground
    const R = (a) => { const q = abs(((a / TAU * 5) % 1 + 1) % 1 - 0.5) * 2; return 0.2 + 0.72 * pow(q, 3.2) + 0.08 * q; };
    sheet(m, lo ? 30 : 80, lo ? 3 : 6, (u, v) => { const a = u * TAU, r = R(a) * max(v, 0.01), q = R(a), h = 0.13 * sqrt(max(1 - v * v, 0)) * (1 - 0.55 * r) ; return [cos(a + 0.25 * r) * r, 0.02 + h, sin(a + 0.25 * r) * r, mix(1, 0.5, v) * min(1, q + 0.3)]; }, true); return m;
  }
  if (k === 2) { // anemone: a short column, a mouth, rings of tentacles
    sheet(m, lo ? 8 : 16, 3, (u, v) => { const a = u * TAU, i = round(v * 3); return [cos(a) * [0.3, 0.24, 0.34, 0.02][i], [-0.1, 0.15, 0.32, 0.26][i], sin(a) * [0.3, 0.24, 0.34, 0.02][i], [0.2, 0.35, 0.5, 0.3][i]]; }, true);
    const n = lo ? 26 : 84; for (let i = 0; i < n; i++) { const q = sqrt((i + 6) / (n + 6)), a = i * 2.39996, t = 0.25 + 0.95 * q, L = rr(0.4, 0.62), P = []; for (let j = 0; j <= (lo ? 2 : 4); j++) { const s = j / (lo ? 2 : 4), c = t * (0.6 + 0.7 * s), r = 0.32 * q + L * s * sin(c) * 0.8; P.push([cos(a + 0.3 * s) * r, 0.3 + L * s * cos(c * 0.9), sin(a + 0.3 * s) * r]); } m.tube(P, (j) => (lo ? 0.034 : 0.024) * (j === P.length - 1 ? 0.85 : 1 - 0.25 * j / P.length), lo ? 3 : 5, true, (j) => 0.4 + 0.6 * j / (P.length - 1)); } return m;
  }
  const P = [], K = lo ? 6 : 12; for (let i = 0; i <= K; i++) { const s = i / K; P.push([s - 0.5, 0.1 + 0.02 * sin(s * 7), 0.12 * sin(s * 3.4)]); } // sea cucumber
  m.tube(P, (i) => 0.125 * pow(max(sin(PI * clamp((i + 0.35) / (K + 0.7), 0, 1)), 0), 0.45), lo ? 6 : 12, true, () => 0.8);
  if (!lo) for (let i = 0; i < 60; i++) { const s = rr(0.06, 0.94), a = rr(-0.2, PI + 0.2), r = 0.12 * pow(sin(PI * s), 0.45), c = [s - 0.5, 0.1 + 0.02 * sin(s * 7), 0.12 * sin(s * 3.4)], d = [0, sin(a), cos(a)]; m.tube([[c[0], c[1] + d[1] * r * 0.9, c[2] + d[2] * r * 0.9], [c[0] + rr(-0.01, 0.01), c[1] + d[1] * (r + 0.05), c[2] + d[2] * (r + 0.05)]], (q) => q ? 0.004 : 0.017, 4, false, (q) => 0.7 + 0.3 * q); }
  return m;
}
