// ============================================================================
// the open ocean around the garden: a 5 km seabed (heightfield) drawn as a camera-centred grid with two levels of
// detail, a CPU copy of it for collision and the map, and a shadow map that follows the camera out there.
// The garden in the middle (main.js voxel terrain, ~380 m) blends into the same height function at its edge.
// ============================================================================
const W_HMAP = W_NOISE + /*wgsl*/`
@group(0) @binding(0) var<storage, read_write> O: array<vec2f>;
@group(0) @binding(1) var<uniform> row0: vec4u;
` + W_HFN + /*wgsl*/`
@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) gid: vec3u) {
  let id = gid + vec3u(0u, row0.x, 0u);
  if (id.x >= ${WN}u || id.y >= ${WN}u) { return; }
  O[id.x + id.y * ${WN}u] = Hw(vec2f(${W0}.) + (vec2f(id.xy) + .5) * ${WC}.);
}
`;
let HM = null; // CPU copy: height, rock per texel
let tH = null;
async function genHeight() {
  HM = await memo('height', W_HMAP, genHeightGPU);
  tH = device.createTexture({ size: [WN, WN], format: 'rg32float', usage: TU.TEXTURE_BINDING | TU.COPY_DST });
  Q.writeTexture({ texture: tH }, HM, { bytesPerRow: WN * 8 }, [WN, WN]);
}
async function genHeightGPU() {
  const m = mod(W_HMAP), p = device.createComputePipeline({ layout: 'auto', compute: { module: m, entryPoint: 'main' } });
  const size = WN * WN * 8;
  const b = device.createBuffer({ size, usage: BU.STORAGE | BU.COPY_SRC }), r = device.createBuffer({ size, usage: BU.MAP_READ | BU.COPY_DST });
  // 256 rows per submit (short GPU jobs: no driver timeout)
  for (let r0 = 0; r0 < WN; r0 += 256) {
    const bu = buf(new Uint32Array([r0, 0, 0, 0]), BU.UNIFORM), e1 = device.createCommandEncoder(), c1 = e1.beginComputePass();
    c1.setPipeline(p); c1.setBindGroup(0, device.createBindGroup({ layout: p.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer: b } }, { binding: 1, resource: { buffer: bu } }] }));
    c1.dispatchWorkgroups(WN / 8, 256 / 8); c1.end(); Q.submit([e1.finish()]);
    await Q.onSubmittedWorkDone(); bu.destroy();
  }
  const e = device.createCommandEncoder();
  e.copyBufferToBuffer(b, 0, r, 0, size);
  Q.submit([e.finish()]);
  await r.mapAsync(GPUMapMode.READ);
  const h = new Float32Array(r.getMappedRange().slice(0));
  r.unmap(); r.destroy(); b.destroy(); return h;
}
// bilinear height (allocation-free)
function hAt(x, z) {
  if (inLand(x, z)) return landAt(x, z);
  let u = (x - W0) / WC - 0.5, v = (z - W0) / WC - 0.5;
  u = u < 0 ? 0 : u > WN - 1.001 ? WN - 1.001 : u; v = v < 0 ? 0 : v > WN - 1.001 ? WN - 1.001 : v;
  const i = u | 0, j = v | 0, fu = u - i, fv = v - j, k = (i + j * WN) * 2;
  const a = HM[k] + (HM[k + 2] - HM[k]) * fu, b = HM[k + WN * 2] + (HM[k + WN * 2 + 2] - HM[k + WN * 2]) * fu;
  return a + (b - a) * fv;
}
const rockAt = (x, z) => { const i = clamp(round((x - W0) / WC - 0.5), 0, WN - 1), j = clamp(round((z - W0) / WC - 0.5), 0, WN - 1); return HM[(i + j * WN) * 2 + 1]; };

// ---- camera-centred grid: 32x32-quad patches; level 0 (2 m cells) 4x4 patches, levels 1 and 2 (4 m, 8 m) rings of 12
const PQ = 32, NPATCH = 40;
function patchMesh() {
  const v = new Uint16Array((PQ + 1) * (PQ + 1) * 2), ix = new Uint16Array(PQ * PQ * 6);
  for (let j = 0, k = 0; j <= PQ; j++) for (let i = 0; i <= PQ; i++, k += 2) { v[k] = i; v[k + 1] = j; }
  for (let j = 0, k = 0; j < PQ; j++) for (let i = 0; i < PQ; i++) { const a = i + j * (PQ + 1); ix[k++] = a; ix[k++] = a + PQ + 1; ix[k++] = a + 1; ix[k++] = a + 1; ix[k++] = a + PQ + 1; ix[k++] = a + PQ + 2; }
  return { v, ix };
}
const PATCH = new Float32Array(NPATCH * 8);
let patchC = [1e9, 1e9];
// fills PATCH around (cx, cz); returns true if it changed. Per patch: origin x, z, cell, level, centre x, z, 0, 0
function patches(cx, cz) {
  const sx = floor(cx / 16) * 16, sz = floor(cz / 16) * 16;
  if (sx === patchC[0] && sz === patchC[1]) return false;
  patchC[0] = sx; patchC[1] = sz;
  let n = 0;
  const put = (ox, oz, cell, lv) => { const o = n++ * 8; PATCH[o] = ox; PATCH[o + 1] = oz; PATCH[o + 2] = cell; PATCH[o + 3] = lv; PATCH[o + 4] = sx; PATCH[o + 5] = sz; };
  for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) put(sx - 128 + i * 64, sz - 128 + j * 64, 2, 0);
  for (let L = 1; L < 3; L++) { const c = 2 << L, w = 32 * c, h = 2 * w; for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) if (i === 0 || i === 3 || j === 0 || j === 3) put(sx - h + i * w, sz - h + j * w, c, L); }
  return true;
}

// ---- plants and rocks out in the open, made per 32 m tile as you swim (a few tiles a frame, into fixed pool slots)
const TS = 32, TR = 4, NSLOT = 100, LCAP = 4000, RCAP = 40, RMESH = [14, 15, 17], RP = 3, RT = RP + NPROP, RK = RT + NTINY; // kinds of rock, then of sponge and coral, then of small life (reef.js); // tile size, tiles out to TR around you
const slotKey = new Int32Array(NSLOT).fill(-1), slotNL = new Uint16Array(NSLOT), slotNR = new Uint16Array(NSLOT * RK), slotLo = new Float32Array(NSLOT), slotHi = new Float32Array(NSLOT);
const LTMP = new ArrayBuffer(LCAP * 36), LF = new Float32Array(LTMP), LU = new Uint8Array(LTMP), RTMP = new Float32Array(RCAP * RK * 12);
let tLn = 0, tLo = 0, tHi = 0, tSeed = 1, tileCX = 1e9, tileCZ = 1e9;
const trnd = () => { tSeed = (tSeed + 0x6D2B79F5) | 0; let t = Math.imul(tSeed ^ (tSeed >>> 15), 1 | tSeed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const trr = (a, b) => a + (b - a) * trnd();
function tLeaf(x, y, z, len, yaw, tilt, wid, hA, type, bend) {
  if (tLn >= LCAP) return;
  const o = tLn * 9; LF[o] = x; LF[o + 1] = y; LF[o + 2] = z; LF[o + 3] = len; LF[o + 4] = yaw; LF[o + 5] = tilt; LF[o + 6] = wid; LF[o + 7] = hA;
  const u = tLn * 36 + 32; LU[u] = type; LU[u + 1] = trnd() * 255; LU[u + 2] = trnd() * 255; LU[u + 3] = bend * 255;
  if (y - len < tLo) tLo = y - len; if (y + len > tHi) tHi = y + len; tLn++;
}
const TKEEP = [], tKeep = []; // [x, z, radius]: homes of animals (more.js) that no loose rock or coral may cover; those near the tile in the making
function tRock(slot, k, x, y, z, sc, ts) {
  if (k >= 100) k += RP - 100; else if (k > 2 && k < 7) k = RP + spPick(k > 4, x, z); const sp = k < RP ? 0 : k < RT ? k - RP : k - RT;
  const n = slotNR[slot * RK + k]; if (n >= RCAP) return;
  const o = (k * RCAP + n) * 12; let a = trr(-1, 1), b = trr(-1, 1), c = trr(-1, 1), d = trr(-1, 1); const l = sqrt(a * a + b * b + c * c + d * d) || 1;
  RTMP[o] = x; RTMP[o + 1] = y; RTMP[o + 2] = z; RTMP[o + 3] = sc; RTMP[o + 4] = a / l; RTMP[o + 5] = b / l; RTMP[o + 6] = c / l; RTMP[o + 7] = d / l;
  if (k > 2) { const w = trr(0, TAU), tl = trr(0, 0.16); RTMP[o + 4] = tl; RTMP[o + 5] = sin(w / 2); RTMP[o + 6] = 0; RTMP[o + 7] = cos(w / 2); const q = 1 / sqrt(1 + tl * tl); for (let j = 4; j < 8; j++) RTMP[o + j] *= q; } // living things stand up
  RTMP[o + 8] = k < RP ? 1 : k < RT ? isSponge(sp) ? 4 : 5 : 14; RTMP[o + 9] = trnd(); RTMP[o + 10] = ts; RTMP[o + 11] = sp; for (const e of tKeep) if ((e[0] - x) ** 2 + (e[1] - z) ** 2 < (e[2] + sc) ** 2) return; slotNR[slot * RK + k] = n + 1;
  if (y - sc < tLo) tLo = y - sc;
  if (y + sc > tHi) tHi = y + sc;
}
// keep out of the garden (it has its own) and off the set-piece sites
function tFree(x, z) {
  if (abs(x) < 194 && abs(z) < 194 || hAt(x, z) > -3) return false;
  for (const { p } of RELICS) { const dx = p[0] - x, dz = p[2] - z; if (dx * dx + dz * dz < 25) return false; }
  for (const e of CAVE.ents) { const f = e.f, dx = x - e.x, dz = z - e.z, a = f && e.k < 3 ? dx - f[0] * 14 : 1e3, b = f ? dz - f[1] * 14 : 0; if (dx * dx + dz * dz < (e.d + 1) * (e.d + 1) || a * a + b * b < (LV ? 700 : 400) || (LV && f && e.k < 3 && (dx + f[0] * 13) ** 2 + (dz + f[1] * 13) ** 2 < 1100)) return false; }
  for (let i = 0; i < SITES.length; i++) { const s = SITES[i], dx = x - s[0], dz = z - s[1]; if (dx * dx + dz * dz < s[2] * s[2] * 1.3) return false; }
  { const a = x - VIL[0], b = z - VIL[2]; if (a * a + b * b < 23 * 23) return false; }
  return true;
}
// a giant kelp plant: stipes with blades all the way up
function tKelp(x, y, z, H, full) {
  const st = 2 + (trnd() < 0.5), ph = trnd() * TAU, tw = trr(0.1, 0.28), sr = trr(0.2, 0.5), sc = trr(0.75, 1.2);
  for (let s = 0; s < st; s++) for (let h = 0; h < H - 1; h += 1.7) { const a = ph + s * TAU / st + h * tw, r = sr * (1 - 0.6 * h / H); tLeaf(x + cos(a) * r, y + h, z + sin(a) * r, 2.1, a + PI / 2, 0.1, 0.17, h, 1, 0.3); }
  for (let i = floor(H * 22 * full); i > 0; i--) {
    const t = pow(trnd(), 0.9), h = t * H, a = ph + ((trnd() * st) | 0) * TAU / st + h * tw, r = sr * (1 - 0.6 * h / H);
    const L = ((0.55 + 0.75 * trnd() * trnd()) * (1 - 0.5 * t * t) * sc + 0.25) * 1.15;
    tLeaf(x + cos(a) * r, y + h, z + sin(a) * r, L, trnd() * TAU, mix(trr(0.4, 1), trr(0.15, 0.45), t), L * trr(0.15, 0.21) + 0.03, h, 0, trr(0.38, 0.95));
  }
}
// the heart of the two wide places, so that there is something to see where the map points: heads of rock grown over with coral on
// the plateau, a sponge garden among boulders in the deep basin. By tile: kind, x, y, z, size
let SPOTS_ = null;
function spots() {
  SPOTS_ = new Map(); let n = 0; const R = (a, b) => a + (b - a) * ihash(n++, 77, 5), put = (k, x, y, z, s) => { const q = floor(x / TS) * 4096 + floor(z / TS); let L = SPOTS_.get(q); if (!L) SPOTS_.set(q, L = []); L.push([k, x, y, z, s]); };
  for (const [X, Z, heads, far, big, grow, reef] of [[-1450, 1300, 16, 30, 4.2, 72, true], [1500, -1350, 10, 24, 2.6, 34, false]]) for (let h = 0; h < heads; h++) {
    const a = h * 2.39996 + 0.6, r = far * sqrt(h / heads), kin = reef ? [SP.stag, SP.table, SP.table, SP.brain, SP.pillar, SP.leaf, SP.bush, SP.fan, SP.tubes, SP.leather] : [SP.vase, SP.barrel, SP.tubes, SP.rope, SP.fan, SP.tree, SP.vase], cx = X + cos(a) * r + R(-2, 2), cz = Z + sin(a) * r + R(-2, 2), B = []; if (!tFree(cx, cz)) continue;
    for (let i = 0; i < 6; i++) { const s = big * (i ? R(0.3, 0.62) : R(0.65, 1)), e = i ? R(0.55, 1.05) * big : 0, b = R(0, TAU), x = cx + cos(b) * e, z = cz + sin(b) * e, y = hAt(x, z) + s * 0.12 - 0.2; B.push([x, y, z, s]); put(2, x, y, z, s); }
    for (let i = 0; i < (LV ? grow * 0.6 : grow); i++) { const b = R(0, TAU), e = sqrt(R(0, 1)) * big * 1.6, x = cx + cos(b) * e, z = cz + sin(b) * e; let y = hAt(x, z); for (const q of B) { const d = hypot(x - q[0], z - q[2]) / (q[3] * 1.05); if (d < 1) y = max(y, q[1] + q[3] * 0.93 * sqrt(1 - d * d)); } const m = R(0, 1); put(100 + kin[(R(0, 0.999) * 3 + h * 2.3 | 0) % kin.length], x, y - 0.14, z, (reef ? 0.55 : 0.7) + (reef ? 1.3 : 1.7) * m * m); }
  }
}
function makeTile(slot, tx, tz) {
  tSeed = Math.imul(tx, 73856093) ^ Math.imul(tz, 19349663) ^ 0x5bd1e995; tLn = 0; tLo = 1e9; tHi = -1e9;
  for (let k = 0; k < RK; k++) slotNR[slot * RK + k] = 0;
  const x0 = tx * TS, z0 = tz * TS; tKeep.length = 0; for (const e of TKEEP) if (abs(e[0] - x0 - 16) < 26 && abs(e[1] - z0 - 16) < 26) tKeep.push(e);
  for (let i = 0; i < 150; i++) {
    const x = x0 + trnd() * TS, z = z0 + trnd() * TS; if (!tFree(x, z)) continue;
    const h = hAt(x, z), gx = hAt(x + 1, z) - hAt(x - 1, z), gz = hAt(x, z + 1) - hAt(x, z - 1), ny = 2 / sqrt(gx * gx + gz * gz + 4), rk = rockAt(x, z);
    const u = trnd(), lush = clamp((h + 70) / 40, 0, 1); // light decides how much grows: lush shallows, bare deep floor
    // kelp forests on rocky ground in the upper 40 m; patches decided at 60 m scale so forests have edges
    const kz = fbm(x * 0.017, 3, z * 0.017, 2);
    if (h > -45 && ny > 0.75 && kz > 0.5 && u < 0.4 * lush * (0.5 + rk)) tKelp(x, h - 0.3, z, min(-h - 2, trr(10, 26)), 0.55);
    // seagrass meadows on the flat sand
    else if (ny > 0.9 && rk < 0.25 && h > -45 && fbm(x * 0.04, 7, z * 0.04, 2) > 0.45 && u < 0.75 * lush) {
      for (let j = 6 + trnd() * 12 | 0; j > 0; j--) { const a = trnd() * TAU, r = trnd() * 0.6; tLeaf(x + cos(a) * r, h - 0.15, z + sin(a) * r, trr(0.6, 1.8), a, trr(0.05, 0.5), trr(0.08, 0.16), 2.5, 2, trr(0.3, 0.8)); }
    }
    // red and brown algae tufts on rock
    else if ((rk > 0.15 && u < 0.45 * lush + 0.06) || u < 0.06 * lush) {
      for (let j = 5 + trnd() * 10 | 0; j > 0; j--) { const a = trnd() * TAU, r = trnd() * 0.4; tLeaf(x + cos(a) * r, h - 0.1, z + sin(a) * r, trr(0.4, 1.4), a, trr(0.1, 0.9), trr(0.1, 0.22), 1.5, trnd() < 0.7 ? 3 : 4, trr(0.3, 0.8)); }
    }
    // sponge and coral gardens: on rock, and scattered clumps even on the dark deep floor (the torch brings out their colour)
    if (trnd() < 0.015 + rk * 0.12 + (h > -40 ? 0.02 : 0)) {
      const c = trnd() < (h > -45 ? 0.6 : 0.25), kd = c ? 5 + ((trnd() * 2) | 0) : 3 + ((trnd() * 2) | 0);
      for (let j = 2 + trnd() * 5 | 0; j > 0; j--) { const px = x + trr(-1.3, 1.3), pz = z + trr(-1.3, 1.3); tRock(slot, trnd() < 0.8 ? kd : 3, px, hAt(px, pz) - 0.08, pz, trr(0.35, 1) * (trnd() < 0.12 ? 1.7 : 1), 1); }
    }
    // rocks: boulders on ridges and canyon walls, stones everywhere
    if (trnd() < 0.08 + rk * 0.5) { const sc = trnd() < 0.15 + rk * 0.3 ? trr(1.2, 3.2) : trr(0.3, 1.1); tRock(slot, sc > 1.15 ? 2 : (trnd() * 2) | 0, x, h + sc * 0.15 * ny - 0.2, z, sc, sc > 1.15 ? 0 : 96); }
  }
  for (let i = 0; i < 9; i++) { // small life
    const x = x0 + trnd() * TS, z = z0 + trnd() * TS, u = trnd(), rk = rockAt(x, z); if (!tFree(x, z)) continue; const kd = rk > 0.3 ? (u < 0.5 ? 0 : u < 0.75 ? 1 : 2) : u < 0.5 ? 1 : u < 0.85 ? 3 : 0;
    for (let j = kd ? 1 : 1 + trnd() * 5 | 0; j > 0; j--) { const px = x + trr(-0.7, 0.7), pz = z + trr(-0.7, 0.7); tRock(slot, RT + kd, px, hAt(px, pz) - 0.01, pz, [trr(0.13, 0.26), trr(0.1, 0.22), trr(0.2, 0.42), trr(0.24, 0.42)][kd], 1); }
  }
  if (!SPOTS_) spots(); for (const q of SPOTS_.get(tx * 4096 + tz) || []) if (tFree(q[1], q[3])) tRock(slot, q[0], q[1], q[2], q[3], q[4], q[0] === 2 ? 0 : 1);
  hardTile(slot); slotKey[slot] = tx * 4096 + tz; slotNL[slot] = tLn; slotLo[slot] = tLo; slotHi[slot] = tHi;
  Q.writeBuffer(bOutL, slot * LCAP * 36, LTMP, 0, tLn * 36);
  for (let k = 0; k < RK; k++) if (slotNR[slot * RK + k]) Q.writeBuffer(bOutR, (slot * RK + k) * RCAP * 48, RTMP.buffer, k * RCAP * 48, slotNR[slot * RK + k] * 48);
}
let bOutL = null, bOutR = null, tileNew = 0, tileWait = false; // tiles made since the shadow map was drawn; more to come
// called once a frame: makes up to two missing tiles around (cx, cz), reusing slots that went out of range
function tilesUpdate(cx, cz) {
  const ctx = floor(cx / TS), ctz = floor(cz / TS);
  let made = 0; tileWait = false;
  for (let r = 0; r <= TR && made < 2; r++) for (let j = -r; j <= r && made < 2; j++) for (let i = -r; i <= r && made < 2; i++) {
    if (max(abs(i), abs(j)) !== r) continue;
    const tx = ctx + i, tz = ctz + j, key = tx * 4096 + tz;
    let have = false; for (let s = 0; s < NSLOT; s++) if (slotKey[s] === key) { have = true; break; }
    if (have) continue;
    // a free slot, or the one furthest away
    let best = -1, bd = -1;
    for (let s = 0; s < NSLOT; s++) {
      if (slotKey[s] === -1) { best = s; break; }
      const sx = Math.round(slotKey[s] / 4096), sz = slotKey[s] - sx * 4096, d = max(abs(sx - ctx), abs(sz - ctz));
      if (d > TR && d > bd) { bd = d; best = s; }
    }
    if (best < 0) return;
    makeTile(best, tx, tz); made++; tileNew++; tileWait = true;
  }
}
