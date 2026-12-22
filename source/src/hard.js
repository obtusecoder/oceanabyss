// ============================================================================
// loose rock you can bump into: boulders, stalagmites and big crystals. They are instances on the GPU, so the solid ones
// are listed here a second time, by 24 m squares; the few around the diver (NBR) are tested by solidAt() in main.js.
// A record: x, y, z, size, the direction its own y axis points, kind (0 boulder, 1 dripstone, 2 crystal)
// ============================================================================
const HMIN = 0.6, HMAP = new Map(), HS = 24, hKey = (x, z) => floor(x / HS + 256) * 512 + floor(z / HS + 256);
const HSLOT = 48, SLOTH = new Float32Array(NSLOT * HSLOT * 8), slotHN = new Uint16Array(NSLOT); // the same for the open ocean's tiles (outer.js)
const NBR = new Float32Array(96 * 8); let nbrN = 0, nbrX = 1e9, nbrY = 0, nbrZ = 0, nbrT = -1, tileGen = 0;
// record from an instance (x, y, z, size, quaternion ...) at o in d, to q in t
function hardRec(t, q, d, o, kind) {
  const a = d[o + 4], b = d[o + 5], c = d[o + 6], w = d[o + 7]; t[q] = d[o]; t[q + 1] = d[o + 1]; t[q + 2] = d[o + 2]; t[q + 3] = d[o + 3];
  t[q + 4] = 2 * (a * b - w * c); t[q + 5] = 1 - 2 * (a * a + c * c); t[q + 6] = 2 * (b * c + w * a); t[q + 7] = kind;
}
// everything that stays put: instances of 12 floats, those of at least size m
function hardAdd(d, kind, m) {
  for (let i = 0; i < d.length; i += 12) if (d[i + 3] >= m) { const k = hKey(d[i], d[i + 2]); let a = HMAP.get(k); if (!a) HMAP.set(k, a = []); const q = a.length; a.length += 8; hardRec(a, q, d, i, kind); }
}
const hardPack = () => { for (const [k, a] of HMAP) if (Array.isArray(a)) HMAP.set(k, new Float32Array(a)); };
// a tile was made: its boulders (the first three rock meshes)
function hardTile(slot) {
  let n = 0; for (let k = 0; k < 3; k++) for (let i = 0; i < slotNR[slot * RK + k] && n < HSLOT; i++) { const o = (k * RCAP + i) * 12; if (RTMP[o + 3] >= HMIN) hardRec(SLOTH, (slot * HSLOT + n++) * 8, RTMP, o, 0); }
  slotHN[slot] = n; tileGen++;
}
function nbrTake(a, from, n, x, y, z) {
  for (let i = from; i < from + n * 8; i += 8) { const r = a[i + 3] * 1.7 + 4.5, u = a[i] - x, v = a[i + 1] - y, w = a[i + 2] - z; if (u * u + v * v + w * w < r * r && nbrN < 96) { for (let j = 0; j < 8; j++) NBR[nbrN * 8 + j] = a[i + j]; nbrN++; } }
}
// once a frame: the ones around the diver
function hardNear(x, y, z) {
  const u = x - nbrX, v = y - nbrY, w = z - nbrZ; if (u * u + v * v + w * w < 2.2 && nbrT === tileGen) return;
  nbrX = x; nbrY = y; nbrZ = z; nbrT = tileGen; nbrN = 0;
  for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) { const a = HMAP.get(hKey(x + i * HS, z + j * HS)); if (a) nbrTake(a, 0, a.length / 8, x, y, z); }
  for (let s = 0; s < NSLOT; s++) if (slotKey[s] !== -1 && slotHN[s]) { const tx = Math.round(slotKey[s] / 4096), tz = slotKey[s] - tx * 4096; if (abs((tx + 0.5) * TS - x) < 26 && abs((tz + 0.5) * TS - z) < 26) nbrTake(SLOTH, s * HSLOT * 8, slotHN[s], x, y, z); }
}
// how deep a point is in one of them (m, > 0 inside), at least w
function hardD(x, y, z, w) {
  for (let i = 0; i < nbrN * 8; i += 8) {
    const s = NBR[i + 3], u = x - NBR[i], v = y - NBR[i + 1], q = z - NBR[i + 2], l = u * u + v * v + q * q, R = s * 1.7 + 1; if (l > R * R) continue;
    const a = (u * NBR[i + 4] + v * NBR[i + 5] + q * NBR[i + 6]) / s, p = sqrt(max(l / (s * s) - a * a, 0)), k = NBR[i + 7]; let d;
    if (k < 1) d = (1 - sqrt(p * p / 0.78 + a * a / 0.5)) * 0.78 * s; // meshChunk: rounded, flattened to 0.8 along its y
    else if (k < 2) d = min((a < 0 ? 0.34 - 0.5 * a : 0.34 * exp(-1.7 * a)) - p, 1.5 - a) * s; // dripstone: broad foot, long tip
    else d = min(0.13 - p, 0.9 - a) * s;
    if (d > w) w = d;
  }
  return w;
}
