// ---------- shared: uniforms, resources, noise, sdf, lighting, fog ----------
struct U {
  vp: mat4x4f,
  cam: vec4f,    // xyz pos, w time
  right: vec4f,  // w tanX
  up: vec4f,     // w tanY
  fwd: vec4f,    // w near
  res: vec4f,    // w h 1/w 1/h
  misc: vec4f,   // dt, nan-debug, pixAngle, torch
  outr: vec4f,   // 1/outW, 1/outH, outW, outH
};
@group(0) @binding(0) var<uniform> u: U;
@group(0) @binding(1) var smp: sampler;   // linear repeat, mips
@group(0) @binding(2) var noiseT: texture_3d<f32>;
@group(0) @binding(3) var sdfT: texture_3d<f32>;
@group(0) @binding(4) var shadowT: texture_2d<f32>;
@group(0) @binding(5) var causT: texture_2d<f32>;
@group(0) @binding(6) var smpC: sampler;  // linear clamp
@group(0) @binding(7) var shipT: texture_3d<f32>;
@group(0) @binding(8) var shipA: texture_3d<f32>;
@group(0) @binding(9) var shadow2T: texture_2d<f32>;

const PI = 3.14159265;
const WMIN = vec3f(-256.0, -84.0, -256.0);
const WSZ = vec3f(512.0, 100.0, 512.0);
const LDIR = vec3f(0.2873, 0.9387, 0.1915);          // toward sun (refracted)
const KABS = vec3f(0.04, 0.022, 0.016);               // sunlight absorption per metre
const SIG = vec3f(0.04, 0.019, 0.0155);              // view extinction per metre
const SUNC = vec3f(1.0, 0.93, 0.80) * 7.0;
const SHIP_C = vec3f(-80.0, -38.3, 66.0);
const SHIP_YAW = 0.6; const SHIP_ROLL = 0.11; const SHIP_PITCH = -0.03;
const SMIN = vec3f(-34.0, -8.5, -10.5);
const SSZ = vec3f(68.0, 40.0, 21.0);
const SH2 = 84.0;   // extent (m) of the high-resolution ship shadow cascade
const FLUKE_C = vec3f(-30.0, -41.0, -95.0);
const FAR = 230.0;

fn hash11(n: f32) -> f32 { return fract(sin(n * 127.1) * 43758.5453); }
fn hash12(p: vec2f) -> f32 { let q = fract(p * vec2f(123.34, 456.21)); let r = q + dot(q, q + 45.32); return fract(r.x * r.y); }
fn hash31(p: vec3f) -> f32 { var q = fract(p * vec3f(0.1031, 0.1030, 0.0973)); q += dot(q, q.yxz + 33.33); return fract((q.x + q.y) * q.z); }
fn hashu(x: u32) -> u32 { var v = x * 747796405u + 2891336453u; v = ((v >> ((v >> 28u) + 4u)) ^ v) * 277803737u; return (v >> 22u) ^ v; }
fn rnd(s: u32) -> f32 { return f32(hashu(s)) * (1.0 / 4294967296.0); }

// texture noise: unit-cell gradient noise (r,g), worley F1 (b), worley edge (a); 0..1
fn nz(p: vec3f) -> vec4f { return textureSampleLevel(noiseT, smp, p * (1.0 / 32.0), 0.0); }
fn nzl(p: vec3f, l: f32) -> vec4f { return textureSampleLevel(noiseT, smp, p * (1.0 / 32.0), l); }

fn rot2(a: f32) -> mat2x2f { let c = cos(a); let s = sin(a); return mat2x2f(c, s, -s, c); }
fn sat(x: f32) -> f32 { return clamp(x, 0.0, 1.0); }

// ---------- sdf primitives ----------
fn sdBox(p: vec3f, b: vec3f) -> f32 { let q = abs(p) - b; return length(max(q, vec3f(0.0))) + min(max(q.x, max(q.y, q.z)), 0.0); }
fn sdCapsule(p: vec3f, a: vec3f, b: vec3f, r: f32) -> f32 { let pa = p - a; let ba = b - a; let h = sat(dot(pa, ba) / dot(ba, ba)); return length(pa - ba * h) - r; }
fn sdEll(p: vec3f, r: vec3f) -> f32 { let k0 = length(p / r); let k1 = length(p / (r * r)); return k0 * (k0 - 1.0) / max(k1, 1e-5); }
fn smin(a: f32, b: f32, k: f32) -> f32 { let h = sat(0.5 + 0.5 * (b - a) / k); return mix(b, a, h) - k * h * (1.0 - h); }
fn smax(a: f32, b: f32, k: f32) -> f32 { return -smin(-a, -b, k); }

// ---------- set pieces (analytic, evaluated only inside their bounds) ----------
fn shipLocal(p: vec3f) -> vec3f {
  var q = p - SHIP_C;
  let a = rot2(SHIP_YAW) * q.xz; q = vec3f(a.x, q.y, a.y);     // heading
  let b = rot2(SHIP_ROLL) * q.zy; q = vec3f(q.x, b.y, b.x);    // list
  let c = rot2(SHIP_PITCH) * q.xy; return vec3f(c.x, c.y, q.z);
}
fn shipWorld(l: vec3f) -> vec3f {
  let a = rot2(-SHIP_PITCH) * l.xy;
  let b = rot2(-SHIP_ROLL) * vec2f(l.z, a.y);
  let w = rot2(-SHIP_YAW) * vec2f(a.x, b.x);
  return SHIP_C + vec3f(w.x, b.y, w.y);
}
// galleon: baked 0.125 m distance volume in ship-local space (see bake.wgsl: shipSDF)
fn sdShipL(q: vec3f) -> f32 {
  let uvw = (q - SMIN) / SSZ;
  let o = max(abs(uvw - 0.5) - 0.5, vec3f(0.0)) * SSZ;
  return textureSampleLevel(shipT, smpC, uvw, 0.0).r + length(o);
}
// sky visibility inside/around the ship (1 = open water)
fn shipVis(p: vec3f) -> f32 {
  let uvw = (shipLocal(p) - SMIN) / SSZ;
  if (any(uvw < vec3f(0.0)) || any(uvw > vec3f(1.0))) { return 1.0; }
  return textureSampleLevel(shipA, smpC, uvw, 0.0).r;
}
fn flukeLocal(p: vec3f) -> vec3f { var q = p - FLUKE_C; let a = rot2(0.81) * q.xz; return vec3f(a.x, q.y, a.y) * (1.0 / 1.4); }
fn sdFluke(p: vec3f) -> vec2f {
  let q = flukeLocal(p);
  // plinth
  var d = sdBox(q - vec3f(0.0, -0.8, 0.0), vec3f(5.0, 1.8, 5.0)) - 0.4;
  d = min(d, sdBox(q - vec3f(0.0, 1.4, 0.0), vec3f(3.6, 0.6, 3.6)) - 0.2);
  // tail stock rising and arching back (along +z)
  let s = sat((q.y - 1.5) / 13.0);
  let cz = -1.0 + 4.0 * s * s;                   // spine curve
  let rr = mix(2.1, 0.75, s);
  let stem = length(vec2f(q.x, (q.z - cz) * 1.25)) - rr;
  d = smin(d, max(stem, max(1.5 - q.y, q.y - 14.8)), 0.8);
  // fluke: two swept lobes at top
  var f = q - vec3f(0.0, 15.2, 3.2);
  let rr2 = rot2(1.05) * f.yz; f = vec3f(f.x, rr2.x, rr2.y);
  f.y -= 0.12 * f.x * f.x;
  let ax = abs(f.x);
  let sweep = f.z + 0.11 * ax * ax * 0.5 - 0.2 * ax;  // swept-back
  var lobe2 = vec2f(ax - 4.2, sweep * 1.9);
  let l = length(lobe2 / vec2f(4.6, 2.4)) - 1.0;
  let notch = length(vec2f(f.x, sweep + 1.8)) - 1.2;
  let fl2 = max(l * 1.8, -notch);
  let th = 0.55 * (1.0 - sat(ax / 9.0)) + 0.16;
  let fluke = max(fl2, abs(f.y + 0.06 * ax * ax * 0.3) - th);
  d = smin(d, fluke, 0.9);
  // carved grooves
  d += 0.03 * sin(q.y * 4.0 + q.x * 0.5) * smoothstep(3.0, 4.5, q.y) * (1.0 - smoothstep(12.5, 14.0, q.y));
  return vec2f(d * 1.4, 3.0);
}

// ---------- baked terrain sampling ----------
fn sdfTex(p: vec3f) -> f32 {
  let uvw = (p - WMIN) / WSZ;
  let o = max(abs(uvw - 0.5) - 0.5, vec3f(0.0)) * WSZ;
  return textureSampleLevel(sdfT, smpC, uvw, 0.0).r + length(o);
}
fn detail(p: vec3f) -> f32 {
  let a = nz(p * 0.55).g;
  let b = nz(p * 1.7 + 11.0).r;
  return (a - 0.5) * 0.7 + (0.5 - abs(b - 0.5) * 2.0) * 0.14 - 0.07 * (1.0 - nz(p * 0.21).b);
}
fn mapT(p: vec3f) -> f32 {
  let d = sdfTex(p);
  if (d > 3.0) { return d; }
  return d + detail(p);
}
// full scene map: x = distance, y = material (1 rock, 2 ship, 3 fluke)
fn mapS(p: vec3f) -> vec2f {
  var r = vec2f(mapT(p), 1.0);
  let qs = p - SHIP_C - vec3f(0.0, 11.0, 0.0);
  if (dot(qs, qs) < 42.0 * 42.0) { let s = sdShipL(shipLocal(p)); if (s < r.x) { r = vec2f(s, 2.0); } }
  let qf = p - FLUKE_C - vec3f(0.0, 11.0, 0.0);
  if (dot(qf, qf) < 24.0 * 24.0) { let s = sdFluke(p); if (s.x < r.x) { r = s; } }
  return r;
}
fn mapD(p: vec3f) -> f32 { return mapS(p).x; }

// ---------- light space / shadow ----------
fn lightUV(p: vec3f) -> vec3f {
  let ly = normalize(cross(LDIR, vec3f(1.0, 0.0, 0.0)));
  let lx = cross(ly, LDIR);
  return vec3f(dot(p, lx) / 620.0 + 0.5, dot(p, ly) / 620.0 + 0.5, dot(p, LDIR));
}
fn shadowAt(p: vec3f) -> f32 {
  let l = lightUV(p);
  let w = textureSampleLevel(shadowT, smpC, l.xy, 0.0).r;
  return smoothstep(-2.2, 0.2, l.z - w);
}
// normal-offset 4-tap PCF for lit surfaces; high-res cascade around the ship
fn shadowN(p: vec3f, n: vec3f) -> f32 {
  let lc = lightUV(SHIP_C + vec3f(0.0, 4.0, 0.0));
  let l0 = lightUV(p + n * 0.1 + LDIR * 0.08);
  let u2 = (l0.xy - lc.xy) * (620.0 / SH2) + 0.5;
  let e2 = max(abs(u2.x - 0.5), abs(u2.y - 0.5));
  var s2 = 1.0;
  if (e2 < 0.5) {
    let o = 0.6 / 2048.0; var s = 0.0;
    for (var k = 0; k < 4; k++) {
      let d = vec2f(select(-o, o, (k & 1) == 1), select(-o, o, k > 1));
      s += smoothstep(-0.35, 0.02, l0.z - textureSampleLevel(shadow2T, smpC, u2 + d, 0.0).r);
    }
    s2 = s * 0.25;
    if (e2 < 0.44) { return s2; }
  }
  let l = lightUV(p + n * 0.7 + LDIR * 0.4);
  let o = 0.9 / 1024.0;
  var s = 0.0;
  for (var k = 0; k < 4; k++) {
    let d = vec2f(select(-o, o, (k & 1) == 1), select(-o, o, k > 1));
    s += smoothstep(-3.0, 0.4, l.z - textureSampleLevel(shadowT, smpC, l.xy + d, 0.0).r);
  }
  return mix(s2, s * 0.25, smoothstep(0.44, 0.5, e2));
}
// single tap, both cascades (volumetrics)
fn shadowV(p: vec3f) -> f32 {
  let l = lightUV(p);
  let lc = lightUV(SHIP_C + vec3f(0.0, 4.0, 0.0));
  let u2 = (l.xy - lc.xy) * (620.0 / SH2) + 0.5;
  if (max(abs(u2.x - 0.5), abs(u2.y - 0.5)) < 0.5) { return smoothstep(-0.5, 0.0, l.z - textureSampleLevel(shadow2T, smpC, u2, 0.0).r); }
  return smoothstep(-2.2, 0.2, l.z - textureSampleLevel(shadowT, smpC, l.xy, 0.0).r);
}

// ---------- caustics ----------
fn caustic(p: vec3f, foot: f32) -> vec3f {
  let t = u.cam.w;
  let s = p.xz - LDIR.xz * (p.y / LDIR.y);
  let lod = log2(max(foot * 512.0 / 15.0, 1.0));
  let u1 = s * (1.0 / 15.0) + vec2f(t * 0.011, t * 0.007);
  let u2 = (rot2(1.1) * s) * (1.0 / 17.5) + vec2f(-t * 0.008, t * 0.012);
  let o = vec2f(0.0015, 0.0);
  var c: vec3f;
  c.r = min(textureSampleLevel(causT, smp, u1 + o, lod).r, textureSampleLevel(causT, smp, u2 + o, lod).r);
  c.g = min(textureSampleLevel(causT, smp, u1, lod).r, textureSampleLevel(causT, smp, u2, lod).r);
  c.b = min(textureSampleLevel(causT, smp, u1 - o, lod).r, textureSampleLevel(causT, smp, u2 - o, lod).r);
  let depthFade = exp(p.y * 0.022);
  return c * c * 2.2 * depthFade;
}

fn sunAt(y: f32) -> vec3f { return SUNC * exp(-KABS * max(-y, 0.0) / LDIR.y); }
fn ambAt(y: f32, ny: f32) -> vec3f {
  let up = vec3f(0.22, 0.40, 0.46) * exp(y * vec3f(0.03, 0.023, 0.019)) * 1.5;
  let dn = vec3f(0.02, 0.04, 0.07) * exp(y * 0.012);
  return mix(dn, up, ny * 0.5 + 0.5);
}

// inscatter colour seen along direction rd from camera height y
fn fogCol(y: f32, rd: vec3f) -> vec3f {
  let near = vec3f(0.05, 0.4, 0.48);
  let deep = vec3f(0.002, 0.016, 0.075);
  let h = exp(min(y, 0.0) * 0.04 + rd.y * 1.7 - 0.85);
  var c = mix(deep, near, sat(h));
  let mu = dot(rd, LDIR);
  let g = 0.72;
  let hg = (1.0 - g * g) / pow(1.0 + g * g - 2.0 * g * mu, 1.5) * 0.03;
  c += vec3f(0.10, 0.38, 0.40) * hg * exp(y * 0.045);
  return c;
}
fn applyFog(col: vec3f, ro: vec3f, rd: vec3f, t: f32) -> vec3f {
  let ym = min(ro.y + rd.y * min(t, 50.0) * 0.5, -1.0);
  let T = exp(-SIG * t * (1.0 + max(-ym - 30.0, 0.0) * 0.012));
  // inside the wreck the water column is unlit: suppress near-field inscatter
  let fm = mix(max(shipVis(ro), 0.04), 1.0, sat(t / 30.0));
  return col * T + fogCol(ym, rd) * (1.0 - T) * fm;
}

// generic lit surface; returns radiance before fog
fn lightSurf(p: vec3f, n: vec3f, alb: vec3f, ao: f32, foot: f32, trans: f32) -> vec3f {
  return lightSurfS(p, n, alb, ao, foot, trans, shadowN(p, n));
}
// raymarched soft shadow through the scene SDF (contact-hardening penumbra), blended
// into the baked cascades with distance from the camera; used for terrain/ship/fluke
fn softShadow(p: vec3f, n: vec3f) -> f32 {
  let dc = length(p - u.cam.xyz);
  let far = shadowN(p, n);
  if (dc > 55.0) { return far; }
  let o = p + n * 0.14;
  var res = 1.0; var t = 0.2; var ph = 1e10;
  for (var i = 0; i < 40; i++) {
    let h = mapD(o + LDIR * t);
    let y = h * h / (2.0 * ph);
    let d = sqrt(max(h * h - y * y, 0.0));
    res = min(res, 7.0 * d / max(t - y, 1e-3));
    ph = h;
    t += clamp(h * 0.9, 0.04, 3.0);
    if (res < 0.002 || t > 45.0) { break; }
  }
  res = smoothstep(0.0, 1.0, sat(res));
  // occluders beyond the march range (mesas, canyon walls) come from the cascade at the march end
  let endv = shadowV(o + LDIR * min(t, 45.0));
  return mix(res * endv, far, smoothstep(40.0, 55.0, dc));
}
fn lightSurfS(p: vec3f, n: vec3f, alb: vec3f, ao: f32, foot: f32, trans: f32, sh: f32) -> vec3f {
  let ndl = dot(n, LDIR);
  let sun = sunAt(p.y) * sh;
  let cau = caustic(p, foot);
  let diff = max(ndl, 0.0) * (0.25 + cau) + trans * max(-ndl, 0.0) * 0.35 * (0.6 + min(cau, vec3f(1.0)) * 0.4);
  let amb = ambAt(p.y, n.y) * ao;
  return alb * (sun * diff * 0.6 + amb + torch(p, n));
}
// diver's torch: camera-mounted spot, inverse-square, two-way water absorption
fn torchPos() -> vec3f { return u.cam.xyz + u.right.xyz * 0.32 - u.up.xyz * 0.22; }
fn torchAt(p: vec3f) -> vec3f {
  let tv = p - torchPos(); let d2 = dot(tv, tv); let d = sqrt(d2);
  let ca = dot(tv / max(d, 1e-3), normalize(u.fwd.xyz + u.up.xyz * 0.03 - u.right.xyz * 0.015));
  let cone = smoothstep(0.86, 0.985, ca) * 0.85 + smoothstep(0.6, 0.9, ca) * 0.15;
  return vec3f(1.0, 0.93, 0.8) * (u.misc.w * 26.0 * cone / (1.0 + d2)) * exp(-SIG * 2.0 * d);
}
fn torch(p: vec3f, n: vec3f) -> vec3f {
  if (u.misc.w <= 0.0) { return vec3f(0.0); }
  let tv = normalize(torchPos() - p);
  return torchAt(p) * max(dot(n, tv), 0.0);
}

// thin-film-ish iridescence palette
fn irid(x: f32) -> vec3f { return 0.5 + 0.5 * cos(6.2832 * (x + vec3f(0.0, 0.33, 0.67))); }

fn mossMask(p: vec3f) -> f32 {
  let a = nz(vec3f(p.xz * 0.028, 2.0)).r;
  let b = nz(vec3f(p.xz * 0.11, 5.0)).g;
  return smoothstep(0.56, 0.66, a + (b - 0.5) * 0.25);
}
fn kelpZone(p: vec3f) -> f32 {
  let a = 1.0 - smoothstep(60.0, 95.0, length(p.xz - vec2f(-12.0, 8.0)));
  let b = 1.0 - smoothstep(35.0, 60.0, length(p.xz - vec2f(-92.0, 92.0)));
  return max(a, b);
}

fn badf(x: f32) -> bool { return (bitcast<u32>(x) & 0x7f800000u) == 0x7f800000u; }
fn bad3(c: vec3f) -> bool { return badf(c.x) || badf(c.y) || badf(c.z); }
fn fin3(c: vec3f) -> vec3f { return select(c, vec3f(0.0), bad3(c)); }
