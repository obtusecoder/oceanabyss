// ============================================================================
// what lives below: once in a while, over ground deeper than 82 m, one of five comes out of the dark. Those not met yet come
// first; each is noted in the logbook the first time the diver gets a good look at it. Shapes as in life.js.
// ============================================================================
LIFE_SDF.push(
  ['Sperm whale', [-2, -1.6, -5.9], [4, 3.2, 11.4], /*wgsl*/`
fn SDF(p: vec3f) -> f32 {
  let q = mx(p);
  var d = body(p, -4.6, 4.7, array<vec3f, 10>(vec3f(.12, .17, .05), vec3f(.24, .36, .04), vec3f(.42, .62, .02), vec3f(.62, .82, 0.), vec3f(.75, .93, 0.), vec3f(.78, .95, .02), vec3f(.76, .92, .06), vec3f(.72, .90, .1), vec3f(.68, .88, .12), vec3f(.56, .74, .14)));
  d = smin(d, sdBox(p - vec3f(0., .16, 3.5), vec3f(.36, .52, 1.05)) - .28, .2);
  d = max(d, -sdBox(p - vec3f(0., -.70, 3.2), vec3f(.32, .05, 1.35)));
  d = smin(d, sdCapsule(p, vec3f(0., -.82, 1.5), vec3f(0., -.80, 4.), .13), .1);
  d = smin(d, sdEll(p - vec3f(0., .86, -1.7), vec3f(.13, .26, .55)), .2); for (var i = 0; i < 4; i++) { d = smin(d, sdEll(p - vec3f(0., .74 - .13 * f32(i), -2.35 - .42 * f32(i)), vec3f(.08, .12, .16)), .1); }
  d = smin(d, fin(q, vec3f(.6, -.5, 1.35), vec3f(1.45, -.95, .55), .46, .26, .16), .2);
  d = smin(d, fin(q, vec3f(.05, .05, -4.5), vec3f(1.65, .05, -5.25), .62, .26, .14), .15);
  return d;
}`],
  ['Oarfish', [-.9, -1.9, -5.4], [1.8, 3.7, 10.7], /*wgsl*/`
fn SDF(p: vec3f) -> f32 {
  let q = mx(p);
  var d = body(p, -5.1, 4.95, array<vec3f, 10>(vec3f(.05, .07, 0.), vec3f(.08, .16, 0.), vec3f(.10, .23, 0.), vec3f(.11, .27, 0.), vec3f(.12, .29, 0.), vec3f(.13, .30, 0.), vec3f(.13, .31, 0.), vec3f(.14, .32, 0.), vec3f(.15, .31, 0.), vec3f(.08, .11, 0.)));
  d = smin(d, max(abs(p.x) - .045, max(abs(p.z + .2) - 4.6, max(p.y - .43 * sat((p.z + 5.4) / 2.), -p.y))), .05);
  for (var i = 0; i < 7; i++) { let f = f32(i); let m = vec3f(0., .95 - .11 * f, 4.45 - .22 * f); d = smin(d, sdCapsule(p, vec3f(0., .22, 4.6 - .10 * f), m, .045), .05); d = smin(d, sdCapsule(p, m, vec3f(0., 1.65 - .19 * f, 3.75 - .27 * f), .032), .04); }
  d = smin(d, sdCapsule(q, vec3f(.09, -.22, 4.05), vec3f(.34, -1.65, 3.2), .035), .05); d = smin(d, sdEll(q - vec3f(.34, -1.65, 3.2), vec3f(.05, .16, .13)), .05);
  return d;
}`],
  ['Anglerfish', [-2.9, -3., -5.4], [5.8, 7.2, 11], /*wgsl*/`
fn SDF(p: vec3f) -> f32 {
  let q = mx(p);
  var d = sdEll(p - vec3f(0., 0., .9), vec3f(1.75, 2.05, 2.9)); d = smin(d, sdEll(p - vec3f(0., .05, -1.9), vec3f(.6, .85, 1.7)), .8);
  let c = cos(.42); let s = sin(.42); let m = vec3f(p.x, (p.y + .15) * c - (p.z - 3.) * s, (p.y + .15) * s + (p.z - 3.) * c);
  d = max(d, -sdEll(m - vec3f(0., 0., .7), vec3f(1.35, .62, 1.7)));
  d = smin(d, sdEll(p - vec3f(0., -1.15, 3.35), vec3f(1.15, .42, .95)), .25);
  for (var i = 0; i < 5; i++) { let x = .13 + .24 * f32(i); let z = 4.18 - .75 * x * x; let L = .75 - .1 * f32((i * 3) % 4); d = min(d, sdCapsule(q, vec3f(x, -.95, z), vec3f(x * .95, -.95 + L, z - .12), .045)); d = min(d, sdCapsule(q, vec3f(x, .95, z - .95), vec3f(x, .95 - L * .8, z - .7), .04)); }
  d = smin(d, sdCapsule(p, vec3f(0., 1.8, 1.7), vec3f(0., 3.35, 2.9), .09), .15); d = smin(d, sdCapsule(p, vec3f(0., 3.35, 2.9), vec3f(0., 3.05, 4.4), .06), .08); d = smin(d, sdEll(p - vec3f(0., 3., 4.55), vec3f(.26, .26, .3)), .06);
  d = smin(d, sdEll(q - vec3f(1.12, 1.35, 2.3), vec3f(.2, .2, .2)), .1);
  d = smin(d, fin(q, vec3f(1.5, -.2, .2), vec3f(2.55, -.1, -.6), .55, .45, .1), .15); d = smin(d, fin(p, vec3f(0., 0., -3.1), vec3f(0., 1.4, -4.7), .6, .5, .1), .15); d = smin(d, fin(p, vec3f(0., 0., -3.1), vec3f(0., -1.4, -4.7), .6, .5, .1), .15);
  return d;
}`],
  ['Giant squid', [-1.5, -1.3, -5.5], [3, 2.6, 11], /*wgsl*/`
fn SDF(p: vec3f) -> f32 {
  let q = mx(p);
  var d = body(p, .9, 4.95, array<vec3f, 10>(vec3f(.46, .43, 0.), vec3f(.52, .49, 0.), vec3f(.55, .52, 0.), vec3f(.55, .52, 0.), vec3f(.53, .50, 0.), vec3f(.48, .46, 0.), vec3f(.40, .38, 0.), vec3f(.29, .28, 0.), vec3f(.17, .16, 0.), vec3f(.05, .05, 0.)));
  d = smin(d, max(abs(p.y) - .05, max(q.x - 1.05 * pow(sat((p.z - 2.9) / 1.0), .7) * pow(sat((4.98 - p.z) / 1.25), .6), max(2.9 - p.z, p.z - 4.95))), .1);
  d = smin(d, sdEll(p - vec3f(0., 0., .55), vec3f(.36, .33, .52)), .14); d = smin(d, sdEll(q - vec3f(.30, .03, .52), vec3f(.15, .19, .20)), .05);
  let s = sat((.2 - p.z) / 2.7); let a = (floor(atan2(p.y, p.x) / .7854) + .5) * .7854; let c = vec2f(cos(a), sin(a)) * (.20 + .16 * s + .07 * sin(s * 7. + a * 3.));
  d = smin(d, max(length(p.xy - c) - mix(.125, .035, s), max(p.z - .3, -2.5 - p.z)), .08);
  let t = sat((.2 - p.z) / 5.4); let e = vec2f(.10 + .16 * sin(t * 4.2), -.06 + .10 * sin(t * 6.)); d = smin(d, max(length(q.xy - e) - (.045 + .06 * ss1(.84, .93, t) * ss1(1.01, .96, t)), max(p.z - .2, -5.2 - p.z)), .04);
  return d;
}
fn ss1(a: f32, b: f32, x: f32) -> f32 { let t = clamp((x - a) / (b - a), 0., 1.); return t * t * (3. - 2. * t); }`]);
const ENC = [
  { n: 'Giant squid', k: 14, len: 13, see: 19, t: 'It came to look at you. Then the dark took it back' },
  { n: 'Sperm whale', k: 11, len: 14, see: 30, t: 'On its way down, a kilometre or more, on one breath' },
  { n: 'Oarfish', k: 12, len: 8, see: 15, t: 'It hangs upright in the dark, fin rippling from end to end' },
  { n: 'Anglerfish', k: 13, len: 0.9, see: 6.5, t: 'Not every light down here is a friend' },
  { n: 'String of lights', k: -1, len: 26, see: 17, t: 'A siphonophore, a colony of thousands living as one animal' }];
// k: who is here (-1 nobody), t: seconds until the next, f: how the visit goes, sl: how long it has been in view
const DP = { k: -1, t: 35, age: 0, f: 0, ft: 0, sl: 0, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, dx: 0, dy: 0, dz: 0, yaw: 0, pit: 0, rol: 0, ph: 0, side: 1, dim: 1, n: 0, seen: new Uint8Array(5) };
const DPD = new Float32Array(4 * 12), DPK = new Int8Array(4); let bEnc = null, seenN = 0;
function encPut(i, k, x, y, z, ph, yaw, pit, rol, len, sd, am) { const o = i * 12; DPK[i] = k; DPD[o] = x; DPD[o + 1] = y; DPD[o + 2] = z; DPD[o + 3] = ph; DPD[o + 4] = yaw; DPD[o + 5] = pit; DPD[o + 6] = rol; DPD[o + 7] = len; DPD[o + 8] = sd; DPD[o + 9] = k; DPD[o + 10] = am; DPD[o + 11] = 0; }
function encDraw(r) { if (!DP.n) return; r.setPipeline(pSwim); r.setVertexBuffer(0, vbMesh); r.setVertexBuffer(1, bEnc); r.setIndexBuffer(ibMesh, 'uint32'); for (let i = 0; i < DP.n; i++) { const m = meshes[SWI + DPK[i] - (DPK[i] > 4 ? 1 : 0)]; r.drawIndexed(m.ib.length, 1, m.i0, m.v0, i); } }
const deepHere = () => F[CVK] < 0.02 && F[CY] < -62 && hAt(F[CX], F[CZ]) < -82;
function deepCome(k) {
  const D = DP, E = ENC[k], up = k === 1 ? 26 : k === 3 ? 0 : 3, R = [44, 58, 26, 15, 30][k];
  for (let q = 0; q < 24; q++) {
    const a = F[YAW] + (q < 12 ? 1.5 : 6.2) * (rnd() - 0.5), x = F[CX] + sin(a) * R, z = F[CZ] - cos(a) * R, h = hAt(x, z), y = k === 3 ? max(h + 1.6, F[CY] - 2) : min(max(F[CY] + up + 4 * (rnd() - 0.5), h + E.len * 0.55 + 2), -24);
    if (abs(x) > 2490 || abs(z) > 2490 || h > -70 || solidAt(x, y, z) > -1.5) continue;
    D.k = k; D.age = D.f = D.ft = D.sl = 0; D.dim = 1; D.x = x; D.y = y; D.z = z; D.vx = D.vy = D.vz = 0; D.side = rnd() < 0.5 ? 1 : -1; D.yaw = a + PI; D.pit = k === 2 ? 1.15 : 0; D.rol = 0; return true;
  }
  D.t = 6; return false;
}
function deepGone(t) { DP.k = -1; DP.n = 0; DP.t = t; lights(0); }
function deepTick(dt) {
  const D = DP; if (FIN.t >= 0) return; // the ending has the stage
  if (menu || benching || front) return;
  if (D.k < 0) {
    if (!deepHere() || (D.t -= dt * (1.6 - 0.6 * SKY.day)) > 0) return; // sooner at night
    let k = -1, n = 0; for (let i = 0; i < 5; i++) if (!D.seen[i] && rnd() * ++n < 1) k = i; deepCome(k < 0 ? rnd() * 5 | 0 : k); return;
  }
  const E = ENC[D.k], rx = D.x - F[CX], ry = D.y - F[CY], rz = D.z - F[CZ], d = sqrt(rx * rx + ry * ry + rz * rz) || 0.01, cq = cos(F[PIT]), face = (rx * cq * sin(F[YAW]) + ry * sin(F[PIT]) - rz * cq * cos(F[YAW])) / d;
  D.age += dt; D.ft += dt; if (d > 120 || F[CVK] > 0.3) return deepGone(60);
  // seen: near enough and looked at for a moment
  if (d < E.see && face > 0.8 && (D.sl += dt) > 0.7 && !D.seen[D.k]) { D.seen[D.k] = 1; seenN++; sfx |= 2; toast(E.n, E.t); gameSave(); }
  let gx = 0, gy = 0, gz = 0, want = 0, acc = 1, turn = 1.6;
  if (D.k === 0) { // the squid: out of the dark to the edge of the light, once around, and away behind its ink
    if (D.f === 0) { const s = atan2(rz, rx) + D.side * 0.7, r = 9; gx = F[CX] + cos(s) * r - D.x; gz = F[CZ] + sin(s) * r - D.z; gy = F[CY] + 0.5 - D.y; want = d > 20 ? 5.5 : 2.6; if (D.age > 55 || d < 4.6 || (D.sl > 11 && D.ft > 8)) { D.f = 1; D.ft = 0; ink(D.x, D.y, D.z, 14, 1.5); sfx |= 8; } }
    else { gx = rx; gy = ry * 0.5 - 4; gz = rz; want = 17; acc = 4; turn = 5; if (d > 62) return deepGone(150 + 150 * rnd()); }
  } else if (D.k === 1) { // the whale: down past the diver and on into the deep, calling
    if (D.f === 0) { const u = sqrt(rx * rx + rz * rz) || 1; gx = -rx + rz / u * 11 * D.side; gz = -rz - rx / u * 11 * D.side; gy = -ry; if (u < 17 || D.age > 40) { D.f = 1; D.ft = 0; const l = sqrt(D.vx * D.vx + D.vz * D.vz) || 1; D.dx = D.vx / l; D.dz = D.vz / l; } }
    else { gx = D.dx; gz = D.dz; gy = -0.35; if (d > 66) return deepGone(150 + 150 * rnd()); }
    want = 4.6; acc = 0.5; turn = 0.45; if (D.age > 4 && D.ph > 0 && (D.dy -= dt) <= 0) { D.dy = 5 + 4 * rnd(); sfx |= 8192; }
  } else if (D.k === 2) { // the oarfish hangs there, and backs off from anyone who comes too close
    gx = sin(D.age * 0.1) * 0.4; gz = cos(D.age * 0.13) * 0.4; gy = 0.2 * sin(D.age * 0.3); want = 0.25; if (d < 4.5) { gx = rx / d; gz = rz / d; gy = -0.7; want = 2.4; } if (D.age > 90 || (D.sl > 25 && d > 14)) { gx = rx; gz = rz; gy = -6; want = 3.5; if (d > 48) return deepGone(150 + 150 * rnd()); }
  } else if (D.k === 3) { // a small light, bobbing. Come close and it has teeth
    if (D.f === 0) { gx = sin(D.age * 0.21) * 0.5; gz = cos(D.age * 0.17) * 0.5; gy = sin(D.age * 0.4) * 0.3; want = 0.2; if (D.age > 100 && d > 12) return deepGone(120); if (d < 2.4 && face > 0.6) { D.f = 1; D.ft = 0; sfx |= 8; F[SHK] = max(F[SHK], 0.4); } }
    else if (D.ft < 0.35) { gx = -rx; gy = -ry; gz = -rz; want = d > 1.1 ? 5 : 0; acc = 14; turn = 14; } else { gx = rx; gy = ry - 1; gz = rz; want = 4; acc = 3; turn = 5; if (d > 26) return deepGone(150 + 150 * rnd()); }
  } else { gx = 0.6 * sin(D.age * 0.05 + D.side); gz = 0.6 * cos(D.age * 0.05); gy = 0.1 * sin(D.age * 0.2); want = 0.35; if (D.age > 110 && d > 30) return deepGone(150 + 150 * rnd()); if (d < 3.4 && D.f === 0) { D.f = 1; D.ft = 0; } else if (D.f === 1 && D.ft > 7) D.f = 0; D.dim += ((D.f ? 0 : 1) - D.dim) * (1 - exp(-dt * (D.f ? 5 : 0.8))); }
  const l = sqrt(gx * gx + gy * gy + gz * gz) || 1, k = 1 - exp(-dt * acc); gx /= l; gy /= l; gz /= l;
  // clear of the ground, rock and wrecks
  const la = 1.2, lo = max(hAt(D.x, D.z), hAt(D.x + D.vx * la, D.z + D.vz * la)) + (D.k === 2 ? 4.6 : D.k === 3 ? 0.9 : D.k === 1 ? 3.2 : 2.4); if (D.y < lo + 2) gy += min((lo + 2 - D.y) * 0.6, 2.5);
  if (solidAt(D.x + D.vx * la, D.y + D.vy * la, D.z + D.vz * la) > -1.2) gy += 1.6;
  D.vx += (gx * want - D.vx) * k; D.vy += (gy * want - D.vy) * k; D.vz += (gz * want - D.vz) * k; D.x += D.vx * dt; D.y = min(max(D.y + D.vy * dt, lo - 0.6), -8); D.z += D.vz * dt;
  const sp = sqrt(D.vx * D.vx + D.vy * D.vy + D.vz * D.vz), hl = sqrt(D.vx * D.vx + D.vz * D.vz), kt = 1 - exp(-dt * turn);
  // the angler and the oarfish face the diver, the others the way they swim; the squid flees tail first, as it is drawn
  const near = D.k === 2 || (D.k === 3 && D.ft < 1.2 && D.f), yw = near || sp < 0.3 ? atan2(-rx, rz) : atan2(D.vx, -D.vz); const dy = wrapA(yw - D.yaw); D.yaw = wrapA(D.yaw + dy * kt);
  D.pit += ((D.k === 2 ? (sp > 1.5 ? 0.7 : 1.15) : clamp(atan2(D.vy, hl + 0.05), -0.9, 0.7)) - D.pit) * kt; D.rol += (clamp(dy * 0.5, -0.4, 0.4) - D.rol) * kt; D.ph += dt * (D.k === 0 ? 1.2 + sp * 0.35 : D.k === 1 ? 0.9 + sp * 0.16 : D.k === 2 ? 1.1 + sp : 2 + sp * 2);
  if (D.k < 4) {
    encPut(0, E.k, D.x, D.y, D.z, D.ph, D.yaw, D.pit, D.rol, E.len, 0.3, 1); D.n = 1; Q.writeBuffer(bEnc, 0, DPD, 0, 12);
    if (D.k === 3) { const c = cos(D.pit), a = 0.41, b = 0.27, sx = sin(D.yaw), cz = -cos(D.yaw), s = sin(D.pit); light(0, D.x + (sx * c * a - sx * s * b) * E.len, D.y + (s * a + c * b) * E.len, D.z + (cz * c * a - cz * s * b) * E.len, 0.30, 0.95, 0.75, 0.05 + 0.008 * sin(D.age * 3)); lights(1); }
    // nobody swims through a body this size
    if (D.k < 2) { const X = sin(D.yaw) * cos(D.pit), Y = sin(D.pit), Z = -cos(D.yaw) * cos(D.pit), q = clamp(-(rx * X + ry * Y + rz * Z), -0.36 * E.len, 0.42 * E.len), nx = -rx - X * q, ny = -ry - Y * q, nz = -rz - Z * q, e = sqrt(nx * nx + ny * ny + nz * nz) || 0.01, p = E.len * 0.095 + 0.4 - e; if (p > 0) { F[MX] = nx / e * p; F[MY] = ny / e * p; F[MZ] = nz / e * p; const h = hitV; collide(); hitV = h; const vn = (F[VX] * nx + F[VY] * ny + F[VZ] * nz) / e; if (vn < 0) { F[VX] -= nx / e * vn; F[VY] -= ny / e * vn; F[VZ] -= nz / e * vn; if (vn < -1) sfx |= 512; } } }
  } else { // one long loose spiral, waves of light running down it
    const N = 96; for (let i = 0; i < N; i++) { const j = fract(i * 0.618), u = (i + j * 0.8) / N - 0.5, a = u * 7 + D.age * 0.09, r = 4.2 + 2.4 * sin(u * 5 + D.age * 0.13), w = 0.35 + 1.3 * pow(0.5 + 0.5 * sin(u * 16 - D.age * 1.9), 4), k = D.dim * w * min(D.age * 0.3, 1); light(i, D.x + cos(a) * r + u * 9 * sin(D.side), max(D.y + u * 9 + 0.7 * sin(a * 2.3), lo - 1), D.z + sin(a) * r + u * 9 * cos(D.side), 0.10 * k, 0.55 * k, 1.0 * k, i % 11 ? 0.014 + 0.026 * j * j : 0.065); } lights(N);
  }
}
