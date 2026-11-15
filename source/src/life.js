// ============================================================================
// larger wildlife out in the open ocean: sharks, dolphins, humpback whales, sea turtles. Each kind is one mesh along
// +z (nose forward, length 1) whose vertices carry how far along the body they sit (aux: 0 tail .. 1 nose; negative for
// flippers that flap), animated on the GPU (shaders.js W_ANIM vsSwim) along slow loops.
// ============================================================================
// body: profile of radii (w, h) from tail (t=0) to nose (t=1), plus fins as [root t, root y, tip t, tip x, tip y, tip z?]
function meshSwimmer(kind) {
  const m = new Mesh(), NT = 22, NA = 12, rings = [];
  // half width / half height of the body cross-section at t, as a fraction of the length
  const prof = [
    (t) => [0.075 * pow(sin(PI * min(1, 0.06 + t * 0.94)), 0.8) * (t < 0.12 ? 0.35 + t * 5 : 1), 0.1 * pow(sin(PI * min(1, 0.05 + t * 0.95)), 0.75)],   // shark
    (t) => [0.085 * pow(sin(PI * min(1, 0.04 + t * 0.92)), 0.7), 0.09 * pow(sin(PI * min(1, 0.04 + t * 0.92)), 0.7)],                                // dolphin
    (t) => [0.11 * pow(sin(PI * min(1, 0.05 + t * 0.9)), 0.6), 0.1 * pow(sin(PI * min(1, 0.05 + t * 0.9)), 0.62)],                                     // humpback
    (t) => [0.32 * pow(sin(PI * clamp((t - 0.12) / 0.8, 0, 1)), 0.5) + 0.04, 0.12 * pow(sin(PI * clamp((t - 0.12) / 0.8, 0, 1)), 0.5) + 0.03],       // turtle
  ][kind];
  for (let j = 0; j <= NT; j++) {
    const t = j / NT, [w, h] = prof(t), r = [];
    for (let k = 0; k < NA; k++) { const a = k / NA * TAU; r.push(m.v(cos(a) * w, sin(a) * h * (sin(a) < 0 ? 0.85 : 1), t - 0.5, t)); }
    rings.push(r);
  }
  for (let j = 0; j < NT; j++) for (let k = 0; k < NA; k++) { const k2 = (k + 1) % NA; m.quad(rings[j][k], rings[j][k2], rings[j + 1][k2], rings[j + 1][k]); }
  // flat fin: triangle (a, b, c) given as [x, y, z] in body space, thickness d, aux per corner
  const fin = (a, b, c, d, aa, ab, ac) => {
    const n = [0, 0, 0]; // offset both faces by the fin normal
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    n[0] = u[1] * v[2] - u[2] * v[1]; n[1] = u[2] * v[0] - u[0] * v[2]; n[2] = u[0] * v[1] - u[1] * v[0]; const l = hypot(...n) || 1;
    const o = (p, s) => [p[0] + n[0] / l * d * s, p[1] + n[1] / l * d * s, p[2] + n[2] / l * d * s];
    const A = m.v(...o(a, 1), aa), B = m.v(...o(b, 1), ab), C = m.v(...o(c, 1), ac), A2 = m.v(...o(a, -1), aa), B2 = m.v(...o(b, -1), ab), C2 = m.v(...o(c, -1), ac);
    m.tri(A, B, C); m.tri(A2, C2, B2); m.quad(A, A2, B2, B); m.quad(B, B2, C2, C); m.quad(C, C2, A2, A);
  };
  if (kind === 0) { // shark: dorsal, pectorals, tall caudal, small second dorsal and anal fin
    fin([0, 0.08, 0.05], [0, 0.08, -0.08], [0, 0.2, -0.1], 0.006, 0.55, 0.42, 0.4);
    for (const s of [-1, 1]) fin([s * 0.05, -0.04, 0.14], [s * 0.05, -0.05, 0.02], [s * 0.22, -0.13, -0.06], 0.005, 0.64, 0.52, 0.45);
    fin([0, 0.01, -0.44], [0, 0.03, -0.5], [0, 0.2, -0.6], 0.005, 0.06, 0.0, 0.0);
    fin([0, -0.01, -0.44], [0, -0.02, -0.5], [0, -0.12, -0.56], 0.005, 0.06, 0.0, 0.0);
    fin([0, 0.06, -0.24], [0, 0.04, -0.3], [0, 0.1, -0.31], 0.004, 0.26, 0.2, 0.2);
  } else if (kind === 1) { // dolphin: curved dorsal, pectorals, horizontal flukes
    fin([0, 0.08, 0.04], [0, 0.07, -0.1], [0, 0.17, -0.12], 0.006, 0.54, 0.4, 0.38);
    for (const s of [-1, 1]) { fin([s * 0.06, -0.04, 0.2], [s * 0.06, -0.05, 0.12], [s * 0.18, -0.1, 0.08], 0.005, 0.7, 0.62, 0.58); fin([0, 0, -0.45], [0, 0, -0.5], [s * 0.15, 0, -0.56], 0.006, 0.05, 0.0, 0.0); }
  } else if (kind === 2) { // humpback: long pectoral flippers, small dorsal hump, wide flukes
    fin([0, 0.08, -0.12], [0, 0.07, -0.2], [0, 0.11, -0.2], 0.008, 0.38, 0.3, 0.3);
    for (const s of [-1, 1]) { fin([s * 0.09, -0.05, 0.22], [s * 0.09, -0.06, 0.12], [s * 0.42, -0.2, -0.05], 0.008, 0.72, 0.62, 0.45); fin([0, 0, -0.45], [0, 0, -0.5], [s * 0.2, 0, -0.58], 0.008, 0.05, 0.0, 0.0); }
  } else { // turtle: four flippers (front ones long, flapping) and a head
    for (const s of [-1, 1]) { fin([s * 0.2, -0.02, 0.25], [s * 0.2, -0.02, 0.12], [s * 0.62, -0.06, 0.02], 0.012, -0.7, -0.6, -0.4); fin([s * 0.18, -0.02, -0.22], [s * 0.15, -0.02, -0.3], [s * 0.34, -0.04, -0.38], 0.01, -0.25, -0.2, -0.15); }
    const n0 = m.p.length / 3, hd = icosphere(1); for (let k = 0; k < hd.p.length; k += 3) m.v(hd.p[k] * 0.07, hd.p[k + 1] * 0.06 + 0.01, hd.p[k + 2] * 0.1 + 0.48, 0.98);
    for (let k = 0; k < hd.i.length; k++) m.i.push(hd.i[k] + n0);
  }
  return m;
}
// instances: centre x, y, z, loop radius, then seed, angular speed (sign: direction), length (m), kind
function makeLife() {
  rseed(31);
  const L = [[], [], [], []], gy = (x, z) => hAt(x, z);
  const add = (k, x, z, up, R, len, sp) => L[k].push(x, gy(x, z) + up, z, R, rnd(), sp * (rnd() < 0.5 ? -1 : 1) / R, len, k);
  // reef sharks around the set pieces and canyons, a few big ones in the deep
  for (let i = 0; i < 26; i++) { const s = SITES[i % SITES.length], a = rnd() * TAU, r = rr(40, 160); add(0, s[0] + cos(a) * r, s[1] + sin(a) * r, rr(5, 14), rr(18, 45), rr(1.6, 2.8), rr(1.6, 2.4)); }
  for (let i = 0; i < 8; i++) { const a = rnd() * TAU, r = rr(250, 2200); add(0, cos(a) * r, sin(a) * r, rr(8, 25), rr(30, 70), rr(2.6, 4), 2); }
  // dolphin pods near the surface
  for (let p = 0; p < 6; p++) { const a = rnd() * TAU, r = rr(300, 2000), x = cos(a) * r, z = sin(a) * r, R = rr(40, 90), sp = rr(5, 7) * (rnd() < 0.5 ? -1 : 1); for (let i = 0; i < 5; i++) L[1].push(x + rr(-6, 6), rr(-12, -4), z + rr(-6, 6), R + rr(-4, 4), p * 0.13 + rnd() * 0.02, sp / R, rr(2, 2.6), 1); }
  // humpbacks cruising mid-water in big loops
  for (const [x, z] of [[900, -900], [-1100, 400], [300, 1500]]) L[2].push(x, rr(-30, -18), z, rr(160, 260), rnd(), 1.4 / 200, rr(13, 15), 2);
  // sea turtles over the reef plateau, the kelp and the ruins
  for (let i = 0; i < 18; i++) { const c = i < 10 ? [-1450, 1300] : SITES[i % SITES.length], a = rnd() * TAU, r = rr(20, i < 10 ? 400 : 120); add(3, c[0] + cos(a) * r, c[1] + sin(a) * r, rr(2, 8), rr(10, 30), rr(0.9, 1.3), rr(0.5, 0.8)); }
  return L.map((a) => new Float32Array(a));
}
// jellyfish blooms drifting in the open water: x, y, z, size, seed, 0, 0, 0
function makeJellies() {
  rseed(32); const J = [];
  for (let b = 0; b < 12; b++) {
    const a = rnd() * TAU, r = rr(260, 2300), cx = cos(a) * r, cz = sin(a) * r;
    for (let i = 0; i < 70; i++) { const x = cx + rr(-30, 30), z = cz + rr(-30, 30), g = hAt(x, z); J.push(x, rr(max(g + 4, -60), -4), z, rr(0.25, 0.6), rnd(), 0, 0, 0); }
  }
  return new Float32Array(J);
}
