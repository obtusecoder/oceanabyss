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
  win: vec4f,    // streamed terrain window: min x, min z, max x, max z (world m)
  shc: vec4f,    // shadow-map light-space centre xyz
  anc: array<vec4f, 32>, // wildlife anchors: 0-9 fish schools, 10-15 rays, 16-31 creatures (xyz, radius)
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
struct Mon { m: array<vec4f, 8>, };
@group(0) @binding(10) var<uniform> mon: Mon;   // monuments: x, ground y, z, yaw (filled at startup)

const PI = 3.14159265;
// streamed terrain volume: 400 x 256 x 400 voxels of 0.8 m, toroidally addressed in x/z
const VOX = 0.8; const VNX = 400.0; const VNY = 256.0; const VY0 = -198.0;
const SHE = 330.0;  // extent (m) of the camera-following sun shadow map
const LDIR = vec3f(0.2873, 0.9387, 0.1915);          // toward sun (refracted)
const KABS = vec3f(0.04, 0.022, 0.016);               // sunlight absorption per metre
const SIG = vec3f(0.055, 0.026, 0.021);              // view extinction per metre
const SUNC = vec3f(1.0, 0.93, 0.80) * 7.0;
const SHIP_C = vec3f(420.0, -38.3, -560.0);
const SHIP_YAW = 0.6; const SHIP_ROLL = 0.11; const SHIP_PITCH = -0.03;
const SMIN = vec3f(-34.0, -8.5, -10.5);
const SSZ = vec3f(68.0, 40.0, 21.0);
const SH2 = 84.0;   // extent (m) of the high-resolution ship shadow cascade
const FLUKE_C = vec3f(-700.0, -41.0, 820.0);
const FAR = 160.0;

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
fn nrmz(v: vec3f, fb: vec3f) -> vec3f { let l = dot(v, v); return select(fb, v * inverseSqrt(l), l > 1e-14); }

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
fn shipFootW(xz: vec2f) -> f32 { // horizontal distance to the keel line
  let q = shipLocal(vec3f(xz.x, SHIP_C.y, xz.y));
  return length(vec2f(max(abs(q.x) - 26.0, 0.0), q.z));
}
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
  // stepped plinth with chamfered tiers and a carved band
  var d = sdBox(q - vec3f(0.0, -1.2, 0.0), vec3f(5.4, 1.5, 5.4)) - 0.08;
  d = min(d, sdBox(q - vec3f(0.0, 0.55, 0.0), vec3f(4.6, 0.35, 4.6)) - 0.06);
  d = min(d, sdBox(q - vec3f(0.0, 1.3, 0.0), vec3f(3.7, 0.45, 3.7)) - 0.05);
  d = max(d, -sdBox(vec3f(abs(q.x) - 5.48, q.y + 0.6, q.z), vec3f(0.06, 0.12, 6.0)));
  d = max(d, -sdBox(vec3f(q.x, q.y + 0.6, abs(q.z) - 5.48), vec3f(6.0, 0.12, 0.06)));
  // tail stock rising and arching back (along +z), laterally compressed with a dorsal keel
  let s = sat((q.y - 1.5) / 13.0);
  let cz = -1.0 + 4.0 * s * s;
  let rr = mix(2.0, 0.75, smoothstep(0.0, 0.8, s));
  let wide = 1.0 + 2.6 * smoothstep(0.72, 1.0, s) * smoothstep(0.72, 1.0, s);
  var stem = length(vec2f(q.x / (1.15 * wide) * 1.32, (q.z - cz) * 1.35)) - rr;
  stem = smin(stem, length(vec2f(q.x * 2.6, q.z - cz + rr * 0.75)) - rr * 0.55, 0.3);   // keel ridge
  d = smin(d, max(stem, max(1.5 - q.y, q.y - 15.0)), 0.5);
  // fluke: two long swept lobes with a sharp trailing edge and a median notch
  var f = q - vec3f(0.0, 15.3, 3.2);
  let rr2 = rot2(1.05) * f.yz; f = vec3f(f.x, rr2.x, rr2.y);
  f.y -= 0.09 * f.x * f.x;
  let ax = abs(f.x);
  let sweep = f.z + 0.075 * ax * ax - 0.15 * ax;
  let l = length(vec2f(ax - 5.2, sweep * 1.45) / vec2f(6.2, 2.6)) - 1.0;
  let notch = length(vec2f(f.x * 1.4, sweep + 2.25)) - 1.05;
  let fl2 = max(l * 2.0, -notch);
  let chord = sat((sweep + 2.2) / 4.0);                 // 0 at trailing edge -> 1 at leading edge
  let th = (0.62 * (1.0 - sat(ax / 11.0)) + 0.1) * (0.25 + 0.75 * smoothstep(0.0, 0.55, chord));
  let fluke = max(fl2, abs(f.y) - th);
  d = smin(d, fluke, 1.2);
  // chiselled facets along the stock
  d += 0.025 * sin(q.y * 4.0 + q.x * 0.5) * smoothstep(3.0, 4.5, q.y) * (1.0 - smoothstep(12.5, 14.0, q.y));
  return vec2f(d * 1.4 * 0.7, 3.0);
}

// ---------- baked terrain sampling ----------
fn sdfTex(p: vec3f) -> f32 {
  let yv = (p.y - VY0) / (VOX * VNY);
  let cy = clamp(yv, 0.5 / VNY, 1.0 - 0.5 / VNY);
  let d = textureSampleLevel(sdfT, smp, vec3f(p.x / (VOX * VNX), cy, p.z / (VOX * VNX)), 0.0).r;
  return d + (yv - cy) * (VOX * VNY);
}
// distance along ray (ro, rd) to leaving the streamed window (minus a margin)
fn winExit(ro: vec3f, rd: vec3f) -> f32 {
  let lo = u.win.xy + 4.0; let hi = u.win.zw - 4.0;
  let inv = 1.0 / select(rd.xz, vec2f(1e-6), abs(rd.xz) < vec2f(1e-6));
  let t1 = (lo - ro.xz) * inv; let t2 = (hi - ro.xz) * inv;
  let tm = max(t1, t2);
  return max(min(tm.x, tm.y), 0.0);
}
fn detail(p: vec3f) -> f32 {
  let a = nz(p * 0.55).g;
  let b = nz(p * 1.7 + 11.0).r;
  return (a - 0.5) * 0.24 + (0.5 - abs(b - 0.5) * 2.0) * 0.06 - 0.03 * (1.0 - nz(p * 0.21).b);
}
fn mapT(p: vec3f) -> f32 {
  let d = sdfTex(p);
  if (d > 3.0) { return d; }
  let df = 1.0 - smoothstep(22.0, 55.0, distance(p, u.cam.xyz));
  if (df <= 0.0) { return d; }
  return d + detail(p) * df;
}
// full scene map: x = distance, y = material (1 rock, 2 ship, 3 fluke)
fn mapS(p: vec3f) -> vec2f {
  var r = vec2f(mapT(p), 1.0);
  let qs = p - SHIP_C - vec3f(0.0, 11.0, 0.0);
  if (dot(qs, qs) < 42.0 * 42.0) { let s = sdShipL(shipLocal(p)); if (s < r.x) { r = vec2f(s, 2.0); } }
  let qf = p - FLUKE_C - vec3f(0.0, 11.0, 0.0);
  if (dot(qf, qf) < 24.0 * 24.0) { let s = sdFluke(p); if (s.x < r.x) { r = s; } }
  for (var i = 0u; i < 6u; i++) {
    let c = mon.m[i];
    let q0 = p - vec3f(c.x, c.y + MONR[i].y, c.z);
    if (dot(q0, q0) < MONR[i].x * MONR[i].x) {
      let q1 = p - c.xyz;
      let rq = rot2(c.w) * q1.xz;
      let s = sdMonument(i, vec3f(rq.x, q1.y, rq.y), p);
      if (s < r.x) { r = vec2f(s, 4.0 + f32(i)); }
    }
  }
  return r;
}
fn mapD(p: vec3f) -> f32 { return mapS(p).x; }

// ---------- light space / shadow ----------
fn lightUV(p: vec3f) -> vec3f {
  let ly = normalize(cross(LDIR, vec3f(1.0, 0.0, 0.0)));
  let lx = cross(ly, LDIR);
  let q = p - u.shc.xyz;
  return vec3f(dot(q, lx) / SHE + 0.5, dot(q, ly) / SHE + 0.5, dot(p, LDIR));
}
fn shadowAt(p: vec3f) -> f32 {
  let l = lightUV(p);
  if (any(abs(l.xy - 0.5) > vec2f(0.495))) { return 1.0; }   // outside the map: lit (never smear its border)
  let w = textureSampleLevel(shadowT, smpC, l.xy, 0.0).r;
  return smoothstep(-2.6, -0.6, l.z - w);
}
// normal-offset 4-tap PCF for lit surfaces; high-res cascade around the ship
fn shadowN(p: vec3f, n: vec3f) -> f32 {
  let lc = lightUV(SHIP_C + vec3f(0.0, 4.0, 0.0));
  let l0 = lightUV(p + n * 0.1 + LDIR * 0.08);
  let u2 = (l0.xy - lc.xy) * (SHE / SH2) + 0.5;
  let e2 = max(abs(u2.x - 0.5), abs(u2.y - 0.5));
  var s2 = 1.0;
  if (e2 < 0.5) {
    let o = 0.6 / 2048.0; var s = 0.0;
    for (var k = 0; k < 4; k++) {
      let d = vec2f(select(-o, o, (k & 1) == 1), select(-o, o, k > 1));
      s += smoothstep(-0.5, -0.15, l0.z - textureSampleLevel(shadow2T, smpC, u2 + d, 0.0).r);
    }
    s2 = s * 0.25;
    if (e2 < 0.44) { return s2; }
  }
  let l = lightUV(p + n * 0.7 + LDIR * 0.4);
  if (any(abs(l.xy - 0.5) > vec2f(0.495))) { return s2; }
  let o = 0.9 / 1024.0;
  var s = 0.0;
  for (var k = 0; k < 4; k++) {
    let d = vec2f(select(-o, o, (k & 1) == 1), select(-o, o, k > 1));
    s += smoothstep(-3.0, -0.6, l.z - textureSampleLevel(shadowT, smpC, l.xy + d, 0.0).r);
  }
  return mix(s2, s * 0.25, smoothstep(0.44, 0.5, e2));
}
// single tap, both cascades (volumetrics)
fn shadowV(p: vec3f) -> f32 {
  let l = lightUV(p);
  let lc = lightUV(SHIP_C + vec3f(0.0, 4.0, 0.0));
  let u2 = (l.xy - lc.xy) * (SHE / SH2) + 0.5;
  if (max(abs(u2.x - 0.5), abs(u2.y - 0.5)) < 0.5) { return smoothstep(-0.6, -0.15, l.z - textureSampleLevel(shadow2T, smpC, u2, 0.0).r); }
  if (any(abs(l.xy - 0.5) > vec2f(0.495))) { return 1.0; }
  return smoothstep(-2.6, -0.6, l.z - textureSampleLevel(shadowT, smpC, l.xy, 0.0).r);
}

// ---------- caustics ----------
fn caustic(p: vec3f, foot: f32) -> vec3f {
  let t = u.cam.w;
  let s = p.xz - LDIR.xz * (p.y / LDIR.y);
  let lod = log2(max(foot * 512.0 / 15.0, 1.0));
  let u1 = s * (1.0 / 15.0) + vec2f(t * 0.011, t * 0.007);
  let u2 = (rot2(1.1) * s) * (1.0 / 17.5) + vec2f(-t * 0.008, t * 0.012);
  let o = vec2f(0.0008, 0.0);
  var c: vec3f;
  c.r = min(textureSampleLevel(causT, smp, u1 + o, lod).r, textureSampleLevel(causT, smp, u2 + o, lod).r);
  c.g = min(textureSampleLevel(causT, smp, u1, lod).r, textureSampleLevel(causT, smp, u2, lod).r);
  c.b = min(textureSampleLevel(causT, smp, u1 - o, lod).r, textureSampleLevel(causT, smp, u2 - o, lod).r);
  let depthFade = exp(p.y * 0.022);
  return c * c * 2.2 * depthFade;
}

fn sunAt(y: f32) -> vec3f { return SUNC * exp(-KABS * max(-y, 0.0) / LDIR.y); }
// daylight reaching depth y (relative): below ~40 m it falls off towards darkness at the basin floor
fn depthLight(y: f32) -> f32 { return 0.04 + 0.96 * exp(min(y + 40.0, 0.0) / 28.0); }
fn ambAt(y: f32, ny: f32) -> vec3f {
  let up = vec3f(0.22, 0.40, 0.46) * exp(y * vec3f(0.03, 0.023, 0.019)) * 1.5;
  let dn = vec3f(0.02, 0.04, 0.07) * exp(y * 0.012);
  return mix(dn, up, ny * 0.5 + 0.5) * depthLight(y);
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
  return c * depthLight(y);
}
fn applyFog(col: vec3f, ro: vec3f, rd: vec3f, t: f32) -> vec3f {
  let ym = min(ro.y + rd.y * min(t, 50.0) * 0.5, -1.0);
  let T = exp(-SIG * t * (1.0 + max(-ym - 30.0, 0.0) * 0.003));
  // inside the wreck the water column is unlit: suppress near-field inscatter
  let fm = mix(max(shipVis(ro), 0.04), 1.0, sat(t / 30.0));
  let edge = min(winExit(ro, rd) - 6.0, 158.0);
  let ef = smoothstep(edge - 38.0, edge, t);
  return mix(col * T + fogCol(ym, rd) * (1.0 - T) * fm, fogCol(ym, rd) * fm, ef);
}

// generic lit surface; returns radiance before fog
fn lightSurf(p: vec3f, n: vec3f, alb: vec3f, ao: f32, foot: f32, trans: f32) -> vec3f {
  return lightSurfS(p, n, alb, ao, foot, trans, shadowN(p, n), torch(p, n));
}
// raymarched soft shadow through the scene SDF (contact-hardening penumbra), blended
// into the baked cascades with distance from the camera; used for terrain/ship/fluke
fn softShadow(p: vec3f, n: vec3f) -> f32 {
  let dc = length(p - u.cam.xyz);
  let far = shadowN(p, n);
  if (dc > 55.0) { return far; }
  let o = p + n * 0.15;
  var res = 1.0; var t = 0.35;
  var hp = 1e10;
  for (var i = 0; i < 56; i++) {
    let h = mapD(o + LDIR * t) + 0.04;     // bias: surface roughness under ~4 cm doesn't cast shadows
    // closest approach between consecutive samples (smooth penumbrae without step banding);
    // only valid while the two distance spheres intersect (h < 2 hp), otherwise use h itself
    let y0 = h * h / (2.0 * hp);
    let ok = y0 < h;
    let y = select(0.0, y0, ok);
    let dd = select(h, sqrt(max(h * h - y * y, 0.0)), ok);
    res = min(res, 4.0 * dd / max(t - y, 1e-3));
    hp = h;
    t += clamp(h * 0.85, 0.04, 1.2);
    if (res < 0.002 || t > 45.0) { break; }
  }
  res = smoothstep(0.0, 1.0, sat(res));
  // occluders beyond the march range (mesas, canyon walls) come from the cascade at the march end
  let endv = shadowV(o + LDIR * min(t, 45.0));
  return mix(res * endv, far, smoothstep(40.0, 55.0, dc));
}
fn lightSurfS(p: vec3f, n: vec3f, alb: vec3f, ao: f32, foot: f32, trans: f32, sh: f32, tq: vec3f) -> vec3f {
  let ndl = dot(n, LDIR);
  // underwater sunlight is diffused by scattering: shadows soften and lose contrast with depth
  let shc = mix(0.3, 0.8, exp(min(p.y, 0.0) / 30.0));
  let sun = sunAt(p.y) * (1.0 - (1.0 - sh) * shc);
  let cau = caustic(p, foot) * smoothstep(0.2, 0.7, shipVis(p + n * 0.3));
  let diff = max(ndl, 0.0) * (0.5 + 0.85 * cau) + trans * max(-ndl, 0.0) * 0.35 * (0.6 + min(cau, vec3f(1.0)) * 0.4);
  let amb = ambAt(p.y, n.y) * ao;
  return alb * (sun * diff * 0.6 + amb + tq);
}
// diver's torch: camera-mounted spot, inverse-square, two-way water absorption
fn torchPos() -> vec3f { return u.cam.xyz + u.right.xyz * 0.06 - u.up.xyz * 0.05; }   // head-lamp: shadows fall behind objects
fn torchAt(p: vec3f) -> vec3f {
  let tv = p - torchPos(); let d2 = dot(tv, tv); let d = sqrt(d2);
  let ca = dot(tv / max(d, 1e-3), normalize(u.fwd.xyz + u.up.xyz * 0.03 - u.right.xyz * 0.015));
  // ~20 degree hot spot with a soft spill ring; brighter in the dark so it reads, dimmer in shallow daylight
  let cone = smoothstep(0.92, 0.99, ca) * 0.8 + smoothstep(0.75, 0.93, ca) * 0.2;
  let dark = 1.0 - 0.75 * smoothstep(0.5, 0.95, shipVis(u.cam.xyz)) * smoothstep(-70.0, -15.0, u.cam.y);
  let deep = 1.0 + 2.0 * smoothstep(-40.0, -110.0, u.cam.y);
  return vec3f(1.0, 0.93, 0.8) * (u.misc.w * 140.0 * deep * dark * dark * cone / (1.0 + d2)) * exp(-SIG * 2.0 * d);
}
fn torch(p: vec3f, n: vec3f) -> vec3f {
  if (u.misc.w <= 0.0) { return vec3f(0.0); }
  let tv = normalize(torchPos() - p);
  return torchAt(p) * max(dot(n, tv), 0.0);
}
// torch with hard-edged shadows from the scene SDF (terrain, ship, fluke)
fn torchS(p: vec3f, n: vec3f) -> vec3f {
  if (u.misc.w <= 0.0) { return vec3f(0.0); }
  let L = torchPos() - p; let dl = length(L); let tv = L / dl;
  let ndl = dot(n, tv);
  let li = torchAt(p);
  if (ndl <= 0.0 || dot(li, li) < 1e-6 || dl > 28.0) { return vec3f(0.0); }
  var t = 0.12; var res = 1.0;
  let o = p + n * 0.08;
  for (var i = 0; i < 32; i++) {
    let h = mapD(o + tv * t);
    res = min(res, 10.0 * h / t);
    t += clamp(h, 0.03, 1.5);
    if (res < 0.01 || t > dl - 0.3) { break; }
  }
  return li * ndl * smoothstep(0.0, 1.0, sat(res));
}

// thin-film-ish iridescence palette
fn irid(x: f32) -> vec3f { return 0.5 + 0.5 * cos(6.2832 * (x + vec3f(0.0, 0.33, 0.67))); }

fn mossMask(p: vec3f) -> f32 {
  let a = nz(vec3f(p.xz * 0.028, 2.0)).r;
  let b = nz(vec3f(p.xz * 0.11, 5.0)).g;
  return smoothstep(0.5, 0.75, a + (b - 0.5) * 0.25);
}
fn kelpZone(p: vec3f) -> f32 { return worldH(p.xz).kelp; }

fn badf(x: f32) -> bool { return (bitcast<u32>(x) & 0x7f800000u) == 0x7f800000u; }
fn bad3(c: vec3f) -> bool { return badf(c.x) || badf(c.y) || badf(c.z); }
fn fin3(c: vec3f) -> vec3f { return select(c, vec3f(0.0), bad3(c)); }

// ---------- monuments (analytic SDFs in local space: x forward, y up from the levelled ground) ----------
// bounding radius and vertical offset of the bounding sphere centre, per monument
const MONR = array<vec2f, 6>(vec2f(32.0, 4.0), vec2f(13.0, 1.0), vec2f(38.0, 1.0), vec2f(19.0, 0.5), vec2f(20.0, 0.5), vec2f(26.0, 5.0));
fn sdCyl(p: vec3f, r: f32, h: f32) -> f32 { let d = vec2f(length(p.xz) - r, abs(p.y) - h); return min(max(d.x, d.y), 0.0) + length(max(d, vec2f(0.0))); }
fn sdRuins(q: vec3f) -> f32 {
  var d = sdBox(q - vec3f(0.0, 0.2, 0.0), vec3f(16.0, 0.8, 10.0)) - 0.08;                // stepped stylobate
  d = min(d, sdBox(q - vec3f(0.0, 1.2, 0.0), vec3f(14.6, 0.4, 8.6)) - 0.05);
  d = min(d, sdBox(q - vec3f(0.0, 1.8, 0.0), vec3f(13.2, 0.3, 7.2)) - 0.04);
  // two colonnades of fluted columns, some snapped
  let ci = clamp(round(q.x / 4.0), -3.0, 3.0);
  let cx = q.x - ci * 4.0; let sd = select(-1.0, 1.0, q.z > 0.0); let cz = abs(q.z) - 5.4;
  let id = ci * 2.0 + sd;
  let full = sd > 0.0 && ci <= 0.0;
  let hgt = select(mix(1.5, 7.5, hash11(id * 7.31 + 1.7)), 9.0, full);
  let a = atan2(cz, cx);
  let rr = 0.68 - 0.04 * (q.y - 2.1) / 9.0 + 0.025 * cos(a * 20.0);
  var col = max(length(vec2f(cx, cz)) - rr, abs(q.y - (2.1 + hgt * 0.5)) - hgt * 0.5);
  col = max(col, select(q.y - (2.1 + hgt) - 0.35 * cx + 0.25 * cz, -1e3, full));     // broken, sloping fracture
  col = min(col, sdBox(vec3f(cx, q.y - 2.35, cz), vec3f(0.95, 0.25, 0.95)));          // bases
  col = min(col, select(1e3, sdBox(vec3f(cx, q.y - 11.25, cz), vec3f(0.95, 0.25, 0.95)), full)); // capitals
  d = min(d, col);
  d = min(d, sdBox(q - vec3f(-6.0, 11.95, 5.4), vec3f(7.2, 0.45, 0.9)));               // surviving architrave
  // fallen column drums and blocks around the platform
  d = min(d, sdCapsule(q, vec3f(3.0, 0.45, -12.5), vec3f(11.0, 0.5, -15.0), 0.62));
  d = min(d, sdCapsule(q, vec3f(-9.0, 0.5, 12.2), vec3f(-15.5, 0.4, 16.0), 0.6));
  d = min(d, sdCyl(q - vec3f(14.5, 0.55, 12.0), 0.68, 0.55));
  d = min(d, sdCyl(q - vec3f(16.2, 0.45, 9.6), 0.66, 0.45));
  d = min(d, sdBox(q - vec3f(-17.0, 0.5, -6.0), vec3f(1.2, 0.6, 0.8)) - 0.08);
  d = min(d, sdBox(q - vec3f(18.0, 0.4, -3.0), vec3f(0.9, 0.45, 1.4)) - 0.08);
  // a colossal head lying on its side
  var hq = q - vec3f(-20.0, 1.3, 4.0);
  let hr = rot2(0.5) * hq.xz; hq = vec3f(hr.x, hq.y, hr.y);
  var head = sdEll(hq, vec3f(1.5, 1.9, 1.7));
  head = smin(head, sdCapsule(hq, vec3f(1.45, 0.25, 0.0), vec3f(1.85, -0.35, 0.0), 0.32), 0.2);     // nose
  head = smin(head, sdEll(hq - vec3f(1.2, -1.05, 0.0), vec3f(0.6, 0.35, 0.8)), 0.25);                 // chin
  head = max(head, -sdEll(hq - vec3f(1.35, 0.55, 0.62), vec3f(0.3, 0.2, 0.32)));                     // eye sockets
  head = max(head, -sdEll(hq - vec3f(1.35, 0.55, -0.62), vec3f(0.3, 0.2, 0.32)));
  d = min(d, head);
  return d;
}
fn sdPlane(q0: vec3f) -> f32 {
  var q = q0 - vec3f(0.0, 0.55, 0.0);
  let r1 = rot2(0.21) * q.zy; q = vec3f(q.x, r1.y, r1.x);       // banked
  let r2 = rot2(-0.1) * q.xy; q = vec3f(r2.x, r2.y, q.z);       // nose down into the sand
  let xr = clamp(q.x, -4.6, 4.0);
  let rf = mix(0.32, 0.85, smoothstep(-4.6, -0.5, xr)) * (1.0 - smoothstep(3.0, 4.3, xr) * 0.35);
  var d = (length(vec2f(q.y, q.z)) - rf) * 0.8;
  d = max(d, max(q.x - 4.3, -4.8 - q.x));
  // wings with taper and dihedral; the left wing snapped off at mid span
  let az = abs(q.z);
  let chord = mix(1.1, 0.55, sat(az / 5.6));
  var wing = sdBox(vec3f(q.x - 1.0 + 0.12 * az, q.y + 0.25 - 0.06 * az, az - 2.9), vec3f(chord, 0.08, 2.9));
  wing = max(wing, select(-1e3, q.z - 3.4, q.z > 0.0));
  d = min(d, wing - 0.02);
  d = min(d, sdBox(q - vec3f(4.7, -0.05, 2.5 + 3.7), vec3f(0.6, 0.07, 1.7)) - 0.02);  // detached wing piece on the sand
  d = min(d, sdBox(vec3f(q.x + 4.25, q.y - 0.05, az - 0.95), vec3f(0.45, 0.05, 0.95)) - 0.02);   // tailplane
  d = min(d, sdBox(vec3f(q.x + 4.3 + 0.25 * (q.y - 0.5), q.y - 0.75, q.z), vec3f(0.42, 0.65, 0.05)) - 0.02); // fin
  d = min(d, sdEll(q - vec3f(0.4, 0.62, 0.0), vec3f(1.1, 0.42, 0.4)));                   // canopy
  // bent three-blade propeller
  for (var k = 0; k < 3; k++) {
    let ang = f32(k) * 2.094 + 0.4;
    let bd = vec3f(0.0, cos(ang), sin(ang));
    let tip = vec3f(4.45 - 0.25 * f32(k == 1), 0.0, 0.0) + bd * 1.3;
    d = min(d, sdCapsule(q, vec3f(4.4, 0.0, 0.0), tip, 0.09));
  }
  d = min(d, sdCyl(vec3f(q.x - 4.35, q.z, q.y), 0.3, 0.15));
  return d;
}
fn sdSub(q0: vec3f) -> f32 {
  var q = q0 - vec3f(0.0, 1.6, 0.0);
  let r1 = rot2(0.38) * q.zy; q = vec3f(q.x, r1.y, r1.x);       // listing to port
  let t = clamp(q.x / 30.0, -1.0, 1.0);
  let rr = 3.3 * sqrt(max(1.0 - pow(abs(t), 3.0), 0.0)) * (1.0 - 0.15 * max(-t, 0.0));
  var d = (length(q.yz) - rr) * 0.75;
  d = max(d, abs(q.x) - 30.0);
  d = min(d, sdBox(q - vec3f(7.0, 4.6, 0.0), vec3f(4.0, 2.2, 0.75)) - 0.35);           // sail
  d = min(d, sdBox(q - vec3f(7.8, 5.4, 0.0), vec3f(0.9, 0.08, 2.6)) - 0.04);          // sail planes
  d = min(d, sdBox(q - vec3f(-27.0, 0.0, 0.0), vec3f(1.4, 0.08, 3.6)) - 0.04);        // stern planes
  d = min(d, sdBox(q - vec3f(-27.0, 0.0, 0.0), vec3f(1.4, 3.4, 0.08)) - 0.04);        // rudder
  d = min(d, sdCapsule(q, vec3f(7.0, 6.8, 0.0), vec3f(7.3, 9.6, 0.0), 0.12));          // periscope
  // torn pressure hull aft of the sail
  let hole = sdEll(q - vec3f(-8.0, 1.5, 2.6), vec3f(4.0, 2.0, 2.0)) + (nz(q * 0.6).r - 0.5) * 1.6;
  d = max(d, -hole);
  // deck casing ridge and limber holes
  d = min(d, max(sdBox(q - vec3f(0.0, 3.0, 0.0), vec3f(24.0, 0.25, 1.0)), length(q.yz) - rr - 0.6));
  return d;
}
fn sdWhaleBones(q: vec3f) -> f32 {
  let bend = sin(q.x * 0.18) * 1.2;
  let s = vec3f(q.x, q.y - 0.55, q.z - bend);
  // skull and jaws
  var d = sdEll(s - vec3f(8.0, 0.1, 0.0), vec3f(3.4, 0.75, 1.5));
  d = min(d, sdCapsule(s, vec3f(6.0, -0.35, 0.9), vec3f(12.0, -0.5, 1.6), 0.2));
  d = min(d, sdCapsule(s, vec3f(6.0, -0.35, -0.9), vec3f(12.0, -0.6, -1.4), 0.2));
  // vertebrae along the spine
  let vx = clamp(round(s.x / 0.6), -22.0, 7.0);
  let lv = vec3f(s.x - vx * 0.6, s.y, s.z);
  let vs = mix(0.12, 0.36, smoothstep(-13.0, 2.0, vx * 0.6));
  d = min(d, sdBox(lv, vec3f(0.2, vs, vs)) - 0.05);
  d = min(d, sdBox(lv - vec3f(0.0, vs + 0.25, 0.0), vec3f(0.05, 0.3 * vs / 0.36, 0.06)));
  // ribs: arcs on both sides, half buried
  let ri = clamp(round((s.x - 2.0) / 0.75), -12.0, 0.0);
  let rx = s.x - 2.0 - ri * 0.75;
  let rR = mix(1.0, 1.9, smoothstep(-12.0, -2.0, ri));
  let rib = length(vec2f(length(vec2f(s.y + 0.2, abs(s.z) - 0.2)) - rR, rx)) - 0.07;
  d = min(d, max(rib, s.y - 0.5));
  // flipper bones
  d = min(d, sdCapsule(s, vec3f(3.0, -0.2, 1.8), vec3f(1.0, -0.4, 4.5), 0.14));
  return d;
}
fn sdAnchorField(q: vec3f) -> f32 {
  // admiralty anchor lying on its side
  var d = sdCapsule(q, vec3f(-3.2, 0.32, 0.0), vec3f(3.0, 0.32, 0.0), 0.2);
  let aq = vec3f(q.x + 2.6, q.y - 0.32, q.z);
  let arc = length(vec2f(length(aq.xz) - 1.8, aq.y)) - 0.17;
  d = min(d, max(arc, aq.x - 0.2));
  d = min(d, sdEll(q - vec3f(-2.2, 0.32, 1.85), vec3f(0.7, 0.12, 0.5)));
  d = min(d, sdEll(q - vec3f(-2.2, 0.32, -1.85), vec3f(0.7, 0.12, 0.5)));
  d = min(d, sdCapsule(q, vec3f(3.0, 0.2, -2.4), vec3f(3.0, 1.9, 2.4), 0.13));           // stock, propping it up
  d = min(d, length(vec2f(length(q.xy - vec2f(3.45, 0.32)) - 0.38, q.z)) - 0.07);       // ring
  // chain running off into the sand
  let ci = clamp(round((q.x - 3.9) / 0.42), 0.0, 40.0);
  let lq = vec3f(q.x - 3.9 - ci * 0.42, q.y - 0.12 + 0.004 * ci * ci * 0.1, q.z - sin(ci * 0.15) * 1.5);
  let odd = (i32(ci) & 1) == 1;
  let lq2 = select(lq, vec3f(lq.x, lq.z, lq.y), odd);
  d = min(d, length(vec2f(length(vec2f(lq2.x * 0.75, lq2.z)) - 0.16, lq2.y)) - 0.045);
  // cannons scattered from a broken gun deck
  for (var k = 0u; k < 6u; k++) {
    let h = hashu(k * 977u + 5u);
    let c = vec3f(rnd(h) * 30.0 - 15.0, 0.25, rnd(h + 1u) * 26.0 - 13.0) + vec3f(0.0, 0.0, 9.0);
    var cq = q - c;
    let cr = rot2(rnd(h + 2u) * 6.28) * cq.xz; cq = vec3f(cr.x, cq.y, cr.y);
    let rr = mix(0.32, 0.2, sat((cq.x + 1.4) / 2.8));
    var cn = sdCapsule(cq, vec3f(-1.4, 0.0, 0.0), vec3f(1.4, 0.0, 0.0), rr);
    cn = min(cn, sdCapsule(cq, vec3f(-0.1, 0.0, -0.45), vec3f(-0.1, 0.0, 0.45), 0.09));
    cn = max(cn, -sdCapsule(cq, vec3f(0.8, 0.0, 0.0), vec3f(1.6, 0.0, 0.0), 0.1));
    d = min(d, cn);
  }
  return d;
}
const VENTP = array<vec4f, 4>(vec4f(0.0, 0.0, 0.0, 9.0), vec4f(9.0, 0.0, 5.0, 6.0), vec4f(-7.0, 0.0, 8.0, 7.5), vec4f(4.0, 0.0, -9.0, 4.5));
fn sdVents(q: vec3f, p: vec3f) -> f32 {
  var d = sdEll(q - vec3f(1.0, -2.5, 2.0), vec3f(16.0, 5.0, 14.0)) + fbm3(p * 0.2, 2) * 1.5;   // mineral mound
  for (var k = 0; k < 4; k++) {
    let v = VENTP[k];
    let lq = q - vec3f(v.x, 1.5, v.z);
    let hh = v.w;
    let r = mix(1.9, 0.55, sat(lq.y / hh)) + (nz(p * 0.8).r - 0.5) * 0.45;
    var ch = max(length(lq.xz) - r, max(lq.y - hh, -lq.y - 3.0));
    ch = max(ch, -(length(lq.xz) - 0.35 * f32(lq.y > hh - 1.0)));     // open throat
    d = smin(d, ch * 0.8, 1.2);
  }
  return d;
}
fn sdMonument(i: u32, q: vec3f, p: vec3f) -> f32 {
  switch (i) {
    case 0u: { return sdRuins(q); }
    case 1u: { return sdPlane(q); }
    case 2u: { return sdSub(q); }
    case 3u: { return sdWhaleBones(q); }
    case 4u: { return sdAnchorField(q); }
    default: { return sdVents(q, p); }
  }
}
