// ============================================================================
// above the surface: the swell with the low sun on it, sky and clouds, islands past the edge of the map, gulls. While the
// eye is out of the water this one full-screen pass stands in for the whole underwater scene.
// Everything here is worked out per pixel: waves and hills are marched, clouds are lit volumes.
// ============================================================================
const W_AIR = S_B + /*wgsl*/`
struct VO { @builtin(position) cp: vec4f, @location(0) wp: vec3f, @location(1) uv: vec2f };
@vertex fn vs(@builtin(vertex_index) i: u32) -> VO {
  var o: VO; let p = vec2f(f32(i & 1u), f32(i >> 1u)) * 2. - 1.;
  o.wp = g.fwd.xyz + g.right.xyz * (p.x * g.right.w) + g.up.xyz * (p.y * g.up.w); o.uv = p * vec2f(g.right.w, g.up.w); o.cp = vec4f(p, 1e-7, 1.); return o;
}
fn ha(p: vec3f) -> f32 { var q = fract(p * vec3f(.1031, .1030, .0973)); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
fn vn3(p: vec3f) -> f32 {
  let i = floor(p); let f = fract(p); let u = f * f * (3. - 2. * f); let e = vec2f(0., 1.);
  return mix(mix(mix(ha(i), ha(i + e.yxx), u.x), mix(ha(i + e.xyx), ha(i + e.yyx), u.x), u.y), mix(mix(ha(i + e.xxy), ha(i + e.yxy), u.x), mix(ha(i + e.xyy), ha(i + 1.), u.x), u.y), u.z);
}
fn vn2(p: vec2f) -> f32 {
  let i = floor(p); let f = fract(p); let u = f * f * (3. - 2. * f); let e = vec2f(0., 1.);
  return mix(mix(ha(vec3f(i, 7.)), ha(vec3f(i + e.yx, 7.)), u.x), mix(ha(vec3f(i + e.xy, 7.)), ha(vec3f(i + 1., 7.)), u.x), u.y);
}
const RT = mat2x2f(.8, .6, -.6, .8);
fn fb2(p0: vec2f, n: i32) -> f32 { var p = p0; var a = .5; var s = 0.; for (var i = 0; i < n; i++) { s += a * vn2(p); p = RT * p * 2.03 + 17.3; a *= .5; } return s; }
// clear sky
fn dome(rd: vec3f) -> vec3f {
  let h = max(rd.y, 0.); let mu = max(dot(rd, g.sa.xyz), 0.); let D = g.wx.z; let st = g.sn.w;
  var c = mix(vec3f(.66, .86, 1.04), vec3f(.075, .29, .80), 1. - exp(-h * 3.4)) * D;
  c = mix(c, vec3f(1.35, .93, .60) * min(D * 1.6, 1.), exp(-h * 8.) * min((.12 + .72 * pow(mu, 3.)) * g.wx.x, .92));
  c += vec3f(1., .68, .36) * g.sn.rgb * (.32 * pow(mu, 9.) + .6 * pow(mu, 90.));
  c += (vec3f(.012, .020, .042) + vec3f(.018, .028, .045) * exp(-h * 4.)) * (1. - D);
  c = mix(c, vec3f(.30, .345, .385) * (.55 + .45 * exp(-h * 3.)) * (D + .045), st * .93);
  return c + vec3f(.10, .12, .17) * g.sa.w;
}
fn stars(rd: vec3f) -> vec3f {
  let k = (1. - g.wx.z) * (1. - g.sn.w) * ss(.0, .16, rd.y); if (k < .01) { return vec3f(0.); }
  var s = 0.; for (var i = 0; i < 2; i++) { let p = rd * select(95., 170., i == 1); let c = floor(p); let r = ha(c + 7.); if (r > .955) { let q = fract(p) - .3 - .4 * vec3f(ha(c + 11.), ha(c + 23.), ha(c + 37.)); s += ss(.17, .0, length(q)) * (.12 + 1.9 * pow((r - .955) / .045, 4.)) * (.75 + .25 * sin(g.cam.w * (2. + r * 9.) + r * 400.)); } }
  let b = rd - vec3f(.42, .55, .72) * dot(rd, vec3f(.42, .55, .72)); let mw = ss(.34, .0, abs(dot(rd, normalize(vec3f(.8, .1, -.55))))) * fb2(b.xz * 5. + 3., 5);
  return k * (vec3f(.80, .88, 1.) * s * 1.1 + vec3f(.022, .026, .038) * mw * mw * 7.);
}
fn cloudD(p: vec3f, fine: bool) -> f32 {
  let h = (p.y - 1300.) / 1500.; if (h < 0. || h > 1.) { return 0.; }
  let q = p.xz + vec2f(4., 2.) * g.cam.w; let cv = fb2(q / 2900. + 3.7, 3);
  var d = ss(.47 - .40 * g.wv.z, .72 - .42 * g.wv.z, cv) * ss(0., .07, h) - h * .92; if (d <= 0.) { return 0.; }
  let r = vec3f(q.x, p.y, q.y); d -= (1. - vn3(r / 330.)) * .24 + (1. - vn3(r / 128.)) * .12; if (fine) { d -= (1. - vn3(r / 47.)) * .07; if (${HIQ} && d > 0.) { d -= (1. - vn3(r / 19.)) * .045; } }
  return sat(d * 2.6);
}
// cumulus: rgb already lit, a = how much of the sky still shows
fn clouds(rd: vec3f, j: f32) -> vec4f {
  if (rd.y < .035) { return vec4f(0., 0., 0., 1.); }
  let N = select(${HIQ ? 46 : 40}, 28, LOW); let t0 = 1300. / rd.y; let t1 = min(2500. / rd.y, t0 + 7500.); let st = (t1 - t0) / f32(N);
  var T = 1.; var c = vec3f(0.); let mu = dot(rd, g.sa.xyz); let clr = ss(.945, .995, mu) * (1. - g.sn.w); let ph = .55 + .9 * pow(max(mu, 0.), 5.) + .7 * pow(max(mu, 0.), 40.);
  for (var i = 0; i < N; i++) {
    let p = rd * (t0 + (f32(i) + j) * st) + vec3f(g.cam.x, 0., g.cam.z); let d = cloudD(p, true) - clr; if (d <= .004) { continue; }
    let l = cloudD(p + g.sa.xyz * 90., false) * 90. + cloudD(p + g.sa.xyz * 260., false) * 200. + cloudD(p + g.sa.xyz * 600., false) * 320.;
    let li = exp(-l * .011) + .32 * exp(-l * .0028); let hh = (p.y - 1300.) / 1500.;
    let s = vec3f(2.9, 2.25, 1.55) * g.sn.rgb * li * ph * (1. - .45 * exp(-d * 5.)) + mix(vec3f(.42, .50, .66), vec3f(.62, .78, 1.02), hh) * g.dn.rgb * (1. - .25 * g.sn.w) + vec3f(.30, .36, .54) * g.sa.w * vn3(p / 700.);
    let e = exp(-d * st * .0105); c += T * (1. - e) * s; T *= e; if (T < .02) { break; }
  }
  let f = exp(-t0 / 15000.); return vec4f(mix(dome(rd) * (1. - T), c, f), T);
}
fn sky(rd: vec3f, j: f32) -> vec3f {
  var c = dome(rd) + stars(rd); let mu = max(dot(rd, g.sa.xyz), 0.);
  if (rd.y > .03) { let q = rd.xz / (rd.y + .12) * 2.1; let w = fb2(vec2f(q.x * .5 + q.y * .3, q.y * 1.7 - q.x * .8) + vn2(q * .7) * 1.4, 5); c = mix(c, vec3f(1., .95, .9) * g.dn.rgb, ss(.5, .85, w) * .42 * ss(.03, .25, rd.y)); }
  c += vec3f(1., .86, .62) * g.sn.rgb * (ss(.99985, .99993, mu) * 34. + pow(mu, 1400.) * 5.);
  c = mix(c, vec3f(1.15, 1.18, 1.12) * (.62 + .5 * vn2((rd.xz - g.sa.xz) * 130. + 5.)), ss(.99955, .99966, mu) * ss(.25, .05, g.wx.z) * (1. - g.sn.w)); // the moon
  let k = clouds(rd, j); c = c * k.a + k.rgb;
  if (g.sa.w > .01) { // a bolt under the clouds
    var a = atan2(rd.x, -rd.z) - g.wx.w; a -= 6.2831853 * round(a / 6.2831853); let y = rd.y; let w = abs(a - (vn2(vec2f(y * 11., g.wx.w * 50.)) - .5) * .16 - (vn2(vec2f(y * 41., g.wx.w * 90.)) - .5) * .045 - (vn2(vec2f(y * 170., 3.)) - .5) * .016);
    c += vec3f(.75, .82, 1.) * (exp(-w * 800.) * 26. + exp(-w * 45.) * .9) * ss(.32, .24, y) * g.sa.w;
  }
  return c;
}
// the swell: sharp-crested trains from all quarters, each pushed along by the ones before; 0 at the highest crest
fn wh() -> f32 { return 1.9 + 2.3 * g.wv.y; }
var<private> shoal: bool = false; // near enough to the island for its shallows to matter
fn sea(p0: vec2f, n: i32) -> f32 {
  var p = p0; var a = 1.; var k = .155; var th = .6; var s = 0.; var w = 0.;
  for (var i = 0; i < n; i++) {
    let d = vec2f(cos(th), sin(th)); let x = dot(d, p) * k + g.cam.w * sqrt(9.8 * k) * .9 + f32(i) * 1.9; let e = exp(sin(x) - 1.);
    p -= d * (e * cos(x) * a * .34 / k); s += e * a; w += a; a *= .825; k *= 1.2; th += 2.17;
  }
  s = (s / w - 1.) * wh(); if (shoal && lin(p0)) { s = mix(s, s * .13 - .05, ss(-18., -1.5, lh0(p0))); } return s;
}
struct IL { c: vec2f, r: f32, h: f32 };
const ISL = array<IL, 8>(IL(vec2f(3300., -5200.), 1900., 760.), IL(vec2f(6900., -2500.), 1200., 300.), IL(vec2f(1300., -6300.), 1300., 380.), IL(vec2f(-4700., -4200.), 1500., 470.),
  IL(vec2f(-5400., 1500.), 2000., 900.), IL(vec2f(-3100., 5600.), 1300., 340.), IL(vec2f(2700., 5300.), 1600., 540.), IL(vec2f(5700., 2300.), 1350., 420.));
fn land(p: vec2f, i: IL, n: i32) -> f32 {
  let q = (p - i.c) / i.r; let w = p / i.r * 2.3 + i.c * .01; let r = length(q * vec2f(1., 1.25)) + (vn2(w * 1.3) - .5) * .5; let b = ss(1., .05, r);
  var s = 0.; var a = .5; var u = w * 1.6; for (var k = 0; k < n; k++) { let v = 1. - abs(vn2(u) * 2. - 1.); s += a * v * v; u = RT * u * 2.1 + 5.1; a *= .5; }
  return i.h * b * (.16 * b + 1.15 * s * sqrt(b) ) - 10.;
}
fn islands(ro: vec3f, rd: vec3f, tm: f32) -> vec4f {
  var best = tm; var c = vec3f(0.); let fl = length(rd.xz); if (abs(rd.y) > .2) { return vec4f(0., 0., 0., -1.); }
  for (var k = 0; k < 8; k++) {
    let I = ISL[k]; let o = ro.xz - I.c; let d = rd.xz / fl; let b = dot(o, d); let q = b * b - dot(o, o) + I.r * I.r * 1.35; if (q < 0. || b > 0.) { continue; }
    let s = sqrt(q); let a = max(-b - s, 0.) / fl; let e = min((-b + s) / fl, best); if (e < a || (ro.y + rd.y * a > I.h * 1.2 && rd.y > 0.)) { continue; }
    let N = select(48, 26, LOW); let st = (e - a) / f32(N); var t = a; var pt = a; var hit = false;
    for (var i = 0; i < N; i++) { t += st; let p = ro + rd * t; if (p.y < land(p.xz, I, 4)) { hit = true; break; } pt = t; }
    if (!hit) { continue; }
    for (var i = 0; i < 6; i++) { let m = (pt + t) * .5; let p = ro + rd * m; if (p.y < land(p.xz, I, 4)) { t = m; } else { pt = m; } }
    if (t >= best) { continue; } best = t; let p = ro + rd * t;
    let E = 9.; let h0 = land(p.xz, I, 6); let n = normalize(vec3f(h0 - land(p.xz + vec2f(E, 0.), I, 6), E, h0 - land(p.xz + vec2f(0., E), I, 6)));
    let v = vn2(p.xz / 34.); let v2 = vn2(p.xz / 9.);
    var al = mix(vec3f(.050, .125, .024), vec3f(.15, .21, .045), v) * (.55 + .7 * v2);
    al = mix(al, vec3f(.27, .235, .19) * (.6 + .6 * vn2(vec2f(p.x + p.z, p.y * 7.) / 60.)), ss(.74, .55, n.y + (v - .5) * .16));
    al = mix(al, vec3f(.62, .53, .38), ss(9., 5., p.y + v * 3.)); al = mix(al, vec3f(.75, .8, .8), ss(1.7, .8, p.y + v2) * .8);
    let sh = ss(-40., 25., (p.y + g.sa.xyz.y * 160.) - land(p.xz + g.sa.xyz.xz * 160., I, 3));
    c = al * (vec3f(3.0, 2.35, 1.6) * g.sn.rgb * max(dot(n, g.sa.xyz), 0.) * (.25 + .75 * sh) + vec3f(.30, .42, .60) * g.dn.rgb * (.55 + .45 * n.y));
    c = mix(c, dome(normalize(vec3f(rd.x, .02, rd.z))) * vec3f(.86, .93, 1.), 1. - exp(-t * (1. + 2.2 * g.sn.w) / 7800.));
  }
  return vec4f(c, select(-1., best, best < tm));
}
// gulls wheeling over the place where the diver came up
fn gulls(ro: vec3f, rd: vec3f, c0: vec3f, tm: f32) -> vec3f {
  var c = c0; let t = g.cam.w; if (g.wx.z < .3 || g.sn.w > .6) { return c; } // gulls roost at night and sit out a storm
  for (var i = 0; i < 9; i++) {
    let f = f32(i); let w = .16 + .05 * fract(f * .618); let a = t * w * select(1., -1., i > 5) + f * 2.4; let R = 24. + 9. * f; let y = 13. + 5. * fract(f * .73) * 4. + 2. * sin(t * .3 + f);
    let b = vec3f(g.av.x + cos(a) * R, y, g.av.y + sin(a) * R) - ro; let L = dot(b, rd); if (L < 2. || L > tm) { continue; }
    let q = rd * L - b; if (dot(q, q) > 1.) { continue; }
    let hd = vec3f(-sin(a), 0., cos(a)) * select(1., -1., i > 5); let sd = normalize(cross(hd, vec3f(0., 1., 0.)) + vec3f(0., .35, 0.)); let up = cross(sd, hd);
    let gl = ss(-.2, .5, sin(t * .5 + f * 1.9)); let fl = sin(t * (7. + f * .3) + f) * gl * .5 + .12;
    // seen from anywhere: across the wings, along the body
    let vw = normalize(b); let sx = sd - vw * dot(sd, vw); let hx = hd - vw * dot(hd, vw); let ux = up - vw * dot(up, vw);
    let det = sx * 1.; let lx = max(length(det), .25); let u = dot(q, sx) / (lx * lx) / .62; let au = abs(u);
    if (au < 1.) {
      let ly = ux * (fl * (1.4 * au - 1.1 * au * au) * .75) - hx * (.16 * au * au); let e = q - sx * u * .62 - ly; let ch = length(hx) * .10 * (1. - au * .75) + .016;
      let wing = ss(ch + .012, ch, length(e)); let body = ss(.075, .055, length(vec2f(length(q - hx * clamp(dot(q, hx), -.2, .22)), 0.)));
      let k = max(wing, body); let wh0 = select(vec3f(.40, .43, .47), vec3f(.84, .85, .87), dot(up, vw) > 0. || body > wing); let hw = dot(q, hx); let col = mix(mix(wh0, vec3f(.10, .11, .12), ss(.78, .9, au) * (1. - body)), vec3f(.62, .36, .06), body * ss(.20, .24, hw)) * (.55 + .6 * max(dot(up, g.sa.xyz), 0.)) * g.dn.rgb; c = mix(c, col, k * .95); if (k > .5) { tOut = L; }
    }
  }
  return c;
}
var<private> tOut: f32 = 1e6;
fn ocean(ro: vec3f, rd: vec3f, t0: f32, j: f32) -> vec3f {
  var t = t0; let far = -(ro.y + wh() * .62) / rd.y;
  if (t0 < 700.) { let N = select(30, 16, LOW); for (var i = 0; i < N; i++) { let p = ro + rd * t; let d = p.y - sea(p.xz, 9); if (d < .002 * t || t > far * 2.6) { break; } t += d / (-rd.y + .42); } } t = mix(t, far, ss(350., 700., t));
  tOut = t;
  let p = ro + rd * t; let nf = select(26, 17, LOW); let e = max(.012, t * .0011); let h = sea(p.xz, nf); let oc = clamp(i32(27. - log2(1. + t * .16) * 2.6), 9, nf);
  let h0 = sea(p.xz, oc); let hx = sea(p.xz + vec2f(e, 0.), oc); let hz = sea(p.xz + vec2f(0., e), oc);
  let fl = ss(20., 2600., t); var n = normalize(vec3f((h0 - hx) / e, .62 + .5 * fl, (h0 - hz) / e));
  if (${HIQ} && t < 45.) { let q = p.xz * 5.2 + vec2f(1.3, .7) * g.cam.w; let q2 = p.zx * 11. - vec2f(.9, 1.6) * g.cam.w; n = normalize(n + vec3f(vn2(q) - .5 + .5 * (vn2(q2) - .5), 0., vn2(q + 31.) - .5 + .5 * (vn2(q2 + 17.) - .5)) * .13 * ss(45., 6., t)); } // cat's-paws
  if (g.wx.y > .01 && t < 34.) { let q = p.xz * 17.; let w = floor(g.cam.w * 9.); n = normalize(n + vec3f(vn2(q + w * 7.3) - .5, 0., vn2(q.yx + w * 3.1 + 40.) - .5) * .22 * g.wx.y * ss(34., 5., t)); } // pitted by rain
  // a slope facing away from the eye is hidden behind the one in front
  let fa = dot(n, rd); if (fa > -.02) { n = normalize(n - rd * (fa + .02)); }
  var R = reflect(rd, n); R.y = abs(R.y) + .012; R = normalize(R); let F = .02 + .98 * pow(1. - sat(dot(n, -rd)), 5.) * (1. - .35 * fl);
  var rf = dome(R); let cq = R.xz * (2000. / (R.y + .06)) + ro.xz + vec2f(4., 2.) * g.cam.w; rf = mix(rf, vec3f(1.15, 1.02, .9) * g.dn.rgb, (1. - g.sn.w) * ss(.44, .68, fb2(cq / 2900. + 3.7, 3)) * .55 * ss(.0, .2, R.y));
  let rs = max(dot(R, g.sa.xyz), 0.); let sp = vec3f(1., .80, .52) * g.sn.rgb * (1. - .9 * g.sn.w) * (pow(rs, mix(900., 60., sqrt(fl))) * mix(30., 3.4, sqrt(fl)) + pow(rs, 24.) * .30);
  let up = sat(1. + h / wh()); let mu = max(dot(rd, normalize(vec3f(g.sa.xyz.x, 0., g.sa.xyz.z))), 0.);
  var c = vec3f(.006, .082, .135) + vec3f(.016, .24, .225) * (up * up * (.35 + 1.2 * pow(mu, 3.)) * ss(420., 0., t)) + vec3f(.01, .055, .06) * max(dot(n, g.sa.xyz), 0.) * .8;
  c *= g.dn.rgb; var dp = 99.;
  if (shoal && lin(p.xz)) { // the shallows: sand and stones showing through, turquoise over the shelf
    dp = max(p.y - lhB(p.xz), 0.); let q = p.xz + rd.xz * dp * .6 + n.xz * dp * .5; let b = mix(vec3f(.60, .51, .37), vec3f(.13, .13, .09), ss(.52, .75, vn2(q * .11) * .6 + vn2(q * .5) * .4) * ss(.8, 5., dp)) * (.8 + .4 * vn2(q * 1.7)); let k = dp * (1. + .55 / max(-rd.y, .3));
    let ca = pow(max(1. - abs(vn2(q * .9 + g.cam.w * .35) - vn2(q * 1.1 - g.cam.w * .28 + 9.)) * 1.6, 0.), 7.) * ss(.2, 1.2, dp) * ss(9., 2., dp); let li = vec3f(2.4, 2.0, 1.5) * g.sn.rgb * max(g.sa.xyz.y, 0.) * (.75 + 1.1 * ca) + vec3f(.36, .48, .62) * g.dn.rgb;
    c = c * (1. - exp(-k * vec3f(.10, .16, .20))) + vec3f(.02, .20, .19) * g.dn.rgb * (1. - exp(-k * .28)) * exp(-k * .09) + b * li * exp(-k * vec3f(.42, .085, .06)) * ss(420., 160., t);
  }
  c = c * (1. - F * ss(.0, .25, dp)) + rf * F * ss(.0, .25, dp) + sp;
  // whitecaps, and the ring of foam left by the jump
  let fq = p.xz + vec2f(1.1, .5) * g.cam.w * .3; let fn1 = fb2(fq * 2.6 + .5 * vn2(fq * 1.1), 6);
  var fm = ss(.60 - .22 * g.wv.y, .80 - .16 * g.wv.y, up) * ss(.42, .66, fn1) * ss(.50, .72, vn2(fq / 21.)) * .8 * ss(600., 60., t);
  let dq = p.xz - g.av.xy; let r = length(dq); let s = g.av.z; let R1 = 1.2 + 3.4 * sqrt(s); fm = max(fm, (ss(1.6, 0., abs(r - R1)) * .9 + ss(R1, 0., r) * .6) * ss(.36, .60, fn1 + .22 * exp(-s)) * exp(-s * .22));
  if (dp < 6.) { let w = vn2(p.xz * .13) * 5.; let s1 = sin(dp * 2.1 + g.cam.w * .75 + w); fm = max(fm, ss(.80, .99, s1) * ss(3.2, .5, dp) * ss(.30, .56, fn1) * .85); fm = max(fm, ss(.26 + .16 * sin(g.cam.w * .75 + w), .02, dp) * ss(.24, .5, fn1) * .95); }
  c = mix(c, vec3f(1.0, .96, .90) * (.55 * g.dn.rgb + .6 * g.sn.rgb * max(dot(n, g.sa.xyz), 0.)), sat(fm));
  let hz2 = dome(normalize(vec3f(rd.x, .004, rd.z))); return mix(c, hz2, 1. - exp(-pow(t / 9000., 1.3)));
}
struct FO { @location(0) c: vec4f, @builtin(frag_depth) z: f32 };
@fragment fn fs(i: VO) -> FO {
  let rd = normalize(i.wp); let ro = vec3f(g.cam.x, max(g.cam.y, .06), g.cam.z); let j = ign(i.cp.xy); let ts = select(1e6, ro.y / max(-rd.y, 1e-6), rd.y < 0.);
  shoal = l.a.w > .5; var c: vec3f;
  if (shoal && rd.y < 0.) { let q = ro.xz + rd.xz * ts; if (lin(q) && lh0(q) > 2.) { var o: FO; o.c = vec4f(.1, .1, .08, 1.); o.z = 1e-7; return o; } } // the sea there lies under the island, whose ground covers this pixel
  let L = islands(ro, rd, min(ts, 1.2e4)); if (L.w > 0.) { c = L.rgb; } else if (rd.y < -.0004) { c = ocean(ro, rd, ts, j); } else { c = sky(rd, j); }
  if (rd.y > -.05) { c = gulls(ro, rd, c, tOut); }
  let rn = g.wx.y; if (rn > .01) { // rain far off: distance greys over, and showers hang slanting under the clouds (the drops themselves: vsRN in land.js)
    let hz = dome(normalize(vec3f(rd.x, .03, rd.z))); c = mix(c, hz, rn * (1. - exp(-min(select(tOut, L.w, L.w > 0.), 9e3) / 5200.)) * exp(-abs(rd.y) * 7.));
    if (rd.y > 0. && rd.y < .5) { let a = atan2(rd.x, -rd.z) + rd.y * .22; let f = vec2f(cos(a), sin(a)); let v = ss(.30, .90, vn2(f * 5.5 + g.cam.w * .006 + 40.)) * (.62 + .38 * vn2(vec2f(a * 46., rd.y * 2.2 + g.cam.w * .25))); c = mix(c, hz * .74, rn * v * .45 * ss(.5, .12, rd.y)); }
  }
  if (g.wv.w > .01) { // the bow: 42 degrees round the point opposite the sun, red outside; a fainter one, the other way about, at 52
    let a = degrees(acos(clamp(-dot(rd, g.sa.xyz), -1., 1.))); let q = vec2f((a - 40.3) / 2.2, (53.6 - a) / 3.2); let e = vec3f(.86, .50, .17);
    let b1 = exp(-pow((q.x - e) / vec3f(.21, .20, .19), vec3f(2.))); let b2 = exp(-pow((q.y - e) / vec3f(.23, .22, .21), vec3f(2.)));
    let k = g.wv.w * ss(150., 900., select(tOut, L.w, L.w > 0.)) * (.72 + .28 * vn2(rd.xz * 9. + g.cam.w * .02)) * ss(-.10, .02, rd.y);
    c = c * (1. - .10 * k * ss(42., 43.5, a) * ss(50.5, 49., a)) + g.sn.rgb * k * (vec3f(1., .86, .90) * (b1 * .60 + b2 * .19) + .055 * ss(41., 36., a) * ss(8., 34., a));
  }
  var o: FO; o.c = fin(c); o.z = select(1e-7, g.fwd.w / max(tOut * dot(rd, g.fwd.xyz), 1e-3), tOut < 9e5); return o;
}
`;
// ---------------------------------------------------------------- leaving the water and coming back
const AR = { dive: 0, was: 0, t: 9, wet: 0, top: 0, best: 0, auto: 0 };
// breaking the surface at speed: the scooter's push is gone, what is left carries the diver up and over
function leapOff(vx, vy, vz) { F[AIR] = 1; AR.top = 0; AR.auto = 1; F[VX] = vx * 0.72; F[VY] = 6 + (vy - 6) * 0.34; F[VZ] = vz * 0.72; }
function fly(dt, turn, mr, ax, az) {
  F[VX] += ax * 5 * dt; F[VZ] += az * 5 * dt; F[VY] -= 9.8 * dt; const k = 1 - 0.04 * dt; F[VX] *= k; F[VZ] *= k;
  if (inLand(F[CX], F[CZ])) { F[MX] = F[VX] * dt; F[MY] = F[VY] * dt; F[MZ] = F[VZ] * dt; hitV = 0; collide(); } else { F[CX] = clamp(F[CX] + F[VX] * dt, -2500, 2500); F[CZ] = clamp(F[CZ] + F[VZ] * dt, -2500, 2500); F[CY] += F[VY] * dt; }
  if (F[CY] > AR.top) AR.top = F[CY];
  // like a leaping fish the view levels at the top and tips over towards the water, until the mouse says otherwise
  const h = hypot(F[VX], F[VZ]), p = clamp(atan2(F[VY], h + 5), -0.75, 0.3) * (F[VY] < 0 ? 0.75 : 0.4) - 0.04; F[PIT] += (p - F[PIT]) * (1 - exp(-dt * 2.6 * AR.auto));
  if (!inLand(F[CX], F[CZ])) hitV = 0; F[NEARD] = -3; F[GRD] = 0; F[MX] = F[MY] = F[MZ] = 0; F[BST] *= exp(-dt * 0.35);
  // down on dry land: on foot from here
  if (inLand(F[CX], F[CZ]) && (F[CY] - 1.75 < landAt(F[CX], F[CZ]) || landSolid(F[CX], F[CY] - 1.45, F[CZ]) > 0) && landAt(F[CX], F[CZ]) > -2) { F[AIR] = 0; AR.dive = 0; F[SHK] = min(max(-F[VY], 0) * 0.05, 0.6); sfx |= 64; return camera(dt, turn, mr, 1, 0, 0); }
  if (F[CY] < -0.9 && F[VY] < 0) { F[AIR] = 0; if (AR.dive) { if (AR.dive > STAT.dive) STAT.dive = AR.dive; if (AR.dive > 6) toast(`${AR.dive.toFixed(0)} m dive`, 'Back in the water'); AR.top = 0; AR.dive = 0; } F[SHK] = 0.55; bubN = 46; bubT = 0; if (AR.top > STAT.leap) STAT.leap = AR.top; if (AR.top > AR.best + 0.05 && AR.top > 2) { AR.best = AR.top; toast(`${AR.top.toFixed(1)} m jump`, 'Your highest yet'); } }
  camera(dt, turn, mr, 1, F[BST], 0);
}
function airTick(dt) {
  const up = F[CY] > 0 ? 1 : 0; AR.t += dt; AR.wet *= exp(-dt * 0.55); if (up) UB[81] = 1;
  if (up !== AR.was) { AR.was = up; sfx |= F[AIR] ? 256 : 128; if (up) { AR.t = 0; AR.wet = F[AIR] ? 1 : 0.6; UB[124] = F[CX]; UB[125] = F[CZ]; } }
  UB[126] = AR.t; UB[127] = AR.wet;
}
