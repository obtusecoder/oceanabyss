// ============================================================================
// how the larger animals live. Each one has a body the diver can bump into and a mood that follows what the diver does:
// speed, scooter, torch, holding still. Left alone they patrol their loops (life.js); far away they only keep time.
// Sign conventions: heading yaw / pitch like the camera's, roll > 0 leans into a right turn.
// ============================================================================
const ANIM = [], NEARA = []; // everything; what is within reach this frame (the first nearN)
let nearN = 0, ibAn = null, AND = null, stillT = 0, calmK = 0, preyI = -1, preyK = 0;
const animTold = {};
// per kind (shark, dolphin, whale, turtle, ray): cruise factor kept by the loop; burst speed; turn rate; acceleration;
// startle distance = s0 + s1 * closing speed; clearance above ground; mass per cubic metre of length; bank per turn rate;
// tail beat base and per length swum; body: capsule tail, nose, radius or flat ellipsoid across, up, along (in lengths)
const KIND = [
  { n: 'shark', vmax: 8, turn: 1.5, acc: 7, s0: 1.6, s1: 0.75, clr: 1.2, mass: 10, bank: 0.35, t0: 0.9, t1: 1.5, cap: [-0.36, 0.42, 0.09] },
  { n: 'dolphin', vmax: 46, turn: 2.8, acc: 32, s0: 0.2, s1: 0.1, clr: 1.2, mass: 12, bank: 0.35, t0: 1, t1: 0.8, cap: [-0.36, 0.4, 0.1] },
  { n: 'whale', vmax: 4.5, turn: 0.22, acc: 0.5, s0: 2, s1: 0.8, clr: 3.5, mass: 9, bank: 0.9, t0: 0.6, t1: 1.4, cap: [-0.4, 0.42, 0.122] },
  { n: 'turtle', vmax: 3.6, turn: 1.1, acc: 2.4, s0: 0.9, s1: 0.65, clr: 0.7, mass: 90, bank: 0.4, t0: 0.9, t1: 0.9, ell: [0.3, 0.12, 0.37] },
  { n: 'ray', vmax: 6.5, turn: 0.8, acc: 2.5, s0: 1.8, s1: 0.7, clr: 1.3, mass: 12, bank: 0.8, t0: 0.7, t1: 1.1, ell: [0.78, 0.17, 0.5] },
  { n: 'seal', b: 1, vmax: 14, turn: 2.8, acc: 14, s0: 0.2, s1: 0.1, clr: 0.9, mass: 45, bank: 0.6, t0: 0.8, t1: 1.1, cap: [-0.36, 0.42, 0.13] },
  { n: 'squid', b: 7, vmax: 9, turn: 2, acc: 16, s0: 1.7, s1: 0.5, clr: 1.4, mass: 8, bank: 0.2, t0: 1.6, t1: 0.35, cap: [-0.3, 0.42, 0.09] }];
// orca, whale shark, great hammerhead (more.js)
KIND[15] = { n: 'orca', b: 1, vmax: 16, turn: 1.5, acc: 9, s0: 0.4, s1: 0.15, clr: 2, mass: 12, bank: 0.6, t0: 0.8, t1: 1.5, cap: [-0.36, 0.42, 0.115] };
KIND[16] = { n: 'whale shark', b: 2, vmax: 3.8, turn: 0.3, acc: 0.6, s0: 1.4, s1: 0.6, clr: 3, mass: 9, bank: 0.7, t0: 0.5, t1: 1.8, cap: [-0.38, 0.42, 0.105] };
KIND[17] = { n: 'hammerhead', b: 0, vmax: 8.5, turn: 1.2, acc: 7, s0: 1.8, s1: 0.75, clr: 0.9, mass: 9, bank: 0.35, t0: 0.8, t1: 1.6, cap: [-0.36, 0.4, 0.09] };
const ORC = []; // the orcas: seals and dolphins keep clear of them
function faunaInit(life, mantas) {
  const add = (k, d, i, seed, ph, flat, bob, bf) => ANIM.push({
    k, b: KIND[k].b ?? k, K: KIND[k], hx: d[i], hy: d[i + 1], hz: d[i + 2], R: d[i + 3], w: d[i + 5], len: d[i + 6], seed, ph, flat, bob, bf, cruise: abs(d[i + 5]) * d[i + 3] * 0.9,
    x: 0, y: 0, z: 0, yaw: 0, pit: 0, rol: 0, yr: 0, sp: 0, tb: seed * 60, kx: 0, ky: 0, kz: 0, near: false, vs: fract(abs(d[i + 5]) * 977) * TAU, bd: 0, th: 1, d: 1e9, flee: 0, look: 0, cd: 0, side: seed > 0.5 ? 1 : -1, br: 8 + seed * 30, fr: null, tx: 0, ty: 0, tz: 0, bump: 0, ox: 0, oy: 0, oz: 0, lx: 0, ly: 0, lz: 0, blk: 0, wx: 0, wz: 0, wt: 0, esc: 0, ex: 0, ey: 0, ez: 0 });
  life.forEach((L, k) => { for (let i = 0; i < L.length; i += 8) add(k, L, i, L[i + 4], L[i + 4] * TAU, 0.8, k === 1 ? 2.2 : 1.5, k === 1 ? 7 : 2); });
  for (let i = 0; i < mantas.length; i += 8) add(4, mantas, i, mantas[i + 7], mantas[i + 4], 0.75, 2.5, 2);
  // seals over the shallower ground, squid in small hovering schools
  rseed(58); const spot = (lo, hi, r0, r1) => { let x, z, h; for (let q = 0; q < 200; q++) { const a = rnd() * TAU, r = rr(r0, r1); x = cos(a) * r; z = sin(a) * r; h = hAt(x, z); if (h > lo && h < hi) break; } return [x, h, z]; }, D = [];
  for (let g = 0; g < 8; g++) { const [x, h, z] = spot(-45, -10, 250, g < 3 ? 500 : 2200), R = rr(16, 34), w = rr(1.8, 2.6) * (rnd() < 0.5 ? -1 : 1) / R, s = rnd(); for (let i = 0; i < 4; i++) { D[0] = x + rr(-4, 4); D[1] = max(h * rr(0.25, 0.7), -16); D[2] = z + rr(-4, 4); D[3] = R + rr(-4, 4); D[5] = w; D[6] = rr(1.5, 2); add(5, D, 0, rnd(), s * TAU + i * 0.35, 0.8, 2.5, 3); } }
  for (let g = 0; g < 10; g++) { const [x, h, z] = spot(-80, -9, 250, g < 3 ? 520 : 2200), R = rr(9, 18), w = 0.55 * (rnd() < 0.5 ? -1 : 1) / R, s = rnd(), y = h + rr(3, 7); for (let i = 0; i < 9; i++) { D[0] = x + rr(-1.5, 1.5); D[1] = y + rr(-0.8, 0.8); D[2] = z + rr(-1.5, 1.5); D[3] = R + rr(-1.2, 1.2); D[5] = w; D[6] = rr(0.35, 0.6); add(6, D, 0, rnd(), s * TAU + i * 0.07, 0.8, 0.5, 2); } }
  rseed(912); for (const [r0, r1, n] of [[420, 700, 5], [1200, 1900, 4]]) { const [x, h, z] = spot(-95, -28, r0, r1), R = rr(75, 110), w = 3.4 * (rnd() < 0.5 ? -1 : 1) / R, s = rnd(); for (let i = 0; i < n; i++) { D[0] = x + rr(-3, 3); D[1] = max(h * 0.4, -14) + rr(-2.5, 2.5); D[2] = z + rr(-3, 3); D[3] = R + (i % 2 ? 6 : -6) + rr(-2, 2); D[5] = w; D[6] = i ? rr(5, 6.4) : 7.6; add(15, D, 0, rnd(), s * TAU + i * 0.075, 0.8, 2.5, 2); } }
  for (const [r0, r1] of [[330, 560], [900, 1500], [1500, 2100]]) { const [x, h, z] = spot(-90, -24, r0, r1); D[0] = x; D[1] = max(h * 0.4, -13); D[2] = z; D[3] = rr(60, 95); D[5] = 1.25 * (rnd() < 0.5 ? -1 : 1) / D[3]; D[6] = rr(8.5, 11); add(16, D, 0, rnd(), rnd() * TAU, 0.75, 2, 2); }
  for (let i = 0; i < 9; i++) { const [x, h, z] = spot(-55, -12, 260, i < 4 ? 700 : 2100), R = rr(26, 48); D[0] = x; D[1] = h + 2; D[2] = z; D[3] = R; D[5] = rr(1.7, 2.3) * (rnd() < 0.5 ? -1 : 1) / R; D[6] = rr(3.2, 4.4); add(17, D, 0, rnd(), rnd() * TAU, 0.8, 0.5, 3); }
  for (const a of ANIM) if (a.k === 15) ORC.push(a);
  for (const a of ANIM) { const dry = () => { for (let q = 0; q < 16; q++) for (const r of [0, a.R * 0.6, a.R + 25]) if (hAt(a.hx + cos(q * TAU / 16) * r, a.hz + sin(q * TAU / 16) * r) > -9) return true; return false; }; if (max(abs(a.hx - IMX), abs(a.hz - IMZ)) < LIN + a.R + 40) { const x = a.hx - IMX + 40, z = a.hz - IMZ - 60, d = hypot(x, z) || 1; let m = 0; while (dry() && m++ < 60) { a.hx = clamp(a.hx + x / d * 20, -2400, 2400); a.hz = clamp(a.hz + z / d * 20, -2400, 2400); } if (m) a.hy = max(a.hy, hAt(a.hx, a.hz) + 5); } } // no loops through the mountain
  AND = new Float32Array(ANIM.length * 12); let o = 0; for (const a of ANIM) a.o = 12 * o++; ibAn = buf(AND, BU.VERTEX);
}
const wrapA = (a) => a - TAU * round(a / TAU);
// a point of the home loop, kept off the ground
function loopAt(a, ph) {
  const r = a.R * (0.83 + 0.17 * sin(ph * 2 + a.vs) * cos(ph * 0.5 + a.vs * 3)); a.tx = a.hx + r * cos(ph); a.tz = a.hz + r * a.flat * sin(ph); // no two rounds the same; a pod shares its way
  a.ty = min(max(a.hy + a.bob * sin(a.bf * ph + a.seed * 9), hAt(a.tx, a.tz) + a.K.clr + a.len * 0.35), -1.8);
  if (abs(a.tx) < 200 && abs(a.tz) < 200) for (let k = 0; k < 14 && a.ty < -3 && solidAt(a.tx, a.ty, a.tz) > -0.6; k++) a.ty += 1.2; // the garden's arches and pillars: over them
}
// the clearest of 36 directions for the next 9 m, sooner the one nearer to where it was going
function wayOut(a, gx, gz) {
  let best = -1e9; const w = a.len * (a.K.cap ? a.K.cap[2] : a.K.ell[0]) * 0.8;
  for (let k = 0; k < 36; k++) {
    const y = (k % 12) * TAU / 12 + a.seed, p = k < 12 ? 0 : k < 24 ? 0.45 : -0.4, x = sin(y) * cos(p), z = -cos(y) * cos(p), v = sin(p); let c = 0;
    for (let d = 1.5; d < 9.5; d += 1.5) { const X = a.x + x * d, Y = a.y + v * d, Z = a.z + z * d; if (Y > -1.8 || Y < hAt(X, Z) + a.K.clr || solidAt(X, Y, Z) > -0.6 || solidAt(X - cos(y) * w, Y, Z - sin(y) * w) > -0.5 || solidAt(X + cos(y) * w, Y, Z + sin(y) * w) > -0.5) break; c++; }
    const q = c + (x * gx + z * gz) * 0.8; if (q > best) { best = q; a.ex = x; a.ey = v; a.ez = z; }
  }
}
// pushes an animal away from rock closer than r to a point of its body
function offRock(a, ox, oy, oz, r, dt) {
  const x = a.x + ox, y = a.y + oy, z = a.z + oz, s = solidAt(x, y, z); if (s <= -r) return; const e = 0.4, nx = solidAt(x + e, y, z) - solidAt(x - e, y, z), ny = solidAt(x, y + e, z) - solidAt(x, y - e, z), nz = solidAt(x, y, z + e) - solidAt(x, y, z - e), l = sqrt(nx * nx + ny * ny + nz * nz); if (l < 0.05) return;
  const q = min(s + r, 0.5) / l * min(1, dt * 12); a.x -= nx * q; a.y -= ny * q; a.z -= nz * q;
}
function scare(a, t) { a.fr = null; a.flee = max(a.flee, t); a.look = 0; a.cd = max(a.cd, 14 + a.seed * 16); }
function fauna(dt) {
  if (F[CVK] >= 0.985 || dt <= 0) return;
  const px = F[CX], py = F[CY], pz = F[CZ], vx = F[VX], vy = F[VY], vz = F[VZ], v = sqrt(vx * vx + vy * vy + vz * vz), here = !menu && !benching && !inWreck && F[CVK] < 0.3;
  if (here && v < 0.9) stillT += dt; else stillT = max(0, stillT - dt * 5);
  calmK += ((here && stillT > 2.5 ? 1 : 0) - calmK) * (1 - exp(-dt * (stillT > 2.5 ? 0.6 : 3)));
  const cp = cos(F[PIT]), lx = cp * sin(F[YAW]), ly = sin(F[PIT]), lz = -cp * cos(F[YAW]), lit = here && F[TOR] > 1.2;
  let prey = -1, preyD = 70, n = 0;
  for (let i = 0; i < ANIM.length; i++) {
    const a = ANIM[i], K = a.K; let rx = a.x - px, ry = a.y - py, rz = a.z - pz; const hx = a.hx - px, hz = a.hz - pz;
    if (!(a.near ? rx * rx + rz * rz < 270 * 270 : hx * hx + hz * hz < (a.R + 240) * (a.R + 240))) { a.near = false; a.ph += a.w * dt; continue; }
    if (!a.near) { a.ph = a.ph % TAU; loopAt(a, a.ph); for (let k = 0; k < 20 && solidAt(a.tx, a.ty, a.tz) > -0.6; k++) loopAt(a, a.ph += 0.3); a.x = a.lx = a.tx; a.y = a.ly = a.ty; a.z = a.lz = a.tz; a.blk = a.wt = a.esc = 0; a.wx = a.x; a.wz = a.z; const sg = a.w > 0 ? 1 : -1; a.yaw = atan2(-sin(a.ph) * sg, -a.flat * cos(a.ph) * sg); a.pit = a.yr = a.rol = a.kx = a.ky = a.kz = 0; a.sp = a.cruise; a.flee = a.look = 0; a.near = true; rx = a.x - px; ry = a.y - py; rz = a.z - pz; }
    const d = sqrt(rx * rx + ry * ry + rz * rz) || 1e-3, gap = d - a.len * (K.cap ? 0.3 : 0.4); a.d = d; NEARA[n++] = a;
    const clos = (vx * rx + vy * ry + vz * rz) / d, face = (lx * rx + ly * ry + lz * rz) / d; // closing speed, looked at
    if (a.flee > 0) a.flee -= dt; else if (a.fr) a.fr = null; if (a.b === 1 && a.k !== 15) for (const o of ORC) if (o.near && (o.x - a.x) ** 2 + (o.y - a.y) ** 2 + (o.z - a.z) ** 2 < 900) { scare(a, 2.5); a.fr = o; }
    if (a.cd > 0) a.cd -= dt; if (a.look > 0 && (a.look -= dt) <= 0) a.cd = 30 + 40 * ihash(i, F[TIME] | 0, 3);
    if (here) {
      if (a.b === 7 && a.flee <= 0 && a.cd <= 0 && gap < K.s0 + K.s1 * max(clos, 0)) { scare(a, 2.5); ink(a.x, a.y, a.z, 3, 0.28); a.cd = 5; } // squid: ink, and away
      // rushed: gone
      if (clos > 1.5 && gap < K.s0 + K.s1 * clos) scare(a, a.b === 1 ? 1 : 3.5 + 2 * a.seed);
      if (a.b === 0 && lit && face > 0.965 && d < 8 && F[TIME] % 7 > 3) scare(a, 2.2); // the torch in its eyes, before long
      // or curious
      if (a.flee <= 0 && a.look <= 0 && a.cd <= 0) {
        if (a.b === 0 ? d < 32 : a.b === 1 ? d < 75 : a.b === 2 ? d < 48 && v < 7 : a.b === 3 ? d < 15 && calmK > 0.6 : a.b === 4 && d < 42 && (lit || calmK > 0.6)) {
          a.look = a.b === 1 ? 50 + 30 * a.seed : a.b === 2 ? 30 : 18 + 22 * a.seed;
          if (a.b < 2 && !animTold[a.k]) { animTold[a.k] = 1; a.k === 15 ? toast('Orcas', 'The whole pod turns to look at you. Seals and dolphins are gone by now') : a.k === 17 ? toast('A great hammerhead', 'It reads the sand with that head. Swim at it and it backs off') : a.k === 5 ? toast('Seals', 'They love company. Swim fast and they chase you') : a.b ? toast('Dolphins', 'Race them, or stay still and let them come') : toast('A shark circles you', 'Swim at it and it backs off'); if (a.k === 1 || a.k === 15) sfx |= 1024; }
          if (a.k === 16 && !animTold[16]) { animTold[16] = 1; toast('A whale shark', 'The largest fish there is, and it does not mind company'); }
        }
      }
    } else a.look = 0;
    // ---- where to, how fast
    let gx, gy, gz, want = a.cruise, tr = K.turn, up = 0.6, rollTo = 0;
    if (a.flee > 0) {
      let ax = rx, ay = ry, az = rz; if (a.fr) { ax = a.x - a.fr.x; ay = a.y - a.fr.y; az = a.z - a.fr.z; } const u = 1 / (sqrt(ax * ax + ay * ay + az * az) || 1); gx = ax * u + 0.35 * a.side * -az * u; gz = az * u + 0.35 * a.side * ax * u; gy = ay * u * 0.5 + (a.b === 2 ? -0.7 : a.b === 0 ? -0.15 : a.b === 1 ? 0.2 : 0.1); want = min(K.vmax, a.b === 1 ? 11 : K.vmax); tr *= 1.7; up = 0.9;
    } else if (a.look > 0) {
      const big = a.k === 15 ? a.len * 0.6 : 0; let tx, ty, tz, m = 1; const now = atan2(rz, rx);
      if (a.b === 1 && v > 3) { // racing: ahead and to the sides of the diver, weaving
        const u = 1 / v, q = F[TIME] * 0.5 + a.seed * 40, s = (a.side * (1.8 + 2.2 * a.seed + big) + sin(q) * 1.3), l = 2.5 + 5 * fract(a.seed * 7.3), hl = sqrt(vx * vx + vz * vz) || 1;
        tx = px + vx * u * l - vz / hl * s + vx * 0.4; ty = py + vy * u * l + 0.9 * sin(q * 1.7) + 0.5 + vy * 0.4; tz = pz + vz * u * l + vx / hl * s + vz * 0.4;
        const ex = tx - a.x, ey = ty - a.y, ez = tz - a.z, e = sqrt(ex * ex + ey * ey + ez * ez), k = e < 9 ? e / 9 : 1; want = min(v + 9 * k, K.vmax); // close up: swim along with the diver
        gx = ex * k / (e || 1) * 2 + vx * u; gy = ey * k / (e || 1) * 2 + vy * u; gz = ez * k / (e || 1) * 2 + vz * u; if (d < 2.2 + big) { gx += rx / d * 1.6; gy += ry / d * 1.6; gz += rz / d * 1.6; } up = 1.2; m = 0;
      } else if (a.b === 0) { const r = max(5.5 + a.len - 2 * calmK + (face > 0.9 ? 2 : 0) + 3 * a.seed, 4); const s = now + a.side * 0.75; tx = px + cos(s) * r; tz = pz + sin(s) * r; ty = py + sin(F[TIME] * 0.23 + a.seed * 20) * 1.8; want = max(a.cruise, min(2.4 + max(d - r, 0) * 0.25, 5.5)); if (v > 4 && clos < -2) { tx = px - vx * 0.2; tz = pz - vz * 0.2; want = min(v, 6.5); if (d < 7) want = 3; } } // follows whoever hurries away
      else if (a.b === 1) { const r = 3.2 + big * 1.5 + 3 * fract(a.seed * 5.7), s = now + a.side * 1.0; tx = px + cos(s) * r; tz = pz + sin(s) * r; ty = py + sin(F[TIME] * 0.7 + a.seed * 30) * 1.8; want = 4.2 + 1.5 * sin(F[TIME] * 0.31 + a.seed * 9); up = 1; rollTo = sin(F[TIME] * 0.17 + a.seed * 13) > 0.75 ? 2.4 : 0; if (a.br < 3) ty = -0.9; }
      else if (a.b === 2) { m = 0; loopAt(a, a.ph + (a.w > 0 ? 1 : -1) * 30 / a.R); gx = a.tx - a.x; gy = a.ty - a.y; gz = a.tz - a.z; want = a.cruise * 0.6; if (calmK > 0.3) { const s = now + a.side * 0.7; gx = px + cos(s) * 13 - a.x; gz = pz + sin(s) * 13 - a.z; gy = (py + 1 - a.y) * 0.6; want = a.cruise; } rollTo = d < 32 ? (cos(a.yaw) * rx + sin(a.yaw) * rz > 0 ? 0.5 : -0.5) : 0; } // slows, tips to bring an eye round
      else if (a.b === 3) { const s = now + a.side * 0.8, r = 2.6; tx = px + cos(s) * r; tz = pz + sin(s) * r; ty = py - 0.2; want = 0.7; }
      else { const r = 3 + a.len * 0.9, s = now + a.side * 0.8; tx = px + cos(s) * r; tz = pz + sin(s) * r; ty = py + 2.2 + a.len * 0.3 + sin(F[TIME] * 0.4 + a.seed * 9) * 1.2; want = 2 + 0.2 * a.len; rollTo = 0.25 * a.side; } // barrel loops over the light
      if (m) { gx = tx - a.x; gy = ty - a.y; gz = tz - a.z; const e = sqrt(gx * gx + gy * gy + gz * gz) || 1; gx /= e; gy /= e; gz /= e; }
    } else { // the home loop; it waits for a straggler
      const sg = a.w > 0 ? 1 : -1; loopAt(a, a.ph + sg * min((3 + a.len * 1.4) / a.R, 0.8)); gx = a.tx - a.x; gy = a.ty - a.y; gz = a.tz - a.z; const e = sqrt(gx * gx + gy * gy + gz * gz) || 1; if (e < 12 + a.len * 2.5) a.ph += a.w * dt; else want = min(a.cruise * 1.5, K.vmax); gx /= e; gy /= e; gz /= e;
      if (a.b === 1 && a.br < 3) gy = max(gy, (-0.9 - a.y) * 0.3);
    }
    if (a.b === 1 && (a.br -= dt) < 0) a.br = 25 + 20 * a.seed; // up for a breath now and then
    { const l = sqrt(gx * gx + gy * gy + gz * gz) || 1; gx /= l; gy /= l; gz /= l; }
    // held up by rock (hardly moved in 4 s): look round for a clear way out and take it for a while
    if ((a.wt += dt) > 4) { if (a.look <= 0 && a.b !== 7 && hypot(a.x - a.wx, a.z - a.wz) < 1.2) { wayOut(a, gx, gz); a.esc = 4; a.ph += (a.w > 0 ? 1 : -1) * 0.5; } a.wt = 0; a.wx = a.x; a.wz = a.z; }
    if (a.esc > 0) { a.esc -= dt; gx = a.ex; gy = a.ey; gz = a.ez; tr *= 1.5; }
    // ---- keep off the ground, the surface, rock and wrecks, one another
    const ct = cos(a.pit), sx = sin(a.yaw) * ct, sy = sin(a.pit), sz = -cos(a.yaw) * ct, la = a.len * 0.5 + a.sp * 0.9;
    const gr = max(hAt(a.x, a.z), hAt(a.x + sx * la, a.z + sz * la)) + K.clr + a.len * (K.cap ? K.cap[2] : 0.15), hi = a.k === 15 ? -1.2 : a.b === 1 ? -0.7 : -1.2 - a.len * 0.1; let u = 0;
    if (a.y < gr + 1.5) gy += min((gr + 1.5 - a.y) * 0.7, 2.5); if (a.y > hi - 1) gy -= min((a.y - hi + 1) * 0.8, 2);
    { // at any distance: a ray that drifts into a pillar far away would still be in it when the diver gets there
      const half = K.cap ? a.len * K.cap[2] : a.len * K.ell[1], r0 = 0.35 + half, qx = a.x + sx * la, qy = a.y + sy * la, qz = a.z + sz * la, s1 = solidAt(qx, qy, qz);
      if (a.esc <= 0 && s1 > -1.4 - r0) { const e = 0.5; let nx = solidAt(qx + e, qy, qz) - solidAt(qx - e, qy, qz), ny = solidAt(qx, qy + e, qz) - solidAt(qx, qy - e, qz), nz = solidAt(qx, qy, qz + e) - solidAt(qx, qy, qz - e); const l = sqrt(nx * nx + ny * ny + nz * nz); if (l > 0.05) { u = min((s1 + 1.4 + r0) * 1.6, 3) / l; gx -= nx * u; gy -= ny * u; gz -= nz * u; tr *= 1.6; } else if (s1 > 0) { gx -= sx * 2; gz -= sz * 2; gy += 1.5; tr *= 1.6; } } // no slope to follow: deep in rock ahead (turn back), or open water in the garden, whose distances stop at 0.7 m
      if (s1 > -2.9 || solidAt(a.x, a.y, a.z) > -2.9) { // open water: nothing to check
        offRock(a, 0, 0, 0, min(r0, 0.62), dt);
        if (!K.cap) { const w = a.len * K.ell[0] * 0.85, c = cos(a.rol) * w, h = sin(a.rol) * w, lx_ = -cos(a.yaw) * c, lz_ = -sin(a.yaw) * c; offRock(a, lx_, h, lz_, 0.35, dt); offRock(a, -lx_, -h, -lz_, 0.35, dt); } // wing tips
        else if (a.len > 1.4) { const f = a.len * K.cap[1], b = a.len * K.cap[0]; offRock(a, sx * f, sy * f, sz * f, 0.15, dt); offRock(a, sx * b, sy * b, sz * b, 0.15, dt); } // nose and tail
      }
      if (a.blk > 0) gy += min(a.blk, 2);
    }
    for (let j = 0; j < n - 1; j++) { const b = NEARA[j], ex = a.x - b.x, ey = a.y - b.y, ez = a.z - b.z, r = (a.len + b.len) * 0.55 + 0.6, e2 = ex * ex + ey * ey + ez * ez; if (e2 < r * r) { const e = sqrt(e2) || 0.01, q = (1 - e / r) * 1.8 / e; if (a.len < b.len * 1.6 + 0.1) { gx += ex * q; gy += ey * q; gz += ez * q; } } }
    // ---- turn, lean, swim
    const hl = sqrt(gx * gx + gz * gz), dy = wrapA(atan2(gx, -gz) - a.yaw), yk = clamp(dy * 2.6, -tr, tr) * min(hl * 2, 1); a.yr += (yk - a.yr) * (1 - exp(-dt * (3 + tr * 2)));
    a.yaw = wrapA(a.yaw + a.yr * dt); const pt = clamp(atan2(gy, hl), -up, up); a.pit += clamp(pt - a.pit, -tr * dt * 0.8, tr * dt * 0.8) * (1 - exp(-dt * 60)) * min(1, abs(pt - a.pit) * 3 + 0.05);
    want *= 1 - 0.35 * min(abs(dy) / 2.5, 1); a.sp += clamp(want - a.sp, -K.acc * dt * 0.7, K.acc * dt);
    a.rol += (clamp(a.yr * K.bank, -0.9, 0.9) + rollTo - a.rol) * (1 - exp(-dt * (a.b === 2 ? 0.5 : 2.5)));
    const c2 = cos(a.pit), wx = sin(a.yaw) * c2, wy = sin(a.pit), wz = -cos(a.yaw) * c2, kd = exp(-dt * 1.6); a.ox = a.x; a.oy = a.y; a.oz = a.z;
    // strokes and glides: sharks hardly ever stop, the others beat a few times and coast
    const gl = a.k === 6 ? 1 : a.k === 0 || a.k === 17 || a.k === 16 ? 0.12 : a.k === 2 ? 0.45 : 0.7, cy = sin(F[TIME] * (a.k === 2 || a.k === 16 ? 0.35 : 1.1) * (0.8 + 0.4 * a.seed) + a.seed * 70), on = want > a.sp + 0.6 || a.flee > 0 ? 1 : 1 - gl * clamp(0.4 - cy * 1.8, 0, 1); a.th += (on - a.th) * (1 - exp(-dt * 3)); a.bd += (clamp(a.yr, -2, 2) - a.bd) * (1 - exp(-dt * 4)); const sg_ = a.sp * (1 + 0.16 * (a.th - 0.75));
    a.x += (wx * sg_ + a.kx) * dt; a.y += (wy * sg_ + a.ky) * dt; a.z += (wz * sg_ + a.kz) * dt; a.kx *= kd; a.ky *= kd; a.kz *= kd;
    if (inLand(a.x, a.z) && landAt(a.x, a.z) > -5 - a.len * 0.3) { const x = landAt(a.x - 6, a.z) - landAt(a.x + 6, a.z), z = landAt(a.x, a.z - 6) - landAt(a.x, a.z + 6), d = hypot(x, z) || 1; a.x += x / d * dt * (a.sp + 3); a.z += z / d * dt * (a.sp + 3); } // off the beach
    if (a.y > hi) a.y = hi; const fl = hAt(a.x, a.z) + a.len * (K.cap ? K.cap[2] : 0.12) + 0.15; if (a.y < fl) a.y = min(a.y + dt * 6, fl);
    a.tb += dt * (K.t0 + K.t1 * a.sp / a.len) * (0.25 + 0.85 * a.th); if (a.tb > TAU * 200) a.tb -= TAU * 200;
    if (a.b < 2 && d < preyD) { preyD = d; prey = i; }
    if (a.bump > 0) a.bump -= dt; if (here && d < a.len * 0.7 + 1.5) bumpA(a, wx, wy, wz, dt);
    // the last word: never into rock. Back to the last clear spot, slower, and if something keeps blocking the way, up and on to a later point of the loop
    if (solidAt(a.x, a.y, a.z) > -0.08) { if (solidAt(a.lx, a.ly, a.lz) <= -0.08) { a.x = a.lx; a.y = a.ly; a.z = a.lz; } a.sp *= 1 - min(dt * 4, 0.5); if ((a.blk += dt) > 3) { a.blk = 0; a.ph += (a.w > 0 ? 1 : -1) * 0.6; } } else { a.lx = a.x; a.ly = a.y; a.lz = a.z; a.blk = max(a.blk - dt * 0.5, 0); }
    const o = a.o; AND[o] = a.x; AND[o + 1] = a.y; AND[o + 2] = a.z; AND[o + 3] = a.tb; AND[o + 4] = a.yaw; AND[o + 5] = a.pit; AND[o + 6] = a.rol; AND[o + 7] = a.len; AND[o + 8] = a.seed; AND[o + 9] = a.k; AND[o + 10] = (0.75 + 0.5 * min(a.sp / (a.cruise * 2.5 + 0.1), 1)) * (0.2 + 0.85 * a.th); AND[o + 11] = a.bd;
  }
  nearN = n; if (n) Q.writeBuffer(ibAn, 0, AND);
  // small fish part before the nearest hunter: fades out before it changes over to another
  if (prey !== preyI) { if ((preyK -= dt * 2) <= 0) { preyK = 0; preyI = prey; } } else preyK = preyI < 0 ? 0 : min(1, preyK + dt * 2);
  if (preyI >= 0) { const a = ANIM[preyI]; UB[116] = a.x; UB[117] = a.y; UB[118] = a.z; } UB[119] = preyK; UB[120] = calmK; schoolTick(dt);
}
// the diver against one animal: both give way by their weight
function bumpA(a, wx, wy, wz, dt) {
  const K = a.K, L = a.len, rx = F[CX] - a.x, ry = F[CY] - 0.15 - a.y, rz = F[CZ] - a.z, BR = 0.36 + 0.012 * L; let nx, ny, nz, pen;
  if (K.cap) {
    const l = rx * wx + ry * wy + rz * wz, c = clamp(l, K.cap[0] * L, K.cap[1] * L), s = c / L; nx = rx - wx * c; ny = ry - wy * c; nz = rz - wz * c;
    const e = sqrt(nx * nx + ny * ny + nz * nz) || 1e-3, tap = s < 0 ? 1 - 0.75 * (s / K.cap[0]) : s > 0.2 ? 1 - 0.4 * (s - 0.2) / (K.cap[1] - 0.2) : 1; nx /= e; ny /= e; nz /= e; pen = K.cap[2] * L * tap + BR - e;
  } else { // flat body: ellipsoid in its own frame (left, up, ahead)
    const hl = sqrt(wx * wx + wz * wz) || 1, cr = cos(a.rol), sr = sin(a.rol), lx = wz / hl, lz = -wx / hl, ux0 = wy * lz, uy0 = wz * lx - wx * lz, uz0 = -wy * lx; // left = up x ahead, up = ahead x left
    const sx = lx * cr + ux0 * sr, sy = uy0 * sr, sz = lz * cr + uz0 * sr, ux = ux0 * cr - lx * sr, uy = uy0 * cr, uz = uz0 * cr - lz * sr, A = K.ell[0] * L + BR, B = K.ell[1] * L + BR, C = K.ell[2] * L + BR;
    const p = (rx * sx + ry * sy + rz * sz) / A, q = (rx * ux + ry * uy + rz * uz) / B, r = (rx * wx + ry * wy + rz * wz) / C, m = sqrt(p * p + q * q + r * r) || 1e-3, gp = p / m / A, gq = q / m / B, gr = r / m / C, gl = sqrt(gp * gp + gq * gq + gr * gr) || 1;
    pen = (1 - m) / gl; nx = (sx * gp + ux * gq + wx * gr) / gl; ny = (sy * gp + uy * gq + wy * gr) / gl; nz = (sz * gp + uz * gq + wz * gr) / gl;
  }
  if (pen <= 0) return;
  const M = K.mass * L * L * L, sh = M / (M + 95), vn = (F[VX] - wx * a.sp - a.kx) * nx + (F[VY] - wy * a.sp - a.ky) * ny + (F[VZ] - wz * a.sp - a.kz) * nz;
  if (vn < 0) { const j = -vn * 1.15; F[VX] += nx * j * sh; F[VY] += ny * j * sh; F[VZ] += nz * j * sh; a.kx -= nx * j * (1 - sh); a.ky -= ny * j * (1 - sh); a.kz -= nz * j * (1 - sh); if (vn < -1.2 && a.bump <= 0) { sfx |= 512; F[SHK] = max(F[SHK], min(-vn * 0.08, 0.6)); } }
  // the diver moves with the usual collision, so an animal cannot press anyone into rock; it takes up what is left
  const x0 = F[CX], y0 = F[CY], z0 = F[CZ], h = hitV; F[MX] = nx * pen * sh; F[MY] = ny * pen * sh; F[MZ] = nz * pen * sh; collide(); hitV = h; const rest = max(pen - ((F[CX] - x0) * nx + (F[CY] - y0) * ny + (F[CZ] - z0) * nz), 0); a.x -= nx * rest; a.y -= ny * rest; a.z -= nz * rest;
  if (a.bump <= 0 || a.flee < 1) scare(a, a.b === 1 ? 1.5 : a.b === 2 ? 6 : 4.5); a.bump = 1;
}
