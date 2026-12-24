// ============================================================================
// set pieces out in the open ocean, each a distance function meshed like the galleon (ship.js: buildSDF), standing on
// a levelled site (SITES in math.js). Local frame: x forward, y up from the ground.
// ============================================================================
// name, site, yaw, solid material (shaders.js W_SOLID), grid corner, grid size (metres), voxel size, WGSL body of SDF(q)
// and MAT(q) (true: the second material); then, for some, the visible model (wrecks.js)
const MONS = [
  ['Temple ruins', 0, 0.4, 6, [-23, -1.5, -18], [46, 15, 36], 0.15, W_TEMPLE, meshTemple],
  ['Fighter wreck', 1, 2.2, 7, [-6, -1, -6.5], [12, 4, 15], 0.08, W_FTR, meshFighter],
  ['Submarine', 2, -0.5, 7, [-32, -2.5, -8], [64, 14, 16], 0.2, W_SUB, meshSub],
  ['Whale fall', 3, 1.1, 8, [-15, -1.5, -6], [29, 5, 12], 0.1, W_WHALE, meshWhale],
  ['Anchor field', 4, 0.3, 7, [-17, -1, -5], [40, 3.6, 30], 0.1, W_ANCHOR, meshAnchor],
  ['Hydrothermal vents', 5, 0, 9, [-17, -8, -14], [36, 20, 32], 0.25, W_VENTS, meshVents, 1], // (the chimneys stay as the distance function's mesh)
  ['Village', -1, VIL[3], 7, [-20, -1.4, -13.5], [40, 9.8, 27.5], 0.16, W_VILLAGE, meshVillage], // (not a place: found, not charted)
];
// vent mouths (world space): black smoke stands over them (W_SPR: vsPlume)
const VENTS_W = [];
// meshes + instances + collision bodies for the monuments
async function buildMons() {
  const out = [];
  for (const [name, si, yaw, mat, o, sz, vs, code, model, both] of MONS) {
    const s = si < 0 ? [VIL[0], VIL[2]] : SITES[si], n = sz.map((v) => Math.ceil(v / vs / 4) * 4), q = qAxis(0, 1, 0, yaw), full = SDF_HEAD + code + SDF_PASSES;
    const b = makeBody(s[0], si < 0 ? VIL[1] : hAt(s[0], s[1]) - 0.15, s[1], q, o, n, vs);
    let mesh = null, hard = null;
    if (!model || both) mesh = await buildBody(b, name, full, o, n, vs);
    if (model) { // its own detailed model (wrecks.js): the grid is for collision and shade only
      const { m, parts, in: near } = model(mesh), ib = new Uint32Array(parts.reduce((a, p) => a + p.length, 0)); let e = 0; const to = parts.map((p) => { ib.set(p, e); return e += p.length; });
      hard = { vb: buf(await packHard(name, full, m, b, o, n, vs), BU.VERTEX), ib: buf(ib, BU.INDEX), to, near, nv: m.n };
    }
    BODIES.push(b); if (si < 0) b.r = 62; else PLACES.push([name, s[0], s[1]]); // (its trail of lamps reaches out beyond the grid)
    out.push({ mesh, hard, inst: [b.c[0], b.c[1], b.c[2], 1, q[0], q[1], q[2], q[3], mat, 0, 1, 0] });
    if (si === 5) for (const [x, z, h] of VENTP) VENTS_W.push(bodyW(b, x, h + 1.2, z));
  }
  return out;
}
