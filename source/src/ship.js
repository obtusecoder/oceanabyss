// ============================================================================
// the galleon: a three-masted wreck you can swim through (decks, cabins, hold, gun ports)
// Its shape is a signed distance function (shipSDF, ported from the earlier Ocean Abyss engine). At load time the GPU
// samples it on a 0.15 m grid, surface nets turn the grid into a mesh, and a second pass gives every vertex its normal,
// how much open water it sees (interiors are dark) and whether it is iron. A 0.3 m copy of the grid is kept for
// collision.
// ============================================================================

// ship-local frame: +x bow, +y up, +z port. SMIN..SMIN+SSZ bounds it
const SMIN = [-34, -8.5, -10.5], SSZ = [68, 40, 21], SVS = 0.15, SN = [456, 268, 140];
// Solid bodies (the galleon, the monuments) for collision: placement (centre c, rotation q and its 3x3 matrix m,
// columns = local axes in world space) and every 2nd sample of the mesh grid, distance in 1/42 m, > 0 inside
const BODIES = [], SCS = 42;
function bodySet(b, x, y, z, q) {
  b.c = [x, y, z]; b.q = q;
  const [a, bb, c, w] = q, m = b.m;
  m[0] = 1 - 2 * (bb * bb + c * c); m[1] = 2 * (a * bb + c * w); m[2] = 2 * (a * c - bb * w);
  m[3] = 2 * (a * bb - c * w); m[4] = 1 - 2 * (a * a + c * c); m[5] = 2 * (bb * c + a * w);
  m[6] = 2 * (a * c + bb * w); m[7] = 2 * (bb * c - a * w); m[8] = 1 - 2 * (a * a + bb * bb);
}
function makeBody(x, y, z, q, o, n, vs) {
  const b = { c: null, q: null, m: new Float64Array(9), o, gs: vs * 2, cn: n.map((v) => v / 2), g: null, r: 0 };
  bodySet(b, x, y, z, q);
  for (let k = 0; k < 8; k++) { const p = [o[0] + (k & 1) * n[0] * vs, o[1] + (k >> 1 & 1) * n[1] * vs, o[2] + (k >> 2) * n[2] * vs]; b.r = max(b.r, hypot(...p)); }
  return b;
}
const bodyW = (b, x, y, z) => { const m = b.m; return [b.c[0] + m[0] * x + m[3] * y + m[6] * z, b.c[1] + m[1] * x + m[4] * y + m[7] * z, b.c[2] + m[2] * x + m[5] * y + m[8] * z]; };
function bodyGrid(b, G) {
  const nx = b.cn[0] * 2, ny = b.cn[1] * 2, [cx, cy, cz] = b.cn; b.g = new Int8Array(cx * cy * cz);
  for (let z = 0; z < cz; z++) for (let y = 0; y < cy; y++) for (let x = 0; x < cx; x++) b.g[x + cx * (y + cy * z)] = clamp(round(G[2 * x + nx * (2 * y + ny * 2 * z)] * SCS), -127, 127);
}
// distance (m) to the body at world point (x, y, z), > 0 inside it; -3 away from it. Allocation-free.
function bodyD(b, x, y, z) {
  const dx = x - b.c[0], dy = y - b.c[1], dz = z - b.c[2];
  if (dx * dx + dy * dy + dz * dz > b.r * b.r || !b.g) return -3;
  const m = b.m, o = b.o, g = b.gs, nx = b.cn[0], ny = b.cn[1];
  const lx = (m[0] * dx + m[1] * dy + m[2] * dz - o[0]) / g, ly = (m[3] * dx + m[4] * dy + m[5] * dz - o[1]) / g, lz = (m[6] * dx + m[7] * dy + m[8] * dz - o[2]) / g;
  if (!(lx >= 0 && ly >= 0 && lz >= 0 && lx < nx - 1 && ly < ny - 1 && lz < b.cn[2] - 1)) return -3;
  const ix = lx | 0, iy = ly | 0, iz = lz | 0, u = lx - ix, v = ly - iy, w = lz - iz, i = ix + nx * (iy + ny * iz), sl = nx * ny, G = b.g;
  const a = G[i] + (G[i + 1] - G[i]) * u, bb = G[i + nx] + (G[i + nx + 1] - G[i + nx]) * u, c = G[i + sl] + (G[i + sl + 1] - G[i + sl]) * u, d = G[i + sl + nx] + (G[i + sl + nx + 1] - G[i + sl + nx]) * u;
  const p = a + (bb - a) * v; return (p + (c + (d - c) * v - p) * w) / SCS;
}
const SHIP = makeBody(60, -38, 0, [0, 0, 0, 1], SMIN, SN, SVS);
BODIES.push(SHIP);
const shipSet = (x, y, z, q) => bodySet(SHIP, x, y, z, q);
// world -> ship local (into o)
const shipL = (x, y, z, o) => {
  const m = SHIP.m, dx = x - SHIP.c[0], dy = y - SHIP.c[1], dz = z - SHIP.c[2];
  o[0] = m[0] * dx + m[1] * dy + m[2] * dz; o[1] = m[3] * dx + m[4] * dy + m[5] * dz; o[2] = m[6] * dx + m[7] * dy + m[8] * dz;
  return o;
};
const shipW = (x, y, z) => bodyW(SHIP, x, y, z);
// hull shape (same as the WGSL below): half beam at station x, height y; deck line
const shb = (x, y) => {
  const t = x / 28, ct = clamp(t, 0, 1), cn = clamp(-t, 0, 1);
  const plan = 6.4 * (1 - pow(ct, 1.8)) * (1 - 0.28 * cn * cn);
  return plan * sqrt(clamp((y + 7.6) / 5.2, 0, 1)) * (1 - min(0.045 * max(y + 1, 0), 0.2));
};
const stopY = (x) => { const t = x / 28; return (x < -20 ? 7.25 : x < -12 ? 4.35 : x > 14 ? 3.95 : 1.15) + (t < 0 ? 1.5 : 1.2) * t * t * t * t + 1.1 * t * t; };
const shullOuter = (x, y, z) => max(max((abs(z) - shb(x, y)) * 0.75, max(x - 28, -28 - 0.035 * z * z - x)), max(-7.4 - y, y - stopY(x)));
const _sl = [0, 0, 0];
// inside (or within mg metres of) the hull, up to 2 m above its rails: kept clear of plants, rocks and bubbles
const inShip = (x, y, z, mg = 1) => { const q = shipL(x, y, z, _sl); return abs(q[0]) < 34 && abs(q[2]) < 9 && shullOuter(q[0], min(q[1], stopY(q[0]) - 0.1), q[2]) < mg && q[1] < stopY(q[0]) + 2; };

// Puts the ship on the seabed: heading and list fixed, height from the rock under the keel (median, so one boulder
// doesn't lift it), then clears the rock out of the hull above the hold floor (sand stays in the bilge).
function shipPlace(D) {
  const q = qMul(qAxis(0, 1, 0, PI / 2), qMul(qAxis(1, 0, 0, -0.07), qAxis(0, 0, 1, 0.025)));
  const cx = 61, cz = 2;
  shipSet(cx, 0, cz, q);
  const top = (x, z) => {
    const ix = clamp(round((x - OX) / VS), 1, NX - 2), iz = clamp(round((z - OZ) / VS), 1, NZ - 2);
    for (let gy = NY - 2; gy > 0; gy--) { const i = ix + NX * (gy + NY * iz), da = D[i], d = D[i - NX]; if (da <= 0 && d > 0) return OY + (gy - 1 + d / (d - da)) * VS; }
    return -50;
  };
  const hs = [];
  for (let x = -26; x <= 24; x += 2) for (const z of [-3, 0, 3]) { const p = shipW(x, 0, z); hs.push(top(p[0], p[2])); }
  hs.sort((a, b) => a - b);
  // keel bottom (local -8) 1.6 m into the sediment
  shipSet(cx, hs[hs.length >> 1] + 6.4, cz, q);
  const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
  for (const x of [SMIN[0], SMIN[0] + SSZ[0]]) for (const y of [-8.5, 9]) for (const z of [SMIN[2], SMIN[2] + SSZ[2]]) { const p = shipW(x, y, z); for (let k = 0; k < 3; k++) { lo[k] = min(lo[k], p[k]); hi[k] = max(hi[k], p[k]); } }
  const a0 = (v, o) => clamp(floor((v - o) / VS), 1, 1e9), q3 = [0, 0, 0];
  for (let z = a0(lo[2], OZ); z <= min(NZ - 2, ceil((hi[2] - OZ) / VS)); z++) for (let y = a0(lo[1], OY); y <= min(NY - 2, ceil((hi[1] - OY) / VS)); y++) for (let x = a0(lo[0], OX); x <= min(NX - 2, ceil((hi[0] - OX) / VS)); x++) {
    shipL(OX + x * VS, OY + y * VS, OZ + z * VS, q3);
    if (q3[1] < -6.6) continue;
    const e = shullOuter(q3[0], q3[1], q3[2]) - 0.35, i = x + NX * (y + NY * z);
    if (e < D[i]) D[i] = e;
  }
}
const ceil = Math.ceil;

// shared by every set piece meshed from a distance function: bindings and SDF primitives (SDF_HEAD), and the two
// passes (SDF_PASSES) that call the piece's own SDF(q) and MAT(q) (true: the second material, e.g. iron)
const SDF_HEAD = W_NOISE + /*wgsl*/`
struct U { n: vec4u, o: vec4f, z: vec4u };
@group(0) @binding(0) var<uniform> u: U;
@group(0) @binding(1) var<storage, read_write> G: array<f32>;
@group(0) @binding(2) var<storage, read> V: array<vec4f>;
@group(0) @binding(3) var<storage, read_write> O: array<vec4f>;
fn sat(x: f32) -> f32 { return clamp(x, 0., 1.); }
fn rot2(a: f32) -> mat2x2f { let c = cos(a); let s = sin(a); return mat2x2f(c, s, -s, c); }
fn hash12(p: vec2f) -> f32 { let q = fract(p * vec2f(123.34, 456.21)); let r = q + dot(q, q + 45.32); return fract(r.x * r.y); }
fn sdBox(p: vec3f, b: vec3f) -> f32 { let q = abs(p) - b; return length(max(q, vec3f(0.))) + min(max(q.x, max(q.y, q.z)), 0.); }
fn sdCapsule(p: vec3f, a: vec3f, b: vec3f, r: f32) -> f32 { let pa = p - a; let ba = b - a; let h = sat(dot(pa, ba) / dot(ba, ba)); return length(pa - ba * h) - r; }
fn sdEll(p: vec3f, r: vec3f) -> f32 { let k0 = length(p / r); let k1 = length(p / (r * r)); return k0 * (k0 - 1.) / max(k1, 1e-5); }
fn sdCyl(p: vec3f, r: f32, h: f32) -> f32 { let d = vec2f(length(p.xz) - r, abs(p.y) - h); return min(max(d.x, d.y), 0.) + length(max(d, vec2f(0.))); }
fn smin(a: f32, b: f32, k: f32) -> f32 { let h = sat(.5 + .5 * (b - a) / k); return mix(b, a, h) - k * h * (1. - h); }
fn hash11(n: f32) -> f32 { return fract(sin(n * 127.1) * 43758.5453); }
`;
const W_SHIP = SDF_HEAD + /*wgsl*/`
fn hb(x: f32, y: f32) -> f32 {
  let t = x / 28.;
  var plan = 6.4 * (1. - pow(sat(t), 1.8));
  plan *= 1. - .28 * pow(sat(-t), 2.);
  let sec = pow(sat((y + 7.6) / 5.2), .5);
  return plan * sec * (1. - min(.045 * max(y + 1., 0.), .2));
}
fn topY(x: f32) -> f32 { let t = x / 28.; return select(select(select(1.15, 3.95, x > 14.), 4.35, x < -12.), 7.25, x < -20.) + select(1.2, 1.5, t < 0.) * t * t * t * t + 1.1 * t * t; }
fn hullOuter(q: vec3f) -> f32 {
  let wale = .12 * max(max(1. - abs(q.y + .9) * 6., 1. - abs(q.y + 3.1) * 6.), 1. - abs(q.y - 1.) * 7.);
  let tr = -28. - .035 * q.z * q.z - .06 * max(q.y, 0.);
  return max(max((abs(q.z) - hb(q.x, q.y) - max(wale, 0.)) * .75, max(q.x - 28., tr - q.x)), max(-7.4 - q.y, q.y - topY(q.x)));
}
fn hullInner(q: vec3f) -> f32 { return max(max((abs(q.z) - hb(q.x, q.y) + .38) * .75, max(q.x - 27.4, -27.62 - q.x)), -6.95 - q.y); }
fn bx(q: vec3f, lo: vec3f, hi: vec3f) -> f32 { return sdBox(q - (lo + hi) * .5, (hi - lo) * .5); }
fn cylY(q: vec3f, c: vec3f, r: f32, h: f32) -> f32 { let d = vec2f(length(q.xz - c.xz) - r, abs(q.y - c.y) - h); return min(max(d.x, d.y), 0.) + length(max(d, vec2f(0.))); }
// transverse bulkhead at x = xc spanning y0..y1 with a doorway |z - dz| < dw, up to 2.6 m high
fn bulk(q: vec3f, xc: f32, y0: f32, y1: f32, dz: f32, dw: f32) -> f32 {
  let w = bx(q, vec3f(xc - .11, y0, -8.), vec3f(xc + .11, y1, 8.));
  return max(w, -bx(q, vec3f(xc - .5, y0 - .2, dz - dw), vec3f(xc + .5, y0 + min(y1 - y0 - .35, 2.6), dz + dw)));
}
fn rep(x: f32, s: f32, lo: f32, hi: f32) -> f32 { return x - clamp(round(x / s), lo, hi) * s; }
fn nz(p: vec3f) -> vec2f { return vec2f(vn(p), vn(p + vec3f(31.7, 17.3, 5.9))); }
// iron: cannon barrels, capstan bands, lanterns
fn iron(q: vec3f) -> f32 {
  let az = abs(q.z);
  let cx = rep(q.x + 9.5, 7., 0., 3.);
  let hbx = hb(q.x - cx, -2.);
  let cq = vec3f(cx, q.y, az);
  var d = sdCapsule(cq, vec3f(0., -2.05, hbx - 2.3), vec3f(0., -1.95, hbx + .25), .2 + .05 * sat((hbx - 1. - az) / 1.5));
  let lq = vec3f(q.x + 27.6, q.y - 7.25, rep(q.z, 2.3, -1., 1.));
  d = min(d, sdBox(lq - vec3f(0., 1.25, 0.), vec3f(.3, .38, .3)) - .05);
  return d;
}
fn shipSDF(q: vec3f) -> f32 {
  let ho = hullOuter(q);
  if (ho > 2.6 && q.y < .5) { return 2.5; }
  let hi = hullInner(q);
  let az = abs(q.z);
  let nn = nz(q * .9) - .5; let n1 = nn.x; let n2 = vn(q * .33 + 4.) - .5;
  // ---- shell with openings
  var cut = 1e3;
  cut = min(cut, sdBox(vec3f(rep(q.x + 9.5, 3.5, 0., 6.), q.y + 1.9, az - 6.), vec3f(.45, .4, 3.)));        // gun ports
  cut = min(cut, sdBox(vec3f(rep(q.x + 23.5, 6., 0., 1.), q.y + 1.9, az - 6.), vec3f(.4, .35, 3.)));       // aft cabin ports
  cut = min(cut, sdBox(vec3f(q.x + 28., q.y - 1.65, rep(q.z, 1.6, -2., 2.)), vec3f(1.2, .75, .5)));         // great cabin stern windows
  cut = min(cut, sdBox(vec3f(q.x + 28., q.y - 4.75, rep(q.z, 1.7, -1., 1.)), vec3f(1.2, .6, .5)));          // poop cabin windows
  cut = min(cut, sdBox(vec3f(q.x + 28., q.y + 1.9, az - 1.6), vec3f(1.2, .4, .45)));                          // stern chasers
  cut = min(cut, sdBox(vec3f(rep(q.x + 24.5, 2.2, 0., 1.), q.y - 1.7, az - 5.), vec3f(.6, .6, 3.)));        // quarter gallery windows
  cut = min(cut, sdBox(vec3f(rep(q.x + 25., 1.9, 0., 2.), q.y - 4.8, az - 5.), vec3f(.5, .55, 3.)));        // poop cabin side windows
  cut = min(cut, sdEll(q - vec3f(5., -4.7, -5.8), vec3f(3.2, 2.5, 3.)) + n2 * 2.4 + n1 * .5);                 // port-side breach into the hold
  cut = min(cut, sdEll(q - vec3f(20.5, -1.4, 3.6), vec3f(2.4, 1.9, 2.6)) + n2 * 1.8);                          // starboard bow breach
  var d = max(max(ho, -hi), -cut);
  // ribs (frames) survive in the breaches
  let rx = rep(q.x, 1.4, -19., 19.);
  let ribs = max(max(ho, -(hi + .26)), abs(rx) - .11);
  d = min(d, max(ribs, -(sdEll(q - vec3f(4.2, -4.9, -6.), vec3f(1.5, 1.5, 3.)) + n1 * .8)));
  // open gun-port lids, stern gallery with rail, quarter-gallery roofs
  {
    let lx = rep(q.x + 9.5, 3.5, 0., 6.);
    let hbx = hb(q.x - lx, -1.4);
    var lq = vec3f(lx, q.y + 1.42, az - hbx - .1);
    let r2 = rot2(-1.35) * lq.zy; lq = vec3f(lq.x, r2.y, r2.x);
    d = min(d, sdBox(lq - vec3f(0., 0., .42), vec3f(.5, .05, .42)));
    d = min(d, bx(q, vec3f(-29.3, .35, -4.3), vec3f(-27.8, .6, 4.3)));
    d = min(d, sdBox(vec3f(q.x + 29.2, q.y - 1.05, rep(q.z, .6, -7., 7.)), vec3f(.08, .5, .08)));
    d = min(d, bx(q, vec3f(-29.32, 1.5, -4.3), vec3f(-29.08, 1.68, 4.3)));
    d = min(d, bx(q, vec3f(-29., 2.9, -4.5), vec3f(-27.8, 3.15, 4.5)));
    d = min(d, bx(q, vec3f(-29.2, 5.75, -3.6), vec3f(-27.8, 6., 3.6)));
    d = min(d, bx(vec3f(q.x, q.y, az), vec3f(-26.2, 2.75, 4.3), vec3f(-21.2, 3., 5.6)));
    d = min(d, bx(vec3f(q.x, q.y, az), vec3f(-26.2, .3, 4.3), vec3f(-21.2, .55, 5.6)));
  }
  // keel, stern post / rudder
  d = min(d, bx(q, vec3f(-27.5, -8., -.22), vec3f(25., -7.2, .22)));
  d = min(d, bx(q, vec3f(-29.9, -7.4, -.17), vec3f(-28., -.8, .17)));
  // ---- decks (clipped to the hull) with hatches, beams beneath
  var hatch = 1e3;
  hatch = min(hatch, bx(q, vec3f(2.5, -.6, -1.7), vec3f(6.5, .6, 1.7)));             // main hatch (weather deck)
  hatch = min(hatch, bx(q, vec3f(9.4, -3.9, -1.3), vec3f(12., .6, 1.3)));            // fore hatch: weather + gun deck
  hatch = min(hatch, bx(q, vec3f(-10.6, -3.9, -1.2), vec3f(-8.2, .6, 1.2)));         // aft companion: weather + gun deck
  hatch = min(hatch, bx(q, vec3f(2.8, -3.9, -1.5), vec3f(6.2, -2.7, 1.5)));          // gun deck -> hold
  hatch = min(hatch, bx(q, vec3f(-24.6, 2.6, -1.), vec3f(-22.4, 3.8, 1.)));          // skylight over the great cabin
  hatch = min(hatch, sdEll(q - vec3f(20., 2.8, 2.2), vec3f(2.4, 1.2, 2.)) + n2 * 1.6);  // collapsed forecastle deck
  hatch = min(hatch, sdEll(q - vec3f(-4., 0., -3.4), vec3f(2.2, .8, 1.6)) + n2 * 1.5); // rotted weather deck
  hatch = min(hatch, max((.71 - vn(q * vec3f(.35, 0., 1.1) + 3.)) * .9, abs(q.y - 1.4) - 2.));
  var decks = 1e3;
  decks = min(decks, abs(q.y + 6.3) - .12);
  decks = min(decks, abs(q.y + 3.3) - .12);
  decks = min(decks, abs(q.y) - .12);
  decks = min(decks, max(abs(q.y - 2.8) - .12, 14. - q.x));
  decks = min(decks, max(abs(q.y - 3.2) - .12, q.x + 12.));
  decks = min(decks, max(abs(q.y - 6.1) - .12, q.x + 20.));
  var beams = 1e3;
  let bxr = abs(rep(q.x, 1.4, -19., 19.) - .7) - .1;
  beams = min(beams, max(bxr, abs(q.y + 3.56) - .15));
  beams = min(beams, max(bxr, abs(q.y + .26) - .15));
  beams = min(beams, max(max(bxr, abs(q.y - 2.94) - .15), q.x + 12.));
  d = min(d, max(max(min(decks, beams), ho), -hatch));
  // ---- bulkheads / rooms
  var walls = 1e3;
  walls = min(walls, bulk(q, 14., 0., 2.8, 0., 1.1));          // forecastle
  walls = min(walls, bulk(q, -12., 0., 3.2, 0., 1.1));         // wardroom front
  walls = max(walls, -sdBox(vec3f(q.x + 12., q.y - 1.8, az - 3.), vec3f(.5, .5, .55)));
  walls = min(walls, bulk(q, -20., 0., 3.2, 0., 1.1));         // great cabin
  walls = min(walls, bulk(q, -20., 3.2, 6.1, 0., 1.1));        // poop cabin
  walls = min(walls, bulk(q, -14., -3.3, 0., 0., 1.1));        // gun deck aft
  walls = min(walls, bulk(q, 13., -3.3, 0., 0., 1.1));         // gun deck fore
  walls = min(walls, bulk(q, -12., -6.3, -3.3, 0., 1.1));      // hold aft
  walls = min(walls, bulk(q, 12., -6.3, -3.3, 0., 1.1));       // hold fore
  // aft gun-deck corridor with four cabins
  var corr = max(abs(az - 1.4) - .1, max(q.x + 14., max(-27.5 - q.x, max(abs(q.y + 1.65) - 1.65, 0.))));
  corr = max(corr, -sdBox(vec3f(rep(q.x + 17.5, 6., -1., 0.), q.y + 2.15, az - 1.4), vec3f(.85, 1.2, .5)));
  walls = min(walls, corr);
  walls = min(walls, max(bx(q, vec3f(-20.8, -3.3, -8.), vec3f(-20.6, 0., 8.)), 1.4 - az));
  d = min(d, max(walls, ho));
  // ---- stairs to the quarterdeck and forecastle (both sides)
  {
    let sx = clamp((-8.6 - q.x) / 3.4, 0., 1.);
    let st = max(bx(vec3f(q.x, q.y, az), vec3f(-12., 0., 3.3), vec3f(-8.6, 3.2, 4.4)), q.y - (floor(sx * 8.) + 1.) * .4);
    let fx = clamp((q.x - 10.8) / 3.2, 0., 1.);
    let ft = max(bx(vec3f(q.x, q.y, az), vec3f(10.8, 0., 2.6), vec3f(14., 2.8, 3.7)), q.y - (floor(fx * 7.) + 1.) * .4);
    d = min(d, max(min(st, ft), ho));
  }
  // balustrades at the castle breaks, taffrail lanterns
  d = min(d, max(min(sdBox(vec3f(q.x + 12., q.y - 3.8, rep(q.z, .7, -4., 4.)), vec3f(.1, .55, .1)), sdBox(q - vec3f(-12., 4.35, 0.), vec3f(.14, .1, 3.2))), az - 3.2));
  d = min(d, max(min(sdBox(vec3f(q.x - 14., q.y - 3.35, rep(q.z, .7, -4., 4.)), vec3f(.1, .5, .1)), sdBox(q - vec3f(14., 3.9, 0.), vec3f(.14, .1, 3.2))), az - 3.2));
  {
    let lq = vec3f(q.x + 27.6, q.y - 7.25, rep(q.z, 2.3, -1., 1.));
    d = min(d, min(sdBox(lq - vec3f(0., .45, 0.), vec3f(.07, .45, .07)), sdBox(lq - vec3f(0., 1.25, 0.), vec3f(.3, .38, .3)) - .05));
  }
  // ---- masts, tops, yards, bowsprit
  d = min(d, max(sdCapsule(q, vec3f(0., -7., 0.), vec3f(0., 31., 0.), .6 - .011 * (q.y + 7.)), q.y - 29.5 - n1 * 1.5));
  d = min(d, max(sdCapsule(q, vec3f(16., -6.5, 0.), vec3f(16.9, 26., 0.), .52 - .01 * (q.y + 6.5)), q.y - 23. - n1 * 2.5));
  d = min(d, max(sdCapsule(q, vec3f(-16., -3.3, 0.), vec3f(-16., 20., 0.), .42 - .007 * (q.y + 3.3)), q.y - 18.5 - n1 * 2.));
  d = min(d, sdCapsule(q, vec3f(-15.6, 18.4, .3), vec3f(-4., 6.5, 6.8), .26));                 // fallen mizzen topmast on the main yard
  d = min(d, cylY(q, vec3f(0., 17.5, 0.), 1.9, .16));
  d = min(d, cylY(q, vec3f(0., 26.5, 0.), 1.1, .12));
  d = min(d, cylY(q, vec3f(16.6, 15., 0.), 1.6, .15));
  d = min(d, cylY(q, vec3f(-16., 12.5, 0.), 1.3, .13));
  d = min(d, sdCapsule(q, vec3f(0., 15., -9.5), vec3f(.6, 16.4, 9.5), .3));
  d = min(d, sdCapsule(q, vec3f(.2, 24., -6.5), vec3f(0., 24.6, 6.5), .2));
  d = min(d, sdCapsule(q, vec3f(16.5, 13.5, -8.), vec3f(16.4, 12., 8.), .26));
  d = min(d, sdCapsule(q, vec3f(-16., 10.5, -6.), vec3f(-15.8, 9.2, 6.), .2));
  d = min(d, sdCapsule(q, vec3f(4., .4, -4.2), vec3f(12.5, .36, 3.2), .2));                    // yard fallen on deck
  d = min(d, sdCapsule(q, vec3f(24.5, 1.5, 0.), vec3f(33.4, 5., 0.), .42 - .02 * (q.x - 24.5)));
  d = min(d, max(max(az - 1.7 * (1. - sat((q.x - 26.) / 6.)), abs(q.y - .9 - (q.x - 26.) * .25) - .3), max(26. - q.x, q.x - 31.5)));
  // ---- deck furniture
  d = min(d, min(cylY(q, vec3f(8., .6, 0.), .5, .6), cylY(q, vec3f(8., 1.25, 0.), .75, .12)));     // capstan
  {
    let wq = q - vec3f(-14.2, 4.45, 0.);
    let ring = length(vec2f(length(wq.yz) - .75, wq.x)) - .1;
    let sp = min(sdBox(wq, vec3f(.07, .75, .07)), sdBox(wq, vec3f(.07, .07, .75)));
    d = min(d, min(min(ring, sp), bx(q, vec3f(-14.5, 3.2, -.14), vec3f(-14.3, 4.4, .14))));          // wheel
  }
  // cannons on carriages at every other gun port (the rest broke loose), leaving open ports to swim through
  {
    let cx = rep(q.x + 9.5, 7., 0., 3.);
    let hbx = hb(q.x - cx, -2.);
    let cq = vec3f(cx, q.y, az);
    let carr = bx(cq, vec3f(-.38, -3.2, hbx - 2.3), vec3f(.38, -2.3, hbx - .9));
    d = min(d, min(iron(q), carr));
  }
  // great cabin: table, benches, chest, shelves; wardroom table
  d = min(d, bx(q, vec3f(-25.4, .95, -.9), vec3f(-22., 1.08, .9)));
  d = min(d, sdBox(vec3f(abs(q.x + 23.7) - 1.45, q.y - .5, az - .7), vec3f(.09, .5, .09)));
  d = min(d, sdBox(vec3f(q.x + 23.7, q.y - .3, az - 1.5), vec3f(1.3, .3, .2)));
  d = min(d, bx(q, vec3f(-27., .1, -3.4), vec3f(-25.9, .9, -2.6)) - .04);
  d = min(d, max(bx(q, vec3f(-20.6, .1, 1.6), vec3f(-20.1, 2.9, 3.8)), -sdBox(vec3f(q.x + 20.5, rep(q.y - .5, .7, 0., 3.), q.z - 2.7), vec3f(.3, .26, .95))));
  d = min(d, bx(q, vec3f(-17.6, .9, -1.), vec3f(-14.4, 1.02, 1.)));
  d = min(d, sdBox(vec3f(abs(q.x + 16.) - 1.4, q.y - .5, az - .8), vec3f(.08, .5, .08)));
  // hold cargo: barrels and crates on a jittered grid with an aisle down the middle (neighbour cells checked too)
  if (q.y < -2.6 && abs(q.x) < 13.) {
    let cs = 1.45;
    let c0 = vec2f(round(q.x / cs), round(q.z / cs));
    var cargo = 1e3;
    for (var k = 0; k < 9; k++) {
      let ci = c0 + vec2f(f32(k % 3 - 1), f32(k / 3 - 1));
      let hh = hash12(ci + 7.3);
      if (abs(ci.y) < .5 || hh <= .35 || abs(ci.x) > 7.5) { continue; }
      let lp = vec3f(q.x - ci.x * cs + (hash12(ci + 1.1) - .5) * .2, q.y + 6.18, q.z - ci.y * cs + (hash12(ci + 2.2) - .5) * .2);
      var o: f32;
      if (hh > .7) {
        o = cylY(lp, vec3f(0., .6, 0.), .44 + .05 * cos(lp.y * 2.6 - 1.56), .6);
        if (hh > .88) { o = min(o, cylY(lp, vec3f(0., 1.8, 0.), .42, .58)); }
      } else { o = sdBox(lp - vec3f(0., .48, 0.), vec3f(.47, .48, .47)) - .015; }
      cargo = min(cargo, o);
    }
    d = min(d, max(cargo, hi + .1));
  }
  // stanchions down the centreline of the gun deck and hold
  d = min(d, max(sdBox(vec3f(rep(q.x - 3.5, 7., -3., 1.), q.y + 3.3, q.z), vec3f(.14, 3., .14)), ho));
  return d + n1 * .012 + n2 * .015;
}
fn SDF(q: vec3f) -> f32 { return shipSDF(q); }
fn MAT(q: vec3f) -> bool { return iron(q) < .08; }
`;
const SDF_PASSES = /*wgsl*/`
@compute @workgroup_size(4, 4, 4) fn grid(@builtin(global_invocation_id) gid: vec3u) {
  let id = gid + vec3u(0u, 0u, u.z.x); // slab offset: the grid is filled a few layers per submit
  if (any(id >= u.n.xyz)) { return; }
  var d = clamp(.03 - SDF(u.o.xyz + vec3f(id) * u.o.w), -3., 3.);
  if (any(id == vec3u(0u)) || any(id == u.n.xyz - 1u)) { d = -3.; }
  G[id.x + u.n.x * (id.y + u.n.y * id.z)] = d;
}
fn gat(c: vec3i) -> f32 { let n = vec3i(u.n.xyz); let k = clamp(c, vec3i(0), n - 1); return G[k.x + n.x * (k.y + n.y * k.z)]; }
fn gtri(v: vec3f) -> f32 {
  let i = vec3i(floor(v)); let f = v - floor(v);
  let a = mix(mix(gat(i), gat(i + vec3i(1, 0, 0)), f.x), mix(gat(i + vec3i(0, 1, 0)), gat(i + vec3i(1, 1, 0)), f.x), f.y);
  let b = mix(mix(gat(i + vec3i(0, 0, 1)), gat(i + vec3i(1, 0, 1)), f.x), mix(gat(i + vec3i(0, 1, 1)), gat(i + vec3i(1, 1, 1)), f.x), f.y);
  return mix(a, b, f.z);
}
// per vertex (grid coordinates in V): outward normal, open-water visibility, iron flag (negative visibility)
@compute @workgroup_size(64) fn vert(@builtin(global_invocation_id) gid: vec3u) {
  let vi = gid.x + gid.y * 32768u * 64u;
  if (vi >= u.n.w) { return; }
  let v = V[vi].xyz; let e = .75;
  let n = normalize(vec3f(gtri(v - vec3f(e, 0., 0.)) - gtri(v + vec3f(e, 0., 0.)), gtri(v - vec3f(0., e, 0.)) - gtri(v + vec3f(0., e, 0.)), gtri(v - vec3f(0., 0., e)) - gtri(v + vec3f(0., 0., e))) + vec3f(0., 1e-5, 0.));
  let p = u.o.xyz + v * u.o.w;
  // light reaches a sunken wreck mostly from above: rays weighted towards up, marched through the grid
  var vis = 0.; var ws = 0.;
  for (var k = 0; k < 24; k++) {
    let fk = (f32(k) + .5) / 24.; let ph = f32(k) * 2.39996;
    let ct = 1. - 2. * fk; let st = sqrt(1. - ct * ct);
    let dir = vec3f(cos(ph) * st, ct, sin(ph) * st);
    if (dot(dir, n) < .05) { continue; }
    let w = pow(sat(dir.y * .55 + .5), 3.) * dot(dir, n);
    var t = .3; var open = 1.;
    for (var s = 0; s < 16; s++) {
      let c = (p + dir * t - u.o.xyz) / u.o.w;
      if (any(c < vec3f(0.)) || any(c > vec3f(u.n.xyz) - 1.)) { break; }
      let g0 = gat(vec3i(round(c)));
      if (g0 > 0.) { open = 0.; break; }
      t += max(-g0, .12) * .9;
      if (t > 14.) { break; }
    }
    vis += open * w; ws += w;
  }
  vis = vis / max(ws, 1e-4);
  // crevices and corners
  var occ = 0.;
  for (var j = 1; j <= 4; j++) { let h = .12 * f32(j); occ += max(h + gtri(v + n * (h / u.o.w)), 0.) / h * pow(.6, f32(j)); }
  let a = sat(vis * .92 + .08) * sat(1. - occ * .55);
  let fe = MAT(p);
  O[vi] = vec4f(n, select(max(a, .01), -max(a, .01), fe));
}
`;

// GPU -> mesh for a distance function: grid n (multiples of 4) from corner o with spacing vs. Returns { vb, ib, nv }
// (solid vertex format, positions in local metres); keep(G) may copy what it needs from the grid first.
async function buildSDF(code, o, n, vs, keep) {
  const [nx, ny, nz] = n, size = nx * ny * nz * 4, SMIN = o, SVS = vs;
  const m = mod(code);
  const pG = device.createComputePipeline({ layout: 'auto', compute: { module: m, entryPoint: 'grid' } });
  const pV = device.createComputePipeline({ layout: 'auto', compute: { module: m, entryPoint: 'vert' } });
  const ub = new ArrayBuffer(48), uu = new Uint32Array(ub), uf = new Float32Array(ub);
  uu[0] = nx; uu[1] = ny; uu[2] = nz; uf[4] = SMIN[0]; uf[5] = SMIN[1]; uf[6] = SMIN[2]; uf[7] = SVS;
  let bu = buf(new Uint8Array(ub), BU.UNIFORM);
  const bg = device.createBuffer({ size, usage: BU.STORAGE | BU.COPY_SRC }), br = device.createBuffer({ size, usage: BU.MAP_READ | BU.COPY_DST });
  // in slabs of 16 layers, each its own submit, so no single GPU job runs long enough to trip a driver timeout
  let e, c;
  for (let z0 = 0; z0 < nz; z0 += 16) {
    uu[8] = z0; const bz = buf(new Uint8Array(ub), BU.UNIFORM);
    e = device.createCommandEncoder(); c = e.beginComputePass();
    c.setPipeline(pG); c.setBindGroup(0, device.createBindGroup({ layout: pG.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer: bz } }, { binding: 1, resource: { buffer: bg } }] }));
    c.dispatchWorkgroups(nx / 4, ny / 4, min(16, nz - z0) / 4); c.end(); Q.submit([e.finish()]);
    await Q.onSubmittedWorkDone(); bz.destroy();
  }
  uu[8] = 0;
  e = device.createCommandEncoder(); e.copyBufferToBuffer(bg, 0, br, 0, size); Q.submit([e.finish()]);
  await br.mapAsync(GPUMapMode.READ);
  const G = new Float32Array(br.getMappedRange());
  if (keep) keep(G);
  const sn = surfaceNets(G, nx, ny, nz);
  br.unmap(); br.destroy();
  // per-vertex pass
  const nv = sn.nv, V = new Float32Array(nv * 4);
  for (let k = 0; k < nv; k++) { V[k * 4] = sn.pos[k * 3]; V[k * 4 + 1] = sn.pos[k * 3 + 1]; V[k * 4 + 2] = sn.pos[k * 3 + 2]; }
  uu[3] = nv; bu.destroy(); bu = buf(new Uint8Array(ub), BU.UNIFORM);
  const bv = buf(V, BU.STORAGE), bo = device.createBuffer({ size: nv * 16, usage: BU.STORAGE | BU.COPY_SRC }), bor = device.createBuffer({ size: nv * 16, usage: BU.MAP_READ | BU.COPY_DST });
  e = device.createCommandEncoder(); c = e.beginComputePass();
  c.setPipeline(pV); c.setBindGroup(0, device.createBindGroup({ layout: pV.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer: bu } }, { binding: 1, resource: { buffer: bg } }, { binding: 2, resource: { buffer: bv } }, { binding: 3, resource: { buffer: bo } }] }));
  const wg = Math.ceil(nv / 64); c.dispatchWorkgroups(min(wg, 32768), Math.ceil(wg / 32768));
  c.end();
  e.copyBufferToBuffer(bo, 0, bor, 0, nv * 16); Q.submit([e.finish()]);
  await bor.mapAsync(GPUMapMode.READ);
  const O = new Float32Array(bor.getMappedRange());
  const vb = new ArrayBuffer(nv * 16), f = new Float32Array(vb), s = new Int8Array(vb);
  for (let k = 0; k < nv; k++) {
    f[k * 4] = SMIN[0] + V[k * 4] * SVS; f[k * 4 + 1] = SMIN[1] + V[k * 4 + 1] * SVS; f[k * 4 + 2] = SMIN[2] + V[k * 4 + 2] * SVS;
    s[k * 16 + 12] = round(O[k * 4] * 127); s[k * 16 + 13] = round(O[k * 4 + 1] * 127); s[k * 16 + 14] = round(O[k * 4 + 2] * 127); s[k * 16 + 15] = round(clamp(O[k * 4 + 3], -1, 1) * 127);
  }
  bor.unmap(); for (const b of [bor, bo, bv, bg, bu]) b.destroy();
  return { vb, ib: new Uint32Array(sn.idx), nv };
}
// the galleon, keeping a 0.3 m collision copy of its grid
const buildShip = () => buildBody(SHIP, 'Galleon', W_SHIP + SDF_PASSES, SMIN, SN, SVS);
// mesh and collision grid of a solid body, as one packed array (so the verification tools can keep it)
async function buildBody(b, name, code, o, n, vs) {
  const a = await memo(name.replace(/\W/g, ''), code + o + n + vs, async () => {
    const m = await buildSDF(code, o, n, vs, (G) => bodyGrid(b, G)), h = 16 + m.nv * 16, k = h + m.ib.length * 4, u = new Uint8Array(k + b.g.length);
    new Uint32Array(u.buffer).set([m.nv, m.ib.length]); u.set(new Uint8Array(m.vb), 16); u.set(new Uint8Array(m.ib.buffer), h); u.set(new Uint8Array(b.g.buffer), k); return u;
  });
  const [nv, ni] = new Uint32Array(a.buffer, 0, 2), h = 16 + nv * 16;
  b.g = new Int8Array(a.buffer, h + ni * 4); return { vb: a.buffer.slice(16, h), ib: new Uint32Array(a.buffer, h, ni), nv };
}
