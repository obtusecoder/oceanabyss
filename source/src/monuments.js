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
  ['Anchor field', 4, 0.3, 7, [-17, -1, -5], [40, 3.6, 30], 0.1, /*wgsl*/`
fn cannon(q: vec3f, k: f32) -> f32 {
  let c = vec3f(hash11(k * 3.1 + .2) * 30. - 15., .25, hash11(k * 5.7 + .9) * 26. - 4.);
  var cq = q - c;
  let cr = rot2(hash11(k * 7.9 + .4) * 6.28) * cq.xz; cq = vec3f(cr.x, cq.y, cr.y);
  let rr = mix(.32, .2, sat((cq.x + 1.4) / 2.8));
  var cn = sdCapsule(cq, vec3f(-1.4, 0., 0.), vec3f(1.4, 0., 0.), rr);
  cn = min(cn, sdCapsule(cq, vec3f(-.1, 0., -.45), vec3f(-.1, 0., .45), .09));
  return max(cn, -sdCapsule(cq, vec3f(.8, 0., 0.), vec3f(1.6, 0., 0.), .1));
}
fn SDF(q: vec3f) -> f32 {
  var d = sdCapsule(q, vec3f(-3.2, .32, 0.), vec3f(3., .32, 0.), .2);
  let aq = vec3f(q.x + 2.6, q.y - .32, q.z);
  let arc = length(vec2f(length(aq.xz) - 1.8, aq.y)) - .17;
  d = min(d, max(arc, aq.x - .2));
  d = min(d, sdEll(q - vec3f(-2.2, .32, 1.85), vec3f(.7, .12, .5)));
  d = min(d, sdEll(q - vec3f(-2.2, .32, -1.85), vec3f(.7, .12, .5)));
  d = min(d, sdCapsule(q, vec3f(3., .2, -2.4), vec3f(3., 1.9, 2.4), .13));
  d = min(d, length(vec2f(length(q.xy - vec2f(3.45, .32)) - .38, q.z)) - .07);
  let ci = clamp(round((q.x - 3.9) / .42), 0., 40.);
  let lq = vec3f(q.x - 3.9 - ci * .42, q.y - .12, q.z - sin(ci * .15) * 1.5);
  let lq2 = select(lq, vec3f(lq.x, lq.z, lq.y), (i32(ci) & 1) == 1);
  d = min(d, length(vec2f(length(vec2f(lq2.x * .75, lq2.z)) - .16, lq2.y)) - .045);
  for (var k = 0; k < 6; k++) { d = min(d, cannon(q, f32(k))); }
  return d + (vn(q * 3.) - .5) * .03;
}
fn MAT(q: vec3f) -> bool { return true; }`],
  ['Hydrothermal vents', 5, 0, 9, [-17, -8, -14], [36, 20, 32], 0.25, /*wgsl*/`
const VENTP = array<vec4f, 4>(vec4f(0., 0., 0., 9.), vec4f(9., 0., 5., 6.), vec4f(-7., 0., 8., 7.5), vec4f(4., 0., -9., 4.5));
fn SDF(q: vec3f) -> f32 {
  var d = sdEll(q - vec3f(1., -2.5, 2.), vec3f(16., 5., 14.)) + (fbm(q * .2, 2) - .5) * 3.;
  for (var k = 0; k < 4; k++) {
    let v = VENTP[k];
    let lq = q - vec3f(v.x, 1.5, v.z);
    let hh = v.w;
    let r = mix(1.9, .55, sat(lq.y / hh)) + (vn(q * .8) - .5) * .45;
    var ch = max(length(lq.xz) - r, max(lq.y - hh, -lq.y - 3.));
    ch = max(ch, -(length(lq.xz) - .35 * f32(lq.y > hh - 1.)));
    d = smin(d, ch * .8, 1.2);
  }
  return d;
}
fn MAT(q: vec3f) -> bool { return false; }`],
];
// vent mouths (world space, filled in placeMons): bubbles and shimmer rise from them
const VENTS_W = [];
// meshes + instances + collision bodies for the monuments
async function buildMons() {
  const out = [];
  for (const [name, si, yaw, mat, o, sz, vs, code, model] of MONS) {
    const s = SITES[si], n = sz.map((v) => Math.ceil(v / vs / 4) * 4), q = qAxis(0, 1, 0, yaw), full = SDF_HEAD + code + SDF_PASSES;
    const b = makeBody(s[0], hAt(s[0], s[1]) - 0.15, s[1], q, o, n, vs);
    let mesh = null, hard = null;
    if (model) { // its own detailed model (wrecks.js): the grid is for collision and shade only
      const { m, parts, in: near } = model(), ib = new Uint32Array(parts.reduce((a, p) => a + p.length, 0)); let e = 0; const to = parts.map((p) => { ib.set(p, e); return e += p.length; });
      hard = { vb: buf(await packHard(name, full, m, b, o, n, vs), BU.VERTEX), ib: buf(ib, BU.INDEX), to, near, nv: m.n };
    } else mesh = await buildBody(b, name, full, o, n, vs);
    BODIES.push(b); PLACES.push([name, s[0], s[1]]);
    out.push({ mesh, hard, inst: [b.c[0], b.c[1], b.c[2], 1, q[0], q[1], q[2], q[3], mat, 0, 1, 0] });
    if (si === 5) for (const v of [[0, 9, 0], [9, 6, 5], [-7, 7.5, 8], [4, 4.5, -9]]) VENTS_W.push(bodyW(b, v[0], v[1] + 1.5, v[2]));
  }
  return out;
}
