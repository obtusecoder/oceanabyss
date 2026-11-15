// ---------- scene: raster geometry, raymarched terrain, particles ----------
struct Prop { p: vec4f, n: vec4f, };
struct Fish { p: vec4f, v: vec4f, };
@group(1) @binding(0) var<storage, read> P: array<Prop>;
@group(1) @binding(1) var<storage, read> V: array<u32>;

struct VO {
  @builtin(position) pos: vec4f,
  @location(0) wp: vec3f,
  @location(1) n: vec3f,
  @location(2) uv: vec2f,
  @location(3) @interpolate(flat) k: vec4f,
};
const CUR = vec3f(0.86, 0.0, 0.5);
fn qc(c: u32) -> vec2f { return vec2f(f32((0x1Au >> c) & 1u), f32((0x34u >> c) & 1u)); }
fn clip(p: vec3f) -> vec4f { return u.vp * vec4f(p, 1.0); }
fn vdist(p: vec3f) -> f32 { return length(p - u.cam.xyz); }

// shared raster finish: light + fog
fn finish(wp: vec3f, nIn: vec3f, alb: vec3f, ao: f32, trans: f32, emis: vec3f, spec: f32) -> vec4f {
  let v = wp - u.cam.xyz; let dist = length(v); let rd = v / dist;
  var n = nIn * inverseSqrt(max(dot(nIn, nIn), 1e-12)); if (dot(n, rd) > 0.0) { n = -n; }
  let foot = dist * u.misc.z;
  var c = lightSurf(wp, n, alb, ao, foot, trans) + emis;
  if (spec > 0.0) {
    let h = normalize(LDIR - rd);
    c += sunAt(wp.y) * shadowV(wp) * pow(max(dot(n, h), 0.0), 60.0) * spec;
  }
  return vec4f(applyFog(c, u.cam.xyz, rd, dist), 1.0);
}

// ================= kelp =================
const KSEG = 48u; const KSIDE = 5u; const KNB = 36u; const KBS = 6u;
fn kelpPt(base: vec3f, h: f32, H: f32, seed: f32) -> vec3f {
  let t = u.cam.w;
  let k = h / H; let k2 = k * k;
  let a = (sin(t * 0.5 + seed * 6.28 - h * 0.08) * 1.5 + sin(t * 0.87 + seed * 17.0 - h * 0.15) * 0.5) * k2;
  let b = cos(t * 0.41 + seed * 9.1 - h * 0.06) * 1.0 * k2;
  let lean = (2.0 + 3.0 * fract(seed * 13.7)) * k2;
  let cd = normalize(CUR.xz + vec2f(sin(seed * 31.0), cos(seed * 23.0)) * 0.45);
  let sc = sin(h * 0.11 + seed * 6.0 + t * 0.2) * 2.8 * sqrt(k);
  let o = vec3f(cd.x * (a + lean) - cd.y * (b + sc), -0.012 * (a * a + b * b + lean * lean) * 0.5, cd.y * (a + lean) + cd.x * (b + sc));
  var p = base + vec3f(0.0, h, 0.0) + o;
  let ox = max(h - (H - 10.0), 0.0); let over = ox * ox / 14.0 * smoothstep(28.0, 36.0, H);
  p += vec3f(cd.x, 0.0, cd.y) * over * 1.4 - vec3f(0.0, over * over * 0.04, 0.0);
  let v = p.xz - u.cam.xz; let dv = length(v);
  let push = max(2.4 - dv, 0.0) * smoothstep(4.0, 1.0, abs(p.y - u.cam.y));
  p += vec3f(v.x, 0.0, v.y) / max(dv, 1e-3) * push;
  return p;
}
@vertex fn vsStalk(@builtin(vertex_index) vi: u32, @builtin(instance_index) ii: u32) -> VO {
  let pr = P[V[ii]];
  let H = pr.p.w; let seed = pr.n.w; let base = pr.p.xyz - vec3f(0.0, 0.4, 0.0);
  let q = vi / 6u; let c = qc(vi % 6u);
  let seg = q / KSIDE; let side = q % KSIDE;
  let h = (f32(seg) + c.y) / f32(KSEG) * H;
  let ang = (f32(side) + c.x) / f32(KSIDE) * 6.2832;
  let p0 = kelpPt(base, h, H, seed); let p1 = kelpPt(base, h + 0.4, H, seed);
  let T = normalize(p1 - p0);
  let B = normalize(cross(T, vec3f(0.0, 0.0, 1.0))); let N2 = cross(B, T);
  let nr = B * cos(ang) + N2 * sin(ang);
  let thk = mix(0.7, 1.4, fract(seed * 91.7));
  let r = max((0.06 * (1.0 - 0.5 * h / H) + 0.04) * thk * (1.0 - smoothstep(0.93, 1.0, h / H) * 0.85), length(p0 - u.cam.xyz) * u.misc.z * 0.6);
  var o: VO;
  o.wp = p0 + nr * r; o.pos = clip(o.wp); o.n = nr; o.uv = vec2f(ang, h); o.k = vec4f(seed, 0.0, H, 0.0);
  return o;
}
@vertex fn vsBlade(@builtin(vertex_index) vi: u32, @builtin(instance_index) ii: u32) -> VO {
  let pr = P[V[ii]];
  let H = pr.p.w; let seed = pr.n.w; let base = pr.p.xyz - vec3f(0.0, 0.4, 0.0);
  let b = vi / (KBS * 12u); let r = vi % (KBS * 12u); let seg = r / 12u; let col = (r % 12u) / 6u; let c = qc(r % 6u);
  let fb = (f32(b) + 0.5) / f32(KNB);
  let hs = hash11(seed * 7.0 + f32(b) * 1.37);
  let hb = H * (0.05 + 0.93 * fb) + (hs - 0.5) * 0.5;
  let att = kelpPt(base, hb, H, seed);
  let ang = hash11(seed * 3.1 + f32(b) * 0.917) * 6.2832;
  let od = vec3f(cos(ang), 0.0, sin(ang));
  let top = smoothstep(0.92, 1.0, fb);
  let L = mix(1.1, 3.6, hs * hs) * (1.0 - 0.3 * fb) * (1.0 + top * 0.6);
  let s = (f32(seg) + c.y) / f32(KBS);
  let t = u.cam.w;
  let fl = sin(t * 2.1 + hs * 20.0 - s * 3.0);
  let fl2 = cos(t * 1.7 + hs * 13.0 - s * 2.6);
  let d0 = normalize(od * 0.8 + vec3f(0.0, 0.6 + top, 0.0));
  let spine = att + d0 * (s * L * 0.4) + CUR * (s * s * L * 0.8) + vec3f(0.0, -0.45, 0.0) * (s * s * L) + vec3f(0.0, fl * 0.12, 0.0) * (s * L) + cross(CUR, vec3f(0.0, 1.0, 0.0)) * (fl2 * 0.1 * s * L);
  let tang = normalize(d0 * 0.4 + CUR * (1.6 * s) + vec3f(0.0, -0.9 * s + fl * 0.1, 0.0));
  let side0 = normalize(cross(tang, vec3f(0.0, 1.0, 0.0)) + od * 0.05);
  let nrm0 = normalize(cross(side0, tang));
  let tw = (hs - 0.5) * 2.5 * s + sin(t * 0.9 + hs * 7.0) * 0.4 * s;
  let side = side0 * cos(tw) + nrm0 * sin(tw);
  let nrm = normalize(cross(side, tang));
  let e = f32(col) + c.x - 1.0;
  let w = 0.17 * pow(sin(3.14159 * (0.05 + 0.95 * s)), 0.45) * mix(0.75, 1.25, hs) * (1.0 + 0.12 * sin(s * L * 11.0 + hs * 20.0 + e * 2.0));
  let ae = abs(e);
  let ruf = (sin(s * L * 9.0 + t * 1.6 + hs * 9.0 + e) * 0.05 + sin(s * L * 21.0 - t * 2.3) * 0.02) * ae * ae;
  var o: VO;
  o.wp = spine + side * (e * w) + nrm * (ae * w * 0.22 + ruf);
  o.pos = clip(o.wp); o.n = nrm - side * e * 0.45 + nrm * 0.0; o.uv = vec2f(e * w, s * L); o.k = vec4f(seed, hs, L, 1.0);
  return o;
}
@fragment fn fsKelp(i: VO) -> @location(0) vec4f {
  let blade = i.k.w > 0.5;
  let dist = vdist(i.wp); let foot = dist * u.misc.z;
  let hv = hash11(i.k.x * 3.3 + i.k.y);
  var alb = mix(vec3f(0.15, 0.12, 0.05), vec3f(0.12, 0.12, 0.05), hv);
  var emis = vec3f(0.0);
  var trans = 0.35;
  if (blade) {
    let ew = abs(i.uv.x) / 0.17;
    let lf = max(log2(foot * 40.0), 0.0);
    let str = nzl(vec3f(i.uv.x * 30.0, i.uv.y * 1.5, i.k.y * 20.0), lf).r;
    let mot = nzl(vec3f(i.uv * 6.0, i.k.y * 9.0), max(log2(foot * 24.0), 0.0)).g;
    alb *= mix(0.6, 1.0, smoothstep(0.03, 0.18, ew)) * mix(0.85, 1.12, str) * mix(0.8, 1.2, mot);
    alb *= mix(1.0, 1.08, sat(i.uv.y / i.k.z));
    trans = 0.55;
    // sparkling specks (energy-conserving, fade to average when sub-pixel)
    let cs = 0.09;
    let g = i.uv / cs; let cell = floor(g); let f = fract(g) - 0.5;
    let hh = hash12(cell + i.k.y * 91.0 + i.k.x * 17.0);
    let sparkF = 1.0 - smoothstep(0.03, 0.07, foot);
    let tw = pow(0.5 + 0.5 * sin(u.cam.w * (1.5 + hh * 4.0) + hh * 60.0), 6.0);
    let gold = vec3f(1.0, 0.75, 0.25); let grn = vec3f(0.55, 1.0, 0.3);
    if (hh > 0.95 && sparkF > 0.0) {
      let off = (vec2f(hash12(cell + 3.1), hash12(cell + 7.7)) - 0.5) * 0.5;
      let d = length(f - off) * cs;
      let rad = 0.0045; let px = max(foot * 0.8, rad);
      let cov = sat(1.0 - d / px) * (rad * rad) / (px * px) * smoothstep(0.5, 0.3, max(abs(f.x), abs(f.y)) );
      emis += mix(gold, grn, step(0.92, hh)) * (0.25 + tw) * 60.0 * cov * sparkF * exp(i.wp.y * 0.015);
    }
    emis += mix(gold, grn, 0.3) * 0.02 * (1.0 - sparkF) * exp(i.wp.y * 0.015);
  } else {
    alb *= 0.7;
  }
  let ao = mix(0.35, 1.0, sat((i.wp.y + 46.0) / 26.0));
  if (blade) {
    let rd = (i.wp - u.cam.xyz) / dist;
    emis += vec3f(0.55, 0.38, 0.1) * sunAt(i.wp.y) * shadowV(i.wp) * pow(max(dot(rd, LDIR), 0.0), 3.0) * 0.05;
  }
  return finish(i.wp, i.n, alb, ao, trans, emis, select(0.0, 0.05, blade));
}

// ================= blade clumps (iridescent fronds, magenta tufts) =================
fn clump(vi: u32, ii: u32, nseg: u32, kind: u32) -> VO {
  let pr = P[V[ii]];
  let S = pr.p.w; let seed = pr.n.w;
  let up = normalize(mix(vec3f(0.0, 1.0, 0.0), pr.n.xyz, 0.45));
  let b = vi / (nseg * 6u); let r = vi % (nseg * 6u); let seg = r / 6u; let c = qc(r % 6u);
  let hb = hash11(seed * 13.0 + f32(b) * 0.731);
  let ang = f32(b) * 2.39996 + seed * 6.28;
  let od = vec3f(cos(ang), 0.0, sin(ang));
  let s = (f32(seg) + c.y) / f32(nseg);
  let t = u.cam.w;
  let dist = vdist(pr.p.xyz);
  var L: f32; var w: f32; var spread: f32;
  let pw = dist * u.misc.z * 0.75;
  var tw: f32;
  if (kind == 0u) { L = S * mix(0.6, 1.6, hb); tw = S * 0.035 * (1.0 - s * 0.6); spread = mix(0.2, 0.7, hb); }
  else { let fade = 1.0 - smoothstep(42.0, 60.0, dist); L = S * mix(0.45, 1.0, hb) * fade; tw = S * 0.02 * (1.0 - s * 0.5) * fade; spread = mix(0.1, 0.45, hb); }
  w = max(tw, pw);
  let sway = sin(t * 0.9 + seed * 10.0 + hb * 3.0 - s * 1.5) * select(0.12, 0.3, kind == 1u) * s * s;
  let dir = normalize(up + od * spread);
  let p0 = pr.p.xyz - up * 0.05;
  let spine = p0 + dir * (s * L) + od * (s * s * L * 0.3) + CUR * (sway * L) + vec3f(0.0, -0.18, 0.0) * (s * s * L * hb);
  let tang = normalize(dir + od * (0.6 * s) + CUR * (2.0 * sway / max(s, 0.05)) * 0.2);
  let side = normalize(cross(tang, od) + vec3f(1e-4, 0.0, 0.0));
  let nrm = normalize(cross(side, tang));
  let e = c.x * 2.0 - 1.0;
  var o: VO;
  o.wp = spine + side * (e * w) + nrm * (abs(e) * w * 0.35);
  o.pos = clip(o.wp); o.n = nrm + side * e * 0.4; o.uv = vec2f(e, s); o.k = vec4f(seed, hb, f32(kind), tw / max(w, 1e-5));
  return o;
}
@vertex fn vsFrond(@builtin(vertex_index) vi: u32, @builtin(instance_index) ii: u32) -> VO { return clump(vi, ii, 7u, 0u); }
@vertex fn vsTuft(@builtin(vertex_index) vi: u32, @builtin(instance_index) ii: u32) -> VO { return clump(vi, ii, 4u, 1u); }
struct CF { @location(0) c: vec4f, @builtin(sample_mask) m: u32, };
@fragment fn fsClump(i: VO) -> CF {
  let s = i.uv.y;
  let hv = hash11(i.k.x * 5.1);
  var alb: vec3f;
  if (i.k.z < 0.5) {
    // soft corals / sea whips: ochre, rust, tan or dusky purple
    alb = vec3f(0.55, 0.35, 0.16);
    if (hv > 0.35) { alb = vec3f(0.5, 0.24, 0.14); }
    if (hv > 0.6) { alb = vec3f(0.34, 0.2, 0.3); }
    if (hv > 0.85) { alb = vec3f(0.58, 0.5, 0.36); }
    alb *= mix(0.75, 1.1, s) * (0.85 + 0.3 * i.k.y);
  } else {
    // seagrass: green blades browning toward the tips, a few epiphyte-dusted
    alb = mix(vec3f(0.12, 0.2, 0.07), vec3f(0.26, 0.27, 0.12), s) * (0.8 + 0.4 * i.k.y);
    alb = mix(alb, vec3f(0.3, 0.27, 0.2), smoothstep(0.8, 1.0, s) * 0.5);
  }
  var o: CF;
  o.c = finish(i.wp, i.n, alb, mix(0.5, 1.0, s), 0.5, vec3f(0.0), 0.06);
  // sub-pixel blades: cover a fraction of the 4 MSAA samples equal to their true width (stable, no sparkle)
  let cnt = u32(clamp(round(i.k.w * 4.0), 1.0, 4.0));
  let rotb = (u32(i.pos.x) + u32(i.pos.y) * 3u) & 3u;
  let bits = (1u << cnt) - 1u;
  o.m = ((bits << rotb) | (bits >> (4u - rotb))) & 15u;
  return o;
}

// ================= barrel sponges =================
const SSIDE = 16u; const SRING = 12u;
fn spongeP(s: f32, a: f32, H: f32, R: f32, ridge: f32) -> vec3f {
  let th = 0.16 * R;
  var r: f32; var y: f32;
  if (s < 0.6) { y = s / 0.6 * H; r = R * (0.65 + 0.5 * sin(3.14159 * y / H * 0.85)); r *= 1.0 + ridge * (0.1 * pow(abs(sin(a * 7.0)), 0.5) - 0.05); }
  else if (s < 0.72) { let k = (s - 0.6) / 0.12 * 3.14159; let rt = R * (0.65 + 0.5 * sin(3.14159 * 0.85)); r = rt - th * 0.5 + cos(k) * th * 0.5; y = H + sin(k) * th * 0.6; }
  else { let k = (s - 0.72) / 0.28; y = H * (1.0 - 0.75 * k); r = R * (0.65 + 0.5 * sin(3.14159 * y / H * 0.85)) - th; }
  let lump = textureSampleLevel(noiseT, smp, vec3f(cos(a) * 1.3, y / max(H, 0.1) * 1.6, sin(a) * 1.3) * (1.0 / 32.0) + R * 0.37, 0.0).r;
  r *= 0.82 + 0.36 * lump;
  return vec3f(cos(a) * r, y + (lump - 0.5) * 0.25 * step(0.58, s) * H, sin(a) * r);
}
@vertex fn vsSponge(@builtin(vertex_index) vi: u32, @builtin(instance_index) ii: u32) -> VO {
  let pr = P[V[ii]];
  let S = pr.p.w; let seed = pr.n.w;
  let H = S * mix(1.0, 1.8, hash11(seed * 3.0)); let R = S * mix(0.45, 0.75, hash11(seed * 5.0));
  let q = vi / 6u; let c = qc(vi % 6u);
  let ring = q / SSIDE; let side = q % SSIDE;
  let s = (f32(ring) + c.y) / f32(SRING); let a = (f32(side) + c.x) / f32(SSIDE) * 6.2832;
  let lp = spongeP(s, a, H, R, 1.0);
  let ds = spongeP(s + 0.01, a, H, R, 1.0) - spongeP(s - 0.01, a, H, R, 1.0);
  let da = spongeP(s, a + 0.01, H, R, 1.0) - spongeP(s, a - 0.01, H, R, 1.0);
  var n = normalize(cross(ds, da));
  let up = normalize(mix(vec3f(0.0, 1.0, 0.0), pr.n.xyz, 0.5));
  let bx = normalize(cross(up, vec3f(0.0, 0.0, 1.0))); let bz = cross(bx, up);
  var o: VO;
  o.wp = pr.p.xyz - up * 0.15 + bx * lp.x + up * lp.y + bz * lp.z;
  o.n = bx * n.x + up * n.y + bz * n.z;
  o.pos = clip(o.wp); o.uv = vec2f(s, a); o.k = vec4f(seed, H, 0.0, 0.0);
  return o;
}
@fragment fn fsSponge(i: VO) -> @location(0) vec4f {
  let hv = hash11(i.k.x * 9.0);
  var alb = vec3f(0.45, 0.22, 0.12);
  if (hv > 0.3) { alb = vec3f(0.5, 0.16, 0.12); }
  if (hv > 0.6) { alb = vec3f(0.36, 0.2, 0.26); }
  if (hv > 0.85) { alb = vec3f(0.55, 0.4, 0.2); }
  alb *= 0.8 + 0.4 * hash11(i.k.x * 3.7);
  let pores = nzl(i.wp * 6.0, max(log2(vdist(i.wp) * u.misc.z * 24.0), 0.0)).b;
  alb *= mix(0.6, 1.05, smoothstep(0.1, 0.4, pores));
  var ao = 1.0;
  if (i.uv.x > 0.72) { ao = 0.18 + 0.2 * (1.0 - (i.uv.x - 0.72) / 0.28); }
  ao *= mix(0.5, 1.0, sat(i.uv.x * 3.0));
  return finish(i.wp, i.n, alb, ao, 0.1, vec3f(0.0), 0.0);
}

// ================= branching coral =================
const CTUBE = 10u; const CTS = 6u; const CTG = 3u;
struct Tube { a: vec3f, d: vec3f, len: f32, r0: f32, r1: f32, };
fn rdir(h: u32) -> vec3f { let z = rnd(h) * 2.0 - 1.0; let a = rnd(h + 1u) * 6.2832; let r = sqrt(1.0 - z * z); return vec3f(r * cos(a), z, r * sin(a)); }
fn tubeOf(base: vec3f, up: vec3f, S: f32, sd: u32, idx: u32) -> Tube {
  var tr: Tube;
  tr.a = base - up * 0.1; tr.d = normalize(up + rdir(sd) * 0.25); tr.len = S * 0.55; tr.r0 = 0.12 * S; tr.r1 = 0.09 * S;
  if (idx == 0u) { return tr; }
  let bi = select((idx - 4u) / 2u + 1u, idx, idx < 4u);
  let hb = hashu(sd + bi * 977u);
  var br: Tube;
  br.a = tr.a + tr.d * tr.len * mix(0.55, 1.0, rnd(hb));
  br.d = normalize(tr.d * 0.5 + rdir(hb + 3u) * 0.8 + up * 0.25); br.len = S * mix(0.35, 0.6, rnd(hb + 7u)); br.r0 = 0.085 * S; br.r1 = 0.06 * S;
  if (idx < 4u) { return br; }
  let ht = hashu(sd + idx * 7919u);
  var tw: Tube;
  tw.a = br.a + br.d * br.len * mix(0.45, 1.0, rnd(ht));
  tw.d = normalize(br.d * 0.6 + rdir(ht + 3u) * 0.7 + up * 0.35); tw.len = S * mix(0.22, 0.42, rnd(ht + 5u)); tw.r0 = 0.06 * S; tw.r1 = 0.03 * S;
  return tw;
}
@vertex fn vsCoral(@builtin(vertex_index) vi: u32, @builtin(instance_index) ii: u32) -> VO {
  let pr = P[V[ii]];
  let S = pr.p.w; let sd = hashu(u32(pr.n.w * 1e6));
  let up = normalize(mix(vec3f(0.0, 1.0, 0.0), pr.n.xyz, 0.4));
  let per = CTS * CTG * 6u;
  let ti = vi / per; let r = vi % per; let q = r / 6u; let c = qc(r % 6u);
  let g = q / CTS; let sdx = q % CTS;
  let tb = tubeOf(pr.p.xyz, up, S, sd, ti);
  let s = (f32(g) + c.y) / f32(CTG);
  let a = (f32(sdx) + c.x) / f32(CTS) * 6.2832;
  let bx = normalize(cross(tb.d, vec3f(0.31, 0.0, 0.95))); let bz = cross(bx, tb.d);
  let nr = bx * cos(a) + bz * sin(a);
  let rad = mix(tb.r0, tb.r1, s);
  let tipCap = select(0.0, 1.0, ti >= 4u && g == CTG - 1u && c.y > 0.5);
  var o: VO;
  o.wp = tb.a + tb.d * (s * tb.len) + nr * rad * (1.0 - tipCap * 0.0) + tb.d * tipCap * tb.r1;
  o.n = normalize(nr + tb.d * 0.15); o.pos = clip(o.wp);
  o.uv = vec2f(s, select(0.0, 1.0, ti >= 4u)); o.k = vec4f(pr.n.w, 0.0, 0.0, 0.0);
  return o;
}
@fragment fn fsCoral(i: VO) -> @location(0) vec4f {
  let hv = hash11(i.k.x * 17.0);
  var base = vec3f(0.6, 0.3, 0.16);
  if (hv > 0.3) { base = vec3f(0.62, 0.5, 0.25); }
  if (hv > 0.55) { base = vec3f(0.6, 0.3, 0.38); }
  if (hv > 0.8) { base = vec3f(0.42, 0.3, 0.5); }
  let tip = i.uv.y * smoothstep(0.55, 1.0, i.uv.x);
  let alb = mix(base * 0.65, mix(base, vec3f(1.0, 0.95, 0.8), 0.5), tip);
  let emis = vec3f(0.0);
  return finish(i.wp, i.n, alb, mix(0.5, 1.0, i.uv.x * 0.5 + i.uv.y * 0.5), 0.15, emis, 0.2);
}

// ================= fish =================
@group(1) @binding(0) var<storage, read> FI: array<Fish>;
const FRING = 8u; const FSIDE = 6u;
fn fishSize(s: u32) -> f32 { var L = array<f32, 10>(0.42, 0.55, 0.75, 0.38, 0.3, 0.5, 0.62, 0.34, 0.46, 0.9); return L[s]; }
@vertex fn vsFish(@builtin(vertex_index) vi: u32, @builtin(instance_index) ii: u32) -> VO {
  let f = FI[V[ii]];
  let sc = u32(f.p.w);
  let L = fishSize(sc) * mix(0.85, 1.15, hash11(f32(V[ii]) * 0.37));
  let fw = normalize(f.v.xyz);
  let rt = normalize(cross(fw, vec3f(0.0, 1.0, 0.0)));
  let upv = cross(rt, fw);
  let ph = f.v.w;
  var lp: vec3f; var ln: vec3f; var part = 0.0; var s = 0.0;
  let body = FRING * FSIDE * 6u;
  if (vi < body) {
    let q = vi / 6u; let c = qc(vi % 6u);
    let ring = q / FSIDE; let side = q % FSIDE;
    s = (f32(ring) + c.y) / f32(FRING);
    let a = (f32(side) + c.x) / f32(FSIDE) * 6.2832;
    let pr = pow(max(sin(3.14159 * pow(s, 0.75)), 0.0), 0.8);
    let hh = 0.19 * L * pr; let ww = 0.1 * L * pr;
    lp = vec3f((s - 0.62) * L, cos(a) * hh, sin(a) * ww);
    ln = normalize(vec3f(0.0, cos(a) / max(hh, 1e-3), sin(a) / max(ww, 1e-3)));
  } else {
    let k = vi - body; // 2 tris: tail, dorsal
    part = 1.0;
    var T = array<vec3f, 6>(vec3f(-0.6, 0.0, 0.0), vec3f(-0.86, 0.2, 0.0), vec3f(-0.86, -0.2, 0.0), vec3f(0.08, 0.17, 0.0), vec3f(-0.25, 0.17, 0.0), vec3f(-0.12, 0.3, 0.0));
    lp = T[k] * L; ln = vec3f(0.0, 0.0, 1.0); s = (lp.x / L) + 0.62;
  }
  let x = lp.x / L;
  lp.z += sin(ph - x * 5.0) * 0.12 * L * pow(sat(0.45 - x), 1.6);
  var o: VO;
  o.wp = f.p.xyz + fw * lp.x + upv * lp.y + rt * lp.z;
  o.n = fw * ln.x + upv * ln.y + rt * ln.z;
  o.pos = clip(o.wp); o.uv = vec2f(s, lp.y / L); o.k = vec4f(f32(sc), part, hash11(f32(V[ii])), 0.0);
  return o;
}
@fragment fn fsFish(i: VO) -> @location(0) vec4f {
  let sc = u32(i.k.x);
  var top = vec3f(0.15, 0.25, 0.4); var bel = vec3f(0.85, 0.9, 0.95);
  var stripe = vec3f(0.0); var sp = 0.8;
  switch (sc % 5u) {
    case 1u: { top = vec3f(0.3, 0.36, 0.4); bel = vec3f(0.85, 0.87, 0.88); }
    case 2u: { top = vec3f(0.05, 0.3, 0.75); bel = vec3f(0.95, 0.85, 0.15); stripe = vec3f(0.95, 0.85, 0.15); }
    case 3u: { top = vec3f(0.75, 0.15, 0.35); bel = vec3f(1.0, 0.7, 0.75); }
    case 4u: { top = vec3f(0.1, 0.55, 0.55); bel = vec3f(0.8, 1.0, 0.95); stripe = vec3f(0.05, 0.1, 0.2); }
    default: {}
  }
  var alb = mix(bel, top, smoothstep(-0.04, 0.07, i.uv.y)) * mix(0.7, 1.0, smoothstep(0.0, 0.25, i.uv.x));
  alb *= mix(1.0, 0.15, smoothstep(0.012, 0.0, length(vec2f(i.uv.x - 0.86, i.uv.y - 0.03))));
  if (dot(stripe, stripe) > 0.0) { alb = mix(alb, stripe, smoothstep(0.3, 0.7, sin(i.uv.x * 22.0)) * 0.6); }
  if (i.k.y > 0.5) { alb = top * 0.8; sp = 0.2; }
  let vd = normalize(u.cam.xyz - i.wp);
  let sheen = irid(dot(normalize(i.n), vd) * 0.8 + i.k.z) * 0.15;
  return finish(i.wp, i.n, alb + sheen, 1.0, 0.25, vec3f(0.0), sp);
}

// ================= manta rays =================
const MU = 22u; const MV = 12u;
fn mantaPath(m: u32, t: f32) -> vec3f {
  let c = u.anc[10u + m];
  let a = t * (2.4 / c.w) * select(1.0, -1.0, (m & 1u) == 1u) + f32(m) * 2.1;
  return c.xyz + vec3f(cos(a) * c.w, sin(a * 2.0) * 2.5 + sin(a * 0.5) * 2.0, sin(a) * c.w * 0.75);
}
fn mantaLocal(uu: f32, vv: f32, t: f32, ph: f32) -> vec3f {
  let W = 7.5; let Lm = 4.2;
  let pf = pow(max(sin(3.14159 * pow(vv, 0.7)), 0.0), 0.75);
  let x = uu * W * 0.5 * pf;
  let ax = abs(uu);
  let z = (0.42 - vv) * Lm - ax * ax * 1.3 * pf;
  let flap = sin(t * 1.25 + ph - ax * 1.6) * 1.15 * pow(ax * pf, 1.5);
  let y = 0.34 * pow(1.0 - uu * uu, 2.0) * sin(3.14159 * vv) + flap - 0.12 * ax;
  return vec3f(x, y, z);
}
@vertex fn vsManta(@builtin(vertex_index) vi: u32, @builtin(instance_index) ii: u32) -> VO {
  let t = u.cam.w;
  let ph = f32(ii) * 1.7;
  let pos = mantaPath(ii, t);
  let fw = normalize(mantaPath(ii, t + 0.5) - pos);
  let rt = normalize(cross(fw, vec3f(0.0, 1.0, 0.0)));
  let bank = (mantaPath(ii, t + 2.0) - 2.0 * mantaPath(ii, t + 1.0) + pos);
  let upv = normalize(cross(rt, fw) - rt * dot(bank, rt) * 0.15);
  let grid = MU * MV * 6u;
  var lp: vec3f; var ln: vec3f; var uv: vec2f;
  if (vi < grid) {
    let q = vi / 6u; let c = qc(vi % 6u);
    let iv = q / MU; let iu = q % MU;
    let uu = (f32(iu) + c.x) / f32(MU) * 2.0 - 1.0;
    let vv = (f32(iv) + c.y) / f32(MV);
    lp = mantaLocal(uu, vv, t, ph);
    let du = mantaLocal(uu + 0.01, vv, t, ph) - mantaLocal(uu - 0.01, vv, t, ph);
    let dv = mantaLocal(uu, vv + 0.01, t, ph) - mantaLocal(uu, vv - 0.01, t, ph);
    let cr = cross(du, dv);
    ln = select(vec3f(0.0, 1.0, 0.0), cr * inverseSqrt(max(dot(cr, cr), 1e-20)), dot(cr, cr) > 1e-14);
    uv = vec2f(uu, vv);
  } else {
    let k = vi - grid; let q = k / 6u; let c = qc(k % 6u);
    let s = (f32(q) + c.y) / 4.0;
    let z = -4.2 * 0.58 - s * 3.6;
    lp = vec3f((c.x - 0.5) * 0.08 * (1.0 - s) + sin(t * 1.25 + ph - 2.0 - s * 3.0) * 0.25 * s, 0.1 + sin(t * 1.25 + ph - s * 2.0) * 0.2 * s, z);
    ln = vec3f(0.0, 1.0, 0.0); uv = vec2f(0.0, 1.2);
  }
  var o: VO;
  lp *= select(1.0, 0.42, ii >= 3u);   // instances 3-5 are spotted eagle rays
  o.wp = pos + rt * lp.x + upv * lp.y + fw * lp.z;
  o.n = rt * ln.x + upv * ln.y + fw * ln.z;
  o.pos = clip(o.wp); o.uv = uv; o.k = vec4f(f32(ii), 0.0, 0.0, 0.0);
  return o;
}
@fragment fn fsManta(i: VO, @builtin(front_facing) ff: bool) -> @location(0) vec4f {
  let v = i.wp - u.cam.xyz;
  let n = i.n * inverseSqrt(max(dot(i.n, i.n), 1e-12));
  let topSide = dot(n, v) < 0.0;
  let ax = abs(i.uv.x);
  var alb: vec3f;
  if (topSide) {
    alb = vec3f(0.05, 0.06, 0.08);
    let sh = smoothstep(0.3, 0.0, length(vec2f(ax - 0.3, i.uv.y - 0.32))) ;
    alb = mix(alb, vec3f(0.6, 0.65, 0.7), sh * 0.8 * select(1.0, 0.0, i.k.x > 2.5));
    if (i.k.x > 2.5) { alb = mix(vec3f(0.07, 0.07, 0.08), vec3f(0.75, 0.75, 0.72), smoothstep(0.82, 0.88, 1.0 - nz(vec3f(i.uv * 9.0, i.k.x)).b)); }
  } else {
    alb = mix(vec3f(0.85, 0.88, 0.9), vec3f(0.12, 0.13, 0.15), smoothstep(0.6, 0.95, ax + i.uv.y * 0.2));
    let spots = smoothstep(0.62, 0.7, nz(vec3f(i.uv * 6.0, i.k.x * 3.0)).b * -1.0 + 1.0);
    alb = mix(alb, vec3f(0.1), spots * 0.6);
  }
  return finish(i.wp, n, alb, 1.0, 0.2, vec3f(0.0), 0.3);
}

// ================= rigging =================
const RSEG = 16u; const RSIDE = 4u; const NROPE = 29u;
fn ropeEnds(i: u32) -> array<vec4f, 2> {
  var R = array<vec4f, 58>(
    vec4f(0.0, 17.3, -1.6, 0.5), vec4f(-2.4, 1.5, -6.3, 0.05), vec4f(0.0, 17.3, -1.6, 0.5), vec4f(-0.8, 1.5, -6.4, 0.05),
    vec4f(0.0, 17.3, -1.6, 0.5), vec4f(0.8, 1.5, -6.4, 0.05), vec4f(0.0, 17.3, -1.6, 0.5), vec4f(2.4, 1.5, -6.3, 0.05),
    vec4f(0.0, 17.3, 1.6, 0.5), vec4f(-2.4, 1.5, 6.3, 0.05), vec4f(0.0, 17.3, 1.6, 0.5), vec4f(-0.8, 1.5, 6.4, 0.05),
    vec4f(0.0, 17.3, 1.6, 0.5), vec4f(0.8, 1.5, 6.4, 0.05), vec4f(0.0, 17.3, 1.6, 0.5), vec4f(2.4, 1.5, 6.3, 0.05),
    vec4f(0.0, 26.3, -0.9, 0.2), vec4f(-0.6, 17.6, -1.8, 0.035), vec4f(0.0, 26.3, -0.9, 0.2), vec4f(0.6, 17.6, -1.8, 0.035),
    vec4f(0.0, 26.3, 0.9, 0.2), vec4f(-0.6, 17.6, 1.8, 0.035), vec4f(0.0, 26.3, 0.9, 0.2), vec4f(0.6, 17.6, 1.8, 0.035),
    vec4f(16.6, 14.9, -1.4, 0.4), vec4f(15.0, 3.0, -5.2, 0.045), vec4f(16.6, 14.9, -1.4, 0.4), vec4f(16.6, 3.0, -5.0, 0.045),
    vec4f(16.6, 14.9, -1.4, 0.4), vec4f(18.2, 3.0, -4.7, 0.045), vec4f(16.6, 14.9, 1.4, 0.4), vec4f(15.0, 3.0, 5.2, 0.045),
    vec4f(16.6, 14.9, 1.4, 0.4), vec4f(16.6, 3.0, 5.0, 0.045), vec4f(16.6, 14.9, 1.4, 0.4), vec4f(18.2, 3.0, 4.7, 0.045),
    vec4f(-16.0, 12.4, -1.1, 0.35), vec4f(-17.5, 3.4, -5.6, 0.04), vec4f(-16.0, 12.4, -1.1, 0.35), vec4f(-16.0, 3.4, -5.7, 0.04),
    vec4f(-16.0, 12.4, -1.1, 0.35), vec4f(-14.5, 3.4, -5.8, 0.04), vec4f(-16.0, 12.4, 1.1, 0.35), vec4f(-17.5, 3.4, 5.6, 0.04),
    vec4f(-16.0, 12.4, 1.1, 0.35), vec4f(-16.0, 3.4, 5.7, 0.04), vec4f(-16.0, 12.4, 1.1, 0.35), vec4f(-14.5, 3.4, 5.8, 0.04),
    vec4f(0.0, 26.0, 0.0, 1.2), vec4f(16.7, 15.2, 0.0, 0.055), vec4f(16.7, 22.0, 0.0, 1.0), vec4f(32.5, 4.8, 0.0, 0.05),
    vec4f(-16.0, 12.6, 0.0, 0.8), vec4f(0.0, 15.5, 0.0, 0.05), vec4f(0.5, 15.9, 9.3, 3.5), vec4f(4.0, 2.4, 7.0, 0.035),
    vec4f(0.1, 15.1, -9.3, 2.5), vec4f(-2.5, 5.0, -7.6, 0.035));
  return array<vec4f, 2>(R[i * 2u], R[i * 2u + 1u]);
}
@vertex fn vsRope(@builtin(vertex_index) vi: u32, @builtin(instance_index) ii: u32) -> VO {
  let e = ropeEnds(ii);
  let q = vi / 6u; let c = qc(vi % 6u);
  let sg = q / RSIDE; let sd = q % RSIDE;
  let s = (f32(sg) + c.y) / f32(RSEG);
  let ang = (f32(sd) + c.x) / f32(RSIDE) * 6.2832;
  let t = u.cam.w;
  let sw = sin(t * 0.6 + f32(ii) * 1.7 + s * 3.0) * 0.06 * e[0].w;
  let l0 = mix(e[0].xyz, e[1].xyz, s) - vec3f(0.0, 6.0 * e[0].w * s * (1.0 - s) + 0.25 * s * (1.0 - s), sw);
  let l1 = mix(e[0].xyz, e[1].xyz, s + 0.01) - vec3f(0.0, (6.0 * e[0].w + 0.25) * (s + 0.01) * (0.99 - s), sw);
  let p0 = shipWorld(l0); let tg = normalize(shipWorld(l1) - p0);
  let bx = normalize(cross(tg, vec3f(0.31, 0.9, 0.3))); let bz = cross(tg, bx);
  let nr = bx * cos(ang) + bz * sin(ang);
  let r = max(e[1].w * 0.7, length(p0 - u.cam.xyz) * u.misc.z * 0.6);
  var o: VO;
  o.wp = p0 + nr * r; o.pos = clip(o.wp); o.n = nr; o.uv = vec2f(s, ang); o.k = vec4f(f32(ii), 0.0, 0.0, 0.0);
  return o;
}
@fragment fn fsRope(i: VO) -> @location(0) vec4f {
  let tw = 0.85 + 0.15 * nz(i.wp * 6.0).g;
  let fuzz = nz(i.wp * 2.0).r;
  let alb = mix(vec3f(0.05, 0.045, 0.04), vec3f(0.12, 0.16, 0.1), smoothstep(0.45, 0.7, fuzz) * 0.6) * tw;
  return finish(i.wp, i.n, alb, 1.0, 0.2, vec3f(0.0), 0.0);
}

// ================= kelp gas bladders (pneumatocysts) =================
struct BO { @builtin(position) pos: vec4f, @location(0) wp: vec3f, @location(1) uv: vec2f, @location(2) @interpolate(flat) c: vec4f, };
@vertex fn vsBladder(@builtin(vertex_index) vi: u32, @builtin(instance_index) ii: u32) -> BO {
  let pr = P[V[ii]];
  let H = pr.p.w; let seed = pr.n.w; let base = pr.p.xyz - vec3f(0.0, 0.4, 0.0);
  let b = vi / 6u; let c = qc(vi % 6u);
  let fb = (f32(b) + 0.5) / f32(KNB);
  let hs = hash11(seed * 7.0 + f32(b) * 1.37);
  let hb = H * (0.05 + 0.93 * fb) + (hs - 0.5) * 0.5;
  let ang = hash11(seed * 3.1 + f32(b) * 0.917) * 6.2832;
  let od = vec3f(cos(ang), 0.0, sin(ang));
  let att = kelpPt(base, hb, H, seed) + normalize(od * 0.8 + vec3f(0.0, 0.6, 0.0)) * 0.1;
  let r = 0.04 * mix(0.8, 1.3, hs);
  let dist = vdist(att);
  let sz = max(r, dist * u.misc.z * 0.8);
  let cc = c * 2.0 - 1.0;
  var o: BO;
  o.wp = att; o.pos = clip(att + (u.right.xyz * cc.x + u.up.xyz * cc.y) * sz * 1.15); o.uv = cc * 1.15;
  o.c = vec4f(r / sz, dist, 0.0, 0.0);
  if (dist > 60.0) { o.pos = vec4f(0.0, 0.0, -1.0, 1.0); }
  return o;
}
struct BF { @location(0) c: vec4f, @builtin(sample_mask) m: u32, };
@fragment fn fsBladder(i: BO) -> BF {
  let d2 = dot(i.uv, i.uv);
  var o: BF;
  let cov = sat((1.0 - sqrt(d2)) / max(fwidth(sqrt(d2)), 1e-3) + 0.5);
  o.m = (1u << u32(round(cov * 4.0 * sat(i.c.x * i.c.x * 4.0)))) - 1u;
  let n = normalize(u.right.xyz * i.uv.x + u.up.xyz * i.uv.y - u.fwd.xyz * sqrt(max(1.0 - d2, 0.0)));
  let alb = vec3f(0.17, 0.13, 0.05);
  o.c = finish(i.wp + n * 0.04, n, alb, 1.0, 0.4, vec3f(0.0), 0.05);
  return o;
}

// ================= tattered sails =================
const SLU = 20u; const SLV = 14u;
fn sailP(ii: u32, uu: f32, vv: f32) -> vec3f {
  var A = array<vec3f, 3>(vec3f(0.0, 11.0, -7.6), vec3f(16.4, 9.9, -6.3), vec3f(0.3, 11.8, 0.0));
  var B = array<vec3f, 3>(vec3f(0.6, 12.6, 7.6), vec3f(16.2, 8.4, 6.3), vec3f(0.6, 12.6, 7.6));
  var Hh = array<f32, 3>(8.2, 6.0, 4.0);
  let t = u.cam.w;
  let top = mix(A[ii], B[ii], uu);
  let drop = Hh[ii] * vv * (0.75 + 0.25 * sin(uu * 9.0 + f32(ii) * 2.0));
  let belly = sin(3.14159 * uu) * sin(3.14159 * min(vv * 0.85, 1.0)) * 1.3 + 0.9 * vv * vv;
  let wave = sin(t * 0.7 + uu * 5.0 + vv * 3.0 + f32(ii)) * 0.25 * vv + sin(t * 1.3 - uu * 9.0 + vv * 6.0) * 0.08 * vv;
  return shipWorld(top + vec3f(-(belly + wave) - 0.3, -drop - 0.25, sin(t * 0.5 + vv * 4.0) * 0.15 * vv));
}
@vertex fn vsSail(@builtin(vertex_index) vi: u32, @builtin(instance_index) ii: u32) -> VO {
  let q = vi / 6u; let c = qc(vi % 6u);
  let uu = (f32(q % SLU) + c.x) / f32(SLU); let vv = (f32(q / SLU) + c.y) / f32(SLV);
  let p = sailP(ii, uu, vv);
  let du = sailP(ii, uu + 0.02, vv) - sailP(ii, uu - 0.02, vv);
  let dv = sailP(ii, uu, vv + 0.02) - sailP(ii, uu, vv - 0.02);
  var o: VO;
  o.wp = p; o.pos = clip(p); o.n = cross(du, dv); o.uv = vec2f(uu, vv); o.k = vec4f(f32(ii), 0.0, 0.0, 0.0);
  return o;
}
struct SO { @location(0) c: vec4f, @builtin(sample_mask) m: u32, };
@fragment fn fsSail(i: VO) -> SO {
  let foot = vdist(i.wp) * u.misc.z;
  let lod = max(log2(foot * 16.0), 0.0);
  // tatter mask: rips grow toward the foot of the sail; long vertical tears
  let n1 = nzl(vec3f(i.uv.x * 14.0, i.uv.y * 3.5, i.k.x * 7.0), lod).r;
  let n2 = nzl(vec3f(i.uv * vec2f(5.0, 2.0), i.k.x * 3.0 + 9.0), lod).g;
  let keep = n1 * 0.55 + n2 * 0.45 - (0.28 + 0.34 * i.uv.y * i.uv.y) + 0.12 * step(i.uv.y, 0.04);
  let a = sat(keep / max(fwidth(keep), 1e-4) + 0.5);
  let weave = 0.85 + 0.15 * nzl(vec3f(i.uv.x * 220.0, i.uv.y * 160.0, 1.0), max(log2(foot * 90.0), 0.0)).r;
  var alb = vec3f(0.02, 0.019, 0.02) * weave * (0.7 + 0.6 * n2);
  alb = mix(alb, vec3f(0.07, 0.12, 0.07), smoothstep(0.5, 0.75, nzl(vec3f(i.uv * 3.0, 4.0), lod).b) * 0.5);
  var o: SO;
  o.c = finish(i.wp, i.n, alb, 1.0, 0.08, vec3f(0.0), 0.0);
  let cnt = u32(round(a * 4.0));
  o.m = (1u << cnt) - 1u;
  return o;
}

// ================= raymarched terrain / set pieces / surface =================
@group(1) @binding(0) var maxT: texture_2d<f32>;
struct FO { @location(0) c: vec4f, @builtin(frag_depth) d: f32, };
@vertex fn vsFull(@builtin(vertex_index) vi: u32) -> @builtin(position) vec4f {
  let x = f32((vi << 1u) & 2u); let y = f32(vi & 2u);
  return vec4f(x * 2.0 - 1.0, y * 2.0 - 1.0, 0.0, 1.0);
}
fn rayDir(fc: vec2f) -> vec3f {
  let ndc = vec2f(fc.x * u.res.z * 2.0 - 1.0, 1.0 - fc.y * u.res.w * 2.0);
  return normalize(u.fwd.xyz + u.right.xyz * (ndc.x * u.right.w) + u.up.xyz * (ndc.y * u.up.w));
}
fn calcN(p: vec3f, t: f32, m: f32) -> vec3f {
  let e = clamp(0.0015 * t, select(0.075, 0.07, m > 1.5), 0.14);
  let k = vec2f(1.0, -1.0);
  return nrmz(k.xyy * mapD(p + k.xyy * e) + k.yyx * mapD(p + k.yyx * e) + k.yxy * mapD(p + k.yxy * e) + k.xxx * mapD(p + k.xxx * e), vec3f(0.0, 1.0, 0.0));
}
fn surfaceCol(ro: vec3f, rd: vec3f, ts: f32) -> vec3f {
  let p = ro + rd * ts;
  let t = u.cam.w;
  let foot = ts * u.misc.z / max(rd.y, 0.12);
  let amp = 1.0 - 0.85 * smoothstep(0.04, 0.5, foot);
  var g = vec2f(0.0);
  var D = array<vec4f, 5>(vec4f(0.8, 0.6, 0.45, 1.1), vec4f(-0.5, 0.86, 0.71, 1.5), vec4f(0.2, -0.98, 1.1, 2.0), vec4f(-0.9, -0.3, 1.7, 2.6), vec4f(0.6, -0.8, 2.6, 3.4));
  for (var i = 0; i < 5; i++) {
    let d = D[i];
    let ph = dot(d.xy, p.xz) * d.z + t * d.w;
    g += d.xy * cos(ph) * (0.04 / (1.0 + f32(i) * 0.6)) * d.z;
  }
  let nl = max(log2(foot * 4.0 * 0.4), 0.0);
  let n1 = nzl(vec3f(p.xz * 0.9 + vec2f(t * 0.3, t * 0.2), t * 0.2), nl).rg - 0.5;
  g += n1 * 0.22;
  let n2 = nzl(vec3f(p.xz * 2.6 - vec2f(t * 0.5, -t * 0.35), t * 0.35 + 7.0), max(log2(foot * 4.0 * 2.6), 0.0)).rg - 0.5;
  g += n2 * 0.1 * (1.0 - smoothstep(0.02, 0.15, foot));
  let n = normalize(vec3f(-g.x * amp, 1.0, -g.y * amp));
  let cosi = dot(rd, n);
  let eta = 1.333;
  let st2 = eta * eta * (1.0 - cosi * cosi);
  let refl = reflect(rd, -n);
  let deep = fogCol(-4.0, vec3f(refl.x, -0.15, refl.z)) * 1.1;
  let tw = 1.0 - smoothstep(0.8, 1.0, st2);
  if (tw <= 0.0) { return deep; }
  let ct = sqrt(max(1.0 - st2, 0.0));
  let rs = (eta * cosi - ct) / (eta * cosi + ct); let rp = (eta * ct - cosi) / (eta * ct + cosi);
  let F = 0.5 * (rs * rs + rp * rp);
  let r = normalize(eta * rd - (eta * cosi - ct) * n);
  let sunA = normalize(vec3f(0.38, 0.86, 0.25));
  var sky = mix(vec3f(0.55, 0.8, 0.95), vec3f(0.3, 0.6, 1.0), r.y) * 1.6;
  let sd = max(dot(r, sunA), 0.0);
  let sharp = mix(40.0, 1400.0, amp);
  sky += vec3f(1.0, 0.95, 0.85) * (pow(sd, sharp) * 30.0 * sharp / 1400.0 + pow(sd, 20.0) * 4.0);
  return mix(deep, mix(sky, deep, F), tw);
}
fn terrainCol(p: vec3f, n: vec3f, t: f32, m: f32, rd: vec3f) -> vec3f {
  // pixel footprint on the surface: grows at grazing angles (filters detail that would otherwise sparkle)
  let foot = t * u.misc.z / max(abs(dot(n, rd)), 0.2);
  var vent = vec3f(0.0);
  let l1 = max(log2(foot * 4.0 * 0.12), 0.0);
  let l2 = max(log2(foot * 4.0 * 0.5), 0.0);
  let l3 = max(log2(foot * 4.0 * 0.3), 0.0);
  let a = nzl(p * 0.12, l1);
  let b = nzl(p * 0.5 + 3.0, l2);
  let w = nzl(p * 0.3 + 7.0, l3);
  var alb: vec3f;
  var nn = n;
  if (m < 1.5) {
    let wh = worldH(p.xz);
    // rock: cool grey-brown with strata, cracks and pink coralline crust on exposed faces
    var rock = mix(vec3f(0.2, 0.19, 0.18), vec3f(0.36, 0.33, 0.29), a.r);
    rock *= 0.85 + 0.15 * sin(p.y * 1.7 + a.g * 5.0);
    rock *= mix(0.7, 1.0, smoothstep(0.0, 0.3 + foot * 2.0, w.a));
    let cor = smoothstep(0.45, 0.75, nzl(p * 0.07 + 3.0, l1).g) * smoothstep(-0.2, 0.5, n.y);
    rock = mix(rock, vec3f(0.5, 0.33, 0.33) * (0.8 + 0.4 * b.g), cor * 0.55);
    let turf = smoothstep(0.3, 0.8, n.y) * smoothstep(0.4, 0.72, nzl(p * 0.09 + 9.0, l1).r);
    rock = mix(rock, vec3f(0.2, 0.22, 0.12) * (0.8 + 0.4 * b.r), turf * 0.6);   // algal turf
    // sand: pale carbonate sand, darker silt in hollows, shell grit
    var sand = vec3f(0.62, 0.58, 0.48) * (0.85 + 0.25 * b.r);
    sand = mix(sand, vec3f(0.5, 0.47, 0.4), smoothstep(0.6, 0.25, a.g) * 0.3);
    sand *= 1.0 - 0.18 * smoothstep(0.75, 0.9, nzl(p * 2.4 + 5.0, max(log2(foot * 40.0), 0.0)).b) * (1.0 - smoothstep(0.02, 0.06, foot));
    let sandW = sat(wh.sand * 1.4) * smoothstep(0.55, 0.85, n.y);
    alb = mix(rock, sand, sandW);
    // seagrass meadows tint the ground beneath
    alb = mix(alb, vec3f(0.36, 0.36, 0.26), wh.grass * sandW * 0.3);
    // ripples on open sand (normal perturbation, faded by footprint)
    let rf = (1.0 - smoothstep(0.015, 0.08, foot)) * sandW;
    if (rf > 0.0) {
      let dir = normalize(vec2f(0.83, 0.55));
      let ph = dot(p.xz, dir) * 2.4 + 3.0 * a.g + 2.0 * b.r;
      let side = vec3f(dir.x, 0.0, dir.y);
      nn = nrmz(nn + (side - n * dot(side, n)) * cos(ph) * 0.35 * rf, n);
    }
  } else if (m < 2.5) {
    let q = shipLocal(p);
    let nl = shipLocal(p + n) - q;
    let vis = shipVis(p + n * 0.4);
    let deckF = smoothstep(0.55, 0.75, abs(nl.y));
    let fe = foot / max(abs(dot(n, rd)), 0.15);
    let outer = smoothstep(0.45, 0.85, vis) * (1.0 - deckF) * smoothstep(0.35, 0.75, abs(nl.z));
    let wbase = mix(vec3f(0.15, 0.115, 0.085), vec3f(0.1, 0.082, 0.066), outer);
    var bump = 0.0;
    alb = vec3f(0.0);
    for (var o = 0; o < 2; o++) {
      let wgt = select(1.0 - deckF, deckF, o == 1);
      if (wgt < 0.001) { continue; }
      let pw = select(0.28, 0.3, o == 1);
      let pc = select(q.y, q.z, o == 1) / pw;
      let row = floor(pc); let pf = fract(pc);
      let jx = fract(q.x / 5.5 + hash11(row * 0.37 + f32(o) * 5.0));
      let fp = fe / pw; let fj = fe / 5.5;
      var groove = sat((0.035 - min(pf, 1.0 - pf)) / max(fp, 1e-4) + 0.5);
      groove = mix(groove, 0.07, smoothstep(0.03, 0.12, fp));
      var butt = sat((0.004 - min(jx, 1.0 - jx)) / max(fj, 1e-5) + 0.5);
      butt = mix(butt, 0.008, smoothstep(0.004, 0.015, fj));
      let grain = mix(nzl(vec3f(q.x * 0.6, pc * 7.0, row * 3.1), max(log2(fe * 4.0 * 7.0 / pw), 0.0)).r, 0.5, smoothstep(0.02, 0.06, fe));
      let tone = mix(0.75 + 0.5 * hash11(row * 1.7 + floor(q.x / 5.5 + hash11(row * 0.37)) * 0.61), 1.0, smoothstep(0.15, 0.5, fp));
      alb += wgt * wbase * tone * (0.75 + 0.5 * grain) * (1.0 - 0.55 * max(groove, butt));
      bump += wgt * (smoothstep(0.035 + fp, 0.0, pf) - smoothstep(0.965 - fp, 1.0, pf)) * (1.0 - smoothstep(0.02, 0.07, fp));
    }
    let gdir = mix(nrmz(vec3f(0.0, 1.0, 0.0) - n * n.y, vec3f(1.0, 0.0, 0.0)), nrmz(cross(n, vec3f(1.0, 0.0, 0.0)), vec3f(0.0, 0.0, 1.0)), deckF);
    nn = nrmz(nn + gdir * bump * 0.35, n);
    // marine growth where light reaches; silt settles on up-facing wood
    let grow = smoothstep(0.15, 0.7, vis);
    alb = mix(alb, vec3f(0.06, 0.09, 0.06) * (0.7 + 0.6 * b.r), smoothstep(0.45, 0.75, a.g + n.y * 0.2) * grow * 0.45);
    alb = mix(alb, vec3f(0.5, 0.46, 0.4), smoothstep(0.1, 0.03 + foot * 2.0, w.b) * grow * 0.55);                // barnacle clusters
    alb = mix(alb, vec3f(0.42, 0.24, 0.26), smoothstep(0.66, 0.76, nzl(p * 0.5 + 21.0, l2).r) * smoothstep(0.5, 0.9, vis) * 0.3);       // coralline crust
    alb = mix(alb, vec3f(0.22, 0.21, 0.18) * (0.8 + 0.4 * b.g), smoothstep(0.55, 0.95, n.y) * smoothstep(0.25, 0.6, a.r + 0.3) * 0.75); // silt
    alb *= mix(0.6, 1.0, smoothstep(0.1, 0.6, vis));                                                // grime away from openings
  } else if (m > 3.5) {
    // monuments: marble, corroded aluminium, steel, bone, iron, vent rock
    let k = u32(m - 4.0 + 0.5);
    let fine = nzl(p * 2.2, max(log2(foot * 4.0 * 2.2), 0.0)).r;
    var C = array<vec3f, 6>(vec3f(0.62, 0.6, 0.55), vec3f(0.4, 0.42, 0.4), vec3f(0.17, 0.17, 0.17), vec3f(0.64, 0.6, 0.5), vec3f(0.16, 0.12, 0.1), vec3f(0.12, 0.11, 0.1));
    alb = C[min(k, 5u)] * (0.8 + 0.3 * a.r + 0.12 * (fine - 0.5));
    // rust bloom on metal, mineral staining on the vents
    if (k == 1u || k == 2u || k == 4u) { alb = mix(alb, vec3f(0.36, 0.17, 0.08), smoothstep(0.5, 0.78, b.r + (1.0 - n.y) * 0.1) * 0.6); }
    if (k == 5u) { alb = mix(alb, vec3f(0.55, 0.42, 0.25), smoothstep(0.55, 0.8, b.g) * 0.6); alb = mix(alb, vec3f(0.75, 0.72, 0.65), smoothstep(0.6, 0.85, w.r) * smoothstep(0.3, 0.8, n.y) * 0.5); }
    // marine growth and silt on everything that has lain here for decades
    alb = mix(alb, vec3f(0.18, 0.22, 0.12) * (0.8 + 0.4 * b.r), smoothstep(0.45, 0.75, a.g + n.y * 0.25) * 0.55);
    alb = mix(alb, vec3f(0.5, 0.33, 0.33), smoothstep(0.6, 0.8, nzl(p * 0.5 + 21.0, l2).r) * 0.35);
    alb = mix(alb, vec3f(0.5, 0.47, 0.4), smoothstep(0.6, 0.95, n.y) * 0.45);
  } else {
    let fine = nzl(p * 2.2, max(log2(foot * 4.0 * 2.2), 0.0)).r;
    alb = vec3f(0.5, 0.48, 0.43) * (0.82 + 0.22 * a.r + 0.12 * (fine - 0.5));
    let fq = flukeLocal(p);
    alb = mix(alb, vec3f(0.27, 0.27, 0.26) * (0.8 + 0.3 * b.g), smoothstep(1.9, 1.6, fq.y));          // darker basalt plinth
    alb *= mix(0.7, 1.0, smoothstep(-2.6, -1.2, fq.y));                                                    // silt-stained foot
    alb = mix(alb, vec3f(0.5, 0.47, 0.42), smoothstep(0.1, 0.035 + foot * 2.0, w.b) * 0.6);               // barnacle clusters
    alb = mix(alb, vec3f(0.1, 0.16, 0.08) * (0.7 + 0.6 * b.r), smoothstep(0.5, 0.72, a.g + n.y * 0.2) * 0.65); // algae film on up-facing stone
    alb = mix(alb, vec3f(0.62, 0.4, 0.2), smoothstep(0.5, 0.85, b.r) * 0.35);
    alb = mix(alb, vec3f(0.22, 0.34, 0.24), smoothstep(0.45, 0.8, w.g) * smoothstep(0.3, 0.9, n.y) * 0.6);
  }
  // high-frequency bump, faded with footprint
  let bf = 1.0 - smoothstep(0.01, 0.05, foot);
  if (bf > 0.0) {
    // central differences spanning one noise texel: the linearly-filtered texture has a
    // piecewise-constant gradient inside a texel, so sub-texel offsets produce facets
    let e = 0.16; let q = p * 1.6; let o = e * 1.6;
    let gx = nz(q + vec3f(o, 0.0, 0.0)).r - nz(q - vec3f(o, 0.0, 0.0)).r;
    let gy = nz(q + vec3f(0.0, o, 0.0)).r - nz(q - vec3f(0.0, o, 0.0)).r;
    let gz = nz(q + vec3f(0.0, 0.0, o)).r - nz(q - vec3f(0.0, 0.0, o)).r;
    let gg = vec3f(gx, gy, gz) / (2.0 * e);
    nn = nrmz(nn - (gg - n * dot(gg, n)) * 0.3 * bf, n);
  }
  if (m > 8.5) {   // hot, mineral-laden water shimmering at the vent throats
    var gl = 0.0;
    for (var k = 0; k < 4; k++) { let v = VENTP[k]; gl += exp(-length(p - (mon.m[5].xyz + vec3f(v.x, 1.5 + v.w, v.z))) * 1.2); }
    vent = vec3f(1.0, 0.42, 0.12) * gl * 0.5;
  }
  // ambient occlusion from the distance field
  var occ = 0.0;
  occ += (0.6 - mapD(p + n * 0.6)) * 0.5;
  occ += (1.8 - mapD(p + n * 1.8)) * 0.22;
  occ += (4.5 - sdfTex(p + n * 4.5)) * 0.08;
  let ao = sat(1.0 - occ) * max(shipVis(p + n * 0.35), 0.03);
  let sh = softShadow(p, n);
  if (u.misc.y > 2.5) { let k = u.misc.y; return select(select(select(vec3f(ao), vec3f(sh), k > 3.5), alb, k > 4.5), nn * 0.5 + 0.5, k > 5.5) * 0.25; }
  var c = lightSurfS(p, nn, alb, ao * ao, foot, 0.0, sh, torchS(p, nn));
  // soft wet sheen
  let h = normalize(LDIR - rd);
  c += sunAt(p.y) * sh * pow(max(dot(nn, h), 0.0), 24.0) * 0.04 * ao;
  return c + vent;
}
@fragment fn fsTerrain(@builtin(position) fc: vec4f) -> FO {
  let ro = u.cam.xyz;
  let rd = rayDir(fc.xy);
  let cz = dot(rd, u.fwd.xyz);
  let rz = textureLoad(maxT, vec2i(fc.xy), 0).r;
  let covered = rz < 1e5;
  var tEnd = min(min(rz / cz, FAR), winExit(ro, rd));
  let ts = select(1e9, -ro.y / rd.y, rd.y > 0.0);
  tEnd = min(tEnd, ts);
  var t = 0.02; var hit = false; var m = 1.0; var ns = 0.0;
  for (var i = 0; i < 180; i++) {
    ns += 1.0;
    let p = ro + rd * t;
    let r = mapS(p);
    if (r.x < 0.0009 * t + 0.003) { hit = true; m = r.y; break; }
    // set pieces and monuments use non-Euclidean distance bounds: march them conservatively
    t += select(r.x * select(0.82, select(0.6, 0.45, r.y > 2.5), r.y > 1.5), r.x * 0.97, r.x > 3.0);
    if (t > tEnd) { break; }
  }
  var o: FO;
  if (u.misc.y > 1.5 && u.misc.y < 2.5) { o.c = vec4f(ns / 255.0, 0.0, 0.0, 1.0); o.d = 0.0; return o; }
  if (!hit && t < tEnd) { hit = true; }   // exhausted on grazing ray: shade anyway
  if (hit) {
    // refine
    for (var k = 0; k < 2; k++) { t += mapD(ro + rd * t) * 0.9; }
    let p = ro + rd * t;
    let n = calcN(p, t, m);
    let c = terrainCol(p, n, t, m, rd);
    o.c = vec4f(applyFog(c, ro, rd, t), 1.0);
    o.d = u.fwd.w / max(t * cz, 1e-4);
    return o;
  }
  if (covered) { discard; }
  if (rd.y > 0.0) {
    o.c = vec4f(applyFog(surfaceCol(ro, rd, ts), ro, rd, ts), 1.0);
    o.d = select(0.0, u.fwd.w / max(ts * cz, 1e-4), ts < FAR);
    return o;
  }
  o.c = vec4f(applyFog(vec3f(0.0), ro, rd, FAR * 4.0), 1.0);
  o.d = 0.0;
  return o;
}

// ================= particles: marine snow + sparkles =================
struct PO { @builtin(position) pos: vec4f, @location(0) uv: vec2f, @location(1) col: vec3f, };
@vertex fn vsSnow(@builtin(vertex_index) vi: u32, @builtin(instance_index) ii: u32) -> PO {
  let h = hashu(ii * 3u + 11u);
  let sd = vec3f(rnd(h), rnd(h + 1u), rnd(h + 2u));
  let t = u.cam.w;
  let B = 46.0;
  let cam = u.cam.xyz;
  let drift = vec3f(0.18, -0.06, 0.1) * t + vec3f(sin(t * 0.3 + sd.x * 30.0), sin(t * 0.23 + sd.y * 30.0), cos(t * 0.27 + sd.z * 30.0)) * 0.6;
  let wp = cam + (fract((sd * B - cam + drift) / B) - 0.5) * B;
  let sparkle = rnd(h + 3u) < 0.2;
  var size = mix(0.008, 0.022, rnd(h + 4u));
  if (sparkle) { size = 0.014; }
  let v = wp - cam; let dist = length(v);
  let foot = dist * u.misc.z;
  let sz = max(size, foot * 1.3);
  let energy = (size * size) / (sz * sz);
  let c = qc(vi);
  let cc = c * 2.0 - 1.0;
  let pos = wp + (u.right.xyz * cc.x + u.up.xyz * cc.y) * sz;
  let fade = (1.0 - smoothstep(B * 0.32, B * 0.48, dist)) * smoothstep(1.2, 3.0, dist);
  let T = exp(-SIG * dist);
  var col: vec3f;
  if (sparkle) {
    let tw = pow(0.5 + 0.5 * sin(t * (1.0 + rnd(h + 5u) * 3.0) + rnd(h + 6u) * 50.0), 8.0);
    let z = kelpZone(wp) * smoothstep(-48.0, -30.0, wp.y);
    col = mix(vec3f(1.0, 0.72, 0.22), vec3f(0.5, 1.0, 0.35), step(0.5, rnd(h + 7u))) * tw * z * 3.0;
  } else {
    col = vec3f(0.55, 0.8, 0.85) * (ambAt(wp.y, 1.0) * 0.9 * shipVis(wp) + sunAt(wp.y) * 0.025 * shadowV(wp)) + torchAt(wp) * 0.5;
  }
  var o: PO;
  o.pos = clip(pos); o.uv = cc; o.col = col * energy * fade * T;
  return o;
}
@fragment fn fsSnow(i: PO) -> @location(0) vec4f {
  let a = exp(-dot(i.uv, i.uv) * 3.5) - 0.03;
  return vec4f(i.col * max(a, 0.0), 0.0);
}

// ================= bubbles =================
const BPER = 160u;
@vertex fn vsBubble(@builtin(vertex_index) vi: u32, @builtin(instance_index) ii: u32) -> PO {
  let vent = ii / BPER; let j = ii % BPER;
  let pr = P[vent];
  var o: PO;
  if (pr.p.w <= 0.0) { o.pos = vec4f(0.0, 0.0, -1.0, 1.0); return o; }
  let h = hashu(ii * 5u + 3u);
  let t = u.cam.w;
  let H = clamp(-pr.p.y - 0.5, 4.0, 70.0);
  let spd = mix(0.7, 1.3, rnd(h));
  let y = fract(t * spd / H + rnd(h + 1u)) * H;
  let k = y / H;
  var r = mix(0.018, 0.07, rnd(h + 2u) * rnd(h + 2u)) * (1.0 + k * 0.8);
  let wob = vec3f(sin(t * 3.0 + f32(j) * 1.3), 0.0, cos(t * 2.6 + f32(j) * 2.1)) * (0.05 + 0.15 * k);
  let wp = pr.p.xyz + vec3f(0.0, y, 0.0) + wob + CUR * (y * 0.05) + (vec3f(rnd(h + 3u), 0.0, rnd(h + 4u)) - 0.5) * (0.15 + k * 1.0);
  let dist = vdist(wp);
  let foot = dist * u.misc.z;
  let sz = max(r, foot * 1.2);
  let energy = (r * r) / (sz * sz);
  let c = qc(vi); let cc = c * 2.0 - 1.0;
  o.pos = clip(wp + (u.right.xyz * cc.x + u.up.xyz * cc.y) * sz);
  o.uv = cc;
  let T = exp(-SIG * dist);
  let fade = smoothstep(0.0, 0.05, k) * (1.0 - smoothstep(0.93, 1.0, k));
  o.col = (ambAt(wp.y, 1.0) * 1.4 + sunAt(wp.y) * 0.12) * T * fade * mix(energy, 1.0, 0.3);
  return o;
}
@fragment fn fsBubble(i: PO) -> @location(0) vec4f {
  let d = length(i.uv);
  if (d > 1.0) { discard; }
  let rim = smoothstep(0.55, 1.0, d) * (1.0 - smoothstep(0.92, 1.0, d) * 0.5);
  let hl = exp(-dot(i.uv - vec2f(-0.35, 0.4), i.uv - vec2f(-0.35, 0.4)) * 30.0);
  let a = sat(rim * 0.55 + hl * 0.8 + 0.06);
  return vec4f(i.col * (rim * 0.8 + hl * 3.0), a * 0.6 * min(dot(i.col, vec3f(1.0)) * 4.0, 1.0));
}

// ================= farthest raster depth per pixel =================
@group(1) @binding(0) var dms: texture_depth_multisampled_2d;
@fragment fn fsMaxT(@builtin(position) fc: vec4f) -> @location(0) vec4f {
  let c = vec2i(fc.xy);
  var dm = 1.0;
  for (var s = 0; s < 4; s++) { dm = min(dm, textureLoad(dms, c, s)); }
  return vec4f(select(1e6, u.fwd.w / dm, dm > 0.0), 0.0, 0.0, 1.0);
}

// ================= large wildlife: sharks, turtles, a humpback, dolphins, jellyfish =================
// species by instance: 0-3 shark, 4-5 turtle, 6 humpback, 7-9 dolphin, 10-15 jellyfish
const CR_RING = 16u; const CR_SIDE = 10u; const CR_BODY = 960u;
fn crSpecies(ii: u32) -> u32 { return select(select(select(select(4u, 3u, ii < 10u), 2u, ii < 7u), 1u, ii < 6u), 0u, ii < 4u); }
fn crLen(sp: u32) -> f32 { var L = array<f32, 5>(3.0, 1.1, 13.5, 2.4, 0.45); return L[sp]; }
fn crSpeed(sp: u32) -> f32 { var V = array<f32, 5>(1.6, 0.55, 1.4, 3.2, 0.05); return V[sp]; }
fn crPath(ii: u32, t: f32) -> vec3f {
  let a = u.anc[16u + ii];
  let sp = crSpecies(ii);
  let R = a.w;
  let ph = f32(ii) * 2.399;
  if (sp == 4u) { return a.xyz + vec3f(sin(t * 0.05 + ph) * 2.0, sin(t * 0.21 + ph) * 0.8 + t * 0.0, cos(t * 0.04 + ph) * 2.0); }
  let ang = t * crSpeed(sp) / R * select(1.0, -1.0, (ii & 1u) == 1u) + ph;
  let bob = select(sin(ang * 1.7) * 1.5, sin(ang * 3.0) * 2.5, sp == 3u);
  return a.xyz + vec3f(cos(ang) * R, bob, sin(ang) * R * 0.8);
}
// body radius profile (s: 0 tail .. 1 nose), returns (half height, half width)
fn crProfile(sp: u32, s: f32, L: f32) -> vec2f {
  switch (sp) {
    case 0u: { let r = 0.11 * L * pow(max(sin(3.14159 * pow(s, 0.62)), 0.0), 0.85); return vec2f(r * 1.05, r * 0.82); }
    case 1u: { let r = pow(max(sin(3.14159 * s), 0.0), 0.55); return vec2f(0.16 * L * r, 0.36 * L * r); }
    case 2u: { let r = 0.1 * L * pow(max(sin(3.14159 * pow(s, 0.75)), 0.0), 0.7); return vec2f(r * 0.95, r * 1.05); }
    case 3u: { let r = 0.11 * L * pow(max(sin(3.14159 * pow(s, 0.68)), 0.0), 0.8) * (1.0 - 0.55 * smoothstep(0.9, 1.0, s)); return vec2f(r, r * 0.9); }
    default: { let r = 0.5 * L * sqrt(max(1.0 - pow(1.0 - s, 2.0), 0.0)); return vec2f(r, r); }
  }
}
// fins as quads: (root front, root back, tip back, tip front) in units of L, mirrored when k is odd
fn crFin(sp: u32, k: u32) -> array<vec3f, 4> {
  var f = array<vec3f, 4>(vec3f(0.0), vec3f(0.0), vec3f(0.0), vec3f(0.0));
  if (sp == 0u) {
    if (k == 0u) { f = array<vec3f, 4>(vec3f(0.12, 0.08, 0.0), vec3f(-0.05, 0.06, 0.0), vec3f(-0.06, 0.24, 0.0), vec3f(0.0, 0.25, 0.0)); }      // dorsal
    else if (k < 3u) { f = array<vec3f, 4>(vec3f(0.18, -0.06, 0.06), vec3f(0.05, -0.06, 0.06), vec3f(-0.02, -0.12, 0.3), vec3f(0.02, -0.12, 0.3)); } // pectorals
    else if (k == 3u) { f = array<vec3f, 4>(vec3f(-0.44, 0.02, 0.0), vec3f(-0.5, 0.0, 0.0), vec3f(-0.66, 0.24, 0.0), vec3f(-0.6, 0.22, 0.0)); }  // upper caudal
    else if (k == 4u) { f = array<vec3f, 4>(vec3f(-0.44, -0.02, 0.0), vec3f(-0.5, 0.0, 0.0), vec3f(-0.6, -0.14, 0.0), vec3f(-0.56, -0.13, 0.0)); }
  } else if (sp == 1u) {
    if (k < 2u) { f = array<vec3f, 4>(vec3f(0.22, -0.02, 0.28), vec3f(0.12, -0.02, 0.3), vec3f(0.02, -0.03, 0.75), vec3f(0.1, -0.03, 0.7)); }        // fore flippers
    else if (k < 4u) { f = array<vec3f, 4>(vec3f(-0.3, -0.02, 0.18), vec3f(-0.4, -0.02, 0.16), vec3f(-0.5, -0.03, 0.34), vec3f(-0.42, -0.03, 0.36)); } // hind
    else if (k == 4u) { f = array<vec3f, 4>(vec3f(0.62, 0.02, -0.07), vec3f(0.45, 0.02, -0.08), vec3f(0.45, 0.02, 0.08), vec3f(0.62, 0.02, 0.07)); }  // head
  } else if (sp == 2u) {
    if (k < 2u) { f = array<vec3f, 4>(vec3f(0.24, -0.06, 0.08), vec3f(0.18, -0.06, 0.08), vec3f(-0.02, -0.18, 0.38), vec3f(0.02, -0.17, 0.38)); }     // long pectorals
    else if (k < 4u) { f = array<vec3f, 4>(vec3f(-0.42, 0.0, 0.0), vec3f(-0.48, 0.0, 0.0), vec3f(-0.56, 0.0, 0.17), vec3f(-0.5, 0.0, 0.16)); }        // flukes
    else if (k == 4u) { f = array<vec3f, 4>(vec3f(-0.12, 0.08, 0.0), vec3f(-0.18, 0.06, 0.0), vec3f(-0.2, 0.1, 0.0), vec3f(-0.15, 0.11, 0.0)); }
  } else if (sp == 3u) {
    if (k == 0u) { f = array<vec3f, 4>(vec3f(0.05, 0.08, 0.0), vec3f(-0.1, 0.07, 0.0), vec3f(-0.13, 0.2, 0.0), vec3f(-0.08, 0.19, 0.0)); }
    else if (k < 3u) { f = array<vec3f, 4>(vec3f(0.2, -0.05, 0.06), vec3f(0.12, -0.05, 0.06), vec3f(0.05, -0.09, 0.18), vec3f(0.09, -0.09, 0.18)); }
    else if (k < 5u) { f = array<vec3f, 4>(vec3f(-0.42, 0.0, 0.0), vec3f(-0.46, 0.0, 0.0), vec3f(-0.54, 0.0, 0.14), vec3f(-0.48, 0.0, 0.13)); }
  } else {
    // jellyfish: k-th tentacle hangs from the bell rim (handled in the vertex shader)
    f = array<vec3f, 4>(vec3f(0.0), vec3f(0.0), vec3f(0.0), vec3f(0.0));
  }
  return f;
}
@vertex fn vsCreature(@builtin(vertex_index) vi: u32, @builtin(instance_index) ii: u32) -> VO {
  let sp = crSpecies(ii);
  let L = crLen(sp) * mix(0.85, 1.15, hash11(f32(ii) * 3.7));
  let t = u.cam.w;
  let pos = crPath(ii, t);
  var fw = normalize(crPath(ii, t + 0.3) - pos + vec3f(1e-4, 0.0, 0.0));
  if (sp == 4u) { fw = vec3f(0.0, 1.0, 0.0); }
  let rt = normalize(cross(fw, select(vec3f(0.0, 1.0, 0.0), vec3f(1.0, 0.0, 0.0), sp == 4u)));
  let upv = cross(rt, fw);
  let ph = t * select(select(select(5.0, 2.0, sp == 2u || sp == 1u), 3.0, sp == 3u), 1.6, sp == 4u) + f32(ii);
  var lp: vec3f; var ln: vec3f; var part = 0.0; var s = 0.0; var side = 0.0;
  if (vi < CR_BODY) {
    let q = vi / 6u; let c = qc(vi % 6u);
    let ring = q / CR_SIDE; let sd = q % CR_SIDE;
    s = (f32(ring) + c.y) / f32(CR_RING);
    let a = (f32(sd) + c.x) / f32(CR_SIDE) * 6.2832;
    if (sp == 4u) {
      // bell: dome of height 0.5L, pulsing; s runs from the rim (0) to the apex (1)
      let pulse = 1.0 + 0.12 * sin(ph);
      let r = 0.5 * L * pulse * sin(1.5708 * (1.0 - s) + 0.1);
      let y = 0.42 * L * (1.0 - pow(1.0 - s, 2.0)) / pulse;
      lp = vec3f(y, cos(a) * r, sin(a) * r);
      ln = normalize(vec3f(0.6 + s, cos(a), sin(a)));
    } else {
      let pr = crProfile(sp, s, L);
      lp = vec3f((s - 0.55) * L, cos(a) * pr.x, sin(a) * pr.y);
      ln = normalize(vec3f(0.0, cos(a) / max(pr.x, 1e-3), sin(a) / max(pr.y, 1e-3)));
      side = cos(a);
    }
  } else {
    part = 1.0;
    let k = (vi - CR_BODY) / 6u; let c = qc((vi - CR_BODY) % 6u);
    if (sp == 4u) {
      // tentacles: thin ribbons trailing below the bell
      let ta = f32(k) * 1.047;
      let rim = vec3f(0.0, cos(ta), sin(ta)) * 0.45 * L;
      let len = L * 2.4;
      let w = 0.015;
      let yy = -c.y * len;
      let sway = vec3f(0.0, sin(t * 0.8 + f32(k) + c.y * 3.0), cos(t * 0.6 + f32(k) * 2.0 + c.y * 2.5)) * 0.12 * c.y * L;
      lp = vec3f(yy, rim.y, rim.z) + sway + vec3f(0.0, cos(ta + 1.57), sin(ta + 1.57)) * (c.x - 0.5) * w;
      ln = vec3f(0.0, cos(ta), sin(ta)); s = 0.0;
    } else {
      let f = crFin(sp, k);
      let mir = select(1.0, -1.0, (k == 2u && sp != 3u) || (k == 3u && sp == 1u) || (k == 2u && sp == 3u) || (k == 1u && sp == 2u) || (k == 3u && sp == 2u) || (k == 4u && sp == 3u));
      // corners: c.x along the root (front->back), c.y root->tip
      let a0 = mix(f[0], f[1], c.x); let a1 = mix(f[3], f[2], c.x);
      var fp = mix(a0, a1, c.y);
      fp.z *= mir;
      // flapping: turtle flippers and whale pectorals stroke; tails beat
      if (sp == 1u && k < 4u) { fp.y += sin(ph + f32(k / 2u)) * 0.25 * c.y * abs(fp.z); }
      if (sp == 2u && k < 2u) { fp.y += sin(ph * 0.5) * 0.15 * c.y; }
      lp = fp * L;
      ln = normalize(cross(f[1] - f[0], f[3] - f[0]) * vec3f(1.0, 1.0, mir) + vec3f(0.0, 1e-3, 0.0));
      s = 0.3; side = 0.0;
    }
  }
  // body wave: sharks/fish beat sideways, cetaceans up and down
  let xn = lp.x / L;
  if (sp == 0u) { lp.z += sin(ph - xn * 4.0) * 0.1 * L * pow(sat(0.3 - xn), 1.5); }
  if (sp == 2u || sp == 3u) { lp.y += sin(ph - xn * 3.0) * 0.08 * L * pow(sat(0.2 - xn), 1.5); }
  var o: VO;
  o.wp = pos + fw * lp.x + upv * lp.y + rt * lp.z;
  o.n = fw * ln.x + upv * ln.y + rt * ln.z;
  o.pos = clip(o.wp); o.uv = vec2f(s, lp.y / L); o.k = vec4f(f32(sp), part, side, f32(ii));
  return o;
}
@fragment fn fsCreature(i: VO) -> @location(0) vec4f {
  let sp = u32(i.k.x + 0.5);
  let topY = i.uv.y;
  var alb: vec3f; var emis = vec3f(0.0); var spec = 0.25;
  switch (sp) {
    case 0u: { alb = mix(vec3f(0.72, 0.72, 0.7), vec3f(0.24, 0.26, 0.28), smoothstep(-0.03, 0.04, topY)); }
    case 1u: {
      let sc = nz(i.wp * 3.5).b;
      alb = mix(vec3f(0.14, 0.11, 0.07), vec3f(0.26, 0.19, 0.1), smoothstep(0.1, 0.4, sc));
      alb = mix(alb, vec3f(0.6, 0.55, 0.4), smoothstep(0.0, -0.06, topY));
      if (i.k.y > 0.5) { alb = vec3f(0.35, 0.3, 0.2) * (0.7 + 0.5 * smoothstep(0.3, 0.6, nz(i.wp * 9.0).b)); }
    }
    case 2u: {
      alb = mix(vec3f(0.55, 0.56, 0.56), vec3f(0.08, 0.085, 0.09), smoothstep(-0.02, 0.03, topY));
      if (i.k.y > 0.5) { alb = vec3f(0.62, 0.63, 0.62); }
      alb = mix(alb, vec3f(0.6, 0.6, 0.55), smoothstep(0.6, 0.75, nz(i.wp * 0.8).b) * 0.4);   // barnacle scars
    }
    case 3u: { alb = mix(vec3f(0.7, 0.72, 0.74), vec3f(0.26, 0.29, 0.33), smoothstep(-0.02, 0.05, topY)); spec = 0.6; }
    default: {
      // moon jelly: faintly pink, translucent-looking rim and four gonad rings
      let v = normalize(u.cam.xyz - i.wp);
      let rim = pow(1.0 - abs(dot(normalize(i.n), v)), 2.0);
      alb = vec3f(0.03, 0.035, 0.04);
      emis = (vec3f(0.5, 0.55, 0.62) * rim * 0.45 + vec3f(0.55, 0.3, 0.45) * smoothstep(0.55, 0.75, i.uv.x) * 0.06) * ambAt(i.wp.y, 1.0) * 3.0;
      spec = 0.05;
    }
  }
  return finish(i.wp, i.n, alb, 1.0, select(0.15, 0.9, sp == 4u), emis, spec);
}
