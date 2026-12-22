// ============================================================================
// the caves: one connected network of tunnels and halls under the whole 5 km map, sinkholes that open into it from the
// seabed, and four chambers with air in them (puzzles.js). At load the GPU samples the rock around every tunnel in
// 30 m chunks (0.94 m voxels), surface nets turn it into meshes, and a coarse copy is kept for collision.
// ============================================================================
const CVS = 0.9375, CNC = 32, CCH = CNC * CVS, CNS = CNC + 4; // voxel, cells and metres per chunk, samples per axis (a cell of margin each side)
const CGX = 172, CGY = 10, CX0 = -2568, CY0 = -288;        // chunk table over the world
const CTAB = new Int16Array(CGX * CGX * CGY).fill(-1); // chunk index per table cell
const CAVE = { nodes: [], edges: [], ents: [], rooms: [], ch: [], grid: null, line: null };
const caveKey = (x, y, z) => { const i = floor((x - CX0) / CCH), j = floor((y - CY0) / CCH), k = floor((z - CX0) / CCH); return i < 0 || j < 0 || k < 0 || i >= CGX || j >= CGY || k >= CGX ? -1 : i + CGX * (j + CGY * k); };
const CCS = CCH / 16; // collision grid: 17 samples 1.9 m apart per axis, distance in 1/42 m, > 0 in rock
// distance to the cave wall (m) at a world point: > 0 in rock, < 0 in the cave; 3 where there is no cave. Allocation-free.
function caveD(x, y, z) {
  const i = floor((x - CX0) / CCH), j = floor((y - CY0) / CCH), k = floor((z - CX0) / CCH);
  if (i < 0 || j < 0 || k < 0 || i >= CGX || j >= CGY || k >= CGX) return 3;
  const c = CTAB[i + CGX * (j + CGY * k)]; if (c < 0) return 3;
  const u = (x - CX0 - i * CCH) / CCS, v = (y - CY0 - j * CCH) / CCS, w = (z - CX0 - k * CCH) / CCS, a = u | 0, b = v | 0, d = w | 0, fu = u - a, fv = v - b, fw = w - d, G = CAVE.grid, o = c * 4913 + a + 17 * (b + 17 * d);
  const p = G[o] + (G[o + 1] - G[o]) * fu, q = G[o + 17] + (G[o + 18] - G[o + 17]) * fu, r = G[o + 289] + (G[o + 290] - G[o + 289]) * fu, s = G[o + 306] + (G[o + 307] - G[o + 306]) * fu, t = p + (q - p) * fv;
  return (t + (r + (s - r) * fv - t) * fw) / 42;
}
// ---- layout: halls on a jittered grid, joined by a spanning tree plus some loops; sinkholes; air chambers on side passages
function planCaves() {
  rseed(900); const N = CAVE.nodes, G = 5, S = 940;
  for (let j = 0; j < G; j++) for (let i = 0; i < G; i++) { const x = (i - 2) * S + rr(-210, 210), z = (j - 2) * S + rr(-210, 210), r = rr(9, 17); N.push({ x, z, r, y: max(min(hAt(x, z), hAt(x + 30, z), hAt(x, z + 30), hAt(x - 30, z - 30)) - r - rr(16, 34), -225) }); }
  const E = [], D = (a, b) => hypot(N[a].x - N[b].x, N[a].z - N[b].z), inT = new Set([12]);
  while (inT.size < N.length) { let b = null, bd = 1e9; for (const a of inT) for (let c = 0; c < N.length; c++) if (!inT.has(c) && D(a, c) < bd) { bd = D(a, c); b = [a, c]; } E.push(b); inT.add(b[1]); }
  const has = (a, c) => E.some(([p, q]) => (p === a && q === c) || (p === c && q === a)); let extra = 0;
  for (let t = 0; t < 400 && extra < 8; t++) { const a = rnd() * 25 | 0, c = [a + 1, a + G][rnd() * 2 | 0]; if (c < 25 && !(c === a + 1 && a % G === 4) && !has(a, c)) { E.push([a, c]); extra++; } }
  const path = (A, B, ra, rb, wig) => { // winding passage from A to B: [x, y, z, radius] every ~11 m
    const L = hypot(B[0] - A[0], B[2] - A[2]), n = max(2, round(L / 11)), P = [], s = rnd() * 99, px = -(B[2] - A[2]) / L, pz = (B[0] - A[0]) / L;
    for (let k = 0; k <= n; k++) { const t = k / n, e = sin(PI * t), w = ((fbm(t * L * 0.006, s, 1, 2) - 0.5) * 2.4 * wig + (fbm(t * L * 0.03, s, 7, 2) - 0.5) * 22) * min(1, e * 1.6); const r = mix(ra, rb, t) + (fbm(t * L * 0.02, s, 3, 2) - 0.5) * 5.5 * e + (fbm(t * L * 0.011, s, 9, 2) > 0.66 ? 3.5 * e : 0); P.push([mix(A[0], B[0], t) + px * w, mix(A[1], B[1], t) + (fbm(t * L * 0.012, s, 5, 2) - 0.5) * 34 * e, mix(A[2], B[2], t) + pz * w, clamp(r, 3.4, 11)]); }
    for (const p of P) p[1] = clamp(p[1], -240, hAt(p[0], p[2]) - p[3] - 11); for (let q = 0; q < 6; q++) for (let k = 1; k < P.length - 1; k++) P[k][1] = min(P[k][1], (P[k - 1][1] + P[k][1] * 2 + P[k + 1][1]) / 4 + 0.6); return P;
  };
  for (const [a, b] of E) CAVE.edges.push(path([N[a].x, N[a].y, N[a].z], [N[b].x, N[b].y, N[b].z], 4.6, 4.6, 75));
  // sinkholes: down from open ground beside a hall, away from set pieces and the garden
  for (const i of [0, 2, 4, 8, 11, 16, 20, 23, 18, 6]) { const n = N[i]; let best = null; for (let t = 0; t < 40; t++) { const a = rnd() * TAU, d = rr(26, 60), x = n.x + cos(a) * d, z = n.z + sin(a) * d, h = hAt(x, z), sl = hypot(hAt(x + 6, z) - hAt(x - 6, z), hAt(x, z + 6) - hAt(x, z - 6)); if (abs(x) > 2400 || abs(z) > 2400 || hypot(x, z) < 330 || SITES.some((s) => hypot(x - s[0], z - s[1]) < s[2] + 60)) continue; const c = sl + abs(h + 45) * 0.05; if (!best || c < best[0]) best = [c, x, z, h]; }
    if (!best) continue; const [, x, z, h] = best, r = rr(6, 8.5); CAVE.ents.push({ x, z, r, h }); const P = [], k = 9; for (let q = 0; q <= k; q++) { const t = q / k, e = t * t * (3 - 2 * t); P.push([mix(x, n.x, e), mix(h + 7, n.y, pow(t, 0.8)), mix(z, n.z, e), mix(r, 5, min(1, t * 1.4))]); } P.ent = CAVE.ents.length - 1; CAVE.edges.push(P); }
  // air chambers, on side passages off four halls far apart
  ['Bell chamber', 'Mirror chamber', 'Column chamber', 'Animal chamber'].forEach((name, k) => { const n = N[[7, 3, 21, 15][k]]; let b = null; for (let t = 0; t < 60; t++) { const a = rnd() * TAU, d = rr(95, 150), x = n.x + cos(a) * d, z = n.z + sin(a) * d, h = min(hAt(x, z), hAt(x + 18, z), hAt(x - 18, z), hAt(x, z + 18), hAt(x, z - 18)); let cl = 1e9; for (const P of CAVE.edges) for (const p of P) cl = min(cl, hypot(p[0] - x, p[2] - z)); const c = min(cl, 60) + min(h, -30) * 0.1; if (cl > 34 && abs(x) < 2400 && abs(z) < 2400 && (!b || c > b[0])) b = [c, x, z, h, cos(a), sin(a)]; }
    const [, x, z, h, dx, dz] = b, W = max(min(n.y + 4, h - 30), -232); CAVE.ch.push({ name, x, z, W, dx, dz }); CAVE.edges.push(path([n.x, n.y, n.z], [x - dx * 13, W - 5, z - dz * 13], 4.4, 4, 14)); const P = CAVE.edges[CAVE.edges.length - 1]; for (const p of P) if (hypot(p[0] - x, p[2] - z) < 26) { p[1] = min(p[1], W - 4.6); p[3] = min(p[3], 4); } P[P.length - 1][1] = W - 5; });
}
const W_CAVE = W_NOISE + W_HFN + /*wgsl*/`
struct S { a: vec4f, b: vec4f };            // capsule: ends and their radii
struct C { o: vec4f, s: vec4u };            // chunk: corner; first capsule, count, near the surface?, chamber + 1
@group(0) @binding(0) var<storage, read> SG: array<S>;
@group(0) @binding(1) var<storage, read> CK: array<C>;
@group(0) @binding(2) var<storage, read_write> O: array<f32>;
@group(0) @binding(3) var<uniform> CHM: array<vec4f, 8>; // chambers: x, water level, z, 0; direction inland x, z
fn smn(a: f32, b: f32, k: f32) -> f32 { let h = max(k - abs(a - b), 0.) / k; return min(a, b) - h * h * k * .25; }
@compute @workgroup_size(4, 4, 4) fn main(@builtin(global_invocation_id) id: vec3u, @builtin(workgroup_id) wid: vec3u) {
  let n = ${CNS}u; let ci = id.z / n; let c = CK[ci]; let l = vec3u(id.xy, id.z % n); if (any(l.xy >= vec2u(n))) { return; }
  let p = c.o.xyz + (vec3f(l) - 1.) * ${CVS};
  var d = 60.;
  for (var i = c.s.x; i < c.s.x + c.s.y; i++) {
    let s = SG[i]; let ba = s.b.xyz - s.a.xyz; let h = clamp(dot(p - s.a.xyz, ba) / max(dot(ba, ba), 1e-3), 0., 1.);
    let q = p - s.a.xyz - ba * h; d = smn(d, length(q * vec3f(1., 1.18, 1.)) - mix(s.a.w, s.b.w, h), 2.);
  }
  // rock: broad bulges, knobbly walls, bedding ledges
  let nz = (fbm(p * .10 + 5., 3) - .5) * 4. + (fbm(p * .42, 2) - .5) * 1.5 + abs(fract(p.y * .27 + vn(p * .06) * 2.) - .5) * .9 - .22;
  if (c.s.w > 0u) {
    let A = CHM[(c.s.w - 1u) * 2u]; let B = CHM[(c.s.w - 1u) * 2u + 1u]; let q = p - A.xyz; let u = dot(q.xz, B.xy);
    let dome = (length(q * vec3f(1. / 21., 1. / 14., 1. / 21.) - vec3f(0., .09, 0.)) - 1.) * 13. + nz * ss(1.5, 5., q.y) + (fbm(p * .3, 2) - .5) * .5;
    let fl = mix(-8.5, 1.1, ss(-8., 2., u)) + (vn(p * .5) - .5) * mix(1.2, .10, ss(-2., 2.5, u));
    let vc = max(dome, fl - q.y);
    let tn = d + nz * ss(17., 24., length(q.xz)) + 60. * ss(-6., -3., u);
    d = min(tn, vc);
  } else { d += nz; }
  if (c.s.z > 0u) { d = min(d, Hw(p.xz).x - p.y); }
  O[ci * n * n * n + l.x + n * (l.y + n * l.z)] = clamp(d, -4., 4.);
}
`;
// chunks touched by the network, their capsules, the mesh and the collision copies
async function buildCaves() {
  const M = new Map(), SEG = [], add = (a, b, ent) => { const id = SEG.length / 8; SEG.push(a[0], a[1], a[2], a[3], b[0], b[1], b[2], b[3]); const R = max(a[3], b[3]) + 3.4, n = max(1, Math.ceil(hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) / 6)); for (let q = 0; q <= n; q++) { const p = mix3(a, b, q / n); for (let x = p[0] - R; ; x = min(x + CCH, p[0] + R)) { for (let y = p[1] - R; ; y = min(y + CCH, p[1] + R)) { for (let z = p[2] - R; ; z = min(z + CCH, p[2] + R)) { const k = caveKey(x, y, z); if (k >= 0) { let c = M.get(k); if (!c) M.set(k, c = { s: new Set(), e: 0, c: 0 }); c.s.add(id); if (ent) c.e = 1; } if (z === p[2] + R) break; } if (y === p[1] + R) break; } if (x === p[0] + R) break; } } };
  for (const P of CAVE.edges) for (let k = 0; k < P.length - 1; k++) add(P[k], P[k + 1], P.ent !== undefined && P[k][1] > CAVE.ents[P.ent].h - 26);
  for (const n of CAVE.nodes) { add([n.x - n.r * 0.5, n.y, n.z, n.r * 0.8], [n.x + n.r * 0.5, n.y + 1, n.z + 2, n.r], 0); }
  CAVE.ch.forEach((c, i) => { for (let x = -25; x <= 25; x += 5) for (let y = -13; y <= 19; y += 4) for (let z = -25; z <= 25; z += 5) { const k = caveKey(c.x + x, c.W + y, c.z + z); if (k < 0) continue; let q = M.get(k); if (!q) M.set(k, q = { s: new Set(), e: 0, c: 0 }); q.c = i + 1; } });
  for (const e of CAVE.ents) for (let x = -14; x <= 14; x += 7) for (let z = -14; z <= 14; z += 7) for (let y = -10; y <= 10; y += 5) { const k = caveKey(e.x + x, hAt(e.x + x, e.z + z) + y, e.z + z); if (k >= 0) { const c = M.get(k); if (c) c.e = 1; else M.set(k, { s: new Set(), e: 1, c: 0 }); } }
  const keys = [...M.keys()].sort((a, b) => a - b), nC = keys.length, CK = new ArrayBuffer(nC * 32), cf = new Float32Array(CK), cu = new Uint32Array(CK), LS = [];
  // capsule lists are flattened per chunk (each chunk reads one contiguous run)
  keys.forEach((k, i) => { const c = M.get(k), x = k % CGX, y = floor(k / CGX) % CGY, z = floor(k / CGX / CGY); CTAB[k] = i; cf[i * 8] = CX0 + x * CCH; cf[i * 8 + 1] = CY0 + y * CCH; cf[i * 8 + 2] = CX0 + z * CCH; cu[i * 8 + 4] = LS.length / 8; cu[i * 8 + 5] = c.s.size; cu[i * 8 + 6] = c.e; cu[i * 8 + 7] = c.c; for (const s of c.s) for (let q = 0; q < 8; q++) LS.push(SEG[s * 8 + q]); });
  const CHM = new Float32Array(32); CAVE.ch.forEach((c, i) => { CHM.set([c.x, c.W, c.z, 0, c.dx, c.dz, 0, 0], i * 8); });
  let hs = 7; for (const v of LS) hs = Math.imul(hs ^ round(v * 100), 16777619); for (const v of CHM) hs = Math.imul(hs ^ round(v * 100), 16777619);
  const pack = await memo('caves', W_CAVE + hs + nC, async () => {
    const N3 = CNS ** 3, B = 48, p = device.createComputePipeline({ layout: 'auto', compute: { module: mod(W_CAVE), entryPoint: 'main' } }), bs = buf(new Float32Array(LS), BU.STORAGE), bu = buf(CHM, BU.UNIFORM), size = B * N3 * 4;
    const bo = device.createBuffer({ size, usage: BU.STORAGE | BU.COPY_SRC }), rd = [0, 1].map(() => device.createBuffer({ size, usage: BU.MAP_READ | BU.COPY_DST })), grid = new Int8Array(nC * 4913), info = new Uint32Array(nC * 4);
    let VB = new ArrayBuffer(1 << 24), vf = new Float32Array(VB), vs = new Int8Array(VB), nv = 0, IB = new Uint16Array(1 << 22), ni = 0;
    const run = (o) => { const n = min(B, nC - o), bc = buf(new Uint8Array(CK, o * 32, n * 32), BU.STORAGE), e = device.createCommandEncoder(), c = e.beginComputePass(); c.setPipeline(p); c.setBindGroup(0, device.createBindGroup({ layout: p.getBindGroupLayout(0), entries: [bs, bc, bo, bu].map((buffer, binding) => ({ binding, resource: { buffer } })) })); c.dispatchWorkgroups(CNS / 4, CNS / 4, n * CNS / 4); c.end(); const r = rd[(o / B) & 1]; e.copyBufferToBuffer(bo, 0, r, 0, size); Q.submit([e.finish()]); return r.mapAsync(GPUMapMode.READ).then(() => [r, n, bc]); };
    let next = run(0);
    for (let o = 0; o < nC; o += B) {
      const [r, n, bc] = await next; if (o + B < nC) next = run(o + B); const all = new Float32Array(r.getMappedRange());
      for (let q = 0; q < n; q++) {
        const D = all.subarray(q * N3, (q + 1) * N3), i = o + q, ox = cf[i * 8], oy = cf[i * 8 + 1], oz = cf[i * 8 + 2], ent = cu[i * 8 + 6] ? CAVE.ents.reduce((a, b) => hypot(a.x - ox - 15, a.z - oz - 15) < hypot(b.x - ox - 15, b.z - oz - 15) ? a : b) : null;
        for (let z = 0; z < 17; z++) for (let y = 0; y < 17; y++) for (let x = 0; x < 17; x++) grid[i * 4913 + x + 17 * (y + 17 * z)] = clamp(round(D[1 + x * 2 + CNS * (1 + y * 2 + CNS * (1 + z * 2))] * 42), -127, 127);
        info[i * 4] = nv; info[i * 4 + 1] = ni; const sn = surfaceNets(D, CNS, CNS, CNS); if (!sn.ni) continue;
        const map = new Int32Array(sn.nv).fill(-1), P = sn.pos, S1 = (x, y, z) => { x = x < 0 ? 0 : x > CNS - 1.01 ? CNS - 1.01 : x; y = y < 0 ? 0 : y > CNS - 1.01 ? CNS - 1.01 : y; z = z < 0 ? 0 : z > CNS - 1.01 ? CNS - 1.01 : z; const a = x | 0, b = y | 0, c = z | 0, u = x - a, v = y - b, w = z - c, k = a + CNS * (b + CNS * c), s = CNS * CNS, e = D[k] + (D[k + 1] - D[k]) * u, f = D[k + CNS] + (D[k + CNS + 1] - D[k + CNS]) * u, g = D[k + s] + (D[k + s + 1] - D[k + s]) * u, h = D[k + s + CNS] + (D[k + s + CNS + 1] - D[k + s + CNS]) * u, m = e + (f - e) * v; return m + (g + (h - g) * v - m) * w; };
        for (let t = 0; t < sn.ni; t += 6) { // whole quads, each owned by the chunk its first corner's cell is in
          const a = sn.idx[t] * 3; const cx = floor(P[a]), cy = floor(P[a + 1]), cz = floor(P[a + 2]); if (cx < 1 || cy < 1 || cz < 1 || cx > CNC || cy > CNC || cz > CNC) continue;
          if (ent) { const wx = ox + (P[a] - 1) * CVS, wz = oz + (P[a + 2] - 1) * CVS, wy = oy + (P[a + 1] - 1) * CVS, rd2 = hypot(wx - ent.x, wz - ent.z); if (rd2 > ent.r + 6.2 && abs(wy - hAt(wx, wz)) < 2.5) continue; } // beyond the sinkhole's rim the seabed grid takes over
          if (ni + 6 > IB.length) { const b2 = new Uint16Array(IB.length * 2); b2.set(IB); IB = b2; }
          for (let j = 0; j < 6; j++) { const v = sn.idx[t + j]; if (map[v] < 0) { if ((nv + 1) * 16 > VB.byteLength) { const b2 = new ArrayBuffer(VB.byteLength * 2); new Uint8Array(b2).set(new Uint8Array(VB)); VB = b2; vf = new Float32Array(VB); vs = new Int8Array(VB); }
            const x = P[v * 3], y = P[v * 3 + 1], z = P[v * 3 + 2]; let nx = S1(x - 0.8, y, z) - S1(x + 0.8, y, z), ny = S1(x, y - 0.8, z) - S1(x, y + 0.8, z), nz = S1(x, y, z - 0.8) - S1(x, y, z + 0.8); const l = hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
            const ao = clamp((-S1(x + nx * 1.4, y + ny * 1.4, z + nz * 1.4) / 1.05) * 0.55 + (-S1(x + nx * 3.6, y + ny * 3.6, z + nz * 3.6) / 2.7) * 0.55, 0.12, 1);
            vf[nv * 4] = ox + (x - 1) * CVS; vf[nv * 4 + 1] = oy + (y - 1) * CVS; vf[nv * 4 + 2] = oz + (z - 1) * CVS; vs[nv * 16 + 12] = nx * 127; vs[nv * 16 + 13] = ny * 127; vs[nv * 16 + 14] = nz * 127; vs[nv * 16 + 15] = ao * 127; map[v] = nv++; } IB[ni++] = map[v] - info[i * 4]; }
        }
        info[i * 4 + 2] = ni - info[i * 4 + 1];
      }
      r.unmap(); bc.destroy();
    }
    for (const b of [bs, bu, bo, ...rd]) b.destroy();
    const h = 16, u = new Uint8Array(h + nC * 16 + ni * 2 + nv * 16 + ((grid.length + 3) & ~3)); new Uint32Array(u.buffer, 0, 4).set([nC, nv, ni]); u.set(new Uint8Array(info.buffer), h); u.set(new Uint8Array(IB.buffer, 0, ni * 2), h + nC * 16); u.set(new Uint8Array(VB, 0, nv * 16), h + nC * 16 + ni * 2); u.set(new Uint8Array(grid.buffer), h + nC * 16 + ni * 2 + nv * 16); return u;
  });
  const [, nv, ni] = new Uint32Array(pack.buffer, 0, 3), h = 16; CAVE.info = new Uint32Array(pack.buffer.slice(h, h + nC * 16)); CAVE.org = new Float32Array(nC * 3); for (let i = 0; i < nC; i++) for (let k = 0; k < 3; k++) CAVE.org[i * 3 + k] = cf[i * 8 + k];
  CAVE.n = nC; CAVE.nv = nv; CAVE.ni = ni; CAVE.ib = buf(new Uint8Array(pack.buffer, h + nC * 16, ni * 2), BU.INDEX); CAVE.vb = buf(new Uint8Array(pack.buffer, h + nC * 16 + ni * 2, nv * 16), BU.VERTEX); CAVE.grid = new Int8Array(pack.buffer.slice(h + nC * 16 + ni * 2 + nv * 16));
}
// ---- things in the caves: dripstone, fallen blocks, crystals on the rock; the divers' guideline along every passage
function dressCaves(meshIds) {
  rseed(901); const I = meshIds.map(() => []);
  const wall = (x, y, z, dx, dy, dz) => { for (let t = 0; t < 26; t += 0.5) if (caveD(x + dx * t, y + dy * t, z + dz * t) > 0) return t; return -1; };
  const put = (m, x, y, z, s, q, mat) => I[m].push(x, y, z, s, q[0], q[1], q[2], q[3], mat, rnd(), 1, 0);
  const near = (x, z, W) => CAVE.ch.some((c) => hypot(c.x - x, c.z - z) < 26);
  for (const P of CAVE.edges) for (const p of P) { if (near(p[0], p[2])) continue; const k = rnd() < 0.4 ? 5 : 2; for (let j = 0; j < k; j++) {
    const x = p[0] + rr(-1, 1) * p[3] * 0.8, z = p[2] + rr(-1, 1) * p[3] * 0.8; if (caveD(x, p[1], z) > -0.8) continue; const u = wall(x, p[1], z, 0, 1, 0), d = wall(x, p[1], z, 0, -1, 0); if (u < 0 || d < 0) continue; const H = u + d, y1 = p[1] + u, y0 = p[1] - d;
    if (j < k - 1 || rnd() < 0.5) { const s = min(rr(0.5, 1.5) * (rnd() < 0.15 ? 2 : 1), H * 0.3); if (rnd() < 0.62) put(0, x, y1 + 0.35, z, s, qMul(qAxis(1, 0, 0, PI), qAxis(0, 1, 0, rnd() * 6)), 11); if (rnd() < 0.45) put(0, x + rr(-0.3, 0.3), y0 - 0.3, z + rr(-0.3, 0.3), s * 0.75, qAxis(0, 1, 0, rnd() * 6), 11); }
    else if (rnd() < 0.7) put(1 + (rnd() * 2 | 0), x, y0 + 0.1, z, rr(0.3, 1.2), qRand(), 11); } }
  for (const n of CAVE.nodes) for (let k = 0; k < 46; k++) { const a = rnd() * TAU, r = n.r * sqrt(rnd()) * 1.1, x = n.x + cos(a) * r, z = n.z + sin(a) * r; if (caveD(x, n.y, z) > -0.8) continue; const u = wall(x, n.y, z, 0, 1, 0), d = wall(x, n.y, z, 0, -1, 0); if (u < 0 || d < 0) continue; if (rnd() < 0.6) put(0, x, n.y + u + 0.4, z, rr(0.8, 3.6), qMul(qAxis(1, 0, 0, PI), qAxis(0, 1, 0, rnd() * 6)), 11); else if (rnd() < 0.6) put(0, x, n.y - d - 0.4, z, rr(0.7, 2.6), qAxis(0, 1, 0, rnd() * 6), 11); else put(1 + (rnd() * 2 | 0), x, n.y - d + 0.2, z, rr(0.6, 2.2), qRand(), 11); }
  // crystals: clusters growing out of the walls
  for (const P of CAVE.edges) if (P.ent === undefined) for (let k = 4; k < P.length - 3; k += 5 + (rnd() * 9 | 0)) { const p = P[k], a = rnd() * TAU, e = rr(-0.9, 0.7), d = nrm3([cos(a), e, sin(a)]), t = wall(p[0], p[1], p[2], ...d); if (t < 0 || near(p[0], p[2])) continue; for (let j = 0; j < 9; j++) { const o = [p[0] + d[0] * (t + 0.15) + rr(-0.7, 0.7), p[1] + d[1] * (t + 0.15) + rr(-0.6, 0.6), p[2] + d[2] * (t + 0.15) + rr(-0.7, 0.7)], n = nrm3([-d[0] + rr(-0.6, 0.6), -d[1] + rr(-0.6, 0.6), -d[2] + rr(-0.6, 0.6)]); put(3, ...o, rr(0.25, 1.1), qMul(qFromY(...n), qAxis(0, 1, 0, rnd() * 6)), 12); } }
  let n = 0; CAVE.dec = []; const all = []; I.forEach((a, m) => { // sorted by table cell so each chunk's are one run
    const K = []; for (let i = 0; i < a.length; i += 12) K.push([caveKey(a[i], a[i + 1], a[i + 2]), i]); K.sort((p, q) => p[0] - q[0]); const R = new Map(); for (const [k, i] of K) { let r = R.get(k); if (!r) R.set(k, r = [n, 0]); r[1]++; n++; for (let j = 0; j < 12; j++) all.push(a[i + j]); } CAVE.dec.push([meshIds[m], [...R].map(([k, r]) => { const x = k % CGX, y = floor(k / CGX) % CGY, z = floor(k / CGX / CGY); return [CX0 + (x + 0.5) * CCH, CY0 + (y + 0.5) * CCH, CX0 + (z + 0.5) * CCH, r[0], r[1]]; })]); });
  CAVE.decB = buf(new Float32Array(all), BU.VERTEX);
}
// guideline geometry (ship vertex format): a white cord down every passage, pegged to the rock, with arrow markers pointing
// to the nearest way out. At a sinkhole it is tied to a stake on the rim and runs down the wall that becomes the floor.
const peg = (m, a, b) => { m.set(IRON, 0.5); m.tube([a, b], 0.022, 5); };
function lineArrow(m, q, t, n) { // both faces, so it reads from above and below; n = off the rock
  const w = nrm3(crs3(n, t)), o = [0, 1, 2].map((k) => q[k] + n[k] * 0.03), at = (a, b) => [0, 1, 2].map((k) => o[k] + t[k] * a + w[k] * b); m.set(OCHRE, 0.9);
  for (const u of [-1, 1]) { const A = [at(0.26, 0), at(-0.13, 0.16), at(-0.13, -0.16)].map((p) => m.v(...p, n[0] * u, n[1] * u, n[2] * u, 0, 0.1)); u > 0 ? m.i.push(A[0], A[1], A[2]) : m.i.push(A[0], A[2], A[1]); }
}
function mouthLine(m, P) {
  const e = CAVE.ents[P.ent], end = P[P.length - 1], hx = end[0] - e.x, hz = end[2] - e.z, hl = hypot(hx, hz), H = [hx / hl, hz / hl], D = [], Z = [], N = [];
  for (let k = 0; k < P.length - 1; k++) { const a = P[k], b = P[k + 1], L = hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), n = Math.ceil(L / 1.5); for (let j = 0; j < n; j++) D.push(mix3(a, b, j / n)); } D.push(end.slice(0, 3));
  const K = D.filter((p) => p[1] < e.h - 2.5), n = K.length, off = [], nor = [];
  for (let k = 0; k < n; k++) { // the side of the shaft that turns into the floor lower down
    const a = K[max(k - 4, 0)], b = K[min(k + 4, n - 1)], th = (b[0] - a[0]) * H[0] + (b[2] - a[2]) * H[1], ty = b[1] - a[1], l = hypot(th, ty), q = mix(ty / l, 0, sstep(n - 8, n - 1, k)), v = mix(-th / l, -1, sstep(n - 8, n - 1, k)), u = nrm3([H[0] * q, v, H[1] * q]);
    let t = 0; const lim = k > n - 8 ? 3.1 : 11; while (t < lim && caveD(K[k][0] + u[0] * (t + 0.1), K[k][1] + u[1] * (t + 0.1), K[k][2] + u[2] * (t + 0.1)) < -0.35) t += 0.1; off.push(t); nor.push(u);
  }
  for (let k = 0; k < n; k++) { let o = off[k]; for (let j = -2; j <= 2; j++) o = min(o, off[clamp(k + j, 0, n - 1)] + abs(j) * 0.7); Z.push([0, 1, 2].map((q) => K[k][q] + nor[k][q] * o)); N.push([-nor[k][0], -nor[k][1], -nor[k][2]]); }
  // the stake on the rim, and the cord over the lip: lifted wherever it would cut the ground
  const r = e.r + 4.5, sx = e.x - H[0] * r, sz = e.z - H[1] * r, sy = hAt(sx, sz), top = [sx, sy + 1.05, sz]; m.set(OAK, 0.4); m.tube([[sx - H[0] * 0.15, sy - 0.8, sz - H[1] * 0.15], [sx, sy + 1.25, sz]], 0.07, 8); m.set(ROPE, 0.8); m.tube([[sx, sy + 0.98, sz], [sx, sy + 1.12, sz]], 0.1, 8);
  const Y = [top]; for (let k = 1; k < 10; k++) { const p = mix3(top, Z[0], k / 10); for (let j = 0; j < 40 && caveD(...p) > -0.2 && p[1] < hAt(p[0], p[2]) + 0.12; j++) p[1] += 0.1; Y.push(p); }
  const W = [...Y, ...Z], V = [...Y.map(() => [0, 1, 0]), ...N];
  for (let k = 0; k < W.length - 1; k += 12) { const i0 = m.i.length, Q = W.slice(k, k + 13); m.set(ROPE, 0.95); m.tube(Q, 0.024, 6);
    for (let j = 0; j < Q.length - 1; j += 4) { const i = k + j, t = nrm3([Q[j][0] - Q[j + 1][0], Q[j][1] - Q[j + 1][1], Q[j][2] - Q[j + 1][2]]); if (i < Y.length) continue; pin(m, Q[j], V[i]); lineArrow(m, mix3(Q[j], Q[j + 1], 0.5), t, V[i]); }
    CAVE.lineR.push([Q[Q.length >> 1], i0, m.i.length - i0]); }
  CAVE.mouths.push(W);
}
// an iron pin from the cord into the rock behind it (dir points off the rock), where there is rock within reach
function pin(m, p, dir) { for (let t = 0; t < 1.6; t += 0.1) if (caveD(p[0] - dir[0] * t, p[1] - dir[1] * t, p[2] - dir[2] * t) > 0) { peg(m, [0, 1, 2].map((k) => p[k] + dir[k] * 0.04), [0, 1, 2].map((k) => p[k] - dir[k] * (t + 0.25))); return; } }
function caveLine(m) {
  // distance to the nearest sinkhole along the network, by relaxation over passage points
  const pts = [], key = new Map(), at = (p) => { const k = `${round(p[0])},${round(p[2])},${round(p[1])}`; let i = key.get(k); if (i === undefined) { i = pts.length; key.set(k, i); pts.push([p, [], 1e9]); } return i; }, L = CAVE.edges.map((P) => P.map(at));
  for (const l of L) for (let k = 0; k < l.length - 1; k++) { const a = l[k], b = l[k + 1], d = hypot(pts[a][0][0] - pts[b][0][0], pts[a][0][1] - pts[b][0][1], pts[a][0][2] - pts[b][0][2]); pts[a][1].push([b, d]); pts[b][1].push([a, d]); }
  const Qe = []; CAVE.edges.forEach((P, i) => { if (P.ent !== undefined) { pts[L[i][0]][2] = 0; Qe.push(L[i][0]); } }); while (Qe.length) { const a = Qe.shift(); for (const [b, d] of pts[a][1]) if (pts[a][2] + d < pts[b][2] - 0.01) { pts[b][2] = pts[a][2] + d; Qe.push(b); } }
  CAVE.reach = pts.every((p) => p[2] < 1e8); CAVE.len = CAVE.edges.reduce((s, P) => s + P.reduce((t, p, k) => k ? t + hypot(p[0] - P[k - 1][0], p[1] - P[k - 1][1], p[2] - P[k - 1][2]) : 0, 0), 0);
  CAVE.lineR = []; CAVE.mouths = []; const UP = [0, 1, 0];
  for (let e = 0; e < L.length; e++) { const P = CAVE.edges[e], l = L[e]; if (P.ent !== undefined) { mouthLine(m, P); continue; }
    for (let k = 0; k < P.length - 1; k += 6) { const i0 = m.i.length, Z = []; for (let j = k; j <= min(k + 6, P.length - 1); j++) { const p = P[j]; let y = p[1]; for (let t = 0; t < p[3] * 0.62; t += 0.4) { if (caveD(p[0], y - 0.9, p[2]) > 0) break; y -= 0.4; } Z.push([p[0], y, p[2]]); } m.set(ROPE, 0.95); m.tube(Z, 0.02, 5);
      for (let j = 0; j < Z.length - 1; j++) { pin(m, Z[j], UP); if (j & 1) continue; const a = pts[l[k + j]][2], b = pts[l[k + j + 1]][2], s = a > b ? 1 : -1, t = nrm3([(Z[j + 1][0] - Z[j][0]) * s, (Z[j + 1][1] - Z[j][1]) * s, (Z[j + 1][2] - Z[j][2]) * s]); lineArrow(m, mix3(Z[j], Z[j + 1], 0.5), t, nrm3(crs3(t, crs3(UP, t)))); }
      CAVE.lineR.push([Z[Z.length >> 1], i0, m.i.length - i0]); } }
}
