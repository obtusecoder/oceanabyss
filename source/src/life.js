// ============================================================================
// larger wildlife out in the open ocean: sharks, dolphins, humpback whales, sea turtles. Each species is a smooth
// distance function (body profile + wing-section fins) meshed like the set pieces (ship.js), modelled 10 units long
// with the nose along +z and stored at length 1. fauna.js moves them, W_ANIM vsSwim bends them.
// ============================================================================
const LIFE_HEAD = SDF_HEAD + /*wgsl*/`
// fin: elliptic wing section swept from root a to tip b, half chord ca -> cb along z, thickness th of the chord
fn fin(p: vec3f, a: vec3f, b: vec3f, ca: f32, cb: f32, th: f32) -> f32 {
  let s = normalize(vec3f(b.xy - a.xy, 0.)); let L = length(b.xy - a.xy); let r = dot(p.xy - a.xy, s.xy); let h = sat(r / L);
  let c = mix(ca, cb, pow(h, .8)) * sqrt(max(1. - pow(h, 6.), .02)); let q = p - mix(a, b, h * mix(.75, 1., h) + 0.);
  let zc = mix(a.z, b.z, h * h * .35 + h * .65); let per = dot(p.xy - a.xy, vec2f(-s.y, s.x));
  let e = vec2f((p.z - zc) / c, per / (c * th)); let m = max(length(e), 1e-3); let d = (m - 1.) / max(length(e / vec2f(c, c * th)) / m, 1e-3) - .012; // true distance near the surface: thin edges mesh cleanly
  return max(d, max(r - L, -r - .4));
}
fn mx(p: vec3f) -> vec3f { return vec3f(abs(p.x), p.yz); }
// body: half width, half height and centre line at 10 stations from tail z0 to nose z1
fn body(p: vec3f, z0: f32, z1: f32, T: array<vec3f, 10>) -> f32 {
  var t = T; let u = clamp((p.z - z0) / (z1 - z0), 0., 1.) * 9.; let i = min(i32(u), 8); let f = u - f32(i);
  let a = t[max(i - 1, 0)]; let b = t[i]; let c = t[i + 1]; let d = t[min(i + 2, 9)];
  let v = .5 * (2. * b + (c - a) * f + (2. * a - 5. * b + 4. * c - d) * f * f + (3. * b - a - 3. * c + d) * f * f * f);
  let w = max(v.xy, vec2f(.03)); let e = max(max(z0 - p.z, p.z - z1), 0.);
  return (length(vec2f(p.x / w.x, (p.y - v.z) / w.y)) - 1.) * min(w.x, w.y) + e;
}
fn MAT(q: vec3f) -> bool { return false; }
`;
const LIFE_SDF = [
  ['Shark', [-2.7, -1.6, -6.2], [5.4, 4, 11.6], /*wgsl*/`
fn SDF(p: vec3f) -> f32 {
  let q = mx(p);
  var d = body(p, -4.3, 5., array<vec3f, 10>(vec3f(.12, .17, .03), vec3f(.21, .29, .02), vec3f(.4, .5, 0.), vec3f(.62, .75, 0.), vec3f(.79, .92, 0.), vec3f(.86, .97, 0.), vec3f(.82, .87, .03), vec3f(.68, .66, .07), vec3f(.44, .37, .1), vec3f(.08, .07, .12)));
  d = max(d, -sdEll(p - vec3f(0., -.56, 3.65), vec3f(.62, .07, .4)));
  d = smin(d, fin(p, vec3f(0., .7, 1.), vec3f(0., 2.15, -.35), .85, .16, .13), .22);
  d = smin(d, fin(q, vec3f(.55, -.42, 1.75), vec3f(2.45, -1.05, .35), .68, .16, .21), .2);
  d = smin(d, fin(q, vec3f(.25, -.55, -1.5), vec3f(.8, -.95, -2.), .32, .08, .14), .1);
  d = smin(d, fin(p, vec3f(0., .4, -2.4), vec3f(0., .82, -2.85), .24, .07, .16), .08);
  d = smin(d, fin(p, vec3f(0., -.36, -2.55), vec3f(0., -.76, -3.), .22, .07, .16), .08);
  d = smin(d, fin(p, vec3f(0., -.1, -4.15), vec3f(0., 1.95, -5.75), .52, .13, .13), .12);
  d = smin(d, fin(p, vec3f(0., .1, -4.15), vec3f(0., -1.15, -5.), .45, .1, .13), .12);
  return d;
}`],
  ['Dolphin', [-2, -1.7, -5.8], [4, 3.8, 11], /*wgsl*/`
fn SDF(p: vec3f) -> f32 {
  let q = mx(p);
  var d = body(p, -4.3, 4.1, array<vec3f, 10>(vec3f(.13, .2, .02), vec3f(.24, .34, .02), vec3f(.46, .56, .01), vec3f(.7, .79, 0.), vec3f(.88, .97, 0.), vec3f(.95, 1.02, 0.), vec3f(.9, .95, .02), vec3f(.78, .82, .06), vec3f(.62, .64, .1), vec3f(.3, .34, .06)));
  d = smin(d, sdCapsule(p * vec3f(.72, 1., 1.), vec3f(0., -.12, 3.7), vec3f(0., -.14, 4.95), .15), .3);
  d = max(d, -sdBox(p - vec3f(0., -.15, 4.7), vec3f(.5, .012, .75)));
  d = smin(d, fin(p, vec3f(0., .75, .35), vec3f(0., 1.8, -.95), .72, .1, .14), .2);
  d = smin(d, fin(q, vec3f(.55, -.5, 1.75), vec3f(1.7, -1.3, .75), .44, .11, .26), .15);
  d = smin(d, fin(q, vec3f(0., .02, -4.2), vec3f(1.6, .02, -5.05), .55, .09, .13), .14);
  return d;
}`],
  ['Humpback', [-4.3, -2.2, -5.9], [8.6, 4.2, 11.4], /*wgsl*/`
fn SDF(p: vec3f) -> f32 {
  let q = mx(p);
  var d = body(p, -4.4, 5., array<vec3f, 10>(vec3f(.15, .22, .12), vec3f(.32, .4, .1), vec3f(.62, .7, .06), vec3f(.95, 1., 0.), vec3f(1.16, 1.18, -.05), vec3f(1.22, 1.2, -.12), vec3f(1.15, 1.08, -.14), vec3f(1., .88, -.1), vec3f(.72, .58, -.02), vec3f(.22, .14, .08)));
  d = max(d, -sdBox(p - vec3f(0., -.02 - .06 * (p.z - 3.6) * (p.z - 3.6) * .3, 4.), vec3f(2., .022, 1.25)));
  let bump = 1. + .13 * sin(q.x * 5.2);
  d = smin(d, fin(vec3f(q.xy, (q.z - 1.2) / bump + 1.2), vec3f(.95, -.55, 2.), vec3f(4.05, -1.7, -.1), .56, .2, .16), .22);
  d = smin(d, fin(p, vec3f(0., .85, -1.2), vec3f(0., 1.42, -1.95), .5, .1, .3), .3);
  d = smin(d, fin(q, vec3f(0., .1, -4.3), vec3f(2.15, .15, -5.2), .7, .1, .13), .18);
  return d;
}`],
  ['Turtle', [-6, -1.5, -5.4], [12, 3.4, 10.8], /*wgsl*/`
fn SDF(p: vec3f) -> f32 {
  let q = mx(p);
  let sy = select(1.25, .62, p.y < 0.);
  var d = sdEll(p - vec3f(0., .05, -.3), vec3f(2.75 - .12 * p.z, sy, 3.5));
  d = smin(d, sdEll(p - vec3f(0., 0., -.35), vec3f(3.05 - .14 * p.z, .24, 3.85)), .25);
  d = smin(d, sdCapsule(p, vec3f(0., .05, 2.6), vec3f(0., .22, 3.9), .42), .3);
  d = smin(d, sdEll(p - vec3f(0., .3, 4.35), vec3f(.58, .52, .85)), .15);
  d = smin(d, fin(q, vec3f(1.7, -.1, 2.35), vec3f(5.7, -.35, .1), .85, .24, .16), .22);
  d = smin(d, fin(q, vec3f(1.4, -.15, -2.9), vec3f(3., -.35, -4.6), .7, .38, .17), .2);
  d = smin(d, sdCapsule(p, vec3f(0., -.05, -3.7), vec3f(0., -.1, -4.7), .14), .15);
  return d;
}`],
];
async function buildLife() {
  const out = [];
  for (const [name, o, sz, code] of LIFE_SDF) {
    const vs = { Turtle: 0.085, Stingray: 0.09, Grouper: 0.09, Clownfish: 0.13, 'Beach crab': LV > 1 ? 0.15 : 0.105 }[name] ?? 0.07, n = sz.map((v) => Math.ceil(v / vs / 4) * 4), b = { cn: n.map((v) => v / 2), g: null };
    const m = await buildBody(b, name, LIFE_HEAD + code + SDF_PASSES, o, n, vs), f = new Float32Array(m.vb);
    for (let i = 0; i < f.length; i += 4) { f[i] /= 10; f[i + 1] /= 10; f[i + 2] /= 10; }
    if (CAP) (window.__tris ||= {})[name] = m.ib.length / 3; out.push(m);
  }
  const c = out.pop(); out.push(eelMesh().build(), anemoneMesh().build(), c); return out; // the beach crab last (more.js)
}
// instances: centre x, y, z, loop radius, then seed, angular speed (sign: direction), length (m), kind
function makeLife() {
  rseed(31);
  const L = [[], [], [], []], gy = (x, z) => hAt(x, z);
  const add = (k, x, z, up, R, len, sp) => L[k].push(x, gy(x, z) + up, z, R, rnd(), sp * (rnd() < 0.5 ? -1 : 1) / R, len, k);
  // reef sharks around the set pieces and canyons, a few big ones in the deep
  for (let i = 0; i < 26; i++) { const s = SITES[i % SITES.length], a = rnd() * TAU, r = rr(40, 160); add(0, s[0] + cos(a) * r, s[1] + sin(a) * r, rr(5, 14), rr(18, 45), rr(1.6, 2.8), rr(1.6, 2.4)); }
  for (let i = 0; i < 8; i++) { const a = rnd() * TAU, r = rr(250, 2200); add(0, cos(a) * r, sin(a) * r, rr(8, 25), rr(30, 70), rr(2.6, 4), 2); }
  // dolphin pods near the surface
  for (let p = 0; p < 6; p++) { const a = rnd() * TAU, r = rr(300, 2000), x = cos(a) * r, z = sin(a) * r, R = rr(40, 90), sp = rr(5, 7) * (rnd() < 0.5 ? -1 : 1); for (let i = 0; i < 5; i++) L[1].push(x + rr(-6, 6), rr(-12, -4), z + rr(-6, 6), R + rr(-4, 4), p * 0.13 + rnd() * 0.02, sp / R, rr(2, 2.6), 1); }
  // humpbacks cruising mid-water in big loops
  for (const [x, z] of [[900, -900], [-1100, 400], [300, 1500]]) L[2].push(x, rr(-30, -18), z, rr(160, 260), rnd(), 1.4 / 200, rr(13, 15), 2);
  // sea turtles over the reef plateau, the kelp and the ruins
  for (let i = 0; i < 18; i++) { const c = i < 10 ? [-1450, 1300] : SITES[i % SITES.length], a = rnd() * TAU, r = rr(20, i < 10 ? 400 : 120); add(3, c[0] + cos(a) * r, c[1] + sin(a) * r, rr(2, 8), rr(10, 30), rr(0.9, 1.3), rr(0.5, 0.8)); }
  return L.map((a) => new Float32Array(a));
}
// jellyfish blooms drifting in the open water: x, y, z, size, seed, 0, 0, 0
function makeJellies() {
  rseed(32); const J = [];
  for (let b = 0; b < 12; b++) {
    const a = rnd() * TAU, r = rr(260, 2300), cx = cos(a) * r, cz = sin(a) * r;
    for (let i = 0; i < 70; i++) { const x = cx + rr(-30, 30), z = cz + rr(-30, 30), g = hAt(x, z); J.push(x, rr(max(g + 4, -60), -4), z, rr(0.25, 0.6), rnd(), 0, 0, 0); }
  }
  return new Float32Array(J);
}
// a jellyfish as a net of parameters, given its shape in the shader (W_SPR vsJel): x = angle round the bell, y = way down
// the part 0..1, z = side of a ribbon, part (4th normal component): 0 bell, 1 its underside, 2 mouth arms, 3 tentacles
function jellyMesh(fine) {
  const m = new Mesh(), N = fine ? 32 : 14, K = fine ? 10 : 5, net = (part, nx, ny, f) => { const o = m.p.length / 3; for (let i = 0; i <= nx; i++) for (let j = 0; j <= ny; j++) { const [a, v, s] = f(i / nx, j / ny); m.v(a, v, s, part / 4); } for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) { const q = o + i * (ny + 1) + j; m.quad(q, q + 1, q + ny + 2, q + ny + 1); } };
  net(0, N, K, (a, v) => [a * TAU, v, 0]); if (fine) net(1, N, 5, (a, v) => [a * TAU, 0.35 + v * 0.65, 0]);
  for (let i = 0; i < 4; i++) net(2, fine ? 2 : 1, fine ? 16 : 6, (a, v) => [(i + 0.5) * TAU / 4, v, a * 2 - 1]);
  const T = fine ? 24 : 10; for (let i = 0; i < T; i++) net(3, 1, fine ? 12 : 5, (a, v) => [i / T * TAU, v, a * 2 - 1]);
  return m;
}
