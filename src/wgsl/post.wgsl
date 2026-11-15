// ---------- post: god rays, bloom, composite ----------
@vertex fn vsFull(@builtin(vertex_index) vi: u32) -> @builtin(position) vec4f {
  let x = f32((vi << 1u) & 2u); let y = f32(vi & 2u);
  return vec4f(x * 2.0 - 1.0, y * 2.0 - 1.0, 0.0, 1.0);
}
fn ign(p: vec2f) -> f32 { return fract(52.9829189 * fract(dot(p, vec2f(0.06711056, 0.00583715)))); }

@group(1) @binding(0) var dms: texture_depth_multisampled_2d;
@fragment fn fsRays(@builtin(position) fc: vec4f) -> @location(0) vec4f {
  let full = fc.xy * 2.0;
  let d = textureLoad(dms, vec2i(full), 0);
  let ndc = vec2f(full.x * u.res.z * 2.0 - 1.0, 1.0 - full.y * u.res.w * 2.0);
  let rd = normalize(u.fwd.xyz + u.right.xyz * (ndc.x * u.right.w) + u.up.xyz * (ndc.y * u.up.w));
  let ro = u.cam.xyz;
  let cz = dot(rd, u.fwd.xyz);
  var tEnd = select(FAR, u.fwd.w / d / cz, d > 0.0);
  if (rd.y > 0.0) { tEnd = min(tEnd, -ro.y / rd.y); }
  tEnd = min(min(tEnd, 110.0), winExit(ro, rd));
  let N = 28;
  let dt = tEnd / f32(N);
  let j = ign(fc.xy);
  var acc = vec3f(0.0); var tacc = vec3f(0.0);
  let tdir = normalize(u.fwd.xyz + u.up.xyz * 0.03 - u.right.xyz * 0.015);
  let tm = u.cam.w;
  for (var i = 0; i < N; i++) {
    let t = (f32(i) + j) * dt;
    let p = ro + rd * t;
    let sh = shadowV(p);
    let s2 = p.xz - LDIR.xz * (p.y / LDIR.y);
    let a = textureSampleLevel(causT, smp, s2 * (1.0 / 38.0) + vec2f(tm * 0.0035, tm * 0.0021), 1.5).g;
    let b = textureSampleLevel(causT, smp, s2 * (1.0 / 23.0) - vec2f(tm * 0.0026, -tm * 0.003), 1.5).g;
    let shaft = smoothstep(0.5, 0.88, a * 0.6 + b * 0.4);
    acc += sunAt(p.y) * (sh * shaft * dt) * exp(-SIG * t);
  }
  let mu = dot(rd, LDIR);
  let g = 0.6;
  let hg = (1.0 - g * g) / pow(1.0 + g * g - 2.0 * g * mu, 1.5) / (4.0 * PI);
  if (u.misc.w > 0.0) {
    let te = min(tEnd, 22.0); let tdt = max(te - 1.8, 0.0) / 14.0;
    for (var i = 0; i < 14; i++) { let t = 1.8 + (f32(i) + j) * tdt; tacc += torchAt(ro + rd * t) * (tdt * exp(-SIG * t)); }
  }
  // torch beam: forward-peaked phase relative to the beam axis
  let tmu = dot(rd, tdir);
  let tg = 0.88;
  let thg = (1.0 - tg * tg) / pow(1.0 + tg * tg - 2.0 * tg * tmu, 1.5) / (4.0 * PI);
  return vec4f(acc * (hg * 0.04 + 0.0006) + tacc * (thg * 0.000025 + 0.000002) * mix(1.0, 0.2, shipVis(ro) * smoothstep(-60.0, -10.0, ro.y)), 1.0);
}

// bloom
@group(1) @binding(0) var srcT: texture_2d<f32>;
@fragment fn fsDown(@builtin(position) fc: vec4f) -> @location(0) vec4f {
  let ts = 1.0 / vec2f(textureDimensions(srcT));
  let uv = fc.xy * 2.0 * ts;
  var c = textureSampleLevel(srcT, smpC, uv, 0.0).rgb * 0.5;
  c += textureSampleLevel(srcT, smpC, uv + vec2f(-1.0, -1.0) * ts, 0.0).rgb * 0.125;
  c += textureSampleLevel(srcT, smpC, uv + vec2f(1.0, -1.0) * ts, 0.0).rgb * 0.125;
  c += textureSampleLevel(srcT, smpC, uv + vec2f(-1.0, 1.0) * ts, 0.0).rgb * 0.125;
  c += textureSampleLevel(srcT, smpC, uv + vec2f(1.0, 1.0) * ts, 0.0).rgb * 0.125;
  return vec4f(c / (1.0 + max(c.r, max(c.g, c.b)) * 0.0), 1.0);
}
@fragment fn fsDown0(@builtin(position) fc: vec4f) -> @location(0) vec4f {
  // first level: karis-weighted to suppress fireflies
  let ts = 1.0 / vec2f(textureDimensions(srcT));
  let uv = fc.xy * 2.0 * ts;
  var acc = vec3f(0.0); var wsum = 0.0;
  for (var k = 0; k < 4; k++) {
    let o = vec2f(f32(k & 1) * 2.0 - 1.0, f32(k >> 1) * 2.0 - 1.0) * ts;
    let c = min(fin3(textureSampleLevel(srcT, smpC, uv + o, 0.0).rgb), vec3f(6e4));
    let w = 1.0 / (1.0 + max(c.r, max(c.g, c.b)));
    acc += c * w; wsum += w;
  }
  return vec4f(acc / wsum, 1.0);
}
@fragment fn fsUp(@builtin(position) fc: vec4f) -> @location(0) vec4f {
  let ts = 1.0 / vec2f(textureDimensions(srcT));
  let uv = fc.xy * 0.5 * ts;
  var c = textureSampleLevel(srcT, smpC, uv, 0.0).rgb * 4.0;
  c += textureSampleLevel(srcT, smpC, uv + vec2f(-1.0, 0.0) * ts, 0.0).rgb * 2.0;
  c += textureSampleLevel(srcT, smpC, uv + vec2f(1.0, 0.0) * ts, 0.0).rgb * 2.0;
  c += textureSampleLevel(srcT, smpC, uv + vec2f(0.0, -1.0) * ts, 0.0).rgb * 2.0;
  c += textureSampleLevel(srcT, smpC, uv + vec2f(0.0, 1.0) * ts, 0.0).rgb * 2.0;
  c += textureSampleLevel(srcT, smpC, uv + vec2f(-1.0, -1.0) * ts, 0.0).rgb;
  c += textureSampleLevel(srcT, smpC, uv + vec2f(1.0, -1.0) * ts, 0.0).rgb;
  c += textureSampleLevel(srcT, smpC, uv + vec2f(-1.0, 1.0) * ts, 0.0).rgb;
  c += textureSampleLevel(srcT, smpC, uv + vec2f(1.0, 1.0) * ts, 0.0).rgb;
  return vec4f(c / 16.0, 1.0);
}

@group(1) @binding(0) var hdrT: texture_2d<f32>;
@group(1) @binding(1) var raysT: texture_2d<f32>;
@group(1) @binding(2) var bloomT: texture_2d<f32>;
@group(1) @binding(3) var<storage, read> expo: array<f32>;
// Khronos PBR Neutral: hue-preserving, no saturation boost
fn neutral(c0: vec3f) -> vec3f {
  let startC = 0.76; let desat = 0.15;
  let x = min(c0.r, min(c0.g, c0.b));
  let off = select(0.04, x - 6.25 * x * x, x < 0.08);
  var c = c0 - off;
  let peak = max(c.r, max(c.g, c.b));
  if (peak < startC) { return c; }
  let d = 1.0 - startC;
  let np = 1.0 - d * d / (peak + d - startC);
  c *= np / peak;
  let g = 1.0 - 1.0 / (desat * (peak - np) + 1.0);
  return mix(c, vec3f(np), g);
}
fn sat3(x: vec3f) -> vec3f { return clamp(x, vec3f(0.0), vec3f(1.0)); }
fn srgb(c: vec3f) -> vec3f { return select(1.055 * pow(c, vec3f(1.0 / 2.4)) - 0.055, c * 12.92, c < vec3f(0.0031308)); }
@fragment fn fsComposite(@builtin(position) fc: vec4f) -> @location(0) vec4f {
  let ru = fc.xy * u.outr.xy;
  let c0 = textureSampleLevel(hdrT, smpC, ru, 0.0).rgb;
  if (u.misc.y > 1.5) { return vec4f(c0 * select(1.0, 4.0, u.misc.y > 2.5), 1.0); }
  if (u.misc.y > 0.5 && bad3(c0)) { return vec4f(1.0, 0.0, 1.0, 1.0); }
  var c = fin3(c0);
  let rs = 1.0 / vec2f(textureDimensions(raysT));
  var r = textureSampleLevel(raysT, smpC, ru + vec2f(-0.75, -0.75) * rs, 0.0).rgb;
  r += textureSampleLevel(raysT, smpC, ru + vec2f(0.75, -0.75) * rs, 0.0).rgb;
  r += textureSampleLevel(raysT, smpC, ru + vec2f(-0.75, 0.75) * rs, 0.0).rgb;
  r += textureSampleLevel(raysT, smpC, ru + vec2f(0.75, 0.75) * rs, 0.0).rgb;
  c += r * 0.25;
  let b = textureSampleLevel(bloomT, smpC, ru, 0.0).rgb;
  c = mix(c, b * (1.0 / 5.0), 0.06);
  c *= expo[0];
  var o = sat3(neutral(c));
  let q = ru - 0.5;
  o *= 1.0 - dot(q, q) * 0.25;
  o = srgb(o);
  let dz = (fract(sin(dot(fc.xy, vec2f(12.9898, 78.233))) * 43758.5453) + fract(sin(dot(fc.xy + 0.37, vec2f(39.346, 11.135))) * 24634.6345) - 1.0) / 255.0;
  return vec4f(o + dz, 1.0);
}

// ===== auto exposure: log-average luminance of a downsampled frame, adapted over time =====
@group(1) @binding(0) var lumSrc: texture_2d<f32>;
@group(1) @binding(1) var<storage, read_write> expoW: array<f32>;
var<workgroup> wsum: array<f32, 256>;
@compute @workgroup_size(256) fn autoExpo(@builtin(local_invocation_index) li: u32) {
  let dim = textureDimensions(lumSrc);
  var s = 0.0;
  let n = dim.x * dim.y;
  for (var i = li; i < n; i += 256u) {
    let c = textureLoad(lumSrc, vec2u(i % dim.x, i / dim.x), 0).rgb;
    s += log(max(dot(c, vec3f(0.2126, 0.7152, 0.0722)), 1e-4));
  }
  wsum[li] = s;
  workgroupBarrier();
  for (var k = 128u; k > 0u; k >>= 1u) { if (li < k) { wsum[li] += wsum[li + k]; } workgroupBarrier(); }
  if (li == 0u) {
    let avg = exp(wsum[0] / f32(n));
    let tgt = clamp(0.2 / avg, 0.6, 2.2);   // limited boost: the deep should stay dark
    let prev = select(expoW[0], tgt, expoW[0] <= 0.0 || u.misc.x <= 0.0 || u.misc.x > 0.5);
    expoW[0] = mix(prev, tgt, 1.0 - exp(-u.misc.x * 1.2));
  }
}
