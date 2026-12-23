// ============================================================================
// the visible models of the wrecks and ruins (monuments.js): what the galleon is to ship.js. Each builder fills a Hard
// mesh (galleon.js) in the body's local metres (x forward, y up from the ground) and returns three index lists: the
// shape itself, what only shows from closer by, and the fine growth. Collision keeps the distance function.
// Materials on top of galleon.js and growth.js: 17 plated steel, 18 aircraft skin, 19 bone, 20 weathered stone,
// 21 concretion (iron rusted into thick lumps)
// ============================================================================
const STEEL = 17, ALU = 18, BONE = 19, MARBLE = 20, RUST = 21;
// a smooth surface from f(u, v) -> [x, y, z, texture u, texture v, how whole it is], u and v 0..1. whole < 0 is torn away with a ragged edge
// (metres to the tear). flip: turn it inside out
function plateOf(m, nu, nv, f, flip = 0) {
  const P = [], id = [], e = 1e-3, sg = flip ? -1 : 1;
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
    const u = i / nu, v = j / nv, p = f(u, v), a = f(max(u - e, 0), v), b = f(min(u + e, 1), v), c = f(u, max(v - e, 0)), d = f(u, min(v + e, 1)); let n = crs3([b[0] - a[0], b[1] - a[1], b[2] - a[2]], [d[0] - c[0], d[1] - c[1], d[2] - c[2]]);
    if (hypot(...n) < 1e-11) { const w = v < 0.5 ? 0.02 : 0.98, g = u < 0.5 ? max(u, 0.02) : min(u, 0.98), q = f(g, w), r = f(g + e, w), s = f(g, w + e); n = crs3([r[0] - q[0], r[1] - q[1], r[2] - q[2]], [s[0] - q[0], s[1] - q[1], s[2] - q[2]]); }
    const k = m.v(p[0], p[1], p[2], n[0] * sg, n[1] * sg, n[2] * sg, p[3] ?? 0, p[4] ?? 0), w = p[5] ?? 9; if (w < 1.4) m.b[k * 8 + 6] = clamp(round(64 + 45 * w), 1, 127); id.push(k); P.push(w);
  }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i, b = a + nu + 1; if (max(P[a], P[a + 1], P[b], P[b + 1]) < -0.35) continue; if (flip) m.i.push(id[a], id[b], id[b + 1], id[a], id[b + 1], id[a + 1]); else m.i.push(id[a], id[a + 1], id[b + 1], id[a], id[b + 1], id[b]); }
}
// rust that has run and set like candle wax, hanging from p
function rusticle(m, p, L, r) { m.set(RUST); const a = rr(-0.1, 0.1), b = rr(-0.1, 0.1), k = rnd() * 9; m.tube([0, 0.3, 0.6, 1].map((t) => [p[0] + a * t * L, p[1] - t * L + 0.02, p[2] + b * t * L]), (t) => r * (1 - 0.75 * t) * (0.85 + 0.3 * sin(t * 9 + k)) + 0.002, 5); }
// a handrail: posts and two wires or bars along pts; some posts gone, some leaning
function rail(m, pts, h, up, gone = 0.15, r = 0.018) {
  const T = [], M = []; for (const p of pts) { const lx = rr(-0.07, 0.07), lz = rr(-0.07, 0.07), t = [p[0] + up[0] * h + lx, p[1] + up[1] * h, p[2] + up[2] * h + lz]; T.push(t); M.push(mix3(p, t, 0.52)); if (rnd() > gone) m.tube([p, t], r, 5); }
  for (const L of [T, M]) for (let k = 0; k < L.length - 1; k++) if (rnd() > gone) m.tube([L[k], mix3(L[k], L[k + 1], 0.5).map((v, i) => v - up[i] * rr(0, 0.05)), L[k + 1]], r * 0.8, 5); else if (rnd() < 0.5) m.tube([L[k], onP(mix3(L[k], L[k + 1], 0.4), up, up, up, 0, 0, -h * rr(0.2, 0.5))], r * 0.8, 5);
}
// growth over the lists of a finished model, and the usual share of it at each quality level. ok as in overMesh
const GAMT = HIQ ? 1 : [1, 0.34, 0.12][LV];
function growOver(m, list, big, fine, count, ok, light) { overMesh(m, [...list], round(count * GAMT), ok, (p, n) => { const c = sstep(0.42, 0.6, fbm(p[0] * 0.45, p[1] * 0.45, p[2] * 0.45 + 9, 2)), l = light ? light(p, n) : 1; if (rnd() < (0.15 + 0.85 * c) * l) growSpot(m, p, n, l, big, fine); }); }

// ---- the submarine: 60 m, lying over on her side against the sand, torn open to port. Hull frame: x forward, y up her
// own mast, z to port; SUBM takes it to the body's frame (monuments.js W: the same roll)
const SUBR = 0.38, SUBM = [1, 0, 0, 0, cos(SUBR), sin(SUBR), 0, -sin(SUBR), cos(SUBR), 0, 1.6, 0];
const subR = (x) => { const t = clamp(x / 30, -1, 1); return 3.3 * sqrt(max(1 - pow(abs(t), 3), 0)) * (1 - 0.15 * max(-t, 0)); };
const subDeck = (x) => 3.72 - 2.2 * pow(max(-x, 0) / 27, 2) - 0.1 * pow(max(x, 0) / 27, 2), subHalf = (x) => 1.15 * (1 - pow(clamp(abs(x) / 28.6, 0, 1), 3));
const subTear = (x, y, z) => { const p = [x + 8, y - 1.5, z - 2.6], a = hypot(p[0] / 4, p[1] / 2, p[2] / 2), b = hypot(p[0] / 16, p[1] / 4, p[2] / 4); return a * (a - 1) / max(b, 1e-5) + 0.42 * sin(x * 1.7 + 0.6) * cos(y * 2.1) + 0.24 * sin(x * 3.9 + y * 2.7); }; // < 0 inside the hole
const SUBB = [-13, 3, 14]; // bulkheads
function meshSub() {
  const seed0 = _seed; rseed(5101); const m = new Hard(), EX = [], DE = [], FI = []; m.i = EX; m.M = SUBM;
  const up = [0, 1, 0], skinS = (x, a, o = 0) => { const r = subR(x) + o; return [x, sin(a) * r, cos(a) * r]; }; // a from port (+z) over the top
  // pressure hull: outer skin with the tear, then the inner skin
  m.set(STEEL, 0.4); plateOf(m, 150, 56, (u, v) => { const s = u * 2 - 1, x = 30 * (abs(s) < 0.9 ? s : (s < 0 ? -1 : 1) * (1 - pow((1 - abs(s)) / 0.1, 2) * 0.1)), a = v * TAU - PI / 2, d = 0.05 * (fbm(x * 0.35, a * 1.2, 3, 3) - 0.5) - 0.02 * abs(sin(x * PI / 1.1)) ** 0.5, p = skinS(x, a, d); return [...p, x, a * 3.3, subTear(...p) + 0.02]; });
  m.i = DE; m.set(STEEL, 0.9); plateOf(m, 96, 40, (u, v) => { const x = mix(-27, 27, u), a = v * TAU - PI / 2, p = skinS(x, a, -0.16); return [...p, x, a * 3.1, subTear(...p) + 0.02]; }, 1);
  // the lip of the tear: plates peeled outwards
  m.i = EX; for (let k = 0; k < 26; k++) {
    const b = k / 26 * TAU + rr(-0.08, 0.08); let r = 0.3; const at = (r) => { const x = -8 + cos(b) * r * 4, a = 0.5 + sin(b) * r * 0.75; return [x, a]; }; while (r < 2.2 && subTear(...skinS(...at(r))) < -0.05) r += 0.02; if (r >= 2.2) continue;
    const w = rr(0.35, 0.8), L = rr(0.3, 1.1), cu = rr(0.5, 1.8), [x0, a0] = at(r + 0.02), dx = -cos(b), da = -sin(b); m.set(STEEL, rnd());
    plateOf(m, 4, 5, (u, v) => { const s = (u - 0.5) * w * (1 - 0.75 * v * v), t = v * L, x = x0 + dx * t * cos(cu * v) - da * s, a = a0 + (da * t * cos(cu * v) + dx * s) / 3.2, p = skinS(x, a, 0.02 + L * v * sin(cu * v) * 0.8 + 0.06 * sin(u * 9 + k) * v); return [...p, x, a * 3, 1.3 - v * 1.5 + 0.3 * ihash(k, round(u * 4), 5)]; }, 1);
  }
  // free-flooding casing: deck, sides with their row of limber holes, down to the hull
  const X0 = -27, X1 = 28.2, N = 62, low = (x, z) => sqrt(max(subR(x) ** 2 - z * z, 0)) - 0.05;
  m.set(STEEL, 0.25); plateOf(m, N * 2, 4, (u, v) => { const x = mix(X0, X1, u), w = subHalf(x), z = (v * 2 - 1) * w; return [x, subDeck(x) + 0.05 * (1 - (v * 2 - 1) ** 2), z, z * 3 + 40, x, fbm(x * 0.5, z, 7, 2) * 5 - 1.3]; }, 1);
  for (const s of [-1, 1]) for (let k = 0; k < N; k++) {
    const x0 = mix(X0, X1, k / N), x1 = mix(X0, X1, (k + 1) / N), q = (x, f) => { const w = subHalf(x), d = subDeck(x), l = min(low(x, w), d - 0.1); return [x, mix(l, d, f), s * (w + 0.1 * (1 - f) * (d - l))]; }, gone = ihash(k, s + 3, 8) < 0.1; if (gone) continue;
    const strip = (a, b, f, g) => { const A = q(a, f), B = q(b, f), C = q(b, g), D = q(a, g); m.set(STEEL, 0.3); if (s > 0) m.quad(A, B, C, D, f, a); else m.quad(B, A, D, C, f, a); }; const g = (x1 - x0) * 0.24, tall = subDeck(x0) - low(x0, subHalf(x0));
    if (tall < 0.45) { strip(x0, x1, 0, 1); continue; } strip(x0, x1, 0, 0.3); strip(x0, x1, 0.62, 1); strip(x0, x0 + g, 0.3, 0.62); strip(x1 - g, x1, 0.3, 0.62);
  }
  m.set(IRON); for (const s of [-1, 1]) m.tube(Array.from({ length: 40 }, (_, k) => { const x = mix(X0, X1, k / 39); return [x, subDeck(x), s * subHalf(x)]; }), 0.045, 5); // gunwale
  // slatted deck, hatches, bollards, cleats
  m.i = DE; for (let x = X0 + 0.6; x < X1 - 1; x += 0.3) { if (x > 2.6 && x < 11.4 || ihash(round(x * 10), 5, 1) < 0.16) continue; const w = subHalf(x) - 0.08; m.set(DECK, rnd() * 0.5); m.beam([[x, subDeck(x) + 0.075, -w], [x, subDeck(x) + 0.075 + rr(-0.012, 0.012), w]], 0.2, 0.05, up, 0.01, true, 3); }
  m.i = EX; for (const x of [-15, 15.5, 22]) { m.set(STEEL); m.lathe([[0.52, 0], [0.52, 0.2], [0.52, 0.2], [0.46, 0.24], [0.4, 0.3], [0, 0.36]], [x, subDeck(x) + 0.03, 0], up, 18); m.set(IRON); m.tube([[x - 0.3, subDeck(x) + 0.38, 0], [x, subDeck(x) + 0.5, 0], [x + 0.3, subDeck(x) + 0.38, 0]], 0.03, 6); }
  for (const x of [-20, -10.6, 12.6, 19, 25]) for (const s of [-1, 1]) { const w = subHalf(x) - 0.16; m.set(IRON); m.lathe([[0.1, 0], [0.09, 0.05], [0.075, 0.22], [0.12, 0.27], [0.11, 0.33], [0, 0.35]], [x, subDeck(x) + 0.06, s * w], up, 9); }
  // conning tower: rounded, a spray lip halfway, open bridge behind a bulwark, a railed platform aft
  const TW = (a, g = 0) => { const c = cos(a), s = sin(a), e = (v, p) => (v < 0 ? -1 : 1) * pow(abs(v), p); return [7 + e(c, 0.55) * (4.25 + g), e(s, 0.75) * (1.08 + g)]; }, ring = (y0, y1, g0, g1, a0, a1, nv, inn = 0, cut) => plateOf(m, 44, nv, (u, v) => { const a = mix(a0, a1, u), y = mix(y0, y1, v), [x, z] = TW(a, mix(g0, g1, v) + 0.012 * (fbm(a * 3, y * 1.5, 4, 2) - 0.5) * 3); return [x, y, z, a * 2.4 + 20, y, cut ? cut(x, y) : 9]; }, inn ? 0 : 1);
  m.i = EX; m.set(STEEL, 0.55); ring(2.7, 7.1, 0.06, 0, 0, TAU, 8); ring(5.28, 5.46, 0, 0.2, 0, TAU, 1); ring(5.46, 5.5, 0.2, 0, 0, TAU, 1);
  plateOf(m, 10, 3, (u, v) => { const z = (v * 2 - 1) * 1.1, x = mix(2.75, 11.25, u); return [x, 7.1, clamp(z, -1.08, 1.08) * pow(max(1 - pow(abs(x - 7) / 4.3, 5), 0), 0.5), z + 9, x]; }, 1);
  const torn = (x, y) => y < 7.3 ? 9 : 1.1 + sin(x * 2.3) * 0.5 - (y - 7.1) * 1.2 + (x > 9.4 ? 0.6 : -0.1); ring(7.1, 8.05, 0, 0.1, -2.2, 2.2, 3, 0, torn); ring(7.1, 8.05, -0.07, 0.03, -2.2, 2.2, 3, 1, torn); m.set(IRON); m.tube(Array.from({ length: 30 }, (_, k) => { const [x, z] = TW(mix(-1.2, 1.2, k / 29), 0.08); return [x, 8.04, z]; }), 0.04, 6);
  // periscopes, wireless loop, snorkel, compass, hatch, gun
  m.set(STEEL, 0.1); m.lathe([[0.3, 0], [0.3, 0.7], [0.22, 0.8], [0.15, 0.85], [0.15, 0.85], [0.15, 1.9], [0.15, 1.9], [0.09, 1.95], [0.085, 2.62], [0.085, 2.62], [0.12, 2.65], [0.12, 2.85], [0, 2.9]], [7.15, 7.05, 0], nrm3([0.1, 1, 0]), 14); m.lathe([[0.27, 0], [0.27, 0.6], [0.16, 0.7], [0.16, 0.7], [0.15, 1.1], [0.11, 1.13], [0, 1.15]], [8.05, 7.05, 0], up, 14);
  m.i = DE; m.set(BRASS, 0.3); m.lathe([[0.05, 0], [0.05, 0.05], [0, 0.06]], [7.55, 9.78, 0.0], [1, 0, 0], 10); m.set(IRON); m.tube(Array.from({ length: 17 }, (_, k) => { const a = k / 16 * TAU; return [5.7 + cos(a) * 0.32, 8.25 + sin(a) * 0.4, 0.3]; }), 0.028, 6); m.tube([[5.7, 7.1, 0.3], [5.7, 7.85, 0.3]], 0.05, 6);
  m.set(STEEL); m.lathe([[0.4, 0], [0.4, 0.16], [0.4, 0.16], [0.33, 0.18], [0.33, 0.02], [0, 0.0]], [9.4, 7.1, 0], up, 18); m.lathe([[0.42, 0], [0.42, 0.05], [0.42, 0.05], [0.2, 0.12], [0, 0.13]], [9.0, 7.55, 0.02], nrm3([-1, 0.25, 0]), 18); m.set(BRASS); m.lathe([[0.17, 0], [0.17, 0.02], [0.14, 0.02], [0.14, 0], [0, 0]], [8.86, 7.6, 0], nrm3([-1, 0.25, 0]), 14); m.set(IRON); m.lathe([[0.13, 0], [0.13, 0.8], [0.19, 0.84], [0.19, 1.02], [0, 1.08]], [10.4, 7.1, 0], up, 12);
  m.i = EX; const pipeRail = Array.from({ length: 11 }, (_, k) => { const [x, z] = TW(mix(2.25, TAU - 2.25, k / 10), -0.05); return [x, 7.1, z]; }); m.set(IRON); rail(m, pipeRail, 1, up, 0.12, 0.022);
  m.set(IRON, 0.3); m.lathe([[0.34, 0], [0.3, 0.1], [0.14, 0.2], [0.12, 0.8], [0.2, 0.84], [0.2, 1], [0, 1.04]], [4.4, 7.1, 0], up, 12); for (const z of [-0.09, 0.09]) m.tube([[4.7, 8.05, z], [3.7, 8.28, z], [2.3, 8.62, z * 1.1]], (t) => 0.06 - 0.032 * t, 7); m.box(4.3, 7.95, -0.2, 5, 8.25, 0.2, 0.03);
  // ladder up her side, grab rails, the net wire from the bow to the bridge, one broken aft
  m.i = DE; m.set(IRON); for (const s of [-1, 1]) { for (let y = 3.9; y < 7.1; y += 0.34) m.tube([[8.6, y, s * 1.12], [8.6, y, s * 1.24], [9, y, s * 1.24], [9, y, s * 1.12]], 0.016, 5); m.tube([[3.6, 4.9, s * 1.18], [6, 4.92, s * 1.2], [8.2, 4.9, s * 1.2]], 0.02, 5); }
  m.i = EX; m.set(IRON); m.rope([27.6, subDeck(27.6) + 0.1, 0], [10.9, 8.1, 0.2], 0.55, 0.022, 12, 5); m.tube([[3.0, 7.9, 0.1], [1.4, 5.3, 0.5], [0.6, subDeck(0.6) + 0.12, 0.9], [-2.5, subDeck(-2.5) + 0.1, 0.8], [-4.2, subDeck(-4) + 0.1, 1.05], [-4.6, 2.6, 2]], 0.02, 5);
  // the deck gun, its barrel hanging
  { const y = subDeck(14); m.set(IRON, 0.2); m.lathe([[0.62, 0], [0.6, 0.12], [0.34, 0.2], [0.3, 0.72], [0.42, 0.78], [0.42, 0.9], [0, 0.95]], [14, y, 0], up, 16); for (const s of [-1, 1]) m.box(13.7, y + 0.8, s * 0.34 - 0.05, 14.5, y + 1.42, s * 0.34 + 0.05, 0.03); const A = nrm3([1, 0.11, 0.04]); m.lathe([[0, -0.7], [0.17, -0.68], [0.17, -0.68], [0.19, -0.2], [0.19, -0.2], [0.17, 0.5], [0.17, 0.5], [0.115, 0.55], [0.095, 1.8], [0.075, 2.9], [0.075, 2.9], [0.1, 2.95], [0.1, 3.1], [0.05, 3.1], [0.05, 2.7]], [14.1, y + 1.2, 0], A, 14); m.i = DE; m.set(IRON); for (const s of [-1, 1]) { m.lathe([[0.02, 0], [0.2, 0], [0.2, 0.03], [0.17, 0.03], [0.17, 0.01], [0.02, 0.01]], [13.75, y + 1.05, s * 0.44], [0, 0, s], 14); m.tube([[13.6, y + 0.9, s * 0.3], [13.1, y + 0.95, s * 0.42], [12.9, y + 1.25, s * 0.42]], 0.035, 6); } }
  // planes, rudders, shafts and screws; torpedo doors in the bow
  const fin3 = (pts, th) => { m.i = EX; m.set(STEEL, rnd()); const c = pts.reduce((a, p) => a.map((v, i) => v + p[i] / pts.length), [0, 0, 0]), n = nrm3(crs3([pts[1][0] - pts[0][0], pts[1][1] - pts[0][1], pts[1][2] - pts[0][2]], [pts[2][0] - pts[0][0], pts[2][1] - pts[0][1], pts[2][2] - pts[0][2]])); for (const s of [-1, 1]) { const N2 = [n[0] * s, n[1] * s, n[2] * s], C = m.v(c[0] + N2[0] * th, c[1] + N2[1] * th, c[2] + N2[2] * th, ...N2, c[0], c[1] + c[2]), R = pts.map((p) => m.v(p[0] + N2[0] * 0.02, p[1] + N2[1] * 0.02, p[2] + N2[2] * 0.02, ...N2, p[0], p[1] + p[2])); for (let k = 0; k < R.length; k++) s > 0 ? m.i.push(C, R[k], R[(k + 1) % R.length]) : m.i.push(C, R[(k + 1) % R.length], R[k]); } for (let k = 0; k < pts.length; k++) { const a = pts[k], b = pts[(k + 1) % pts.length], o = (p, s) => [p[0] + n[0] * 0.021 * s, p[1] + n[1] * 0.021 * s, p[2] + n[2] * 0.021 * s]; m.quad(o(a, 1), o(a, -1), o(b, -1), o(b, 1)); } };
  for (const s of [-1, 1]) {
    fin3([[-28.4, 0, s * 0.8], [-25.6, 0, s * 1.3], [-25.9, 0, s * 3.1], [-26.4, 0, s * 3.6], [-28.3, 0, s * 3.5]], 0.09); fin3([[-28.4, s * 0.7, 0], [-25.7, s * 1.2, 0], [-26.2, s * 3, 0], [-26.6, s * 3.35, 0], [-28.3, s * 3.2, 0]], 0.09); fin3([[24.4, 0.6, s * 2], [26, 0.6, s * 1.7], [25.8, 0.55, s * 3], [25.4, 0.55, s * 3.15], [24.5, 0.55, s * 3.05]], 0.06);
    m.set(STEEL, 0.6); m.lathe([[0.16, 0], [0.2, 0.3], [0.16, 0.5], [0.12, 0.6], [0.12, 5.6], [0.2, 5.7], [0.2, 6.2], [0, 6.4]], [-28.2, -0.75, s * 1.62], nrm3([1, 0.06, -s * 0.02]), 10); m.tube([[-26.8, -0.7, s * 1.6], [-26.6, 0.2, s * 0.9]], 0.07, 6);
    for (let k = 0; k < 3; k++) { const a = k / 3 * TAU + s; m.set(BRASS, 0.9); plateOf(m, 5, 6, (u, v) => { const r = 0.14 + v * 0.78, w = 0.42 * sin(PI * pow(0.12 + v * 0.86, 0.8)), t = (u - 0.5) * w, tw = 0.95 - 0.5 * v; return [-28.35 + t * sin(tw) * 1.4 - 0.1 * v, -0.75 + cos(a) * r - sin(a) * t * cos(tw) * 1.4, s * 1.62 + sin(a) * r + cos(a) * t * cos(tw) * 1.4, r, t]; }); }
    for (const y of [-0.5, 0.55]) { const x = 26.6, z = sqrt(subR(x) ** 2 - y * y); m.set(STEEL, 0.05); m.lathe([[0.34, -0.3], [0.34, 0.03], [0.34, 0.03], [0.27, 0.03], [0.27, 0.03], [0.27, -0.6], [0, -0.6]], [x + 0.3, y, s * (z - 0.1)], nrm3([0.62, 0, s * 0.78]), 16); }
  }
  // ---- inside: ring frames, stringers, deck plates, pipes, machinery. Two bulkheads keep their round doorways
  m.i = DE; for (let k = 0; k <= 46; k++) {
    const x = -26.3 + k * 1.14, R = subR(x) - 0.14; if (R < 0.9) continue; const gap = ihash(k, 4, 4) < 0.35 ? 9 : -0.75; m.set(STEEL, 0.75); const fr = (r0, r1, d0, d1) => plateOf(m, 30, 1, (u, v) => { const a = u * TAU - PI / 2, r = mix(r0, r1, v) + 0.02 * sin(a * 7 + k), X = x + mix(d0, d1, v), y = sin(a) * r, z = cos(a) * r; return [X, y, z, a * 3, v * 0.2 + 3, gap > 0 ? 9 : subTear(X, y, z) + 1.3 + 0.5 * sin(k * 3 + a)]; });
    fr(R, R - 0.17, 0, 0); fr(R - 0.17, R - 0.17, -0.06, 0.06);
  }
  m.set(IRON); for (const a of [-2.5, -0.2, 0.55, 2.7, 3.3]) for (const [x0, x1] of [[-25, -12.6], [-3.6, 25]]) m.tube(Array.from({ length: 9 }, (_, k) => skinS(mix(x0, x1, k / 8), a, -0.3)), 0.035, 5);
  for (const [a, r, o] of [[1.1, 0.075, -0.45], [1.24, 0.05, -0.42], [1.36, 0.09, -0.5], [1.85, 0.06, -0.45], [2.0, 0.1, -0.5], [2.22, 0.045, -0.4], [2.5, 0.07, -0.42], [-0.02 + PI, 0.05, -0.4]]) { m.set(rnd() < 0.3 ? BRASS : IRON, rnd()); const L = Array.from({ length: 34 }, (_, k) => { const x = mix(-24.5, 24.5, k / 33), p = skinS(x, a + 0.02 * sin(k * 1.7), o), g = x > -11.6 && x < -4.8 && a < 1.7 ? sin(PI * (x + 11.6) / 6.8) ** 2 : 0; return [p[0], p[1] - g * 0.7 * a, p[2] + g * 0.4]; }); m.tube(L, r, 6); m.set(IRON); for (let k = 2; k < 33; k += 4) m.lathe([[r * 1.7, -0.03], [r * 1.7, 0.03]], L[k], [1, 0, 0], 8); }
  const FL = -1.3; m.set(STEEL, 0.35); for (let x = -24; x < 24; x += 1) { if (ihash(round(x) + 40, 2, 6) < 0.13) continue; const w = sqrt(max((subR(x) - 0.35) ** 2 - 1.69, 0.04)); const d = rr(-0.03, 0.03); m.box(x + 0.02, FL - 0.03 + d, -w, x + 0.98, FL + 0.03 + d, w, 0.01); }
  for (const xb of SUBB) { const R = subR(xb) - 0.15, r0 = 1.15; m.set(STEEL, 0.15); for (const s of [-1, 1]) plateOf(m, 40, 4, (u, v) => { const a = u * TAU, r = mix(r0, R, v); return [xb + s * 0.09, -0.05 + (1 - v) * 0 + sin(a) * r + 0.05 * v, cos(a) * r, a * 2, r]; }, s > 0 ? 1 : 0); m.lathe([[r0, -0.16], [r0, 0.16], [r0, 0.16], [r0 + 0.13, 0.16], [r0 + 0.13, 0.16], [r0 + 0.13, 0.09]], [xb, -0.05, 0], [1, 0, 0], 32); m.lathe([[r0 + 0.13, -0.16], [r0, -0.16]], [xb, -0.05, 0], [1, 0, 0], 32); m.set(IRON); m.at(xb + 0.3, -0.05, 1.25, -0.5, 0, 0, 1, () => m.lathe([[0, 0], [1.05, 0.05], [1.18, 0.0], [1.18, 0.08], [1, 0.16], [0, 0.26]], [0.2, 0, 1.15], [1, 0, 0], 24)); }
  // diesels to either side aft, with rocker covers, manifolds; motors behind them
  for (const s of [-1, 1]) { m.set(STEEL, 0.8); m.box(-21.4, FL, s * 1.35 - 0.42, -14.6, FL + 1.05, s * 1.35 + 0.42, 0.06); for (let k = 0; k < 6; k++) { const x = -20.8 + k * 1.1; m.set(IRON, rnd()); m.box(x - 0.42, FL + 1.05, s * 1.35 - 0.33, x + 0.42, FL + 1.38, s * 1.35 + 0.33, 0.05); m.lathe([[0.1, 0], [0.1, 0.16], [0.05, 0.18], [0, 0.18]], [x, FL + 1.38, s * 1.35], up, 8); m.tube([[x, FL + 1.2, s * 1.62], [x, FL + 1.45, s * 1.86], [x + 0.2, FL + 1.8, s * 1.9]], 0.075, 7); for (const y of [0.3, 0.7]) m.lathe([[0.17, 0], [0.17, 0.05], [0, 0.07]], [x, FL + y, s * 0.93], [0, 0, -s], 10); } m.set(IRON); m.tube([[-21.6, FL + 1.8, s * 1.9], [-14.4, FL + 1.8, s * 1.9]], 0.13, 8); m.set(BRASS); for (let k = 0; k < 4; k++) m.lathe([[0.11, 0], [0.11, 0.04], [0.09, 0.05], [0, 0.05]], [-13.25, 0.3 + (k >> 1) * 0.35, s * (1.55 + (k & 1) * 0.3)], [-1, 0, 0], 12); }
  // control room forward of the tear: periscope well, wheels, gauges, chart table; bunks; torpedoes on their racks
  m.set(STEEL, 0.2); m.lathe([[0.24, 0], [0.24, 1], [0.24, 1], [0.12, 1.02], [0.11, 4.3]], [7.2, FL, 0], up, 14); m.set(IRON); m.box(7, FL + 1.35, -0.45, 7.4, FL + 1.6, 0.45, 0.04); for (let y = FL; y < 3; y += 0.32) m.tube([[8.9, y, -0.25], [8.9, y, 0.25]], 0.02, 5); for (const z of [-0.25, 0.25]) m.tube([[8.9, FL, z], [8.9, 3.1, z]], 0.028, 5);
  const wheel = (p, ax, r) => { m.set(BRASS, rnd() * 0.5); const [s, t] = frame3(ax), O = (a, q) => onP(p, s, t, ax, cos(a) * q, sin(a) * q, 0.1); m.tube(Array.from({ length: 13 }, (_, k) => O(k / 12 * TAU, r)), r * 0.09, 5); for (let k = 0; k < 3; k++) m.tube([O(k * PI / 3, r), O(k * PI / 3 + PI, r)], r * 0.06, 4); m.tube([p, onP(p, s, t, ax, 0, 0, 0.1)], r * 0.12, 6); };
  for (const s of [-1, 1]) for (let k = 0; k < 9; k++) { const x = 4 + k * 0.95, a = s > 0 ? rr(0.05, 0.5) : PI - rr(0.05, 0.5), p = skinS(x, a, -0.35); wheel(p, nrm3([0, -p[1], -p[2]]), rr(0.13, 0.27)); if (k % 2) { const g = skinS(x + 0.4, s > 0 ? 0.65 : PI - 0.65, -0.32); m.set(BRASS); m.lathe([[0.15, 0], [0.15, 0.07], [0.13, 0.08], [0.13, 0.05], [0, 0.05]], g, nrm3([0, -g[1], -g[2]]), 14); } }
  m.set(FINE); m.box(5, FL + 0.85, -2.1, 6.6, FL + 0.93, -1.3); m.box(5.1, FL, -1.4, 5.2, FL + 0.85, -1.3); m.box(6.4, FL, -1.4, 6.5, FL + 0.85, -1.3);
  for (const s of [-1, 1]) for (const [x, y] of [[-1.7, -0.75], [-1.7, 0.2], [1, -0.75], [1, 0.2], [11.8, -0.75], [11.8, 0.2]]) { if (s > 0 && x < 0 && y > 0) continue; m.set(IRON); const z = s * 2.05, d = 0.36; for (const e of [-d, d]) m.tube([[x - 1, y, z + e], [x + 1, y - (s > 0 && x < 0 ? 0.25 : 0), z + e]], 0.026, 5); for (const q of [-1, 1]) m.tube([[x + q, FL, z - s * d], [x + q, y + 0.35, z - s * d]], 0.024, 5); m.set(CLOTH, 0.6 + 0.3 * rnd()); if (rnd() < 0.7) plateOf(m, 8, 3, (u, v) => [x - 0.95 + u * 1.9, y + 0.02 - 0.12 * sin(PI * v) - 0.03 * sin(u * 11), z + (v * 2 - 1) * d, u * 2, v, 0.9 * fbm(u * 4 + x, v * 2, y * 5 + s, 2) - 0.2]); }
  const torp = (x, y, z, yaw = 0, rz = 0) => m.at(x, y, z, yaw, rz, 0, 1, () => { m.set(STEEL, 0.02); m.lathe([[0, 3.4], [0.15, 3.34], [0.24, 3.1], [0.265, 2.7], [0.265, 2.7], [0.265, -2.4], [0.265, -2.4], [0.2, -3], [0.09, -3.5], [0, -3.55]], [0, 0, 0], [1, 0, 0], 16); m.set(BRASS, 0.8); for (let k = 0; k < 4; k++) { const a = k * PI / 2; m.beam([[-3.1, cos(a) * 0.12, sin(a) * 0.12], [-3.35, cos(a) * 0.3, sin(a) * 0.3]], 0.3, 0.02, [1, 0, 0], 0.004); } });
  torp(18.6, -0.62, 1.42); torp(18.6, -0.62, -1.42); torp(19, FL + 0.28, 0.2, 0.18, 0.01); m.set(IRON); for (const x of [16.4, 20.6]) for (const s of [-1, 1]) m.tube([skinS(x, s > 0 ? -0.5 : PI + 0.5, -0.2), [x, -0.95, s * 1.42], [x, -0.7, s * 1.05]], 0.05, 6);
  for (const s of [-1, 1]) for (const y of [-0.4, 0.5]) { m.set(BRASS, 0.7); m.lathe([[0.36, -0.5], [0.36, 0], [0.36, 0], [0.4, 0.02], [0.4, 0.1], [0.3, 0.17], [0, 0.22]], [24.2, y, s * 0.62], [-1, 0, 0], 18); m.set(IRON); wheel([24, y, s * 0.62], [-1, 0, 0], 0.17); }
  // cables sagging across the tear
  m.set(CLOTH, 0.3); for (let k = 0; k < 9; k++) { const x = rr(-11.4, -5), p = skinS(x, rr(0.95, 1.35), -0.35); m.tube([p, [p[0] + rr(-0.2, 0.2), p[1] - rr(0.5, 1), p[2] + rr(-0.1, 0.3)], [p[0] + rr(-0.5, 0.5), p[1] - rr(1.1, 2.2), p[2] + rr(-0.2, 0.4)]], rr(0.012, 0.03), 5); }
  // ---- from here on in the body's frame, where down is down: rusticles, debris, silt, growth
  const L = SUBM, out = (p) => [p[0], L[4] * p[1] + L[7] * p[2] + 1.6, L[5] * p[1] + L[8] * p[2]], hull = [...EX]; m.M = null;
  m.i = DE; const drip = (n, f) => { for (let k = 0; k < n * (HIQ ? 1 : LV ? 0.3 : 1); k++) f(); };
  drip(260, () => { const s = rnd() < 0.5 ? -1 : 1, x = rr(-26, 27), w = subHalf(x); rusticle(m, out([x, subDeck(x) - rr(0, 0.1), s * (w + 0.03)]), rr(0.12, 0.65), rr(0.012, 0.04)); });
  drip(150, () => { const x = rr(-12, -4), a = rr(-0.4, 1.4), p = skinS(x, a, -0.05), t = subTear(...p); if (t > -0.12 && t < 0.35) rusticle(m, out(p), rr(0.15, 0.7), rr(0.015, 0.045)); });
  drip(70, () => { const a = rr(0, TAU), [x, z] = TW(a, 0.16); rusticle(m, out([x, 5.3, z]), rr(0.1, 0.45), rr(0.012, 0.03)); });
  m.i = EX; for (let k = 0; k < 16; k++) { const x = rr(-14, -2), z = rr(4.1, 7.2), a = rnd() * TAU, w = rr(0.3, 0.9), l = rr(0.5, 1.7), bd = rr(0.1, 0.5); m.set(STEEL, rnd()); plateOf(m, 5, 4, (u, v) => { const p = (u - 0.5) * l, q = (v - 0.5) * w; return [x + cos(a) * p - sin(a) * q, 0.2 + bd * u * u * 0.8 + 0.05 * sin(v * 5 + k), z + sin(a) * p + cos(a) * q, p + k, q, 0.75 - 1.7 * max(abs(u - 0.5), abs(v - 0.5)) * 1.1 + 0.4 * ihash(k, round(u * 5), round(v * 4))]; }, 1); }
  for (let k = 0; k < 7; k++) { const x = rr(-12, -4), z = rr(4, 6.4), a = rnd() * TAU, l = rr(0.5, 1.4); m.set(IRON); m.tube([[x, 0.22, z], [x + cos(a) * l * 0.6, 0.27, z + sin(a) * l * 0.6], [x + cos(a + 0.4) * l, 0.2, z + sin(a + 0.4) * l]], rr(0.03, 0.09), 7); }
  for (const d of [[-20, 0, 2.6, 7, 0.75, 1.5, 0, 0], [-6, -0.05, -2.9, 9, 1.1, 1.6, 0, 0], [16, 0, 2.9, 8, 0.8, 1.6, 0, 0], [15, 0, -2.6, 9, 1, 1.5, 0, 0], [-22, 0, -2.4, 6, 0.7, 1.4, 0, 0], [-1, 0, 3.9, 3.4, 0.4, 1, 0, 0]]) growDrift(m, d, (x, y, z) => hypot(L[4] * (y - 1.6) + L[5] * z, L[7] * (y - 1.6) + L[8] * z) > subR(x) - 0.12);
  growOver(m, hull, DE, FI, 2300, (x, y, z, t) => t !== SAND && y > 0.15, (p, n) => { const q = p[1] - 1.6, y = L[4] * q + L[5] * p[2], z = L[7] * q + L[8] * p[2]; return hypot(y, z) < subR(p[0]) - 0.05 ? 0.15 : 1; });
  m.i = DE; const hang = round(130 * GAMT); for (let k = 0; k < hang; k++) { const s = rnd() < 0.5 ? -1 : 1, x = rr(-25, 27); growWeed(m, out([x, subDeck(x), s * (subHalf(x) + 0.04)]), [0, 0, s], rr(0.25, 0.9), 3 + rnd() * 3 | 0); } for (let k = 0; k < hang * 0.4; k++) { const t = rnd(); growWeed(m, out([mix(27.6, 10.9, t), mix(subDeck(27.6), 8.1, t) - 2.2 * t * (1 - t), 0.2 * t]), [0, 0, 0], rr(0.25, 0.8), 3); }
  _seed = seed0; return { m, parts: [EX, DE, FI], in: 45 };
}
const W_SUB = /*wgsl*/`
fn SDF(q0: vec3f) -> f32 {
  var q = q0 - vec3f(0., 1.6, 0.);
  let r1 = rot2(.38) * q.zy; q = vec3f(q.x, r1.y, r1.x);
  let t = clamp(q.x / 30., -1., 1.); let rad = length(q.yz);
  let rr = 3.3 * sqrt(max(1. - pow(abs(t), 3.), 0.)) * (1. - .15 * max(-t, 0.));
  var d = max((rad - rr) * .75, abs(q.x) - 30.);
  d = min(d, sdBox(q - vec3f(-27., 0., 0.), vec3f(1.4, .08, 3.6)) - .04);
  d = min(d, sdBox(q - vec3f(-27., 0., 0.), vec3f(1.4, 3.4, .08)) - .04);
  let hole = sdEll(q - vec3f(-8., 1.5, 2.6), vec3f(4., 2., 2.)) + .42 * sin(q.x * 1.7 + .6) * cos(q.y * 2.1) + .24 * sin(q.x * 3.9 + q.y * 2.7);
  d = max(d, -hole);
  d = max(d, -(rad - rr + .3)); // a shell you can swim into through the tear
  // the casing on top of her, its deck running down aft
  let hw = 1.15 * (1. - pow(sat(abs(q.x) / 28.6), 3.)); let dk = 3.72 - 2.2 * pow(max(-q.x, 0.) / 27., 2.) - .1 * pow(max(q.x, 0.) / 27., 2.);
  d = min(d, max(max(abs(q.z) - hw, q.y - dk - .06), max(rr - .25 - rad - min(q.y, 0.) * 9., max(q.x - 28.2, -27. - q.x))));
  // inside: deck plates, bulkheads with a doorway each, the diesels
  let ins = rad - rr + .1; d = min(d, max(max(abs(q.y + 1.32) - .1, abs(q.x) - 24.), ins));
  for (var k = 0; k < 3; k++) { let xb = array<f32, 3>(-13., 3., 14.)[k]; d = min(d, max(max(abs(q.x - xb) - .14, 1.15 - length(q.yz + vec2f(.05, 0.))), ins)); }
  d = min(d, sdBox(vec3f(q.x + 18., q.y + .65, abs(q.z) - 1.35), vec3f(3.4, .7, .42)));
  // tower with its open bridge, periscopes, guns
  let tq = q - vec3f(7., 0., 0.); let plan = sdBox(vec3f(tq.x, 0., tq.z), vec3f(3.5, 1., .35)) - .75;
  d = min(d, max(plan, abs(q.y - 4.9) - 2.2));
  d = min(d, max(max(abs(plan) - .1, abs(q.y - 7.5) - .5), 7. - q.x));
  d = min(d, sdCapsule(q, vec3f(7.15, 6.8, 0.), vec3f(7.42, 9.8, 0.), .13));
  d = min(d, sdCapsule(q, vec3f(14., 3.6, 0.), vec3f(14., 4.8, 0.), .38)); d = min(d, sdCapsule(q, vec3f(13.4, 4.85, 0.), vec3f(17.1, 5.26, .1), .13));
  return d;
}
fn MAT(q: vec3f) -> bool { return true; }`;

// ---- the fighter: belly down where she slid to a stop, one wing broken off. Frame: x forward, y up her fin, z to port
const FTM = (() => { const a = 0.1, b = 0.21, c = cos(a), S = sin(a), C = cos(b), s = sin(b); return [c, C * S, s * S, -S, C * c, s * c, 0, -s, C, 0, 0.55, 0]; })();
const ftW = (x) => x > 2.9 ? 0.7 - 0.1 * pow(max(x - 3.4, 0) / 0.9, 2) : mix(0.1, 0.7, sstep(-5.6, 1.4, x)), ftH = (x) => x > 2.9 ? 0.74 - 0.12 * pow(max(x - 3.4, 0) / 0.9, 2) : mix(0.2, 0.78, sstep(-5.4, 1, x)); // half width and height of the fuselage
const ftWing = (z) => { const t = clamp(z / 5.8, 0, 1), e = sqrt(max(1 - pow(max(t - 0.86, 0) / 0.14, 2), 0)), l = 2.15 - 0.95 * t, r = -0.15 + 0.25 * t, m = (l + r) / 2; return [m + (l - m) * e, m + (r - m) * e, -0.28 + 0.06 * z]; }; // leading edge, trailing edge, height
function meshFighter() {
  const seed0 = _seed; rseed(5102); const m = new Hard(), EX = [], DE = [], FI = [], up = [0, 1, 0]; m.M = FTM; const hole = (x, y, z, s) => (fbm(x * 0.9 + s, y * 1.1, z * 0.9, 3) - 0.40) * 3.2;
  const fus = (x, a, o = 0) => [x, sin(a) * (ftH(x) + o), cos(a) * (ftW(x) + o)], well = (x, a) => { const q = [(x - 0.15) / 0.95, (a - PI / 2) / 0.62]; return a > 0 ? (hypot(q[0] ** 2, q[1] ** 2) ** 0.5 - 1) * 0.8 : 9; };
  // skin: the cockpit cut out of the top, holes corroded through the tail
  m.i = EX; m.set(ALU, 0.35); plateOf(m, 80, 40, (u, v) => { const x = mix(-4.85, 3.15, u), a = v * TAU - PI / 2, p = fus(x, a); return [...p, x, a * 0.7, min(well(x, a), x < -0.9 ? hole(...p, 3) + (a > 1 && a < 2 ? 0.3 : 0) : 9)]; });
  m.set(ALU, 0.6); plateOf(m, 10, 36, (u, v) => { const x = mix(3.12, 4.32, u), a = v * TAU - PI / 2, p = fus(x, a, 0.03 - 0.12 * pow(u, 6)); return [...p, x, a * 0.7, a > 0.4 && a < 1.2 && u > 0.1 && u < 0.75 ? -0.8 + 2 * max(abs(a - 0.8) / 0.4, abs(u - 0.42) / 0.33) - 0.6 : 9]; }); plateOf(m, 6, 36, (u, v) => { const x = mix(4.32, 3.5, u), a = v * TAU - PI / 2, p = fus(4.32, a, -0.06 - 0.03 * u); return [x, p[1], p[2], x, a * 0.6]; }); // cowling and its throat
  // engine: crankcase and a ring of finned cylinders
  m.i = DE; m.set(IRON, 0.7); m.lathe([[0, 0.95], [0.14, 0.93], [0.2, 0.75], [0.27, 0.6], [0.27, 0], [0, 0]], [3.4, 0, 0], [1, 0, 0], 18); for (let k = 0; k < 9; k++) { const a = k / 9 * TAU + 0.2, d = [0, cos(a), sin(a)]; m.set(ALU, 0.9); m.lathe([0.24, 0.3, 0.36, 0.42, 0.48].flatMap((h) => [[0.1, h], [0.1, h], [0.135, h + 0.01], [0.135, h + 0.025], [0.1, h + 0.035], [0.1, h + 0.035]]).concat([[0.08, 0.56], [0, 0.57]]), [3.85, 0, 0], d, 9); m.set(IRON); m.tube([[4.05, d[1] * 0.2, d[2] * 0.2], [3.98, d[1] * 0.55, d[2] * 0.55]], 0.014, 5); }
  m.set(IRON, 0.6); for (const s of [-1, 1]) for (let k = 0; k < 4; k++) { const p = fus(2.95 - k * 0.12, s > 0 ? -0.25 - k * 0.13 : PI + 0.25 + k * 0.13, 0.0); m.tube([p, [p[0] - 0.1, p[1], p[2] + s * 0.06], [p[0] - 0.3, p[1] - 0.02, p[2] + s * 0.09]], 0.04, 7); }
  // propeller: what hit the bottom first curled back
  m.i = EX; m.set(ALU, 0.1); m.lathe([[0, 0.42], [0.09, 0.37], [0.17, 0.2], [0.19, 0], [0.19, -0.02], [0.1, -0.05]], [4.42, 0, 0], [1, 0, 0], 16); for (let k = 0; k < 3; k++) { const a = k * TAU / 3 + 0.4, cu = [0.15, 1.35, 1.05][k], c = cos(a), d = sin(a); m.set(IRON, 0.75); plateOf(m, 5, 14, (u, v) => { const L = v * 1.42, b = cu * v, r = 0.12 + (cu > 0.01 ? sin(b) / cu * 1.42 : L), bx = -(1 - cos(b)) / cu * 1.42, w = 0.2 * pow(sin(PI * pow(0.1 + v * 0.88, 0.7)), 0.6), t = (u - 0.5) * w, tw = 1.0 - 0.75 * v; return [4.5 + bx + t * sin(tw), c * r - d * t * cos(tw), d * r + c * t * cos(tw), r, t]; }); }
  // wings: aerofoil skins over ribs and two spars. Port is snapped off short, the ribs bare past the tear
  const foil = (c) => 0.62 * (0.2969 * sqrt(max(c, 0)) - 0.126 * c - 0.3516 * c * c + 0.2843 * c ** 3 - 0.1036 * c ** 4), wing = (z, s, c, top, zs, dy = 0, th = 1) => { const [l, r, y] = ftWing(z); return [mix(l, r, c), y + dy + (top ? 1 : -0.55) * foil(c) * (l - r) * th * (1.15 - 0.09 * z), z * zs]; };
  for (const s of [-1, 1]) {
    const Z0 = 0.3, Z1 = s > 0 ? 3.75 : 5.8, flapAt = (z) => z < 3 ? 0.76 : 0.74; m.i = EX;
    for (const top of [1, 0]) { m.set(ALU, top ? 0.35 : 0.9); plateOf(m, s > 0 ? 34 : 56, 14, (u, v) => { const z = mix(Z0, Z1, u), c = pow(v, 1.6) * (z > 5.5 ? mix(flapAt(z), 1, (z - 5.5) / 0.3) : flapAt(z)), p = wing(z, 1, c, top, s); return [...p, z * 1.0 + 30, p[0] * 1.0, min(s > 0 ? 3.35 + 0.35 * sin(p[0] * 5) - z : 9, z > 0.9 ? hole(p[0], top, z * s, 11) + 0.35 : 9)]; }, (s > 0) === !!top ? 0 : 1); }
    m.i = DE; for (let k = 0; k < (s > 0 ? 9 : 13); k++) { const z = 0.6 + k * 0.42; m.set(ALU, 0.8); plateOf(m, 14, 2, (u, v) => { const a = wing(z, 1, u * 0.76, 1, s), b = wing(z, 1, u * 0.76, 0, s), y = mix(b[1], a[1], 0.03 + v * 0.94); return [a[0], y, a[2] + (s > 0 && k > 6 ? 0.05 * sin(u * 8 + k) : 0), a[0] * 2, y * 2, 0.9 - 4 * max(0, 0.17 - hypot((u - 0.3) * 0.9, (v - 0.5) * 0.35), 0.14 - hypot((u - 0.68) * 0.8, (v - 0.5) * 0.3))]; }); }
    for (const c of [0.22, 0.7]) { m.set(ALU, 0.7); for (const t of [0.12, 0.88]) m.tube(Array.from({ length: 9 }, (_, k) => { const z = mix(0.2, s > 0 ? 4.05 : 5.5, k / 8), a = wing(z, 1, c, 1, s), b = wing(z, 1, c, 0, s); return [a[0], mix(b[1], a[1], t) - (s > 0 && k > 7 ? 0.16 : 0), a[2]]; }), 0.028, 5); }
    // flap drooping; aileron: the cloth is gone, its frame is left
    m.i = EX; m.set(ALU, 0.45); if (s < 0) for (const top of [1, 0]) plateOf(m, 12, 3, (u, v) => { const z = mix(0.8, 2.95, u), [l, r, y] = ftWing(z), c = (l - r) * 0.24, a = 0.5; return [r + c - v * c * cos(a), y - v * c * sin(a) + (top ? 0.03 : -0.01) * (1 - v), z * s, z + 9, v, hole(z, 3, v * 2, 5) + 0.7]; }, top ? 1 : 0);
    if (s < 0) { m.i = DE; m.set(ALU, 0.85); const q = (z, c, d) => { const [l, r, y] = ftWing(z); return [mix(l, r, c), y - (c - 0.76) * 0.7 + d, z * s]; }; m.tube([q(3.1, 0.77, 0), q(4.3, 0.77, 0), q(5.45, 0.77, 0)], 0.03, 6); m.tube([q(3.1, 1, 0), q(4.3, 1, -0.02), q(5.45, 1, 0)], 0.012, 5); for (let k = 0; k < 9; k++) { const z = 3.1 + k * 0.29; m.beam([q(z, 0.77, 0), q(z, 1, rr(-0.02, 0.01))], 0.012, 0.045, up, 0.002); } }
    m.i = DE; m.set(IRON); for (const z of [2.1, 2.4, 2.7]) { const [l, , y] = ftWing(z); m.tube([[l - 0.05, y + 0.02, z * s], [l + 0.32, y + 0.02 + rr(-0.03, 0.01), z * s + rr(-0.02, 0.02)]], 0.022, 7); }
  }
  // the outer port wing where it came to rest, and tailplane, fin, rudder
  m.i = EX; m.at(4.6, -0.42, 6.3, 0.35, 0.12, -0.2, 1, () => { for (const top of [1, 0]) { m.set(ALU, 0.5); plateOf(m, 24, 10, (u, v) => { const z = mix(3.6, 5.8, u), p = wing(z, 1, pow(v, 1.6), top, 1); return [p[0] - 1, p[1], p[2] - 4.7, z + 30, p[0], min(z - 3.75 - 0.2 * sin(p[0] * 6), hole(p[0], top, z, 4) + 0.5)]; }, top ? 0 : 1); } m.i = DE; for (let k = 0; k < 4; k++) { const z = 3.7 + k * 0.45; m.set(ALU, 0.8); plateOf(m, 8, 1, (u, v) => { const a = wing(z, 1, u, 1, 1), b = wing(z, 1, u, 0, 1); return [a[0] - 1, mix(b[1], a[1], v), a[2] - 4.7, u * 2, v]; }); } });
  const plate = (f, nu, nv, rn, c) => { m.set(ALU, rn); for (const q of [1, -1]) plateOf(m, nu, nv, (u, v) => { const p = f(u, v, q); return [p[0], p[1], p[2], p[0] + 3, p[1] + p[2], c ? c(u, v) : 9]; }, q > 0 ? 0 : 1); };
  for (const s of [-1, 1]) { m.i = EX; plate((u, v, q) => { const z = u * 1.9, l = -3.75 - 0.32 * u, r = -4.42; return [mix(l, r, v), 0.08 + q * s * 0.05 * sin(PI * min(v + 0.12, 1)), s * (0.15 + z)]; }, 10, 5, 0.4, (u, v) => hole(u * 2, s, v, 8) + 0.7); m.i = DE; m.set(ALU, 0.85); m.tube([[-4.46, 0.08, s * 0.25], [-4.46, 0.08, s * 2]], 0.022, 5); m.tube([[-4.8, 0.02, s * 0.35], [-4.82, 0, s * 1.7], [-4.46, 0.08, s * 2]], 0.012, 5); for (let k = 0; k < 7; k++) m.beam([[-4.46, 0.08, s * (0.3 + k * 0.26)], [-4.8, 0.01, s * (0.35 + k * 0.23)]], 0.012, 0.035, up, 0.002); }
  m.i = EX; plate((u, v, q) => { const y = 0.1 + u * 1.35, l = -3.5 - 0.6 * u * u, r = -4.42; return [mix(l, r, v), y, q * 0.06 * sin(PI * min(v + 0.12, 1)) * (1 - 0.4 * u)]; }, 10, 5, 0.4, (u, v) => hole(u * 2, 7, v, 2) + 0.75); m.i = DE; m.set(ALU, 0.85); m.tube([[-4.46, 0.0, 0], [-4.46, 1.45, 0]], 0.022, 5); m.tube([[-4.5, 1.45, 0.02], [-4.85, 1.3, 0.09], [-5.02, 0.7, 0.13], [-4.95, 0.1, 0.12]], 0.012, 5); for (let k = 0; k < 6; k++) m.beam([[-4.46, 0.1 + k * 0.25, 0], [-4.94 + (k > 4 ? 0.1 : 0), 0.12 + k * 0.23, 0.12]], 0.012, 0.035, up, 0.002);
  // inside the tail: frames and stringers; the cockpit
  for (let k = 0; k < 9; k++) { const x = -4.5 + k * 0.43; m.set(ALU, 0.7); plateOf(m, 20, 1, (u, v) => { const p = fus(x, u * TAU, -0.015 - v * 0.05); return [...p, u * 3, v]; }); } for (let k = 0; k < 10; k++) { const a = k / 10 * TAU + 0.2; m.set(ALU, 0.75); m.tube([-4.6, -3, -1.8, -0.9].map((x) => fus(x, a, -0.03)), 0.011, 4); }
  m.set(ALU, 0.95); m.box(-0.75, -0.5, -0.42, 1.05, -0.46, 0.42); m.set(ALU, 0.12); m.box(-0.62, -0.32, -0.22, -0.12, -0.26, 0.22, 0.01); m.beam([[-0.6, -0.3, 0], [-0.78, 0.42, 0]], 0.42, 0.04, [1, 0.2, 0], 0.01); m.set(IRON); m.box(-0.86, 0.1, -0.3, -0.83, 0.85, 0.3); m.tube([[0.35, -0.46, 0], [0.3, -0.05, 0.03], [0.24, 0.08, 0.03]], 0.018, 6); m.lathe([[0.03, 0], [0.035, 0.05], [0.025, 0.12], [0, 0.13]], [0.24, 0.07, 0.03], [-0.3, 1, 0], 7);
  m.set(IRON, 0.1); m.box(0.93, 0.12, -0.5, 0.97, 0.6, 0.5); for (let k = 0; k < 9; k++) { const c = [0.92, 0.48 - (k / 3 | 0) * 0.14, -0.26 + (k % 3) * 0.26]; m.set(BRASS, 0.2); m.lathe([[0.055, 0], [0.055, 0.02], [0.045, 0.024], [0.045, 0.01], [0, 0.01]], c, [-1, 0, 0], 12); } for (const s of [-1, 1]) { m.set(IRON); m.box(-0.4, -0.05, s * 0.45 - 0.06, 0.7, 0.03, s * 0.45 + 0.06); m.tube([[0.1, 0.02, s * 0.42], [0.16, 0.16, s * 0.4]], 0.012, 5); }
  // windscreen frame; the hood slid back, most of its glass gone
  const arch = (x, h, w, y = 0.62) => Array.from({ length: 9 }, (_, k) => { const a = PI * k / 8; return [x, y + sin(a) * h, cos(a) * w]; }); m.i = EX; m.set(ALU, 0.3); const A0 = arch(1.28, 0.1, 0.36), A1 = arch(0.8, 0.4, 0.36), A2 = arch(-0.95, 0.4, 0.37, 0.58), A3 = arch(-1.5, 0.36, 0.35, 0.55), A4 = arch(-2.05, 0.2, 0.3, 0.52); for (const A of [A1, A2, A3, A4]) m.tube(A, 0.018, 5); for (const [P, Q, L] of [[A0, A1, [0, 3, 5, 8]], [A2, A4, [0, 2, 4, 6, 8]]]) for (const k of L) m.tube([P[k], Q[k]], 0.014, 5);
  m.i = DE; m.set(GLASS); for (const [P, Q, k] of [[A0, A1, 3], [A0, A1, 6], [A2, A3, 1], [A3, A4, 5]]) plateOf(m, 4, 4, (u, v) => { const a = mix3(P[k], P[k + 1], u), b = mix3(Q[k], Q[k + 1], u), p = mix3(a, b, v); return [...p, u, v, 0.5 - 1.6 * v + 0.6 * sin(u * 6 + k)]; });
  m.set(IRON); m.tube([[-1.5, 0.6, 0], [-1.54, 1.35, 0]], (t) => 0.016 - 0.01 * t, 5); m.tube([[-1.54, 1.33, 0], [-3, 1.0, 0.1], [-4.3, 1.4, 0]], 0.004, 3);
  // ---- on the bottom round her: a wheel, sheets of skin, the furrow's rim
  const skinL = [...EX]; m.M = null; m.i = EX; m.at(3.2, 0.18, -4.1, 0.3, 0.12, 1.45, 1, () => { m.set(CLOTH, 0.45); m.lathe([[0.2, -0.09], [0.3, -0.1], [0.36, -0.06], [0.37, 0], [0.36, 0.06], [0.3, 0.1], [0.2, 0.09]], [0, 0, 0], [0, 0, 1], 24); m.set(ALU); m.lathe([[0.2, -0.07], [0.16, -0.03], [0.05, -0.03], [0.05, -0.08], [0, -0.08]], [0, 0, 0], [0, 0, 1], 18); m.lathe([[0, 0.08], [0.05, 0.08], [0.05, 0.03], [0.16, 0.03], [0.2, 0.07]], [0, 0, 0], [0, 0, 1], 18); });
  for (let k = 0; k < 13; k++) { const x = rr(-5, 5.5), z = rr(2.4, 6), a = rnd() * TAU, w = rr(0.15, 0.4), l = rr(0.25, 0.8), bd = rr(0.05, 0.3); m.set(ALU, rnd()); plateOf(m, 4, 3, (u, v) => { const p = (u - 0.5) * l, q = (v - 0.5) * w; return [x + cos(a) * p - sin(a) * q, 0.18 + bd * u * u * 0.5, z + sin(a) * p + cos(a) * q, p + k, q, 0.6 - 1.5 * max(abs(u - 0.5), abs(v - 0.5)) + 0.4 * ihash(k, round(u * 4), round(v * 3))]; }, 1); }
  growDrift(m, [-1, 0, 1.4, 4.6, 0.3, 1.1, 0, 0], (x, y, z) => abs(z) > 0.6); growDrift(m, [4.4, 0, 0.2, 1.3, 0.34, 1.6, 0, 0]); growDrift(m, [-3, 0, -0.9, 3, 0.22, 0.8, 0, 0], (x, y, z) => abs(z) > 0.5);
  growOver(m, skinL, DE, FI, 170, (x, y, z, t) => y > 0.1); _seed = seed0; return { m, parts: [EX, DE, FI], in: 30 };
}
const W_FTR = /*wgsl*/`
fn SDF(q0: vec3f) -> f32 {
  var q = q0 - vec3f(0., .55, 0.);
  let r1 = rot2(.21) * q.zy; q = vec3f(q.x, r1.y, r1.x);
  let r2 = rot2(-.1) * q.xy; q = vec3f(r2.x, r2.y, q.z);
  let k = smoothstep(-5.6, 1.4, q.x); let h = mix(.2, .78, k); let w = mix(.1, .7, k);
  var d = (length(vec2f(q.y / h, q.z / w)) - 1.) * w * .9;
  d = max(d, max(q.x - 4.35, -4.85 - q.x));
  d = max(d, -sdEll(q - vec3f(.15, .75, 0.), vec3f(.9, .75, .36)));
  let az = abs(q.z); let mid = 1. - .06 * az; let ch = mix(1.15, .52, sat(az / 5.8));
  var wing = sdBox(vec3f(q.x - mid, q.y + .24 - .06 * az, az - 2.9), vec3f(ch, .07, 2.9));
  wing = max(wing, select(-1e3, q.z - 3.6, q.z > 0.));
  d = min(d, wing - .03);
  let o0 = rot2(-.35) * (q.xz - vec2f(4.6, 6.3)); d = min(d, sdBox(vec3f(o0.x + .1, q.y + .42, o0.y), vec3f(.55, .08, 1.05)) - .03);
  d = min(d, sdBox(vec3f(q.x + 4.25, q.y - .07, az - 1.), vec3f(.5, .04, 1.)) - .02);
  d = min(d, sdBox(vec3f(q.x + 4.3, q.y - .75, q.z), vec3f(.5, .68, .05)) - .02);
  d = min(d, sdEll(q - vec3f(-1.5, .62, 0.), vec3f(.65, .36, .36)));
  d = min(d, sdCapsule(q, vec3f(4.45, 0., 0.), vec3f(4.35, 1.4, .6), .08)); d = min(d, sdCapsule(q, vec3f(4.45, 0., 0.), vec3f(3.95, -.75, .5), .08)); d = min(d, sdCapsule(q, vec3f(4.45, 0., 0.), vec3f(3.95, -.1, -1.2), .08));
  d = min(d, sdCyl(vec3f(q.x - 4.55, q.z, q.y).yxz, .18, .25));
  return d;
}
fn MAT(q: vec3f) -> bool { return true; }`;

// ---- the whale fall: a large rorqual that came down on her side. The backbone lies along the bottom, the ribs of the
// upper side arch over it, the skull has rolled free at the head end. x forward, y up
const WBEND = (x) => sin(x * 0.18) * 1.2, WBN = [[2.6, 2.75, 1], [1.85, 2.9, 1], [1.1, 2.95, 1], [0.35, 2.9, 0.62], [-0.4, 2.85, 1], [-1.15, 2.75, 1], [-1.9, 2.6, 1], [-2.65, 2.45, 0.4], [-3.4, 2.25, 1], [-4.15, 2, 0.8], [-4.9, 1.75, 1], [-5.6, 1.5, 0.3]]; // ribs still standing: x, height, how much is left
const wRib = ([x, h], t) => { const a = 0.12 + t * 2.75, k = h * 0.52, z = WBEND(x) + 0.12; return [x - 0.55 * sin(a * 0.9) - 0.2 * t, 0.42 + k * (sin(a) * 1.72 + 0.12 * (1 - cos(a))) - 0.35 * t * t, z - k * 0.86 * (1 - cos(a))]; };
const WJAW = [[[5.2, 0.3, 2.35], [6.6, 0.42, 2.75], [8.4, 0.34, 2.85], [10.2, 0.24, 2.4], [11.7, 0.16, 1.5]], [[4.9, 0.28, -2.3], [6.4, 0.36, -3.0], [8.2, 0.3, -3.35], [10, 0.22, -3.1], [11.6, 0.14, -2.4]]];
const SKM = (() => { const a = 0.22, c = cos(a), s = sin(a); return [1, 0.02, 0, 0, c, s, 0, -s, c, 0, 0.5, 0]; })(); // the skull: tipped a little
const spl = (P, t) => { const n = P.length - 1, x = clamp(t, 0, 1) * n, i = min(floor(x), n - 1), f = x - i, q = (k) => P[clamp(k, 0, n)]; return [0, 1, 2].map((c) => 0.5 * (2 * q(i)[c] + (q(i + 1)[c] - q(i - 1)[c]) * f + (2 * q(i - 1)[c] - 5 * q(i)[c] + 4 * q(i + 1)[c] - q(i + 2)[c]) * f * f + (3 * q(i)[c] - q(i - 1)[c] - 3 * q(i + 1)[c] + q(i + 2)[c]) * f ** 3)); };
// a bone along f(t): a tube whose thickness is r(t) one way and r(t) * flat the other, uneven, closed at both ends
function bone(m, f, r, flat = 1, nu = 14, nv = 9, seed = 1, cut, amp = 0.16, fq = 1) {
  let s = null; const F = Array.from({ length: nu + 1 }, (_, k) => { const t = k / nu, a = f(max(t - 0.02, 0)), b = f(min(t + 0.02, 1)), d = nrm3([b[0] - a[0], b[1] - a[1], b[2] - a[2]]); s = nrm3(crs3(s ? crs3(d, s) : abs(d[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], d)); return [f(t), s, crs3(d, s), d]; });
  plateOf(m, nu, nv, (u, v) => { const k = min(floor(u * nu), nu - 1), w = u * nu - k, A = F[k], B = F[k + 1], p = mix3(A[0], B[0], w), S = mix3(A[1], B[1], w), N = mix3(A[2], B[2], w), a = v * TAU, e = sqrt(max(1 - pow(abs(u * 2 - 1), flat < 0.45 ? 6 : 12), 0)), R = max(r(u) * e, 0.001) * (1 + amp * (fbm(u * 9 * fq + seed, cos(a) * fq, sin(a) * fq, 2) - 0.5)); return [p[0] + (S[0] * cos(a) + N[0] * sin(a) * flat) * R, p[1] + (S[1] * cos(a) + N[1] * sin(a) * flat) * R, p[2] + (S[2] * cos(a) + N[2] * sin(a) * flat) * R, u * nu * 0.2 + seed, a * 0.2, cut ? cut(u, a) : 9]; }, 1);
}
function meshWhale() {
  const seed0 = _seed; rseed(5103); const m = new Hard(), EX = [], DE = [], FI = []; m.i = EX; m.set(BONE, 0.5);
  // ribs: twin-headed at the spine, thickest a third along; some broken short, more lying about
  WBN.forEach((B, k) => { m.set(BONE, rnd()); bone(m, (t) => wRib(B, t * B[2]), (t) => { const q = t * B[2]; return 0.125 * (0.72 + 0.5 * sin(PI * min(q * 1.15 + 0.08, 1))) * (1 - 0.45 * q); }, 0.66, 20, 8, k * 3.1, B[2] < 0.7 ? (u, a) => (0.93 - u) * 3 + 0.3 * sin(a * 3) : 0); const h = wRib(B, 0.015); bone(m, (t) => [h[0] - 0.12 * t, h[1] - 0.05 - 0.3 * t, h[2] + 0.1 - 0.12 * t], () => 0.07, 1, 4, 6, k); });
  for (let k = 0; k < 15; k++) { const x = k < 7 ? rr(-5, 3.4) : rr(-9, 5), z = k < 7 ? WBEND(x) + rr(0.6, 2.2) : WBEND(x) - rr(1, 4.4), a = rr(-0.7, 0.7) + (k < 7 ? PI / 2 : 0), L = rr(1.2, 3), cu = rr(0.5, 1.1), y = rr(0.14, 0.2), g = rr(0.35, 1); if (hypot(x - 2.5, z - 4.8) < 1.4) continue; m.set(BONE, rnd()); bone(m, (t) => { const q = (t - 0.5) * cu, r = L / cu, p = sin(q) * r, o = (cos(q) - 0.9) * r * 0.9; return [x + cos(a) * p - sin(a) * o, y + 0.05 * sin(t * 5) - 0.12 * t * t, z + sin(a) * p + cos(a) * o]; }, (t) => 0.1 * (1 - 0.5 * t), 0.62, 14, 7, k * 2.3 + 40, g < 0.5 ? (u) => (0.7 - u) * 3 : 0); }
  // backbone: a drum per vertebra with raised rims, the arch and blade on top (pointing sideways now), wings to both sides
  for (let k = 0; k <= 31; k++) {
    const t = k / 31, x = 4.4 - 17.6 * pow(t, 0.96), R = mix(0.3, 0.1, pow(t, 1.5)) * (k < 4 ? 0.85 : 1), L = R * (k < 6 ? 0.55 : 0.86), off = ihash(k, 3, 5), astray = k === 13 || k === 22 || k === 27; if (k === 17) continue;
    const z = WBEND(x) + 0.12 + (off - 0.5) * 0.1 + (astray ? 0.75 * (k % 2 ? 1 : -1) : 0), y = max(R * 0.92, 0.3 - 0.12 * t) + 0.03, roll = (astray ? 2.4 : 1.32) + (off - 0.5) * 0.35, yaw = -atan2(WBEND(x + 0.1) - WBEND(x - 0.1), 0.2) + (ihash(k, 1, 2) - 0.5) * (astray ? 2 : 0.16);
    m.at(x, y, z, yaw, astray ? 0.3 : 0, roll, 1, () => {
      m.set(BONE, rnd()); plateOf(m, 12, 16, (u, v) => { const a = v * TAU, q = u * 2 - 1, rm = abs(q) > 0.98 ? 0 : 0.82 + 0.18 * pow(abs(q), 4) + 0.05 * (fbm(k * 3 + q, cos(a) * 2, sin(a) * 2, 2) - 0.5), X = L * (abs(q) > 0.98 ? (q < 0 ? -1 : 1) * 0.97 : q); return [X, sin(a) * R * rm, cos(a) * R * rm * 1.08, a * R, X + k]; });
      const S = R * (k < 26 ? mix(2.1, 1.0, t) : 0.5), sl = 0.35 + 0.3 * t; if (k < 28 && ihash(k, 8, 1) > 0.12) { for (const s of [-1, 1]) bone(m, (t) => [-0.05, R * 0.72 + t * R * 0.75, s * R * 0.42 * (1 - t * 0.85)], () => R * 0.2, 0.7, 5, 6, k); bone(m, (t) => [-sl * R * 1.1 * t, R * 1.35 + t * S, 0], (t) => R * (0.5 + 0.12 * t), 0.2, 8, 10, k + 5, ihash(k, 9, 1) < 0.25 ? (u, a) => (0.6 - u) * 2 + 0.2 * sin(a * 2) : 0); }
      if (k > 5 && k < 27) for (const s of [-1, 1]) if (ihash(k, 6, s + 2) > 0.15) bone(m, (t) => [0.03 * R * t, R * 0.1 - 0.12 * R * t, s * (R * 0.85 + t * R * mix(1.75, 0.6, max(t * 0 + (k - 5) / 22, 0)))], (t) => R * (0.42 + 0.14 * t), 0.2, 8, 10, k + 9);
      if (k > 19 && k < 29) bone(m, (t) => [0.6 * L, -R * 1.05 - t * R * 1.1, 0], (t) => R * 0.34 * (1 - 0.3 * t), 0.35, 5, 7, k + 11);
    });
  }
  // the skull
  m.M = SKM; m.set(BONE, 0.62); const nz = (a, b, c) => fbm(a, b, c, 3) - 0.5;
  // the beak: broad at the root, long and flat, a groove down the middle, seams between its four long bones
  plateOf(m, 44, 36, (u, v) => { const x = 6.4 + 5.5 * u, a = v * TAU, w = 1.2 * pow(1 - u, 0.62) * (1 - 0.18 * sin(PI * u)) + 0.13 * sqrt(max(1 - u, 0)), top = 0.62 * (1 - u) + 0.1 + 0.16 * sin(PI * u), bot = 0.05 + 0.16 * (1 - u), z = w * cos(a), s = sin(a), g = z / 0.13, y0 = 0.25 - 0.42 * u, sm = 0.045 * exp(-(((abs(z) - w * 0.42) / 0.05) ** 2)), y = y0 + (s > 0 ? top * pow(s, 0.8) * (1 - 0.35 * pow(abs(z) / (w + 0.01), 1.6)) - 0.3 * exp(-g * g) * (0.35 + 0.65 * exp(-(((u - 0.13) / 0.16) ** 2))) - sm : -bot * pow(-s, 0.7)); return [x, y + 0.05 * nz(x, z * 2, 3), z, x, z + 5, u > 0.97 ? (1 - u) * 20 - 0.1 : 9]; });
  // braincase: the back shield slopes up and forward to the crown, steep behind, with the opening for the cord
  plateOf(m, 36, 34, (u, v) => { const a = v * TAU, q = u, x0 = 4.55, L = 2.15, X = x0 + L * q, wd = 1.18 * pow(sin(PI * (0.16 + 0.66 * q)), 0.7) * (1 + 0.12 * cos(2 * a)), tp = 1.0 * pow(sin(PI * min(0.12 + 0.62 * q, 1)), 0.9), z = wd * cos(a) * (q < 0.01 ? 0 : 1), s = sin(a), rg = 0.07 * exp(-((z / 0.07) ** 2)) * (s > 0 ? 1 : 0); let y = 0.16 + (s > 0 ? tp * pow(s, 0.85) + rg : 0.42 * s) * (q < 0.01 ? 0 : 1); return [X + (q < 0.12 ? -0.05 * (1 - q / 0.12) : 0), y + 0.07 * nz(X * 1.5, z * 1.5, 9), z, X * 1.2, z + 3]; });
  m.set(CLOTH, 0.99); m.lathe([[0.2, 0], [0.19, 0.03], [0, 0.035]], [4.5, 0.34, 0], nrm3([-1, 0.12, 0]), 14); m.set(BONE, 0.7); for (const s of [-1, 1]) bone(m, (t) => [4.6 - 0.26 * t, 0.16, s * 0.27], (t) => 0.21 * (1 - 0.2 * t), 1.1, 7, 10, s + 4); m.lathe([[0.27, 0], [0.26, 0.05], [0.2, 0.06]], [4.49, 0.34, 0], nrm3([-1, 0.12, 0]), 16);
  for (const s of [-1, 1]) {
    // the plate over the eye, thin and drooping at its end; the cheek's heavy corner; the bar between them, cut by the socket
    plateOf(m, 16, 18, (u, v) => { const a = v * TAU, o = u, z = 0.75 + 1.35 * o, w = 0.62 * (1 - 0.35 * o) * sqrt(max(1 - pow(o, 9), 0)), th = 0.17 * (1 - 0.55 * o) * sqrt(max(1 - pow(o, 9), 0)); return [6.35 + 0.35 * o + w * cos(a), 0.62 - 0.5 * o * o + th * sin(a) - (sin(a) < 0 ? 0.0 : 0) + 0.12 * (1 - o) * cos(a), s * z, z * 2, a * 0.4 + 7]; }, s > 0 ? 1 : 0);
    bone(m, (t) => [5.05 + 0.95 * t, 0.2 - 0.32 * sin(PI * t * 0.8) - 0.1 * t, s * (1.05 + 0.72 * sin(PI * min(0.25 + t * 0.55, 1)))], (t) => 0.36 * (1 - 0.55 * t), 0.8, 12, 12, 20 + s); bone(m, (t) => [4.95 + 0.1 * t, 0.25 - 0.72 * t, s * (1.05 + 0.28 * t)], (t) => 0.3 * (1 - 0.3 * t), 0.75, 8, 10, 30 + s); m.set(BONE, 0.85); bone(m, (t) => [5.6 + 0.3 * t, -0.22, s * 0.62], () => 0.17, 0.8, 7, 9, 12 + s); m.set(BONE, 0.7);
  }
  m.M = null; // lower jaws: bowed outwards, the joint a round knob, a small hook of bone before it
  WJAW.forEach((J, k) => { m.set(BONE, 0.3 + k * 0.3); bone(m, (t) => spl(J, t), (t) => 0.235 * (1 + 0.45 * exp(-((t / 0.06) ** 2))) * (1 - 0.42 * t), 0.72, 34, 12, 50 + k); const h = spl(J, 0.13); bone(m, (t) => [h[0] + 0.1 * t, h[1] + 0.1 + 0.34 * t, h[2] - (k ? -1 : 1) * 0.12 * t], (t) => 0.11 * (1 - 0.6 * t), 0.4, 5, 7, k); });
  // shoulder blade and the flipper's bones in their old order on the sand
  m.at(1.4, 0.2, 2.6, 0.5, 0.1, 0.12, 1, () => { m.set(BONE, 0.45); plateOf(m, 14, 10, (u, v) => { const a = (u - 0.5) * 1.9, r = 0.18 + v * 0.95; return [cos(a) * r - 0.4, 0.06 * sin(PI * v) + 0.03 * cos(a * 6) * v, sin(a) * r * 1.1, r, a, 1 - v * 0.9 + 0.35 * sin(a * 7)]; }); });
  { const O = [0.35, 0.2, 3.0], dir = (a) => [cos(a), sin(a)], seg = (a, r0, r1, w, th, n) => { const [c, d] = dir(a); m.set(BONE, rnd()); bone(m, (t) => [O[0] + c * mix(r0, r1, t) - d * w, O[1] - 0.02, O[2] + d * mix(r0, r1, t) + c * w], (t) => th * (0.72 + 0.4 * (2 * t - 1) ** 2), 0.7, 7, 8, n); }; seg(2.35, 0, 0.55, 0, 0.16, 1); seg(2.35, 0.62, 1.4, 0.13, 0.09, 2); seg(2.35, 0.62, 1.35, -0.13, 0.08, 3); for (let f = 0; f < 4; f++) for (let j = 0; j < 5 - (f === 0 || f === 3 ? 2 : 0); j++) if (rnd() > 0.12) seg(2.2 + f * 0.1 + rr(-0.02, 0.02), 1.6 + j * 0.3, 1.84 + j * 0.3, 0, 0.055 - j * 0.006, 4 + f * 5 + j); }
  for (let k = 0; k < 46; k++) { const x = rr(-13, 11), z = WBEND(min(x, 5)) + rr(-1, 1) * 3.4; if (hypot(x - 2.5, z - 4.8) < 0.8) continue; m.set(BONE, rnd()); const a = rnd() * TAU, L = rr(0.06, 0.3); bone(m, (t) => [x + cos(a) * L * t, 0.16 + 0.02 * sin(t * 4), z + sin(a) * L * t], () => rr(0.02, 0.022) + L * 0.1, 0.7, 4, 6, k); }
  // ---- what lives on it: tufts of bone worms, anemones, brittle stars, hagfish, mats round the bones
  const bones = [...EX]; m.i = DE; const worms = (p, n, c) => { const [s, t] = frame3(n); for (let k = 0; k < c; k++) { const q = onP(p, s, t, n, rr(-0.07, 0.07), rr(-0.07, 0.07), -0.01), h = rr(0.035, 0.08), e = onP(q, s, t, n, rr(-0.02, 0.02), rr(-0.02, 0.02), h); m.set(GROW, GHUE.white); m.tube([q, e], 0.003, 4); m.set(GROW, GHUE.coral); for (let j = 0; j < 4; j++) { const a = j / 4 * TAU + k; m.tube([e, onP(e, s, t, n, cos(a) * 0.02, sin(a) * 0.02, 0.028)], (t) => 0.0035 * (1 - 0.6 * t), 3); } } };
  overMesh(m, bones, round(420 * GAMT), (x, y) => y > 0.16, (p, n) => { if (n[1] < -0.5) return; const c = fbm(p[0] * 0.8, p[1] * 0.8, p[2] * 0.8, 2); m.i = FI; if (c > 0.46) worms(p, n, 5 + rnd() * 9 | 0); });
  overMesh(m, bones, round(210 * GAMT), (x, y) => y > 0.12, (p, n) => { const u = rnd(); m.i = u < 0.4 ? FI : DE; if (u < 0.4) growBarnacles(m, p, n, 0.1, 7); else if (u < 0.75) growCushion(m, p, n, rr(0.03, 0.09), rnd() < 0.5 ? GHUE.white : GHUE.yellow); else if (n[1] > 0) growSponge(m, p, n, rr(0.08, 0.2), GHUE.white); });
  const star = (p, n, r) => { const [s, t] = frame3(n); m.set(GROW, rnd() < 0.5 ? GHUE.orange : GHUE.white); growRings(m, p, n, [[r * 0.2, 0], [r * 0.18, r * 0.08], [r * 0.04, r * 0.1]], 8, 0.1, sd3()); for (let k = 0; k < 5; k++) { const a = k / 5 * TAU + rnd() * 0.3, w = rr(-1, 1); m.tube([0, 0.3, 0.6, 1].map((q) => { const b = a + w * q * 0.9; return onP(p, s, t, n, cos(b) * r * q, sin(b) * r * q, 0.012 + 0.03 * r * sin(q * 7 + k)); }), (q) => r * 0.05 * (1 - 0.8 * q), 5); } };
  m.i = FI; overMesh(m, bones, round(60 * GAMT) + 6, (x, y) => y > 0.12, (p, n) => { if (n[1] > 0.2) star(p, n, rr(0.08, 0.2)); }); for (let k = 0; k < 30 * GAMT; k++) { const x = rr(-12, 11), z = WBEND(min(x, 5)) + rr(-3.6, 3); star([x, 0.165, z], [0, 1, 0], rr(0.08, 0.17)); }
  for (const [x, z, w, y] of [[5.9, 1.7, 0.4, 0.5], [2.2, -0.4, 2, 0.24], [-2.6, 0.9, 4, 0.2], [7.4, -1.6, 1, 0.2]]) { m.i = DE; m.set(CLOTH, 0.16); m.tube(Array.from({ length: 12 }, (_, k) => { const t = k / 11; return [x + 0.5 * t + 0.1 * sin(t * 9 + w), y + 0.05 * sin(t * 5 + w), z + 0.16 * cos(t * 8 + w)]; }), (t) => 0.034 * sqrt(sin(PI * (0.08 + 0.9 * t))), 7); }
  _seed = seed0; return { m, parts: [EX, DE, FI], in: 26 };
}
const wcaps = (L) => `array<vec4f, ${L.length * 2}>(${L.map(([a, b, r]) => wv4([...a, r, ...b, 0])).join(', ')})`;
const W_WHALE = (() => {
  const L = []; WBN.forEach((B) => { const n = B[2] < 0.7 ? 3 : 6; for (let k = 0; k < n; k++) L.push([wRib(B, k / n * B[2]), wRib(B, (k + 1) / n * B[2]), 0.1]); }); WJAW.forEach((J) => { for (let k = 0; k < 5; k++) L.push([spl(J, k / 5), spl(J, (k + 1) / 5), 0.2 - k * 0.02]); });
  return `const NC = ${L.length}; const CP = ${wcaps(L)};` + /*wgsl*/`
fn SDF(q: vec3f) -> f32 {
  let bend = sin(q.x * .18) * 1.2 + .12; var d = 1e3;
  let t = clamp((4.4 - q.x) / 17.6, 0., 1.); let R = mix(.3, .1, pow(t, 1.5));
  d = sdBox(q - vec3f(clamp(q.x, -13.1, 4.6), max(R * .92, .3 - .12 * t), bend + R * .8), vec3f(.05, R * .9, R * 1.7)) - .04;
  for (var k = 0; k < NC; k++) { let a = CP[k * 2]; let b = CP[k * 2 + 1]; if (q.x < min(a.x, b.x) - .9 || q.x > max(a.x, b.x) + .9) { continue; } d = min(d, sdCapsule(q, a.xyz, b.xyz, a.w)); }
  var s = q - vec3f(0., .5, 0.); let r = rot2(.22) * s.zy; s = vec3f(s.x, r.y, r.x); // skull
  let u = clamp((s.x - 6.4) / 5.5, 0., 1.);
  d = min(d, sdEll(s - vec3f(5.75, .3, 0.), vec3f(1.2, .85, 1.15)));
  d = min(d, sdBox(s - vec3f(clamp(s.x, 6.2, 11.7), .42 - .55 * u, 0.), vec3f(.05, .27 * (1. - u) + .06, 1.1 * pow(1. - u, .62) + .08)) - .05);
  d = min(d, sdBox(vec3f(s.x - 6.5, s.y - .45, abs(s.z) - 1.4), vec3f(.4, .08, .6)) - .08); d = min(d, sdCapsule(vec3f(s.xy, abs(s.z)), vec3f(5.1, .1, 1.2), vec3f(5.9, -.15, 1.65), .27));
  return d;
}
fn MAT(q: vec3f) -> bool { return false; }`; })();

// ---- the temple: every course laid block by block, each block worn and chipped its own way. y up from the ground
// a block with worn edges: rounded, bitten into by noise. o: { q: chip size, M: seen from below too }
let STM = MARBLE; // what the next blocks are made of (land.js has its own materials)
let STN = null; // the shade of the next block, when it is not left to chance
function stone(m, x0, y0, z0, x1, y1, z1, chip = 0.05, faces = 'xXYzZ', lite = LV > 0) {
  const lo = [x0, y0, z0], hi = [x1, y1, z1], sd = rnd() * 99, sz = [x1 - x0, y1 - y0, z1 - z0], cap = min(...sz) * 0.42; m.set(STM, STN ?? rnd());
  const T = sz.map((l) => { const e = min(0.13, l * 0.24), n = clamp(round((l - 2 * e) / (lite ? 1.2 : 0.62)), 1, 5), t = lite ? [0, e] : [0, e * 0.4, e]; for (let k = 1; k < n; k++) t.push(e + (l - 2 * e) * k / n); t.push(l - e); if (!lite) t.push(l - e * 0.4); t.push(l); return t; });
  for (const f of faces) {
    const ax = 'xyz'.indexOf(f.toLowerCase()), top = f < 'a', a = (ax + 1) % 3, b = (ax + 2) % 3, A = T[a], B = T[b], id = [];
    for (let j = 0; j < B.length; j++) for (let i = 0; i < A.length; i++) {
      const p = [0, 0, 0]; p[ax] = top ? hi[ax] : lo[ax]; p[a] = lo[a] + A[i]; p[b] = lo[b] + B[j];
      const bite = max(fbm(p[0] * 1.7 + sd, p[1] * 1.7, p[2] * 1.7, 3) - 0.44, 0) * 7, r = min(0.018 + chip * (0.35 + bite), cap), q = p.map((v, k) => clamp(v, lo[k] + r, hi[k] - r)), d = p.map((v, k) => v - q[k]), l = hypot(...d), w = r / l, n = d.map((v) => v / l), o = 0.02 * (fbm(p[0] * 2.3, p[1] * 2.3 + sd, p[2] * 2.3, 2) - 0.5);
      id.push(m.v(q[0] + d[0] * w + n[0] * o, q[1] + d[1] * w + n[1] * o, q[2] + d[2] * w + n[2] * o, n[0], n[1], n[2], p[a], p[b]));
    }
    const W = A.length; for (let j = 0; j < B.length - 1; j++) for (let i = 0; i < W - 1; i++) { const k = j * W + i; if (top) m.i.push(id[k], id[k + 1], id[k + W + 1], id[k], id[k + W + 1], id[k + W]); else m.i.push(id[k], id[k + W], id[k + W + 1], id[k], id[k + W + 1], id[k + 1]); }
  }
}
// a plain box of stone where only High has the worn block; the run of random numbers stays as it was
function stoneBox(m, x0, y0, z0, x1, y1, z1, bevel = 0.02, chip = 0.05, faces = 'xXyYzZ', lite = false) { if (LV) { m.box(x0, y0, z0, x1, y1, z1, bevel); return; } const s = _seed; STN = m.rn; stone(m, x0, y0, z0, x1, y1, z1, chip, faces, lite); STN = null; _seed = s; }
// the same, broken across: two pieces a little apart, one sunk or tilted
function stoneBroken(m, x0, y0, z0, x1, y1, z1, chip, faces) {
  const lx = x1 - x0 > z1 - z0, t = rr(0.35, 0.65), c = lx ? mix(x0, x1, t) : mix(z0, z1, t), g = rr(0.012, 0.04), tl = rr(0.01, 0.03) * (rnd() < 0.5 ? 1 : -1);
  if (lx) { stone(m, x0, y0, z0, c - g, y1, z1, chip, faces); m.at(c, y0, (z0 + z1) / 2, tl, -abs(tl) * 0.6, 0, 1, () => stone(m, g, 0, z0 - (z0 + z1) / 2, x1 - c, y1 - y0, z1 - (z0 + z1) / 2, chip, faces)); }
  else { stone(m, x0, y0, z0, x1, y1, c - g, chip, faces); m.at((x0 + x1) / 2, y0, c, tl, 0, abs(tl) * 0.6, 1, () => stone(m, x0 - (x0 + x1) / 2, 0, g, x1 - (x0 + x1) / 2, y1 - y0, z1 - c, chip, faces)); }
}
// a drum of a fluted column from height 0 to h along y: r0, r1 its radii, wear at its two edges, jag: how broken its top is
function drum(m, r0, r1, h, jag = 0, tilt = [0, 0]) {
  const sd = rnd() * 99, NU = LV ? 60 : 80, prof = [0, 0.05, 0.5, 0.95, 1]; m.set(MARBLE);
  const R = (a, v) => { const y = v * h, e = min(y, h - y), fl = 0.035 * (0.5 - 0.5 * cos(a * 20)) ** 0.7, b = max(fbm(cos(a) * 1.6 + sd, y * 1.3, sin(a) * 1.6, 3) - 0.47, 0); return mix(r0, r1, v) - fl * (1 - min(b * 4, 0.8)) - 0.35 * b * exp(-e * 7) - 0.10 * b - 0.012 * exp(-e * 40); }, top = (a, r) => jag ? tilt[0] * cos(a) * r + tilt[1] * sin(a) * r + jag * (fbm(cos(a) * r * 3 + sd, 2, sin(a) * r * 3, 3) - 0.5) : 0;
  const n = jag ? 6 : 4; plateOf(m, NU, n, (u, v) => { const a = u * TAU, k = min(floor(v * 4), 3), w = jag ? v : mix(prof[k], prof[k + 1], v * 4 - k), r = R(a, w); return [cos(a) * r, w * (h + top(a, r)), sin(a) * r, a * 0.6, w * h]; }, 1);
  for (const [v, f] of [[1, 1], [0, 0]]) plateOf(m, 20, jag && v ? 5 : 2, (u, w) => { const a = u * TAU, r = R(a, v) * (1 - w); return [cos(a) * r, v * h + (v ? top(a, r) : 0), sin(a) * r, cos(a) * r, sin(a) * r]; }, f ? 1 : 0);
}
const TCOL = { '-3,-1': 2.2, '-2,-1': 6.4, '-1,-1': 1.4, '0,-1': 4.8, '1,-1': 7.1, '2,-1': 3.1, '3,-1': 1.9, '1,1': 5.6, '2,1': 2.6, '3,1': 6.8 }; // broken columns: bay, side -> height left; the other four carry the architrave
const colH = (c, s) => TCOL[`${c},${s}`] ?? 9;
// the colossal head: its face, from the direction looked in (x forward, y up, z to its left)
function headR(d) {
  const [x, y, z] = d, f = max(x, 0), G = (Y, Z, sy, sz) => exp(-(((y - Y) / sy) ** 2) - ((z - Z) / sz) ** 2) * sstep(0.1, 0.5, x), az = abs(z), k = 1 / sqrt((x / 1.42) ** 2 + (y / 1.9) ** 2 + (z / 1.42) ** 2); let o = 0;
  const cu = atan2(az, x); if (cu > 1.2 || y > 0.62 + 0.1 * cos(z * 3)) { const h = sstep(1.2, 1.34, cu) + sstep(0.62, 0.72, y); o += min(h, 1) * (0.1 + 0.055 * sin(y * 26 + 2 * sin(cu * 9)) * sin(cu * 19 + y * 3)); } // hair, in rows of curls
  o += 0.075 * exp(-(((y - 0.655 - 0.1 * cos(z * 3)) / 0.035) ** 2)); // the band round it
  o += 0.13 * G(0.36, 0.27, 0.07, 0.2) * 1 + 0.13 * G(0.36, -0.27, 0.07, 0.2) - 0.23 * G(0.24, 0.27, 0.09, 0.15) - 0.23 * G(0.24, -0.27, 0.09, 0.15) + 0.15 * G(0.215, 0.27, 0.055, 0.1) + 0.15 * G(0.215, -0.27, 0.055, 0.1); // brows, sockets, eyes
  const nl = y < 0.33 && y > -0.2 ? sstep(-0.2, -0.13, y) * mix(0.39, 0.13, sstep(-0.13, 0.33, y)) : 0; o += nl * exp(-((z / mix(0.12, 0.07, sstep(-0.12, 0.2, y))) ** 2)) * f * 1.15 * (y < -0.05 ? 0.7 : 1); // the nose, its tip knocked off
  o += 0.07 * G(-0.02, 0.36, 0.17, 0.15) + 0.07 * G(-0.02, -0.36, 0.17, 0.15) + 0.14 * G(-0.33, 0, 0.045, 0.2) + 0.16 * G(-0.44, 0, 0.05, 0.16) - 0.13 * G(-0.385, 0, 0.018, 0.2) - 0.05 * G(-0.52, 0, 0.045, 0.15) + 0.17 * G(-0.66, 0, 0.1, 0.18); // cheeks, lips, chin
  o -= 0.16 * sstep(-0.55, -0.95, y) * sstep(0.3, -0.4, x) + 0.1 * sstep(0.2, 0.5, az) * sstep(-0.35, -0.7, y); // jaw, nape
  const e = fbm(x * 5 + 3, y * 5, z * 5, 3) - 0.5, b = max(fbm(x * 2.1 + 9, y * 2.1, z * 2.1 + 4, 3) - 0.56, 0); return k * 1 + o * 1.35 + 0.03 * e - 0.9 * b; // years of water; pieces gone
}
const THD = [cos(0.5), 0, -sin(0.5), 0, 1, 0, sin(0.5), 0, cos(0.5), -20, 1.6, 4]; // where the head stands
function meshTemple() {
  const seed0 = _seed; rseed(5104); const m = new Hard(), EX = [], DE = [], FI = [], up = [0, 1, 0]; m.i = EX;
  const clear = (x, z) => hypot(x, z) < 1.2; // the relic lies here
  // the steps: blocks round the rim of each, broken here and there, one or two gone
  for (const [X, Z, y0, y1, D] of [[16.08, 10.08, -0.6, 1.08, 1.6], [14.65, 8.65, 0.95, 1.65, 1.55], [13.24, 7.24, 1.5, 2.14, 1.3]]) for (const s of [-1, 1]) {
    for (let x = -X; x < X - 0.1;) { let l = rr(1.7, 2.9); if (X - x - l < 1.2) l = X - x; const a = rnd(), z0 = s > 0 ? Z - D : -Z, dn = a < 0.08 ? rr(0.03, 0.1) : rr(0, 0.014), F = s > 0 ? 'xXYZ' : 'xXYz'; (a > 0.86 ? stoneBroken : stone)(m, x + 0.006, y0 - dn, z0, x + l - 0.006, y1 - dn, z0 + D, a < 0.3 ? 0.12 : 0.045, F); x += l; }
    for (let z = -Z + D; z < Z - D - 0.1;) { let l = rr(1.7, 2.9); if (Z - D - z - l < 1.2) l = Z - D - z; const a = rnd(), x0 = s > 0 ? X - D : -X, dn = a < 0.08 ? rr(0.03, 0.1) : rr(0, 0.014), F = s > 0 ? 'XYzZ' : 'xYzZ'; (a > 0.86 ? stoneBroken : stone)(m, x0, y0 - dn, z + 0.006, x0 + D, y1 - dn, z + l - 0.006, a < 0.3 ? 0.12 : 0.045, F); z += l; }
  }
  // the floor: paving, cracked and heaved, a few slabs gone to the bedding below
  const PX = 11.94, PZ_ = 5.94; m.set(SAND, 0.4); m.quad([-PX, 1.9, PZ_], [PX, 1.9, PZ_], [PX, 1.9, -PZ_], [-PX, 1.9, -PZ_]);
  for (let j = 0; j < 6; j++) for (let k = 0; k < 11; k++) { const l = PX * 2 / 11, w = PZ_ * 2 / 6, x = -PX + (k + (j & 1 ? 0.0 : 0)) * l, z = -PZ_ + j * w, a = rnd(), near = clear(x + l / 2, z + w / 2) || hypot(x + l / 2, z + w / 2) < 2.4; if (a < 0.05 && !near) continue; const dn = near ? 0 : rr(-0.012, 0.03); (a > 0.72 ? stoneBroken : stone)(m, x + 0.012, 1.7 - dn, z + 0.012, x + l - 0.012, 2.135 - dn, z + w - 0.012, a > 0.6 ? 0.07 : 0.03, 'xXYzZ'); }
  // columns: base, drums, and on the four that stand whole a capital
  for (let c = -3; c <= 3; c++) for (const s of [-1, 1]) {
    const X = c * 4, Z = s * 5.4, H = colH(c, s), full = H === 9; stone(m, X - 0.95, 2.1, Z - 0.95, X + 0.95, 2.4, Z + 0.95, 0.07); m.set(MARBLE); m.lathe([[0.9, 0], [0.92, 0.07], [0.88, 0.15], [0.78, 0.18], [0.76, 0.21], [0.72, 0.24]], [X, 2.38, Z], up, 28);
    let y = 2.6; const E = 2.1 + H - (full ? 0.55 : 0); for (let k = 0; y < E - 0.05; k++) { let h = rr(1.25, 1.75); if (E - y - h < 0.7) h = E - y; const r = (Y) => 0.68 - 0.09 * pow((Y - 2.1) / 9, 1.4), last = !full && y + h > E - 0.05; m.at(X + rr(-0.02, 0.02) * k, y, Z + rr(-0.02, 0.02) * k, rnd() * 0.05, 0, 0, 1, () => drum(m, r(y), r(y + h), h - 0.012, last ? 0.5 : 0, last ? [-0.35, 0.25] : [0, 0])); y += h; }
    if (full) { m.set(MARBLE); m.lathe([[0.58, 0], [0.62, 0.03], [0.62, 0.06], [0.59, 0.08], [0.66, 0.13], [0.8, 0.22], [0.9, 0.31], [0.92, 0.34]], [X, 10.55, Z], up, 32); stone(m, X - 0.97, 10.88, Z - 0.97, X + 0.97, 11.5, Z + 0.97, 0.08, 'xXyYzZ'); }
  }
  // architrave over them, the carved band above it broken off after two bays
  for (const [a, b, br] of [[-13.2, -8.02, 0], [-7.98, -4.02, 1], [-3.98, 1.2, 0]]) for (const s of [0, 1]) (br && s ? stoneBroken : stone)(m, a + 0.01, 11.5, 5.4 + (s ? 0.01 : -0.9), b - 0.01, 12.4, 5.4 + (s ? 0.9 : -0.01), 0.1, 'xXyYzZ');
  m.set(MARBLE); for (const s of [-1, 1]) for (let x = -12.8; x < 0.9; x += 0.42) if (rnd() > 0.18) { const Z = 5.4 + s * 0.91, w = 0.15; m.set(MARBLE); for (const [a, b, c, d] of [[-w, 0.1, w, 0.16], [-w, 0.3, w, 0.36], [-w, 0.16, -w + 0.06, 0.3], [w - 0.06, 0.16, w, 0.24], [-0.03, 0.2, 0.03, 0.3]]) m.box(x + a, 11.72 + b, Z - 0.03, x + c, 11.72 + d, Z + 0.03, 0.02); }
  for (const s of [-1, 1]) for (let k = 0; k < 6; k++) { const x = -12.7 + k * 1.35, Z = 5.4 + s * 0.42; if (k === 5 && s > 0) continue; stone(m, x, 12.4, Z - 0.42, x + 0.62, 13.15, Z + 0.42, 0.06, 'xXYzZ'); m.set(MARBLE); for (const g of [0.14, 0.31, 0.48]) m.box(x + g - 0.045, 12.5, Z + s * 0.42 - 0.02, x + g + 0.045, 13.0, Z + s * 0.42 + 0.035, 0.03); if (k < 5) { stone(m, x + 0.64, 12.4, Z - 0.34, x + 1.33, 13.1, Z + 0.34, 0.09, 'xXYzZ'); tRelief(m, x + 0.98, 12.74, Z + s * 0.35, s, 0.26, k + (s > 0 ? 9 : 0)); } }
  // fallen: two columns lying as their drums rolled, single drums, blocks, a piece of the carved band
  for (const [A, B, r, n] of [[[3, 0.45, -12.5], [11, 0.5, -15], 0.62, 6], [[-9, 0.5, 12.2], [-15.5, 0.4, 16], 0.6, 5]]) for (let k = 0; k < n; k++) { const p = mix3(A, B, k / n), dx = B[0] - A[0], dz = B[2] - A[2], l = hypot(dx, dz) / n; m.at(p[0] + rr(-0.1, 0.1), p[1] + rr(-0.04, 0.02), p[2] + rr(-0.12, 0.12), atan2(-dz, dx) + rr(-0.07, 0.07), -PI / 2, rr(0, 3), 1, () => drum(m, r + 0.02 - k * 0.012, r + 0.008 - k * 0.012, l - 0.05, k === n - 1 ? 0.4 : 0, [0.2, 0.1])); }
  m.at(14.5, 0, 12, 0.3, 0.03, 0.02, 1, () => drum(m, 0.68, 0.67, 1.08)); m.at(16.2, 0, 9.6, 1, -0.02, 0.06, 1, () => drum(m, 0.66, 0.65, 0.9, 0.25, [0.1, 0.05]));
  m.at(-17, 0.5, -6, 0.0, 0.03, 0, 1, () => { stone(m, -1.28, -0.7, -0.88, 1.28, 0.66, 0.88, 0.14); for (const [x, y] of [[-0.6, 0.12], [0.6, 0.12]]) tRelief(m, x, y, -0.86, -1, 0.5, x > 0 ? 3 : 5); }); m.at(18, 0.4, -3, 0, 0, 0, 1, () => stoneBroken(m, -0.98, -0.6, -1.48, 0.98, 0.53, 1.48, 0.12));
  for (let k = 0; k < 34; k++) { const a = rnd() * TAU, d = rr(0, 1), X = cos(a) * (17.2 + d * 4), Z = sin(a) * (11.2 + d * 5); if (hypot(X + 17.2, Z - 6.5) < 1.3 || abs(Z) < 10.3 && abs(X) < 16.4 || hypot(X + 20, Z - 4) < 2) continue; const w = rr(0.12, 0.5); m.at(X, w * 0.25, Z, rnd() * 6, rr(-0.4, 0.4), rr(-0.4, 0.4), 1, () => stone(m, -w, -w * 0.7, -w * 0.7, w, w * 0.6, w * 0.7, w * 0.22, 'xXyYzZ')); }
  // the head
  m.M = THD; m.set(MARBLE, 0.45); plateOf(m, LV ? 80 : 128, LV ? 52 : 84, (u, v) => { const a = u * TAU, b = -PI / 2 + v * PI, d = [cos(b) * cos(a), sin(b), cos(b) * sin(a)], r = headR(d); return [d[0] * r, d[1] * r, d[2] * r, a * 1.5, b * 1.6]; }, 1); m.M = null;
  const work = [...EX]; for (const d of [[-19.2, 0, 4.8, 3.2, 0.5, 2.6, 0, 0], [7, 0, -11.2, 8, 0.45, 1.6, 0, 0], [-6, 0, 11.4, 9, 0.4, 1.7, 0, 0], [16.6, 0, 1, 1.4, 0.4, 6, 0, 0], [9, 2.1, 3.6, 2.6, 0.14, 1.5, 0, 0], [-7, 2.1, -3.2, 3.4, 0.16, 1.8, 0, 0]]) growDrift(m, d, d[0] === -19.2 ? (x, y, z) => hypot(x + 17.2, z - 6.5) > 0.9 : null);
  growOver(m, work, DE, FI, 2300, (x, y, z, t) => t !== SAND && y > 0.1 && !clear(x, z), (p) => p[1] < 2 || abs(p[2]) > 5 ? 1 : 0.55);
  m.i = DE; for (let k = 0; k < 90 * GAMT; k++) { const s = rnd() < 0.5 ? 1 : -1; growWeed(m, [rr(-13, 1), 11.5, 5.4 + s * 0.88], [0, 0, s], rr(0.4, 1.7), 3 + rnd() * 3 | 0); }
  _seed = seed0; return { m, parts: [EX, DE, FI], in: 40 };
}
// a figure in low relief on a face looking along z (s): worn to a few soft shapes. k picks the pose
function tRelief(m, x, y, z, s, h, k) {
  m.set(MARBLE); const el = (a, b, rx, ry, t = 0) => plateOf(m, 8, 4, (u, v) => { const A = u * TAU, r = 1 - v, X = cos(A) * r * rx, Y = sin(A) * r * ry; return [x + (a + X * cos(t) - Y * sin(t)) * h * s, y + (b + X * sin(t) + Y * cos(t)) * h, z + s * 0.055 * h / 0.26 * sqrt(1 - r * r), X, Y]; }, 0), f = k % 4;
  if (f < 2) { const d = f ? 1 : -1; el(0.05 * d, 0.72, 0.15, 0.18); el(0, 0.25, 0.2, 0.36, 0.1 * d); el(-0.12 * d, -0.45, 0.11, 0.45, 0.25 * d); el(0.22 * d, -0.42, 0.11, 0.45, -0.35 * d); el(0.38 * d, 0.42, 0.08, 0.34, -1.1 * d); el(-0.32 * d, 0.2, 0.08, 0.32, 0.5 * d); }
  else if (f === 2) { el(0, 0, 0.75, 0.24, 0.12); el(0.66, 0.22, 0.24, 0.17, 0.4); el(-0.75, 0.05, 0.1, 0.36, 0.7); el(-0.78, 0.1, 0.09, 0.3, -0.8); el(0.05, 0.3, 0.1, 0.22, 0.5); } // a dolphin
  else { el(-0.2, 0, 0.5, 0.28); el(0.42, 0.42, 0.13, 0.4, -0.5); el(0.62, 0.72, 0.21, 0.12, -0.2); for (const a of [-0.55, -0.32, 0.02, 0.2]) el(a, -0.5, 0.07, 0.42, a * 0.4); } // a horse
}
const W_TEMPLE = (() => { const C = []; for (let c = -3; c <= 3; c++) for (const s of [-1, 1]) C.push(colH(c, s)); return `const TH = array<f32, 14>(${C.map((v) => v.toFixed(2)).join(', ')});` + /*wgsl*/`
fn SDF(q: vec3f) -> f32 {
  var d = sdBox(q - vec3f(0., .2, 0.), vec3f(16., .8, 10.)) - .06;
  d = min(d, sdBox(q - vec3f(0., 1.2, 0.), vec3f(14.6, .4, 8.6)) - .04);
  d = min(d, sdBox(q - vec3f(0., 1.8, 0.), vec3f(13.2, .3, 7.2)) - .03);
  let ci = clamp(round(q.x / 4.), -3., 3.);
  let cx = q.x - ci * 4.; let sd = select(0., 1., q.z > 0.); let cz = abs(q.z) - 5.4;
  let hgt = TH[i32((ci + 3.) * 2. + sd)]; let full = hgt == 9.;
  var col = max(length(vec2f(cx, cz)) - .66 + .09 * pow(sat((q.y - 2.1) / 9.), 1.4), abs(q.y - (2.1 + hgt * .5)) - hgt * .5);
  col = max(col, select(q.y - (2.1 + hgt) + .35 * cx - .25 * (q.z - select(-5.4, 5.4, q.z > 0.)), -1e3, full));
  col = min(col, sdBox(vec3f(cx, q.y - 2.35, cz), vec3f(.92, .22, .92)));
  col = min(col, select(1e3, sdBox(vec3f(cx, q.y - 11.2, cz), vec3f(.94, .3, .94)), full));
  d = min(d, col);
  d = min(d, sdBox(q - vec3f(-6., 11.95, 5.4), vec3f(7.2, .45, .9))); d = min(d, sdBox(q - vec3f(-8.95, 12.76, 5.4), vec3f(3.75, .36, .8)));
  d = min(d, sdCapsule(q, vec3f(3.2, .45, -12.55), vec3f(10.4, .5, -14.8), .62));
  d = min(d, sdCapsule(q, vec3f(-9.2, .5, 12.3), vec3f(-15., .4, 15.7), .58));
  d = min(d, sdCyl(q - vec3f(14.5, .55, 12.), .68, .55));
  d = min(d, sdCyl(q - vec3f(16.2, .45, 9.6), .66, .45));
  d = min(d, sdBox(q - vec3f(-17., .5, -6.), vec3f(1.2, .6, .8)) - .06);
  d = min(d, sdBox(q - vec3f(18., .4, -3.), vec3f(.9, .45, 1.4)) - .06);
  var hq = q - vec3f(-20., 1.6, 4.);
  let hr = rot2(.5) * hq.xz; hq = vec3f(hr.x, hq.y, hr.y);
  d = min(d, sdEll(hq, vec3f(1.5, 1.9, 1.48))); d = min(d, sdCapsule(hq, vec3f(1.45, .25, 0.), vec3f(1.62, -.15, 0.), .16));
  return d;
}
fn MAT(q: vec3f) -> bool { return false; }`; })();

// ---- the anchor field: an admiralty anchor, its chain and six guns, iron that has swollen into lumpy concretion and
// sunk halfway into the bottom
const GUNS = [[-9, 8, 0.5, 0.06], [6.4, 9.2, 2.4, -0.05], [13.2, 4.4, 1.2, 0.1], [-6.2, -2.7, 2.95, -0.04], [1.6, 15.4, 1.9, 0.03], [-12.4, 17.6, 4.1, 0.08]]; // x, z, heading, tilt
const chainAt = (k) => [3.9 + k * 0.42, 0.13 + 0.05 * sin(k * 1.9), sin(k * 0.15) * 1.5]; // the links, a little one-sided
function meshAnchor() {
  const seed0 = _seed; rseed(5105); const m = new Hard(), EX = [], DE = [], FI = []; m.i = EX;
  const iron = (f, r, flat, nu, nv, sd, amp = 0.55, fq = 1.6) => { m.set(RUST, rnd()); bone(m, f, r, flat, LV ? ceil(nu * 0.7) : nu, LV ? max(ceil(nv * 0.75), 5) : nv, sd, 0, amp, fq); }, line = (a, b) => (t) => mix3(a, b, t);
  iron(line([-3.2, 0.22, 0], [3.35, 0.3, 0]), (t) => 0.27 - 0.07 * t, 0.85, 46, 12, 1); iron((t) => { const a = PI / 2 + (t - 0.5) * 2.5; return [-1.42 - sin(a) * 1.8, 0.24 + 0.05 * cos(a * 2), cos(a) * 1.95]; }, (t) => 0.25 - 0.16 * pow(abs(t * 2 - 1), 2), 0.9, 46, 12, 2);
  for (const s of [-1, 1]) { iron((t) => [-2.62 + 0.95 * t, 0.26 + 0.06 * sin(PI * t), s * (1.4 + 0.5 * t)], (t) => 0.5 * pow(sin(PI * (0.12 + 0.62 * t)), 0.8), 0.24, 16, 12, 5 + s, 0.35); }
  iron((t) => [3 + 0.05 * sin(t * 7), 0.14 + 1.78 * t, -2.4 + 4.8 * t], (t) => 0.21 - 0.09 * pow(abs(t * 2 - 1), 1.5), 1, 30, 10, 12); for (const t of [0.02, 0.98]) iron(line([3, 0.14 + 1.78 * t - 0.12, -2.4 + 4.8 * t], [3, 0.14 + 1.78 * t + 0.12, -2.4 + 4.8 * t + 0.02]), () => 0.2, 1, 6, 9, 14 + t); iron(line([2.72, 0.72, 0], [3.28, 1.32, 0]), () => 0.3, 1, 8, 10, 15);
  const ring = (p, ax, rx, ry, th, sd, nu = 22) => { const [a, b] = frame3(nrm3(ax)); iron((t) => { const w = t * TAU * 0.998; return onP(p, a, b, ax, cos(w) * rx, sin(w) * ry, 0); }, () => th, 1, nu, 7, sd, 0.5, 1.2); };
  ring([3.8, 0.34, 0], [0.1, 0.2, 1], 0.42, 0.42, 0.09, 20, 30);
  // the chain: links lying alternately flat and on edge, welded together by rust, dipping under the sand
  for (let k = 0; k <= 40; k++) { const c = chainAt(k), d = chainAt(k + 1), t = nrm3([d[0] - c[0], 0, d[2] - c[2]]), n = nrm3([-t[2] * 0.5, k & 1 ? 0.25 : 1, t[0] * (k & 1 ? 1 : 0.15)]), a = nrm3(crs3(n, t)), sk = 0.09 * max(sin(k * 0.8 + 1), 0); iron((q) => { const w = q * TAU * 0.998; return [c[0] + t[0] * cos(w) * 0.3 + a[0] * sin(w) * 0.17, c[1] - sk + a[1] * sin(w) * 0.17, c[2] + t[2] * cos(w) * 0.3 + a[2] * sin(w) * 0.17]; }, () => 0.068, 1, 14, 6, 30 + k, 0.6, 1.2); }
  // guns: the old shape still shows through the crust
  GUNS.forEach(([x, z, a, tl], k) => { m.at(x, 0.2, z, a, tl, 0, 1, () => {
    const prof = [[-1.72, 0.06], [-1.64, 0.13], [-1.56, 0.1], [-1.48, 0.22], [-1.4, 0.34], [-1.25, 0.36], [-1.15, 0.33], [-0.5, 0.32], [-0.42, 0.35], [-0.32, 0.31], [0.35, 0.27], [0.42, 0.3], [0.5, 0.26], [1.15, 0.215], [1.25, 0.24], [1.36, 0.27], [1.45, 0.25], [1.46, 0.13], [1.3, 0.11], [1, 0.1]], N = prof.length - 1;
    m.set(RUST, 0.2 + 0.6 * rnd()); plateOf(m, 18, 60, (v, u) => { const i = min(floor(u * N), N - 1), f = u * N - i, X = mix(prof[i][0], prof[i + 1][0], f), R0 = mix(prof[i][1], prof[i + 1][1], f), A = v * TAU, b = i > 16 ? 0 : 1, l = b * (0.15 * (fbm(X * 2.6 + k * 7, cos(A) * 1.3, sin(A) * 1.3, 3) - 0.42) + 0.2 * max(fbm(X * 1.4 + k * 3, cos(A), sin(A) + 5, 3) - 0.56, 0)), R = max(R0 + l, 0.03); return [X, sin(A) * R, cos(A) * R, A * 0.3, X]; }, 1);
    iron(line([-0.1, 0.02, -0.52], [-0.1, 0.02, 0.52]), () => 0.115, 1, 16, 9, 80 + k); m.set(CLOTH, 0.99); m.lathe([[0.1, 0], [0, 0.005]], [1.05, 0, 0], [1, 0, 0], 12);
  }); });
  // flakes shed around them, loose shot, small heaps of sand against the windward side
  const near = (x, z) => hypot(x - 0.4, z - 2.8) < 0.8 || hypot(x - 8, z + 3) < 0.8; // the relics
  for (let k = 0; k < 90; k++) { const g = GUNS[k % 6], u = rnd(), c = u < 0.55 ? [g[0] + rr(-1.9, 1.9), g[1] + rr(-1.2, 1.2)] : [rr(-4.4, 4.2), rr(-2.8, 2.8)]; if (near(...c)) continue; const w = rr(0.03, 0.14); iron(line([c[0], 0.17, c[1]], [c[0] + rr(-2, 2) * w, 0.17 + rr(0, 0.4) * w, c[1] + rr(-2, 2) * w]), () => w, 0.5, 5, 6, 200 + k, 0.8, 1); }
  for (const [x, z] of [[-7.6, 7.3], [-7.35, 7.5], [-7.7, 7.62], [-7.5, 7.42], [14.9, 5.2], [15.1, 5]]) { m.set(RUST, rnd()); m.lathe([[0, -0.09], [0.064, -0.064], [0.09, 0], [0.064, 0.064], [0, 0.09]], [x, x === -7.5 ? 0.33 : 0.2, z], [0, 1, 0], 10); }
  const all = [...EX]; for (const [x, z] of GUNS) growDrift(m, [x + 0.3, 0.02, z + 0.35, 1.9, 0.26, 0.8, 0, 0]); growDrift(m, [-2, 0.02, 0.2, 1.5, 0.24, 1.2, 0, 0]);
  growOver(m, all, DE, FI, 1700, (x, y, z) => y > 0.2, () => rnd() < 0.8 ? 0.29 : 0.6); _seed = seed0; return { m, parts: [EX, DE, FI], in: 28 };
}
const W_ANCHOR = (() => `const GUN = array<vec4f, 6>(${wv4(GUNS.flat())});` + /*wgsl*/`
fn SDF(q: vec3f) -> f32 {
  var d = sdCapsule(q, vec3f(-3.2, .22, 0.), vec3f(3.3, .3, 0.), .23);
  let aq = vec3f(q.x + 1.4, q.y - .24, q.z); let arc = length(vec2f(length(aq.xz) - 1.85, aq.y)) - .2; d = min(d, max(arc, aq.x + .5));
  d = min(d, sdEll(vec3f(q.x + 2.15, q.y - .28, abs(q.z) - 1.65), vec3f(.46, .13, .42)));
  d = min(d, sdCapsule(q, vec3f(3., .14, -2.4), vec3f(3., 1.92, 2.4), .17)); d = min(d, sdCapsule(q, vec3f(2.75, .8, 0.), vec3f(3.25, 1.25, 0.), .26));
  d = min(d, length(vec2f(length(q.xy - vec2f(3.8, .34)) - .42, q.z)) - .09);
  let ci = clamp(round((q.x - 3.9) / .42), 0., 40.); d = min(d, sdEll(vec3f(q.x - 3.9 - ci * .42, q.y - .11, q.z - sin(ci * .15) * 1.5), vec3f(.36, .12, .22)));
  for (var k = 0; k < 6; k++) { let g = GUN[k]; let p = q - vec3f(g.x, .2, g.y); let h = rot2(g.z) * p.xz; let c = vec3f(h.x, p.y - h.x * g.w, h.y);
    d = min(d, sdCapsule(c, vec3f(-1.35, 0., 0.), vec3f(1.3, 0., 0.), mix(.36, .23, sat((c.x + 1.4) / 2.8)))); d = min(d, sdCapsule(c, vec3f(-.1, 0., -.45), vec3f(-.1, 0., .45), .12)); }
  return d;
}
fn MAT(q: vec3f) -> bool { return true; }`)();

// ---- what lives on the hydrothermal vents: thickets of giant tube worms, mussels, white mats; mesh: the chimneys' own
const VENTP = [[0, 0, 9], [9, 5, 6], [-7, 8, 7.5], [4, -9, 4.5]]; // x, z, height
function meshVents(mesh) {
  const seed0 = _seed; rseed(5106); const m = new Hard(), EX = [], DE = [], FI = []; m.i = DE;
  const P = new Float32Array(mesh.vb), B = new Int8Array(mesh.vb), T = mesh.ib, H = { p: null, b: null }; // spread points over the chimneys' mesh as overMesh wants them
  { const n = mesh.nv; H.p = new Float32Array(n * 5); H.b = new Int8Array(n * 8); for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) { H.p[i * 5 + k] = P[i * 4 + k]; H.b[i * 8 + k] = B[i * 16 + 12 + k]; } }
  const foot = (x, z) => min(...VENTP.map(([a, b]) => hypot(x - a, z - b))), relic = (x, z) => hypot(x - 12.5, z + 10) < 1.6;
  const worm = (p, n, L) => { const l = nrm3([n[0] * 0.5 + rr(-0.35, 0.35), 0.9, n[2] * 0.5 + rr(-0.35, 0.35)]), b = [rr(-0.12, 0.12), rr(-0.12, 0.12)], at = (t) => [p[0] + l[0] * L * t + b[0] * L * sin(t * 4), p[1] - 0.05 + l[1] * L * t, p[2] + l[2] * L * t + b[1] * L * sin(t * 3.4)], r = rr(0.016, 0.026) * (0.7 + L * 0.4); m.set(GROW, GHUE.white); m.tube([0, 0.3, 0.65, 1].map(at), (t) => r * (0.75 + 0.35 * t), 5); const e = at(1), g = at(0.93), d = nrm3([e[0] - g[0], e[1] - g[1], e[2] - g[2]]), h = r * rr(5, 8); m.set(GROW, 0.985); growRings(m, e, d, [[r * 0.6, 0], [r * 1.7, h * 0.35], [r * 1.5, h * 0.7], [r * 0.4, h]], 6, 0.5, sd3()); };
  const spots = []; overMesh(H, T, 1700, (x, y, z) => y > 0.1 && y < 5.5 && foot(x, z) < 4.2 && !relic(x, z), (p, n) => spots.push([p, n])); const C = spots.filter(([p, n]) => n[1] > -0.1); let N = 0;
  for (let k = 0; k < 15; k++) { const [c] = C[rnd() * C.length | 0], R = rr(0.5, 1.15), want = round(rr(26, 70) * (HIQ ? 1 : LV > 1 ? 0.3 : 0.5)); const L = C.filter(([p]) => hypot(p[0] - c[0], p[1] - c[1], p[2] - c[2]) < R); if (!L.length) continue; for (let j = 0; j < want; j++, N++) { const [p, n] = L[rnd() * L.length | 0], [s, t] = frame3(n); worm(onP(p, s, t, n, rr(-0.16, 0.16), rr(-0.16, 0.16), 0), n, rr(0.35, 1.25) * (1.1 - 0.5 * hypot(p[0] - c[0], p[2] - c[2]) / R)); } }
  // mussels in the cracks, limpets, anemones lower down
  overMesh(H, T, round(2600 * GAMT), (x, y, z) => y > 0 && !relic(x, z), (p, n) => { const c = fbm(p[0] * 0.5, p[1] * 0.5, p[2] * 0.5 + 4, 2); if (c < 0.5 || foot(p[0], p[2]) > 7) return; const u = rnd(); m.i = u < 0.6 ? FI : DE; if (u < 0.35) growBarnacles(m, p, n, 0.2, 8); else if (u < 0.75) for (let k = 0; k < 6; k++) { const [s, t] = frame3(n), q = onP(p, s, t, n, rr(-0.16, 0.16), rr(-0.16, 0.16), 0), h = rr(0.04, 0.075); m.set(GROW, GHUE.mussel); growRings(m, q, nrm3([n[0] + rr(-0.6, 0.6), n[1] + rr(-0.6, 0.6), n[2] + rr(-0.6, 0.6)]), [[h * 0.3, 0], [h * 0.55, h * 0.6], [h * 0.45, h * 1.3], [h * 0.08, h * 1.7]], 6, 0.2, sd3()); } else growCushion(m, p, n, rr(0.05, 0.14), GHUE.white); });
  // spires: thin young chimneys on the shoulders of the old ones, some snapped
  m.i = EX; for (let k = 0; k < 26; k++) { const [p, n] = C[rnd() * C.length | 0]; if (n[1] < 0.15) continue; const h = rr(0.5, 1.7), r = rr(0.07, 0.17), sd = rnd() * 90, lx = rr(-0.12, 0.12), lz = rr(-0.12, 0.12); m.set(RUST, 0.97); plateOf(m, 10, 12, (u, v) => { const a = u * TAU, R = r * (1.5 - 0.9 * v) * (0.8 + 0.7 * fbm(cos(a) + sd, v * h * 4, sin(a), 3)) * (v > 0.99 ? 0.4 : 1); return [p[0] + lx * v * h + cos(a) * R, p[1] - 0.12 + v * h, p[2] + lz * v * h + sin(a) * R, a, v * h]; }, 1); }
  _seed = seed0; return { m, parts: [EX, DE, FI], in: 34 };
}
const W_VENTS = (() => `const VENTP = array<vec4f, 4>(${wv4(VENTP.flatMap(([x, z, h]) => [x, 0, z, h]))});` + /*wgsl*/`
fn SDF(q: vec3f) -> f32 {
  var d = sdEll(q - vec3f(1., -2.5, 2.), vec3f(16., 5., 14.)) + (fbm(q * .2, 2) - .5) * 3.;
  for (var k = 0; k < 4; k++) {
    let v = VENTP[k];
    let lq = q - vec3f(v.x, 1.5, v.z);
    let hh = v.w;
    // built up in layers: ledges that lap over one another, lumps, a knobbly rim
    let ly = lq.y * 1.15 + (vn(q * .9 + 5.) - .5) * 1.6; let led = pow(1. - fract(ly), 2.) * .34 * ss1(vn(q * .7 + 11.));
    let r = mix(1.9, .5, sat(lq.y / hh)) + (vn(q * .8) - .5) * .5 + (vn(q * 2.3) - .5) * .28 + led * .9;
    var ch = max(length(lq.xz) - r, max(lq.y - hh - (vn(q * 3.) - .5) * .5, -lq.y - 3.));
    ch = max(ch, -(length(lq.xz) - .35 * f32(lq.y > hh - 1.)));
    d = smin(d, ch * .75, 1.2);
  }
  return d;
}
fn ss1(x: f32) -> f32 { let t = sat((x - .3) / .3); return t * t * (3. - 2. * t); }
fn MAT(q: vec3f) -> bool { return false; }`)();
