// ============================================================================
// eight more: orcas, whale sharks and great hammerheads (they swim with the larger animals, fauna.js), stingrays under the
// sand, a giant grouper in the galleon's hold, fields of garden eels, clownfish in their anemones, and crabs on the island's
// beach. Shapes as in life.js: 10 units long, nose along +z; the eel and the anemone are plain meshes.
// ============================================================================
LIFE_SDF.push(
  ['Orca', [-2.9, -2.1, -5.8], [5.8, 5.4, 11], /*wgsl*/`
fn SDF(p: vec3f) -> f32 {
  let q = mx(p);
  var d = body(p, -4.3, 4.85, array<vec3f, 10>(vec3f(.15, .24, .02), vec3f(.28, .42, .02), vec3f(.56, .7, .01), vec3f(.86, .98, 0.), vec3f(1.07, 1.17, 0.), vec3f(1.14, 1.22, 0.), vec3f(1.08, 1.14, .01), vec3f(.92, .97, .03), vec3f(.68, .72, .04), vec3f(.22, .24, 0.)));
  d = max(d, -sdBox(p - vec3f(0., -.24 + .07 * (p.z - 4.4), 4.5), vec3f(.7, .014, .62)));
  d = smin(d, fin(p, vec3f(0., .85, .55), vec3f(0., 2.95, -.5), .78, .15, .13), .2);
  d = smin(d, fin(q, vec3f(.7, -.55, 2.1), vec3f(2.15, -1.25, 1.05), .55, .42, .15), .18);
  d = smin(d, fin(q, vec3f(0., .02, -4.2), vec3f(1.75, .02, -5.), .62, .14, .13), .15);
  return d;
}`],
  ['Whale shark', [-3.2, -1.8, -6.1], [6.4, 4.6, 11.4], /*wgsl*/`
fn SDF(p: vec3f) -> f32 {
  let q = mx(p);
  var d = body(p, -4.4, 4.9, array<vec3f, 10>(vec3f(.12, .17, .06), vec3f(.24, .3, .04), vec3f(.46, .5, .02), vec3f(.72, .74, 0.), vec3f(.92, .92, 0.), vec3f(1.03, .98, 0.), vec3f(1.1, .95, 0.), vec3f(1.14, .88, .02), vec3f(1.16, .74, .03), vec3f(1.06, .5, .04)));
  d = max(d, -sdEll(p - vec3f(0., .02, 5.), vec3f(.92, .15, .5)));
  for (var i = 0; i < 3; i++) { let f = f32(i); d = smin(d, sdCapsule(q, vec3f(.34 + .3 * f, .72 - .2 * f, 2.6), vec3f(.18 + .13 * f, .34 - .12 * f, -3.2), .1), .12); }
  d = smin(d, fin(p, vec3f(0., .7, -.75), vec3f(0., 1.85, -1.75), .62, .16, .13), .2);
  d = smin(d, fin(p, vec3f(0., .4, -2.5), vec3f(0., .82, -2.95), .26, .08, .15), .08);
  d = smin(d, fin(q, vec3f(.8, -.4, 2.), vec3f(2.75, -1.05, .5), .66, .17, .14), .2);
  d = smin(d, fin(p, vec3f(0., -.02, -4.2), vec3f(0., 2.25, -5.65), .56, .14, .12), .12);
  d = smin(d, fin(p, vec3f(0., .1, -4.2), vec3f(0., -1.3, -5.), .44, .11, .12), .12);
  return d;
}`],
  ['Hammerhead', [-2.7, -1.6, -6.2], [5.4, 4.6, 11.6], /*wgsl*/`
fn SDF(p: vec3f) -> f32 {
  let q = mx(p);
  var d = body(p, -4.3, 4.7, array<vec3f, 10>(vec3f(.12, .17, .03), vec3f(.2, .28, .02), vec3f(.37, .48, 0.), vec3f(.58, .73, 0.), vec3f(.73, .92, 0.), vec3f(.78, .96, 0.), vec3f(.72, .82, .02), vec3f(.58, .58, .05), vec3f(.44, .32, .07), vec3f(.3, .17, .08)));
  let hz = 4.45 - .1 * q.x * q.x; d = smin(d, max((length(vec2f((p.z - hz) / .5, (p.y - .08) / (.17 - .03 * q.x))) - 1.) * .13, q.x - 1.62), .16);
  d = smin(d, sdEll(q - vec3f(1.6, .08, 4.2), vec3f(.2, .17, .3)), .08);
  d = max(d, -sdEll(p - vec3f(0., -.3, 3.7), vec3f(.4, .06, .28)));
  d = smin(d, fin(p, vec3f(0., .7, 1.25), vec3f(0., 2.75, -.1), .8, .14, .12), .2);
  d = smin(d, fin(q, vec3f(.5, -.42, 1.95), vec3f(1.95, -1., .85), .56, .14, .16), .18);
  d = smin(d, fin(q, vec3f(.22, -.5, -1.6), vec3f(.75, -.9, -2.15), .32, .08, .14), .1);
  d = smin(d, fin(p, vec3f(0., .4, -2.35), vec3f(0., .98, -2.95), .28, .08, .15), .08);
  d = smin(d, fin(p, vec3f(0., -.36, -2.4), vec3f(0., -.86, -3.), .28, .08, .15), .08);
  d = smin(d, fin(p, vec3f(0., -.1, -4.15), vec3f(0., 2.2, -5.8), .52, .12, .12), .12);
  d = smin(d, fin(p, vec3f(0., .1, -4.15), vec3f(0., -1.1, -4.95), .42, .1, .12), .12);
  return d;
}`],
  ['Stingray', [-3.1, -.9, -5.4], [6.2, 1.8, 10.6], /*wgsl*/`
fn SDF(p: vec3f) -> f32 {
  let q = mx(p); let z = p.z - 2.1;
  let r = length(vec2f(q.x / 2.75, z / select(2.5, 2.75, z > 0.))) + .26 * (q.x / 2.75) * (abs(z) / 2.6);
  let th = .055 + .47 * pow(sat(1. - r), .75) * (.45 + .55 * exp(-q.x * q.x * 1.1));
  var d = max(abs(p.y) - th * select(1., .55, p.y < 0.), (r - 1.) * 2.2) * .8;
  d = smin(d, sdEll(p - vec3f(0., .14, 2.7), vec3f(.62, .42, 1.35)), .3);
  d = smin(d, sdEll(q - vec3f(.42, .5, 3.35), vec3f(.17, .19, .24)), .09);
  d = smin(d, sdEll(q - vec3f(.42, .02, -.45), vec3f(.4, .09, .52)), .12);
  d = smin(d, sdCapsule(p, vec3f(0., .05, .2), vec3f(0., .04, -2.2), .15), .2); d = smin(d, sdCapsule(p, vec3f(0., .04, -2.), vec3f(0., .03, -5.1), .065), .12);
  d = smin(d, sdCapsule(p, vec3f(0., .2, -1.6), vec3f(0., .3, -2.5), .04), .05);
  return d;
}`],
  ['Grouper', [-2.7, -2.9, -5.4], [5.4, 5.8, 10.8], /*wgsl*/`
fn SDF(p: vec3f) -> f32 {
  let q = mx(p);
  var d = body(p, -3.7, 4.6, array<vec3f, 10>(vec3f(.24, .62, 0.), vec3f(.4, .74, 0.), vec3f(.66, 1.06, 0.), vec3f(.94, 1.42, .02), vec3f(1.12, 1.66, .02), vec3f(1.22, 1.74, 0.), vec3f(1.24, 1.64, -.04), vec3f(1.14, 1.36, -.1), vec3f(.94, .98, -.16), vec3f(.55, .5, -.2)));
  d = smin(d, sdEll(p - vec3f(0., -.62, 4.1), vec3f(.8, .3, .95)), .16);
  d = max(d, -sdBox(p - vec3f(0., -.33 - .1 * (4.6 - p.z), 4.6), vec3f(1.3, .05, .85)));
  d = smin(d, max(abs(p.x) - .06, max(abs(p.z + .2) - 2.5, max(p.y - 1.72 - .5 * sat((2.4 - p.z) * 1.2) - .1 * sin(p.z * 7.), .6 - p.y))), .1);
  d = smin(d, fin(p, vec3f(0., 1.1, -2.2), vec3f(0., 2.35, -3.2), .62, .5, .08), .1); d = smin(d, fin(p, vec3f(0., -1.05, -2.), vec3f(0., -2.2, -2.9), .5, .4, .09), .1);
  d = smin(d, max(sdEll(p - vec3f(0., 0., -3.9), vec3f(.13, 1.2, 1.25)), p.z + 3.3), .12);
  d = smin(d, fin(q, vec3f(1.05, -.55, 1.7), vec3f(2.2, -1.2, .55), .55, .5, .09), .12); d = smin(d, fin(q, vec3f(.35, -1.5, 1.6), vec3f(.8, -2.5, .8), .4, .25, .1), .1);
  d = smin(d, sdEll(q - vec3f(.8, .52, 3.25), vec3f(.2, .25, .25)), .1);
  return d;
}`],
  ['Clownfish', [-2.4, -3.2, -5.4], [4.8, 6.4, 10.6], /*wgsl*/`
fn SDF(p: vec3f) -> f32 {
  let q = mx(p);
  var d = body(p, -3.2, 4.8, array<vec3f, 10>(vec3f(.24, .7, 0.), vec3f(.42, .92, 0.), vec3f(.68, 1.36, 0.), vec3f(.9, 1.72, 0.), vec3f(1.04, 1.9, 0.), vec3f(1.1, 1.9, 0.), vec3f(1.06, 1.7, 0.), vec3f(.92, 1.34, -.02), vec3f(.68, .88, -.05), vec3f(.26, .3, -.08)));
  d = smin(d, max(abs(p.x) - .1, max(abs(p.z + .1) - 2.6, max(p.y - 1.75 - .62 * (.72 + .28 * cos((p.z + .1) * 2.3)), .8 - p.y))), .1);
  d = smin(d, fin(p, vec3f(0., -1.3, -1.), vec3f(0., -2.6, -1.9), .7, .55, .09), .1);
  d = smin(d, max(sdEll(p - vec3f(0., 0., -3.7), vec3f(.13, 1.55, 1.5)), p.z + 2.9), .12);
  d = smin(d, fin(q, vec3f(.95, -.3, 1.6), vec3f(2., -.85, .5), .62, .6, .09), .1);
  return d;
}`]);
{ const c = LIFE_SDF.find((l) => l[0] === 'Crab'); LIFE_SDF.push(['Beach crab', ...c.slice(1)]); } // the same crab, made of fewer pieces: there are many on the beach
// a garden eel: a thin tube, blunt at the head. An anemone: a short column, a disc, and tentacles; the 4th normal component is the way out along one
function eelMesh() {
  const m = new Mesh(), N = LV > 1 ? 9 : 16, K = LV > 1 ? 4 : 7; let P = null; for (let i = 0; i <= N; i++) { const u = i / N, r = i === N ? 0.002 : 0.0125 * (0.75 + 0.25 * u) * (u > 0.93 ? 0.85 : 1), R = []; for (let k = 0; k < K; k++) { const a = k / K * TAU; R.push(m.v(cos(a) * r, sin(a) * r, u - 0.5, u)); } if (P) for (let k = 0; k < K; k++) { const l = (k + 1) % K; m.quad(P[k], P[l], R[l], R[k]); } P = R; }
  return m;
}
function anemoneMesh() {
  const m = new Mesh(), K = LV > 1 ? 9 : 16; let P = null;
  for (const [r, y] of [[0.24, -0.12], [0.21, 0.04], [0.26, 0.15], [0.38, 0.2], [0.36, 0.23], [0.12, 0.2], [0.01, 0.19]]) { const R = []; for (let k = 0; k < K; k++) { const a = k / K * TAU, q = r * (1 + 0.08 * sin(a * 3)); R.push(m.v(cos(a) * q, y, sin(a) * q, 0)); } if (P) for (let k = 0; k < K; k++) { const l = (k + 1) % K; m.quad(P[k], R[k], R[l], P[l]); } P = R; }
  const T = LV > 1 ? 70 : LV ? 120 : 190, S = LV > 1 ? 3 : 5, J = LV > 1 ? 4 : 7;
  for (let i = 0; i < T; i++) {
    const a = i * 2.39996, q = sqrt((i + 0.5) / T), r0 = 0.08 + 0.3 * q, L = 0.2 + 0.1 * ihash(i, 3, 7), out = 0.15 + 0.95 * q * q, ca = cos(a), sa = sin(a); let P = null;
    for (let j = 0; j <= J; j++) { const t = j / J, d = r0 + L * t * sin(out * (0.6 + 0.6 * t)), y = 0.19 + 0.02 * q + L * t * cos(out * (0.6 + 0.6 * t)), w = 0.0135 * (1 - 0.35 * t) * (t > 0.8 ? 1.15 : 1) * (j === J ? 0.35 : 1), R = []; for (let k = 0; k < S; k++) { const b = k / S * TAU, e = cos(b) * w, f = sin(b) * w; R.push(m.v(ca * (d + e * 0.8) - sa * f, y + e * -0.5, sa * (d + e * 0.8) + ca * f, max(t, 0.02))); } if (P) for (let k = 0; k < S; k++) { const l = (k + 1) % S; m.quad(P[k], R[k], R[l], P[l]); } P = R; }
  }
  return m;
}
// 0 stingrays, 1 grouper, 2 garden eels, 3 clownfish, 4 anemones, 5 crabs on the beach: as CR_ in critters.js
const EX = { ray: [], gr: null, eel: [], ane: [], sho: [], D: null, ib: null, off: [], n: [0, 0, 0, 0, 0, 0] }, EXK = [18, 19, 21, 20, 22, 9];
function moreInit() {
  rseed(911); const lo = LV > 1, flat = (x, z, r, s) => abs(hAt(x + r, z) - hAt(x - r, z)) < s && abs(hAt(x, z + r) - hAt(x, z - r)) < s, away = (x, z, r) => !CAVE.ents.some((e) => hypot(e.x - x, e.z - z) < e.d + 10 + r) && !CR_.L.some((l) => hypot(l.x - x, l.z - z) < r) && !(inLand(x, z) && landAt(x, z) > -13);
  const clear = (x, z) => { const h = hAt(x, z); return !BODIES.some((b) => bodyD(b, x, h + 1, z) > -3); };
  // stingrays on level sand, most of them near the places people go
  for (let i = 0; i < 3000 && EX.ray.length < 44; i++) {
    const s = SITES[i % SITES.length], w = i % 3, a = rnd() * TAU, r = w < 2 ? s[2] + rr(12, 75) : rr(300, 1900), x = (w < 2 ? s[0] : 0) + cos(a) * r, z = (w < 2 ? s[1] : 0) + sin(a) * r, h = hAt(x, z);
    if (max(abs(x), abs(z)) < 215 || max(abs(x), abs(z)) > 2440 || h > -7 || h < -75 || rockAt(x, z) > 0.25 || !flat(x, z, 1.2, 0.45) || !away(x, z, 9) || !clear(x, z) || EX.ray.some((o) => hypot(o.x - x, o.z - z) < 16)) continue;
    EX.ray.push({ x, y: h, z, hx: x, hz: z, yaw: rnd() * TAU, pit: 0, rol: 0, b: 1, t: 0, sp: 0, tn: 0, dig: 0, len: rr(1.5, 2.3), ph: rnd() * 40, sd: rnd() });
  }
  // fields of garden eels
  for (let i = 0; i < 4000 && EX.eel.length < 12; i++) {
    const s = SITES[i % SITES.length], w = i % 4, a = rnd() * TAU, r = w < 3 ? s[2] + rr(20, 90) : rr(300, 1700), x = (w < 3 ? s[0] : 0) + cos(a) * r, z = (w < 3 ? s[1] : 0) + sin(a) * r, h = hAt(x, z);
    if (max(abs(x), abs(z)) < 220 || max(abs(x), abs(z)) > 2400 || h > -8 || h < -60 || rockAt(x, z) > 0.2 || !flat(x, z, 4, 1.3) || !away(x, z, 14) || !clear(x, z) || EX.eel.some((o) => hypot(o.x - x, o.z - z) < 180)) continue;
    const f = [], cur = rnd() * TAU; for (let k = 0; k < (lo ? 60 : 130); k++) { const a = rnd() * TAU, q = 5.5 * sqrt(rnd()), X = x + cos(a) * q, Z = z + sin(a) * q; f.push({ x: X, y: hAt(X, Z), z: Z, e: 1, len: rr(0.5, 0.85), ph: rnd() * 40, sd: rnd(), yaw: cur + rr(-0.5, 0.5), near: rr(3.4, 7) }); } EX.eel.push({ x, y: h, z, f });
  }
  // anemones with their clownfish: on the garden's floor and out on the reef
  const put = (x, y, z) => { const s = rr(0.75, 1.2), A = { x, y, z, s, sd: rnd(), ph: rnd() * 40, yaw: rnd() * TAU, hide: 0, f: [] }; for (let k = 2 + (rnd() * 3 | 0); k--;) A.f.push({ len: k ? rr(0.11, 0.15) : 0.2, a: rnd() * TAU, r: rr(0.2, 0.55), h: rr(0.42, 0.62), sd: rnd(), ph: rnd() * 40, w: rr(0.5, 0.9) * (rnd() < 0.5 ? -1 : 1), x, y: y + 0.4, z, yaw: 0, pit: 0 }); EX.ane.push(A); };
  const down = (x, z, y0) => { let y = y0; if (solidAt(x, y, z) > -0.5) return null; for (let k = 0; k < 500; k++) { if (solidAt(x, y, z) > -0.01) return y; y -= 0.08; } return null; };
  for (const [X, Z, R, n] of [[6, 84, 20, 4], [-4, 20, 13, 3], [14, 6, 13, 2], [-58, 8, 12, 2], [50, 30, 12, 2]]) for (let q = 0, k = 0; q < 160 && k < n; q++) {
    const a = rnd() * TAU, r = R * sqrt(rnd()), x = X + cos(a) * r, z = Z + sin(a) * r, h = hAt(x, z), y = down(x, z, min(h + 7, -4)); if (y === null || inShip(x, y + 1, z, 2) || EX.ane.some((o) => hypot(o.x - x, o.z - z) < 3)) continue;
    let bad = 0; for (let j = 0; j < 4; j++) { const v = down(x + cos(j * PI / 2) * 0.4, z + sin(j * PI / 2) * 0.4, y + 1); if (v === null || abs(v - y) > 0.28) bad = 1; } if (!bad) { put(x, y, z); k++; }
  }
  for (let i = 0; i < 3000 && EX.ane.length < 56; i++) {
    const s = i % 2 ? [-1450, 1300, 0] : SITES[(i >> 1) % SITES.length], a = rnd() * TAU, r = s[2] + rr(4, i % 2 ? 150 : 45), x = s[0] + cos(a) * r, z = s[1] + sin(a) * r, h = hAt(x, z);
    if (h > -4 || h < -48 || !flat(x, z, 0.6, 0.35) || !away(x, z, 6) || !clear(x, z) || EX.ane.some((o) => hypot(o.x - x, o.z - z) < 5)) continue; put(x, h, z);
  }
  // the old one in the hold
  { const p = shipW(5, -4.7, 0.9); EX.gr = { x: p[0], y: p[1], z: p[2], vx: 0, vy: 0, vz: 0, yaw: 0, pit: 0, rol: 0, len: 1.9, ph: 0, t: 0, go: 0, l: [0, 0, 0] }; }
  // the beach
  if (LAND.on) for (let i = 0; i < 60000 && EX.sho.length < 120; i++) { const a = PI + rr(-1.1, 1.1), r = rr(75, 185), nw = EX.sho.length > 40, x = nw ? IMX + rr(-440, 440) : LX + cos(a) * r, z = nw ? IMZ + rr(-440, 440) : LZ + sin(a) * r, h = landAt(x, z); if (h < 0.7 || h > 2.6 || !flat(x, z, 0.8, 0.5) || EX.sho.some((o) => hypot(o.hx - x, o.hz - z) < 2)) continue; EX.sho.push({ hx: x, hz: z, x, z, y: h, yaw: rnd() * TAU, dir: 1, sp: 0, go: 0, t: rnd() * 3, dn: 0, dig: 0, len: rr(0.22, 0.36), sd: rnd(), ph: rnd() * 40 }); }
  for (const a of EX.ray) TKEEP.push([a.x, a.z, 1.5]); for (const a of EX.eel) TKEEP.push([a.x, a.z, 6]); for (const a of EX.ane) TKEEP.push([a.x, a.z, 0.7]);
  let o = 0; [EX.ray.length, 1, 260, 80, 40, max(EX.sho.length, 1)].forEach((n, i) => { EX.off[i] = o; o += n; }); EX.off[6] = o; EX.D = new Float32Array(o * 12); EX.ib = buf(EX.D, BU.VERTEX);
}
function exPut(i, x, y, z, ph, yaw, pit, rol, len, sd, am, w) { if (EX.off[i] + EX.n[i] >= EX.off[i + 1]) return; const D = EX.D, o = (EX.off[i] + EX.n[i]++) * 12; D[o] = x; D[o + 1] = y; D[o + 2] = z; D[o + 3] = ph; D[o + 4] = yaw; D[o + 5] = pit; D[o + 6] = rol; D[o + 7] = len; D[o + 8] = sd; D[o + 9] = EXK[i]; D[o + 10] = am; D[o + 11] = w; }
const puff = (x, y, z, n, s) => { for (; n > 0; n--) { emit(PSD, bPS, ips, x + (rnd() - 0.5) * 1.2, y + 0.06, z + (rnd() - 0.5) * 1.2, (rnd() - 0.5) * 0.9, rnd() * 0.45, (rnd() - 0.5) * 0.9, s * (0.6 + rnd() * 0.7)); ips = (ips + 1) % NP; } };
function more(dt) {
  const px = F[CX], py = F[CY], pz = F[CZ], v = hypot(F[VX], F[VY], F[VZ]), here = !menu && !benching, N = EX.n; for (let i = 0; i < 6; i++) N[i] = 0;
  if (F[CVK] < 0.985 && py < 0) {
    for (const a of EX.ray) {
      const rx = a.x - px, rz = a.z - pz; if (abs(rx) > 75 || abs(rz) > 75) { if (a.b < 1) { a.b = 1; a.t = 0; a.x = a.hx; a.z = a.hz; a.y = hAt(a.x, a.z); a.pit = a.rol = a.sp = 0; } continue; }
      const h = hAt(a.x, a.z), d = hypot(rx, a.y - py, rz) || 1e-3, cl = (F[VX] * rx + F[VY] * (a.y - py) + F[VZ] * rz) / d; let fx = rx, fz = rz, go = here && (d < 2.1 || (d < 2.1 + cl * 0.55 && cl > 1.5));
      if (!go) for (let i = 0; i < nearN; i++) { const s = NEARA[i]; if (s.k === 17 && hypot(s.x - a.x, s.y - a.y, s.z - a.z) < 3.4) { go = true; fx = a.x - s.x; fz = a.z - s.z; } } // the hammerhead is what it hides from
      if (go && a.t < 1.5) { if (a.b > 0.6) { puff(a.x, h, a.z, LV > 1 ? 7 : 14, 0.75); if (d < 12) { sfx |= 8; crTold(8, 'A stingray', 'It was under the sand the whole time. Look for two eyes'); } } a.t = 4 + 3 * a.sd; a.tn = (rnd() - 0.5) * 0.5; a.ty = atan2(fx, -fz) + (rnd() - 0.5) * 0.7; if (a.b > 0.6) a.yaw += clamp(wrapA(a.ty - a.yaw), -1.2, 1.2); a.dig = 0; }
      if (a.t > 0) { // up and away, low over the bottom
        a.t -= dt; a.b = max(a.b - dt * 4, 0); a.sp += ((a.t > 1.2 ? 4.4 : 1.4) - a.sp) * min(1, dt * 4); a.ty += a.tn * dt; const la = 2.2, sx = sin(a.yaw), cz = -cos(a.yaw); if (solidAt(a.x + sx * la, a.y + 0.3, a.z + cz * la) > -0.5 || hAt(a.x + sx * la, a.z + cz * la) > a.y + 0.7) a.ty = a.yaw + 1.4 * (a.sd > 0.5 ? 1 : -1);
        const w = clamp(wrapA(a.ty - a.yaw) * 2.5, -1.9, 1.9); a.yaw += w * dt; a.rol += (w * 0.3 - a.rol) * min(1, dt * 4); const X = a.x + sx * a.sp * dt, Z = a.z + cz * a.sp * dt; if (solidAt(X, a.y + 0.15, Z) < -0.05) { a.x = X; a.z = Z; } else a.ty += 2 * dt;
        const ny = max(a.y + clamp(hAt(a.x + sx, a.z + cz) + (a.t > 1.2 ? 1 : 0.25) - a.y, -1.1, 2.2) * dt * 1.7, hAt(a.x, a.z) + 0.12); a.pit += (clamp((ny - a.y) / max(a.sp * dt, 1e-3), -0.5, 0.6) - a.pit) * min(1, dt * 5); a.y = ny;
      } else { // down, and a few beats to throw the sand back over itself
        a.sp *= exp(-dt * 2.5); a.rol *= exp(-dt * 4); const e = 0.5, sx = sin(a.yaw), cz = -cos(a.yaw), gy = h + a.len * (0.035 - 0.022 * a.b); a.y += (gy - a.y) * min(1, dt * 3); a.pit += (atan2(hAt(a.x + sx * e, a.z + cz * e) - hAt(a.x - sx * e, a.z - cz * e), 2 * e) - a.pit) * min(1, dt * 4); a.rol += (atan2(hAt(a.x + cz * e, a.z - sx * e) - hAt(a.x - cz * e, a.z + sx * e), 2 * e)) * min(1, dt * 4);
        if (a.y - gy < 0.08 && a.b < 1) { if (!a.dig) { a.dig = 1; puff(a.x, h, a.z, 7, 0.55); } a.b = min(a.b + dt * 0.7, 1); }
      }
      a.ph += dt * (a.t > 0 ? 3 + a.sp * 1.7 : a.b < 1 ? 9 : 0.8); exPut(0, a.x, a.y, a.z, a.ph, a.yaw, a.pit, a.rol, a.len, a.sd, a.t > 0 ? 1 : a.b < 1 ? 0.7 * (1 - a.b) + 0.1 : 0.03, a.b);
    }
    for (const G of EX.eel) {
      const gx = G.x - px, gz = G.z - pz; if (gx * gx + gz * gz > (LV > 1 ? 28 * 28 : 42 * 42)) continue; let up = 0;
      for (const a of G.f) { const rx = a.x - px, ry = a.y + 0.3 - py, rz = a.z - pz, d = sqrt(rx * rx + ry * ry + rz * rz), hide = here && d < a.near * (1 - 0.5 * calmK) + v * 0.45; a.e += ((hide ? 0 : 0.86 + 0.14 * sin(a.ph * 0.13)) - a.e) * (1 - exp(-dt * (hide ? 9 : a.e < 0.1 ? 0.22 : 0.55))); a.ph += dt * 1.1; if (a.e > 0.06) { up++; exPut(2, a.x, a.y + a.len * (a.e - 0.5), a.z, a.ph, a.yaw, 1.5, 0, a.len, a.sd, a.e, 0); } }
      if (here && gx * gx + gz * gz < 100 && up < G.f.length * 0.75) crTold(16, 'Garden eels', 'A whole field of them. Hold still and they come back up');
    }
    for (const A of EX.ane) {
      const rx = A.x - px, ry = A.y + 0.4 - py, rz = A.z - pz, d = sqrt(rx * rx + ry * ry + rz * rz); if (d > (LV > 1 ? 35 : 60)) continue; A.ph += dt * 0.9; exPut(4, A.x, A.y, A.z, A.ph, A.yaw, 0, 0, A.s, A.sd, 1, 0); if (d > (LV > 1 ? 15 : 28)) continue;
      const hide = here && d < 1.5 + v * 0.6 - 0.5 * calmK; A.hide += ((hide ? 1 : 0) - A.hide) * (1 - exp(-dt * (hide ? 7 : 0.7))); if (here && d < 3) crTold(32, 'Clownfish', 'The stings that would kill another fish are its front door');
      for (const f of A.f) { // out over the tentacles, or down between them
        f.a += f.w * dt * (0.5 + 0.5 * sin(f.ph * 0.2)); f.ph += dt * (3 + 6 * A.hide); const r = f.r * A.s * (1 - 0.72 * A.hide), k = 1 - exp(-dt * (2.2 + 6 * A.hide)), tx = A.x + cos(f.a) * r, tz = A.z + sin(f.a) * r, ty = A.y + A.s * mix(f.h + 0.07 * sin(f.ph * 0.3), 0.3, A.hide), ex = tx - f.x, ey = ty - f.y, ez = tz - f.z; f.x += ex * k; f.y += ey * k; f.z += ez * k;
        const e = hypot(ex, ez), face = d < 5 && A.hide < 0.5 && f.sd > 0.4, yw = face ? atan2(px - f.x, f.z - pz) : e > 0.02 ? atan2(ex, -ez) : f.yaw; f.yaw += wrapA(yw - f.yaw) * min(1, dt * 5); f.pit += (clamp(ey * 1.5, -0.5, 0.5) - f.pit) * min(1, dt * 4); exPut(3, f.x, f.y, f.z, f.ph, f.yaw, f.pit, 0.12 * sin(f.ph * 0.37), f.len, f.sd, 1, 0); }
    }
    const g = EX.gr, rx = px - g.x, ry = py - g.y, rz = pz - g.z, d = hypot(rx, ry, rz) || 1e-3; if (d < 75) {
      const l = shipL(px, py, pz, g.l), aft = here && abs(l[0]) < 15 && l[1] < -2.2 && l[1] > -7.5 && abs(l[2]) < 6, w = g.w ||= [0, 0, 0]; // someone in the hold: it comes along, a body's length behind
      let ax, ay, az; if (aft) { ax = clamp(l[0], -11, 11); ay = l[1]; az = l[2]; if (d < 5) crTold(64, 'A giant grouper', 'As old as anyone who has dived here. It will see you round the hold'); } else { if ((g.t -= dt) < 0) { g.t = 9 + rnd() * 9; g.go = rr(-9.5, 9.5); } ax = g.go; ay = -4.7 + 0.25 * sin(g.ph * 0.1); az = 0.8 * sin(g.ph * 0.07); }
      const s = shipL(g.x, g.y, g.z, w); let ux = ax - s[0], uy = clamp(ay, -5.4, -4.1) - s[1], uz = clamp(az, -1.6, 1.6) - s[2]; const e = hypot(ux, uy, uz) || 1, want = aft ? clamp((d - 2) * 0.9, d < 1.3 ? -0.7 : 0, 1.5) : min(e * 0.4, 0.45), m = SHIP.m, q = want / e; ux *= q; uy *= q; uz *= q; const k = 1 - exp(-dt * 1.6);
      g.vx += (m[0] * ux + m[3] * uy + m[6] * uz - g.vx) * k; g.vy += (m[1] * ux + m[4] * uy + m[7] * uz - g.vy) * k; g.vz += (m[2] * ux + m[5] * uy + m[8] * uz - g.vz) * k;
      const X = g.x + g.vx * dt, Y = g.y + g.vy * dt, Z = g.z + g.vz * dt; if (solidAt(X, Y, Z) < -0.15) { g.x = X; g.y = Y; g.z = Z; } else { g.vx *= 0.5; g.vy *= 0.5; g.vz *= 0.5; } offRock(g, 0, 0, 0, 0.42, dt); const sx = sin(g.yaw), cz = -cos(g.yaw); offRock(g, sx * 0.6, 0, cz * 0.6, 0.24, dt); offRock(g, -sx * 0.6, 0, -cz * 0.6, 0.16, dt);
      if (d < 1.15 && here) { const p = (1.15 - d) * min(1, dt * 6) / d, X = g.x - rx * p, Y = g.y - ry * p, Z = g.z - rz * p; if (solidAt(X, Y, Z) < -0.15) { g.x = X; g.y = Y; g.z = Z; } }
      const sp = hypot(g.vx, g.vz), yw = aft && d < 4 ? atan2(rx, -rz) : sp > 0.08 ? atan2(g.vx, -g.vz) : g.yaw, dy = wrapA(yw - g.yaw); g.yaw += clamp(dy * 1.6, -1.1, 1.1) * dt; g.pit += (clamp(aft && d < 4 ? atan2(ry, hypot(rx, rz)) * 0.6 : g.vy, -0.4, 0.4) - g.pit) * min(1, dt * 1.5); g.rol += (clamp(dy * 0.15, -0.15, 0.15) - g.rol) * min(1, dt * 2); g.ph += dt * (1.3 + sp * 3);
      exPut(1, g.x, g.y, g.z, g.ph, g.yaw, g.pit, g.rol, g.len, 0.4, 0.45 + min(sp, 0.7), 0);
    }
  }
  if (LAND.on && py > -2 && abs(px - IMX) < LIN + 30 && abs(pz - IMZ) < LIN + 30) for (const c of EX.sho) {
    const rx = c.x - px, rz = c.z - pz; if (rx * rx + rz * rz > (LV > 1 ? 25 * 25 : 45 * 45)) continue; const d = hypot(rx, c.y - py + 1.2, rz) || 1e-3, sx = cos(c.yaw), sz = sin(c.yaw), run = here && d < 4.5, far = hypot(c.x - c.hx, c.z - c.hz); c.t -= dt;
    if (here && d < 6) crTold(128, 'Shore crabs', 'Quick, sideways, and gone down a hole before you get there. Stand still');
    c.dig = c.dig ? d < 6.5 && v > 0.25 || c.dig > dt && (c.dig -= dt) > 0 ? c.dig : 0 : here && d < 2.1 ? 1.5 + 2 * c.sd : 0; c.dn += ((c.dig ? 1 : 0) - c.dn) * (1 - exp(-dt * (c.dig ? 7 : 1.6)));
    if (c.dn > 0.3) c.sp *= exp(-dt * 9); else if (run) { c.dir = sx * rx + sz * rz > 0 ? 1 : -1; c.sp += (2.1 - c.sp) * min(1, dt * 9); c.yaw += wrapA(atan2(rz, rx) + (c.dir < 0 ? PI : 0) - c.yaw) * min(1, dt * 4); }
    else { if (c.t < 0) { c.t = 0.8 + rnd() * 4; c.go = rnd() < 0.5 ? 0.35 : 0; if (far > 3.5) { c.go = 0.6; c.yaw = atan2(c.hz - c.z, c.hx - c.x) + (c.dir < 0 ? PI : 0); } else if (rnd() < 0.4) c.dir = -c.dir; } c.sp += (c.go - c.sp) * min(1, dt * 6); }
    const X = c.x + sx * c.dir * c.sp * dt, Z = c.z + sz * c.dir * c.sp * dt, h1 = landAt(X, Z); if (h1 > 0.45 && h1 < 3.4 && landSolid(X, h1 + 0.2, Z) < 0) { c.x = X; c.z = Z; } else { c.sp = 0; if (run) c.dig ||= 1.5; else c.dir = -c.dir; }
    c.ph += c.dir * c.sp * dt / c.len * 6; const h = landAt(c.x, c.z), e = 0.2, lean = atan2(landAt(c.x + sx * e, c.z + sz * e) - landAt(c.x - sx * e, c.z - sz * e), 2 * e), up = atan2(landAt(c.x + sz * e, c.z - sx * e) - landAt(c.x - sz * e, c.z + sx * e), 2 * e); c.y = h;
    if (c.dn < 0.97) exPut(5, c.x, h + c.len * (0.15 - 0.42 * c.dn), c.z, c.ph, c.yaw, up, -lean, c.len, c.sd, min(c.sp * 4, 1), 0);
  }
  for (let i = 0; i < 6; i++) if (N[i]) Q.writeBuffer(EX.ib, EX.off[i] * 48, EX.D, EX.off[i] * 12, N[i] * 12);
}
function moreDraw(r) { r.setPipeline(pSwim); r.setVertexBuffer(0, vbMesh); r.setVertexBuffer(1, EX.ib); r.setIndexBuffer(ibMesh, 'uint32'); for (let i = 0; i < 5; i++) if (EX.n[i]) { const m = meshes[SWI + EXK[i] - 1]; r.drawIndexed(m.ib.length, EX.n[i], m.i0, m.v0, EX.off[i]); } }
// on the beach, for the island's passes (land.js)
function shoreDraw(r) { if (!EX.n[5]) return; const m = meshes[SWI + 22]; r.setVertexBuffer(0, vbMesh); r.setVertexBuffer(1, EX.ib); r.setIndexBuffer(ibMesh, 'uint32'); r.drawIndexed(m.ib.length, EX.n[5], m.i0, m.v0, EX.off[5]); }
