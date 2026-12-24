// ============================================================================
// WGSL sources
// ============================================================================

const W_NOISE = /*wgsl*/`
fn ss(a: f32, b: f32, x: f32) -> f32 { let t = clamp((x - a) / (b - a), 0., 1.); return t * t * (3. - 2. * t); }
fn h31(p: vec3f) -> f32 { var q = fract(p * vec3f(.1031, .1030, .0973)); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
fn h33(p: vec3f) -> vec3f { var q = fract(p * vec3f(.1031, .1030, .0973)); q += dot(q, q.yxz + 33.33); return fract((q.xxy + q.yxx) * q.zyx); }
fn vn(p: vec3f) -> f32 {
  let i = floor(p); let f = fract(p); let u = f * f * (3. - 2. * f);
  return mix(mix(mix(h31(i), h31(i + vec3f(1., 0., 0.)), u.x), mix(h31(i + vec3f(0., 1., 0.)), h31(i + vec3f(1., 1., 0.)), u.x), u.y),
             mix(mix(h31(i + vec3f(0., 0., 1.)), h31(i + vec3f(1., 0., 1.)), u.x), mix(h31(i + vec3f(0., 1., 1.)), h31(i + vec3f(1., 1., 1.)), u.x), u.y), u.z);
}
fn fbm(p: vec3f, n: i32) -> f32 {
  var a = .5; var s = 0.; var q = p;
  for (var i = 0; i < n; i++) { s += a * vn(q); q = q * 2.03 + vec3f(17.1, 31.7, 5.3); a *= .5; }
  return s / (1. - 2. * a);
}
fn wor(p: vec3f) -> f32 {
  let i = floor(p); let f = fract(p); var d = 9.;
  for (var x = -1; x <= 1; x++) { for (var y = -1; y <= 1; y++) { for (var z = -1; z <= 1; z++) {
    let o = vec3f(f32(x), f32(y), f32(z)); let r = o + h33(i + o) - f; d = min(d, dot(r, r));
  } } }
  return sqrt(d);
}
`;

// open-ocean seabed height function (outer.js draws it, the garden's edge blends into it)
const W_HFN = /*wgsl*/`
const SITES = array<vec3f, ${SITES.length}>(${SITES.map((s) => `vec3f(${s[0]}., ${s[1]}., ${s[2]}.)`).join(', ')});
fn H0(p: vec2f) -> vec2f { // height, rock (1 on ridges and canyon walls)
  let w = vec2f(fbm(vec3f(p * .0011, 1.3), 3), fbm(vec3f(p * .0011, 8.7), 3)) - .5;
  let q = p + w * 500.;
  let reg = fbm(vec3f(q * .00045, 2.1), 4);
  var h = -60. + (reg - .5) * 90.;
  // sandy plains: broad flats where the local relief fades out
  let pl = ss(.46, .62, fbm(vec3f(q * .0012, 4.4), 3));
  let hill = (fbm(vec3f(q * .006, 6.), 4) - .5) * 40.;
  let rough = (fbm(vec3f(q * .03, 9.), 3) - .5) * 6. + (fbm(vec3f(q * .11, 3.), 2) - .5) * 1.6;
  h += (hill + rough) * (1. - .8 * pl);
  // a network of canyons (follow one and it leads somewhere), and rocky ridges between the basins
  let rv = 1. - abs(2. * fbm(vec3f(q * .0016, 12.), 3) - 1.);
  let cv = ss(.86, .975, rv) * (1. - .5 * pl);
  h -= 38. * cv;
  let rr = 1. - abs(2. * fbm(vec3f(q * .0035, 15.), 3) - 1.);
  let rd = ss(.78, .96, rr) * (1. - pl);
  h += 22. * rd;
  // the deep basin (south-east) and a shallow reef plateau (north-west)
  let db = length(p - vec2f(1500., -1350.));
  h = mix(h, -150. + hill * .5 + rough, ss(750., 300., db));
  let rp = length(p - vec2f(-1450., 1300.));
  h = mix(h, -13. + hill * .25 + rough, ss(650., 350., rp));
  // the garden in the middle sits at about -45 m
  let r = length(p);
  h = mix(h, -45.5 + rough * .4, ss(700., 230., r));
  return vec2f(min(h, -6.), clamp(max(ss(.3, .9, cv) * .8, rd), 0., 1.));
}
fn Hw(p: vec2f) -> vec2f {
  var h = H0(p);
  for (var i = 0; i < ${SITES.length}; i++) {
    let s = SITES[i]; let d = length(p - s.xy);
    if (d < s.z * 1.8) { let c = H0(s.xy).x; let k = ss(s.z * 1.8, s.z, d); h = vec2f(mix(h.x, c + (h.x - c) * .08, k), h.y * (1. - k)); }
  }
  return h;
}
`;

// ---------------------------------------------------------------- terrain density (compute)
const W_DENS = W_NOISE + W_HFN + /*wgsl*/`
struct U { n: vec4u, o: vec4f, c: vec4u };
@group(0) @binding(0) var<uniform> u: U;
@group(0) @binding(1) var<storage, read_write> D: array<f32>;
@group(0) @binding(2) var<storage, read> P: array<vec4f>;
fn smax(a: f32, b: f32, k: f32) -> f32 { let h = max(k - abs(a - b), 0.) / k; return max(a, b) + h * h * k * .25; }
fn smin(a: f32, b: f32, k: f32) -> f32 { return -smax(-a, -b, k); }
fn seg2(p: vec2f, a: vec2f, b: vec2f) -> f32 { let pa = p - a; let ba = b - a; let h = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-4), 0., 1.); return length(pa - ba * h); }
fn seg3(p: vec3f, a: vec3f, b: vec3f) -> f32 { let pa = p - a; let ba = b - a; let h = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-4), 0., 1.); return length(pa - ba * h); }
fn dens(p: vec3f) -> f32 {
  let w = vec3f(fbm(p * .04 + 11., 3), fbm(p * .04 + 47., 3), fbm(p * .04 + 83., 3)) - .5;
  let q = p + w * vec3f(15., 6., 15.);
  let g0 = -45.5 + 7. * (fbm(vec3f(q.xz * .011, 3.), 4) - .5) + 1.6 * (fbm(vec3f(q.xz * .07, 9.), 3) - .5);
  let tn = 3. * (fbm(vec3f(q.xz * .09, 2.), 3) - .5);
  var dm = -1e3; var de = 1e3;
  var k = 0u;
  for (var i = 0u; i < u.c.x; i++) {
    let a = P[k]; let b = P[k + 1u]; k += 2u;
    let yr = clamp((p.y - g0) / (b.y - g0), 0., 1.3);
    var e = seg2(q.xz, a.xy, a.zw) - b.x;
    e -= b.z * ss(.3, .92, yr) + 3. * (1. - yr) * (1. - yr) - b.w * ss(.0, .5, yr) * (1. - ss(.5, 1., yr));
    dm = smax(dm, smin(-e, b.y + tn - p.y, 3.), 2.5);
    de = min(de, e);
  }
  var clr = 0.;
  let kc = (u.c.x + u.c.y + u.c.z) * 2u;
  for (var i = 0u; i < u.c.w; i++) {
    let a = P[kc + i * 2u]; let b = P[kc + i * 2u + 1u];
    clr = max(clr, 1. - ss(0., b.y, seg2(q.xz, a.xy, a.zw) - b.x));
  }
  let rad = length(p.xz) + w.x * 14.;
  let n = fbm(vec3f(q.xz * .0125, 1.7), 4);
  let ring = 0.;
  let plat = max(ss(.5, .565, n) * (1. - clr), ring);
  let th = g0 + plat * mix(26. + 17. * fbm(vec3f(q.xz * .03, 5.), 2), 60., ring);
  var d = smax(g0 + 4.5 * ss(10., 0., de) - p.y, dm, 3.);
  d = smax(d, (th - p.y) * .7, 3.);
  k = u.c.x * 2u;
  for (var i = 0u; i < u.c.y; i++) {
    let a = P[k]; let b = P[k + 1u]; k += 2u;
    var r = p + w * 3. - a.xyz;
    let cs = cos(a.w); let sn = sin(a.w);
    r = vec3f(cs * r.x + sn * r.z, r.y / b.z, -sn * r.x + cs * r.z);
    d = smax(d, b.y - length(vec2f(length(r.xy) - b.x, r.z)), 1.5);
  }
  let hg = p.y - g0;
  let rk = mix(.25, 1., ss(.5, 5., hg));
  d += rk * ((.5 - wor(p * .17 + w * 2.)) * 3.4 + (.5 - wor(p * .41 + 7.)) * 1.3 + (fbm(p * .3, 3) - .5) * 2.2);
  d += rk * 2.2 * (abs(fract(p.y * .21 + w.y * 2.2) - .5) - .25);
  for (var i = 0u; i < u.c.z; i++) {
    let a = P[k]; let b = P[k + 1u]; k += 2u;
    d = smin(d, seg3(p + w * 2., a.xyz, b.xyz) - a.w, 2.);
  }
  // the garden's edge: the open-ocean seabed (outer.js), the same surface the grid out there draws
  let ce = max(abs(p.x), abs(p.z));
  if (ce > 150.) { d = mix(d, Hw(p.xz).x - p.y, ss(158., 186., ce)); }
  return min(d, 3. - p.y);
}
@compute @workgroup_size(4, 4, 4) fn main(@builtin(global_invocation_id) gid: vec3u) {
  let id = gid + vec3u(0u, 0u, u.n.w); // z slab offset (one slab per submit)
  if (any(id >= u.n.xyz)) { return; }
  var d = dens(u.o.xyz + vec3f(id) * u.o.w);
  if (id.x == 0u || id.z == 0u || id.x == u.n.x - 1u || id.z == u.n.z - 1u || id.y == u.n.y - 1u) { d = -1.; }
  D[id.x + u.n.x * (id.y + u.n.y * id.z)] = d;
}
`;

// ---------------------------------------------------------------- fullscreen helpers
const W_FS = /*wgsl*/`
@vertex fn vs(@builtin(vertex_index) i: u32) -> @builtin(position) vec4f { return vec4f(f32(i32(i & 1u) * 4 - 1), f32(i32(i >> 1u) * 4 - 1), 0., 1.); }
`;

// rock detail texture (tileable): rg = slope, b = height, a = mottling
const W_DETAIL = W_NOISE + W_FS + /*wgsl*/`
fn hp(p: vec2f, per: f32) -> f32 { return h31(vec3f(p - per * floor(p / per), per)); }
fn tn(p: vec2f, per: f32) -> f32 {
  let i = floor(p); let f = fract(p); let u = f * f * (3. - 2. * f);
  return mix(mix(hp(i, per), hp(i + vec2f(1., 0.), per), u.x), mix(hp(i + vec2f(0., 1.), per), hp(i + vec2f(1., 1.), per), u.x), u.y);
}
fn tf(uv: vec2f, per: f32, n: i32) -> f32 { var a = .5; var s = 0.; var pr = per; for (var i = 0; i < n; i++) { s += a * tn(uv * pr + f32(i) * 7.3, pr); pr *= 2.; a *= .5; } return s / (1. - 2. * a); }
fn tw(p: vec2f, per: f32) -> vec3f {
  let i = floor(p); let f = fract(p); var d = vec2f(9.); var id = 0.;
  for (var x = -1; x <= 1; x++) { for (var y = -1; y <= 1; y++) {
    let o = vec2f(f32(x), f32(y)); let c = i + o; let cw = c - per * floor(c / per);
    let hh = h33(vec3f(cw, per)); let r = o + hh.xy - f; let l = dot(r, r);
    if (l < d.x) { d.y = d.x; d.x = l; id = hh.z; } else if (l < d.y) { d.y = l; }
  } }
  return vec3f(sqrt(d), id);
}
fn H(uv: vec2f) -> f32 {
  let wq = uv + .11 * (vec2f(tf(uv, 3., 4), tf(uv + .5, 3., 4)) - .5);
  let f = tf(wq, 3., 8);
  let r1 = 1. - abs(tf(wq + 1.7, 5., 6) * 2. - 1.);
  let cr = min(abs(tf(wq + 4.1, 4., 5) * 2. - 1.) * 7., 1.);
  let cr2 = min(abs(tf(wq.yx + 2.3, 9., 4) * 2. - 1.) * 9., 1.);
  let pt = tw(wq * 29., 29.);
  let pit = (1. - ss(.0, .34, pt.x)) * step(.62, pt.z);
  return f * .50 + r1 * r1 * .24 + cr * cr2 * .26 - pit * .07;
}
@fragment fn fs(@builtin(position) fc: vec4f) -> @location(0) vec4f {
  let uv = fc.xy / 1024.; let e = 1. / 1024.;
  let h = H(uv);
  let gx = H(uv + vec2f(e, 0.)) - H(uv - vec2f(e, 0.)); let gy = H(uv + vec2f(0., e)) - H(uv - vec2f(0., e));
  let s = clamp(vec2f(gx, gy) * 1024. * .5 * .075, vec2f(-1.), vec2f(1.));
  return vec4f(-s * .5 + .5, h, tf(uv + 3.7, 3., 5));
}
`;

// blit / mip / bloom chain
const W_BLIT = W_FS + /*wgsl*/`
@group(0) @binding(0) var t: texture_2d<f32>;
@group(0) @binding(1) var s: sampler;
fn ok3(c: vec3f) -> vec3f { return select(c, vec3f(0.), (bitcast<vec3u>(c) & vec3u(0x7f800000u)) == vec3u(0x7f800000u)); }
fn uvOf(fc: vec4f, k: f32) -> vec2f { return fc.xy * k / vec2f(textureDimensions(t)); }
@fragment fn fsMip(@builtin(position) fc: vec4f) -> @location(0) vec4f { return textureSampleLevel(t, s, uvOf(fc, 2.), 0.); }
fn kar(c: vec3f) -> vec4f { let w = 1. / (1. + max(c.r, max(c.g, c.b))); return vec4f(c * w, w); }
@fragment fn fsDown0(@builtin(position) fc: vec4f) -> @location(0) vec4f {
  let uv = uvOf(fc, 2.); let e = 1. / vec2f(textureDimensions(t));
  let a = kar(min(ok3(textureSampleLevel(t, s, uv + e * vec2f(-1., -1.), 0.).rgb), vec3f(24.)));
  let b = kar(min(ok3(textureSampleLevel(t, s, uv + e * vec2f(1., -1.), 0.).rgb), vec3f(24.)));
  let c = kar(min(ok3(textureSampleLevel(t, s, uv + e * vec2f(-1., 1.), 0.).rgb), vec3f(24.)));
  let d = kar(min(ok3(textureSampleLevel(t, s, uv + e * vec2f(1., 1.), 0.).rgb), vec3f(24.)));
  let m = a + b + c + d;
  return vec4f(m.rgb / m.a, 1.);
}
@fragment fn fsDown(@builtin(position) fc: vec4f) -> @location(0) vec4f {
  let uv = uvOf(fc, 2.); let e = 1. / vec2f(textureDimensions(t));
  return (textureSampleLevel(t, s, uv + e * vec2f(-1., -1.), 0.) + textureSampleLevel(t, s, uv + e * vec2f(1., -1.), 0.)
        + textureSampleLevel(t, s, uv + e * vec2f(-1., 1.), 0.) + textureSampleLevel(t, s, uv + e * vec2f(1., 1.), 0.)) * .25;
}
@fragment fn fsUp(@builtin(position) fc: vec4f) -> @location(0) vec4f {
  let uv = uvOf(fc, .5); let e = .75 / vec2f(textureDimensions(t));
  return (textureSampleLevel(t, s, uv + e * vec2f(-1., -1.), 0.) + textureSampleLevel(t, s, uv + e * vec2f(1., -1.), 0.)
        + textureSampleLevel(t, s, uv + e * vec2f(-1., 1.), 0.) + textureSampleLevel(t, s, uv + e * vec2f(1., 1.), 0.)) * .25;
}
`;

// animated water texture: r = caustic, ba = surface slope
const W_WATER = W_FS + /*wgsl*/`
@group(0) @binding(0) var<uniform> tm: vec4f;
// x: caustics (thin bright filaments), y: the broad light field behind the sun shafts
fn caus(uv: vec2f, t: f32) -> vec2f {
  let p = uv * 6.2831853;
  var i = p; var c = 0.;
  for (var n = 1; n <= 5; n++) {
    let tt = t * (1. - 3.5 / f32(n));
    i = p + vec2f(cos(tt - i.x) + sin(tt + i.y), sin(tt - i.y) + cos(tt + i.x));
    let s = sin(i.x + tt); let k = cos(i.y + tt);
    c += abs(s * k) / (1.25 * sqrt(s * s + k * k) + 1e-4);
  }
  return pow(abs(vec2f(1.17) - pow(vec2f(c + 1., c) / 5., vec2f(1.4))), vec2f(8.));
}
const WK = array<vec3f, 10>(vec3f(1., 2., 1.), vec3f(-2., 1., .9), vec3f(3., 1., .6), vec3f(1., -4., .5), vec3f(4., 3., .4),
  vec3f(-3., 5., .32), vec3f(6., -2., .28), vec3f(5., 7., .2), vec3f(-8., 3., .18), vec3f(2., 11., .14));
@fragment fn fs(@builtin(position) fc: vec4f) -> @location(0) vec4f {
  let uv = fc.xy / ${WATER}.; let t = tm.x;
  let c = caus(uv, t * .45 + 23.);
  let wu = uv + .02 * vec2f(sin(6.2831853 * (uv.y * 2. + .1 * t)), cos(6.2831853 * (uv.x * 3. - .07 * t)));
  var s = vec2f(0.);
  for (var i = 0; i < 10; i++) {
    let k = WK[i];
    s += k.xy * k.z * cos(dot(k.xy, wu) * 6.2831853 + t * (.5 + .35 * sqrt(length(k.xy))) * select(-1., 1., (i & 1) == 0) + f32(i) * 1.7);
  }
  return vec4f(c, s * .06);
}
`;

// ---------------------------------------------------------------- shared scene code
const S_G = /*wgsl*/`
struct G { vp: mat4x4f, sm: mat4x4f, cam: vec4f, right: vec4f, up: vec4f, fwd: vec4f, sun: vec4f, res: vec4f, mis: vec4f, sm2: mat4x4f, dv: vec4f, cv: vec4f, lp: array<vec4f, 8>, pr: vec4f, md: vec4f, av: vec4f, dn: vec4f, sn: vec4f, sa: vec4f, wx: vec4f, wv: vec4f, wg: vec4f };
// sky.js: dn skylight colour (1 by day), sn sun or moon colour + storm, sa its direction in the air + lightning, wx evening glow, rain, daylight, bearing of the bolt, wv wind, swell, cloud (below 0: clear), rainbow, wg ground wet, puddles
// the water: SIG what a metre along the view takes away, KD how fast daylight fades going down, WCOL the colour it glows.
// Red goes first, then green, so distance turns darker and bluer. KL is that same daylight as a colour-corrected dive
// camera shows it falling on things: near ones keep most of their own colour
const SIG = vec3f(.068, .0285, .0195);
const KD = vec3f(.058, .0258, .0175);
const KL = vec3f(.0320, .0230, .0190);
const WCOL = vec3f(.035, .28, .55);
const SUNC = vec3f(1.7, 1.6, 1.45);
const TAU = 6.2831853;
const LOW = ${LV > 1};
const HIQ = ${HIQ}; // the finest close-up detail (High)
// cells in space: the way to the nearest cell centre and how far it is, for polyps, pores and scales. No texture, so only for a few metres around the eye
fn hvc(p: vec3f) -> f32 { var q = fract(p * vec3f(.1031, .1030, .0973)); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
fn vnc(p: vec3f) -> f32 { let i = floor(p); let f = fract(p); let u = f * f * (3. - 2. * f); let e = vec2f(0., 1.); return mix(mix(mix(hvc(i), hvc(i + e.yxx), u.x), mix(hvc(i + e.xyx), hvc(i + e.yyx), u.x), u.y), mix(mix(hvc(i + e.xxy), hvc(i + e.yxy), u.x), mix(hvc(i + e.xyy), hvc(i + 1.), u.x), u.y), u.z); } // smooth noise worked out per pixel
fn cells(p: vec3f) -> vec4f {
  let b = floor(p - .5); var o = vec4f(0., 0., 0., 9.);
  for (var i = 0; i < 8; i++) { let c = b + vec3f(f32(i & 1), f32((i >> 1) & 1), f32(i >> 2)); let k = c - 64. * floor(c / 64.); let q = c + .5 + (hs3(vec3f(dot(k, vec3f(.731, 1.377, 2.113)), dot(k, vec3f(1.913, .617, 1.291)), dot(k, vec3f(1.171, 2.339, .487)))) - .5) * .7 - p; let d = dot(q, q); if (d < o.w) { o = vec4f(q, d); } }
  return vec4f(o.xyz, sqrt(o.w));
}
fn sat(x: f32) -> f32 { return clamp(x, 0., 1.); }
fn ss(a: f32, b: f32, x: f32) -> f32 { let t = clamp((x - a) / (b - a), 0., 1.); return t * t * (3. - 2. * t); }
fn ign(p: vec2f) -> f32 { return fract(52.9829189 * fract(dot(p, vec2f(.06711056, .00583715)))); }
fn hs(x: f32) -> f32 { return fract(sin(x * 127.1) * 43758.5453); }
fn ss3(a: f32, b: f32, x: vec3f) -> vec3f { let t = clamp((x - a) / (b - a), vec3f(0.), vec3f(1.)); return t * t * (3. - 2. * t); }
fn hs3(x: vec3f) -> vec3f { return fract(sin(x * 127.1 + vec3f(0., 41.3, 87.9)) * 43758.5453); }
const TANH_ = .6;
fn ok3(c: vec3f) -> vec3f { return select(c, vec3f(0.), (bitcast<vec3u>(c) & vec3u(0x7f800000u)) == vec3u(0x7f800000u)); }
const DBGNAN = ${location.search.includes('dbg=nan')};
fn fin(c: vec3f) -> vec4f { if (DBGNAN && any(ok3(c) != c)) { return vec4f(40., 0., 40., 1.); } return vec4f(min(max(ok3(c), vec3f(0.)), vec3f(40.)), 1.); }
fn sgz() -> vec3f { return SIG * g.sun.w; } // g.sun.w: how hazy the water is here (main.js)
fn fogIn(ro: vec3f, rd: vec3f, d: f32, sun: vec3f) -> vec3f {
  let k = KD;
  let a = sgz() - k * rd.y;
  let I = (1. - exp(-a * d)) / a;
  let mu = max(dot(rd, sun), 0.);
  let m2 = mu * mu;
  return WCOL * g.dn.rgb * sgz() * exp(k * ro.y) * I * (1.22 + .3 * m2 * m2);
}
`;

const S_B = S_G + /*wgsl*/`
@group(0) @binding(0) var<uniform> g: G;
@group(0) @binding(1) var sR: sampler;
@group(0) @binding(2) var sC: sampler;
@group(0) @binding(3) var sS: sampler_comparison;
@group(0) @binding(4) var tSh: texture_depth_2d;
@group(0) @binding(5) var tW: texture_2d<f32>;
@group(0) @binding(6) var tD: texture_2d<f32>;
@group(0) @binding(7) var tV: texture_3d<f32>;
@group(0) @binding(8) var tM: texture_2d<f32>;
@group(0) @binding(9) var tHm: texture_2d<f32>;
@group(0) @binding(10) var tSh2: texture_depth_2d;
// outside the shadow map: lit (z = -1 compares as nearer than anything)
fn shUV(p: vec3f) -> vec3f { let s = g.sm * vec4f(p, 1.); let u = vec2f(s.x * .5 + .5, .5 - s.y * .5); return vec3f(u, select(s.z - .0007, -1., any(abs(u - .5) > vec2f(.497)))); }
// in the garden (the voxel world in the middle) or out in the open ocean
fn inG(p: vec3f) -> bool { return max(abs(p.x), abs(p.z)) < 191. && p.y > -57.; }
// the garden has its own fixed shadow map; out in the open ocean a second one follows the camera (main.js)
fn shUV2(p: vec3f) -> vec3f { let s = g.sm2 * vec4f(p, 1.); let u = vec2f(s.x * .5 + .5, .5 - s.y * .5); return vec3f(u, select(s.z - .0005, -1., any(abs(u - .5) > vec2f(.497)))); }
fn shTap(p: vec3f, o: vec2f) -> f32 {
  if (inG(p)) { let s = shUV(p); return select(textureSampleCompareLevel(tSh, sS, s.xy + o / ${SHADOW}., s.z), 1., s.z < 0.); }
  let s = shUV2(p); return select(textureSampleCompareLevel(tSh2, sS, s.xy + o / 2048., s.z), 1., s.z < 0.);
}
fn hT(c: vec2i) -> vec2f { return textureLoad(tHm, clamp(c, vec2i(0), vec2i(${WN - 1})), 0).xy; }
fn hS(p: vec2f) -> vec2f {
  let u = (p - ${W0}.) / ${WC}. - .5; let i = vec2i(floor(u)); let f = u - floor(u);
  return mix(mix(hT(i), hT(i + vec2i(1, 0)), f.x), mix(hT(i + vec2i(0, 1)), hT(i + vec2i(1, 1)), f.x), f.y);
}
// height of a moving animal: its own depth, but never closer than clear metres to the open-ocean seabed or the surface
fn swimY(p: vec3f, clear: f32) -> f32 {
  if (inG(p)) { return p.y; }
  let h = max(hS(p.xz).x, max(max(hS(p.xz + vec2f(7., 0.)).x, hS(p.xz - vec2f(7., 0.)).x), max(hS(p.xz + vec2f(0., 7.)).x, hS(p.xz - vec2f(0., 7.)).x)) - 1.) + clear;
  let k = max(6. - abs(p.y - h), 0.) / 6.; return min(max(p.y, h) + k * k * 1.5, -1.6);
}
fn shadow1(p: vec3f) -> f32 { return shTap(p, vec2f(0.)); }
fn shadow4(p: vec3f) -> f32 { let e = 1.8; return (shTap(p, vec2f(-e, -e)) + shTap(p, vec2f(e, -e)) + shTap(p, vec2f(-e, e)) + shTap(p, vec2f(e, e))) * .25; }
fn shadow9(p: vec3f) -> f32 {
  if (LOW) { return shadow1(p); }
  var a = 0.;
  for (var x = -1; x <= 1; x++) { for (var y = -1; y <= 1; y++) { a += shTap(p, vec2f(f32(x), f32(y)) * 2.1); } }
  return a / 9.;
}
fn cuv(p: vec3f) -> vec2f { return p.xz - g.sun.xz * (p.y / g.sun.y); }
fn caus(p: vec3f, d: f32) -> vec3f {
  let q = cuv(p);
  let o = vec2f(.004, .0025);
  let a = vec3f(textureSample(tW, sR, q / 3.3 + o).r, textureSample(tW, sR, q / 3.3).r, textureSample(tW, sR, q / 3.3 - o).r);
  let b = textureSample(tW, sR, q.yx / 6.9 + .37).r;
  let c = min(pow(a, vec3f(1.15)) * 5.6 * (.5 + b * 2.7), vec3f(5.));
  return mix(c, vec3f(.82), max(ss(35., 100., d), ss(18., 72., -p.y)));
}
fn caus2(p: vec3f, d: f32) -> f32 {
  let q = cuv(p);
  let c = min(textureSample(tW, sR, q / 4.1).r * 5. * (.5 + textureSample(tW, sR, q.yx / 6.9 + .37).r * 2.7), 2.8);
  return mix(c, .85, max(ss(35., 100., d), ss(18., 72., -p.y)));
}
// caves. g.cv: x how dark it is where the camera is (0 open sea, 1 deep in a cave), y the eye is in air, z water level of
// the chamber around, w 1 near a chamber. Daylight reaching p: fades with the depth of rock above it
var<private> openSea: bool = false; // set for the seabed itself: its far, coarser patches may dip below the exact height
fn day(p: vec3f) -> f32 {
  if (g.cv.x <= 0. || openSea) { return 1.; } var h = hS(p.xz).x - p.y; // just inside a mouth in a cliff the light still comes in from the side
  if (${LV < 1} && h > 2. && h < 24.) { let q = min(min(hS(p.xz + vec2f(5., 0.)).x, hS(p.xz - vec2f(5., 0.)).x), min(hS(p.xz + vec2f(0., 5.)).x, hS(p.xz - vec2f(0., 5.)).x)) - p.y; h = mix(max(q, 0.), h, .22 + .78 * ss(12., 24., h)); }
  return exp(-max(h - ${LV < 1 ? '2.' : '6.'}, 0.) / 7.5);
}
// length of the line of sight that runs through water
fn wet(p: vec3f, d: f32) -> f32 {
  if (g.cv.w < .5) { return d; } let a = g.cam.y - g.cv.z; let b = p.y - g.cv.z;
  if (a > 0.) { return select(0., d * b / (b - a), b < 0.); } return select(d, d * a / (a - b), b > 0.);
}
// the chamber's lamps (g.lp: position + reach, colour)
fn lamps(p: vec3f, n: vec3f, v: vec3f, gl: f32) -> vec3f {
  var c = vec3f(0.); if (g.cv.w < .5) { return c; }
  for (var i = 0; i < 4; i++) { let l = g.lp[i * 2]; if (l.w <= 0.) { continue; } let q = l.xyz - p; let d2 = dot(q, q); let d = sqrt(d2); let w = q / max(d, .01);
    let far = g.cv.z > 500.; // shafts of daylight in the great caverns carry much farther than a lamp
    let f = ss(l.w, 0., d) / (1. + d2 * select(.10, .0022, far)); let u = select(1., exp(-d * select(.12, .022, far)), p.y < g.cv.z); c += g.lp[i * 2 + 1].rgb * f * u * (sat(dot(n, w) * .85 + .15) + pow(sat(dot(n, normalize(w + v))), 40.) * gl); }
  if (g.cv.z > 500.) { return c + g.lp[6].rgb * (1.1 + .7 * n.y); }
  return c + vec3f(.026, .165, .190) * (.55 + .45 * n.y); // glow-worm light, from the ceiling
}
fn sunE(y: f32) -> vec3f { return SUNC * g.sn.rgb * exp(KL * (min(y, 0.) / g.sun.y)) * (.5 + .5 * sat(-y / 30.)); }
// 0 in the garden, 1 at its edge: its light, sand and colours run into the open ocean's
fn edgeK(p: vec3f) -> f32 { return ss(158., 187., max(abs(p.x), abs(p.z))); }
fn vol(p: vec3f) -> vec4f { return select(vec4f(1., 1., 0., 0.), mix(textureSampleLevel(tV, sC, (p - vec3f(-192., -56., -192.)) / vec3f(384., 60., 384.), 0.), vec4f(1., 1., 0., 0.), edgeK(p)), inG(p)); }
fn amb(p: vec3f, n: vec3f, sky: f32) -> vec3f {
  let up = n.y * .5 + .5;
  return vec3f(.33, .56, .70) * g.dn.rgb * exp(KL * min(p.y, 0.) * 1.2) * (.3 + .7 * sky) * (.24 + .76 * up * up) * 1.3 * (.55 + .45 * sat(-p.y / 30.)) + vec3f(.003, .010, .016);
}
fn side(p: vec3f, n: vec3f, open: f32) -> vec3f { return vec3f(.13, .40, .58) * g.dn.rgb * exp(KL * min(p.y, 0.)) * open * (1. - abs(n.y)) * .7; }
// skylight at most 150 m along the ray: past that, terrain and the background behind it (vsB) get the same haze
fn fog(c: vec3f, wp: vec3f) -> vec3f {
  let v = wp - g.cam.xyz; let d = length(v); let rd = v / d;
  let tc = 1. - dot(rd, g.fwd.xyz); let tb = vec3f(.80, .86, .84) * g.mis.w * (exp(-tc * 30.) * .55 + exp(-tc * 7.) * .3) * atan(min(d, 30.) * .5) * .0042;
  let w = wet(wp, d) * (1. - .45 * g.cv.x); let air = max(d - w, 0.);
  var hz = select(vec3f(0.), g.lp[6].rgb * (1. - exp(-w * .021)), g.cv.w > .5 && g.cv.z > 500.);
  hz += select(vec3f(0.), vec3f(.007, .036, .043) * (1. - exp(-air * .05)), g.cv.w > .5 && g.cv.z < 500. && g.cv.y > .5); // a thin mist holds the glow
  return hz + c * exp(-sgz() * w - air * .006) * ss(500., 420., d) + fogIn(g.cam.xyz, rd, w, g.sun.xyz) * (.58 + .42 * vol(g.cam.xyz + rd * min(d, 150.)).g) * select(1., .35 * (1. - .985 * g.cv.x) + .65 * day(wp), g.cv.x > 0.) + tb * select(1. - .6 * g.cv.x, .12, g.cv.y > .5);
}
fn qrot(q: vec4f, v: vec3f) -> vec3f { return v + 2. * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
// diver's torch (strength g.mis.w): a spot held just below and right of the eye along the view; the water absorbs
// it on the way out and back, red first (less than daylight: this is a warm light close by), so it shows true colours up close
// the lamps of the hidden village (village.js), known beforehand: nothing to pay anywhere else
const VILW = vec3f(${VIL.slice(0, 3).map((v) => v.toFixed(3)).join(', ')}); const VILCS = vec2f(${cos(VIL[3]).toFixed(5)}, ${sin(VIL[3]).toFixed(5)}); const VLAMPS = array<vec4f, 12>(${VLAMP.map((l) => `vec4f(${l.map((v) => v.toFixed(2)).join(', ')})`).join(', ')});
fn village(p: vec3f, n: vec3f) -> vec3f {
  let o = p - vec3f(VILW); if (abs(o.x) > 58. || abs(o.z) > 58. || abs(o.y) > 14.) { return vec3f(0.); }
  let q = vec3f(o.x * VILCS.x - o.z * VILCS.y, o.y, o.x * VILCS.y + o.z * VILCS.x); let m = vec3f(n.x * VILCS.x - n.z * VILCS.y, n.y, n.x * VILCS.y + n.z * VILCS.x); var c = 0.;
  let tr = q.x < -20.; let i0 = select(0, 8, tr); let i1 = select(select(8, 9, q.x < -18.), 12, tr); for (var i = i0; i < i1; i++) { let l = VLAMPS[i]; let w = l.xyz - q; let d2 = dot(w, w); if (d2 > l.w * l.w) { continue; } let d = sqrt(d2); c += ss(l.w, 0., d) / (.35 + d2 * .5) * (sat(dot(m, w) / max(d, .01)) * .85 + .15); }
  return vec3f(1., .60, .26) * c * 2.6;
}
fn torch(p: vec3f, n: vec3f) -> vec3f {
  let k = g.mis.w;
  if (k <= 0.) { return vec3f(0.); }
  let v = p - (g.cam.xyz - g.up.xyz * .18 + g.right.xyz * .12); let d2 = dot(v, v); let d = sqrt(d2); let l = v / max(d, 1e-3);
  let cs = dot(l, g.fwd.xyz);
  let cone = ss(.80, .965, cs) + ss(.45, .88, cs) * .1;
  // in the caves the water is clear and the walls throw light back: the beam carries further and a soft glow fills around it
  let cv = g.cv.x; let f = sat(dot(n, -l) * .85 + .15) * exp(-vec3f(.038, .0285, .0235) * wet(p, d) * (1.8 - 1.1 * cv));
  return vec3f(1., .93, .82) * k * f * (cone / (1.5 + d2 * (.28 - .21 * cv)) * (1. + .5 * cv) + cv * .16 / (1. + d2 * .05));
}
`;

// ---------------------------------------------------------------- solid meshes (terrain, rocks, set pieces, sponges, coral)
const W_SOLID = S_B + /*wgsl*/`/*ENT*/
struct VI { @location(0) p: vec3f, @location(1) n: vec4f, @location(2) a: vec4f, @location(3) b: vec4f, @location(4) c: vec4f };
struct VO { @builtin(position) cp: vec4f, @location(0) wp: vec3f, @location(1) n: vec3f, @location(2) op: vec3f, @location(3) on: vec3f,
  @location(4) @interpolate(flat) m: vec4f, @location(5) @interpolate(flat) q: vec4f, @location(6) ao: f32 };
@vertex fn vs(i: VI) -> VO {
  var o: VO;
  var sc = i.a.w;
  if (i.c.x < 1.5 && i.c.z > 1.5 && g.res.x > 0.) { sc *= 1. - ss(i.c.z * .7, i.c.z, distance(i.a.xyz, g.cam.xyz) / g.mis.z); }
  var w = i.a.xyz + qrot(i.b, i.p * sc);
  // soft bodies lean with the swell: sea fans, leather and tree corals, an anemone's tentacles
  if ((i.c.x == 5. && (i.c.w == 4. || i.c.w == 10. || i.c.w == 11.)) || (i.c.x == 14. && i.c.w == 2.)) { let t = g.cam.w; let k = i.p.y * i.p.y * i.a.w * select(.07, .28, i.c.x > 6.) * select(1., 0., g.res.x == 0.); w += vec3f(sin(t * .9 + i.a.x + i.p.y * 2.) + .4 * sin(t * 2.1 + i.p.x * 9. + i.c.y * 40.), 0., cos(t * .7 + i.a.z + i.p.y * 2.) + .4 * cos(t * 1.8 + i.p.z * 9.)) * k; }
  o.cp = g.vp * vec4f(w, 1.); o.wp = w; o.n = qrot(i.b, i.n.xyz); o.op = i.p * i.a.w + i.c.y * 37.; o.on = i.n.xyz;
  o.m = i.c; o.q = i.b; o.ao = i.n.w;
  return o;
}
// open-ocean seabed: grid patches over the heightmap (outer.js). Instance a: origin x, z, cell, level; b: grid centre
@vertex fn vsClip(@location(0) gv: vec2u, @location(1) a: vec4f, @location(2) b: vec4f) -> VO {
  var o: VO;
  let x = a.x + f32(gv.x) * a.z; let z = a.y + f32(gv.y) * a.z;
  var hr = hS(vec2f(x, z)); var h = hr.x;
  // border vertices of levels 0 and 1 between two vertices of the next level follow its edge (no cracks)
  if (a.w < 1.5) {
    let c = a.z; let ix = i32(round((x - b.x) / c)); let iz = i32(round((z - b.y) / c));
    if (abs(iz) == 64 && (ix & 1) != 0) { h = (hS(vec2f(x - c, z)).x + hS(vec2f(x + c, z)).x) * .5; }
    if (abs(ix) == 64 && (iz & 1) != 0) { h = (hS(vec2f(x, z - c)).x + hS(vec2f(x, z + c)).x) * .5; }
  }
  let e = a.z;
  let nr = normalize(vec3f(hS(vec2f(x - e, z)).x - hS(vec2f(x + e, z)).x, 2. * e, hS(vec2f(x, z - e)).x - hS(vec2f(x, z + e)).x));
  // sky seen from a hollow: the ground around against this point
  let rim = (hS(vec2f(x - 9., z)).x + hS(vec2f(x + 9., z)).x + hS(vec2f(x, z - 9.)).x + hS(vec2f(x, z + 9.)).x) * .25 - h;
  let rim2 = (hS(vec2f(x - 26., z - 15.)).x + hS(vec2f(x + 26., z - 15.)).x + hS(vec2f(x, z + 30.)).x) / 3. - h;
  // under the garden's own (voxel) terrain, which ends at 190 m: sink out of sight
  h -= 4. * ss(188., 186., max(abs(x), abs(z)));
  let w = vec3f(x, h, z);
  o.cp = g.vp * vec4f(w, 1.); o.wp = w; o.n = nr; o.op = w; o.on = nr;
  o.m = vec4f(0., -1., 1., hr.y); o.q = vec4f(0., 0., 0., 1.);
  o.ao = sat(1. - max(rim, 0.) * .07) * sat(1. - max(rim2, 0.) * .025);
  return o;
}
@vertex fn vsClipS(@location(0) gv: vec2u, @location(1) a: vec4f, @location(2) b: vec4f) -> @builtin(position) vec4f {
  let x = a.x + f32(gv.x) * a.z; let z = a.y + f32(gv.y) * a.z;
  return g.vp * vec4f(x, hS(vec2f(x, z)).x - 4. * ss(188., 186., max(abs(x), abs(z))), z, 1.);
}
// the galleon's hard-surface model (galleon.js)
struct SI { @location(0) p: vec3f, @location(1) n: vec4f, @location(2) uv: vec2f, @location(3) m: vec4u, @location(4) a: vec4f, @location(5) q: vec4f };
struct SO { @builtin(position) cp: vec4f, @location(0) wp: vec3f, @location(1) n: vec3f, @location(2) uv: vec2f, @location(3) @interpolate(flat) m: vec2f, @location(4) ao: f32, @location(5) op: vec3f, @location(6) cut: f32 };
@vertex fn vsShip(i: SI) -> SO {
  var o: SO; var w = i.a.xyz + qrot(i.q, i.p);
  if (i.m.x == 15u) { let s = vec2f(sin(g.cam.w * .9 + w.x * 1.7 + w.y * 1.3), cos(g.cam.w * .7 + w.z * 1.5 + w.y)); w += vec3f(s.x, 0., s.y) * .09 * pow(max(i.uv.y, 0.), 1.4); } // weed moves with the water, its root stays put
  o.cp = g.vp * vec4f(w, 1.); o.wp = w; o.n = qrot(i.q, i.n.xyz); o.uv = i.uv; o.m = vec2f(f32(i.m.x), f32(i.m.y) / 255.); o.ao = i.n.w; o.op = i.p; o.cut = select((f32(i.m.z) - 64.) / 63., 1., i.m.z == 0u); return o;
}
@vertex fn vsShipS(i: SI) -> @builtin(position) vec4f { return g.vp * vec4f(i.a.xyz + qrot(i.q, i.p), 1.); }
fn growHue(r: f32) -> vec3f { // barnacle, mussel, orange and yellow sponge, soft coral, purple sponge, bleached
  if (r < .35) { return vec3f(.25, .225, .18); } if (r < .5) { return vec3f(.05, .055, .070); } if (r < .62) { return vec3f(.33, .125, .04); } if (r < .72) { return vec3f(.26, .185, .055); }
  if (r < .82) { return vec3f(.36, .10, .085); } if (r < .91) { return vec3f(.20, .095, .15); } if (r > .975) { return vec3f(.42, .022, .018); } return vec3f(.34, .32, .27); // (the last: the blood-red plume of a tube worm)
}
// what years under the sea lay over a surface; shared by everything man-made. b1, b2, b3 are the detail texture at about
// 9 m, 2.7 m and 0.6 m; ex how much light and open water it gets, tk how readily it is overgrown
struct Sea { crust: f32, silt: f32, film: f32, h: f32, c: vec3f };
fn seaGrowth(n: vec3f, b1: vec4f, b2: vec4f, b3: vec4f, ex: f32, tk: f32) -> Sea {
  var o: Sea; let lump = b3.b * .65 + b2.b * .35;
  // silt settles on whatever faces up, thickest in the hollows
  o.silt = ss(.42, .92, n.y) * ss(.26, .58, b2.a * .45 + b1.b * .3 + (1. - b3.b) * .3);
  // coralline crust, sponge skin and barnacle beds: patches with a raised, lumpy edge
  let k = b1.a * .5 + b2.b * .3 + b3.a * .25; o.crust = ss(.525, .60, k + tk) * ex * (1. - .85 * o.silt);
  o.film = ss(.42, .64, b1.b * .55 + b2.a * .45) * ex * (1. - o.silt);
  // relief in metres: the crust stands up to 4 cm proud, silt lies as a soft skin that fills the grain
  o.h = o.crust * (.012 + .030 * lump * lump) + o.silt * (.012 + .010 * b2.b) + o.film * .003 * b3.b;
  let old = ss(.60, .72, b3.b); // dead white barnacle shell on the high spots
  o.c = mix(mix(vec3f(.21, .07, .06), vec3f(.29, .19, .11), ss(.42, .6, b2.a)), vec3f(.13, .15, .07), ss(.56, .68, b1.b)); o.c = mix(o.c, vec3f(.27, .25, .21), old) * (.35 + 1.0 * lump);
  return o;
}
fn hueOf(r: f32) -> vec3f { // cloth, leather and book bindings
  if (r < .15) { return vec3f(.36, .33, .26); } if (r < .35) { return vec3f(.17, .09, .05); } if (r < .5) { return vec3f(.07, .10, .075); } if (r < .65) { return vec3f(.06, .075, .11); } if (r < .8) { return vec3f(.13, .10, .06); } return vec3f(.20, .045, .04);
}
@fragment fn fsShip(i: SO, @builtin(front_facing) ff: bool) -> @location(0) vec4f {
  let mt = i32(i.m.x + .5); let rn = i.m.y; let dist = length(i.wp - g.cam.xyz); let V = normalize(g.cam.xyz - i.wp);
  var n0 = normalize(i.n); if ((mt == 4 || mt == 15) && !ff) { n0 = -n0; }
  let ng = cross(dpdx(i.wp), dpdy(i.wp)); if (mt == 17 || mt == 18) { if (dot(ng, V) * dot(ng, n0) < 0.) { n0 = -n0; } } // plate metal: lit on the side you see
  // textures along the piece (grain) and over the whole ship (growth, silt)
  let uv = i.uv + vec2f(rn * 17.3, rn * 5.1);
  let g1 = textureSample(tD, sR, uv * vec2f(.09, 1.1)); var g2 = g1.gbar; if (!LOW) { g2 = textureSample(tD, sR, uv * vec2f(.45, 5.)); } let g3 = textureSample(tD, sR, uv * vec2f(1.9, 1.9));
  let P = i.op; let b1 = textureSample(tD, sR, P.xy * .11 + P.z * .07); let b2 = textureSample(tD, sR, P.xz * .37 + P.y * .23); let b3 = textureSample(tD, sR, (P.zy + P.x * .3) * 1.7);
  let rq = P.x + P.z * .6; var rs1 = vec4f(.5); var rs2 = vec4f(.5); if (!LOW) { rs1 = textureSample(tD, sR, vec2f(rq * .9, P.y * .05)); rs2 = textureSample(tD, sR, vec2f(rq * 3.1, P.y * .13 + .4)); }
  let ca = caus(i.wp, dist); let near = ss(28., 5., dist);
  let wood = mt < 2 || mt == 5 || mt == 6 || mt == 10;
  if (i.cut + (g3.b - .5) * .35 + (g1.a - .5) * .2 < 0.) { discard; } // torn sails
  let inCv = f32(g.cv.x > .5); // no sea growth in the caves, only dust
  let aoS = i.ao; let up = n0.y; let grown = mt == 12 || mt == 15 || mt == 16;
  var sea = seaGrowth(n0, b1, b2, b3, ss(.30, .75, aoS) * (1. - inCv), select(0., -.06, mt == 5 || mt == 3 || mt == 4)); if (grown) { sea.crust = 0.; sea.film = 0.; sea.silt *= .4; sea.h = 0.; } if (mt == 23 || mt == 24) { sea.crust *= .22; sea.film *= .3; sea.silt *= .6; } let find = i.cut > 2.; if (find) { sea.crust *= .12; sea.film *= .25; sea.silt *= .22; sea.h *= .12; }
  let silt = sea.silt * select(select(.85, .35, mt == 11 || mt == 7), 0., mt == 16) * (1. - .6 * inCv);
  // relief: grain and fine checks in wood, pitting in metal, weave in canvas and rope
  var h = select(b3.b * .5 + g3.b * .5, g1.b * .55 + g2.b * .45, wood);
  if (mt == 3) { h = .5 + .5 * sin(i.uv.x * 95. + i.uv.y * 130.) * ss(14., 5., dist); } if (mt == 4 || mt == 11) { h = .5 + .25 * (sin(i.uv.x * 1500.) + sin(i.uv.y * 1500.)) * ss(1.8, .7, dist); } if (i.cut > 2. && (mt == 4 || mt == 11)) { h = .5 + .3 * (g3.b - .5); } // (rubber, paper and bindings among the finds are smooth)
  // seams between planks: as wide as a pixel at least, and that much fainter, so they carry far without shimmer
  let px = dist * 1.3 * g.up.w / g.res.y; let sw = max(.024, px * 1.6); let plank = wood && mt != 6 && i.uv.y < .5;
  let seam = select(0., ss(sw, 0., i.uv.y) * .024 / sw, plank);
  // eaten and weathered wood: long soft hollows along the grain, deepest where it is worn
  let worn = select(0., ss(.47, .66, b1.b * .45 + b2.a * .3 + g1.a * .28), wood); let hol = select(0., g1.b * (.006 + .012 * worn), wood);
  // steel: plates of 5.4 x 1.7 m with a weld bead round each, dished a little between the frames; x: the seam, y: relief in metres, z: which plate
  var plt = vec3f(0.);
  if (mt == 17) { let c = i.uv.y / 1.7; let w = vec2f(i.uv.x / 5.4 + fract(floor(c) * .5) + .13, c); let e = (.5 - abs(fract(w) - .5)) * vec2f(5.4, 1.7); let s = min(e.x, e.y); let bd = max(.03, px * 1.2); plt = vec3f(ss(bd, 0., s) * .03 / bd, ss(.035, .0, s) * .007 * (.7 + .6 * g3.b) * ss(18., 6., dist) + sin(i.uv.x * 5.7) * .006, dot(floor(w), vec2f(7., 31.))); }
  if (mt == 18) { let e = (.5 - abs(fract(i.uv / vec2f(.86, .52)) - .5)) * vec2f(.86, .52); let s = min(e.x, e.y); let ln = max(.004, px * 1.2); let q = select(i.uv.x, i.uv.y, e.x < e.y); let rv = length(vec2f(s - .022, (fract(q / .045) - .5) * .045)); let nr = ss(5., 2., dist); plt = vec3f(ss(ln, 0., s) * .004 / ln + .35 * ss(.010, .006, rv) * nr, ss(.007, .003, rv) * .0012 * nr - ss(.004, 0., s) * .002 * nr, dot(floor(i.uv / vec2f(.86, .52)), vec2f(7., 31.))); } // panel lines and flush rivets
  var pits = vec4f(0., 0., 0., 9.); if (mt == 19 && dist < 14.) { pits = cells(P * mix(26., 44., rn)); pits.w += .32 * ss(.62, .42, b3.a * .6 + g3.b * .4); plt.y = -.0045 * ss(.38, .16, pits.w); }
  // stone: a few cracks where two broad noises cross
  var crk = 0.; if (mt == 20) { let mk = ss(.47, .58, b1.b) * ss(40., 14., dist);
    if (HIQ && mk > 0.) { let c = abs(vnc(P * 1.3) * .60 + vnc(P * 4.1 + 7.) * .28 + vnc(P * 13. + 3.) * .12 - .5) + .3 * ss(.50, .36, vnc(P * 2.2 + 19.)); let e = max(.011, px * 1.6); crk = mk * mix(1., .6, inCv) * ss(e, 0., c) * .011 / e; } // (worked out, not read from a texture: its steps would show in a line this thin)
    else if (!HIQ) { let c = abs(b1.a * .6 + b2.a * .4 - .5) + .5 * ss(.5, .4, b3.b); let e = max(.016, px * .02); crk = mk * mix(1., .6, inCv) * ss(e, 0., c) * .010 / e; }
    plt.y = -.009 * crk - .0016 * ss(.50, .22, g3.b) * near; }
  // height in metres: fine relief close by, the coarse one (its texture is mip-mapped, so it stays calm) much further
  let H = h * select(.012, .009, wood) * near * (1. - .8 * silt) * (1. - sea.crust) + (sea.h + hol * (1. - silt) - seam * .010 + plt.y + select(0., .02 * b3.b, mt == 21)) * ss(85., 30., dist);
  let dx = dpdx(i.wp); let dy = dpdy(i.wp); let hx = dpdx(H); let hy = dpdy(H); let r1 = cross(dy, n0); let r2 = cross(n0, dx); let det = dot(dx, r1);
  let N = normalize(abs(det) * n0 - sign(det) * (hx * r1 + hy * r2));
  var alb: vec3f; var gloss = .12; var metal = 0.;
  let gr = ss(.25, .8, g1.b * .65 + g2.b * .35); let chk = ss(.36, .24, g1.b * .6 + g2.b * .4); let tone = .72 + .56 * rn;
  let rust = ss(.42, .68, b3.a * .6 + b2.b * .4);
  switch mt {
    case 0 { alb = mix(vec3f(.040, .031, .024), vec3f(.118, .088, .060), gr) * tone; }
    case 1 { alb = mix(vec3f(.085, .070, .052), vec3f(.205, .170, .125), gr) * tone; }
    case 2 { alb = mix(vec3f(.045, .043, .042), mix(vec3f(.16, .075, .035), vec3f(.27, .13, .05), b3.b), rust * .85) * (.75 + .5 * h); gloss = mix(.5, .1, rust); }
    case 3 { alb = mix(vec3f(.075, .058, .036), vec3f(.19, .15, .095), h) * tone; gloss = .05; }
    case 4 { alb = mix(vec3f(.24, .225, .185), vec3f(.11, .105, .08), ss(.4, .7, b1.a * .5 + b2.a * .5)) * (.85 + .3 * h); gloss = .04; }
    case 5 { let worn = ss(.56, .70, b3.a * .45 + g3.b * .3 + b2.b * .3); alb = mix(mix(vec3f(.42, .27, .075), vec3f(.60, .42, .14), g3.b), vec3f(.10, .072, .048), worn); gloss = mix(.75, .1, worn); metal = 1. - worn; }
    case 6 { alb = mix(vec3f(.060, .028, .016), vec3f(.185, .092, .046), gr) * tone; gloss = .3; }
    case 7 { alb = mix(vec3f(.02, .035, .032), vec3f(.13, .15, .12), ss(.4, .7, b3.a)); gloss = .45; }
    case 8 { let vd = ss(.4, .62, b3.a * .6 + b2.b * .35); alb = mix(vec3f(.40, .27, .10), vec3f(.10, .23, .18), vd); gloss = mix(.9, .15, vd); metal = 1. - vd; }
    case 9 { alb = mix(vec3f(.12, .12, .11), vec3f(.24, .23, .20), b3.b) * tone; }
    case 10 { let worn = ss(.44, .60, b2.a * .4 + g1.b * .35 + g3.a * .3); alb = mix(vec3f(.29, .185, .055) * (.8 + .4 * gr), vec3f(.075, .058, .042), worn) * (.85 + .3 * rn); }
    case 12 { alb = growHue(rn) * (.55 + .8 * b3.b) * mix(.4, 1.05, ss(.34, .52, b3.b * .45 + g3.b * .55)); gloss = .12; } // things that grow (growth.js)
    case 15 { alb = mix(select(vec3f(.095, .125, .030), select(vec3f(.17, .045, .035), vec3f(.075, .17, .035), rn > .82), rn > .6), vec3f(.16, .11, .04), ss(.5, .8, g3.a) * .6) * (.6 + .6 * g3.b); gloss = .15; }
    case 16 { alb = mix(vec3f(.195, .18, .145), vec3f(.27, .25, .205), b1.a) * (.72 + .4 * b3.b); gloss = .03; }
    case 17 { // plated steel: grey paint left in patches, rust in between that bleeds down
      let bare = ss(.40, .60, b2.b * .45 + b1.a * .3 + b3.a * .25 + (g3.b - .5) * .25); let run = ss(.46, .66, rs1.a * .6 + rs2.a * .4) * (1. - abs(up) * .7);
      alb = mix(vec3f(.085, .095, .095), vec3f(.15, .155, .15), g3.b) * (.8 + .4 * hs(plt.z)); alb = mix(alb, mix(vec3f(.075, .034, .020), vec3f(.26, .115, .040), b3.b), bare); alb = mix(alb, mix(vec3f(.10, .04, .017), vec3f(.30, .15, .055), rs2.b), run * .6);
      alb *= 1. - .55 * plt.x; gloss = mix(.32, .08, bare); }
    case 18 { // aircraft skin: worn paint, bare aluminium gone dull, white bloom of corrosion; never rust
      let bare = ss(.44, .58, b2.a * .4 + b3.b * .35 + g3.a * .25); alb = mix(select(vec3f(.075, .095, .085), vec3f(.20, .215, .21), rn > .85), vec3f(.21, .215, .21), bare * .8) * (.85 + .3 * g3.b) * (.9 + .2 * hs(plt.z)); alb = mix(alb, vec3f(.36, .36, .33), ss(.60, .72, b3.a) * .6);
      alb *= 1. - .6 * plt.x; gloss = mix(.25, .5, bare * (1. - silt)); metal = bare * .35; }
    case 19 { // bone: open and pitted where the surface has gone, grey bacterial film low down, brown stain in the hollows
      let pit = ss(.38, .16, pits.w) * near; alb = mix(vec3f(.40, .355, .265), vec3f(.25, .20, .13), ss(.42, .66, b2.a * .5 + b3.b * .5)) * (.82 + .3 * g3.b) * (.9 + .2 * rn); alb = mix(alb, vec3f(.115, .085, .055), pit * .75); alb = mix(alb, vec3f(.13, .125, .10), ss(.5, .7, b1.b * .5 + b2.b * .5) * .55); gloss = .1; }
    case 20 { // weathered stone: pale limestone gone grey, pitted, dark where water ran and algae took hold, hairline cracks
      alb = mix(vec3f(.215, .205, .17), vec3f(.36, .34, .28), b2.b * .5 + g3.b * .5) * (.86 + .28 * rn); alb = mix(alb, vec3f(.30, .23, .145), ss(.52, .7, b1.a) * .5);
      let run = ss(.46, .64, rs1.a * .6 + rs2.a * .4) * (1. - abs(up)); alb = mix(alb, vec3f(.075, .085, .06), run * .55); alb *= 1. - .75 * crk; alb = mix(alb, vec3f(.10, .095, .075), ss(.40, .30, g3.b) * near * .6); gloss = .06;
      alb = mix(alb, alb * vec3f(.56, .52, .45), inCv); alb = mix(alb, vec3f(.135, .112, .082) * (.8 + .4 * b3.b), inCv * ss(.36, .56, b1.a * .4 + b2.a * .4 + b3.b * .2) * ss(.4, .9, up) * .8); } // underground: grimed, dust lying in drifts
    case 21 { alb = mix(vec3f(.055, .026, .018), vec3f(.30, .135, .045), ss(.3, .7, b3.b * .6 + g3.b * .4)); alb = mix(alb, vec3f(.36, .24, .10), ss(.58, .7, b2.a) * .6); alb *= .7 + .6 * ss(.36, .6, b3.a); if (rn > .96) { alb = mix(vec3f(.05, .045, .042), vec3f(.30, .25, .17), ss(.5, .68, b2.a * .5 + b3.b * .5)); } gloss = .06; }
    case 22 { // silver black with tarnish except where it has been handled; rn over .5: tin, grey and spotted with rust
      let tn = ss(.34, .62, b3.a * .45 + b3.b * .3 + g3.b * .35 + (.5 - abs(up)) * .15); if (rn < .5) { alb = mix(vec3f(.52, .50, .46), vec3f(.055, .043, .042), tn * .92); gloss = mix(1.2, .35, tn); metal = 1. - .55 * tn; } else { alb = mix(vec3f(.27, .27, .26), vec3f(.13, .12, .11), tn); alb = mix(alb, vec3f(.21, .09, .035), ss(.60, .68, b3.b * .5 + g3.a * .5)); gloss = mix(.55, .15, tn); metal = .5 * (1. - tn); } }
    case 23 { // glazed ware: white tin glaze painted blue, crazed, gone from the high spots down to red clay; rn over .5: a white plastic slate, scuffed and yellowed
      if (rn < .5) { let an = i.uv.x / .15; let y = i.uv.y; var blu = max(ss(.006, .003, abs(y - .065)) + ss(.004, .002, abs(y - .078)), ss(.006, .003, abs(y - .275)) + ss(.004, .002, abs(y - .262))); let fy = (y - .17) / .075; blu = max(blu, ss(.16, .04, abs(abs(fy) - abs(cos(an * 2.5)) * .85)) * step(abs(fy), 1.)); blu = max(blu, ss(.30, .22, length(vec2f((fract(an * 2.5 / 3.14159 + .5) - .5) * 2.6, fy * 1.1))));
        alb = mix(vec3f(.46, .455, .41), vec3f(.035, .065, .20), blu * (.65 + .5 * b3.b)) * (.85 + .3 * b2.b); let bare = max(ss(.60, .66, b3.a * .5 + g3.b * .5), ss(.385, .40, y)); alb = mix(alb, vec3f(.27, .125, .07) * (.7 + .6 * g3.b), bare); gloss = mix(.85, .05, bare); alb = mix(alb, vec3f(.10, .105, .07), ss(.5, .7, b2.a * .5 + b3.b * .5) * .6); }
      else { alb = mix(vec3f(.43, .425, .39), vec3f(.33, .30, .21), b2.a) * (.8 + .3 * g3.b); alb = mix(alb, vec3f(.09, .11, .055), ss(.56, .72, b3.a) * .6); gloss = .3; } }
    case 24 { // the whelk: cream with brown flames along the whorls, rose and smooth within (rn over .5)
      let fl = ss(.46, .62, g3.b * .3 + b2.a * .35 + .35 * (.5 + .5 * sin(atan2(P.z + 9., P.x + 7.) * 9. + i.uv.x * 5.))); alb = mix(vec3f(.56, .45, .32), vec3f(.33, .135, .055), fl * .85 * ss(.05, .25, i.uv.x) * ss(1., .8, i.uv.x)); alb *= .84 + .3 * g3.b; gloss = .3;
      if (rn > .5) { alb = mix(vec3f(.46, .27, .22), vec3f(.44, .37, .30), b2.a) * (.85 + .25 * b3.b); gloss = .7; } }
    case 14 { alb = vec3f(.95, .36, .04); gloss = .35; } // the diver's own line
    default { alb = hueOf(rn) * (.75 + .5 * g3.b); gloss = .08; }
  }
  if (wood) {
    alb = mix(alb, mix(vec3f(.070, .060, .048), vec3f(.185, .165, .135), gr) * select(1., .7, mt == 0), worn * select(.6, .35, mt == 5)); // bare, bleached and soft
    alb *= 1. - .5 * chk * near;
    // seams: grime and shadow in the last centimetres of a plank; iron nails that weep rust down the hull
    alb *= 1. - .68 * seam * ss(120., 60., dist);
    if (mt < 2 || mt == 10) { let nu = (fract(i.uv.x / .72) - .5) * .72; let nv = min(abs(i.uv.y - .055), abs(i.uv.y - .225)); let nd = length(vec2f(nu, nv)); alb = mix(alb, vec3f(.05, .028, .016), (ss(.02, .012, nd) + .35 * ss(.06, .0, nd)) * ss(14., 6., dist)); }
    // rust running down from the port hinges, the chain plates and the bolts of the wales
    let run = ss(.50, .66, rs1.a * .55 + rs1.b * .15 + rs2.a * .32) * (1. - abs(up)) * (ss(-1.3, -1.9, P.y) * ss(-5.2, -2.6, P.y) + ss(1.1, .5, P.y) * ss(-1.2, .1, P.y) + .25);
    alb = mix(alb, mix(vec3f(.115, .042, .016), vec3f(.24, .105, .035), rs2.b), sat(run) * .75 * f32(mt == 0 || mt == 10) * (1. - inCv) * ss(.1, .4, aoS));
  }
  // the sea's work: algae film, crust that stands proud, silt on everything facing up
  let crust = sea.crust * select(1., .6, mt == 5); alb = mix(alb, vec3f(.055, .080, .040) * (.6 + .8 * b3.b), sea.film * (.35 + .4 * ss(-1., -5., P.y)));
  alb = mix(alb, sea.c, crust * .92);
  alb = mix(alb, vec3f(.155, .145, .118) * (.8 + .4 * b3.b), silt);
  gloss *= 1. - .8 * max(silt, crust);
  let L = g.sun.xyz; let v1 = vol(i.wp + n0 * 1.5); let v2 = vol(i.wp + n0 * 4.5);
  let ao = (sat((v1.r - .5) * 8.) * .55 + sat((v2.r - .5) * 2.7) * .45) * aoS * (.6 + .4 * aoS) * (.75 + .25 * h) * mix(1., .45 + .9 * b3.b, crust * .8) * (1. - .35 * seam);
  let E = sunE(i.wp.y) * shadow9(i.wp + n0 * .22); let nl = dot(N, L);
  let am = (amb(i.wp, N, v1.g) + side(i.wp, N, sat((v2.r - .5) * 2.7))) * ao;
  let dl = E * (sat(nl) + select(0., .45 * sat(-nl), mt == 4 || mt == 15)) * (.10 + mix(vec3f(.7), ca, ss(.1, .45, dot(n0, L))) * 3.2);
  let tl = torch(i.wp, N) * (.55 + .45 * h);
  let dk = day(i.wp); let lm = lamps(i.wp, N, V, gloss * 2.) * (.3 + .7 * aoS) + village(i.wp, N);
  var c = alb * ((dl + am) * dk + tl + lm) * (1. - .55 * metal); if (mt == 14) { c += alb * .035; } if (find) { c += alb * .012; }
  if (mt == 13) { c = select(mix(mix(vec3f(1., .30, .18), vec3f(1., .72, .2), ss(.0, .1, rn)), mix(vec3f(.3, 1., .45), vec3f(.3, .55, 1.), ss(.2, .3, rn)), ss(.1, .2, rn)) * .9, select(vec3f(.35, .6, .9) * (.25 + g.lp[5].z * .35), select(vec3f(1., .82, .55) * 6., vec3f(1., .56, .20) * 2.6, rn > .92), rn > .8), rn > .5); }
  let hv = normalize(V + L); let sc = mix(vec3f(1.), alb * 2.2, metal);
  c += sc * tl * pow(sat(dot(N, V)), mix(8., 60., gloss)) * gloss * 1.5 + sc * E * dk * (.25 + ca) * pow(sat(dot(N, hv)), mix(10., 70., gloss)) * gloss * sat(nl) * 1.8;
  let rf = reflect(-V, N); c += sc * (amb(i.wp, rf, v1.g) + side(i.wp, rf, 1.)) * dk * ao * (.05 + gloss * mix(.5, 1.6, metal)) * mix(.6 * pow(1. - sat(dot(N, V)), 2.5), .5, metal);
  return fin(fog(c, i.wp));
}
// the air chambers' water: seen from above and below. a = centre + half size
struct PO { @builtin(position) cp: vec4f, @location(0) wp: vec3f };
@vertex fn vsPool(@builtin(vertex_index) i: u32, @location(0) a: vec4f) -> PO { var o: PO; let q = vec2f(f32(i & 1u), f32(i >> 1u)) * 2. - 1.; o.wp = vec3f(a.x + q.x * a.w, a.y, a.z + q.y * a.w); o.cp = g.vp * vec4f(o.wp, 1.); return o; }
@fragment fn fsPool(i: PO) -> @location(0) vec4f {
  let v = i.wp - g.cam.xyz; let d = length(v); let V = v / d; let up = g.cam.y > i.wp.y;
  let s = (textureSample(tW, sR, i.wp.xz / 9.).ba + textureSample(tW, sR, i.wp.zx / 3.7 + .2).ba * .6) * .35;
  let n = normalize(vec3f(-s.x, 1., -s.y)) * select(-1., 1., up); let c = sat(-dot(V, n)); let R = reflect(V, n);
  let fr = select(ss(.68, .60, c), .03 + .97 * pow(1. - c, 5.), up);
  var L = vec3f(.006, .014, .017); for (var k = 0; k < 4; k++) { let l = g.lp[k * 2]; if (l.w <= 0.) { continue; } let q = l.xyz - i.wp; let w = normalize(q); L += g.lp[k * 2 + 1].rgb * (pow(sat(dot(R, w)), 260.) * 5. + pow(sat(dot(R, w)), 18.) * .05) / (1. + dot(q, q) * .02); }
  let tc = pow(sat(dot(R, -g.fwd.xyz)), 60.) * g.mis.w * .12 / (1. + d * d * .1);
  let col = L * fr + (L * .2 + tc) + select(vec3f(.02, .05, .055), vec3f(.004, .012, .013), up) * (1. - fr) * .4;
  return vec4f(min(ok3(col), vec3f(8.)), mix(.18, .9, fr));
}
struct TP { h: f32, c: f32, n: vec3f };
fn tri(p: vec3f, n: vec3f, s: f32) -> TP {
  var w = pow(abs(n), vec3f(4.)); w /= (w.x + w.y + w.z);
  let x = textureSample(tD, sR, p.zy * s); let y = textureSample(tD, sR, p.xz * s); let z = textureSample(tD, sR, p.xy * s);
  var o: TP;
  o.h = x.b * w.x + y.b * w.y + z.b * w.z;
  o.c = x.a * w.x + y.a * w.y + z.a * w.z;
  let a = x.rg * 2. - 1.; let b = y.rg * 2. - 1.; let c = z.rg * 2. - 1.;
  o.n = vec3f(0., a.y, a.x) * w.x + vec3f(b.x, 0., b.y) * w.y + vec3f(c.x, c.y, 0.) * w.z;
  return o;
}
@fragment fn fs(i: VO, @builtin(front_facing) ff: bool) -> @location(0) vec4f {
  let mat = i32(i.m.x + .5); let sd = i.m.y; let fl_ = select(-1., 1., ff);
  let on = normalize(i.on) * fl_; let n0 = normalize(i.n) * fl_;
  openSea = sd < -.5; if (openSea && g.cv.x > 0.) { for (var k = 0; k < NENT; k++) { let e = ENT[k]; if (distance(i.wp.xz, e.xy) < e.z) { discard; } } } // the seabed grid opens at the sinkholes
  let dist = length(i.wp - g.cam.xyz);
  let ts = select(1., i.m.z, mat >= 2);
  let A = tri(i.op, on, .1 * ts); let B = tri(i.op, on, .43 * ts); let C = tri(i.op, on, 1.9 * ts); let F = tri(i.op, on, 6.7 * ts); let fk = ss(10., 1.5, dist) * f32(mat <= 1 || mat == 11);
  let Wd = textureSample(tD, sR, vec2f(i.op.x * .06, (i.op.y + i.op.z) * .7));
  let big = textureSample(tD, sR, i.op.xz * .013 + i.op.y * .021).a;
  let big2 = textureSample(tD, sR, i.op.zx * .031 + i.op.y * .043 + .37).a;
  var sgro = 0.;
  let sk = textureSample(tD, sR, vec2f((i.op.x + i.op.z) * .33, i.op.y * .035));
  let sk2 = textureSample(tD, sR, vec2f((i.op.x - i.op.z) * 1.1, i.op.y * .11));
  let ek = edgeK(i.wp); var rw = i.m.w; if (mat == 0 && sd > -.5 && ek > 0.) { rw = hS(i.wp.xz).y; }
  let gm = mix(textureSample(tM, sC, i.wp.xz / 384. + .5), vec4f(.25 * rw, 0., 0., 1. - rw), select(1., ek, inG(i.wp)));
  let ca = caus(i.wp, dist);
  let hgt = A.h * .5 + B.h * .35 + C.h * .15;
  var sand = 0.; var bump = 1.7; var gloss = .1; var smo = 1.; var alb = vec3f(0.); var emi = vec3f(0.); var vao = 1.; var flu = 0.; var thin = 0.; var micro = vec3f(0.); var shl = vec3f(0.);
  let flt = ss(.72, .93, n0.y);
  if (mat <= 1) {
    // layered rock: grey / olive / brown beds, warm encrustation patches, algae on up-facing parts
    let st = i.op.y * .55 + A.h * 1.6 + big * 5. + big2 * 3.;
    let bed = hs(floor(st)); let sf = fract(st);
    alb = mix(vec3f(.11, .12, .13), vec3f(.33, .30, .25), sat(A.c * 1.5 - .25));
    alb = mix(alb, mix(vec3f(.26, .19, .10), vec3f(.20, .22, .14), bed), ss(.42, .66, big) * .7);
    alb *= mix(.72, 1.15, bed) * (1. - .45 * ss(.12, .0, sf) * (1. - abs(on.y)));
    // cracks: thin dark joints that run for metres, wandering with the broad noise
    let jt = abs(fract(A.c * 5. + big * 3. + B.c * .7) - .5); let crk = ss(.055, .012, jt) * ss(.36, .52, B.h) * ss(45., 15., dist);
    alb *= 1. - .62 * crk; smo = .74;
    let ek1 = big2 * .6 + B.c * .5 + (C.h - .5) * .10; let enc = ss(.50, .545, ek1) * ss(.25, .45, hgt);
    alb = mix(alb, mix(mix(vec3f(.25, .095, .115), vec3f(.30, .20, .085), ss(.45, .55, A.c)), vec3f(.13, .14, .07), ss(.56, .62, B.c)) * (.45 + .9 * C.h), enc * .8); alb *= 1. + .5 * enc * ss(.60, .53, ek1); // crusts of coralline algae, sponge and ascidians, paler at the rim
    if (HIQ && dist < 6. && enc > .02) { let c = cells(i.op * 40.); let f = enc * ss(6., 2.5, dist); micro = -c.xyz * ss(.5, .25, c.w) * 1.5 * f; alb *= 1. + f * (.25 * ss(.3, .1, c.w) - .35 * ss(.38, .55, c.w)); }
    alb = mix(alb, vec3f(.50, .50, .46) * (.5 + .7 * C.h), ss(.60, .70, B.c * .6 + C.c * .5) * .5);
    let alg = ss(-.1, .6, n0.y) * ss(.3, .52, B.c * .55 + big * .5);
    alb = mix(alb, mix(vec3f(.040, .095, .045), vec3f(.105, .10, .045), ss(.42, .58, big2)) * (.6 + .8 * C.h), alg * mix(.25, .85, ss(.40, .56, C.c * .6 + B.c * .4)));
    alb *= (.22 + 1.3 * hgt) * mix(1., .62 + .76 * F.h, fk);
    sgro = (ss(.10, .0, sf) * -1.3 + ss(.80, 1., sf) * .9) * (1. - abs(on.y)); // each bed juts out over a groove
    if (sd < -.5) {
      // out in the open: pale sand with wave ripples, shell grit and darker organic drifts in the troughs
      vao = i.ao; sand = ss(.80, .93, n0.y + (A.h - .5) * .12) * (1. - ss(.35, .75, i.m.w + (B.h - .5) * .5));
    }
    if (mat == 0) {
      if (sd > -.5) { sand = ek * ss(.80, .93, n0.y + (A.h - .5) * .12) * (1. - ss(.35, .75, rw + (B.h - .5) * .5)); }
      alb = mix(alb, vec3f(.13, .15, .14) * (.55 + .6 * B.h), flt * gm.a * .7);
      let mg = flt * sat(gm.r * 1.5 - .45 + (B.c - .5) * 1.6) * ss(.35, .6, A.h) * ss(-34., -40., i.wp.y);
      alb = mix(alb, mix(vec3f(.075, .10, .035), vec3f(.13, .075, .035), ss(.4, .6, big2)) * (.4 + .9 * B.h), mg * .7);
    }
  } else if (mat == 2) {
    // whale fluke: smooth pale stone with dark streaks running along its length
    alb = mix(vec3f(.42, .47, .48), vec3f(.10, .13, .15), ss(.40, .62, sk.a * .6 + sk2.b * .5)) * (.75 + .3 * B.h);
    alb = mix(alb, vec3f(.60, .64, .62), ss(.62, .75, sk2.a) * .5);
    gloss = .9; bump = .3;
  } else if (mat == 3) {
    // galleon: waterlogged oak planking (hull strakes along the ship, deck planks, upright bulkhead boards), iron
    // guns; silt on everything that faces up, coralline crust and algae film where the open water reaches
    let tw = pow(abs(on), vec3f(4.)); let tws = tw / (tw.x + tw.y + tw.z);
    let pv = vec3f(i.op.y / .28, i.op.z / .25, i.op.z / .3);            // across-plank coordinate: sides, decks, bulkheads
    let pid = floor(pv);
    let along = vec3f(i.op.x, i.op.x, i.op.y);
    let bj = fract((along + hs3(pid) * 5.5) / 5.5);                      // butt joints every 5.5 m, staggered
    let fp = fract(pv);
    // seams fade out once they get thinner than a pixel (no shimmer): plank width over the pixel footprint
    let pxw = dist * 2.4 * TANH_ / g.res.y / max(abs(dot(n0, normalize(g.cam.xyz - i.wp))), .25);
    let sw = vec3f(pxw / .28, pxw / .25, pxw / .3);
    let seam = 1. - (1. - ss3(0., .09, min(fp, 1. - fp))) * ss3(.4, .1, sw);
    let butt = 1. - (1. - ss3(0., .01, min(bj, 1. - bj))) * ss3(.02, .005, sw / 20.) * .8;
    let sm = dot(tws, seam * butt);
    let tone = dot(tws, .72 + .5 * hs3(pid + 3.1));
    let gr = ss(.25, .8, Wd.b * .7 + sk.a * .4);
    let aoS = abs(i.ao);
    alb = mix(vec3f(.045, .034, .025), vec3f(.13, .095, .062), gr) * tone * (.3 + .7 * sm);
    alb *= .85 + .25 * C.h;
    let silt = ss(.55, .95, n0.y) * ss(.4, .75, B.c * .5 + C.h * .5 + big * .3);
    alb = mix(alb, vec3f(.16, .15, .125) * (.8 + .3 * C.h), silt * .7);
    let crust = ss(.55, .75, big * .55 + B.c * .5) * ss(.25, .7, aoS) * (1. - silt * .7);
    alb = mix(alb, mix(vec3f(.30, .11, .10), vec3f(.36, .26, .20), ss(.4, .7, C.c)) * (.6 + .6 * B.h), crust * .75);
    alb = mix(alb, vec3f(.07, .09, .05), ss(.45, .7, big2) * ss(.4, .8, aoS) * .5);
    gloss = .1; bump = .18; vao = aoS * (.55 + .45 * aoS);
    if (i.ao < 0.) {
      alb = mix(vec3f(.07, .06, .055), vec3f(.26, .12, .05), ss(.4, .7, B.c * .6 + sk2.b * .5)) * (.7 + .4 * C.h);
      alb = mix(alb, vec3f(.22, .21, .19), silt * .7);
      gloss = .25; bump = .9;
    }
  } else if (mat == 4) {
    // sponges: soft dull flesh shot through with pores, paler at the lip, silt in the folds, dark down the throat
    let sp = i32(i.m.w + .5); let hue = fract(sd * 7.31); let q = hue * 7.;
    alb = array<vec3f, 7>(vec3f(.30, .155, .085), vec3f(.40, .25, .085), vec3f(.27, .13, .19), vec3f(.36, .115, .055), vec3f(.25, .215, .135), vec3f(.44, .335, .12), vec3f(.20, .165, .155))[i32(q)];
    if (sp == 0) { alb = mix(alb, vec3f(.25, .135, .10), .65); } // barrel sponges are brown
    alb = mix(alb, vec3f(dot(alb, vec3f(.33))),   .08 + .2 * A.c) * (.62 + .5 * B.h) * (.75 + .35 * A.h);
    alb = mix(alb, alb * vec3f(1.5, 1.45, 1.35) + .02, ss(.8, 1., i.ao) * .45); // the growing edge
    let slt = ss(.35, .9, n0.y) * ss(.36, .58, B.h * .5 + C.c * .5); alb = mix(alb, vec3f(.17, .16, .13) * (.8 + .4 * C.h), slt * .5);
    alb = mix(alb, vec3f(.24, .075, .085), ss(.60, .70, B.c) * ss(.5, .2, i.ao) * .5); // encrusted at the foot
    vao = i.ao * i.ao * .92 + .08 * i.ao; gloss = .06; bump = .85; flu = .28; thin = ss(.75, 1., i.ao) * .35;
    if (HIQ && dist < 9.) { // pores: a few large, many fine
      let fd = ss(9., 4., dist); let c1 = cells(i.op * select(26., 17., sp == 0 || sp == 2)); let c2 = cells(i.op * 95.); let f2 = ss(3.2, 1.2, dist);
      let h1 = ss(.34, .20, c1.w) * fd; let h2 = ss(.40, .16, c2.w) * f2; alb *= (1. - .62 * h1) * (1. - .45 * h2); micro = -(c1.xyz * ss(.46, .26, c1.w) * ss(.05, .2, c1.w) * 2.2 * fd + c2.xyz * ss(.5, .3, c2.w) * 1.1 * f2);
    } else { alb *= .92 - .3 * ss(.52, .40, C.h); }
  } else if (mat == 11) {
    // cave: water-worn limestone, bedded, stained by iron and manganese, silt on the ledges
    let st = i.op.y * .8 + A.h * 2.2 + big * 3.; let bed = hs(floor(st)); let sf = fract(st);
    alb = mix(vec3f(.17, .15, .125), vec3f(.36, .32, .26), sat(A.c * .9 + B.h * .6 - .35)) * mix(.8, 1.12, bed) * (1. - .4 * ss(.14, .0, sf) * (1. - abs(on.y)));
    alb = mix(alb, vec3f(.055, .048, .045), ss(.52, .70, big2 * .6 + B.c * .45) * .75); alb = mix(alb, vec3f(.26, .13, .06), ss(.58, .74, big * .5 + A.c * .3 + sk.a * .3) * .6);
    let rg = .5 + .3 * sin(i.wp.x * .0036 + 1.7 * sin(i.wp.z * .0023)) + .06 * big2; let rh = .5 + .3 * sin(i.wp.z * .0031 + 2.1 * sin(i.wp.x * .0019 + 2.)) + .06 * big; // the rock changes across the map: pale chalk, rust-red, slate
    alb = mix(alb, alb * vec3f(1.45, 1.42, 1.36), ss(.56, .70, rg)); alb = mix(alb, alb * vec3f(1.35, .82, .60), ss(.56, .68, rh)); alb = mix(alb, alb * vec3f(.50, .60, .72), ss(.42, .30, rg));
    alb *= .55 + .7 * hgt; let sl = ss(.55, .92, n0.y) * ss(.3, .6, B.c * .5 + C.h * .5); alb = mix(alb, vec3f(.20, .17, .13) * (.8 + .4 * C.h), sl * .8);
    // flowstone: where water has run down it for ages the rock wears a smooth ribbed skin of calcite, cream to rust; soot-black and orange streaks beside it
    let wl = 1. - abs(on.y); let dr = i.m.w; let fw = max(ss(.50, .60, big2 * .55 + A.c * .45) * ss(.15, .55, wl), dr); let rb = sk2.r * 2. - 1.;
    let cal = mix(vec3f(.40, .345, .25), vec3f(.33, .19, .09), ss(.38, .66, sk.a * .6 + B.c * .4)) * (.55 + .75 * sk2.b) * mix(1., .72 + .28 * bed, dr); alb = mix(alb, cal, fw * .85);
    let mn = ss(.62, .80, sk2.a * .55 + sk.a * .45) * ss(.1, .5, wl) * (1. - dr); alb = mix(alb, vec3f(.028, .026, .027), mn * .8); let ox = ss(.60, .72, sk2.b * .45 + sk.a * .55) * ss(.1, .5, wl) * (1. - mn); alb = mix(alb, vec3f(.27, .115, .035), ox * .55);
    let tg = vec3f(on.z, 0., -on.x) / max(length(on.xz), .05); micro = tg * rb * fw * 1.5 * ss(45., 10., dist); smo = 1. - .75 * fw;
    if (HIQ && dist < 16.) { let sc = cells(i.op * (2.4 + 2. * step(.5, big)) + A.n * .5); let f1 = ss(16., 5., dist) * (1. - fw) * ss(.36, .52, B.c * .4 + big * .6); micro -= sc.xyz * ss(.62, .2, sc.w) * 1.5 * f1; alb *= 1. - .22 * f1 * ss(.38, .62, sc.w); } // scallops, licked out by the current
    let wet = ss(.42, .6, A.c * .5 + B.h * .3 + big * .2) * (1. - sl);
    vao = i.ao * (.5 + .5 * i.ao); gloss = mix(.08, .42, wet) + .12 * fw * (1. - sl); bump = mix(1.25, .6, fw); sgro = -ss(.16, .0, sf) * (1. - abs(on.y)) * (1. - fw);
  } else if (mat == 12) {
// crystal: clear quartz, some smoky or violet. The view is bent into it and followed to the face it leaves by, so the faces behind
    // slide past one another as you move; veils and cracks hang at their own depths, the foot is milky
    let V0 = normalize(i.wp - g.cam.xyz); let p0 = i.op - sd * 37.; let vo = qrot(vec4f(-i.q.xyz, i.q.w), V0); let rd = refract(vo, on, .65); var t1 = 1e3; var t2 = 1e3; var fc = 0.;
    for (var k = 0; k < 6; k++) { let a = (f32(k) + .5) * 1.0472; let nk = vec2f(cos(a), sin(a)); let dn = dot(rd.xz, nk); if (dn < .02) { continue; } let t = max(.115 - dot(p0.xz, nk), .004) / dn; if (t < t1) { t2 = t1; t1 = t; fc = f32(k); } else if (t < t2) { t2 = t; } }
    let le = min(t1, .9); let edge = ss(.012, .0, t2 - t1); let ty = fract(sd * 3.7); let tint = select(select(vec3f(.93, .97, .98), vec3f(.70, .58, .88), ty > .62), vec3f(.62, .50, .38), ty > .88);
    var veil = 0.; for (var k = 0; k < 3; k++) { let q = p0 + rd * le * (f32(k) + .6) * .3; let tx = textureSampleLevel(tD, sR, vec2f(q.x + q.z * .7, q.y * .45 + q.z) * 2.1 + sd * 9. + f32(k) * .31, 0.); veil += ss(.56, .74, tx.a * .65 + tx.b * .35) * (1. - .22 * f32(k)); }
    let milk = ss(.42, .02, p0.y + (B.h - .5) * .25); let ex = p0 + rd * le; let away = qrot(i.q, normalize(reflect(rd, vec3f(-cos((fc + .5) * 1.0472), 0., -sin((fc + .5) * 1.0472)))));
    let thr = pow(tint, vec3f(1. + le * 5.)); let fac = .55 + .9 * hs(fc * 1.7 + sd * 5.3); alb = mix(tint * .055, vec3f(.50, .49, .48) * mix(vec3f(1.), tint, .5), sat(milk * .8 + veil * .30)) * (.8 + .35 * C.h);
    let bk = (amb(i.wp, away, 1.) + side(i.wp, away, 1.)) * day(i.wp) * .8 + lamps(i.wp, -away, V0, .5) * .6 + torch(i.wp, -V0) * (.10 + .30 * pow(sat(dot(away, -V0)), 6.) + .22 * edge); emi = thr * bk * fac * (1. - .75 * milk) * (.30 + .5 * edge + .25 * ss(.3, .9, ex.y));
    vao = .5 + .5 * i.ao; gloss = 2.; bump = .07; flu = .25 * milk;
  } else if (mat == 10) {
    alb = mix(vec3f(.62, .40, .12), vec3f(.80, .58, .22), C.h) * (.55 + .5 * B.h);
    alb = mix(alb, vec3f(.10, .16, .13), ss(.62, .8, B.c * .6 + C.c * .5) * .8);
    emi = alb * .05; gloss = 1.; bump = .35; vao = .6 + .4 * i.ao;
  } else if (mat >= 6 && mat <= 9) {
    // open-ocean set pieces: 6 stone ruins, 7 corroded metal wrecks, 8 whale bones, 9 vent chimneys
    let aoS = abs(i.ao);
    let silt = ss(.55, .95, n0.y) * ss(.35, .7, B.c * .5 + C.h * .5 + big * .3);
    let grow = ss(.5, .72, big * .55 + B.c * .5) * ss(.3, .7, aoS) * (1. - silt);
    if (mat == 6) {
      alb = mix(vec3f(.34, .33, .29), vec3f(.46, .44, .38), C.h) * (.6 + .5 * B.h) * (1. - .5 * ss(.6, .8, sk.a * .6 + A.c * .5));
      alb = mix(alb, vec3f(.07, .11, .06), ss(.55, .75, big2) * .6);
      bump = .9; gloss = .1;
    } else if (mat == 7) {
      let pq = vec2f(i.op.x * 1.25, atan2(i.op.y - 1., i.op.z) * 3.); let pf = abs(fract(pq) - .5);
      let fw = dist * .0012; let pl = (1. - ss(.0, .03, .5 - max(pf.x, pf.y))) * ss(.05, .01, fw);
      alb = mix(vec3f(.10, .108, .105), vec3f(.21, .215, .205), C.h) * (.85 + .3 * hs(floor(pq.x) + floor(pq.y) * 7.)) * (1. - .7 * pl);
      alb = mix(alb, mix(vec3f(.26, .11, .05), vec3f(.36, .18, .07), C.c), ss(.45, .7, B.c * .6 + sk2.b * .5) * .8);
      bump = .7; gloss = .3;
    } else if (mat == 8) {
      alb = mix(vec3f(.42, .40, .34), vec3f(.56, .53, .46), C.h) * (1. - .45 * ss(.55, .8, B.c * .7 + sk.a * .4)) * vec3f(1., .97, .9);
      bump = .5; gloss = .2;
    } else {
      // sulphide chimneys: laid down in bands, black, rust, ochre and chalky white, each running a little over the next
      let ly = i.op.y * 1.9 + (A.c - .5) * 3.2 + (B.h - .5) * 1.5; let f0 = floor(ly); let k0 = hs(f0 * .37 + 1.3); let k1 = hs(f0 * .37 + 1.67);
      let c0 = select(select(select(vec3f(.25, .23, .185), vec3f(.20, .125, .045), k0 < .86), vec3f(.20, .075, .030), k0 < .70), vec3f(.040, .036, .034), k0 < .44); let c1 = select(select(select(vec3f(.25, .23, .185), vec3f(.20, .125, .045), k1 < .86), vec3f(.20, .075, .030), k1 < .70), vec3f(.040, .036, .034), k1 < .44);
      alb = mix(c0, c1, ss(.55, 1., fract(ly))) * (.6 + .8 * B.h) * (.75 + .5 * C.h); alb = mix(alb, vec3f(.045, .040, .038), ss(.5, .62, B.c * .6 + sk2.b * .4) * .75);
      alb = mix(alb, vec3f(.42, .41, .36), ss(.56, .66, C.c * .5 + A.h * .5) * ss(-.2, .5, n0.y) * .5); // mats of bacteria
      bump = 1.5; gloss = .15 + .3 * ss(.6, .75, C.h);
    }
    alb = mix(alb, vec3f(.20, .19, .16) * (.8 + .3 * C.h), silt * select(.7, .3, mat == 7 || mat == 9));
    alb = mix(alb, mix(vec3f(.30, .11, .10), vec3f(.32, .24, .16), ss(.4, .7, C.c)) * (.6 + .6 * B.h), grow * .6);
    vao = aoS * (.55 + .45 * aoS);
  } else if (mat == 14) {
    // small life: 0 urchin, 1 starfish, 2 anemone, 3 sea cucumber
    let k = i32(i.m.w + .5); let h = fract(sd * 9.7); vao = .35 + .65 * i.ao; bump = .5; gloss = .35;
    if (k == 0) { alb = mix(mix(vec3f(.018, .014, .020), vec3f(.10, .035, .06), step(.7, h)), vec3f(.13, .10, .09), i.ao * i.ao * .6); gloss = .7; bump = .1; }
    else if (k == 1) { alb = mix(mix(vec3f(.42, .13, .035), vec3f(.30, .055, .045), step(.45, h)), vec3f(.13, .10, .21), step(.82, h)) * (.65 + .6 * C.h); let c = cells(i.op * 85.); let f = ss(.34, .2, c.w) * ss(6., 2., dist); alb = mix(alb, vec3f(.50, .40, .28), f * .7); micro = -c.xyz * ss(.45, .2, c.w) * 1.6 * ss(6., 2., dist); }
    else if (k == 2) { alb = mix(mix(vec3f(.27, .20, .10), vec3f(.16, .19, .085), step(.4, h)), vec3f(.36, .24, .24), step(.8, h)) * (.55 + .7 * i.ao); alb = mix(alb, mix(vec3f(.42, .38, .28), vec3f(.44, .20, .30), step(.6, fract(h * 7.))), ss(.86, 1., i.ao)); flu = .4; thin = .8; bump = .15; }
    else { alb = mix(vec3f(.075, .05, .035), vec3f(.30, .17, .08), step(.6, h)) * (.6 + .7 * C.h); alb = mix(alb, vec3f(.33, .27, .19), ss(.85, 1., i.ao) * .5); alb = mix(alb, vec3f(.20, .185, .15), ss(.5, .95, n0.y) * ss(.45, .6, C.c) * .6); bump = 1.; }
  } else {
    // corals (kinds: SP in reef.js). Living tissue over chalk: polyps close up, paler growing tips, a few dead and overgrown
    let sp = i32(i.m.w + .5); let hue = fract(sd * 5.73); let h2 = fract(sd * 23.1); let soft = sp == 4 || sp == 10 || sp == 11; let tip = ss(.72, 1., i.ao);
    var ti = vec3f(.42, .37, .27); var pol = 46.; var amp = 1.; gloss = .12; bump = .5; flu = .3;
    switch sp {
      case 3 { alb = mix(vec3f(.27, .185, .085), vec3f(.33, .25, .13), hue); if (h2 > .72) { alb = vec3f(.145, .165, .27); ti = vec3f(.40, .42, .60); } pol = 62.; }         // staghorn: tan, now and then blue-tipped
      case 6 { alb = mix(vec3f(.18, .145, .065), vec3f(.25, .145, .095), hue); if (h2 > .8) { alb = vec3f(.15, .19, .105); } pol = 60.; thin = .25; }                               // table
      case 7 { alb = mix(vec3f(.23, .185, .07), vec3f(.15, .175, .075), hue); ti = alb * 1.15; pol = 0.; }                                                                       // brain
      case 8 { alb = mix(vec3f(.29, .235, .105), vec3f(.22, .19, .10), hue); if (h2 > .8) { alb = vec3f(.225, .175, .23); } ti = alb * 1.35; pol = 95.; amp = .6; }             // pillar: mustard, finely pitted
      case 9 { alb = mix(vec3f(.21, .125, .065), vec3f(.17, .16, .075), hue); if (h2 > .7) { alb = vec3f(.25, .115, .15); } ti = vec3f(.44, .36, .33); pol = 42.; thin = .75; } // leaf: thin plates, a pale rim
      case 10 { alb = mix(vec3f(.235, .165, .085), vec3f(.175, .17, .08), hue); if (h2 > .75) { alb = vec3f(.22, .135, .15); } ti = alb * 1.25; pol = 70.; amp = .7; bump = .15; flu = .42; thin = .3; }                          // leather
      case 11 { alb = mix(vec3f(.42, .27, .25), vec3f(.38, .32, .29), hue); ti = mix(vec3f(.44, .07, .10), vec3f(.46, .19, .06), step(.45, h2)); if (h2 > .8) { ti = vec3f(.33, .11, .30); } alb = mix(alb, ti, .3); pol = 75.; flu = .42; thin = .9; bump = .1; } // soft tree coral
      case 12 { alb = mix(vec3f(.36, .155, .165), vec3f(.31, .225, .12), step(.55, hue)); ti = alb * 1.35 + .05; pol = 74.; }                                                 // bushy: dusty pink or cream
      case 13 { alb = mix(vec3f(.24, .22, .175), vec3f(.13, .14, .075), ss(.42, .6, B.c)); alb = mix(alb, vec3f(.24, .085, .095), ss(.55, .68, A.c + (C.h - .5) * .4) * .7); ti = alb; pol = 0.; bump = 1.2; flu = 0.; } // broken, dead, overgrown
      default { alb = mix(vec3f(.24, .07, .17), vec3f(.38, .24, .06), step(.42, hue)); if (h2 > .78) { alb = vec3f(.36, .08, .05); } ti = alb * 1.25; pol = 90.; amp = .5; thin = .6; bump = .2; } // sea fan
    }
    let dead = !soft && sp != 13 && fract(sd * 13.77) < .13; // bleached, or long dead under a turf of algae
    if (dead) { let turf = ss(.40, .56, B.c * .6 + A.h * .4) * step(.045, fract(sd * 13.77)); alb = mix(vec3f(.46, .44, .38), mix(vec3f(.115, .12, .06), vec3f(.20, .09, .075), ss(.45, .6, C.c)), turf * .9); ti = alb; pol = 0.; bump = 1.; flu = .1; thin *= .3; }
    if (sp == 7) { // brain: ridges and valleys that wander over the dome
      let v = (B.c + .35 * A.c) * 34. + C.c * 5.; let rg = sin(v * 2.); alb = mix(alb * vec3f(.42, .5, .45), alb * 1.25, ss(-.55, .5, rg)); if (HIQ) { let e = ss(12., 4., dist); micro = (B.n * .8 + A.n) * cos(v * 2.) * .8 * e; }
    }
    alb = mix(alb, ti, tip * select(.8, .35, sp == 6));
    alb *= (.62 + .55 * B.h) * (.72 + .4 * A.h) * mix(.55, 1.08, i.ao);
    if (HIQ && pol > 0. && dist < 7.) { // polyps: cups with a dark mouth on hard corals, little stars on soft ones
      let fd = ss(7., 2.5, dist) * amp; let c = cells(i.op * pol); let cup = ss(.42, .30, c.w); let mouth = ss(.17, .08, c.w);
      alb *= 1. + fd * (.30 * cup - .75 * mouth); micro = -c.xyz * cup * select(2.4, 1.5, soft) * fd; vao = 1. - .35 * fd * ss(.3, .55, c.w);
    } else if (pol > 0.) { alb *= (.80 + .4 * C.h) * (.9 - .5 * ss(.50, .36, C.c)); }
    alb = mix(alb, vec3f(.17, .16, .13), ss(.6, .97, n0.y) * ss(.50, .62, B.c) * select(.35, .0, soft));
    vao *= .3 + .7 * i.ao;
  }
  // ripples: crests every 0.35 m, bent by broad noise, dying out where a pixel spans them (no shimmer)
  let rq = i.wp.x * .82 + i.wp.z * .57 + (A.c - .5) * 3. + (big - .5) * 8.; let rph = rq * 18. + (B.c - .5) * 3.;
  let rfd = ss(26., 7., dist * (1.4 - n0.y * .4)) * (.35 + .65 * ss(.35, .6, big2));
  if (sand > 0.) {
    let sa = mix(vec3f(.195, .18, .145), vec3f(.27, .25, .205), sat(A.c * .7 + big * .6 - .15)) * (.9 + .2 * C.h) * (.93 + .14 * F.h);
    let gr = ss(.74, .86, F.c) * ss(20., 5., dist);
    var sc = mix(sa, vec3f(.095, .09, .075), ss(.5, .85, big2 * .75 + A.c * .3) * .4 + ss(.2, -.9, sin(rph)) * .3 * rfd);
    if (HIQ && dist < 14. && mat == 0) { // what lies on it: broken shell, burrows with their mounds, the trails of snails and urchins
      let sq = select(i.op.xz, i.wp.xz, sd < -.5); let f1 = ss(9., 4., dist);
      for (var l = 0; l < 2; l++) { let z = select(3.1, 7.3, l > 0); let g0 = sq * z + f32(l) * 9.7; let id = floor(g0) - 256. * floor(g0 / 256.); let hh = hs3(vec3f(id.x * .37 + id.y * 1.93 + f32(l), id.y * .71 - id.x * 1.13, id.x * 2.31 + id.y * .17)); if (hh.z > .04 + .22 * ss(.5, .62, big2 * .6 + A.c * .4)) { continue; }
        let an = hh.x * TAU; let q0 = fract(g0) - .3 - .4 * hh.xy; let q = vec2f(q0.x * cos(an) + q0.y * sin(an), q0.y * cos(an) - q0.x * sin(an)) / (.10 + .12 * hh.y * hh.x);
        let fa = abs(atan2(q.y, q.x + 1.)); let e = select(length(q + vec2f(1., 0.)) / 1.75 + ss(.62, .78, fa), length(vec2f(q.x, q.y * 2.6)), fract(hh.x * 13.) > .6); // a fan with its hinge, or a splinter
        let m = ss(1., .82, e) * f1; let rib = .5 + .5 * cos(fa * 26.);
        sc = mix(sc, mix(vec3f(.40, .36, .29), vec3f(.33, .20, .15), step(.5, fract(hh.x * 7.))) * (.62 + .45 * rib) , m); shl += vec3f(q0.x, 0., q0.y) * z * m * .9; sc *= 1. - .45 * ss(1.35, 1., e) * (1. - m) * f1; }
      let bg = sq * .62; let bi = floor(bg) - 256. * floor(bg / 256.); let bh = hs3(vec3f(bi.x * .53 + bi.y * 1.71, bi.y * .87 - bi.x * 1.37, bi.x * 1.9 + bi.y * .41)); if (bh.z > .72) { let q = (fract(bg) - .25 - .5 * bh.xy) / .62; let e = length(q) * (1. + .25 * (B.h - .5)); let R = .10 + .09 * bh.x; let mo = ss(R * 1.6, R * .6, e) * ss(.02, R * .7, e); shl += vec3f(q.x, 0., q.y) / max(e, .02) * (ss(R * 1.7, R * 1.1, e) * ss(R * .5, R * 1.1, e) * .55 - ss(R * .5, R * .2, e) * .7) * ss(14., 8., dist); sc *= 1. - .82 * ss(.030, .018, e) - .15 * mo; }
      let tk = textureSampleLevel(tD, sR, sq * .017 + .61, 1.).a; let tq = (fract(tk * 26.) - .5) / 26.; let tw = abs(tq) * 420.; let on1 = step(.62, hs(floor(tk * 26.))) * ss(10., 5., dist); let tr1 = ss(1.6, .5, tw) * on1; sc *= 1. - .22 * tr1; let td = (textureSampleLevel(tD, sR, (sq + vec2f(.12, 0.)) * .017 + .61, 1.).a - tk); let te = (textureSampleLevel(tD, sR, (sq + vec2f(0., .12)) * .017 + .61, 1.).a - tk); shl += normalize(vec3f(td, 1e-5, te)) * sign(tq) * ss(1.9, 1., tw) * ss(.3, .8, tw) * on1 * .35;
    }
    sc = mix(sc, vec3f(.40, .38, .33), gr * .5);
    alb = mix(alb, sc, sand);
  }
  let rip = select(0., flt * gm.a * (1. - sand) * cos((i.wp.x * .8 + i.wp.z * .35) * 5. + A.c * 9.) * .65, mat == 0);
  bump = mix(bump, .32, sand); let rs = (cos(rph) + .22 * cos(rph * 2. + .6)) * .24 * rfd * sand; micro = micro * (1. - sand) + shl * sand;
  let N = normalize(qrot(i.q, normalize(on + vec3f(-rs * .82, 0., -rs * .57) + (A.n * .85 * smo + B.n * .65 * smo + C.n * .45 * mix(1., smo, .6) * ss(60., 12., dist) + F.n * .5 * fk) * bump + micro + vec3f(.8, sgro, .35) * vec3f(rip, 1., rip))));
  let L = g.sun.xyz; let V = normalize(g.cam.xyz - i.wp);
  let v1 = vol(i.wp + n0 * 1.5); let v2 = vol(i.wp + n0 * 4.5);
  let ao = (sat((v1.r - .5) * 8.) * .55 + sat((v2.r - .5) * 2.7) * .45) * vao * select(mix(ss(.12, .6, hgt), 1., sand), 1., mat == 3 || mat >= 6);
  let E = sunE(i.wp.y) * shadow9(i.wp + n0 * .35);
  let ndl = sat(dot(N, L));
  let am = (amb(i.wp, N, v1.g) + side(i.wp, N, sat((v2.r - .5) * 2.7))) * ao;
  let dl = E * ndl * (.10 + mix(vec3f(.7), ca, ss(.1, .45, dot(n0, L))) * 3.2);
  let tl = torch(i.wp, N);
  let dk = day(i.wp); let lm = lamps(i.wp, N, V, gloss * 1.5) * (.25 + .75 * vao);
  var c = alb * ((dl + am) * dk + tl + lm) + emi + alb * flu * dot(dl + am, vec3f(.1, .5, .5)) * dk;
  if (thin > 0.) { c += (alb + .02) * vec3f(1.25, 1.05, .8) * E * (sat(-dot(N, L)) * .9 + .25 * pow(sat(dot(-V, L)), 4.)) * (.3 + ca) * thin * dk; } // light through thin edges
  let H = normalize(V + L);
  c += tl * pow(sat(dot(N, V)), mix(8., 60., gloss)) * gloss * 1.5;
  c += E * dk * (.25 + ca) * pow(sat(dot(N, H)), mix(10., 70., gloss)) * gloss * ndl * 1.8;
  c += (amb(i.wp, reflect(-V, N), v1.g) + side(i.wp, reflect(-V, N), sat((v2.r - .5) * 2.7))) * dk * ao * (.08 + gloss) * .6 * pow(1. - sat(dot(N, V)), 2.5);
  return fin(fog(c, i.wp));
}
`;

// ---------------------------------------------------------------- leaves (kelp, grasses, ground cover)
const W_LEAF = S_B + /*wgsl*/`
override ROWS: f32 = 7.;
override FAR: f32 = 150.;
override FL: f32 = 0.; // 1: blades close by on High, with gas floats, holes and torn edges
struct LI { @location(0) a: vec4f, @location(1) b: vec4f, @location(2) c: vec4f };
struct LO { @builtin(position) cp: vec4f, @location(0) wp: vec3f, @location(1) n: vec3f, @location(2) uv: vec2f,
  @location(3) @interpolate(flat) col: vec3f, @location(4) @interpolate(flat) pr: vec4f,
  @location(5) @interpolate(flat) sd: vec2f, @location(6) @interpolate(flat) spc: vec3f };
fn sway(p: vec2f, h: f32, t: f32) -> vec2f {
  let ph = dot(p, vec2f(.031, .017));
  let a = .024 * pow(max(h, 0.), 1.25);
  return a * (vec2f(sin(t * .5 + ph + h * .09), cos(t * .37 + ph * 1.3 + h * .07)) + .35 * vec2f(sin(t * 1.3 + ph * 3. + h * .3), cos(t * 1.1 + ph * 2. + h * .23)));
}
fn shape2(v: f32) -> f32 { return sin(3.14159 * sat(v)); }
fn pal(h: f32) -> vec3f {
  if (h < .3) { return vec3f(1., .62, .08); }
  if (h < .6) { return vec3f(.12, 1., .22); }
  if (h < .8) { return vec3f(.2, .85, 1.); }
  return vec3f(.8, .9, .6);
}
@vertex fn vs(@builtin(vertex_index) vi: u32, i: LI) -> LO {
  var o: LO;
  let u = f32(vi & 1u) * 2. - 1.; let ty = i32(i.c.x * 255. + .5); let s1 = i.c.y; let s2 = i.c.z;
  let kr = f32(vi >> 1u); var v = sin(kr / (ROWS - 1.) * 1.5708);
  // kelp blades hang on a gas float: the first two rows are the float (it turns to the eye), the third its neck
  let flo = FL > 0. && ty == 0 && s2 < .8; let vb = clamp((.05 + .03 * s1) / i.a.w, .03, .2); if (flo) { v = select(vb + (1. - vb) * sin((kr - 2.) / (ROWS - 3.) * 1.5708), vb * kr, kr < 1.5); }
  let t = g.cam.w;
  let len = i.a.w; let hA = i.b.w;
  let cy = cos(i.b.x); let sy = sin(i.b.x); let ct = cos(i.b.y); let st = sin(i.b.y);
  let d = vec3f(st * cy, ct, st * sy); let pe = vec3f(ct * cy, -st, ct * sy); let sd = vec3f(-sy, 0., cy);
  // per type: x sparkle prob, y translucency, z iridescence, w emissive
  var col = vec3f(0.); var pr = vec4f(0.); var spc = vec3f(0.); var shp = vec2f(.75, .7); var wav = 1.; var fls = 1.;
  let hsel = hs(s1 * 13.7 + s2 * 71.3);
  switch ty {
    case 0 { col = mix(vec3f(.11, .125, .022), vec3f(.04, .10, .04), s1); col = mix(col, vec3f(.25, .17, .025), step(.72, s2)); pr = vec4f(.03, .9, 0., 0.); spc = vec3f(.9, .8, .5); shp = vec2f(.5, .32); wav = 1.9; }
    case 1 { col = vec3f(.10, .11, .035); pr = vec4f(0., .2, 0., 0.); shp = vec2f(.05, .1); wav = .3; fls = .3; }
    case 2 { col = mix(vec3f(.05, .20, .16), vec3f(.12, .26, .22), s1); col = mix(col, vec3f(.20, .12, .10), step(.85, s2)); pr = vec4f(.0, 1.0, .05, 0.); spc = vec3f(.6, 1., .9); shp = vec2f(.45, .35); wav = 2.2; }
    case 3 { col = mix(vec3f(.06, .035, .03), vec3f(.09, .04, .05), s1); col = mix(col, vec3f(.12, .05, .06), step(.8, s2)); pr = vec4f(.0, .85, .08, .0); spc = mix(vec3f(.5, .35, 1.), vec3f(.2, 1., .7), step(.6, hsel)); shp = vec2f(.7, .6); wav = 2.4; }
    case 4 { col = mix(vec3f(.30, .15, .02), vec3f(.42, .25, .04), s1); pr = vec4f(.02, 1., .02, 0.); spc = vec3f(1., .85, .5); shp = vec2f(.5, .4); wav = 1.8; }
    case 5 { // carpets: seagrass, with patches of red, brown and green algae a few metres across
      let q = i.a.xz; let pn = .5 + .28 * sin(q.x * .55 + 2. * sin(q.y * .31)) + .22 * sin(q.y * .73 + 1.7 * sin(q.x * .43 + 2.)) + (s2 - .5) * .22;
      col = mix(vec3f(.09, .19, .045), vec3f(.15, .24, .07), s1);
      col = mix(col, mix(vec3f(.17, .11, .03), vec3f(.24, .16, .045), s1), step(.60, pn)); col = mix(col, mix(vec3f(.20, .045, .035), vec3f(.27, .08, .05), s1), step(.82, pn));
      col = mix(col, vec3f(.10, .27, .05), step(pn, .16)); pr = vec4f(.0, .8, 0., .0); spc = vec3f(.8, .9, .6); shp = vec2f(.6, .6); fls = 2.; }
    case 6 { col = mix(vec3f(.52, .16, .12), vec3f(.60, .30, .24), s1); pr = vec4f(.0, 1., 0., .0); spc = vec3f(1., .5, .5); shp = vec2f(.4, .3); wav = 2.; }
    default { col = mix(vec3f(.10, .22, .12), vec3f(.16, .28, .14), s1); pr = vec4f(.0, .9, .03, .0); spc = vec3f(.3, 1., .9); shp = vec2f(.6, .5); }
  }
  pr.x = step(hs(s1 * 91.7 + s2 * 37.1 + i.b.x), pr.x);
  let k = (i.c.w - .3) * 2.0 + sin(t * (.8 + s1) * fls + s2 * 40. + hA * .25) * .10 * fls;
  let wph = v * (3. + 5. * s2) + s1 * 30. + t * 1.1;
  let wv = sin(wph) * .12 * wav;
  let kq = k * 1.7; let ka = select(kq, .06, abs(kq) < .06);
  let sK = sin(ka * v); let cK = cos(ka * v);
  let c = i.a.xyz + len * (d * (sK / ka) + pe * ((1. - cK) / ka + wv * v));
  let sl = sK + wv + cos(wph) * .10 * wav * v * (3. + 5. * s2);
  let N = normalize(pe * cK - d * sl); let T0 = normalize(d * cK + pe * sl);
  let tw = (s1 - .5) * 2.4 * v + sin(t * .9 + s2 * 20.) * .25 * v;
  let S = sd * cos(tw) + N * sin(tw); let N2 = N * cos(tw) - sd * sin(tw);
  let shape = pow(max(sin(3.14159 * pow(v, shp.x)), 0.), shp.y);
  let shp_ = g.res.x == 0.;
  let cd = distance(i.a.xyz, g.cam.xyz); let far = FAR * g.mis.z;
  let nearK = select(1. - ss(26., 40., cd), 0., shp_);
  let farK = select((1. - ss(far * .8, far, cd)) * ss(.6, 2.2, distance(c, g.cam.xyz)) * ss(len * 1.1 + .5, len * 2.2 + 1.2, distance(i.a.xyz + d * (len * .5), g.cam.xyz)), 1., shp_);
  let ruf = sin(v * 10. + s2 * 30. + t * .6) * i.b.z * select(.36, .20, FL > 0.) * u * shape2(v) * nearK;
  var Sf = S; if (flo && kr < 1.5) { Sf = normalize(cross(T0, g.cam.xyz - c) + vec3f(1e-5, 0., 0.)); }
  var p = c + Sf * (u * farK * select(select(i.b.z * .5 * shape, select(.026 + .012 * s1, .008, kr > 1.5), flo && kr < 2.5), select(max(i.b.z * .5, .09) * shape, 0., ty == 1), shp_));
  p += N2 * ruf;
  let sw = sway(i.a.xz, hA + (p.y - i.a.y), t);
  p.x += sw.x; p.z += sw.y;
  if (!shp_) {
    let q = p.xz - g.dv.xz; let ql = length(q); let rr = 1.5 + .7 * g.dv.w;
    let push = ss(rr, .1, ql) * ss(2.6, .4, abs(p.y - g.dv.y)) * ss(0., .7, hA + (p.y - i.a.y));
    p.x += q.x / max(ql, .05) * push * rr * .75; p.z += q.y / max(ql, .05) * push * rr * .75; p.y -= push * .15;
  }
  o.cp = g.vp * vec4f(p, 1.); o.wp = p; o.n = normalize(N2 + S * u * .55 - T0 * cos(v * 10. + s2 * 30. + t * .6) * u * .7 * nearK); o.uv = vec2f(u, v);
  if (flo) { pr.w = vb; if (kr < 1.5) { o.n = normalize(Sf * u * .9 + T0 * (kr * 2. - 1.) * .8 + normalize(g.cam.xyz - c) * .7); } }
  o.col = col; o.pr = pr; o.sd = vec2f(s1, s2); o.spc = spc;
  return o;
}
struct GO { @builtin(position) cp: vec4f, @location(0) uv: vec2f, @location(1) @interpolate(flat) col: vec3f };
@vertex fn vsGl(@builtin(vertex_index) vi: u32, @location(0) a: vec4f, @location(1) b: vec4f) -> GO {
  var o: GO; let q = vec2f(f32(vi & 1u), f32(vi >> 1u)) * 2. - 1.; let t = g.cam.w;
  var p = a.xyz; let sw = sway(a.xz, a.w, t); p.x += sw.x; p.z += sw.y;
  p += .1 * vec3f(sin(t * .7 + b.x * 50.), sin(t * .9 + b.x * 70.), cos(t * .8 + b.x * 90.));
  let d = length(p - g.cam.xyz);
  if (d > 120. || dot(p - g.cam.xyz, g.fwd.xyz) < -1.) { o.cp = vec4f(0., 0., 2., 1.); return o; }
  let tw = pow(.5 + .5 * sin(t * (.35 + .9 * hs(b.x)) + b.x * 100.), 4.);
  let sz = min(max(b.z, d * .0026), d * .0045);
  let w = p + (g.right.xyz * q.x + g.up.xyz * q.y) * sz;
  o.cp = g.vp * vec4f(w, 1.); o.uv = q;
 
  let lit = .3 + 1.8 * shadow1(p) * sunE(p.y).g;
  let e = b.z / sz;
  o.col = mix(pal(b.y), vec3f(.8), .8) * (.12 + tw * 1.7) * lit * e * e * exp(-SIG.g * d) * ss(.4, 1.5, d) * 1.6;
  return o;
}
@fragment fn fsGl(i: GO) -> @location(0) vec4f {
  let r = dot(i.uv, i.uv);
  return vec4f(min(i.col * exp(-r * 7.) * (1. - ss(.7, 1., r)), vec3f(10.)), 0.);
}
@fragment fn fs(i: LO, @builtin(front_facing) ff: bool) -> @location(0) vec4f {
  let dist = length(i.wp - g.cam.xyz);
  let ca = caus2(i.wp, dist);
  var n = normalize(i.n); if (!ff) { n = -n; }
  let V = normalize(g.cam.xyz - i.wp); let L = g.sun.xyz;
 
  let lt = textureSample(tD, sR, vec2f(i.uv.x * .13 + i.sd.x * 3.7, i.uv.y * .8 + i.sd.y * 5.3));
  let vv = vol(i.wp + vec3f(0., .8, 0.));
  let E = sunE(i.wp.y) * shadow1(i.wp + L * .3);
  let ndl = dot(n, L);
  var alb = i.col * (.72 + .28 * ss(0., .25, abs(i.uv.x))) * mix(.5, 1.12, i.uv.y) * (1. - .45 * ss(30., 8., dist) * ss(.6, 1., sin(i.uv.y * 40. - abs(i.uv.x) * 7. + i.sd.x * 40.))) * (.58 + .42 * ss(0., .13, abs(i.uv.x))) * (.5 + 1.0 * lt.b) * (.65 + .7 * lt.a);
  // age: old blades yellow, spot and get crusted over by white moss animals, most towards the tip
  let age = fract(i.sd.x * 17.3 + i.sd.y * 5.1); let old = ss(.45, .95, age) * i.uv.y;
  alb = mix(alb, vec3f(.17, .105, .035) * (.6 + .8 * lt.b), old * ss(.44, .60, lt.a) * .8);
  if (FL > 0.) {
    let l2 = textureSample(tD, sR, vec2f(i.uv.x * .31 + i.sd.y * 7.1, i.uv.y * 1.9 + i.sd.x * 2.3));
    alb *= 1. + .13 * sin(i.uv.x * 26. + l2.a * 16. + lt.b * 5.) * ss(9., 2.5, dist); // wrinkled lengthwise
    alb = mix(alb, vec3f(.30, .29, .245) * (.5 + .8 * l2.b), old * ss(.55, .62, l2.b) * .85);
    if (i.pr.w > 0. && i.uv.y < i.pr.w) { let q = vec2f(i.uv.x, i.uv.y / i.pr.w * 2. - 1.); if (dot(q, q) > 1.) { discard; } alb = i.col * vec3f(1.35, 1.2, .8); }
    else if (age > .4 && i.uv.y > i.pr.w + .1) { let ed = 1. - abs(i.uv.x); let tr = (l2.b - .5) * 1.4 + (lt.b - .5) * .9; if (ed < tr * age * i.uv.y || (age > .75 && l2.b < .30)) { discard; } } // torn edges, holes
  }
  let ndv = sat(dot(n, V));
  let ir = .5 + .5 * cos(TAU * (vec3f(0., .33, .67) + ndv * 1.1 + i.sd.x * .22 + i.uv.y * .5 + .55));
  alb = mix(alb, alb * .5 + ir * vec3f(.15, .13, .30), i.pr.z * (1. - ndv) * .8);
  let tr = (max(-ndl, 0.) * .85 + .15) * i.pr.y;
  let trc = alb * mix(vec3f(1.), vec3f(1.5, 1.4, .75), sat(i.pr.y) * (1. - i.pr.z));
  let aov = sat((vv.r - .5) * 6.) * mix(.4, 1., i.uv.y);
  let am = (amb(i.wp, n, vv.g) + amb(i.wp, -n, vv.g) * i.pr.y * .55 * vec3f(1.1, 1.15, .7) + side(i.wp, n, sat((vv.r - .5) * 4.)) * .6) * (.3 + .7 * aov);
  var c = E * (.06 + ca * 1.5) * (alb * max(ndl, 0.) + trc * tr) + alb * am + (alb + trc * i.pr.y * .3) * torch(i.wp, n);
  let H = normalize(V + L);
  c += E * (pow(sat(dot(n, H)), 40.) * (.45 + ir * i.pr.z * 2.) + pow(sat(dot(n, H)), 9.) * .07) + am * ir * i.pr.z * pow(1. - ndv, 3.) * 1.5;
  c += E * trc * i.pr.y * pow(sat(dot(-V, L)), 3.) * 1.2;
  // sparkle: whole-leaf glints that twinkle slowly
  let tw = pow(.5 + .5 * sin(g.cam.w * (.5 + i.sd.y * 1.4) + i.sd.x * 90.), 5.);
  let m = ss(.2, .0, abs(i.uv.y - (.35 + .45 * i.sd.y))) * (1. - i.uv.x * i.uv.x);
  let lit = .35 + E.g * 1.2;
  c += i.spc * i.pr.x * (.1 + tw) * m * lit * .6;
  return fin(fog(c, i.wp));
}
`;

// ---------------------------------------------------------------- fish + mantas
const W_ANIM = S_B + /*wgsl*/`
struct VI { @location(0) p: vec3f, @location(1) n: vec4f, @location(2) a: vec4f, @location(3) b: vec4f };
struct VO { @builtin(position) cp: vec4f, @location(0) wp: vec3f, @location(1) n: vec3f, @location(2) op: vec3f, @location(3) @interpolate(flat) sd: f32, @location(4) lt: f32, @location(5) st: f32 };
// ---- small fish (fish.js): n.w = species and whether it is fin
struct FO { @builtin(position) cp: vec4f, @location(0) wp: vec3f, @location(1) n: vec3f, @location(2) op: vec3f, @location(3) @interpolate(flat) sd: f32, @location(4) lt: f32, @location(5) @interpolate(flat) ax: f32 };
@vertex fn vsFish(i: VA) -> FO {
  var o: FO; /*ROW*/
  // school.js: where it was at time a.w, its velocity, its beat; from there it swims on
  let s = i.c.x; let dt = clamp(g.cam.w - i.a.w, 0., .3); let P = i.a.xyz + i.b.xyz * dt;
  if (distance(P.xz, g.cam.xz) > 160.) { o.cp = vec4f(0., 0., 2., 1.); return o; }
  let T = normalize(i.b.xyz + vec3f(1e-5, 0., 0.)); var S = normalize(cross(vec3f(0., 1., 0.), T)); var Up = cross(T, S);
  // the wave runs down the body and grows towards the tail; in a glide it nearly stops; the body curves into a turn
  let u = .5 - i.p.x; let am = i.b.w * (.3 + .7 * sat(i.c.z / 24.)); let ph = i.c.y + i.c.z * dt - u * 5.6; let A = .022 - .09 * u + .19 * u * u; let bn = i.c.w * .055 * i.b.w; let v = u - .38;
  let sl = (cos(ph) * 5.6 * A - sin(ph) * (.38 * u - .09)) * am / i.b.w + 2. * bn * v / i.b.w;
  var l = i.p * i.b.w; l.z += sin(ph) * A * am - bn * v * v; let ln = normalize(vec3f(i.n.x - sl * i.n.z, i.n.y, i.n.z));
  let rl = i.c.w * .1 + .14 * sin(g.cam.w * .9 + s * 60.); let S0 = S; S = S0 * cos(rl) + Up * sin(rl); Up = Up * cos(rl) - S0 * sin(rl);
  let w = P + T * l.x + Up * l.y + S * l.z;
  o.cp = g.vp * vec4f(w, 1.); o.wp = w; o.n = T * ln.x + Up * ln.y + S * ln.z; o.op = i.p; o.sd = s; o.ax = i.n.w;
  o.lt = shadow1(w);
  return o;
}
// distance to the nearest of a jittered set of points
fn spC(p: vec3f) -> f32 { let b = floor(p - .5); var o = 9.; for (var i = 0; i < 8; i++) { let c = b + vec3f(f32(i & 1), f32((i >> 1) & 1), f32(i >> 2)); let q = c + .5 + (hs3(vec3f(dot(c, vec3f(.731, 1.377, 2.113)), dot(c, vec3f(1.913, .617, 1.291)), dot(c, vec3f(1.171, 2.339, .487)))) - .5) * .7 - p; o = min(o, dot(q, q)); } return sqrt(o); }
fn bar(x: f32, c: f32, w: f32) -> f32 { return ss(w, w * .6, abs(x - c)); }
@fragment fn fsFish(i: FO) -> @location(0) vec4f {
  var n = normalize(i.n); let L = g.sun.xyz; let V = normalize(g.cam.xyz - i.wp); if (dot(n, V) < 0.) { n = -n; }
  let vv = vol(i.wp); let dist = distance(g.cam.xyz, i.wp); let kf = i32(floor(i.ax * 20.)); let k = kf / 2; let fin1 = (kf & 1) == 1;
  let x = i.op.x; let y = i.op.y; let v1 = fract(i.sd * 7.7); let tl = ss(-.32, -.37, x);
  // lv: how silver the flank is; eye: x, y, radius; fc: colour of the fins, clr: how clear they are
  var alb = vec3f(0.); var lv = .5; var eye = vec3f(.41, .012, .021); var iris = vec3f(.55, .54, .48); var fc = vec3f(.40, .42, .38); var clr = .6;
  switch k {
    case 0 { alb = mix(vec3f(.62, .65, .66), vec3f(.045, .13, .15), ss(.022, .045, y)); lv = .85 * ss(.05, .02, y); alb *= 1. - .75 * ss(.013, .008, length(vec2f((fract(x * 11.) - .5) / 11., y - .022))) * step(-.2, x) * step(x, .28); eye = vec3f(.425, .005, .02); }                                  // sardine: blue-green back, mirror flank, a row of dots
    case 1 { alb = mix(vec3f(.50, .56, .62), vec3f(.055, .20, .36), ss(-.055, .0, y)); alb = mix(alb, vec3f(.62, .48, .07), bar(y, .045 - .03 * x, .022) * ss(.42, .34, x)); lv = .45 * ss(.03, -.03, y); eye = vec3f(.42, .012, .02); fc = mix(vec3f(.42, .47, .50), vec3f(.02, .025, .035), tl * ss(.10, .14, abs(y))); clr = mix(.6, .1, tl); } // fusilier: blue with a yellow stripe, black tail tips
    case 2 { alb = mix(vec3f(.60, .56, .50), vec3f(.62, .43, .06), ss(-.075, -.045, y)); let q = (y - .005 - .10 * x * x) / .042; let st = step(-1.5, q) * step(q, 2.5) * step(-.28, x); let e = abs(fract(q) - .5); alb = mix(alb, vec3f(.13, .12, .09), ss(.34, .29, e) * st); alb = mix(alb, vec3f(.40, .55, .66), ss(.25, .19, e) * st); lv = .18; eye = vec3f(.385, .045, .034); iris = vec3f(.60, .50, .22); fc = vec3f(.64, .46, .05); clr = .2; } // bluestripe snapper
    case 3 { alb = mix(vec3f(.56, .60, .58), vec3f(.52, .48, .12), ss(.08, .17, y)); var b = 0.; for (var j = 0; j < 5; j++) { let c = .255 - f32(j) * .128; b = max(b, bar(x + y * .05, c, .031 - f32(j) * .002)); } alb = mix(alb, vec3f(.022, .024, .03), b * ss(-.21, -.14, y)); lv = .3 * (1. - b); eye = vec3f(.40, .035, .027); fc = vec3f(.17, .18, .17); clr = .45; } // sergeant major: five bars
    case 4 { alb = vec3f(.028, .10, .42); let p0 = ss(-.03, .02, y - .055 + .25 * max(x - .18, 0.)) * step(-.40, x) * step(x, .42); let p1 = ss(.12, .10, length(vec2f((x - .02) * .75, y - .005))); let hook = bar(y + .16 * (x + .25), -.03, .05) * ss(.10, .0, x); alb = mix(alb, vec3f(.012, .013, .022), max(p0, hook) * (1. - p1)); alb = mix(alb, vec3f(.60, .46, .04), ss(.05, .03, abs(y)) * ss(-.27, -.33, x)); lv = .04; eye = vec3f(.405, .035, .02); iris = vec3f(.03, .03, .05);
      fc = mix(mix(vec3f(.03, .10, .40), vec3f(.012, .013, .022), ss(.045, .06, abs(y) - .17)), mix(vec3f(.62, .47, .04), vec3f(.012, .013, .022), ss(.105, .12, abs(y))), tl); clr = .08; }                        // blue tang: black palette mark, yellow tail
    case 5 { let e = x * .55 + y; alb = mix(vec3f(.66, .68, .66), vec3f(.62, .40, .035), ss(.17, .20, y + .10 * x)); alb = mix(alb, vec3f(.10, .075, .035), ss(.225, .265, x + .12 * abs(y))); lv = .12; eye = vec3f(.395, .02, .021); iris = vec3f(.14, .11, .06); fc = mix(mix(vec3f(.62, .42, .05), vec3f(.60, .44, .10), e), vec3f(.70, .71, .69), tl); clr = .12; } // pyramid butterflyfish: white flank, yellow back, dark mask
    case 6 { alb = mix(vec3f(.60, .63, .62), vec3f(.07, .15, .16), ss(.035, .10, y)); alb *= 1. - .8 * ss(.02, .012, length(vec2f(x - .245, (y - .035) * .8))); lv = .8 * ss(.10, .03, y); eye = vec3f(.405, .018, .027); fc = mix(vec3f(.36, .38, .28), vec3f(.45, .40, .10), tl); clr = .4; alb = mix(alb, vec3f(.33, .35, .33), bar(y, 0., .010) * ss(-.12, -.2, x)); }  // jack
    default { alb = mix(vec3f(.60, .30, .25), vec3f(.52, .075, .045), ss(-.13, .03, y)); alb = mix(alb, vec3f(.10, .015, .015), bar(x + .35 * y * y, .245, .02) * ss(-.09, -.05, y)); lv = .22; eye = vec3f(.385, .035, .052); iris = vec3f(.40, .06, .04); fc = mix(vec3f(.58, .11, .07), vec3f(.75, .68, .64), max(ss(.215, .25, y), max(ss(-.21, -.25, y), tl * ss(.13, .16, abs(y))))); clr = .25; }  // soldierfish: red, big night eyes
  }
  alb *= .88 + .24 * v1;
  let E = sunE(i.wp.y) * i.lt; var c = vec3f(0.); let tc = torch(i.wp, n);
  if (fin1) { // thin webs on bony rays: the light behind them comes through
    let rt = select(sin((x + abs(y) * .5) * 260.), sin(atan2(y, -(x + .24)) * 62.), x < -.30); let ry = 1. - .30 * ss(.2, .9, rt) * ss(9., 2., dist);
    let thr = sat(-dot(n, L)) * .75 + .35 * pow(sat(dot(-V, L)), 3.);
    c = fc * ry * (E * (.2 + .55 * abs(dot(n, L)) + thr) + amb(i.wp, n, vv.g) * 1.3 + tc);
    c = mix(c, amb(i.wp, -V, vv.g) * 1.15 + E * .04, clr * (.55 + .2 * ry));
  } else {
    var gl = 1.; let near = ss(7., 1.5, dist);
    if (HIQ && near > 0.) { // scales in offset rows, gill cover, mouth
      let q = vec2f(x * 62., y * 74.); let r = floor(q.y); let c0 = vec2f(q.x + .5 * (r - 2. * floor(r * .5)), q.y); let f = fract(c0) - vec2f(.5); let id = floor(c0); let body = ss(.29, .26, x + .4 * y * y);
      let sc = ss(.30, .56, length(f + vec2f(.25, 0.))); alb *= 1. - .30 * sc * near * body; gl = 1. + (hs(id.x * .37 + id.y * 1.71) - .5) * .4 * near * body; n = normalize(n + (vec3f(hs(id.x * 1.3 + id.y * .7), hs(id.x * .9 + id.y * 2.1), hs(id.y * 1.7 - id.x)) - .5) * .09 * near * body);
      alb *= 1. - .55 * near * ss(.010, .003, abs(length(vec2f((x - .36) * 1.0, (y + .005) * .62)) - .085)) * step(x, .335) * ss(.13, .08, abs(y)); alb *= 1. - .6 * near * ss(.006, .002, abs(y - eye.y + .034 - (.5 - x) * .10)) * step(.445, x);
    }
    let er = distance(vec2f(x, y), eye.xy) / eye.z * ss(-.005, .005, abs(i.op.z)); let em = ss(1.06, .94, er);
    alb = mix(alb, mix(iris, vec3f(.006), ss(.60, .50, er)), em); lv *= 1. - em;
    c = alb * (E * (.22 + .78 * sat(dot(n, L))) + amb(i.wp, n, vv.g) * 1.3 + tc);
    // silver: the flank is a mirror for the water around, and flashes as it turns through the sun
    let R = reflect(-V, n); let fr = pow(1. - sat(dot(n, V)), 3.); let H = normalize(V + L);
    c = mix(c, (amb(i.wp, R, vv.g) * 1.7 + E * .10) * (.35 + alb) * gl, lv * .62);
    c += E * (pow(sat(dot(n, H)), 22.) * (.25 + 3.2 * lv) * gl + pow(sat(dot(n, H)), 160.) * em * 6.) + tc * lv * pow(sat(dot(n, V)), 10.) * 1.3 + amb(i.wp, vec3f(0., 1., 0.), vv.g) * fr * .3;
  }
  return fin(fog(c, i.wp));
}
// where a larger animal is and how it lies (fauna.js): instance a = position + tail phase, b = yaw, pitch, roll, length,
// c = seed, kind, stroke strength. Frame: left, up, ahead
struct VA { @location(0) p: vec3f, @location(1) n: vec4f, @location(2) a: vec4f, @location(3) b: vec4f, @location(4) c: vec4f };
fn animF(r: vec3f) -> mat3x3f {
  let T = vec3f(sin(r.x) * cos(r.y), sin(r.y), -cos(r.x) * cos(r.y)); let S = normalize(cross(vec3f(0., 1., 0.), T)); let U = cross(T, S);
  return mat3x3f(S * cos(r.z) + U * sin(r.z), U * cos(r.z) - S * sin(r.z), T);
}
@vertex fn vsManta(i: VA) -> VO {
  var o: VO;
  let t = i.a.w; let sz = i.b.w; let P = i.a.xyz; let F = animF(i.b.xyz); let S = F[0]; let Up = F[1]; let T = F[2];
  let u = i.n.w; let au = abs(u);
  let fp = t - au * 1.2;
  let am = i.c.z; let amp = .36 * pow(au, 1.6) * am;
  var l = i.p;
  l.y += amp * sin(fp) - .1 * sin(t);
  let tail = ss(-.5, -1.9, l.z) * step(au, .001);
  l.x += tail * sin(t * .5 + l.z * 2.) * .12;
  let sl = am * (.576 * pow(au, .6) * sin(fp) - .43 * pow(au, 1.6) * cos(fp)) * sign(u);
  let ln = normalize(vec3f(i.n.x - sl * i.n.y, i.n.y + sl * i.n.x, i.n.z));
  let w = P + (S * l.x + Up * l.y + T * l.z) * sz;
  o.cp = g.vp * vec4f(w, 1.); o.wp = w; o.n = S * ln.x + Up * ln.y + T * ln.z; o.op = i.p; o.sd = i.c.x;
  o.lt = 1.;
  return o;
}
@fragment fn fsManta(i: VO) -> @location(0) vec4f {
  let dist = length(i.wp - g.cam.xyz);
  let ca = caus(i.wp, dist);
  let tx = textureSample(tD, sR, i.op.xz * .9 + i.sd);
  let n = normalize(i.n + (vec3f(tx.r, 0., tx.g) - vec3f(.5, 0., .5)) * .14); let L = g.sun.xyz; let V = normalize(g.cam.xyz - i.wp);
  let vv = vol(i.wp);
  let top = ss(-.2, .25, normalize(i.n).y);
  let au = abs(i.op.x);
  let gill = ss(.25, .0, abs(au - .13) * 8.) * ss(.04, .12, i.op.z) * ss(.34, .26, i.op.z) * ss(.2, .8, sin(i.op.z * 110.));
  var belly = vec3f(.13, .17, .21) * (.6 + .6 * tx.b) * (1. - .7 * gill);
  belly = mix(belly, vec3f(.05, .08, .11), sat(ss(.45, .9, au + tx.a * .35) + ss(-.1, -.4, i.op.z + tx.b * .2) * .7));
  var back = vec3f(.04, .065, .10) + vec3f(.10, .16, .2) * ss(.5, .75, tx.a);
  back = mix(back, vec3f(.36, .46, .52), ss(.25, .0, abs(au - .26) * 3.5 + abs(i.op.z - .12) * 5.) * .8);
  belly = mix(belly * 2.1, vec3f(.03, .035, .04), ss(.60, .66, textureSample(tD, sR, i.op.xz * 1.7 + i.sd * 3.).b) * ss(.5, .2, au) * ss(-.42, -.2, i.op.z) * .9); // every manta has its own spots underneath
  let nr = ss(12., 3., dist) * select(0., 1., HIQ); back = mix(back, back * 1.6 + .05, scars(i.op.xz * 3.4, i.sd, .22) * nr); back *= 1. + (textureSample(tD, sR, i.op.xz * 11.).b - .5) * .4 * nr;
  var alb = mix(belly, back, top);
  let eq = vec3f(abs(i.op.x), i.op.yz) - vec3f(.172, .0, .455); let el = length(eq) / .017; let em = ss(1., .8, el); alb = mix(alb * (1. - .4 * ss(1.8, 1.1, el)), mix(vec3f(.12, .10, .06), vec3f(.004), ss(.62, .5, el)), em);
  let E = sunE(i.wp.y) * shadow4(i.wp + n * .3);
  let ndv = sat(dot(n, V));
  let ir = .5 + .5 * cos(TAU * (vec3f(0., .33, .67) + ndv * 1.1 + tx.a * 1.5 + .55));
  let fillN = vec3f(n.x, abs(n.y) * .55 + .25, n.z);
  var c = alb * (E * sat(dot(n, L)) * (.3 + ca) + amb(i.wp, fillN, vv.g) * 1.1 + side(i.wp, n, 1.) * .8 + torch(i.wp, n) + village(i.wp, n));
  c += ir * vec3f(.35, .16, .6) * (.03 + .08 * tx.b) * (.4 + E.g * .2 * ca.g) * (1. - top * .3);
  c += E * pow(sat(dot(n, normalize(V + L))), 30.) * .5 * (.3 + ca) + E * pow(sat(dot(n, normalize(V + L))), 220.) * em * 5.;
  c += alb * E * sat(-dot(n, L)) * .8 * ss(.55, .95, au); // thin wing tips let light through
  let sky = amb(i.wp, vec3f(0., 1., 0.), vv.g);
  c += alb * sky * ca * .45 * (1. - top) + sky * pow(1. - ndv, 3.) * .35;
  return fin(fog(c, i.wp));
}
@vertex fn vsSwim(i: VA) -> VO {
  var o: VO;
  let s = i.c.x; let k = i.c.y; let len = i.b.w; let P = i.a.xyz; let F = animF(i.b.xyz); let S = F[0]; let Up = F[1]; let T = F[2];
  let au = sat(i.p.z + .5); let ax = abs(i.p.x);
  var l = i.p; var nn = i.n.xyz;
  let ph = i.a.w; let tail = pow(1. - au, 1.7) * i.c.z;
  if (k < 2.5 || (k > 4.5 && k < 5.5) || (k > 14.5 && k < 17.5)) { let v = au - .55; l.x -= i.c.w * .2 * v * v; } // the spine curves into a turn
  if (k < .5) { l.x += sin(ph - au * 5.) * (tail * .15 + .012); }                            // sharks sweep the tail side to side
  else if (k < 2.5) {                                                                       // dolphins and whales beat it up and down
    l.y += sin(ph - au * 4.) * (tail * .13 + .008);
    l.y += sin(ph * .5) * max(ax - .11, 0.) * .3 * step(1.5, k);
  } else if (k > 14.5) {                                                                    // more.js
    if (k < 15.5) { l.y += sin(ph - au * 4.) * (tail * .14 + .007); }                       // orca
    else if (k < 17.5) { l.x += sin(ph - au * 5.) * (tail * .15 + .01); if (k > 16.5) { l.x += sin(ph * .31) * pow(max(l.z - .08, 0.), 1.4) * .22; } } // whale shark; hammerhead, its head sweeping
    else if (k < 18.5) { let e = ax / .27; l.y += (sin(ph * 1.5 - l.z * 8.) * .075 + .02) * e * e * i.c.z - .012 * e * e * i.c.w; let q = max(-.02 - l.z, 0.); l.x += sin(ph * .6 + q * 5.) * q * (.06 + .2 * i.c.z); l.y += sin(ph * .8) * q * .08 * i.c.z; } // stingray: a wave runs along the edge of the disc
    else if (k < 19.5) { l.x += sin(ph - au * 4.) * tail * .1 * i.c.z; l.y += sin(ph * .7 + l.z * 5.) * max(ax - .12, 0.) * .4; l.y -= max(l.z - .36, 0.) * step(l.y, -.03) * (.12 + .12 * sin(ph * .5)); } // grouper
    else if (k > 20.5 && k < 21.5) { let q = max(au - .8, 0.); l.x += sin(ph + au * 5.) * au * au * .06; l.y += cos(ph * .7 + au * 4.) * au * au * .05 - q * q * 2.4; } // garden eel, upright: it leans and hooks its head over into the current
    else if (k < 21.5) { l.x += sin(ph * 2.2 - au * 4.) * (tail * .2 + .012); l.y += sin(ph * 2.6) * max(ax - .09, 0.) * .5; } // clownfish
    else { let q = i.n.w * i.n.w; let u = ph + l.x * 5. + l.z * 3.; l.x += (sin(u) * .09 + .03 * sin(u * 2.3 + l.z * 30.)) * q; l.z += (cos(u * .8 + 1.) * .07 + .03 * sin(u * 1.9 + l.x * 30.)) * q; l.y -= abs(sin(u)) * .02 * q; } // anemone
  } else if (k > 13.5) { let q = max(-.02 - l.z, 0.); let w = q * q * .9; l.x += sin(ph * 1.1 + q * 9.) * w * .32; l.y += cos(ph * .8 + q * 7.) * w * .26; l.y += sin(ph * 2. - l.z * 20.) * .02 * ss(.05, .1, ax) * step(.28, l.z); } // giant squid: arms and tentacles trail and curl
  else if (k > 12.5) { l.x += sin(ph * 2. - au * 3.) * tail * .12; let lu = ss(.12, .3, l.y) * step(.1, l.z); l.x += lu * sin(ph * .7) * .03; l.y += lu * sin(ph * .9 + 1.) * .02; } // anglerfish: the lure sways
  else if (k > 11.5) { l.x += sin(ph * 1.3 - l.z * 13.) * .030 * (1.15 - au); l.y += sin(ph * .4 - l.z * 5.) * .022 * (1. - au); } // oarfish: long slow waves
  else if (k > 10.5) { l.y += sin(ph - au * 4.) * (tail * .13 + .006); }                    // sperm whale
  else if (k > 9.5) { l.x += sin(ph * 3. - au * 5.) * (tail * .2 + .01); }                // cave fish
  else if (k > 8.5) {                                                                       // crabs: legs step in turn
    let g1 = ss(.17, .44, ax) * step(l.z, .2); let q = ph + step(0., l.x) * 3.1 + floor((l.z + .3) * 9.) * 2.2; l.y += max(sin(q), 0.) * .09 * g1 * i.c.z; l.x += cos(q) * .05 * g1 * i.c.z; l.y += step(.2, l.z) * sin(ph * .3 + s * 9.) * .012;
  } else if (k > 7.5) {                                                                     // moray: sways out of its den, head level, mouth working
    l.x += sin(ph * .8 - au * 5.5) * .035 * ss(.3, .8, au); l.y -= pow(max(au - .52, 0.), 2.) * .85; let jw = step(.4, i.p.z) * step(i.p.y, -.004); l.y -= jw * (i.p.z - .4) * (.25 + .22 * sin(ph * 1.4)); l.y += (1. - jw) * step(.4, i.p.z) * (i.p.z - .4) * .1;
  } else if (k > 6.5) {                                                                     // octopus: arms trail when it jets, spread over the ground when it sits
    let sp = i.c.w; let z0 = .02; let sl = max(z0 - l.z, 0.);
    if (sl > 0.) {
      let ac = (floor(atan2(l.y, l.x) / .7854) + .5) * .7854; let D = vec2f(cos(ac), sin(ac)); let Q = vec2f(-D.y, D.x); let rr = dot(l.xy, D) - .062; var la = dot(l.xy, Q); let id = ac * 1.7;
      let wv = sin(sl * 11. - ph * 1.1 + id) * sl * .34 + sin(sl * 19. + id * 3.) * sl * sl * .5; let pul = 1. + .5 * sin(ph * 1.4 - sl * 3.) * sl;
      let sw = vec3f(l.xy * (1. + sl * .9 * pul) + Q * sin(sl * 8. - ph + id) * sl * .10, l.z);
      let o1 = .062 + sl * .94; let dn = .105 * ss(0., .13, sl); let si = vec3f(D * (o1 + rr * (1. - ss(0., .12, sl))) + Q * (la + wv), z0 - dn + rr * ss(0., .12, sl) + .03 * max(sin(sl * 9. + id * 5. + ph * .5), 0.) * ss(.1, .3, sl));
      l = mix(sw, si, sp); let N = vec3f(D * dot(i.n.xy, D), 0.); let nl = Q * dot(i.n.xy, Q); let bend = ss(0., .12, sl) * sp; nn = normalize(mix(i.n.xyz, vec3f(nl - D * i.n.z, dot(i.n.xy, D)), bend));
    } else { let h = max(l.z - .1, 0.); let br = 1. + .05 * sin(ph * 1.3) * ss(.1, .3, l.z); l = vec3f(l.xy * br, l.z); let q = -1.05 * sp * ss(.02, .16, l.z); let c = cos(q); let s1 = sin(q); let v = l.yz - vec2f(0., .06); l = vec3f(l.x, vec2f(v.x * c + v.y * s1, v.y * c - v.x * s1) + vec2f(0., .06)); nn = vec3f(nn.x, nn.y * c + nn.z * s1, nn.z * c - nn.y * s1); }
  } else if (k > 5.5) {                                                                     // squid: a ripple runs along the fins, arms sway
    l.y += sin(ph * 2.2 - l.z * 26.) * .035 * ss(.09, .19, ax) * step(-.05, l.z); let q = max(-.16 - l.z, 0.); l.x += sin(ph * .7 + q * 7.) * q * .16; l.y += cos(ph * .5 + q * 6.) * q * .13;
  } else if (k > 4.5) {                                                                     // seals: hind flippers sweep, the back bends with them
    l.x += sin(ph - au * 4.) * (tail * .17 + .008); l.y += sin(ph * .5) * max(ax - .13, 0.) * .35;
  } else {                                                                                  // turtles row with the front flippers
    let f = max(ax - .28, 0.); let fr = step(0., l.z + .05); let q = ph;
    l.y += (sin(q) * 1.1 * fr + sin(q + 2.) * .25 * (1. - fr)) * f; l.z += cos(q) * .45 * f * fr; l.y += sin(q) * -.012;
  }
  l *= len;
  let w = P + S * l.x + Up * l.y + T * l.z;
  o.cp = g.vp * vec4f(w, 1.); o.wp = w; o.n = S * nn.x + Up * nn.y + T * nn.z; o.op = i.p; o.sd = k + fract(s) * .5; o.st = select(i.c.w, i.n.w, k > 21.5);
  o.lt = shadow1(w);
  return o;
}
var<private> eyq: vec3f; // where on the eye: -1..1 across it, and how far out
fn spot(p: vec3f, c: vec3f, r: f32) -> f32 { let q = (vec3f(abs(p.x), p.yz) - c) / r; eyq = vec3f(q.zy, length(q)); return ss(1., .8, eyq.z); }
fn spot0(p: vec3f, c: vec3f, r: f32) -> f32 { return length(vec3f(abs(p.x), p.yz) - c) / r; }
// old wounds: short pale strokes, some in rows of three or four (teeth), scattered over the skin
fn scars(q: vec2f, sd: f32, many: f32) -> f32 {
  var o = 0.; for (var l = 0; l < 2; l++) { let s = q * (1. + f32(l) * .7) + f32(l) * 3.7 + sd * 5.; let id = floor(s); let h = hs3(vec3f(id.x * .73 + id.y * 1.91 + sd, id.y * .57 - id.x * 1.33, id.x * 2.1 + f32(l))); if (h.z > many) { continue; }
    let a = h.x * TAU; let f = fract(s) - .5; let u = vec2f(f.x * cos(a) + f.y * sin(a), f.y * cos(a) - f.x * sin(a)); let rk = step(.55, h.y); let y = u.y + u.x * u.x * (h.y - .5) * 1.5; let yy = select(y, (fract(y * 14.) - .5) / 14., rk > .5 && abs(y) < .14);
    o = max(o, ss(.012, .003, abs(yy)) * ss(.38, .15, abs(u.x)) * (.5 + .5 * h.y)); }
  return o;
}
@fragment fn fsSwim(i: VO) -> @location(0) vec4f {
  eyq = vec3f(0., 0., 9.); let k = floor(i.sd); let p = i.op; let dist = length(i.wp - g.cam.xyz);
  let a = textureSample(tD, sR, p.zy * 1.7 + i.sd); let b = textureSample(tD, sR, p.zx * vec2f(5., 5.) + i.sd * 3.); let ca = caus(i.wp, dist); let cell = textureSample(tD, sR, p.xz * 9.).b;
  let r1 = textureSample(tD, sR, select(p.zx * 3.2 + p.y, vec2f(p.z * 2.6, p.y * 3. + abs(p.x) * 2.), k > 7.5) + i.sd).b;
  let girth = atan2(p.y, abs(p.x) + 1e-4); let sl1 = textureSample(tD, sR, vec2f(p.z * 7., girth * 1.1) + i.sd).b; let sl2 = textureSample(tD, sR, vec2f(p.z * 6., girth * 6.) + i.sd).b;
  let n = normalize(i.n + (vec3f(b.r, b.g, b.r) - .5) * select(.12, .35, k > 1.5)); let L = g.sun.xyz; let V = normalize(g.cam.xyz - i.wp);
  let vv = vol(i.wp); let m = (a.a - .5) * .05;
  var alb: vec3f; var gl = .35; var pw = 40.; var eye = 0.; var iris = vec3f(.10, .075, .045); var slit = 0.; var finn = 0.; var scr = 0.; let near = ss(9., 2., dist) * select(0., 1., HIQ); let nup = normalize(i.n).y; let dz = select(vec3f(26.), vec3f(95.), k > 5.5 && k < 7.5); let pd = select(.55, spC(p * select(dz, vec3f(34., 34., 30.), k > 7.5 && k < 8.5)), near > 0. || (k > 7.5 && k < 8.5));
  if (k < .5) {                                      // reef shark: grey-bronze back, white belly, dark fin tips, gill slits
    alb = mix(vec3f(.62, .63, .61), vec3f(.20, .215, .22) * (.8 + .4 * b.b), ss(-.035, .02, p.y + m + ss(.0, .3, nup) * .16));
    finn = max(ss(.11, .19, p.y), max(ss(.10, .2, abs(p.x)), ss(.46, .56, -p.z))); scr = .10; iris = vec3f(.34, .33, .22); slit = 1.;
    alb = mix(alb, vec3f(.045), ss(.165, .2, p.y) * .9 + ss(.2, .24, abs(p.x)) * .8 + ss(.52, .56, -p.z) * .7);
    let gs = abs(fract((p.z - .2) * 40.) - .5); alb *= 1. - .75 * ss(.16, .06, gs) * step(.2, p.z) * step(p.z, .325) * ss(.05, .035, abs(p.y - .005)) * step(.045, abs(p.x));
    eye = spot(p, vec3f(.048, .02, .405), .0095);
  } else if (k < 1.5) {                              // dolphin: dark cape, grey flank, pale belly
    alb = mix(vec3f(.56, .57, .58), vec3f(.26, .285, .32), ss(-.05, -.005, p.y + m * .6 + ss(.0, .3, nup) * .16));
    finn = max(ss(.11, .17, p.y), max(ss(.10, .16, abs(p.x)), ss(.44, .52, -p.z))) * .8; scr = .34;
    alb = mix(alb, vec3f(.105, .12, .145), ss(.025, .06, p.y + .05 * p.z + m * .4));
    alb *= 1. - .5 * ss(.006, .002, abs(p.y + .013)) * step(.36, p.z);
    eye = spot(p, vec3f(.058, .0, .345), .008); gl = .6; pw = 60.;
  } else if (k < 2.5) {                              // humpback: near-black back, pleated pale throat, white flippers, barnacles
    let bel = ss(.0, -.05, p.y + m * 1.6);
    alb = mix(vec3f(.045, .05, .055) * (.7 + .6 * b.b), vec3f(.36, .36, .35), bel * .85);
    alb = mix(alb, vec3f(.50, .51, .50) * (.7 + .5 * b.b), ss(.13, .17, abs(p.x) + m * .4) * ss(.09, .0, p.y));
    alb *= 1. - .6 * bel * ss(.0, .4, sin(p.x * 330.)) * step(-.02, p.z) * step(abs(p.x), .11);
    alb = mix(alb, vec3f(.42, .41, .36), ss(.70, .78, b.a) * ss(.2, .34, p.z) * .8);
    eye = spot(p, vec3f(.103, -.03, .30), .006); gl = .3; scr = .4; finn = ss(.13, .3, abs(p.x)) * .3;
    let bc = spC(p * 46.); alb = mix(alb, vec3f(.46, .44, .38) * (.5 + .8 * ss(.10, .22, bc)), ss(.36, .28, bc) * ss(.55, .68, a.b * .5 + b.a * .5) * max(ss(.30, .4, p.z), ss(.15, .28, abs(p.x)))); // barnacles in clusters on the chin and flippers
  } else if (k > 14.5) {
    if (k < 15.5) {                                  // orca: black, white below with a lobe up the flank, the patch behind the eye, a grey saddle
      let y = p.y + m * .12; let w1 = ss(.004, -.004, y + .058 + .035 * ss(.1, .24, p.z) * ss(.47, .36, p.z) - .06 * ss(.05, -.10, p.z) * ss(-.24, -.14, p.z)); let w2 = ss(1.06, .94, length(vec2f((p.z - .315) + .45 * (p.y - .04), (p.y - .04) * 2.5) / .05)) * step(.02, abs(p.x));
      alb = mix(vec3f(.020, .022, .026) * (.8 + .4 * b.b), vec3f(.66, .67, .66), max(w1 * ss(-.42, -.3, p.z) * ss(.125, .105, abs(p.x)), w2)); alb = mix(alb, vec3f(.66), ss(.0, -.004, p.y + .002) * step(p.z, -.42) * .8); alb = mix(alb, vec3f(.23, .24, .25), ss(.074, .10, y - .1 * abs(p.z + .06)) * ss(-.17, -.11, p.z) * ss(.03, -.03, p.z) * ss(.125, .11, p.y));
      alb *= 1. - .5 * ss(.004, .001, abs(p.y + .024 - .07 * (p.z - .44))) * step(.385, p.z); finn = max(ss(.14, .24, p.y), ss(.13, .2, abs(p.x))) * .25; eye = spot(p, vec3f(.071, .012, .372), .006); gl = .8; pw = 60.; scr = .16;
    } else if (k < 16.5) {                           // whale shark: slate blue, rows of pale spots between pale bars, every one its own pattern
      let hd = ss(.12, .32, p.z); let onf = step(.115, abs(p.x)) + step(.105, p.y) + step(p.z, -.40) > .5; let c = vec2f(p.z * mix(22., 38., hd), select(girth * mix(2.7, 4.2, hd), (p.y + abs(p.x)) * 24., onf)); let ce = floor(c); let h = hs3(vec3f(ce * .731 + i.sd * 3., ce.x * 1.7)); let f = fract(c) - .5 + (h.xy - .5) * .34; let dt = ss(.30, .20, length(f) / (.75 + .4 * h.z));
      let bar = ss(.09, .03, abs(fract(p.z * 11.5 + .25) - .5)) * (1. - hd) * step(abs(p.x), .115) * .55; let up = max(ss(-.055, .0, p.y + m + ss(.0, .3, nup) * .03), ss(.11, .13, abs(p.x)) * ss(-.1, .2, nup));
      alb = mix(vec3f(.56, .58, .58), mix(vec3f(.085, .115, .14) * (.8 + .4 * b.b), vec3f(.50, .54, .54), max(dt * .85, bar)), up);
      let gs = abs(fract((p.z - .2) * 34.) - .5); alb *= 1. - .6 * ss(.14, .05, gs) * step(.2, p.z) * step(p.z, .347) * ss(.045, .03, abs(p.y + .005)) * step(.06, abs(p.x)); alb = mix(alb, vec3f(.03, .035, .04), ss(1.05, .9, length((p - vec3f(0., .002, .5)) / vec3f(.088, .015, .06)))); finn = ss(.12, .2, max(p.y, abs(p.x))) * .4; eye = spot(p, vec3f(.099, -.002, .432), .0055); gl = .35;
    } else if (k < 17.5) {                           // great hammerhead: olive grey, white below
      alb = mix(vec3f(.60, .61, .58), vec3f(.20, .205, .185) * (.8 + .4 * b.b), max(ss(-.03, .02, p.y + m + ss(.0, .3, nup) * .14), ss(.09, .11, abs(p.x)) * ss(-.1, .2, nup))); finn = max(ss(.12, .22, p.y), max(ss(.1, .2, abs(p.x)) * step(p.z, .3), ss(.46, .56, -p.z))); alb = mix(alb, vec3f(.07), ss(.225, .27, p.y) * .7);
      let gs = abs(fract((p.z - .16) * 42.) - .5); alb *= 1. - .7 * ss(.16, .06, gs) * step(.16, p.z) * step(p.z, .279) * ss(.045, .03, abs(p.y - .005)) * step(.04, abs(p.x)); iris = vec3f(.42, .38, .20); slit = 1.; scr = .14; eye = spot(p, vec3f(.179, .008, .422), .0095);
    } else if (k < 18.5) {                           // stingray: sand brown with small blue spots; under the sand all but the eyes and the spiracles is sand
      let pk = spC(vec3f(p.x, 0., p.z) * 30.); alb = mix(vec3f(.58, .54, .46), mix(vec3f(.26, .20, .115), vec3f(.40, .32, .20), a.a * .6 + b.b * .4), ss(-.2, .2, nup)); alb = mix(alb, vec3f(.10, .24, .42), ss(.24, .15, pk) * ss(.1, .3, nup) * step(-.02, p.z) * .85); alb *= .85 + .3 * b.g;
      let ey = distance(vec3f(abs(p.x), p.yz), vec3f(.042, .052, .336)); let cv = i.st * 1.5 * ss(.022, .040, ey) + (b.b - .5) * .5; alb = mix(alb, vec3f(.50, .44, .33) * (.72 + .5 * cell), ss(.45, .62, cv) * step(.02, i.st)); alb = mix(alb, vec3f(.03), ss(.012, .006, distance(vec3f(abs(p.x), p.yz), vec3f(.047, .042, .296))));
      finn = ss(.17, .27, abs(p.x)) * .7 * (1. - i.st); iris = vec3f(.42, .34, .14); slit = 2.; eye = spot(p, vec3f(.053, .058, .342), .0125); gl = .3 * (1. - .8 * i.st);
    } else if (k < 19.5) {                           // giant grouper: old olive brown, paler blotches, worn fins
      let bl = ss(.42, .66, r1 * .65 + a.a * .35); alb = mix(vec3f(.10, .085, .05), vec3f(.30, .26, .16), bl) * (.7 + .5 * b.b); alb = mix(alb, vec3f(.36, .33, .25), ss(-.05, -.15, p.y) * .45); alb = mix(alb, vec3f(.045, .035, .022), ss(.55, .75, sl1) * .6); alb *= .75; let sc = spC(vec3f(p.x * .6, p.y, p.z) * 58.); alb *= 1. - .3 * near * ss(.32, .5, sc) * step(p.z, .28);
      let fn1 = max(max(ss(.175, .20, p.y), ss(.17, .20, -p.y)), max(ss(.13, .16, abs(p.x)), ss(.36, .42, -p.z))); alb = mix(alb, vec3f(.07, .06, .04) * (.7 + .6 * sin(p.z * 260.) * near), fn1 * .7); finn = fn1 * .45; let gc = abs(length(vec2f(p.z - .33, p.y * .8)) - .145); alb *= 1. - .45 * ss(.008, .001, gc) * step(p.z, .24) * step(abs(p.y), .12); iris = vec3f(.36, .24, .08); eye = spot(p, vec3f(.090, .056, .328), .0145); gl = .4; scr = .2;
    } else if (k > 20.5 && k < 21.5) {                           // spotted garden eel: ivory, peppered, two dark marks
      let sp = ss(.36, .22, spC(vec3f(p.x * 1.2, p.y * 1.2, p.z) * 72.)); alb = mix(vec3f(.60, .57, .47), vec3f(.055, .045, .04), max(sp * .9, max(ss(.022, .014, abs(p.z - .34)), ss(.02, .012, abs(p.z - .12))) * .85)); iris = vec3f(.5); eye = spot(p, vec3f(.0092, .002, .474), .0065); gl = .5; finn = .3;
    } else if (k < 21.5) {                           // clownfish: orange, three white bands with dark edges
      let q = p.z + p.y * p.y * 1.5; let e1 = abs(q - .235 - .02 * cos(p.y * 9.)) - .034; let e2 = abs(q - .01 - .05 * ss(.16, .0, abs(p.y))) - .036; let e3 = abs(q + .275) - .022; let e = min(e1, min(e2, e3)) + m * .03;
      alb = mix(vec3f(.95, .25, .02), vec3f(.95, .42, .05), ss(.05, -.16, p.y)) * (.85 + .3 * b.b); let edge = max(ss(.20, .245, p.y), max(ss(.19, .235, -p.y), max(ss(.165, .19, abs(p.x)), ss(.48, .505, -p.z)))); alb = mix(alb, vec3f(.02, .015, .015), max(ss(.017, .010, e), edge)); alb = mix(alb, vec3f(.80, .82, .80), ss(.004, -.004, e) * (1. - edge)); iris = vec3f(.30, .13, .04); finn = max(ss(.12, .2, abs(p.x)), max(ss(.16, .22, abs(p.y)), ss(.34, .42, -p.z))) * .6; eye = spot(p, vec3f(.074, .028, .355), .019); gl = .7; pw = 50.;
    } else {                                         // anemone: tan to green tentacles with lilac tips on a rosy column
      let u = fract(i.sd) * 2.; let tn = mix(vec3f(.40, .30, .17), vec3f(.24, .34, .18), ss(.35, .65, u)); alb = mix(tn * (.45 + .75 * i.st), mix(vec3f(.56, .22, .50), vec3f(.60, .52, .34), step(.7, u)), ss(.80, .93, i.st)); alb = mix(alb, mix(vec3f(.42, .11, .13), vec3f(.36, .20, .36), u) * (.7 + .5 * b.b), step(i.st, .012)); finn = 1.3 * ss(.05, .5, i.st); gl = .25;
    }
  } else if (k > 13.5) {                             // giant squid: torn brick-red skin over silver, eyes like plates
    alb = mix(vec3f(.46, .10, .065), vec3f(.62, .42, .36), ss(.42, .74, a.a * .55 + cell * .45)); alb *= (.70 + .45 * b.b) * (1. - .25 * near * ss(.30, .5, pd)); eye = spot(p, vec3f(.042, .003, .052), .013); iris = vec3f(.16, .15, .12); gl = .7; pw = 40.; finn = .12;
  } else if (k > 12.5) {                             // anglerfish: near-black, loose skin, pale teeth, a lit lure
    alb = vec3f(.034, .025, .022) * (.5 + 1.1 * b.b) * (1. + .7 * near * ss(.30, .12, pd + (b.b - .5) * .4)); iris = vec3f(.05, .07, .08); alb = mix(alb, vec3f(.30, .28, .22), ss(.375, .40, p.z) * ss(.105, .085, abs(p.x)) * ss(-.10, -.075, p.y) * step(p.y, .1) * .8); eye = spot(p, vec3f(.115, .135, .235), .016); gl = .55; pw = 30.;
  } else if (k > 11.5) {                             // oarfish: silver ribbon with dark bars, coral-red fin and crest
    alb = mix(vec3f(.60, .66, .70), vec3f(.25, .30, .34), ss(.5, .72, a.a * .6 + b.b * .4) * .7); alb = mix(alb, vec3f(.62, .09, .06), max(ss(.029, .034, p.y), ss(-.035, -.045, p.y))); alb *= 1. - .22 * near * ss(.32, .5, pd); iris = vec3f(.42, .43, .40); finn = max(ss(.029, .034, p.y), ss(-.035, -.045, p.y)) * .6; eye = spot(p, vec3f(.0125, .008, .462), .011); gl = 1.3; pw = 50.;
  } else if (k > 10.5) {                             // sperm whale: slate, wrinkled behind the head, white about the jaw, old scars
    alb = vec3f(.105, .108, .115) * (.65 + .7 * b.b); alb *= 1. - .35 * ss(.2, .8, sin(p.z * 150. + b.r * 7.)) * ss(.12, -.02, p.z) * ss(-.36, -.2, p.z); alb = mix(alb, vec3f(.42, .42, .41), ss(-.070, -.082, p.y) * ss(.12, .2, p.z) * .8);
    alb = mix(alb, vec3f(.36), ss(.70, .74, a.b) * step(.18, p.z) * .5); eye = spot(p, vec3f(.076, -.045, .15), .005); gl = .4; scr = .6 * ss(-.05, .2, p.z);
  } else if (k > 9.5) {                              // blind cave fish: pale, a flush of pink through the skin, no eyes
    alb = mix(vec3f(.40, .29, .265), vec3f(.44, .38, .345), ss(-.1, .06, p.y + m)) * (.85 + .3 * b.b); alb = mix(alb, vec3f(.45, .17, .15), ss(.06, .0, abs(p.z - .26)) * ss(.09, .02, abs(p.y + .02)) * .55); alb = mix(alb, vec3f(.42, .22, .19), ss(.006, .001, abs(p.y - .005 + .01 * sin(p.z * 9.))) * step(p.z, .22) * .45); alb *= 1. - .14 * near * ss(.3, .5, pd); finn = .55; gl = .7; pw = 50.;
  } else if (k > 8.5) {                              // shore crab: olive to brick shell, pale beneath, dark claw tips
    let u = fract(i.sd) * 2.; alb = mix(mix(vec3f(.24, .22, .09), vec3f(.55, .17, .07), u), vec3f(.46, .36, .19), ss(.45, .75, cell) * .7); alb = mix(vec3f(.52, .44, .32), alb, ss(-.05, .02, p.y)); alb = mix(alb, vec3f(.05, .03, .03), ss(.38, .43, p.z)); alb *= (.7 + .6 * b.b) * (1. + near * (.55 * ss(.26, .10, pd) - .2 * ss(.4, .55, pd))); alb = mix(alb, vec3f(.30, .27, .20), ss(.60, .72, r1) * ss(.5, .9, nup) * .5); // grains on the shell, a little silt
    iris = vec3f(.02); eye = spot(p, vec3f(.055, .086, .17), .016); gl = .45;
  } else if (k > 7.5) {                              // moray: ochre skin with dark reticulation, or a plain brown one
    let u = step(.25, fract(i.sd)); alb = mix(vec3f(.30, .22, .09), mix(vec3f(.075, .05, .025), vec3f(.52, .42, .20), ss(.36, .50, pd + (r1 - .5) * .35)), u) * (.8 + .4 * b.b);
    alb = mix(alb, vec3f(.30, .10, .09), step(.41, p.z) * ss(.012, .0, abs(p.y + .013)) * .8); iris = vec3f(.52, .48, .36); alb *= 1. - .25 * ss(.03, .0, abs(p.z - .30 + p.y * .3)) * ss(.02, .0, abs(p.y)); finn = ss(.045, .06, p.y) * .5; eye = spot(p, vec3f(.028, .021, .446), .0085); gl = .6; pw = 50.;
  } else if (k > 6.5) {                              // octopus: mottled like the rock it sits on; flushes brick red when it bolts
    let u = fract(i.sd) * 2.; let cam = mix(vec3f(.24, .17, .10), vec3f(.68, .56, .38), ss(.35, .68, a.a * .6 + cell * .4)); let red = mix(vec3f(.30, .055, .03), vec3f(.55, .20, .11), cell); alb = mix(cam, red, u);
    let sk = step(p.z, -.02) * ss(.045, .02, length(p.xy)); alb = mix(alb, vec3f(.50, .40, .33), sk);
    alb *= 1. + near * (.45 * ss(.30, .12, pd) - .30 * ss(.38, .55, pd)); // warty skin, colour cells
    let ac = (floor(atan2(p.y, p.x) / .7854) + .5) * .7854; let D = vec2f(cos(ac), sin(ac)); let sl = .02 - p.z; let rr = dot(p.xy, D) - .062; let la = abs(dot(p.xy, vec2f(-D.y, D.x))); // two rows of suckers down the inside of each arm, smaller to the tip
    let pt = mix(.030, .013, sat(sl * 1.7)); let su = length(vec2f((fract(sl / pt) - .5) * pt, la - pt * .42)) / (pt * .42); let ins = ss(.004, -.006, rr) * ss(.05, .09, sl); alb = mix(alb, vec3f(.60, .47, .41), ins * ss(1.05, .9, su)); alb *= 1. - .6 * ins * ss(.45, .3, su) - .35 * ins * ss(.12, .0, abs(su - 1.05));
    finn = .22 * ss(.05, .35, sl); iris = vec3f(.42, .31, .10); slit = 2.; eye = spot(p, vec3f(.080, .068, .112), .013); gl = .45;
  } else if (k > 5.5) {                              // reef squid: clear pearl skin peppered with brown spots, a sheen over the eyes
    let sp1 = ss(.50, .72, cell); alb = mix(vec3f(.62, .56, .52), vec3f(.36, .17, .11), sp1 * ss(-.05, .05, p.y + .02) * .85); alb = mix(alb, vec3f(.35, .62, .58), ss(.045, .0, abs(p.z + .115)) * ss(.02, .06, p.y) * .7);
    alb = mix(alb, vec3f(.22, .07, .045), ss(.30, .20, pd) * near * ss(-.06, .02, p.y) * .85); finn = .5; iris = vec3f(.38, .42, .40); slit = 2.; eye = spot(p, vec3f(.080, .004, -.115), .019); gl = 1.; pw = 70.;
  } else if (k > 4.5) {                              // harbour seal: grey with dark rosettes, pale belly
    alb = mix(vec3f(.42, .40, .36), vec3f(.20, .195, .185) * (.8 + .4 * b.b), ss(-.09, .05, p.y + m + ss(.0, .3, nup) * .2)); alb = mix(alb, vec3f(.055, .05, .048), ss(.50, .62, sl1) * ss(-.09, .0, p.y) * .8);
    alb *= 1. + (sl2 - .5) * .9 * near; scr = .10; finn = ss(.13, .2, abs(p.x)) * .3; iris = vec3f(.045, .03, .02); // short fur, wet and combed back
   
    alb = mix(alb, vec3f(.03), ss(.012, .006, distance(vec3f(abs(p.x), p.yz), vec3f(.012, .027, .512)))); eye = spot(p, vec3f(.042, .051, .455), .0165); gl = .5; pw = 30.;
  } else {                                           // green turtle: scutes with pale seams, scaled skin
    let c = vec2f(abs(p.x), p.z + .03); let sh = ss(.002, .02, p.y) * ss(1.02, .97, length(c / vec2f(.305, .385)));
    let row = select(1., 0., c.x < .095); let g2 = vec2f((c.x - .095 * row) / mix(.095, .2, row), c.y * mix(6.5, 5.8, row) + .5 * row);
    let e = min(min(fract(g2.x), 1. - fract(g2.x)) * mix(.095, .2, row), min(fract(g2.y), 1. - fract(g2.y)) * .16);
    let rays = .5 + .5 * sin(atan2(fract(g2.y) - .5, fract(g2.x) - .5) * 9. + a.a * 6.);
    let scute = mix(vec3f(.085, .06, .03), vec3f(.23, .16, .07), rays * .7 + b.b * .3) * (.45 + .55 * ss(.0, .009, e)) + vec3f(.12, .10, .06) * ss(.005, .0, e);
    let skin = mix(vec3f(.42, .39, .26), vec3f(.12, .115, .06), ss(.35, .6, cell) * ss(-.03, .0, p.y));
    alb = mix(skin, scute, sh); eye = spot(p, vec3f(.047, .04, .455), .011); gl = mix(.2, .45, sh); iris = vec3f(.20, .15, .08);
    let pc = spC(vec3f(p.x, p.y * .6, p.z) * 62.); alb = mix(alb, mix(vec3f(.44, .40, .27), vec3f(.075, .065, .035) * (.7 + .8 * b.b), ss(.62, .50, pc) * ss(1.6, 2.2, spot0(p, vec3f(.047, .04, .455), .011))), (1. - sh) * step(-.02, p.y) * ss(-.3, .1, nup) * .85); // scales with pale seams on the upper skin
    alb = mix(alb, vec3f(.10, .11, .045), sh * ss(.52, .68, a.a) * .5); scr = .16 * sh; finn = ss(.33, .55, abs(p.x)) * .5; // a film of algae on the shell
  }
  // a wet eye: dark pupil in a ringed iris, shaded under the lid, with a dark rim of skin around it
  let ering = ss(1.7, 1.05, eyq.z) * (1. - eye); alb *= 1. - .55 * ering;
  if (scr > 0. && near > 0.) { let sq = vec2f(p.z, atan2(p.y, abs(p.x) + .02) * .16) * 7.; alb = mix(alb, alb * 1.5 + .055, scars(sq, i.sd, scr) * near * (1. - eye) * ss(-.09, -.02, p.y)); }
  alb *= 1. + (textureSample(tD, sR, vec2f(p.z, p.y + p.x) * 19.).b - .5) * .35 * near * (1. - eye);
  let pup = select(length(eyq.xy), length(eyq.xy * select(vec2f(2.3, .85), vec2f(.80, 2.1), slit > 1.5)), slit > .5); let irs = iris * (.55 + .6 * ss(.95, .5, eyq.z)) * (.7 + .5 * sin(atan2(eyq.y, eyq.x) * 23.) * .3) * (.75 - .35 * eyq.y);
  if ((k < 9.5 || k > 10.5) && k < 21.5) { alb = mix(alb, mix(irs, vec3f(.004), ss(.62, .52, pup)), eye); } gl = mix(gl, 2.4, eye); pw = mix(pw, 260., eye);
  let E = sunE(i.wp.y) * i.lt; let nd = sat(dot(n, L)); let tl = torch(i.wp, n);
  var c = alb * (E * nd * (.3 + ca * 1.1) + amb(i.wp, vec3f(n.x, n.y * .8 + .15, n.z), vv.g) * 1.15 + side(i.wp, n, 1.) * .8 + tl);
  c += (E * (.3 + ca) * .6 + tl) * pow(sat(dot(n, normalize(V + L))), pw) * gl;
  c += amb(i.wp, vec3f(0., 1., 0.), vv.g) * (pow(1. - sat(dot(n, V)), 4.) * .22 + eye * (.05 + .9 * pow(1. - sat(dot(n, V)), 3.)) + eye * ss(.30, .16, length(eyq.xy - vec2f(.30, .38))) * 1.1); // wet sheen, and the bright surface mirrored in the eye
  c += alb * (E * sat(-dot(n, L)) * .9 + amb(i.wp, -n, vv.g) * .35) * finn; // light through the thin edges of the fins
  if (k > 18.5 && k < 19.5) { c = mix(c * .62, c, ss(4., 0., dist) * .35); } // it lives in the shade of the hold
  if (k > 12.5 && k < 13.5) { c += vec3f(.35, .95, .80) * ss(.045, .02, distance(p, vec3f(0., .30, .455))) * 5.; }
  return fin(fog(c, i.wp));
}
`;

// ---------------------------------------------------------------- water surface seen from below
const W_SURF = S_B + /*wgsl*/`
struct VO { @builtin(position) cp: vec4f, @location(0) wp: vec3f };
@vertex fn vs(@builtin(vertex_index) i: u32) -> VO {
  var o: VO;
  let p = vec2f(f32(i & 1u), f32(i >> 1u)) * 2. - 1.;
  o.wp = vec3f(g.cam.x + p.x * 900., 0., g.cam.z + p.y * 900.);
  o.cp = g.vp * vec4f(o.wp, 1.);
  return o;
}
// the swell of air.js (the same wave trains, so the sea does not change as you come up): height (0 at the highest crest) and slope
fn swell(p0: vec2f) -> vec3f {
  var p = p0; var a = 1.; var k = .155; var th = .6; var s = vec3f(0.); var w = 0.;
  for (var i = 0; i < ${LV > 1 ? 5 : 8}; i++) {
    let d = vec2f(cos(th), sin(th)); let x = dot(d, p) * k + g.cam.w * sqrt(9.8 * k) * .9 + f32(i) * 1.9; let e = exp(sin(x) - 1.); let c = e * cos(x);
    p -= d * (c * a * .34 / k); s += a * vec3f(e, c * k * d); w += a; a *= .825; k *= 1.2; th += 2.17;
  }
  let H = 1.9 + 2.3 * g.wv.y; return vec3f((s.x / w - 1.) * H, s.yz / w * H);
}
@fragment fn fs(i: VO) -> @location(0) vec4f {
  let v0 = i.wp - g.cam.xyz; let V = normalize(v0);
  // meet the waves themselves, not the flat sheet they are drawn on: crests stand up and hide what is behind them
  let far = ss(330., 90., length(v0)); let up = max(V.y, .06); var q = i.wp.xz; var w = vec3f(-1.1, 0., 0.);
  if (far > 0.) { for (var n = 0; n < 3; n++) { w = swell(q); let t = max((w.x - g.cam.y) / up, .05); q = mix(q, g.cam.xz + V.xz * t, .85); } }
  let wp = vec3f(q.x, min(w.x * far, 0.), q.y); let d = length(wp - g.cam.xyz); let fl = ss(170., 25., d);
  // wind chop on the swell, and rings of rain
  let s = w.yz * far * 1.25 + ((textureSample(tW, sR, q / 13.).ba + textureSample(tW, sR, q.yx / 4.7 + .2).ba * .6) * .62 * fl + textureSample(tW, sR, q / 41. + .6).ba * .45 * far) * (1. + .7 * g.wv.y)
    + (textureSample(tW, sR, q / 1.1 + g.cam.w * vec2f(.9, .7)).ba - .5) * g.wx.y * .5 * ss(30., 4., d);
  let n = normalize(vec3f(s.x, -1., s.y));
  let ci = sat(dot(V, -n)); let k = 1. - 1.769 * (1. - ci * ci); // > 0 inside the bright window (Snell), below it a mirror
  let rr = refract(V, n, 1.33); let el = max(rr.y, 0.); let sd = max(dot(rr, g.sun.xyz), 0.);
  let cr = (1.33 * ci - sqrt(max(k, 0.))) / (1.33 * ci + sqrt(max(k, 0.)) + 1e-4); let T = (1. - cr * cr) * ss(0., .05, k);
  // the whole sky squeezed into the window: pale round its rim, deeper blue overhead, the sun broken up by the waves
  let sky = mix(vec3f(.62, .90, 1.), vec3f(.20, .50, .86), pow(el, .7)) * g.dn.rgb * 1.5 + vec3f(1., .95, .85) * g.sn.rgb * (pow(sd, 14.) * .3 + pow(sd, 90.) * 1.8 + pow(sd, 700.) * 16.);
  let R = reflect(V, n);
  let refl = fogIn(vec3f(wp.x, min(wp.y, -.1), wp.z), vec3f(R.x, min(R.y, -.05), R.z), 220., g.sun.xyz) * .62;
  return fin(fog(mix(refl, sky, T), i.wp));
}
// behind everything: where no terrain is drawn (it stops at ~240 m) the water looks as it does at that distance
@vertex fn vsB(@builtin(vertex_index) i: u32) -> VO {
  var o: VO;
  let p = vec2f(f32(i & 1u), f32(i >> 1u)) * 2. - 1.;
  o.wp = g.cam.xyz + g.fwd.xyz + g.right.xyz * (p.x * g.right.w) + g.up.xyz * (p.y * g.up.w);
  o.cp = vec4f(p, 1e-7, 1.);
  return o;
}
@fragment fn fsB(i: VO) -> @location(0) vec4f {
  let p = g.cam.xyz + normalize(i.wp - g.cam.xyz) * 600.; openSea = g.cv.x < .02; // seen from the open sea the backdrop is water, not rock
  return fin(fog(vec3f(0.), p));
}
`;

// ---------------------------------------------------------------- sprites: bubbles (alpha) and drifting particles (additive)
const W_SPR = S_B + /*wgsl*/`
struct VO { @builtin(position) cp: vec4f, @location(0) uv: vec2f, @location(1) @interpolate(flat) pr: vec4f, @location(2) wp: vec3f };
fn quad(i: u32) -> vec2f { return vec2f(f32(i & 1u), f32(i >> 1u)) * 2. - 1.; }
@vertex fn vsBub(@builtin(vertex_index) vi: u32, @location(0) a: vec4f, @location(1) b: vec4f) -> VO {
  var o: VO; let q = quad(vi); let t = g.cam.w;
  let life = fract(t * b.y / b.z + b.x);
  let h = life * b.z;
  var p = a.xyz + vec3f(0., h, 0.);
  let wob = b.w * (.3 + h * .035);
  p.x += sin(t * 1.7 + b.x * 50. + h * .6) * wob + sin(h * .13 + b.x * 9.) * b.w * 2.;
  p.z += cos(t * 1.3 + b.x * 33. + h * .5) * wob + cos(h * .11 + b.x * 7.) * b.w * 2.;
  let sz = a.w * (.55 + .7 * life) * ss(0., .03, life) * ss(0., -1.2, p.y);
  let w = p + (g.right.xyz * q.x + g.up.xyz * q.y) * sz;
  o.cp = g.vp * vec4f(w, 1.); o.uv = q; o.wp = p;
  o.pr = vec4f(b.x, sz, shadow1(p), 0.);
  return o;
}
@fragment fn fsBub(i: VO) -> @location(0) vec4f {
  let t = g.cam.w;
  let an = atan2(i.uv.y, i.uv.x + 1e-4);
  let big = ss(.04, .22, i.pr.y);
  let r = length(i.uv) / (.9 + big * .05 * sin(an * 3. + t * 5. + i.pr.x * 40.) + big * .02 * sin(an * 5. - t * 7.));
  let aa = fwidth(r) * 1.5;
  let disc = 1. - ss(1. - aa, 1., r);
  let rim = ss(.55, .98, r);
  let hl = ss(.34, .0, length(i.uv - vec2f(-.36, .42))) + .5 * ss(.2, .0, length(i.uv - vec2f(.4, -.42)));
  let E = sunE(i.wp.y) * (.25 + .75 * i.pr.z);
  let hi = fogIn(i.wp, vec3f(0., 1., 0.), 80., g.sun.xyz) * 1.5;
  let lo = fogIn(i.wp, vec3f(0., -1., 0.), 80., g.sun.xyz);
  var c = mix(lo, hi, ss(-.5, .8, i.uv.y + rim * .4)) * (.5 + 1.2 * rim) + E * hl * 1.6;
  var al = disc * sat(.03 + rim * rim * rim * .9 + hl);
  let v = i.wp - g.cam.xyz; let d = length(v);
  let T = exp(-SIG.g * d) * ss(1.2, 3., d);
  c = c * T + fogIn(g.cam.xyz, v / d, d, g.sun.xyz) * (1. - T);
  al *= mix(.35, 1., T);
  return vec4f(min(max(c * al, vec3f(0.)), vec3f(20.)), al);
}
@vertex fn vsPB(@builtin(vertex_index) vi: u32, @location(0) a: vec4f, @location(1) b: vec4f) -> VO {
  var o: VO; let q = quad(vi); let t = g.cam.w - a.w;
  if (t < 0. || t > 9.) { o.cp = vec4f(0., 0., 2., 1.); return o; }
  let sd = fract(a.w * 91.7 + b.w * 713.);
  let slow = (1. - exp(-t * 2.5)) / 2.5; let rise = .9 + 5. * b.w;
  var p = a.xyz + b.xyz * slow + vec3f(0., rise * (t - slow), 0.);
  p.x += sin(t * 5. + sd * 40.) * .05 * min(t, 1.); p.z += cos(t * 4.3 + sd * 70.) * .05 * min(t, 1.);
  let sz = b.w * (.6 + .12 * t) * ss(0., .12, t) * ss(9., 8., t) * ss(0., -.6, p.y);
  let w = p + (g.right.xyz * q.x + g.up.xyz * q.y) * sz;
  o.cp = g.vp * vec4f(w, 1.); o.uv = q; o.wp = p; o.pr = vec4f(sd, sz * .6, shadow1(p), 0.);
  return o;
}
@vertex fn vsSilt(@builtin(vertex_index) vi: u32, @location(0) a: vec4f, @location(1) b: vec4f) -> VO {
  var o: VO; let q = quad(vi); let t = g.cam.w - a.w;
  if (t < 0. || t > 5.) { o.cp = vec4f(0., 0., 2., 1.); return o; }
  let k = (1. - exp(-t * 1.6)) / 1.6; let p = a.xyz + b.xyz * k - vec3f(0., .03 * t, 0.);
  let sz = abs(b.w) * (.35 + 1.5 * (1. - exp(-t * .9)));
  let w = p + (g.right.xyz * q.x + g.up.xyz * q.y) * sz;
  o.cp = g.vp * vec4f(w, 1.); o.uv = q; o.wp = p;
  o.pr = vec4f(fract(a.w * 37.3), ss(5., 1., t) * ss(0., .15, t) * ss(.4, 1.6, distance(p, g.cam.xyz)), shadow1(p + vec3f(0., .4, 0.)), step(b.w, 0.));
  return o;
}
// black smoke from the hydrothermal vents: puffs that leave the mouth fast and narrow, then slow, spread and lean with the
// current. a = mouth, which puff; b: strength, vent, how many puffs
@vertex fn vsPlume(@builtin(vertex_index) vi: u32, @location(0) a: vec4f, @location(1) b: vec4f) -> VO {
  var o: VO; let q = quad(vi); let t = g.cam.w * .045 + b.y; let k = fract(t + a.w); let sd = fract(floor(t + a.w) * .618 + a.w * 7.3); let h = 27. * pow(k, .92) * b.x;
  var p = a.xyz + vec3f(0., h - .5, 0.); let w1 = h * .16; p.x += (sin(t * 60. - h * .55 + b.y) * .3 + sin(h * .21 + b.y * 3.) * .5) * w1 + h * h * .012; p.z += (cos(t * 52. - h * .5 + b.y) * .3 + cos(h * .17 + b.y)) * w1 * .6;
  let sz = (.40 + 4. / b.z * ss(0., .1, k) + 4.4 * pow(k, .85)) * (.8 + .5 * sd) * mix(.7, 1., b.x); let rt = (sd - .5) * 6. + k * (sd - .5) * 5.; let e = vec2f(q.x * cos(rt) - q.y * sin(rt), q.x * sin(rt) + q.y * cos(rt));
  let w = p + (g.right.xyz * q.x + g.up.xyz * q.y) * sz; o.cp = g.vp * vec4f(w, 1.); o.uv = e; o.wp = w;
  o.pr = vec4f(sd, ss(0., .02, k) * ss(1., .35, k) * ss(.5, 3., distance(p, g.cam.xyz)) * mix(1., .72, ss(20., 40., b.z)), 1. - .6 * ss(.1, .9, k), k); return o;
}
@fragment fn fsPlume(i: VO) -> @location(0) vec4f {
  let n = textureSample(tD, sR, i.uv * mix(.10, .2, i.pr.w) + i.pr.x * 7. + vec2f(0., -g.cam.w * .012)); let m = textureSample(tD, sR, i.uv * .45 + i.pr.x * 3.).b; let r = length(i.uv); let d = n.a * .65 + m * .35;
  let al = ss(1., .1, r + (d - .5) * mix(.5, 1.5, ss(0., .25, i.pr.w))) * i.pr.y * .78; if (al < .004) { discard; }
  let lit = .55 + .45 * i.uv.y / max(r, .3) * r + (d - .5) * 1.4; let c = mix(vec3f(.030, .028, .027), vec3f(.115, .105, .092), ss(.0, .7, i.pr.w)) * (sunE(i.wp.y) * .5 * day(i.wp) + amb(i.wp, vec3f(0., 1., 0.), 1.) * day(i.wp) + torch(i.wp, normalize(g.cam.xyz - i.wp)) * .8) * max(lit, .15);
  return vec4f(ok3(fog(c, i.wp)) * al, al);
}
@fragment fn fsSilt(i: VO) -> @location(0) vec4f {
  let n = textureSample(tD, sR, i.uv * .16 + i.pr.x * 7.).a; let r = length(i.uv);
  let al = ss(1., .15, r + (n - .5) * .7) * i.pr.y * mix(.34, .8, i.pr.w); let u = vec3f(0., 1., 0.);
  let c = mix(vec3f(.40, .37, .30), vec3f(.035, .022, .02), i.pr.w) * (sunE(i.wp.y) * i.pr.z * .55 + amb(i.wp, u, 1.) * .8 + torch(i.wp, normalize(g.cam.xyz - i.wp)) * .7);
  return vec4f(ok3(fog(c, i.wp)) * al, al);
}
// points of living light. a.w: birth of a spark in the wake (b = velocity + size), or -1 for a steady light (b = colour + size)
@vertex fn vsGlow(@builtin(vertex_index) vi: u32, @location(0) a: vec4f, @location(1) b: vec4f) -> VO {
  var o: VO; let q = quad(vi); let t = g.cam.w - a.w; let st = a.w > -1.5 && a.w < -.5;
  if (b.w <= 0. || (!st && (t < 0. || t > 1.8 || a.w < 0.))) { o.cp = vec4f(0., 0., 2., 1.); return o; }
  let p = a.xyz + select(b.xyz * (1. - exp(-t * 2.)) * .5, vec3f(0.), st); let d = distance(p, g.cam.xyz); let z = select(min(b.w * 3., d * .016), b.w * 3., st); let r = max(z, d * .0045); let k = z / r;
  let w = p + (g.right.xyz * q.x + g.up.xyz * q.y) * r; o.cp = g.vp * vec4f(w, 1.); o.uv = q; o.wp = p;
  o.pr = vec4f(select(vec3f(.07, .50, .95) * ss(0., .08, t) * exp(-t * 2.4), b.xyz, st) * k * k * exp(-SIG * d) * ss(.2, .9, d), 0.); return o;
}
@fragment fn fsGlow(i: VO) -> @location(0) vec4f { let r = dot(i.uv, i.uv); return vec4f(min(i.pr.rgb * (exp(-r * 22.) * 7. + exp(-r * 4.) * .55) * ss(1., .7, r), vec3f(20.)), 0.); }
// glow-worms: a point of light and its thread (a = position + size, b = seed, thread length)
@vertex fn vsWorm(@builtin(vertex_index) vi: u32, @location(0) a: vec4f, @location(1) b: vec4f) -> VO {
  var o: VO; let q = quad(vi); let d = distance(a.xyz, g.cam.xyz); if (d > 70.) { o.cp = vec4f(0., 0., 2., 1.); return o; }
  let r = max(a.w * 3., d * .004); let w = a.xyz + g.right.xyz * (q.x * r) + vec3f(0., q.y * (r + b.y * .5) - b.y * .5, 0.);
  o.cp = g.vp * vec4f(w, 1.); o.uv = vec2f(q.x, (q.y * (r + b.y * .5) - b.y * .5) / r); o.wp = a.xyz; o.pr = vec4f(.55 + .45 * sin(g.cam.w * (.3 + b.x) + b.x * 60.), b.y / r, d, a.w * 3. / r); return o;
}
@fragment fn fsWorm(i: VO) -> @location(0) vec4f {
  let r = dot(i.uv, i.uv); let th = ss(.10, .0, abs(i.uv.x)) * step(i.uv.y, 0.) * ss(-i.pr.y, 0., i.uv.y) * .10 * ss(14., 3., i.pr.z);
  return vec4f(vec3f(.10, .85, .80) * ((exp(-r * 14.) * 3. + exp(-r * 3.) * .5) * i.pr.x * i.pr.w * i.pr.w + th) * exp(-wet(i.wp, i.pr.z) * .05) * ss(1., .75, max(abs(i.uv.x), i.uv.y)), 0.);
}
// the mirror chamber's ray: a = start + half width, b = end + strength
@vertex fn vsBeam(@builtin(vertex_index) vi: u32, @location(0) a: vec4f, @location(1) b: vec4f) -> VO {
  var o: VO; let q = quad(vi); if (b.w <= 0.) { o.cp = vec4f(0., 0., 2., 1.); return o; } let p = mix(a.xyz, b.xyz, q.y * .5 + .5); let s = normalize(cross(b.xyz - a.xyz, p - g.cam.xyz));
  let w = p + s * (q.x * a.w * 3.); o.cp = g.vp * vec4f(w, 1.); o.uv = q; o.wp = w; o.pr = vec4f(b.w, 0., 0., 0.); if (g.cv.z > 500.) { o.uv = vec2f(q.x, -q.y); } return o;
}
@fragment fn fsBeam(i: VO) -> @location(0) vec4f { let n = textureSample(tD, sR, i.wp.xz * .3 + g.cam.w * .02).b;
  if (g.cv.z > 500.) { // daylight falling into a great cavern: soft edged, streaked, fading on its way down and right in front of the eye
    let st = textureSample(tD, sR, vec2f(i.uv.x * .35 + i.pr.x * 3., g.cam.w * .006)).b; let x = i.uv.x; let f = pow(sat(1. - x * x), 2.) * (.35 + 1.1 * st) * (.8 + .4 * n);
    let c = g.lp[1].rgb / max(max(g.lp[1].r, max(g.lp[1].g, g.lp[1].b)), .01);
    return vec4f(c * f * i.pr.x * mix(1.5, .28, sat(.5 - i.uv.y * .5)) * ss(1., .8, abs(i.uv.y)) * ss(1., 9., distance(i.wp, g.cam.xyz)) * exp(-distance(i.wp, g.cam.xyz) * .012) * g.lp[7].w, 0.); }
  return vec4f(vec3f(.75, .9, 1.) * (exp(-i.uv.x * i.uv.x * 30.) * 1.6 + exp(-i.uv.x * i.uv.x * 5.) * .22) * (.6 + .8 * n) * i.pr.x, 0.); }
// marks a relic in view: a soft slow glint
@vertex fn vsMark(@builtin(vertex_index) vi: u32, @location(0) a: vec4f, @location(1) b: vec4f) -> VO {
  var o: VO; let q = quad(vi); let d = distance(a.xyz, g.cam.xyz);
  if (a.w <= 0. || d > 45.) { o.cp = vec4f(0., 0., 2., 1.); return o; }
  let sz = .16 + d * .012; let w = a.xyz + (g.right.xyz * q.x + g.up.xyz * q.y) * sz;
  o.cp = g.vp * vec4f(w, 1.); o.uv = q; o.wp = a.xyz;
  o.pr = vec4f(pow(.5 + .5 * sin(g.cam.w * 2.1 + b.x * 6.28), 3.) * .8 + .2, exp(-d * .035) * ss(.5, 2., d), 0., d);
  return o;
}
@fragment fn fsMark(i: VO) -> @location(0) vec4f {
  let r = length(i.uv); let x = abs(i.uv);
  let m = exp(-r * r * 9.) * .6 + ss(.05, 0., x.x) * ss(.9, 0., x.y) + ss(.05, 0., x.y) * ss(.7, 0., x.x);
  return vec4f(vec3f(1., .74, .32) * (m * i.pr.x * i.pr.y * ss(1., .7, r)), 0.);
}
@vertex fn vsSnow(@builtin(vertex_index) vi: u32, @location(0) a: vec4f) -> VO {
  var o: VO; let q = quad(vi); let t = g.cam.w;
  let fine = a.w < .66; let B = select(40., 15., fine); let gr = fract(a.w * 37.7);
  var p = a.xyz * B + vec3f(t * .22, t * .05, t * .13) + .5 * vec3f(sin(t * .3 + a.x * 60.), sin(t * .23 + a.y * 50.), cos(t * .27 + a.z * 70.));
  p = g.cam.xyz + (fract((p - g.cam.xyz) / B + .5) - .5) * B;
  let d = length(p - g.cam.xyz);
  let sz = select(.005 + .017 * gr * gr * gr, .0013 + .0032 * gr * gr, fine); let px = 1.1 * g.up.w / g.res.y;
  let w = p + (g.right.xyz * q.x + g.up.xyz * q.y) * max(sz, d * px);
  o.cp = g.vp * vec4f(w, 1.); o.uv = q; o.wp = p;
  // it drifts in loose clouds, thicker where the water is hazy
  let cl = ss(.8, -.5, sin(p.x * .13 + 1.3 * sin(p.z * .09 + t * .02)) + sin(p.z * .11 + p.y * .21) * .8 - (g.sun.w - 1.) * 3.);
  let fade = ss(B * .5, B * .3, d) * ss(.25, select(2., .9, fine), d) * min(1., sz / (d * px)) * ss(-.3, -1.5, p.y) * (1. - g.cv.y) * (.3 + .7 * cl);
  let tw = .8 + .2 * sin(t * (.6 + gr) + a.x * 100.);
  o.pr = vec4f(fade * tw, shadow1(p), gr, d);
  return o;
}
// jellyfish (life.js): a = position + size, b.x = seed. Near ones have a body
fn jelP(a: vec4f, sd: f32) -> vec3f {
  let t = g.cam.w; let p = a.xyz + vec3f(sin(t * .07 + sd) * 3., sin(t * .11 + sd * 1.3) * 1.5, cos(t * .06 + sd * .7) * 3.);
  let me = p - g.dv.xyz; let ml = length(me); return p + me / max(ml, .05) * max(.7 + a.w - ml, 0.) * .9; // the bow wave carries them aside
}
struct JO { @builtin(position) cp: vec4f, @location(0) wp: vec3f, @location(1) n: vec3f, @location(2) uv: vec3f, @location(3) @interpolate(flat) pr: vec4f, @location(4) @interpolate(flat) part: f32 };
@vertex fn vsJel(@location(0) q: vec3f, @location(1) qn: vec4f, @location(2) a: vec4f, @location(3) b: vec4f) -> JO {
  var o: JO; let sd = b.x * 100.; let p = jelP(a, sd); let d = distance(p, g.cam.xyz); if (d > 40.) { o.cp = vec4f(0., 0., 2., 1.); return o; }
  let t = g.cam.w; let part = floor(abs(qn.w) * 4. + .5); let kd = step(.45, fract(b.x * 7.3)); // 0: moon jelly, a wide shallow dish; 1: sea nettle, a tall bell with long arms
  let ph = (t * (.7 + b.x * .4) + sd) * 2.4; let ca = cos(q.x); let sa = sin(q.x); var l = vec3f(0.); var n = vec3f(0., 1., 0.);
  let vv = select(1., q.y, part < 1.5); let co = .5 + .5 * sin(ph - vv * 1.1); let th = vv * mix(1.42, 1.72, kd); // the squeeze runs down the bell to its rim
  let R = mix(.56, .46, kd) * (1. - .20 * co * vv * vv); let H = mix(.24, .44, kd) * (1. + .16 * co); let ins = select(1., .84, part == 1.);
  let sc = 1. + ss(.86, 1., vv) * .035 * cos(q.x * 16.); let rim = vec3f(ca * R * sin(th) * sc, H * cos(th) - .05 * ss(.8, 1., vv) * (1. - co), sa * R * sin(th) * sc);
  if (part < 1.5) { l = rim * vec3f(ins, ins, ins); n = normalize(vec3f(ca * sin(th) / R, cos(th) / H + .02, sa * sin(th) / R)) * select(1., -1., part == 1.); }
  else {
    let v = q.y; let L = select(mix(.42, 1.45, kd), mix(.16, 1.75, kd) * (.75 + .25 * sin(q.x * 37. + sd)), part > 2.5);
    let sw = v * v * L * .16 + v * .02; let dr = vec3f(sin(t * .7 - v * 4. + q.x * 1.3 + sd), 0., cos(t * .6 - v * 3.4 + q.x * 2.1 + sd * 1.7)) * sw; let out = vec3f(ca, 0., sa);
    if (part > 2.5) { l = rim * vec3f(.98, 1., .98) - vec3f(0., v * L * (1. - .12 * co), 0.) - out * v * .10 + dr; let side = normalize(cross(vec3f(0., 1., 0.), g.cam.xyz - p) + vec3f(1e-4, 0., 0.)); l += side * q.z * max(.007 * (1. - .7 * v), d * .0009 / a.w); n = out; }
    else { let w = .085 * (1. - v * .85) * ss(0., .12, v) + .012; let fr = sin(v * 34. + q.x * 5. + t * .5) * ss(.1, .4, v); let T2 = vec3f(-sa, 0., ca); // mouth arms: lace folded along its edges
      l = vec3f(0., H * .45, 0.) + out * (.07 + .05 * sin(v * 3.)) - vec3f(0., v * L, 0.) + dr + T2 * q.z * w * (1. + .3 * fr) + out * fr * .04 * abs(q.z) * (1. - v * .5); n = normalize(out + T2 * fr * q.z * .8); }
  }
  let tl = .28 * vec2f(sin(t * .05 + sd * 1.9), cos(t * .043 + sd)); let ux = normalize(vec3f(1., -tl.x, 0.)); let uy = normalize(vec3f(tl.x, 1., tl.y)); let uz = normalize(cross(ux, uy));
  let w = p + (ux * l.x + uy * l.y + uz * l.z) * a.w; o.cp = g.vp * vec4f(w, 1.); o.wp = w; o.n = ux * n.x + uy * n.y + uz * n.z; o.uv = q; o.part = part;
  o.pr = vec4f(ss(40., 34., d) * ss(.25, .8, d), kd, fract(sd * 3.1), shadow1(p)); return o;
}
@fragment fn fsJel(i: JO) -> @location(0) vec4f {
  let V0 = g.cam.xyz - i.wp; let d = length(V0); let V = V0 / d; let n = normalize(i.n); let nv = abs(dot(n, V)); let kd = i.pr.y; let v = i.uv.y; let an = i.uv.x; let L = g.sun.xyz;
  let hue = mix(mix(vec3f(.62, .70, .82), vec3f(.80, .66, .78), i.pr.z), mix(vec3f(.72, .40, .14), vec3f(.62, .24, .15), i.pr.z), kd); var al = 0.; var c = hue; var thick = 0.;
  if (i.part < 1.5) {
    al = .10 + .55 * pow(1. - nv, 2.2) + .22 * ss(.90, 1., v); // clear in the middle, milky where you look along the wall
    let ry = ss(.80, 1., cos(an * 16.)) * ss(.25, .6, v); al += .10 * ry;
    if (kd < .5) { let q4 = (fract(an / TAU * 4.) - .5) * TAU / 4.; let r0 = sin(v * 1.42) * .56; let q = vec2f(r0 * cos(q4) - .20, r0 * sin(q4)); let ho = ss(.030, .012, abs(length(q) - .075)) * ss(-.075, -.02, q.x + .02); c = mix(c, vec3f(.78, .48, .66), ho); al += ho * .5 * step(i.part, .5); } // four horseshoes: the moon jelly's gonads
    else { let st = ss(.70, .90, cos(an * 8.)) * ss(.12, .4, v); c = mix(c, vec3f(.30, .085, .035), st * .9); al += st * .36; }
    al *= select(1., .6, i.part > .5);
  } else if (i.part < 2.5) { al = (.34 + .30 * ss(.5, 1., abs(i.uv.z))) * (1. - v * .6); c = mix(c, vec3f(.80, .66, .56), .35); }
  else { al = .5 * (1. - v * .75) * min(1., .007 * 900. / max(d, 6.) * .9); c = mix(c, vec3f(.55, .20, .14), kd * .5); }
  // light passes right through: the side away from the sun glows as much as the lit one
  let E = sunE(i.wp.y) * i.pr.w; let li = E * (.42 + .3 * abs(dot(n, L)) + .8 * pow(sat(dot(-V, L)), 3.)) + amb(i.wp, vec3f(0., 1., 0.), 1.) * 1.1 + torch(i.wp, V) * .22;
  let sp = (E * pow(sat(dot(n, normalize(V + L))), 60.) * .8 + torch(i.wp, V) * pow(nv, 40.) * .1) * step(i.part, .5);
  let T = exp(-SIG.g * d); al = sat(al) * i.pr.x; return vec4f(min(max(ok3((c * li * al + sp * i.pr.x) * T), vec3f(0.)), vec3f(4.)), al * T * .55);
}
// far off: camera-facing, a pulsing translucent bell with trailing tentacles; a = position + size, b.x = seed
@vertex fn vsJelly(@builtin(vertex_index) vi: u32, @location(0) a: vec4f, @location(1) b: vec4f) -> VO {
  var o: VO; let q = quad(vi); let t = g.cam.w; let sd = b.x * 100.;
  let p = jelP(a, sd);
  let d = length(p - g.cam.xyz);
  if (d > 120.) { o.cp = vec4f(0., 0., 2., 1.); return o; }
  let w = p + (g.right.xyz * q.x * .6 + g.up.xyz * (q.y * 1.1 - .45)) * a.w;
  o.cp = g.vp * vec4f(w, 1.); o.uv = q; o.wp = p;
  if (d < 34.) { o.cp = vec4f(0., 0., 2., 1.); return o; } // vsJel draws those
  o.pr = vec4f(ss(120., 80., d) * ss(34., 40., d), fract(sd), t * (.7 + b.x * .4) + sd, d);
  return o;
}
@fragment fn fsJelly(i: VO) -> @location(0) vec4f {
  let pu = .5 + .5 * sin(i.pr.z * 2.4);
  let u = vec2f(i.uv.x, i.uv.y - .45);
  let bw = .82 + .12 * pu; let bh = .5 - .08 * pu;
  let e = length(vec2f(u.x / bw, max(u.y, 0.) / bh + min(u.y, 0.) * 6.));
  var m = ss(1., .9, e) * (.25 + .75 * ss(.55, 1., e)) * step(-.12, u.y);           // bell, brighter at its rim
  for (var k = 0; k < 6; k++) {
    let x0 = (f32(k) - 2.5) * .22 * bw + .06 * sin(i.uv.y * 7. + i.pr.z * .8 + f32(k) * 1.7) * (.45 - i.uv.y);
    m += ss(.035, .0, abs(i.uv.x - x0)) * step(i.uv.y, .38) * ss(-1., -.2, i.uv.y) * .45;
  }
  m += ss(.12, .0, abs(i.uv.x + .05 * sin(i.uv.y * 4. + i.pr.z))) * step(i.uv.y, .35) * ss(-.4, .3, i.uv.y) * .6;  // oral arms
 
  let c = (amb(i.wp, vec3f(0., 1., 0.), 1.) * .9 + sunE(i.wp.y) * .12 + torch(i.wp, normalize(g.cam.xyz - i.wp)) * .7) * mix(vec3f(.75, .8, .95), vec3f(.95, .75, .85), i.pr.y);
  return vec4f(min(max(ok3(c * m * i.pr.x * exp(-SIG.g * i.pr.w)), vec3f(0.)), vec3f(4.)), 0.);
}
@fragment fn fsSnow(i: VO) -> @location(0) vec4f {
  let r = length(i.uv);
  let m = ss(1., .2, r);
 
  let c = (sunE(i.wp.y) * i.pr.y * .8 + amb(i.wp, vec3f(0., 1., 0.), 1.) * .3) * mix(vec3f(1., .97, .9), vec3f(.8, .95, .85), i.pr.z);
  return vec4f(min(max(c * m * m * i.pr.x * exp(-SIG.g * i.pr.w), vec3f(0.)), vec3f(8.)), 0.);
}
`;

// ---------------------------------------------------------------- volumetric light shafts (half res)
const W_RAYS = S_G + W_FS + /*wgsl*/`
@group(0) @binding(0) var<uniform> g: G;
@group(0) @binding(1) var sR: sampler;
@group(0) @binding(2) var sS: sampler_comparison;
@group(0) @binding(3) var tSh: texture_depth_2d;
@group(0) @binding(4) var tW: texture_2d<f32>;
@group(0) @binding(5) var tDp: texture_depth${AA > 1 ? '_multisampled' : ''}_2d;
@group(0) @binding(6) var tV: texture_3d<f32>;
@group(0) @binding(7) var sC: sampler;
@group(0) @binding(8) var tSh2: texture_depth_2d;
@fragment fn fs(@builtin(position) fc: vec4f) -> @location(0) vec4f {
  let dp = textureLoad(tDp, vec2i(fc.xy) * 2, 0);
  let uv = fc.xy * 2. * g.res.zw;
  let nd = vec2f(uv.x * 2. - 1., 1. - uv.y * 2.);
  let rv = g.fwd.xyz + g.right.xyz * (nd.x * g.right.w) + g.up.xyz * (nd.y * g.up.w);
  let rl = length(rv); let rd = rv / rl;
  let zl = min(g.fwd.w / max(dp, 1e-6), 6e4); // stored in a 16-bit float: keep it finite
  var tm = min(zl * rl, 120.);
  if (rd.y > 1e-4) { tm = min(tm, -g.cam.y / rd.y); }
  let ro = g.cam.xyz; let sx = g.sun.xyz; let k = KD; let sz = sgz();
  let dt = tm / ${RAYN}.;
  let j = ign(fc.xy);
  var acc = vec3f(0.);
  for (var n = 0; n < ${RAYN}; n++) {
    let t = (f32(n) + j) * dt;
    let p = ro + rd * t;
    let ing = max(abs(p.x), abs(p.z)) < 191.;
    let s1 = g.sm * vec4f(p, 1.); let s2 = g.sm2 * vec4f(p, 1.); let s = select(s2, s1, ing);
    let su = vec2f(s.x * .5 + .5, .5 - s.y * .5);
    var vis = 1.;
    if (all(abs(su - .5) < vec2f(.497))) {
      if (ing) { vis = textureSampleCompareLevel(tSh, sS, su, s.z - .0006); } else { vis = textureSampleCompareLevel(tSh2, sS, su, s.z - .0006); }
    }
    let q = p.xz - sx.xz * (p.y / sx.y);
    let pat = ss(.3, .7, textureSampleLevel(tW, sR, q / 27., 2.5).g) * ss(.15, .6, textureSampleLevel(tW, sR, q.yx / 11. + .3, 2.).g);
    let o = select(1., textureSampleLevel(tV, sC, (p - vec3f(-192., -56., -192.)) / vec3f(384., 60., 384.), 0.).r, max(abs(p.x), abs(p.z)) < 191.);
    let mist = sat(1. - (o - .5) * 3.4);
    acc += exp(-sz * t + k * (p.y / sx.y)) * (vis * (.012 + pat * 6.) * (1. + 1.2 * mist * mist));
  }
  let mu = max(dot(rd, sx), 0.);
  let ph = .2 + 1.35 * mu * mu * mu;
  let wc = WCOL + vec3f(.025, .09, .09);
  return vec4f((1. - g.cv.x) * min(acc * dt * sz * wc * SUNC * g.sn.rgb * ph * g.mis.y, vec3f(20.)), zl);
}
`;
// depth-aware 3x3 blur of the half-res shafts (hides the sampling dither)
const W_RBLUR = W_FS + /*wgsl*/`
@group(0) @binding(0) var tR: texture_2d<f32>;
@fragment fn fs(@builtin(position) fc: vec4f) -> @location(0) vec4f {
  let p = vec2i(fc.xy); let mx = vec2i(textureDimensions(tR)) - 1;
  let c = textureLoad(tR, p, 0);
  var acc = vec3f(0.); var ws = 0.;
  for (var y = -1; y <= 1; y++) { for (var x = -1; x <= 1; x++) {
    let r = textureLoad(tR, clamp(p + vec2i(x, y) , vec2i(0), mx), 0);
    let w = 1. / (.03 + abs(r.a - c.a) / c.a);
    acc += r.rgb * w; ws += w;
  } }
  return vec4f(acc / ws, c.a);
}
`;

// ---------------------------------------------------------------- final composite
// half-res ambient occlusion from the depth buffer: r = visibility, g = linear depth (then a 4x4 depth-aware blur)
const W_AO = S_G + W_FS + /*wgsl*/`
@group(0) @binding(0) var<uniform> g: G;
@group(0) @binding(1) var tDp: texture_depth${AA > 1 ? '_multisampled' : ''}_2d;
fn lz(p: vec2i) -> f32 { return min(g.fwd.w / max(textureLoad(tDp, clamp(p, vec2i(0), vec2i(g.res.xy) - 1), 0), 1e-6), 6e4); }
fn vp(p: vec2i) -> vec3f { let z = lz(p); let n = (vec2f(p) + .5) * g.res.zw * 2. - 1.; return vec3f(n.x * g.right.w, -n.y * g.up.w, 1.) * z; }
@fragment fn fs(@builtin(position) fc: vec4f) -> @location(0) vec4f {
  let px = vec2i(fc.xy) * 2; let P = vp(px);
  if (P.z > 90.) { return vec4f(1., P.z, 0., 0.); }
  let l = vp(px - vec2i(2, 0)); let r = vp(px + vec2i(2, 0)); let u = vp(px - vec2i(0, 2)); let d = vp(px + vec2i(0, 2));
  let dx = select(r - P, P - l, abs(l.z - P.z) < abs(r.z - P.z)); let dy = select(d - P, P - u, abs(u.z - P.z) < abs(d.z - P.z));
  var N = normalize(cross(dy, dx)); if (dot(N, P) > 0.) { N = -N; }
  let rad = clamp(.35 + P.z * .05, .4, 2.2);
  let rp = min(rad / (P.z * g.up.w) * g.res.y * .5, g.res.y * .12);
  let ph = ign(fc.xy) * TAU; var o = 0.;
  for (var i = 0; i < 10; i++) {
    let f = (f32(i) + .5) / 10.; let a = ph + f32(i) * 2.39996;
    let v = vp(px + vec2i(vec2f(cos(a), sin(a)) * rp * sqrt(f) )) - P;
    let q = dot(v, v); o += max(dot(v, N) - .012 * P.z * .12 - .02, 0.) / (q + .02) * ss(rad * rad * 1.6, rad * rad * .3, q);
  }
  return vec4f(sat(1. - o * rad * .17), P.z, 0., 0.);
}
`;
const W_AOB = W_FS + /*wgsl*/`
@group(0) @binding(0) var tA: texture_2d<f32>;
@fragment fn fs(@builtin(position) fc: vec4f) -> @location(0) vec4f {
  let p = vec2i(fc.xy); let mx = vec2i(textureDimensions(tA)) - 1; let c = textureLoad(tA, p, 0).rg;
  var a = 0.; var w = 0.;
  for (var y = -2; y < 2; y++) { for (var x = -2; x < 2; x++) {
    let r = textureLoad(tA, clamp(p + vec2i(x, y), vec2i(0), mx), 0).rg; let k = 1. / (.02 + abs(r.g - c.g) / c.g); a += r.r * k; w += k;
  } }
  return vec4f(a / w, c.g, 0., 0.);
}
`;
// last pass, at the window's resolution: Catmull-Rom upscale of the graded image, contrast-adaptive sharpening, a touch
// of lens dispersion towards the corners, grain
const W_UP = W_FS + /*wgsl*/`
@group(0) @binding(0) var t: texture_2d<f32>;
@group(0) @binding(1) var s: sampler;
@group(0) @binding(2) var<uniform> u: vec4f;
fn cr(uv: vec2f) -> vec3f {
  let sz = vec2f(textureDimensions(t)); let p = uv * sz; let c = floor(p - .5) + .5; let f = p - c;
  let w0 = f * (-.5 + f * (1. - .5 * f)); let w1 = 1. + f * f * (-2.5 + 1.5 * f); let w2 = f * (.5 + f * (2. - 1.5 * f)); let w3 = f * f * (-.5 + .5 * f);
  let w = w1 + w2; let a = (c - 1.) / sz; let b = (c + w2 / w) / sz; let d = (c + 2.) / sz;
  var o = textureSampleLevel(t, s, b, 0.).rgb * w.x * w.y;
  o += textureSampleLevel(t, s, vec2f(a.x, b.y), 0.).rgb * w0.x * w.y + textureSampleLevel(t, s, vec2f(d.x, b.y), 0.).rgb * w3.x * w.y;
  o += textureSampleLevel(t, s, vec2f(b.x, a.y), 0.).rgb * w.x * w0.y + textureSampleLevel(t, s, vec2f(b.x, d.y), 0.).rgb * w.x * w3.y;
  return o / (w.x * w.y + (w0.x + w3.x) * w.y + w.x * (w0.y + w3.y));
}
fn ign(p: vec2f) -> f32 { return fract(52.9829189 * fract(dot(p, vec2f(.06711056, .00583715)))); }
@fragment fn fs(@builtin(position) fc: vec4f) -> @location(0) vec4f {
  let uv = fc.xy * u.xy; let sz = vec2f(textureDimensions(t)); let e = 1. / sz;
  var c = select(cr(uv), textureSampleLevel(t, s, uv, 0.).rgb, u.z > .99);
  let n = textureSampleLevel(t, s, uv - vec2f(0., e.y), 0.).rgb; let b = textureSampleLevel(t, s, uv + vec2f(0., e.y), 0.).rgb;
  let l = textureSampleLevel(t, s, uv - vec2f(e.x, 0.), 0.).rgb; let r = textureSampleLevel(t, s, uv + vec2f(e.x, 0.), 0.).rgb;
  let mn = min(min(n, b), min(l, r)); let mx = max(max(n, b), max(l, r));
  let am = sqrt(clamp(min(mn, 1. - mx) / max(mx, vec3f(1e-3)), vec3f(0.), vec3f(1.)));
  let k = am.g * mix(-.17, -.09, u.z);
  c = clamp((c + (n + b + l + r) * k) / (1. + 4. * k), min(mn, c), max(mx, c));
  let q = uv - .5; let ca = q * dot(q, q) * .006;
  c.r = c.r + textureSampleLevel(t, s, uv - ca, 0.).r - textureSampleLevel(t, s, uv, 0.).r; c.b = c.b + textureSampleLevel(t, s, uv + ca, 0.).b - textureSampleLevel(t, s, uv, 0.).b;
  let g = ign(fc.xy + fract(u.w) * 61.) + ign(fc.xy + 37. + fract(u.w * 1.7) * 53.) - 1.;
  return vec4f(c + g / 200., 1.);
}
`;
// Low has no multisampling: smooth the stair-steps along edges in the finished picture (after FXAA)
const W_FXAA = W_FS + /*wgsl*/`
@group(0) @binding(0) var t: texture_2d<f32>;
@group(0) @binding(1) var s: sampler;
fn lu(c: vec3f) -> f32 { return dot(c, vec3f(.299, .587, .114)); }
fn at(uv: vec2f) -> vec3f { return textureSampleLevel(t, s, uv, 0.).rgb; }
@fragment fn fs(@builtin(position) fc: vec4f) -> @location(0) vec4f {
  let e = 1. / vec2f(textureDimensions(t)); let uv = fc.xy * e; let c = at(uv); let m = lu(c); let n = lu(at(uv - vec2f(0., e.y))); let b = lu(at(uv + vec2f(0., e.y))); let w = lu(at(uv - vec2f(e.x, 0.))); let a = lu(at(uv + vec2f(e.x, 0.)));
  let hi = max(m, max(max(n, b), max(w, a))); let lo = min(m, min(min(n, b), min(w, a))); let k = hi - lo; if (k < max(.035, hi * .11)) { return vec4f(c, 1.); }
  let nw = lu(at(uv - e)); let ne = lu(at(uv + vec2f(e.x, -e.y))); let sw = lu(at(uv + vec2f(-e.x, e.y))); let se = lu(at(uv + e));
  let hz = abs(nw + sw - 2. * w) + 2. * abs(n + b - 2. * m) + abs(ne + se - 2. * a) >= abs(nw + ne - 2. * n) + 2. * abs(w + a - 2. * m) + abs(sw + se - 2. * b);
  let l1 = select(w, n, hz); let l2 = select(a, b, hz); let g1 = abs(l1 - m); let g2 = abs(l2 - m); var st = select(e.x, e.y, hz); let first = g1 >= g2; if (first) { st = -st; } let av = .5 * (m + select(l2, l1, first)); let gs = max(g1, g2) * .25;
  var q = uv; if (hz) { q.y += st * .5; } else { q.x += st * .5; } let d = select(vec2f(0., e.y), vec2f(e.x, 0.), hz); var p1 = q - d; var p2 = q + d; var e1 = lu(at(p1)) - av; var e2 = lu(at(p2)) - av; var d1 = abs(e1) >= gs; var d2 = abs(e2) >= gs;
  for (var i = 0; i < 7; i++) { if (d1 && d2) { break; } let f = select(1.5, 3., i > 2); if (!d1) { p1 -= d * f; e1 = lu(at(p1)) - av; d1 = abs(e1) >= gs; } if (!d2) { p2 += d * f; e2 = lu(at(p2)) - av; d2 = abs(e2) >= gs; } }
  let r1 = select(uv.y - p1.y, uv.x - p1.x, hz); let r2 = select(p2.y - uv.y, p2.x - uv.x, hz); let near1 = r1 < r2; let ok = (select(e2, e1, near1) < 0.) != (m < av); let po = select(0., .5 - min(r1, r2) / (r1 + r2), ok);
  let sa = clamp(abs((2. * (n + b + w + a) + nw + ne + sw + se) / 12. - m) / k, 0., 1.); let sb = sa * sa * (3. - 2. * sa); let f = max(po, sb * sb * .6); var u = uv; if (hz) { u.y += f * st; } else { u.x += f * st; } return vec4f(at(u), 1.);
}
`;
const W_POST = S_G + W_FS + /*wgsl*/`
@group(0) @binding(0) var<uniform> g: G;
@group(0) @binding(1) var sC: sampler;
@group(0) @binding(2) var tS: texture_2d<f32>;
@group(0) @binding(3) var tR: texture_2d<f32>;
@group(0) @binding(4) var tB: texture_2d<f32>;
@group(0) @binding(5) var tDp: texture_depth${AA > 1 ? '_multisampled' : ''}_2d;
@group(0) @binding(6) var tA: texture_2d<f32>;
fn tmap(x: vec3f) -> vec3f { return sat3((x * (2.51 * x + .03)) / (x * (2.43 * x + .59) + .14)); }
fn sat3(x: vec3f) -> vec3f { return clamp(x, vec3f(0.), vec3f(1.)); }
fn ha(p: vec3f) -> f32 { var q = fract(p * vec3f(.1031, .1030, .0973)); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
fn vn2(p: vec2f) -> f32 { let i = floor(p); let f = fract(p); let u = f * f * (3. - 2. * f); let e = vec2f(0., 1.); return mix(mix(ha(vec3f(i, 7.)), ha(vec3f(i + e.yx, 7.)), u.x), mix(ha(vec3f(i + e.xy, 7.)), ha(vec3f(i + 1., 7.)), u.x), u.y); }
// water on the mask after surfacing: a sheet that runs off at once, then beads sliding down. Bends the whole picture
fn lens(uv0: vec2f) -> vec2f {
  let wet = g.av.w; let s = g.av.z; let u = (uv0 * 2. - 1.) * vec2f(g.right.w / g.up.w, -1.); var o = vec2f(vn2(u * vec2f(5., 1.6) + vec2f(0., s * 5.)) - .5, vn2(u * vec2f(4., 1.9) + vec2f(9., s * 6.)) - .5) * .34 * exp(-s * 4.2) * min(wet * 1.4, 1.);
  for (var k = 0; k < 2; k++) {
    let sc = select(5., 9.5, k == 1); let q0 = u * sc + vec2f(f32(k) * 3.7, 0.); let col = floor(q0.x); let q = vec2f(q0.x, q0.y + s * (.25 + .9 * ha(vec3f(col, 3., f32(k)))) ); let id = vec3f(col, floor(q.y), f32(k) + 5.); let r = ha(id);
    if (r < wet * .36) { let ce = vec2f(.3 + .4 * ha(id + 9.), .3 + .4 * ha(id + 17.)); let d = (fract(q) - ce) * vec2f(1., .8); let rd2 = .10 + .16 * ha(id + 31.) * clamp(wet * 1.5, 0., 1.); let l = length(d); if (l < rd2) { o -= d / rd2 * (.10 + .30 * (l / rd2) * (l / rd2)); } }
  }
  return o * vec2f(.5 / g.right.w, -.5 / g.up.w);
}
@fragment fn fs(@builtin(position) fc0: vec4f) -> @location(0) vec4f {
  var fc = fc0.xy; if (g.cam.y > 0. && g.av.w > .003) { fc = clamp(fc + lens(fc * g.res.zw) * g.res.xy, vec2f(.5), g.res.xy - .5); }
  let px = vec2i(fc);
  let uv = fc * g.res.zw;
  let zf = min(g.fwd.w / max(textureLoad(tDp, px, 0), 1e-6), 6e4);
  // depth-aware upsample of the half-res shafts
  let h = fc * .5 - .5; let b = floor(h); let f = h - b; let bi = vec2i(b);
  let mx = vec2i(textureDimensions(tR)) - 1;
  var acc = vec3f(0.); var ws = 0.; var ao = 0.; var aw = 0.;
  for (var k = 0; k < 4; k++) {
    let o = vec2i(k & 1, k >> 1);
    let r = textureLoad(tR, clamp(bi + o, vec2i(0), mx), 0);
    let bw = mix(1. - f.x, f.x, f32(o.x)) * mix(1. - f.y, f.y, f32(o.y));
    let w = (bw + .02) / (.02 + abs(r.a - zf) / zf);
    acc += r.rgb * w; ws += w;
    let q = textureLoad(tA, clamp(bi + o, vec2i(0), mx), 0).rg; let v = (bw + .02) / (.02 + abs(q.g - zf) / zf); ao += q.r * v; aw += v;
  }
  // occlusion darkens the surface, not the water in front of it
  let aoF = select(mix(1., ao / aw, .85 * exp(-zf * .035)), 1., LOW);
  var c = ok3(textureLoad(tS, px, 0).rgb) * aoF + ok3(acc / ws);
  let bl = ok3(textureSampleLevel(tB, sC, uv, 0.).rgb);
  c = mix(c, bl, .06) + bl * .03;
  c *= g.mis.x;
  let q = uv - .5;
  c *= 1. - dot(q, q) * .55;
  c = tmap(c);
  let l0 = dot(c, vec3f(.2126, .7152, .0722));
  let l = mix(l0, l0 * l0 * (3. - 2. * l0), .55);
  c *= l / max(l0, 1e-4);
  c = mix(c, vec3f(l), ss(.55, 1., l) * .1);
  c = mix(vec3f(l), c, .93) + vec3f(.0025, .002, .0025);
  c = pow(max(c, vec3f(0.)), vec3f(1. / 2.2));
  return vec4f(c, 1.);
}
`;
