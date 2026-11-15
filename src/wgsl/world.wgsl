// ---------- 5 km world: biomes + terrain field (shared by bakes and shading) ----------
const WORLD_R = 2500.0;
const BASIN_C = vec2f(1450.0, 950.0);
const SEAMT_C = vec2f(-1250.0, -1050.0);
const GROTTO_C = vec3f(-420.0, 0.0, -260.0);   // y resolved from the terrain

// signed gradient noise, unit cells; s picks an independent slice of the noise volume
fn n2(p: vec2f, s: f32) -> f32 { return nz(vec3f(p, s)).r * 2.0 - 1.0; }
fn fb2(p: vec2f, s: f32, oct: i32) -> f32 {
  var a = 0.5; var q = p; var v = 0.0;
  for (var i = 0; i < oct; i++) { v += a * n2(q, s + f32(i) * 3.17); q = rot2(0.63) * q * 2.03 + vec2f(3.1, 7.7); a *= 0.5; }
  return v * 1.6;
}
fn fbm3(p: vec3f, oct: i32) -> f32 {
  var s = 0.0; var a = 0.5; var q = p;
  for (var i = 0; i < oct; i++) {
    s += (nz(q).r - 0.5) * 2.0 * a;
    q = vec3f(rot2(0.71) * q.xz, q.y).xzy * 2.03 + vec3f(5.3, 1.7, 9.1);
    a *= 0.5;
  }
  return s;
}

struct WH { h: f32, rock: f32, sand: f32, deep: f32, shelf: f32, kelp: f32, grass: f32, chan: f32, ridge: f32, };

// monument sites: x, z, flatten radius, yaw (ground heights are measured at startup into mon.m)
const MONS = array<vec4f, 6>(vec4f(-250.0, 520.0, 36.0, 0.35), vec4f(650.0, 180.0, 16.0, 1.9), vec4f(-950.0, -350.0, 40.0, 0.7), vec4f(180.0, -900.0, 22.0, 2.4), vec4f(480.0, -470.0, 24.0, 0.9), vec4f(1430.0, 1010.0, 0.0, 0.0));
fn worldH(P: vec2f) -> WH { return worldHx(P, true); }
fn worldHx(P: vec2f, useMon: bool) -> WH {
  var w: WH;
  let wp = P + vec2f(fb2(P / 700.0, 1.3, 2), fb2(P / 700.0 + 9.7, 2.1, 2)) * 170.0;     // domain warp
  // broad rolling seabed: wide flat plains at -28..-46 m
  let m = fb2(wp / 1500.0, 3.7, 3);
  var h = -36.0 + 10.0 * m + 2.2 * fb2(wp / 240.0, 4.4, 2);
  // reef shelves (shallow plateaus)
  let s = fb2(wp / 1150.0 + 3.3, 5.5, 3);
  let shelf = smoothstep(0.22, 0.36, s);
  h = mix(h, -15.0 - 3.5 * fb2(P / 170.0, 6.6, 2), shelf);
  // the deep basin: a drop-off wall down to ~-160 m
  let bq = (P - BASIN_C) / vec2f(950.0, 700.0);
  let bd = length(bq) + 0.16 * fb2(P / 420.0, 7.7, 3);
  let deep = 1.0 - smoothstep(0.86, 0.93, bd);
  h = mix(h, -158.0 + 14.0 * fb2(P / 360.0, 8.8, 3), deep);
  // meandering channels: zero-isolines of a low-frequency field (natural valleys to follow)
  let cn = fb2(wp / 950.0 + 17.0, 9.5, 2);
  let chan = (1.0 - smoothstep(0.02, 0.075, abs(cn))) * (1.0 - deep);
  h -= chan * 12.0;
  // ridges
  let rn = 1.0 - abs(fb2(wp / 560.0 + 23.0, 10.5, 3));
  let ridge = smoothstep(0.66, 0.95, rn) * (1.0 - deep) * (1.0 - chan) * (1.0 - 0.75 * shelf);
  h += ridge * ridge * 17.0;
  // home kelp basin around the start
  let home = 1.0 - smoothstep(260.0, 430.0, length(P));
  h = mix(h, -30.0 + 4.0 * fb2(P / 140.0, 18.5, 2), home * 0.85);
  // nothing but the seamount and the world rim breaks within 6 m of the surface
  h = smin(h, -6.0, 4.0);
  // seamount rising to ~9 m below the surface
  let sd = length(P - SEAMT_C);
  let smt = exp(-pow(sd / 230.0, 1.7));
  h = max(h, mix(h, -9.0 + 3.0 * fb2(P / 60.0, 12.0, 2), smt));
  // rockiness
  var rock = ridge * 1.5 + smoothstep(0.38, 0.62, fb2(wp / 330.0 + 31.0, 11.5, 2)) * 0.9 + chan * 0.7 + smt * 1.2;
  rock += (smoothstep(0.78, 0.9, bd) - smoothstep(0.93, 1.0, bd)) * 1.5;           // basin wall
  rock = sat(rock) * (1.0 - shelf * 0.45);
  // dunes on sandy plains
  let sand = (1.0 - rock) * (1.0 - deep) * (1.0 - shelf * 0.6);
  let dd = dot(P, vec2f(0.83, 0.55));
  h += sand * (0.85 * sin(dd * 0.26 + 3.0 * fb2(P / 95.0, 12.5, 1)) + 0.3 * sin(dd * 0.63 + 2.0 * fb2(P / 55.0, 13.5, 1)));
  // set pieces sit on levelled ground
  let fs = 1.0 - smoothstep(22.0, 60.0, shipFootW(P));
  h = mix(h, SHIP_C.y - 6.6, fs);
  h -= 1.4 * (1.0 - smoothstep(3.0, 14.0, shipFootW(P)));   // scour hollow around the hull keeps the breaches open
  let ff = 1.0 - smoothstep(10.0, 24.0, length(P - FLUKE_C.xz));
  h = mix(h, FLUKE_C.y - 3.2, ff);
  rock *= (1.0 - fs) * (1.0 - ff);
  if (useMon) {
    for (var i = 0; i < 5; i++) {
      let mf = 1.0 - smoothstep(MONS[i].z * 0.55, MONS[i].z, length(P - MONS[i].xy));
      h = mix(h, mon.m[i].y - 0.2, mf);
      rock *= 1.0 - mf;
    }
  }
  // world boundary: cliffs rising through the surface
  let bx = max(abs(P.x), abs(P.y)) + 40.0 * fb2(P / 160.0, 14.5, 2);
  let edge = smoothstep(2330.0, 2470.0, bx);
  h = mix(h, 14.0, edge);
  rock = max(rock, edge);
  w.h = h; w.rock = rock; w.sand = sand * (1.0 - edge); w.deep = deep; w.shelf = shelf; w.chan = chan; w.ridge = ridge;
  // kelp forests: the home forest around the start plus scattered patches, 9–42 m deep
  let kp = smoothstep(0.25, 0.42, fb2(P / 520.0 + 41.0, 15.5, 2)) + (1.0 - smoothstep(260.0, 380.0, length(P)));
  w.kelp = sat(kp) * smoothstep(-44.0, -38.0, h) * (1.0 - smoothstep(-11.0, -8.0, h)) * (1.0 - deep) * (1.0 - fs) * (1.0 - ff);
  // seagrass meadows on shallow sand
  w.grass = smoothstep(0.1, 0.35, fb2(P / 260.0 + 51.0, 16.5, 2)) * w.sand * smoothstep(-34.0, -26.0, h);
  return w;
}

// arches & caves: sparse analytic features placed on the terrain
fn caveFeatures(p: vec3f, d0: f32) -> f32 {
  var d = d0;
  // grotto: a rock dome with a tunnel and a chamber lit by a skylight
  let gq0 = p.xz - GROTTO_C.xz;
  if (dot(gq0, gq0) < 60.0 * 60.0) {
    let gq = p - vec3f(GROTTO_C.x, worldH(GROTTO_C.xz).h + 9.0, GROTTO_C.z);
    let dome = sdEll(gq, vec3f(32.0, 16.0, 26.0)) + fbm3(p * 0.09, 3) * 4.0;
    d = smin(d, dome, 6.0);
    let tun = sdCapsule(gq, vec3f(-45.0, -6.0, -6.0), vec3f(45.0, -7.0, 8.0), 4.2 + 1.2 * fbm3(p * 0.2, 2));
    let cham = sdEll(gq - vec3f(2.0, -4.0, 2.0), vec3f(12.0, 7.0, 10.0)) + fbm3(p * 0.15, 2) * 2.0;
    let sky = sdCapsule(gq, vec3f(0.0, -2.0, 0.0), vec3f(3.0, 20.0, 2.0), 2.5 + fbm3(p * 0.3, 2));
    d = max(d, -min(min(tun, cham), sky));
  }
  // seamount sea cave
  let sq = p - vec3f(SEAMT_C.x, -26.0, SEAMT_C.y);
  if (dot(sq.xz, sq.xz) < 140.0 * 140.0) {
    let t1 = sdCapsule(sq, vec3f(-130.0, -4.0, 20.0), vec3f(-20.0, 0.0, 5.0), 5.0 + 1.5 * fbm3(p * 0.15, 2));
    let t2 = sdCapsule(sq, vec3f(-20.0, 0.0, 5.0), vec3f(70.0, 6.0, -60.0), 4.5 + 1.5 * fbm3(p * 0.15 + 3.0, 2));
    d = max(d, -min(t1, t2));
  }
  // arches on the plains
  var A = array<vec4f, 5>(vec4f(160.0, 0.0, 240.0, 0.4), vec4f(-560.0, 0.0, 130.0, 1.3), vec4f(820.0, 0.0, -300.0, 2.2), vec4f(-180.0, 0.0, -980.0, 0.9), vec4f(240.0, 0.0, 1250.0, 2.8));
  for (var i = 0; i < 5; i++) {
    let a = A[i];
    let q0 = p - vec3f(a.x, 0.0, a.z);
    if (dot(q0.xz, q0.xz) < 40.0 * 40.0) {
      let gy = worldH(a.xz).h;
      var q = vec3f(q0.x, p.y - gy + 2.0, q0.z);
      let r = rot2(a.w) * q.xz; q = vec3f(r.x, q.y, r.y);
      let R = 11.0 + f32(i) * 1.5;
      let t = vec2f(length(q.xy) - R, q.z * 0.85);
      d = smin(d, length(t) - 3.0 + fbm3(p * 0.14, 3) * 1.8, 2.5);
    }
  }
  return d;
}

// raw (un-normalised) terrain field at p for column info w
fn terrainField(p: vec3f, w: WH) -> f32 {
  var d = p.y - w.h;
  if (abs(d) < 20.0) {
    d += fbm3(p * vec3f(0.05, 0.065, 0.05), 3) * 8.0 * w.rock;                         // outcrops & overhangs
    d += sin(p.y * 0.9 + fbm3(p * 0.08, 2) * 2.5) * 0.7 * w.rock;                      // strata ledges
    d += (0.45 - nz(p * 0.16 + 19.0).b) * 2.2 * w.rock * w.rock;                         // boulder bumps
  }
  return caveFeatures(p, d);
}
