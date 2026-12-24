// ============================================================================
// the village nobody wrote down: four houses along a lane, off the line between the grotto and the anchor field. It is
// not in PLACES, so neither the map nor the count gives it away; a trail of small lamps crosses the way there.
// A whelk's shell and a diver's helmet, a teapot, and a tavern under an upturned boat. Same frame as wrecks.js.
// ============================================================================
const SHELL = 24, VH = { shell: [-7, -9], helm: [8, 9], pot: [8, -9], keel: [-7, 9] };
const vShellR = (y, a) => { const t = clamp(y / 7.8, 0, 1), w = fract(-Math.log(1 - 0.96 * t) * 1.35 - a / TAU); return 3.4 * pow(1 - t, 0.8) * (0.86 + 0.14 * smooth(-0.5, 1.4, y)) * (0.8 + 0.26 * sqrt(max(sin(PI * w), 0))); };
const vPotR = (y) => 3.1 * sqrt(max(1 - ((max(y, 1.1) - 2.5) / 2.75) ** 2, 0)) * (y < 1.1 ? 0.93 + 0.07 * max(y, 0) / 1.1 : 1);
const vHullB = (x) => max(2.6 * pow(max(1 - pow(abs(x) / 5.2, 2.3), 0), 0.9), 0.1), vHullH = (x) => 2.3 - 1.15 * pow(abs(x) / 5.2, 3);
// lamps: x, y above the ground, z, reach. Along the lane, in the houses, and out on the trail; wgsl: VILLAGE_W
// (VLAMP is in math.js: the shaders know them too)
const vilG = (x, z) => { const c = cos(VIL[3]), s = sin(VIL[3]); return hAt(VIL[0] + c * x + s * z, VIL[2] - s * x + c * z) - VIL[1]; }; // the ground under a local point
function meshVillage() {
  const seed0 = _seed; rseed(5120); const m = new Hard(), EX = [], DE = [], FI = []; m.i = EX; const up = [0, 1, 0], Q_ = (n) => LV > 1 ? ceil(n * 0.6 / 4) * 4 : n; // (Low: fewer points round the walls)
  const glow = () => m.set(13, 0.95), disc = (p, n, r) => { glow(); m.lathe([[r, 0], [r * 0.7, 0.05 * r], [0, 0.09 * r]], p, n, 20); };
  const hoop = (p, n, r, th, mat, rn, ry = r) => { m.set(mat, rn); const [s, t] = frame3(n), P = []; for (let k = 0; k <= (LV > 1 ? 20 : 40); k++) { const a = k / (LV > 1 ? 20 : 40) * TAU; P.push(onP(p, s, t, n, cos(a) * r, sin(a) * ry, 0)); } m.tube(P, th, LV > 1 ? 6 : 9); };
  const lantern = (x, y, z, s) => m.at(x, y, z, rnd() * 3, 0, 0, s, () => { m.set(IRON, 0.4); m.lathe([[0, 0], [0.22, 0], [0.24, 0.05], [0.24, 0.05], [0.2, 0.09]], [0, 0, 0], up, 12); glow(); m.lathe([[0.1, 0.08], [0.15, 0.2], [0.13, 0.4], [0.06, 0.5]], [0, 0, 0], up, 12); m.set(IRON, 0.4); for (let k = 0; k < 5; k++) { const a = k / 5 * TAU; m.tube([[cos(a) * 0.21, 0.05, sin(a) * 0.21], [cos(a) * 0.23, 0.3, sin(a) * 0.23], [cos(a) * 0.17, 0.55, sin(a) * 0.17]], 0.014, 5); } m.lathe([[0.27, 0.53], [0.27, 0.56], [0.16, 0.68], [0.05, 0.74], [0.05, 0.8], [0, 0.82]], [0, 0, 0], up, 12); });
  // ---- the whelk: whorls wound up to a point, the mouth is the door
  m.at(...[VH.shell[0], 0, VH.shell[1]], 0, 0, 0, 1, () => {
    const door = (x, y, z) => z < 0 ? 9 : (hypot(x / 1.1, (y - 1.3) / 1.65) - 1) * 6, skin = (o, y1, inn) => (u, v) => { const a = u * TAU - PI / 2, n = v * 6 - 1.25 + u, y = clamp(n < 0 ? n * 6 : 7.8 * (1 - exp(-n / 1.35)) / 0.96, -1, y1), r = max(vShellR(y, a) - o + (inn ? 0 : 0.035 * sin(n * TAU * 5 - a * 5) * (1 - v)), 0), x = cos(a) * r, z = sin(a) * r; return [x, y, z, fract(n - a / TAU), y, door(x, y, z)]; };
    m.set(SHELL, 0.2); plateOf(m, LV > 1 ? 48 : LV ? 72 : 112, LV > 1 ? 72 : LV ? 96 : 168, skin(0, 7.79), 1); // (its rows wind up with the whorls, so the seam between them stays sharp)
    m.i = DE; m.set(SHELL, 0.8); plateOf(m, Q_(56), Q_(48), skin(0.4, 4.4, 1)); plateOf(m, 40, 4, (u, v) => { const a = u * TAU, q = v * (vShellR(4.38, a) - 0.2); return [cos(a) * q, 4.38, sin(a) * q, 0.5, q]; }); m.i = EX;
    m.set(SHELL, 0.8); const P = []; for (let k = 0; k <= 44; k++) { const w = k / 44 * TAU, x = cos(w) * 1.14, y = 1.3 + sin(w) * 1.7; let z = 3; for (let q = 0; q < 6; q++) z = sqrt(max(vShellR(y, atan2(z, x)) ** 2 - x * x, 1)); P.push([x, y, z - 0.12]); } m.tube(P, (t) => 0.27 + 0.05 * sin(t * TAU * 9), 10);
    for (const [a, y, r] of [[0.75, 3.6, 0.42], [2.5, 3.9, 0.38], [1.7, 5.3, 0.3], [-0.5, 3.2, 0.4], [3.9, 3.1, 0.4]]) { const n = nrm3([cos(a), 0.32, sin(a)]), R = vShellR(y, a) + 0.03, p = [cos(a) * R, y, sin(a) * R]; disc(p, n, r); hoop(p, n, r, 0.07, BRASS, 0.5); m.set(BRASS, 0.5); const [s, t] = frame3(n); for (const e of [s, t]) m.tube([-1, 0, 1].map((q) => onP(p, e, t, n, q * r, 0, 0.1 * r + 0.01)), 0.022, 5); }
    m.i = DE; m.set(ROPE); m.tube([[0, 4.38, 0], [0, 3.6, 0]], 0.02, 5); lantern(0, 2.85, 0, 1); m.set(DECK); m.lathe([[0.75, 0.86], [0.75, 0.94], [0.75, 0.94], [0, 0.94]], [-0.9, 0, -1.1], up, 20); m.set(DECK); m.lathe([[0.3, 0], [0.09, 0.2], [0.09, 0.86]], [-0.9, 0, -1.1], up, 12);
    for (const [x, z] of [[-1.9, -0.4], [0.2, -1.8]]) { m.set(OCHRE); m.lathe([[0.27, 0], [0.3, 0.25], [0.27, 0.5], [0.27, 0.5], [0, 0.5]], [x, 0, z], up, 12); }
    for (let k = 0; k < 3; k++) { m.set(23, 0.1); m.lathe([[0.04, 0], [0.09, 0.05], [0.1, 0.13], [0.09, 0.13], [0.03, 0.04], [0, 0.04]], [-1.2 + k * 0.3, 0.94, -1.1 + 0.2 * (k % 2)], up, 12); }
  });
  // ---- the helmet: tinned copper gone green, front window swung open
  m.at(VH.helm[0], 0, VH.helm[1], 0, 0, 0, 1, () => {
    const C = 3.2, R = 3, hole = (x, y, z) => z > 0 ? 9 : (hypot(x, y - 2.75) - 1.2) * 6, ball = (r) => (u, v) => { const a = u * TAU + PI / 2, e = mix(-0.83, PI / 2, v), x = cos(e) * cos(a) * r, y = C + sin(e) * r, z = cos(e) * sin(a) * r; return [x, y, z, a * r, e * r, hole(x, y, z)]; };
    m.set(BRASS, 0.35); plateOf(m, Q_(84), Q_(48), ball(R), 1); m.i = DE; m.set(BRASS, 0.6); plateOf(m, Q_(56), Q_(30), ball(R - 0.32)); plateOf(m, 40, 4, (u, v) => { const a = u * TAU; return [cos(a) * 1.95, v * 2.1 - 1, sin(a) * 1.95, a * 2, v * 2]; }); m.i = EX;
    // the collar stands open under the window, so the way in runs down to the sand
    m.set(BRASS, 0.4); plateOf(m, Q_(84), 14, (u, v) => { const a = u * TAU + PI / 2, q = v * 4, i = min(floor(q), 3), K = [[3.75, -1], [3.7, 0.3], [3.25, 0.75], [2.3, 0.95], [1.95, 0.9]], r = mix(K[i][0], K[i + 1][0], q - i), y = mix(K[i][1], K[i + 1][1], q - i) - 0.12 * cos(a * 2); return [cos(a) * r, y, sin(a) * r, a * 3, v * 3]; }, 1);
    m.set(BRASS, 0.7); m.lathe([[2.12, 0.72], [2.5, 0.8], [2.55, 1.02], [2.4, 1.16], [2, 1.16]], [0, 0, 0], up, 44); for (let k = 0; k < 12; k++) { const a = (k + 0.5) / 12 * TAU; m.set(BRASS, rnd()); m.lathe([[0.14, 0], [0.14, 0.12], [0.14, 0.12], [0.07, 0.15], [0.06, 0.26], [0, 0.27]], [cos(a) * 3.0, 0.72 - 0.12 * cos(a * 2), sin(a) * 3.0], up, 6); }
    const zf = -sqrt(R * R - 0.45 * 0.45 - 1.25 * 1.25); hoop([0, 2.75, zf - 0.02], [0, 0.12, -1], 1.24, 0.17, BRASS, 0.8); m.at(1.42, 2.75, zf - 1.15, 1.2, 0, 0, 1, () => { hoop([0, 0, 0], [0, 0, 1], 1.18, 0.13, BRASS, 0.8); m.set(GLASS); m.lathe([[1.14, 0], [0, 0.06]], [0, 0, 0], [0, 0, 1], 28); m.lathe([[1.14, 0], [0, 0.06]], [0, 0, 0], [0, 0, -1], 28); });
    for (const [n, r] of [[[1, 0.06, -0.1], 0.85], [[-1, 0.06, -0.1], 0.85], [[0, 0.8, -0.6], 0.62]]) { const N = nrm3(n), p = [N[0] * R * 0.965, C + N[1] * R * 0.965, N[2] * R * 0.965], [s, t] = frame3(N); m.set(BRASS, 0.8); m.lathe([[r + 0.14, -0.15], [r + 0.14, 0.12], [r + 0.05, 0.2], [r, 0.12]], p, N, 28); disc(onP(p, s, t, N, 0, 0, 0.04), N, r); for (const q of [-0.33, 0, 0.33]) for (const [e, f] of [[s, t], [t, s]]) { const w = sqrt(1 - q * q) * r; m.set(BRASS, 0.8); m.tube([-1, 0, 1].map((k) => onP(p, e, f, N, k * w, q * r, 0.2 + 0.1 * (1 - k * k))), 0.03, 6); } }
    // air pipe from the back of the crown, its hose lost in the sand
    m.set(BRASS, 0.6); m.lathe([[0.42, -0.2], [0.42, 0.15], [0.3, 0.2], [0.3, 0.55]], [0, C + 1.5, 2.55], nrm3([0, 0.4, 1]), 16); m.set(ROPE, 0.2); m.tube([[0, C + 1.7, 3], [0.1, C + 1.75, 3.9], [0.4, 2.6, 4.8], [0.9, 0.7, 5.3], [2.2, 0.24, 6], [4.4, 0.2, 5.4], [6, 0.12, 6.6], [6.6, -0.4, 7.4]], 0.17, 9);
    m.i = DE; m.set(ROPE); m.tube([[0, 5.9, 0], [0, 4.8, 0]], 0.02, 5); lantern(0, 4.05, 0, 1); m.set(FINE, 0.5); m.box(-1.15, 0.45, 0.85, 1.15, 0.55, 1.5); for (const x of [-1, 1]) m.box(x - 0.06, -0.3, 1.2, x + 0.06, 0.45, 1.4); m.set(CLOTH, 0.88); m.box(-1.1, 0.55, 0.88, 1.1, 0.72, 1.47, 0.05); m.set(CLOTH, 0.1); m.box(-1.05, 0.7, 0.95, -0.55, 0.86, 1.42, 0.06);
  });
  // ---- the teapot: blue and white ware, chimney smoke no longer included
  m.at(VH.pot[0], 0, VH.pot[1], 0, 0, 0, 1, () => {
    const T = 0.21, uv = (a, y) => [a * 0.15, 0.03 + clamp(y, 0, 4.9) * 0.067], door = (x, y, z) => z < 0 ? 9 : (y > 1.6 ? hypot(x, y - 1.6) - 1.12 : abs(x) - 1.12) * 6, body = (o, y1) => (u, v) => { const a = u * TAU - PI / 2, y = mix(-1, y1, v), r = vPotR(y) - o, x = cos(a) * r, z = sin(a) * r; return [x, y, z, ...uv(a, y), door(x, y, z)]; };
    m.set(23, T); plateOf(m, Q_(96), Q_(60), body(0, 4.6), 1); m.i = DE; plateOf(m, Q_(56), Q_(30), body(0.36, 4.5)); m.set(23, T); m.lathe([[0, 4.5], [2, 4.5]], [0, 0, 0], up, 26); m.i = EX;
    m.set(23, 0.1); const DP_ = []; for (let k = 0; k <= 30; k++) { const t = k / 30, x = t < 0.25 || t > 0.75 ? (t < 0.5 ? -1.16 : 1.16) : -cos((t - 0.25) * TAU) * 1.16, y = t < 0.25 ? mix(-0.6, 1.6, t * 4) : t > 0.75 ? mix(1.6, -0.6, (t - 0.75) * 4) : 1.6 + sin((t - 0.25) * TAU) * 1.16; DP_.push([x, y, sqrt(max(vPotR(y) ** 2 - x * x, 1)) - 0.08]); } m.tube(DP_, 0.17, 9);
    const L = [[2.06, 4.5], [2.22, 4.55], [2.22, 4.68], [1.9, 4.8], [1.5, 5.15], [0.9, 5.42], [0.3, 5.52], [0.22, 5.64], [0.42, 5.78], [0.48, 5.98], [0.34, 6.18], [0, 6.24]]; plateOf(m, Q_(48), 33, (u, v) => { const a = -u * TAU, q = v * 11, i = min(floor(q), 10), r = mix(L[i][0], L[i + 1][0], q - i), y = mix(L[i][1], L[i + 1][1], q - i); return [cos(a) * r, y, sin(a) * r, a * 0.15, 0.05 + v * 0.32]; });
    const pipe = (P, r, n = 26) => { const c = (t, k) => { const q = clamp(t * (P.length - 1), 0, P.length - 1.001), i = floor(q), f = q - i, g = (j) => P[clamp(j, 0, P.length - 1)][k]; return 0.5 * (2 * g(i) + (g(i + 1) - g(i - 1)) * f + (2 * g(i - 1) - 5 * g(i) + 4 * g(i + 1) - g(i + 2)) * f * f + (3 * g(i) - g(i - 1) - 3 * g(i + 1) + g(i + 2)) * f * f * f); }; m.tube(Array.from({ length: n + 1 }, (_, j) => [0, 1, 2].map((k) => c(j / n, k))), r, 16); };
    m.set(23, 0.6); pipe([[2.4, 1.6, 0], [3.7, 2, 0], [4.5, 3.2, 0], [5.1, 4.5, 0], [5.6, 4.75, 0]], (t) => 0.85 - 0.5 * t); hoop([5.6, 4.75, 0], nrm3([1, 0.5, 0]), 0.36, 0.06, 23, 0.1); pipe([[-2.5, 3.9, 0], [-4.1, 4.3, 0], [-4.9, 3.2, 0], [-4.3, 1.9, 0], [-2.8, 1.4, 0]], (t) => 0.27 + 0.06 * abs(t * 2 - 1));
    for (const [a, y, r] of [[0.85, 2.9, 0.5], [2.3, 2.9, 0.5], [-0.8, 2.8, 0.5], [3.95, 2.8, 0.5]]) { const n = [cos(a), 0, sin(a)], R = vPotR(y) + 0.02, p = [n[0] * R, y, n[2] * R]; disc(p, n, r); hoop(p, n, r, 0.08, FINE, 0.5); m.set(FINE, 0.5); const [s, t] = frame3(n); for (const [e, f] of [[s, t], [t, s]]) m.tube([-1, 1].map((q) => onP(p, e, f, n, q * r, 0, 0.08)), 0.03, 5); }
    m.i = DE; m.set(ROPE); m.tube([[0, 4.5, 0], [0, 4.2, 0]], 0.02, 5); lantern(0, 3.5, 0, 1); m.set(FINE, 0.4); for (let j = 0; j < 3; j++) m.box(-1.5, 0.7 + j * 0.75, -2.45, 1.5, 0.76 + j * 0.75, -2.05); for (let j = 0; j < 3; j++) for (let k = 0; k < 7; k++) if (rnd() < 0.75) { const h = rr(0.16, 0.34); m.set(rnd() < 0.5 ? GLASS : 23, rnd() * 0.45); m.lathe([[0.08, 0], [0.1, 0.03], [0.09, h * 0.6], [0.04, h * 0.8], [0.045, h], [0, h]], [-1.3 + k * 0.43, 0.76 + j * 0.75, -2.25], up, 10); }
  });
  // ---- the Upturned Keel: a ship's boat, bottom up on a ring of stones
  m.at(VH.keel[0], 0, VH.keel[1], 0, 0, 0, 1, () => {
    const NS = 26, NK = 8, H = 2.2, at = (x, k, o) => { const a = PI * k, b = vHullB(x) - o, s = pow(sin(a), 0.85); return [x, H + (vHullH(x) - o) * s, cos(a) * b]; };
    for (let j = 0; j < NK * 2; j++) for (let i = 0; i < NS; i++) { const x0 = mix(-5.18, 5.18, i / NS), x1 = mix(-5.18, 5.18, (i + 1) / NS), port = j < NK, a = j / (NK * 2), b = (j + 1) / (NK * 2), o0 = port ? -0.045 : 0, o1 = port ? 0 : -0.045, gone = j === 11 && i > 6 && i < 11 || j === 3 && i > 17 && i < 21; if (gone) continue;
      m.set((j === 0 || j === NK * 2 - 1) ? OCHRE : OAK, ihash(j, i >> 3, 4)); const e = 0.012; m.quad(at(x0, a + (port ? 0 : e), o0), at(x1, a + (port ? 0 : e), o0), at(x1, b, o1), at(x0, b, o1), 0, x0 + j * 3); m.i = DE; m.set(DECK, ihash(j, i >> 3, 5)); m.quad(at(x1, a, 0.09), at(x0, a, 0.09), at(x0, b, 0.09), at(x1, b, 0.09), 0, x0 + j * 5); m.i = EX; }
    m.set(OAK, 0.7); m.beam(Array.from({ length: 15 }, (_, k) => { const x = mix(-5.3, 5.3, k / 14); return [x, H + vHullH(x) + 0.12, 0]; }), 0.16, 0.34); for (const s of [-1, 1]) { m.set(OCHRE, 0.8); m.beam(Array.from({ length: 19 }, (_, k) => { const x = mix(-5.15, 5.15, k / 18); return [x, H + 0.02, s * (vHullB(x) + 0.04)]; }), 0.13, 0.2); }
    m.i = DE; for (let k = 1; k < 10; k++) { const x = -5 + k; m.set(OAK); m.beam(Array.from({ length: 13 }, (_, q) => at(x, q / 12, 0.16)), 0.09, 0.09, [1, 0, 0]); } m.i = EX;
    // dry stone wall, a gap for the door
    for (const s of [-1, 1]) for (let c = 0; c < 8; c++) { const y = -1 + c * 0.4; let x = -4.7 + rr(-0.1, 0.1) + (c & 1) * 0.25; while (x < 4.45) { const w = rr(0.45, 0.85), mx = x + w / 2, z = s * (vHullB(mx) * 0.93 - 0.12), dz = s * (vHullB(mx + 0.2) - vHullB(mx - 0.2)) * 0.93 / 0.4; if (!(s < 0 && mx + w / 2 > -1.15 && mx - w / 2 < 1.15)) { m.set(MARBLE, rnd()); m.at(mx, y + 0.2, z, -atan2(dz, 1), rr(-0.03, 0.03), rr(-0.04, 0.04), 1, () => m.box(-w / 2, -0.2, -0.23, w / 2, 0.2, 0.23, 0.05)); } x += w + 0.015; } }
    m.set(OAK, 0.3); for (const x of [-1.16, 1.16]) m.box(x - 0.13, -0.8, -2.68, x + 0.13, 2.15, -2.3); m.box(-1.45, 2.06, -2.72, 1.45, 2.26, -2.28);
    // sign on its bracket: the boat itself, cut from a plank
    m.set(IRON); m.tube([[1.9, 2.5, -2.5], [1.9, 2.75, -3.7]], 0.035, 6); m.set(OCHRE, 0.9); m.at(1.9, 2.3, -3.2, PI / 2, 0, 0, 1, () => { m.box(-0.55, -0.32, -0.03, 0.55, 0.22, 0.03); m.set(GILT, 0.4); for (const z of [-0.045, 0.045]) { const P = []; for (let k = 0; k <= 10; k++) { const a = PI * k / 10; P.push([cos(a) * 0.4, -0.18 + sin(a) * 0.26, z]); } m.tube([...P, P[0]], 0.025, 6); } }); m.set(IRON); for (const z of [-2.8, -3.6]) m.tube([[1.9, 2.7, z], [1.9, 2.5, z]], 0.012, 4);
    for (const x of [-2.9, 3.4]) { const p = [x, H + 0.95, 0], q = -(vHullB(x) * cos(Math.asin(clamp(pow(0.95 / vHullH(x), 1 / 0.85), 0, 1)))) - 0.13, n = nrm3([0, 0.45, -1]); p[2] = q; disc(p, n, 0.36); hoop(p, n, 0.36, 0.06, BRASS, 0.5); }
    m.i = DE; const barrel = (x, z, h = 1.05, r = 0.36) => { m.set(DECK, rnd()); m.lathe([[r, -0.2], [r * 1.18, h / 2], [r, h], [r, h], [0, h]], [x, 0, z], up, 16); m.set(IRON); for (const q of [0.22, 0.78]) hoop([x, h * q, z], up, r * 1.13, 0.022, IRON, 0.5); };
    for (const z of [-1, 0.95]) barrel(2.7, z); m.set(FINE, 0.6); for (const x of [2.44, 2.7, 2.96]) m.beam([[x, 1.09, -1.6], [x, 1.09, 1.6]], 0.25, 0.07); barrel(4, 0.5, 1.1, 0.4); barrel(3.9, -0.5, 0.9, 0.34);
    barrel(-2.8, 0.2, 0.95, 0.42); for (const [x, z] of [[-3.7, 0.8], [-2, 0.9], [-2.7, -1], [1.7, 0.5], [1.7, -0.7]]) barrel(x, z, 0.5, 0.24);
    m.set(ROPE); m.tube([[0, 4.15, 0], [0, 3.4, 0]], 0.02, 5); lantern(0, 2.68, 0, 1.05); for (const [x, y, z] of [[2.7, 1.13, 1.2], [2.6, 1.13, 0.8], [-2.9, 0.95, 0.05], [-2.6, 0.95, 0.35]]) { m.set(22, 0.8); m.lathe([[0.075, 0], [0.085, 0.16], [0.075, 0.16], [0.06, 0.02], [0, 0.02]], [x, y, z], up, 12); }
    // the guest book, open on the counter
    for (const s of [-1, 1]) { m.set(CLOTH, 0.3); m.at(2.7, 1.135, -0.1 + s * 0.2, 0, 0, -s * 0.07, 1, () => { m.box(-0.27, 0, -0.2, 0.27, 0.02, 0.2, 0.004); m.set(CLOTH, 0.05); m.box(-0.25, 0.02, -0.185, 0.25, 0.055, 0.185, 0.008); }); }
  });
  // ---- the lane: flat stones, lamps, a signpost, washing on a line, small gardens
  m.i = EX;
  for (let x = -21; x < 17; x += rr(0.75, 1.05)) for (const s of [-1, 0, 1]) { const z = s * 0.95 + 0.7 * sin(x * 0.21) + rr(-0.15, 0.15), X = x + rr(-0.2, 0.2), r = rr(0.26, 0.42); if (rnd() < 0.14) continue; m.set(MARBLE, rnd()); const N = 7, y = vilG(X, z), a0 = rnd() * 6, q = Array.from({ length: N }, (_, k) => { const a = a0 - k / N * TAU, e = r * rr(0.82, 1.1); return [cos(a) * e, sin(a) * e]; }); const c = m.v(X, y + 0.075, z, 0, 1, 0, X, z), R = q.map(([a, b]) => m.v(X + a * 0.86, y + 0.065, z + b * 0.86, a * 0.4, 1, b * 0.4, X + a, z + b)), B = q.map(([a, b]) => m.v(X + a, y - 0.06, z + b, a, 0.25, b, X + a, z + b)); for (let k = 0; k < N; k++) { const e = (k + 1) % N; m.i.push(c, R[k], R[e], R[k], B[k], B[e], R[k], B[e], R[e]); } }
  for (const [x, , z] of VLAMP.slice(0, 4)) { const y = vilG(x, z); m.set(IRON, 0.5); m.lathe([[0.2, -0.3], [0.2, 0.12], [0.09, 0.3], [0.06, 1.2], [0.055, 1.9], [0.12, 1.98]], [x, y, z], up, 10); lantern(x, y + 1.98, z, 1.05); }
  for (const [x, , z] of VLAMP.slice(8)) { const y = vilG(x, z); m.set(OAK); m.beam([[x, y - 0.4, z], [x + 0.05, y + 0.52, z + 0.03]], 0.12, 0.12, [1, 0, 0]); lantern(x + 0.05, y + 0.52, z + 0.03, 0.72); }
  { const x = -19, z = 2.6, y = vilG(x, z); m.set(OAK, 0.5); m.beam([[x, y - 0.5, z], [x + 0.06, y + 2.5, z]], 0.16, 0.16, [1, 0, 0]); [[2.2, 0.3, 1], [1.85, -0.5, -1], [1.5, 0.1, 1]].forEach(([h, a, s], k) => { m.set(k & 1 ? OCHRE : DECK, rnd()); m.at(x + 0.05, y + h, z - 0.1, PI / 2 + a, 0.04 * s, 0, 1, () => m.beam([[-0.2, 0, 0], [0.95 * s, 0, 0]], 0.04, 0.24, up, 0.01)); }); }
  { const y = 3.3, a = [-3.6, 3.3, -8.4], b = [3.5, 3.5, -8.4]; m.set(ROPE); m.rope(a, b, 0.5, 0.025, 16, 5); for (const [t, w, h, c] of [[0.2, 0.7, 0.9, 0.55], [0.36, 0.5, 0.6, 0.98], [0.5, 0.9, 1.2, 0.1], [0.66, 0.4, 0.8, 0.7], [0.8, 0.7, 0.7, 0.4]]) { const X = mix(a[0], b[0], t), Y = mix(a[1], b[1], t) - 0.5 * 4 * t * (1 - t); m.set(CANVAS, c); plateOf(m, 8, 8, (u, v) => { const x = X + (u - 0.5) * w; return [x, Y - v * h, a[2] + 0.12 * sin(u * 7 + c * 9) * v + 0.1 * v * sin(c * 20), u * w, v * h]; }); } }
  const all = [...EX], garden = [[-11.6, -7.2], [-3.2, -6], [4.2, -6], [12.5, -5.6], [12.6, 6.2], [3.6, 6.4], [-12.6, 6.8], [-1.4, 6.6]]; for (const [x, z] of garden) { const y = vilG(x, z); for (let k = 0; k < 9; k++) { const a = k / 9 * TAU, r = 0.95 + rr(-0.06, 0.06), p = [x + cos(a) * r, y + 0.04, z + sin(a) * r]; m.set(MARBLE, rnd()); bone(m, (t) => [p[0] + (t - 0.5) * 0.24, p[1], p[2]], () => 0.17, 0.8, 5, 7, k + x, 0, 0.5, 2); } for (let k = 0; k < 7; k++) { const a = rnd() * TAU, r = 0.7 * sqrt(rnd()); growSpot(m, [x + cos(a) * r, vilG(x + cos(a) * r, z + sin(a) * r), z + sin(a) * r], up, 1, DE, FI); } m.i = EX; }
  for (const [x, z, r] of [[-7, -12.4, 1.6], [11.5, 9.6, 1.5], [4.6, -10.6, 1.5], [-12.3, 9.4, 1.5]]) growDrift(m, [x, vilG(x, z) - 0.02, z, r * 1.3, 0.4, r, 0, 0]);
  growOver(m, all, DE, FI, 1100, (x, y, z) => y > 0.4, () => 0.5); _seed = seed0; return { m, parts: [EX, DE, FI], in: LV > 1 ? 12 : 26 };
}
const W_VILLAGE = /*wgsl*/`
fn door2(p: vec2f, w: f32, y: f32) -> f32 { if (p.y > y) { return length(p - vec2f(0., y)) - w; } return abs(p.x) - w; }
fn whelk(p: vec3f) -> f32 {
  let t = clamp(p.y / 7.8, 0., 1.); let n = -log(1. - .96 * t) * 1.35; let w = fract(n - atan2(p.z, p.x) / 6.2831853);
  let r = 3.4 * pow(1. - t, .8) * (.86 + .14 * smoothstep(-.5, 1.4, p.y)) * (.8 + .26 * sqrt(max(sin(3.14159 * w), 0.)));
  let d = max((length(p.xz) - r) * .65, p.y - 7.8); let q = max(max(d, -max(d + .26, p.y - 4.4)), -max(length(vec2f(p.x, (p.y - 1.3) * .67)) - 1.1, -p.z)); return q;
}
fn helm(p: vec3f) -> f32 {
  let s = length(p - vec3f(0., 3.2, 0.)) - 3.; var d = max(abs(s + .17) - .17, .85 - p.y); let l = length(p.xz);
  let k = mix(3.75, 2.1, sat((p.y - .3) / .65)); d = min(d, max(abs(l - k + .2) - .22, abs(p.y - .1) - 1.05)); d = max(d, -max(l - 1.95, abs(p.y - .5) - 1.));
  d = max(d, -max(length(p.xy - vec2f(0., 2.75)) - 1.2, p.z)); d = min(d, max(length((p - vec3f(1.42, 2.75, -3.88)).xy * vec2f(1.8, 1.)) - 1.2, abs(p.z + 3.88 + (p.x - 1.42) * 2.3) * .4 - .06)); return d;
}
fn pot(p: vec3f) -> f32 {
  let b = max(sdEll(p - vec3f(0., 2.5, 0.), vec3f(3.1, 2.75, 3.1)), p.y - 4.6); let f = max(length(p.xz) - 2.72, p.y - 1.1); let o = min(b, f); let i = min(max(sdEll(p - vec3f(0., 2.5, 0.), vec3f(2.74, 2.4, 2.74)), p.y - 4.4), max(length(p.xz) - 2.36, p.y - 1.1));
  var d = max(max(o, -i), -max(door2(p.xy, 1.12, 1.6), -p.z)); d = min(d, sdEll(p - vec3f(0., 4.6, 0.), vec3f(2.1, .95, 2.1)) + max(4.5 - p.y, 0.)); d = min(d, length(p - vec3f(0., 5.9, 0.)) - .42);
  d = min(d, max(min(sdCapsule(p, vec3f(3.1, 1.8, 0.), vec3f(4.5, 3.2, 0.), .6), sdCapsule(p, vec3f(4.5, 3.2, 0.), vec3f(5.5, 4.7, 0.), .42)), -i));
  d = min(d, min(sdCapsule(p, vec3f(-2.6, 3.9, 0.), vec3f(-4.3, 4.1, 0.), .28), min(sdCapsule(p, vec3f(-4.3, 4.1, 0.), vec3f(-4.6, 2.5, 0.), .28), sdCapsule(p, vec3f(-4.6, 2.5, 0.), vec3f(-2.9, 1.4, 0.), .28)))); return d;
}
fn keel(p: vec3f) -> f32 {
  let x = min(abs(p.x) / 5.2, 1.); let b = max(2.6 * pow(max(1. - pow(x, 2.3), 0.), .9), .1); let h = 2.3 - 1.15 * x * x * x; let y = p.y - 2.2; let ex = abs(p.x) - 5.2;
  let e = (length(vec2f(p.z / b, max(y, 0.) / h)) - 1.) * min(b, 2.) * .8; var d = max(max(e, -(e + .3)), max(-y, ex)); d = min(d, max(length(vec2f(p.z, p.y - h - 2.32)) - .16, ex));
  var w = max(max(abs(abs(p.z) - b * .93 + .12) - .25, p.y - 2.3), ex); w = max(w, -max(abs(p.x) - 1.08, max(p.y - 2.05, p.z))); d = min(d, w);
  d = min(d, sdBox(p - vec3f(2.7, .5, 0.), vec3f(.36, .6, 1.6))); d = min(d, sdCyl(p - vec3f(4., .4, 0.), .6, .7)); return min(d, sdCyl(p - vec3f(-2.8, .4, .2), .42, .55));
}
fn SDF(q: vec3f) -> f32 {
  var d = whelk(q - vec3f(-7., 0., -9.)); d = min(d, helm(q - vec3f(8., 0., 9.))); d = min(d, pot(q - vec3f(8., 0., -9.))); d = min(d, keel(q - vec3f(-7., 0., 9.)));
  for (var i = 0; i < 4; i++) { let l = array<vec2f, 4>(vec2f(-15., -2.4), vec2f(-2., 2.4), vec2f(2.6, -2.4), vec2f(15., 2.4))[i]; d = min(d, sdCapsule(q, vec3f(l.x, 0., l.y), vec3f(l.x, 2.7, l.y), .14)); }
  return d;
}
fn MAT(q: vec3f) -> bool { return false; }`;
// ---- finding it: a line on the screen the first time, the lamps' glow, and the book in the tavern
const VGE = { on: 0, read: 0, lit: 0, book: null };
const R_BOOK = { reel: 1, label: 'Read the guest book', use() { sfx |= 16; const f = !VGE.read; VGE.read = 1; card('The Upturned Keel', 'Guest book, open on the counter', nRel < 7
  ? 'Whelk House, the sisters. Copper House, the diver, who never found the way back up and stopped minding. The Teapot, by order of the cook. Newcomers may pick any lamp and call it theirs.'
  : 'Twenty-eight came down with the Merrow. Not all of us cared to wait in the dark, so we built. If you are carrying our pages home, thank you. Tell the captain we kept her a room.', 13); if (f) gameSave(); } };
const vilL = (x, y, z) => bodyW(BODIES[MONS.length], x, y, z);
const vilUse = () => { if (!VGE.on) return null; const b = VGE.book ||= vilL(VH.keel[0] + 2.7, 1.2, VH.keel[1] - 0.1), x = b[0] - F[CX], y = b[1] - F[CY], z = b[2] - F[CZ], d = x * x + y * y + z * z, c = cos(F[PIT]); return d < 6 && x * c * sin(F[YAW]) + y * sin(F[PIT]) - z * c * cos(F[YAW]) > 0.4 * sqrt(d) ? R_BOOK : null; };
function vilTick() {
  const d = hypot(F[CX] - VIL[0], F[CZ] - VIL[2]), busy = DP.k >= 0 || FIN.t >= 0;
  if (d < 110 && !busy && F[CVK] < 0.05) { if (!VGE.lit || litN !== VLAMP.length) { VLAMP.forEach((l, i) => { const p = vilL(l[0], (i < 4 || i > 7 ? vilG(l[0], l[2]) : 0) + l[1], l[2]), k = i < 4 ? 1 : i < 8 ? 0.7 : 0.8; light(i, p[0], p[1], p[2], 1.3 * k, 0.8 * k, 0.36 * k, i < 8 ? 0.07 : 0.05); }); lights(VLAMP.length); VGE.lit = 1; } } else if (VGE.lit) { VGE.lit = 0; if (!busy) lights(0); }
  if (!VGE.on && d < 24 && F[CY] - VIL[1] < 16 && F[CVK] < 0.05 && !(toastT > 0)) { VGE.on = 1; sfx |= 2; toast('Keelhaven', 'A village on no chart'); gameSave(); }
}
