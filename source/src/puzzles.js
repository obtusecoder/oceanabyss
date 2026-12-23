// ============================================================================
// the four air chambers: a beach out of the water, an old expedition's lamps, glow-worms on the ceiling and a puzzle that
// guards a relic. Chamber frame: u inland from the water, v to the side, h above the dry floor (metres).
// ============================================================================
const PZ = { m: null, parts: [], items: [], blocks: [[], [], [], []], act: -1, solved: [0, 0, 0, 0], open: [0, 0, 0, 0], lamps: [], prompt: null, beams: new Float32Array(8 * 8), worms: null, t: 0 };
const LAMP = new Float32Array(32), PINST = new Float32Array(8 * 96);
const chW = (c, u, v, h) => { const C = CAVE.ch[c]; return [C.x + C.dx * u - C.dz * v, C.W + 1.12 + h, C.z + C.dz * u + C.dx * v]; };
const chYaw = (c) => atan2(-CAVE.ch[c].dz, CAVE.ch[c].dx);
// a movable piece: geometry range r, chamber c, place and turn
function part(r, c, u, v, h, ry = 0, rz = 0) { const i = PZ.parts.length; PZ.parts.push({ r, c, u, v, h, ry, rz }); pose(i); return i; }
function pose(i, d) { const p = PZ.parts[i]; if (d) Object.assign(p, d); const w = chW(p.c, p.u, p.v, p.h), q = qMul(qAxis(0, 1, 0, chYaw(p.c) + p.ry), qAxis(0, 0, 1, p.rz)); PINST.set([w[0], w[1], w[2], 1, q[0], q[1], q[2], q[3]], i * 8); if (PZ.buf) Q.writeBuffer(PZ.buf, i * 32, PINST, i * 8, 8); }
const NOTE = [392, 493.9, 587.3, 740], HUE = [[1, 0.32, 0.2], [1, 0.75, 0.25], [0.35, 1, 0.5], [0.35, 0.6, 1]];
function animalSign(m, k, s) { // raised emblem in the x-y plane, facing +z
  const T = (P, r = 0.028) => m.tube(P.map(([x, y]) => [x * s, y * s, 0]), r * s, 6), arc = (cx, cy, rx, ry, a, b, n = 14) => Array.from({ length: n + 1 }, (_, i) => { const t = a + (b - a) * i / n; return [cx + cos(t) * rx, cy + sin(t) * ry]; });
  if (k === 0) { T(arc(0, 0, 0.36, 0.26, 0, TAU)); T(arc(0, 0, 0.17, 0.13, 0, TAU)); for (const [x, y, u, v] of [[0.22, 0.2, 0.48, 0.42], [-0.22, 0.2, -0.48, 0.42], [0.22, -0.2, 0.42, -0.4], [-0.22, -0.2, -0.42, -0.4]]) T([[x, y], [(x + u) / 2 + 0.06 * Math.sign(x), (y + v) / 2], [u, v]], 0.045); T(arc(0, 0.36, 0.09, 0.11, 0, TAU, 10)); } // turtle
  else if (k === 1) { T([[-0.5, 0.05], [-0.2, 0.2], [0.15, 0.16], [0.52, 0], [0.15, -0.14], [-0.2, -0.12], [-0.5, 0.05]]); T([[-0.5, 0.05], [-0.66, 0.3], [-0.56, 0.04], [-0.64, -0.16], [-0.5, 0.05]]); T([[-0.1, 0.19], [-0.02, 0.42], [0.1, 0.17]]); T([[0.05, -0.13], [-0.08, -0.34], [0.18, -0.12]]); } // shark
  else if (k === 2) { T([[0, 0.3], [0.2, 0.2], [0.58, 0.02], [0.2, -0.1], [0, -0.2], [-0.2, -0.1], [-0.58, 0.02], [-0.2, 0.2], [0, 0.3]]); T([[0, -0.2], [0.03, -0.42], [-0.03, -0.62]], 0.02); T([[-0.08, 0.3], [-0.1, 0.42]]); T([[0.08, 0.3], [0.1, 0.42]]); } // ray
  else { T(arc(0, 0, 0.2, 0.26, 0, PI)); T([[-0.2, 0], [0.2, 0]]); for (const x of [-0.17, -0.08, 0.02, 0.11, 0.18]) T([[x, 0], [x + 0.06, -0.2], [x - 0.04, -0.36], [x + 0.03, -0.55]], 0.02); } // jellyfish
}
function buildPuzzles(m) {
  const range = (f) => { const a = m.i.length; f(); return [a, m.i.length - a]; }, blk = (c, u, v, r, h = 1.2) => PZ.blocks[c].push([u, v, r, h]);
  const item = (c, u, v, h, label, use) => PZ.items.push({ c, p: chW(c, u, v, h), label, use });
  const at = (c, u, v, h, ry, f) => m.at(...chW(c, u, v, h), chYaw(c) + ry, 0, 0, 1, f);
  // fixed furniture of every chamber: work lamps on tripods, crates, rope, the relic's plinth
  const plinth = range(() => { m.set(MARBLE, 0.6); m.lathe([[0.62, -0.3], [0.62, 0.14], [0.62, 0.14], [0.5, 0.2], [0.42, 0.24], [0.38, 0.8], [0.46, 0.86], [0.46, 0.86], [0.52, 0.9], [0.52, 1], [0.52, 1], [0, 1]], [0, 0, 0], [0, 1, 0], 24); });
  const cage = range(() => { m.set(BRASS, 0.4); for (let k = 0; k < 10; k++) { const a = k / 10 * TAU, P = []; for (let j = 0; j <= 8; j++) { const t = j / 8; P.push([cos(a) * 0.4 * cos(max(0, t - 0.5) * PI * 0.98), 0.98 + (t < 0.5 ? t * 1.2 : 0.6 + 0.4 * sin((t - 0.5) * PI)), sin(a) * 0.4 * cos(max(0, t - 0.5) * PI * 0.98)]); } m.tube(P, 0.022, 6); } for (const y of [1.0, 1.55]) m.lathe([[0.38, y], [0.43, y], [0.43, y], [0.43, y + 0.05], [0.43, y + 0.05], [0.38, y + 0.05]], [0, 0, 0], [0, 1, 0], 24); });
  PZ.cage = []; for (let c = 0; c < 4; c++) {
    part(plinth, c, 16, 0, 0); blk(c, 16, 0, 0.7); PZ.cage.push(part(cage, c, 16, 0, 0));
    for (const [u, v] of [[3, 7.5], [12.5, -9.5]]) { at(c, u, v, -0.05, v > 0 ? 2.4 : -0.6, () => { m.set(IRON, 0.3); for (let k = 0; k < 3; k++) { const a = k / 3 * TAU; m.beam([[0, 1.35, 0], [cos(a) * 0.55, 0, sin(a) * 0.55]], 0.04, 0.04, [0, 0, 1], 0.006); } m.set(BRASS, 0.7); m.lathe([[0.05, -0.2], [0.13, -0.16], [0.2, 0.06], [0.22, 0.14], [0.2, 0.15]], [0, 1.6, 0], nrm3([1, -0.1, 0]), 18); m.set(13, 0.9); m.lathe([[0.19, 0.1], [0, 0.1]], [0, 1.6, 0], nrm3([1, -0.1, 0]), 18); m.set(OAK, 0.3); m.rope([0, 1.4, 0.05], [-1.4, 0.03, 0.9], 0.3, 0.014, 8, 4); }); PZ.lamps.push([c, ...chW(c, u + (v > 0 ? 0.1 : 0.2), v - Math.sign(v) * 0.4, 1.6)]); blk(c, u, v, 0.4); }
    at(c, 1.5, 6.2, 0, 0.4, () => { m.set(DECK); for (const [x, y, z, s] of [[0, 0, 0, 0.42], [0.95, 0, 0.25, 0.36], [0.2, 0.84, 0.05, 0.3]]) { m.box(x - s, y, z - s, x + s, y + s * 2, z + s, 0.02); m.set(OAK); for (const q of [-1, 1]) { m.box(x - s - 0.02, y + s * 0.5, z + q * s - 0.02, x + s + 0.02, y + s * 0.5 + 0.09, z + q * s + 0.02); } m.set(DECK); } }); blk(c, 1.5, 6.2, 0.9);
    at(c, 5, 7.6, 0.02, 0, () => { m.set(ROPE); for (let j = 0; j < 3; j++) { const P = []; for (let k = 0; k <= 18; k++) { const a = k / 18 * TAU; P.push([cos(a) * 0.34, 0.05 + j * 0.07, sin(a) * 0.34]); } m.tube(P, 0.036, 6); } });
    // broken columns and paving
    for (let k = 0; k < 7; k++) { const a = -1.9 + k * 0.63, u = 8.5 + cos(a) * 11.2, v = sin(a) * 11.2; if (u < 1 || hypot(u, v) > 18.5) continue; at(c, u, v, -0.3, k, () => { m.set(MARBLE, rnd()); const h = [3.4, 1.2, 4.2, 2.6, 4.2, 0.9, 3][k]; m.lathe([[0.62, 0], [0.62, 0.25], [0.62, 0.25], [0.48, 0.32], [0.44, h], [0.44, h], [0, h + 0.05]], [0, 0, 0], [0, 1, 0], 20, 0); }); blk(c, u, v, 0.62, 3); }
    for (let i = 0; i < 9; i++) for (let j = -4; j <= 4; j++) { if (rnd() < 0.16) continue; at(c, 3.6 + i * 1.5, j * 1.5, -0.16 + rr(-0.02, 0.025), rr(-0.02, 0.02), () => { m.set(MARBLE, rnd()); stoneBox(m, -0.72, 0, -0.72, 0.72, 0.18, 0.72, 0.03, 0.04, 'xXYzZ', true); }); }
  }
  // ---- 0: bells. Ring the small pull to hear the tune, then play it back
  { const frame = (c, u, v) => { at(c, u, v, 0, 0, () => { m.set(OAK, 0.4); for (const s of [-1, 1]) { m.box(-0.1, -0.1, s * 0.62 - 0.1, 0.1, 2.3, s * 0.62 + 0.1, 0.02); m.beam([[0, 0.5, s * 0.62], [-0.55, -0.1, s * 0.62]], 0.12, 0.12, [0, 0, 1]); m.beam([[0, 0.5, s * 0.62], [0.55, -0.1, s * 0.62]], 0.12, 0.12, [0, 0, 1]); } m.box(-0.12, 2.25, -0.85, 0.12, 2.47, 0.85, 0.025); }); blk(c, u, v, 0.75, 2.4); };
    PZ.bell = [0, 1, 2, 3].map((k) => { const s = [1, 0.84, 0.71, 0.6][k], r = range(() => { m.set(BRASS, 0.35 + k * 0.1); m.lathe([[0.03, 0.05], [0.09, 0], [0.24, -0.08], [0.27, -0.2], [0.27, -0.2], [0.29, -0.22], [0.27, -0.24], [0.29, -0.5], [0.36, -0.72], [0.46, -0.85], [0.44, -0.87], [0.3, -0.68], [0.24, -0.4], [0, -0.1]].map(([a, b]) => [a * s, b * s]), [0, 0, 0], [0, 1, 0], 26); m.set(IRON); m.lathe([[0, -0.95], [0.07, -0.9], [0.07, -0.82], [0.02, -0.76], [0.02, -0.15]].map(([a, b]) => [a * s, b * s]), [0, 0, 0], [0, 1, 0], 9); m.set(13, 0.02 + k * 0.1); m.lathe([[0.3 * s, -0.33 * s], [0.31 * s, -0.36 * s], [0.3 * s, -0.39 * s]], [0, 0, 0], [0, 1, 0], 26); }), v = -4.8 + k * 3.2; frame(0, 10, v); item(0, 10, v, 1.7, 'Ring the bell', () => ring(k)); return part(r, 0, 10, v, 2.2); });
    at(0, 5.6, 0, 0, 0, () => { m.set(MARBLE, 0.4); stoneBox(m, -0.3, -0.1, -0.3, 0.3, 0.95, 0.3, 0.03); stoneBox(m, -0.38, 0.95, -0.38, 0.38, 1.06, 0.38, 0.03); m.set(BRASS); m.lathe([[0.12, 1.06], [0.1, 1.12], [0.03, 1.16], [0.03, 1.3], [0.07, 1.36], [0, 1.42]], [0, 0, 0], [0, 1, 0], 14); }); blk(0, 5.6, 0, 0.55); item(0, 5.6, 0, 1.3, 'Listen to the tune', () => { if (PZ.solved[0]) return; PZ.play = 0; PZ.pt = 0.3; PZ.inp = []; });
    PZ.tune = [2, 0, 3, 1, 0].map((k) => (k + new Date().getDate()) % 4); PZ.inp = []; PZ.play = -1; PZ.sw = [0, 0, 0, 0]; }
  // ---- 1: mirrors. Turn them to carry the light to the crystal
  { PZ.mir = [[9, -5], [9, 1.5], [13.2, 1.5]].map(([u, v], k) => { at(1, u, v, 0, 0, () => { m.set(MARBLE, 0.5); m.lathe([[0.4, -0.1], [0.4, 0.1], [0.4, 0.1], [0.2, 0.16], [0.17, 0.85], [0.24, 0.92], [0.24, 0.98], [0, 0.98]], [0, 0, 0], [0, 1, 0], 18); }); blk(1, u, v, 0.5); const r = k ? PZ.parts[PZ.mir0].r : range(() => { m.set(BRASS, 0.5); m.lathe([[0.12, 0.98], [0.12, 1.04], [0.03, 1.06], [0.03, 1.08]], [0, 0, 0], [0, 1, 0], 12); const P = []; for (let j = 0; j <= 28; j++) { const a = j / 28 * TAU; P.push([0, 1.45 + sin(a) * 0.4, cos(a) * 0.4]); } m.tube(P, 0.035, 8); m.set(GLASS, 0.5); for (const s of [-1, 1]) m.lathe([[0.38, 0], [0, 0.004]], [s * 0.012, 1.45, 0], [s, 0, 0], 28); }), i = part(r, 1, u, v, 0, 0); if (!k) PZ.mir0 = i; item(1, u, v, 1.45, 'Turn the mirror', () => { if (PZ.solved[1]) return; PZ.ma[k] = (PZ.ma[k] + 1) % 8; click(); }); return { u, v, i, a: 0 }; }); PZ.ma = [1, 6, 4];
    at(1, 2.6, -5, 0, 0, () => { m.set(MARBLE, 0.3); m.lathe([[0.45, -0.1], [0.45, 0.12], [0.45, 0.12], [0.25, 0.2], [0.22, 1.1], [0.22, 1.1], [0, 1.1]], [0, 0, 0], [0, 1, 0], 16); m.set(BRASS, 0.8); m.lathe([[0.08, -0.3], [0.17, -0.25], [0.17, 0.05], [0.22, 0.12], [0.22, 0.16], [0.18, 0.16]], [0, 1.45, 0], [1, 0, 0], 18); m.set(IRON); m.box(-0.05, 1.08, -0.05, 0.05, 1.32, 0.05); m.set(13, 0.9); m.lathe([[0.17, 0.1], [0, 0.1]], [0, 1.45, 0], [1, 0, 0], 18); }); blk(1, 2.6, -5, 0.5);
    at(1, 13.2, -6.4, 0, 0, () => { m.set(MARBLE, 0.7); m.lathe([[0.45, -0.1], [0.45, 0.15], [0.45, 0.15], [0.28, 0.22], [0.26, 1.05], [0.34, 1.12], [0.34, 1.18], [0, 1.18]], [0, 0, 0], [0, 1, 0], 16); m.set(13, 0.55); for (let k = 0; k < 6; k++) { const a = k * 1.05, l = k ? 0.32 : 0.55; m.lathe([[0.06, 0], [0.075, l * 0.7], [0, l]], [cos(a) * (k ? 0.12 : 0), 1.17, sin(a) * (k ? 0.12 : 0)], nrm3([cos(a) * (k ? 0.45 : 0), 1, sin(a) * (k ? 0.45 : 0)]), 6); } }); blk(1, 13.2, -6.4, 0.5); }
  // ---- 2: columns. Three wheels, each lifting some of them; all must meet the gold line
  { const col = range(() => { m.set(MARBLE, 0.45); m.lathe([[0.5, -3.4], [0.5, 0], [0.5, 0], [0.56, 0.03], [0.56, 0.2], [0.56, 0.2], [0, 0.2]], [0, 0, 0], [0, 1, 0], 22); m.set(GILT, 0.7); m.lathe([[0.5, -0.12], [0.53, -0.1], [0.53, -0.04], [0.5, -0.02]], [0, 0, 0], [0, 1, 0], 22); }); PZ.col = [-3.4, 0, 3.4].map((v) => { blk(2, 12.6, v, 0.65, 4); return part(col, 2, 12.6, v, 0.5); });
    at(2, 13.5, 0, 0, 0, () => { m.set(MARBLE, 0.2); for (const v of [-5.1, 5.1]) stoneBox(m, -0.3, -0.2, v - 0.3, 0.3, 3.7, v + 0.3, 0.05); m.set(GILT, 0.6); m.beam([[-0.32, 2.95, -5.1], [-0.32, 2.95, 5.1]], 0.05, 0.12, [0, 1, 0], 0.01); }); for (const v of [-5.1, 5.1]) blk(2, 13.5, v, 0.5, 4);
    const whl = range(() => { m.set(IRON, 0.3); const P = []; for (let j = 0; j <= 26; j++) { const a = j / 26 * TAU; P.push([0, sin(a) * 0.4, cos(a) * 0.4]); } m.tube(P, 0.035, 8); for (let k = 0; k < 5; k++) { const a = k / 5 * TAU; m.tube([[0, 0, 0], [0, sin(a) * 0.4, cos(a) * 0.4]], 0.024, 6); } m.lathe([[0, -0.08], [0.08, -0.06], [0.08, 0.06], [0, 0.08]], [0, 0, 0], [1, 0, 0], 12); m.set(OCHRE, 0.9); m.lathe([[0, -0.05], [0.05, 0], [0, 0.05]], [-0.04, 0.4, 0], [1, 0, 0], 8); });
    PZ.whl = [-3.2, 0, 3.2].map((v, k) => { at(2, 6.6, v, 0, 0, () => { m.set(IRON, 0.8); m.box(-0.12, -0.1, -0.2, 0.12, 1.25, 0.2, 0.03); m.lathe([[0.05, -0.4], [0.05, 0]], [0, 1.1, 0], [1, 0, 0], 8); m.set(GILT); for (let j = 0; j <= k; j++) m.box(-0.14, 0.3 + j * 0.14, -0.1, -0.1, 0.38 + j * 0.14, 0.1, 0.005); }); blk(2, 6.6, v, 0.4); item(2, 6.4, v, 1.1, 'Turn the wheel', () => { if (PZ.solved[2]) return; for (let q = 0; q < 3; q++) if (WM[k][q]) PZ.lv[q] = (PZ.lv[q] + 1) % 4; PZ.wt[k] += PI / 2; click(); sfx |= 8; }); return part(whl, 2, 6.2, v, 1.1); });
    const WM = [[1, 1, 0], [0, 1, 1], [1, 1, 1]]; PZ.lv = [1, 0, 2]; PZ.lh = [1, 0, 2]; PZ.wt = [0, 0, 0]; PZ.wa = [0, 0, 0]; }
  // ---- 3: animals. The mural shows who lives where, from the sunlit surface down; set the four stones to match
  { const perm = [[0, 2, 1, 3], [2, 0, 3, 1], [1, 3, 0, 2], [3, 1, 2, 0]][(rnd() * 4) | 0]; PZ.perm = perm; PZ.di = [0, 1, 2, 3].map((k) => (perm[k] + 1 + k) % 4); PZ.da = PZ.di.map((d) => d * PI / 2); PZ.daT = [...PZ.da];
    const cube = range(() => { m.set(MARBLE, 0.55); stoneBox(m, -0.46, 0, -0.46, 0.46, 0.92, 0.46, 0.05); for (let k = 0; k < 4; k++) m.at(0, 0, 0, k * PI / 2, 0, 0, 1, () => m.at(-0.475, 0.47, 0, -PI / 2, 0, 0, 1, () => { m.set(GILT, 0.8); animalSign(m, k, 0.6); })); });
    PZ.dial = [-4.8, -1.6, 1.6, 4.8].map((v, k) => { at(3, 9.5, v, 0, 0, () => { m.set(MARBLE, 0.3); m.lathe([[0.66, -0.2], [0.66, 0.12], [0.66, 0.12], [0.5, 0.2], [0.5, 0.62], [0.6, 0.7], [0.6, 0.78], [0.6, 0.78], [0, 0.78]], [0, 0, 0], [0, 1, 0], 24); m.set(GILT); for (let j = 0; j <= k; j++) m.beam([[-0.52, 0.4, -0.15 + j * 0.1], [-0.52, 0.56, -0.15 + j * 0.1]], 0.03, 0.03, [1, 0, 0], 0.004); }); blk(3, 9.5, v, 0.75, 2); item(3, 9.2, v, 1.3, 'Turn the stone', () => { if (PZ.solved[3]) return; PZ.di[k] = (PZ.di[k] + 1) % 4; PZ.daT[k] += PI / 2; click(); sfx |= 8; }); return part(cube, 3, 9.5, v, 0.8, PZ.da[k]); });
    // the mural: a standing slab by the shore, waves carved along its top, one to four strokes beside each animal
    at(3, 4.6, -6.6, 0, 0.75, () => { m.set(MARBLE, 0.35); stoneBox(m, -0.18, -0.2, -1.1, 0.18, 3.9, 1.1, 0.06); m.at(-0.2, 0, 0, -PI / 2, 0, 0, 1, () => { m.set(GILT, 0.8); for (const y of [3.62, 3.5]) { const P = []; for (let j = 0; j <= 30; j++) P.push([-0.95 + j * 1.9 / 30, y + 0.05 * sin(j * 1.25), 0]); m.tube(P, 0.018, 6); } for (let k = 0; k < 4; k++) m.at(0.12, 3.0 - k * 0.82, 0, 0, 0, 0, 1, () => { animalSign(m, perm[k], 0.62); m.set(GILT, 0.8); for (let j = 0; j <= k; j++) m.box(-0.86 + j * 0.09, -0.12, -0.01, -0.82 + j * 0.09, 0.12, 0.02, 0.004); }); }); }); blk(3, 4.6, -6.6, 1.1, 4); }
}
let toneQ = 0; const click = () => { sfx |= 16; };
function ring(k) { PZ.sw[k] = 1; PZ.fl = k; PZ.ft = 1; if (chimeNow) chimeNow(NOTE[k]); if (PZ.play >= 0 || PZ.solved[0]) return; PZ.inp.push(k); const n = PZ.inp.length; if (PZ.inp[n - 1] !== PZ.tune[n - 1]) { PZ.inp = []; PZ.bad = 0.9; } else if (n === PZ.tune.length) solve(0, 0.8); }
function solve(c, wait = 0) { if (PZ.solved[c]) return; PZ.solved[c] = 1; PZ.sd = wait; PZ.sc = c; }
// solved before (from the save): open without ceremony
function puzzleRestore(c) { PZ.solved[c] = 1; PZ.open[c] = 1; pose(PZ.cage[c], { h: -2.2 }); }
// traces the lamp's ray over the mirrors: returns true when it ends in the crystal; writes the beam segments
function traceBeam() {
  let u = 2.8, v = -5, du = 1, dv = 0, last = -1, hit = false, n = 0; const B = PZ.beams; B.fill(0);
  for (let s = 0; s < 6; s++) {
    let bt = 15, bk = -1; const cand = [...PZ.mir.map((q) => [q.u, q.v]), [13.2, -6.4]];
    cand.forEach(([a, b], k) => { if (k === last) return; const t = (a - u) * du + (b - v) * dv, e = abs((a - u) * dv - (b - v) * du); if (t > 0.3 && t < bt && e < 0.34) { bt = t; bk = k; } });
    if (bk < 0) for (bt = 0.5; bt < 15; bt += 0.25) { const w = chW(1, u + du * bt, v + dv * bt, 1.45); if (caveD(...w) > -0.05) break; }
    const a = chW(1, u, v, 1.45), b = chW(1, u + du * bt, v + dv * bt, 1.45); B.set([...a, 0.05, ...b, 1], n++ * 8); if (bk < 0) break; u += du * bt; v += dv * bt; if (bk === 3) { hit = true; break; }
    const an = PZ.ma[bk] * PI / 8, nu = cos(an), nv = -sin(an), d = du * nu + dv * nv; if (abs(d) < 0.12) break; du -= 2 * d * nu; dv -= 2 * d * nv; last = bk;
  }
  return hit;
}
// once a frame while a chamber is near: animation, checks, the lamps, what the diver could use
function puzzleTick(dt) {
  const c = PZ.act; PZ.t += dt; const set = (i, p, r, col, k) => { LAMP[i * 8] = p[0]; LAMP[i * 8 + 1] = p[1]; LAMP[i * 8 + 2] = p[2]; LAMP[i * 8 + 3] = r; for (let q = 0; q < 3; q++) LAMP[i * 8 + 4 + q] = col[q] * k; };
  const L = PZ.lamps; for (let j = 0; j < 2; j++) { const l = L[c * 2 + j]; LAMP[j * 8] = l[1]; LAMP[j * 8 + 1] = l[2]; LAMP[j * 8 + 2] = l[3]; LAMP[j * 8 + 3] = 26; const k = 3 * (0.93 + 0.05 * sin(PZ.t * 9 + j * 3) + 0.04 * sin(PZ.t * 2.3 + j * 5)); LAMP[j * 8 + 4] = k; LAMP[j * 8 + 5] = k * 0.58; LAMP[j * 8 + 6] = k * 0.24; }
  LAMP[19] = 0; const ez = 1 - exp(-dt * 5);
  if (c === 0) {
    if (PZ.play >= 0 && (PZ.pt -= dt) <= 0) { if (PZ.play < PZ.tune.length) { const k = PZ.tune[PZ.play++]; PZ.sw[k] = 1; PZ.fl = k; PZ.ft = 1; if (chimeNow) chimeNow(NOTE[k]); PZ.pt = 0.85; } else PZ.play = -1; }
    if (PZ.bad > 0 && (PZ.bad -= dt) <= 0) { PZ.play = -1; sfx |= 8; }
    for (let k = 0; k < 4; k++) if (PZ.sw[k] > 0.004) { PZ.sw[k] *= exp(-dt * 0.9); const p = PZ.parts[PZ.bell[k]]; p.rz = 0.42 * PZ.sw[k] * sin(PZ.t * 5.2); pose(PZ.bell[k]); }
    if (PZ.ft > 0.01) { PZ.ft *= exp(-dt * 2.6); set(2, chW(0, 9.2, -4.8 + PZ.fl * 3.2, 1.7), 14, HUE[PZ.fl], 14 * PZ.ft); }
  } else if (c === 1) {
    for (let k = 0; k < 3; k++) { const q = PZ.mir[k]; let d = PZ.ma[k] * PI / 8 - q.a; if (d < -0.01) d += PI; if (abs(d) > 0.002) { q.a = (q.a + d * ez) % (2 * PI); pose(q.i, { ry: q.a }); PZ.dirty = 1; } }
    if (PZ.dirty !== 0) { const hit = traceBeam(); Q.writeBuffer(PZ.bb, 0, PZ.beams); PZ.lit = hit; PZ.dirty = 0; if (hit && !PZ.solved[1]) solve(1, 1); }
    set(2, chW(1, 13.2, -6, 1.6), 16, [0.5, 0.8, 1], PZ.lit ? 11 : 0.4);
  } else if (c === 2) {
    for (let k = 0; k < 3; k++) { const h = PZ.lh[k] + (PZ.lv[k] - PZ.lh[k]) * (1 - exp(-dt * 2.2)); if (abs(h - PZ.lh[k]) > 1e-4) { PZ.lh[k] = h; pose(PZ.col[k], { h: 0.42 + h * 0.86 }); } const a = PZ.wa[k] + (PZ.wt[k] - PZ.wa[k]) * ez; if (abs(a - PZ.wa[k]) > 1e-3) { PZ.wa[k] = a; const p = PZ.parts[PZ.whl[k]], w = chW(2, p.u, p.v, p.h), q = qMul(qAxis(0, 1, 0, chYaw(2)), qAxis(1, 0, 0, a)); PINST.set([w[0], w[1], w[2], 1, ...q], PZ.whl[k] * 8); Q.writeBuffer(PZ.buf, PZ.whl[k] * 32, PINST, PZ.whl[k] * 8, 8); } }
    if (!PZ.solved[2] && PZ.lv.every((l) => l === 3) && PZ.lh.every((l) => l > 2.93)) solve(2, 0.3);
  } else {
    let still = true; for (let k = 0; k < 4; k++) { const d = PZ.daT[k] - PZ.da[k]; if (abs(d) > 0.002) { PZ.da[k] += d * ez; pose(PZ.dial[k], { ry: PZ.da[k] }); if (abs(d) > 0.05) still = false; } }
    if (still && !PZ.solved[3] && PZ.di.every((d, k) => d === PZ.perm[k])) solve(3, 0.3);
  }
  // solved: the cage sinks and light falls on the relic
  if (PZ.sd > 0 && (PZ.sd -= dt) <= 0) { sfx |= 2; toast('The cage opens', 'Take the relic from the plinth'); }
  if (PZ.solved[c] && !(PZ.sd > 0 && PZ.sc === c) && PZ.open[c] < 1) { PZ.open[c] = min(1, PZ.open[c] + dt * 0.45); pose(PZ.cage[c], { h: -2.2 * PZ.open[c] }); if (PZ.open[c] >= 1) { relicFree(24 + c); gameSave(); } }
  set(3, chW(c, 15.4, 0, 2.2), 9, [1, 0.78, 0.42], PZ.solved[c] && !RELGOT[24 + c] ? 7 : 0);
  // what is in reach and in view
  const vx = cos(F[PIT]) * sin(F[YAW]), vy = sin(F[PIT]), vz = -cos(F[PIT]) * cos(F[YAW]); let best = null, bd = 2.9; if (F[SUB] < 0.6) for (const it of PZ.items) if (it.c === c) { const x = it.p[0] - F[CX], y = it.p[1] - F[CY], z = it.p[2] - F[CZ], d = hypot(x, y, z); if (d < bd && (x * vx + y * vy + z * vz) / d > 0.72) { bd = d; best = it; } }
  if (!best && relicNear() >= 0) best = R_RELC;
  if (best !== PZ.prompt) { PZ.prompt = best; const e = $g('pr'); e.className = best ? 'on' : ''; if (best) e.innerHTML = promptHtml(best.label); }
}
const puzzleUse = () => { if (PZ.prompt) PZ.prompt.use(); };
// keeps the walker out of plinths, columns and machinery (upright cylinders)
function puzzleBlock() { const c = PZ.act, C = CAVE.ch[c]; const x = F[CX] - C.x, z = F[CZ] - C.z, u = x * C.dx + z * C.dz, v = -x * C.dz + z * C.dx; for (const b of PZ.blocks[c]) { const du = u - b[0], dv = v - b[1], r = b[2] + 0.28, d2 = du * du + dv * dv; if (d2 < r * r && F[CY] - 1.7 < C.W + 1.1 + b[3]) { const d = sqrt(d2) || 1e-3, k = (r - d) / d, pu = du * k, pv = dv * k; F[CX] += pu * C.dx - pv * C.dz; F[CZ] += pu * C.dz + pv * C.dx; const nx = (du * C.dx - dv * C.dz) / d, nz = (du * C.dz + dv * C.dx) / d, vn = F[VX] * nx + F[VZ] * nz; if (vn < 0) { F[VX] -= vn * nx; F[VZ] -= vn * nz; } } } }
// glow-worms: points of cold light on the chamber ceilings, their threads hanging below
function makeWorms() { rseed(902); const W = []; CAVE.ch.forEach((c) => { for (let k = 0; k < 1100; k++) { const a = rnd() * TAU, r = 19 * sqrt(rnd()), x = c.x + cos(a) * r, z = c.z + sin(a) * r; if (caveD(x, c.W + 3, z) > -0.5) continue; if (fbm(x * 0.22, 3, z * 0.22, 2) < 0.4) continue; let y = c.W + 3; while (y < c.W + 24 && caveD(x, y, z) < -0.12) y += 0.12; W.push(x, y - 0.06, z, rr(0.035, 0.075), rnd(), rr(0.15, 0.7), 0, 0); } }); return new Float32Array(W); }
