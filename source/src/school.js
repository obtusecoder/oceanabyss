// ============================================================================
// how the small fish swim. A school is a few loose groups; each fish keeps an eye on the four neighbours nearest to it:
// not too close, the same way, not too far. It swims in bursts and glides, and a fright runs from fish to fish.
// Near groups think every frame, far ones a few times a second; between two thoughts the shader carries each fish on.
// ============================================================================
// per species (fish.js): cruise speed m/s; room each fish keeps, in lengths; how much they swim as one (0 .. 1); height kept above the ground (0: as the school)
const SHSP = [[1.7, 1.5, 1, 0], [1.6, 1.8, 0.9, 0], [0.55, 2, 0.35, 2.4], [0.5, 2.4, 0.2, 3], [0.8, 2.6, 0.45, 2.8], [0.45, 2.8, 0.15, 3], [1.9, 2.4, 1, 0], [0.35, 1.8, 0.25, 2]];
const SHG = [], SHNB = 4; // the groups
let SFD = null, SHX = null, SHN = null, ibFish = null, shT = 0, shR = 1, shScare = 0; // drawn: x y z time, velocity size, seed beat rate bend; mind: burst timer, thrust, fright, rock x y z, floor, pace
const shRnd = () => { shR = Math.imul(shR ^ (shR >>> 15), 0x2c1b3c6d) + 0x9e3779b9 | 0; return ((shR ^ (shR >>> 13)) >>> 0) / 4294967296; };
function schoolInit() {
  const f = Wd.fish, N = f.length / 8; SFD = new Float32Array(N * 12); SHX = new Float32Array(N * 8); SHN = new Int32Array(N * SHNB);
  Wd.schools.forEach((s, si) => {
    const [x, y, z, , k, a, n] = s, o = a * 8, R = f[o + 3], w = f[o + 5], gn = max(1, round(n / 130)), S = SHSP[k];
    for (let g = 0; g < gn; g++) { const i0 = a + (n * g / gn | 0), m = a + (n * (g + 1) / gn | 0) - i0; SHG.push({ s, si, k, S, x, y, z, hx: x, hy: y, hz: z, R: R * (1 - 0.22 * g), i0, n: m, ph: f[o + 7] * TAU + g * TAU / gn * 0.8, dir: w < 0 ? -1 : 1, sd: ihash(si, g, 11) * 100, len: f[o + 6], rad: 0, on: false, acc: 0, tk: 0, ox: 0, oy: 0, oz: 0, hr: 6 }); }
  });
  for (let i = 0; i < N; i++) { const o = i * 12, z = f[i * 8 + 6]; SFD[o + 7] = z * (0.75 + 0.5 * ihash(i, 3, 7)); SFD[o + 8] = ihash(i, 1, 7); SFD[o + 9] = ihash(i, 2, 7) * TAU; }
  for (const G of SHG) { G.gap = G.len * G.S[1]; G.rad = 0.62 * cbrt(G.n) * G.gap; }
  ibFish = buf(SFD, BU.VERTEX);
}
const cbrt = Math.cbrt;
// where a group is heading: a wandering loop, clear of the ground and of rock
function schoolAim(G, out, t) {
  const q = G.ph, r = G.R * (0.72 + 0.28 * sin(q * 1.7 + G.sd)); let x = G.hx + r * cos(q), z = G.hz + r * 0.6 * sin(q) + 2 * sin(q * 2.6 + G.sd), y = G.hy + 2 * sin(3 * q + G.sd);
  const m = G.rad * 0.7; let h = max(hAt(x, z), max(hAt(x + m, z), hAt(x - m, z), hAt(x, z + m), hAt(x, z - m)) - 1); if (G.S[3]) y += (min(h + G.S[3], y) - y) * 0.7; y = min(max(y, h + 1 + m * 0.6), -1.8 - m * 0.3);
  if (abs(x - F[CX]) < 90 && abs(z - F[CZ]) < 90) for (let k = 0; k < 12 && y < -3 && solidAt(x, y, z) > -0.7; k++) y += 1.1;
  out.tx = x; out.ty = y; out.tz = z;
}
function schoolPlace(G, t) {
  schoolAim(G, G, t); G.x = G.tx; G.y = G.ty; G.z = G.tz; const q = G.ph, vx = -sin(q) * G.dir, vz = 0.6 * cos(q) * G.dir, l = hypot(vx, vz) || 1;
  for (let i = G.i0; i < G.i0 + G.n; i++) {
    const o = i * 12, e = i * 8, a = shRnd() * TAU, u = shRnd() * 2 - 1, r = G.rad * cbrt(shRnd()), c = sqrt(1 - u * u); let x = G.x + r * c * cos(a), y = min(G.y + r * u * 0.6, -1), z = G.z + r * c * sin(a); const h = hAt(x, z); if (y < h + 0.5) y = min(h + 0.5 + shRnd(), -0.5);
    for (let k = 0; k < 10 && y < -1 && solidAt(x, y, z) > -0.1; k++) { y += 0.6; }
    const b = (shRnd() - 0.5) * (2.6 - 2.2 * G.S[2]), cb = cos(b), sb = sin(b), v = G.S[0] * 0.8; SFD[o] = x; SFD[o + 1] = y; SFD[o + 2] = z; SFD[o + 3] = t; SFD[o + 4] = (vx * cb - vz * sb) / l * v; SFD[o + 5] = 0; SFD[o + 6] = (vz * cb + vx * sb) / l * v; SFD[o + 10] = 8; SFD[o + 11] = 0;
    SHX[e] = shRnd(); SHX[e + 1] = 0; SHX[e + 2] = 0; SHX[e + 3] = SHX[e + 4] = SHX[e + 5] = 0; SHX[e + 6] = h; SHX[e + 7] = 0.8 + 0.4 * SFD[o + 8]; for (let k = 0; k < SHNB; k++) SHN[i * SHNB + k] = G.i0 + (shRnd() * G.n | 0);
  }
  G.on = true; for (let k = 0; k < 8; k++) schoolStep(G, 0.1, t, 99); G.acc = shRnd() * 0.12; // far groups take turns
}
function schoolStep(G, dt, t, d) {
  const { S, i0, n, gap } = G, one = S[2], cr = S[0], X = SFD, M = SHX, px = F[CX], py = F[CY], pz = F[CZ], near = d < 45, here = !inWreck && F[CVK] < 0.3, vv = hypot(F[VX], F[VY], F[VZ]);
  // the group's guide: idles along its loop, now faster, now slower; reef fish loiter and sometimes turn back
  const pace = one > 0.8 ? 0.85 + 0.4 * sin(t * 0.21 + G.sd) : max(0.15, 0.6 + 0.6 * sin(t * 0.13 + G.sd)); if (one < 0.8 && shRnd() < dt * 0.02) G.dir = -G.dir;
  { const ex = G.tx - G.x, ez = G.tz - G.z; if (ex * ex + ez * ez < 25 + 4 * G.rad * G.rad) G.ph += G.dir * cr * pace / G.R * dt; } schoolAim(G, G, t); const gk = 1 - exp(-dt * 0.9); G.x += (G.tx - G.x) * gk; G.y += (G.ty - G.y) * gk; G.z += (G.tz - G.z) * gk;
  let gx = G.x, gy = G.y, gz = G.z; if (calmK > 0.4 && d < 12 && here) { const q = 0.45 * calmK; gx += (px - gx) * q; gy += (py - gy) * q; gz += (pz - gz) * q; } // someone who holds still is worth a look
  const scR = here ? (1 - calmK) * (2.2 + min(vv, 9) * 0.55) + 0.5 : 0, hx = UB[116], hy = UB[117], hz = UB[118], hk = UB[119] > 0.3 && (hx - G.x) ** 2 + (hy - G.y) ** 2 + (hz - G.z) ** 2 < (G.hr + 9) ** 2, tk = G.tk++, kt = 1 - exp(-dt * 6), dec = exp(-dt * 1.1), kg = 1 / max(G.rad, 0.5), r2 = gap * gap, stag = near ? 6 : 12;
  let sx = 0, sy = 0, sz = 0, hr = 0, fr = 0;
  for (let j = 0; j < n; j++) {
    const i = i0 + j, o = i * 12, e = i * 8, nb = i * SHNB, len = X[o + 7], sd = X[o + 8]; let x = X[o], y = X[o + 1], z = X[o + 2], vx = X[o + 4], vy = X[o + 5], vz = X[o + 6], v = sqrt(vx * vx + vy * vy + vz * vz) || 0.01, fx = vx / v, fy = vy / v, fz = vz / v, p = M[e + 2] * dec;
    // ---- the neighbours: one passer-by a time takes the place of the furthest
    let ax = 0, ay = 0, az = 0, cx = 0, cy = 0, cz = 0, qx = 0, qy = 0, qz = 0, nv = 0, far = -1, fk = 0, pm = 0, pi = 0;
    for (let k = 0; k < SHNB; k++) {
      const q = SHN[nb + k] * 12, dx = X[q] - x, dy = X[q + 1] - y, dz = X[q + 2] - z, d2 = dx * dx + dy * dy + dz * dz; if (d2 > far) { far = d2; fk = k; } if (d2 < 1e-6) continue; const w = 1 / (sqrt(X[q + 4] ** 2 + X[q + 5] ** 2 + X[q + 6] ** 2) || 1);
      ax += X[q + 4] * w; ay += X[q + 5] * w; az += X[q + 6] * w; nv += 1 / w; cx += dx; cy += dy; cz += dz; if (d2 < r2) { const u = (1 - sqrt(d2) / gap) / sqrt(d2); qx -= dx * u; qy -= dy * u * 1.3; qz -= dz * u; } const m = M[SHN[nb + k] * 8 + 2]; if (m > pm) { pm = m; pi = q; }
    }
    { const c = i0 + (shRnd() * n | 0), q = c * 12, dx = X[q] - x, dy = X[q + 1] - y, dz = X[q + 2] - z; if (c !== i && dx * dx + dy * dy + dz * dz < far && SHN[nb] !== c && SHN[nb + 1] !== c && SHN[nb + 2] !== c && SHN[nb + 3] !== c) SHN[nb + fk] = c; }
    const dgx = gx - x, dgy = gy - y, dgz = gz - z, dg = sqrt(dgx * dgx + dgy * dgy * 2.2 + dgz * dgz) * kg, wg = dg > 0.9 ? min(dg - 0.9, 2.5) * 0.8 / (dg / kg) : 0, wn = t * (0.5 + 0.5 * sd) + sd * 90, wa = 0.12 + 0.3 * one, wr = 0.75 - 0.5 * one, coh = 0.09 + 0.05 * one;
    let gX = fx + ax * wa * 0.5 + cx * coh / gap * 0.4 + qx * 1.1 + dgx * wg - fz * sin(wn) * wr, gY = fy * 0.6 + ay * wa * 0.4 + cy * coh / gap * 0.4 + qy * 0.9 + dgy * wg * 1.2 + sin(wn * 0.73 + 2) * wr * 0.35, gZ = fz + az * wa * 0.5 + cz * coh / gap * 0.4 + qz * 1.1 + dgz * wg + fx * sin(wn) * wr;
    // ---- a fright: from the diver, a hunter, or a neighbour already on its way
    if (here) { const dx = x - px, dy = y - py, dz = z - pz, d2 = dx * dx + dy * dy + dz * dz, r = scR * (0.8 + 0.5 * sd); if (d2 < r * r) { const l = sqrt(d2) || 0.1, q = 1 - l / r, u = 2.6 * (0.4 + q) / l; if (vv > 0.8 || q > 0.6) p = max(p, min(1, 0.35 + q + vv * 0.05)); gX += dx * u; gY += dy * u * 0.7; gZ += dz * u; } if (d2 < 1) { const l = sqrt(d2) || 0.1, m = (0.8 + 0.4 * sd - l) / l; if (m > 0) { x += dx * m; y += dy * m; z += dz * m; } } } // never through the diver
    if (hk) { const dx = x - hx, dy = y - hy, dz = z - hz, d2 = dx * dx + dy * dy + dz * dz; if (d2 < 30) { const l = sqrt(d2) || 0.1, u = 2.8 * (1.4 - l / 5.5) / l; if (l < 4.5) p = max(p, 0.9); gX += dx * u; gY += dy * u * 0.7; gZ += dz * u; } }
    if (pm > p + 0.22) { p = min(p + dt * 7, pm * 0.86); const w = 1.6 * p / (sqrt(X[pi + 4] ** 2 + X[pi + 5] ** 2 + X[pi + 6] ** 2) || 1); gX += X[pi + 4] * w; gY += X[pi + 5] * w; gZ += X[pi + 6] * w; }
    // ---- rock, ground, surface: looked for in turn, a few fish a time
    if ((tk + j) % stag === 0) {
      M[e + 6] = max(hAt(x, z), hAt(x + fx * 1.2, z + fz * 1.2)); M[e + 3] *= 0.4; M[e + 4] *= 0.4; M[e + 5] *= 0.4;
      if (near) { const X1 = x + fx * 0.7, Y1 = y + fy * 0.7, Z1 = z + fz * 0.7, s = solidAt(X1, Y1, Z1); if (s > -0.65) { const a = solidAt(X1 + 0.4, Y1, Z1) - s, b = solidAt(X1, Y1 + 0.4, Z1) - s, c = solidAt(X1, Y1, Z1 + 0.4) - s, l = sqrt(a * a + b * b + c * c), u = l > 0.03 ? 2.6 * min(s + 0.85, 1.4) / l : 0; M[e + 3] = -a * u; M[e + 4] = l > 0.03 ? -b * u : 2; M[e + 5] = -c * u; if (s > 0.12) { const m = min(s, 0.6) / (l || 1); x -= a * m; y -= l > 0.03 ? b * m : -0.3; z -= c * m; } } }
    }
    gX += M[e + 3]; gY += M[e + 4]; gZ += M[e + 5]; const fl = M[e + 6] + 0.45 + len; if (y < fl) gY += min((fl - y) * 2, 2); if (y > -1.3) gY -= (y + 1.3) * 3;
    // ---- turn, by a limited rate, sharper in a fright
    const l0 = sqrt(gX * gX + gZ * gZ) || 0.01, cap = l0 * (p > 0.3 ? 1 : 0.5); gY = gY > cap ? cap : gY < -cap ? -cap : gY; const l = 1 / sqrt(gX * gX + gY * gY + gZ * gZ), k = 1 - exp(-dt * (3.2 + 11 * p)); let nx = fx + (gX * l - fx) * k, ny = fy + (gY * l - fy) * k, nz = fz + (gZ * l - fz) * k; { const m = sqrt(nx * nx + ny * ny + nz * nz); if (m < 0.15) { nx = -fz * 0.8 + fx * 0.2; ny = fy; nz = fx * 0.8 + fz * 0.2; } else { nx /= m; ny /= m; nz /= m; } }
    const yr = (fx * nz - fz * nx) / dt; // > 0: to the right
    // ---- burst and glide: a few strokes, then the body goes stiff and it coasts
    if ((M[e] -= dt) < 0) { const on = M[e + 1] > 0.5; M[e + 1] = on ? 0 : 1; M[e] = on ? (0.15 + 0.5 * shRnd()) * (2 - 1.2 * one) : 0.3 + 0.5 * shRnd(); } if (p > 0.25) M[e + 1] = 1;
    const lag = 1 + 0.35 * clamp((dgx * fx + dgz * fz) * kg, -0.6, 1.4), vt = (one > 0.8 ? cr * pace * 0.5 + nv * 0.125 : cr * max(pace, 0.35)) * M[e + 7] * lag, top = 4.2 * (0.7 + 0.3 * sd);
    if (M[e + 1] > 0.5) { const u = max(vt * 1.35, p > 0.12 ? p * top : 0); if (u > v) v += (u - v) * (1 - exp(-dt * (5 + 9 * p))); else v += (u - v) * (1 - exp(-dt * 1.4)); } else v *= exp(-dt * (0.75 + 0.6 * (1 - one))); v = min(max(v, 0.06), top);
    const fq = M[e + 1] > 0.5 ? min(7 + 9 * v / (len / 0.3), 40) : 4; X[o + 10] += (fq - X[o + 10]) * (1 - exp(-dt * 9)); X[o + 9] = (X[o + 9] + X[o + 10] * dt) % 6283.18530718; X[o + 11] += (clamp(yr, -7, 7) - X[o + 11]) * kt;
    vx = nx * v; vy = ny * v; vz = nz * v; x += vx * dt; y += vy * dt; z += vz * dt; const bot = M[e + 6] + 0.12 + len * 0.3; if (y < bot) y = min(y + dt * 3, bot); if (y > -0.35) y = -0.35;
    X[o] = x; X[o + 1] = y; X[o + 2] = z; X[o + 3] = t; X[o + 4] = vx; X[o + 5] = vy; X[o + 6] = vz; M[e + 2] = p; sx += x; sy += y; sz += z; const q = abs(x - G.ox) + abs(y - G.oy) + abs(z - G.oz); if (q > hr) hr = q; if (p > 0.7) fr++;
  }
  G.ox = sx / n; G.oy = sy / n; G.oz = sz / n; G.hr = min(hr, 60) + 1; if (fr > n * 0.12 && d < 12 && !G.fr) { G.fr = 1; shScare = max(shScare, 1 - d / 14); } else if (fr < n * 0.03) G.fr = 0;
}
function schoolTick(dt) {
  const t = F[TIME], px = F[CX], pz = F[CZ]; shT = t; if (F[CY] > 8) return;
  for (const G of SHG) {
    const hd = hypot(G.hx - px, G.hz - pz) - G.R; if (hd > 170) { G.on = false; continue; } if (!G.on) { schoolPlace(G, t); G.new = 1; }
    const d = max(0, hypot(G.ox - px, G.oy - F[CY], G.oz - pz) - G.rad); G.acc += dt; if (!G.new && G.acc < (d < 14 ? 0 : d < 40 ? 0.03 : d < 80 ? 0.065 : 0.12)) continue;
    if (G.acc > 0) { const h = min(G.acc, 0.15); G.acc = 0; schoolStep(G, h, t, d); } G.new = 0; Q.writeBuffer(ibFish, G.i0 * 48, SFD, G.i0 * 12, G.n * 12);
  }
}
