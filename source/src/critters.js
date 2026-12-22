// ============================================================================
// the small residents: octopuses and moray eels in rocky lairs, crabs around them, blind fish in the caves. Seals and
// squid swim with the larger animals (fauna.js). Shapes as in life.js: 10 units long, nose along +z.
// ============================================================================
LIFE_SDF.push(
  ['Seal', [-3.2, -2, -5.9], [6.4, 4, 11.4], /*wgsl*/`
fn SDF(p: vec3f) -> f32 {
  let q = mx(p);
  var d = body(p, -4.5, 3.6, array<vec3f, 10>(vec3f(.2, .2, 0.), vec3f(.48, .46, 0.), vec3f(.85, .8, 0.), vec3f(1.2, 1.1, 0.), vec3f(1.42, 1.28, 0.), vec3f(1.46, 1.3, 0.), vec3f(1.3, 1.17, .02), vec3f(1.02, .95, .08), vec3f(.78, .76, .16), vec3f(.62, .6, .2)));
  d = smin(d, sdEll(p - vec3f(0., .3, 3.9), vec3f(.76, .72, .95)), .35);
  d = smin(d, sdEll(p - vec3f(0., .12, 4.7), vec3f(.42, .34, .48)), .18);
  d = smin(d, sdEll(q - vec3f(.17, .08, 4.98), vec3f(.2, .17, .2)), .06);
  d = max(d, -sdEll(q - vec3f(.42, .5, 4.52), vec3f(.13, .13, .1)));
  d = smin(d, sdEll(q - vec3f(.38, .49, 4.5), vec3f(.15, .15, .13)), .02);
  d = smin(d, fin(q, vec3f(1.05, -.6, 1.5), vec3f(2.75, -1.35, .1), .6, .3, .15), .2);
  d = smin(d, fin(q, vec3f(.12, .0, -4.4), vec3f(1.25, .05, -5.5), .45, .3, .17), .15);
  return d;
}`],
  ['Squid', [-2.2, -1.6, -5.6], [4.4, 3.2, 11], /*wgsl*/`
fn SDF(p: vec3f) -> f32 {
  let q = mx(p);
  var d = body(p, -.6, 4.9, array<vec3f, 10>(vec3f(.78, .72, 0.), vec3f(.92, .86, 0.), vec3f(.98, .92, 0.), vec3f(1., .94, 0.), vec3f(.97, .9, 0.), vec3f(.88, .83, 0.), vec3f(.74, .7, 0.), vec3f(.55, .52, 0.), vec3f(.33, .32, 0.), vec3f(.08, .08, 0.)));
  let fw = .98 + .95 * pow(sat((p.z + .2) / 4.8), .8) * pow(sat((4.95 - p.z) / 2.4), .7);
  d = smin(d, max(abs(p.y) - .07 * (1.4 - sat(q.x - 1.)), max(q.x - fw, max(-.2 - p.z, p.z - 4.95))), .1);
  d = smin(d, sdEll(p - vec3f(0., 0., -1.15), vec3f(.66, .56, .8)), .12);
  d = smin(d, sdEll(q - vec3f(.56, .04, -1.15), vec3f(.26, .32, .36)), .06);
  let s = sat((-1.6 - p.z) / 2.6); let a = (floor(atan2(p.y, p.x) / .7854) + .5) * .7854; let c = vec2f(cos(a), sin(a)) * .34;
  d = smin(d, max(length(p.xy - c) - mix(.2, .04, s), max(p.z + 1.5, -4.2 - p.z)), .1);
  d = smin(d, sdCapsule(q, vec3f(.12, -.1, -1.6), vec3f(.2, -.12, -5.1), .06), .05); d = min(d, sdEll(q - vec3f(.2, -.12, -5.), vec3f(.13, .09, .42)));
  return d;
}`],
  ['Octopus', [-2, -2, -5.4], [4, 4, 10.6], /*wgsl*/`
fn SDF(p: vec3f) -> f32 {
  let q = mx(p);
  var d = sdEll(p - vec3f(0., -.1, 3.), vec3f(1.12, 1.05, 1.8));
  d = smin(d, sdEll(p - vec3f(0., .05, .95), vec3f(.82, .78, .95)), .45);
  d = smin(d, sdEll(q - vec3f(.62, .55, 1.05), vec3f(.3, .32, .36)), .14);
  let s = sat((.3 - p.z) / 5.3); let a = (floor(atan2(p.y, p.x) / .7854) + .5) * .7854; let c = vec2f(cos(a), sin(a)) * .62;
  d = smin(d, max(length(p.xy - c) - mix(.35, .045, pow(s, .8)), max(p.z - .35, -5. - p.z)), .16);
  return d;
}`],
  ['Moray', [-.9, -1.3, -5.3], [1.8, 2.6, 10.6], /*wgsl*/`
fn SDF(p: vec3f) -> f32 {
  let q = mx(p);
  var d = body(p, -5., 4.95, array<vec3f, 10>(vec3f(.05, .08, 0.), vec3f(.16, .24, 0.), vec3f(.24, .34, 0.), vec3f(.3, .41, 0.), vec3f(.34, .46, 0.), vec3f(.36, .5, 0.), vec3f(.38, .53, 0.), vec3f(.41, .58, .02), vec3f(.42, .56, .05), vec3f(.13, .15, -.02)));
  d = smin(d, max(abs(p.x) - .045, max(abs(p.z + .8) - 4.1, max(p.y - .82 * (.55 + .45 * sat((3.2 - p.z) / 2.)), -p.y))), .06);
  d = max(d, -sdBox(p - vec3f(0., -.13 + .05 * (p.z - 4.4), 4.55), vec3f(1., .035, .62)));
  d = smin(d, sdEll(q - vec3f(.2, .2, 4.45), vec3f(.09, .09, .1)), .03);
  return d;
}`],
  ['Crab', [-5.4, -2.2, -3.4], [10.8, 4.4, 8.4], /*wgsl*/`
fn SDF(p: vec3f) -> f32 {
  let q = mx(p);
  var d = sdEll(p - vec3f(0., .1, 0.), vec3f(2.3 + .16 * p.z, .8, 1.6));
  for (var i = 0; i < 4; i++) {
    let f = f32(i); let z = .75 - f * .55; let o = 1. - f * .72; let k = vec3f(3.1 - .1 * f, .95, z + o * .7); let m = vec3f(4.25 - .15 * f, -.4, z + o * 1.25);
    d = smin(d, sdCapsule(q, vec3f(1.6, -.05, z), k, .2), .12); d = smin(d, sdCapsule(q, k, m, .15), .05); d = smin(d, sdCapsule(q, m, vec3f(4.75 - .2 * f, -1.55, z + o * 1.5), .08), .05);
  }
  d = smin(d, sdCapsule(q, vec3f(1.5, 0., 1.1), vec3f(2.5, .1, 2.2), .27), .12); d = smin(d, sdCapsule(q, vec3f(2.5, .1, 2.2), vec3f(1.9, .1, 3.), .3), .08);
  var c = sdEll(q - vec3f(1.45, .1, 3.5), vec3f(.52, .4, .85)); c = max(c, -sdBox(q - vec3f(1.3, .1, 4.), vec3f(.09, .6, .55))); d = smin(d, c, .06);
  d = smin(d, sdCapsule(q, vec3f(.45, .4, 1.4), vec3f(.55, .85, 1.7), .11), .05);
  return d;
}`],
  ['Cavefish', [-1.8, -2.2, -5.4], [3.6, 4.6, 10.8], /*wgsl*/`
fn SDF(p: vec3f) -> f32 {
  let q = mx(p);
  var d = body(p, -3.6, 4.8, array<vec3f, 10>(vec3f(.16, .42, 0.), vec3f(.3, .58, 0.), vec3f(.46, .86, 0.), vec3f(.62, 1.12, 0.), vec3f(.72, 1.27, 0.), vec3f(.76, 1.3, 0.), vec3f(.76, 1.18, -.02), vec3f(.7, .95, -.06), vec3f(.52, .62, -.12), vec3f(.14, .16, -.2)));
  d = max(d, -sdBox(p - vec3f(0., -.3, 4.65), vec3f(.8, .03, .4)));
  d = smin(d, fin(p, vec3f(0., .2, -3.5), vec3f(0., 1.6, -4.9), .5, .22, .12), .1); d = smin(d, fin(p, vec3f(0., -.2, -3.5), vec3f(0., -1.5, -4.9), .5, .22, .12), .1);
  d = smin(d, fin(p, vec3f(0., .9, -.2), vec3f(0., 1.95, -1.2), .75, .3, .1), .1); d = smin(d, fin(p, vec3f(0., -.8, -1.4), vec3f(0., -1.7, -2.4), .7, .25, .1), .1);
  d = smin(d, fin(q, vec3f(.6, -.45, 1.9), vec3f(1.5, -1., .9), .32, .16, .14), .1);
  return d;
}`]);
// AN: per kind (7 octopus, 8 moray, 9 crab, 10 cave fish) the animals; their near ones fill [off, off + n) of the buffer
const CR_ = { L: [], oct: [], mor: [], crb: [], sch: [], D: null, ib: null, rb: null, off: [0, 0, 0, 0], n: [0, 0, 0, 0], told: 0 };
const CRK = [7, 8, 9, 10];
function critterInit() {
  rseed(77); const flat = (x, z) => abs(hAt(x + 1.5, z) - hAt(x - 1.5, z)) < 0.9 && abs(hAt(x, z + 1.5) - hAt(x, z - 1.5)) < 0.9, R = [];
  for (let i = 0, k = 0; k < 64 && i < 4000; i++) {
    const s = SITES[i % SITES.length], a = rnd() * TAU, w = k % 4, r = w < 2 ? s[2] + rr(6, 45) : w === 2 ? rr(290, 430) : rr(450, 2300), x = (w < 2 ? s[0] : 0) + cos(a) * r, z = (w < 2 ? s[1] : 0) + sin(a) * r, h = hAt(x, z);
    if (max(abs(x), abs(z)) < 210 || max(abs(x), abs(z)) > 2450 || h > -4 || h < -120 || !flat(x, z) || CAVE.ents.some((e) => hypot(e.x - x, e.z - z) < e.r + 22) || BODIES.some((b) => bodyD(b, x, h + 1, z) > -2.5) || CR_.L.some((l) => hypot(l.x - x, l.z - z) < 14)) continue;
    const yaw = rnd() * TAU, sy = sin(yaw), cy = cos(yaw), L = { x, y: h, z, yaw, i: k }; CR_.L.push(L); k++;
    // three rocks with the den between them, open towards yaw
    for (const [q, d, sc] of [[2.1, 0.95, rr(0.6, 0.85)], [-2.1, 0.95, rr(0.55, 0.8)], [0.2 + PI, 0.85, rr(0.7, 1)]]) { const ax = x + sin(yaw + q) * d * (0.8 + sc * 0.35), az = z - cos(yaw + q) * d * (0.8 + sc * 0.35), u = rnd() * TAU; R.push(ax, hAt(ax, az) + sc * 0.22, az, sc, 0, sin(u / 2), 0, cos(u / 2), 1, rnd(), 150, 0); }
    if (k % 2) CR_.mor.push({ L, x, y: h, z, yaw, e: 0.5, len: rr(1.5, 2.1), sd: rnd(), ph: rnd() * 40 });
    else { const ox = x + sy * 0.9, oz = z - cy * 0.9; CR_.oct.push({ L, hx: ox, hz: oz, x: ox, y: 0, z: oz, vx: 0, vy: 0, vz: 0, yaw: yaw + PI, pit: 1.4, s: 1, t: 0, fl: 0, cd: 0, len: rr(0.75, 1.15), ph: rnd() * 40, out: false }); }
    for (let c = 2 + rnd() * 3 | 0; c--;) { const u = rnd() * TAU, d = rr(1.8, 5); CR_.crb.push({ L, hx: x + sin(u) * d, hz: z + cos(u) * d, x: x + sin(u) * d, z: z + cos(u) * d, yaw: rnd() * TAU, dir: 1, sp: 0, t: 0, len: rr(0.22, 0.42), sd: rnd(), ph: rnd() * 40 }); }
  }
  // blind fish: loose schools that drift to and fro along the passages
  const E = CAVE.edges.filter((e) => e.ent === undefined && e.length > 12);
  for (let i = 0; i < 46; i++) { const P = E[(i * 7 + 3) % E.length], f = []; for (let k = 0; k < 9; k++) f.push({ ox: rr(-0.8, 0.8), oy: rr(-0.6, 0.6), oz: rr(-0.8, 0.8), sx: 0, sy: 0, sz: 0, len: rr(0.13, 0.24), ph: rnd() * 40, sd: rnd() }); CR_.sch.push({ P, s: rnd() * (P.length - 2), dir: rnd() < 0.5 ? 1 : -1, f }); }
  const N = [CR_.oct.length, CR_.mor.length, CR_.crb.length, CR_.sch.length * 9]; let o = 0; N.forEach((n, i) => { CR_.off[i] = o; o += n; }); CR_.D = new Float32Array(o * 12); CR_.ib = buf(CR_.D, BU.VERTEX); CR_.rb = buf(new Float32Array(R), BU.VERTEX); hardAdd(R, 0, HMIN);
}
function crPut(i, x, y, z, ph, yaw, pit, rol, len, sd, am, w) { const D = CR_.D, o = (CR_.off[i] + CR_.n[i]++) * 12; D[o] = x; D[o + 1] = y; D[o + 2] = z; D[o + 3] = ph; D[o + 4] = yaw; D[o + 5] = pit; D[o + 6] = rol; D[o + 7] = len; D[o + 8] = sd; D[o + 9] = CRK[i]; D[o + 10] = am; D[o + 11] = w; }
// ink: dark puffs from the silt sprites (a negative size)
function ink(x, y, z, n, s) { for (; n > 0; n--) { emit(PSD, bPS, ips, x + (rnd() - 0.5) * 0.3, y + (rnd() - 0.5) * 0.3, z + (rnd() - 0.5) * 0.3, (rnd() - 0.5) * 0.9, (rnd() - 0.3) * 0.6, (rnd() - 0.5) * 0.9, -s * (0.6 + rnd() * 0.8)); ips = (ips + 1) % NP; } }
const crTold = (b, h, t) => { if (!(CR_.told & b)) { CR_.told |= b; toast(h, t); } };
function critters(dt) {
  const px = F[CX], py = F[CY], pz = F[CZ], v = hypot(F[VX], F[VY], F[VZ]), here = !menu && !benching, N = CR_.n; N[0] = N[1] = N[2] = N[3] = 0;
  if (F[CVK] < 0.985) {
    for (const o of CR_.oct) {
      if (abs(o.L.x - px) > 85 || abs(o.L.z - pz) > 85) { if (o.out) { o.out = false; o.x = o.hx; o.z = o.hz; o.t = 0; o.s = 1; o.fl = 0; o.vx = o.vy = o.vz = 0; } continue; }
      const g = hAt(o.x, o.z) + o.len * 0.13; if (!o.y) o.y = g; const rx = o.x - px, ry = o.y - py, rz = o.z - pz, d = hypot(rx, ry, rz) || 1e-3, cl = (F[VX] * rx + F[VY] * ry + F[VZ] * rz) / d; o.cd -= dt;
      if (here && o.t <= 0 && o.cd <= 0 && (d < 1.7 || (d < 1.8 + cl * 0.9 && cl > 1.2))) { // off it goes, backwards, behind its ink
        const h = hypot(rx, rz) || 1, a = (rnd() - 0.5) * 0.9, ux = rx / h * cos(a) - rz / h * sin(a), uz = rz / h * cos(a) + rx / h * sin(a); o.t = 2.4; o.cd = 4; o.out = true; o.vx = ux * 6.5; o.vz = uz * 6.5; o.vy = 2.6; ink(o.x, o.y + 0.2, o.z, 9, 0.5); sfx |= 8; crTold(1, 'An octopus', 'Crowd it and it is gone in a cloud of ink. Hold still and it comes to look'); }
      if (o.t > 0) {
        o.t -= dt; const k = exp(-dt * 0.75); o.vx *= k; o.vz *= k; o.vy = (o.vy - 1.1 * dt) * k; const nx = o.x + o.vx * dt, nz = o.z + o.vz * dt; if (solidAt(nx, o.y, nz) < 0.2) { o.x = nx; o.z = nz; } else { o.vx *= -0.3; o.vz *= -0.3; } o.y = max(o.y + o.vy * dt, g); o.fl += (1 - o.fl) * min(1, dt * 9); o.s += (0 - o.s) * min(1, dt * 7);
        const h = hypot(o.vx, o.vz); o.yaw = atan2(o.vx, -o.vz); o.pit += (atan2(o.vy, h) - o.pit) * min(1, dt * 7);
      } else {
        o.y += (g - o.y) * min(1, dt * 1.3); const land = o.y - g < 0.35; o.s += ((land ? 1 : 0.25) - o.s) * min(1, dt * 2.4); o.pit += (1.4 - o.pit) * min(1, dt * 2.6); o.fl *= exp(-dt * 0.35);
        // unhurried on its arms: towards someone who holds still, else about its den
        let tx = o.hx, tz = o.hz; if (here && calmK > 0.6 && d < 9) { tx = d > 2.3 ? px : o.x; tz = d > 2.3 ? pz : o.z; } const ex = tx - o.x, ez = tz - o.z, e = hypot(ex, ez); if (e > 0.4 && land) { const q = 0.32 * dt / e, x = o.x + ex * q, z = o.z + ez * q; o.x = x; o.z = z; o.ph += dt * 1.6; }
      }
      o.ph += dt * (0.7 + 5 * (1 - o.s)); crPut(0, o.x, o.y, o.z, o.ph, o.yaw, o.pit, 0, o.len, min(o.fl, 0.98), 1, o.s);
    }
    for (const m of CR_.mor) {
      if (abs(m.L.x - px) > 85 || abs(m.L.z - pz) > 85) continue; const rx = px - m.L.x, ry = py - m.L.y, rz = pz - m.L.z, d = hypot(rx, ry, rz); m.ph += dt * 1.1;
      const shy = here && (d < 1.9 || (d < 6 && v > 4)); m.e += ((shy ? 0 : 0.80 + 0.12 * sin(m.ph * 0.21 + m.sd * 9)) - m.e) * (1 - exp(-dt * (shy ? 6 : 0.5))); if (here && d < 5 && m.e > 0.5) crTold(2, 'A moray eel', 'It keeps to its den and watches you');
      const w = clamp(wrapA(atan2(rx, -rz) - m.L.yaw), -0.8, 0.8) * (d < 9 ? 1 : 0) + 0.2 * sin(m.ph * 0.17 + m.sd * 20); m.yaw += (m.L.yaw + w - m.yaw) * min(1, dt * 1.4);
      const p = 0.42, c = cos(p), q = (m.e - 0.95) * m.len * 0.62; crPut(1, m.L.x + sin(m.yaw) * c * q, m.L.y + 0.12 + sin(p) * q, m.L.z - cos(m.yaw) * c * q, m.ph, m.yaw, p, 0, m.len, m.sd, 1, 0);
    }
    for (const c of CR_.crb) {
      if (abs(c.L.x - px) > 45 || abs(c.L.z - pz) > 45) continue; const rx = c.x - px, rz = c.z - pz, d = hypot(rx, hAt(c.x, c.z) - py, rz);
      const run = here && d < 2.8, home = hypot(c.x - c.hx, c.z - c.hz) > 3; c.t -= dt; const sx = cos(c.yaw), sz = sin(c.yaw);
      if (run) { c.dir = sx * rx + sz * rz > 0 ? 1 : -1; c.sp += (1.5 - c.sp) * min(1, dt * 8); const w = wrapA(atan2(rz, rx) + (c.dir < 0 ? PI : 0) - c.yaw); c.yaw += w * min(1, dt * 3); }
      else { if (c.t < 0) { c.t = 1 + rnd() * 4; c.go = rnd() < 0.45 ? 0.22 : 0; if (home) { c.go = 0.35; c.dir = sx * (c.hx - c.x) + sz * (c.hz - c.z) > 0 ? 1 : -1; } else if (rnd() < 0.4) c.dir = -c.dir; } c.sp += ((c.go || 0) - c.sp) * min(1, dt * 5); }
      c.x += sx * c.dir * c.sp * dt; c.z += sz * c.dir * c.sp * dt; c.ph += c.dir * c.sp * dt / c.len * 7; const h = hAt(c.x, c.z), e = 0.25, lean = atan2(hAt(c.x + sx * e, c.z + sz * e) - hAt(c.x - sx * e, c.z - sz * e), 2 * e), up = atan2(hAt(c.x + sz * e, c.z - sx * e) - hAt(c.x - sz * e, c.z + sx * e), 2 * e);
      crPut(2, c.x, h + c.len * 0.15, c.z, c.ph, c.yaw, up, -lean, c.len, c.sd, min(c.sp * 4, 1), 0);
    }
  }
  if (F[CVK] > 0.02) for (const S of CR_.sch) {
    const q = S.P[S.s | 0]; if (abs(q[0] - px) > 60 || abs(q[2] - pz) > 60 || abs(q[1] - py) > 50) continue;
    const i = S.s | 0, a = S.P[i], b = S.P[i + 1], u = S.s - i, tx = b[0] - a[0], ty = b[1] - a[1], tz = b[2] - a[2], tl = hypot(tx, ty, tz) || 1; S.s += S.dir * dt * 0.38 / tl; if (S.s < 0.5) { S.s = 0.5; S.dir = 1; } else if (S.s > S.P.length - 2.5) { S.s = S.P.length - 2.5; S.dir = -1; }
    const cx = a[0] + tx * u, cy = a[1] + ty * u, cz = a[2] + tz * u, yaw = atan2(tx * S.dir, -tz * S.dir), pit = clamp(atan2(ty, hypot(tx, tz)) * S.dir, -0.8, 0.8);
    for (const f of S.f) {
      f.ph += dt * 3; const w = f.ph * 0.11 + f.sd * 40; let x = cx + f.ox + f.sx + 0.25 * sin(w), y = cy + f.oy + f.sy + 0.15 * sin(w * 1.7), z = cz + f.oz + f.sz + 0.25 * cos(w * 0.8);
      const rx = x - px, ry = y - py, rz = z - pz, d = hypot(rx, ry, rz) || 1e-3; let run = 0; if (here && d < 1.9) { run = (1.9 - d) * 3.4 * dt / d; f.sx += rx * run; f.sy += ry * run; f.sz += rz * run; f.ph += dt * 14; crTold(4, 'Blind cave fish', 'No eyes. They feel you coming through the water'); }
      const k = exp(-dt * 0.35); f.sx *= k; f.sy *= k; f.sz *= k; if (caveD(x, y, z) > -0.2) { x = cx + (x - cx) * 0.4; y = cy + (y - cy) * 0.4; z = cz + (z - cz) * 0.4; f.sx *= 0.9; f.sy *= 0.9; f.sz *= 0.9; }
      crPut(3, x, y, z, f.ph, yaw + 0.5 * sin(w * 1.3) + (run ? atan2(rx, -rz) - yaw : 0), pit, 0, f.len, f.sd, 1, 0);
    }
  }
  for (let i = 0; i < 4; i++) if (N[i]) Q.writeBuffer(CR_.ib, CR_.off[i] * 48, CR_.D, CR_.off[i] * 12, N[i] * 12);
}
function crittersDraw(r, a, b) { r.setPipeline(pSwim); r.setVertexBuffer(0, vbMesh); r.setVertexBuffer(1, CR_.ib); r.setIndexBuffer(ibMesh, 'uint32'); for (let i = a; i < b; i++) if (CR_.n[i]) { const m = meshes[SWI + CRK[i] - 1]; r.drawIndexed(m.ib.length, CR_.n[i], m.i0, m.v0, CR_.off[i]); } }
function lairsDraw(r, cx, cy, cz) { r.setVertexBuffer(1, CR_.rb); for (const l of CR_.L) { const x = l.x - cx, y = l.y - cy, z = l.z - cz; if (x * x + z * z < 150 * 150 && inView(x, y, z, 4)) for (let j = 0; j < 3; j++) { const m = meshes[RMESH[j]]; r.drawIndexed(m.ib.length, 1, m.i0, m.v0, l.i * 3 + j); } } }
