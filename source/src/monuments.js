// ============================================================================
// set pieces out in the open ocean, each a distance function meshed like the galleon (ship.js: buildSDF), standing on
// a levelled site (SITES in math.js). Local frame: x forward, y up from the ground.
// ============================================================================
// name, site, yaw, solid material (shaders.js W_SOLID), grid corner, grid size (metres), voxel size, WGSL body of SDF(q)
// and MAT(q) (true: the second material)
const MONS = [
  ['Temple ruins', 0, 0.4, 6, [-23, -1.5, -18], [46, 14.5, 36], 0.15, /*wgsl*/`
fn SDF(q: vec3f) -> f32 {
  var d = sdBox(q - vec3f(0., .2, 0.), vec3f(16., .8, 10.)) - .08;
  d = min(d, sdBox(q - vec3f(0., 1.2, 0.), vec3f(14.6, .4, 8.6)) - .05);
  d = min(d, sdBox(q - vec3f(0., 1.8, 0.), vec3f(13.2, .3, 7.2)) - .04);
  let ci = clamp(round(q.x / 4.), -3., 3.);
  let cx = q.x - ci * 4.; let sd = select(-1., 1., q.z > 0.); let cz = abs(q.z) - 5.4;
  let id = ci * 2. + sd;
  let full = sd > 0. && ci <= 0.;
  let hgt = select(mix(1.5, 7.5, hash11(id * 7.31 + 1.7)), 9., full);
  let a = atan2(cz, cx);
  let rr = .68 - .04 * (q.y - 2.1) / 9. + .025 * cos(a * 20.);
  var col = max(length(vec2f(cx, cz)) - rr, abs(q.y - (2.1 + hgt * .5)) - hgt * .5);
  col = max(col, select(q.y - (2.1 + hgt) - .35 * cx + .25 * cz, -1e3, full));
  col = min(col, sdBox(vec3f(cx, q.y - 2.35, cz), vec3f(.95, .25, .95)));
  col = min(col, select(1e3, sdBox(vec3f(cx, q.y - 11.25, cz), vec3f(.95, .25, .95)), full));
  d = min(d, col);
  d = min(d, sdBox(q - vec3f(-6., 11.95, 5.4), vec3f(7.2, .45, .9)));
  d = min(d, sdCapsule(q, vec3f(3., .45, -12.5), vec3f(11., .5, -15.), .62));
  d = min(d, sdCapsule(q, vec3f(-9., .5, 12.2), vec3f(-15.5, .4, 16.), .6));
  d = min(d, sdCyl(q - vec3f(14.5, .55, 12.), .68, .55));
  d = min(d, sdCyl(q - vec3f(16.2, .45, 9.6), .66, .45));
  d = min(d, sdBox(q - vec3f(-17., .5, -6.), vec3f(1.2, .6, .8)) - .08);
  d = min(d, sdBox(q - vec3f(18., .4, -3.), vec3f(.9, .45, 1.4)) - .08);
  var hq = q - vec3f(-20., 1.3, 4.);
  let hr = rot2(.5) * hq.xz; hq = vec3f(hr.x, hq.y, hr.y);
  var head = sdEll(hq, vec3f(1.5, 1.9, 1.7));
  head = smin(head, sdCapsule(hq, vec3f(1.45, .25, 0.), vec3f(1.85, -.35, 0.), .32), .2);
  head = smin(head, sdEll(hq - vec3f(1.2, -1.05, 0.), vec3f(.6, .35, .8)), .25);
  head = max(head, -sdEll(hq - vec3f(1.35, .55, .62), vec3f(.3, .2, .32)));
  head = max(head, -sdEll(hq - vec3f(1.35, .55, -.62), vec3f(.3, .2, .32)));
  d = min(d, head);
  return d + (vn(q * 1.7) - .5) * .06 + (vn(q * .4) - .5) * .1;
}
fn MAT(q: vec3f) -> bool { return false; }`],
  ['Fighter wreck', 1, 2.2, 7, [-6, -1, -6.5], [12, 4, 15], 0.08, /*wgsl*/`
fn SDF(q0: vec3f) -> f32 {
  var q = q0 - vec3f(0., .55, 0.);
  let r1 = rot2(.21) * q.zy; q = vec3f(q.x, r1.y, r1.x);
  let r2 = rot2(-.1) * q.xy; q = vec3f(r2.x, r2.y, q.z);
  let xr = clamp(q.x, -4.6, 4.);
  let rf = mix(.32, .85, smoothstep(-4.6, -.5, xr)) * (1. - smoothstep(3., 4.3, xr) * .35);
  var d = (length(vec2f(q.y, q.z)) - rf) * .8;
  d = max(d, max(q.x - 4.3, -4.8 - q.x));
  let az = abs(q.z);
  let chord = mix(1.1, .55, sat(az / 5.6));
  var wing = sdBox(vec3f(q.x - 1. + .12 * az, q.y + .25 - .06 * az, az - 2.9), vec3f(chord, .08, 2.9));
  wing = max(wing, select(-1e3, q.z - 3.4, q.z > 0.));
  d = min(d, wing - .02);
  d = min(d, sdBox(q - vec3f(4.7, -.05, 6.2), vec3f(.6, .07, 1.7)) - .02);
  d = min(d, sdBox(vec3f(q.x + 4.25, q.y - .05, az - .95), vec3f(.45, .05, .95)) - .02);
  d = min(d, sdBox(vec3f(q.x + 4.3 + .25 * (q.y - .5), q.y - .75, q.z), vec3f(.42, .65, .05)) - .02);
  d = min(d, sdEll(q - vec3f(.4, .62, 0.), vec3f(1.1, .42, .4)));
  for (var k = 0; k < 3; k++) {
    let ang = f32(k) * 2.094 + .4;
    let tip = vec3f(4.45 - .25 * f32(k == 1), 0., 0.) + vec3f(0., cos(ang), sin(ang)) * 1.3;
    d = min(d, sdCapsule(q, vec3f(4.4, 0., 0.), tip, .09));
  }
  d = min(d, sdCyl(vec3f(q.x - 4.35, q.z, q.y), .3, .15));
  return d;
}
fn MAT(q: vec3f) -> bool { return true; }`],
  ['Submarine', 2, -0.5, 7, [-32, -2.5, -8], [64, 14, 16], 0.2, /*wgsl*/`
fn SDF(q0: vec3f) -> f32 {
  var q = q0 - vec3f(0., 1.6, 0.);
  let r1 = rot2(.38) * q.zy; q = vec3f(q.x, r1.y, r1.x);
  let t = clamp(q.x / 30., -1., 1.);
  let rr = 3.3 * sqrt(max(1. - pow(abs(t), 3.), 0.)) * (1. - .15 * max(-t, 0.));
  var d = (length(q.yz) - rr) * .75;
  d = max(d, abs(q.x) - 30.);
  d = min(d, sdBox(q - vec3f(7., 4.6, 0.), vec3f(4., 2.2, .75)) - .35);
  d = min(d, sdBox(q - vec3f(7.8, 5.4, 0.), vec3f(.9, .08, 2.6)) - .04);
  d = min(d, sdBox(q - vec3f(-27., 0., 0.), vec3f(1.4, .08, 3.6)) - .04);
  d = min(d, sdBox(q - vec3f(-27., 0., 0.), vec3f(1.4, 3.4, .08)) - .04);
  d = min(d, sdCapsule(q, vec3f(7., 6.8, 0.), vec3f(7.3, 9.6, 0.), .12));
  let hole = sdEll(q - vec3f(-8., 1.5, 2.6), vec3f(4., 2., 2.)) + (vn(q * .6) - .5) * 1.6;
  d = max(d, -hole);
  d = max(d, -(length(q.yz) - rr + .3));  // hollow: the hull is a shell you can look into through the tear
  d = min(d, max(sdBox(q - vec3f(0., 3., 0.), vec3f(24., .25, 1.)), length(q.yz) - rr - .6));
  return d;
}
fn MAT(q: vec3f) -> bool { return true; }`],
  ['Whale fall', 3, 1.1, 8, [-15, -1.5, -6], [29, 4.5, 12], 0.1, /*wgsl*/`
fn SDF(q: vec3f) -> f32 {
  let bend = sin(q.x * .18) * 1.2;
  let s = vec3f(q.x, q.y - .55, q.z - bend);
  var d = sdEll(s - vec3f(8., .1, 0.), vec3f(3.4, .75, 1.5));
  d = min(d, sdCapsule(s, vec3f(6., -.35, .9), vec3f(12., -.5, 1.6), .2));
  d = min(d, sdCapsule(s, vec3f(6., -.35, -.9), vec3f(12., -.6, -1.4), .2));
  let vx = clamp(round(s.x / .6), -22., 7.);
  let lv = vec3f(s.x - vx * .6, s.y, s.z);
  let vs = mix(.12, .36, smoothstep(-13., 2., vx * .6));
  d = min(d, sdBox(lv, vec3f(.2, vs, vs)) - .05);
  d = min(d, sdBox(lv - vec3f(0., vs + .25, 0.), vec3f(.05, .3 * vs / .36, .06)));
  let ri = clamp(round((s.x - 2.) / .75), -12., 0.);
  let rx = s.x - 2. - ri * .75;
  let rR = mix(1., 1.9, smoothstep(-12., -2., ri));
  let rib = length(vec2f(length(vec2f(s.y + .2, abs(s.z) - .2)) - rR, rx)) - .07;
  d = min(d, max(rib, s.y - .5));
  d = min(d, sdCapsule(s, vec3f(3., -.2, 1.8), vec3f(1., -.4, 4.5), .14));
  return d;
}
fn MAT(q: vec3f) -> bool { return false; }`],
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
  for (const [name, si, yaw, mat, o, sz, vs, code] of MONS) {
    const s = SITES[si], n = sz.map((v) => Math.ceil(v / vs / 4) * 4), q = qAxis(0, 1, 0, yaw);
    const b = makeBody(s[0], hAt(s[0], s[1]) - 0.15, s[1], q, o, n, vs);
    const mesh = await buildSDF(SDF_HEAD + code + SDF_PASSES, o, n, vs, (G) => bodyGrid(b, G));
    BODIES.push(b); PLACES.push([name, s[0], s[1]]);
    out.push({ mesh, inst: [b.c[0], b.c[1], b.c[2], 1, q[0], q[1], q[2], q[3], mat, 0, 1, 0] });
    if (si === 5) for (const v of [[0, 9, 0], [9, 6, 5], [-7, 7.5, 8], [4, 4.5, -9]]) VENTS_W.push(bodyW(b, v[0], v[1] + 1.5, v[2]));
  }
  return out;
}
