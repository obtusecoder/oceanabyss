// ============================================================================
// the line reel: clip on at the stake beside a sinkhole (R) and an orange line pays out behind you; follow it back and it
// winds in again. Swimming back over an earlier stretch takes out the loop, so the line is always a way straight home.
// ============================================================================
const RN = 8192, RSEG = 1.6, RL = { n: 0, e: -1, far: 0, pr: null, P: new Float32Array(RN * 3), vb: null, ib: null, t: 0, txt: '', dirty: false };
const rRing = new ArrayBuffer(112), rF = new Float32Array(rRing), rB = new Int8Array(rRing), rU = new Uint8Array(rRing);
const mouthName = (i) => (PLACES.find((p) => p[1] === CAVE.ents[i].x && p[2] === CAVE.ents[i].z) || ['the sinkhole'])[0];
function reelInit() {
  const I = new Uint32Array((RN - 1) * 24); let k = 0; for (let i = 0; i < RN - 1; i++) for (let q = 0; q < 4; q++) { const a = i * 4 + q, b = i * 4 + (q + 1) % 4; I[k++] = a; I[k++] = b; I[k++] = a + 4; I[k++] = b; I[k++] = b + 4; I[k++] = a + 4; }
  RL.vb = buf(new Uint8Array(RN * 112), BU.VERTEX); RL.ib = buf(I, BU.INDEX);
}
// four corners around the line at point i, running towards (tx, ty, tz)
function lineRing(i, x, y, z, tx, ty, tz) {
  const l = sqrt(tx * tx + ty * ty + tz * tz) || 1; tx /= l; ty /= l; tz /= l; let sx = tz, sz = -tx, h = sqrt(sx * sx + sz * sz); if (h < 0.05) { sx = 1; sz = 0; h = 1; } sx /= h; sz /= h;
  const nx = ty * sz, ny = tz * sx - tx * sz, nz = -ty * sx; for (let q = 0; q < 4; q++) { const a = q === 0 ? 1 : q === 2 ? -1 : 0, b = q === 1 ? 1 : q === 3 ? -1 : 0, X = sx * a + nx * b, Y = ny * b, Z = sz * a + nz * b, o = q * 7, u = q * 28;
    rF[o] = x + X * 0.017; rF[o + 1] = y + Y * 0.017; rF[o + 2] = z + Z * 0.017; rB[u + 12] = X * 127; rB[u + 13] = Y * 127; rB[u + 14] = Z * 127; rB[u + 15] = 112; rF[o + 4] = i * RSEG; rF[o + 5] = q * 0.027; rU[u + 24] = 14; rU[u + 25] = 128; }
  Q.writeBuffer(RL.vb, i * 112, rRing);
}
function reelPut(x, y, z) { const P = RL.P, n = RL.n; if (n >= RN - 1) return; P[n * 3] = x; P[n * 3 + 1] = y; P[n * 3 + 2] = z; if (n) { const o = n * 3 - 3; lineRing(n - 1, P[o], P[o + 1], P[o + 2], x - P[o], y - P[o + 1], z - P[o + 2]); } RL.n++; RL.dirty = true; }
const reelOff = () => { RL.n = 0; RL.e = -1; RL.far = 0; RL.dirty = true; };
const R_ON = { reel: 1, label: 'Clip on your line', use() { const i = RL.near, W = CAVE.mouths[i][0]; reelOff(); RL.e = i; reelPut(W[0], W[1], W[2]); sfx |= 16; toast('Line clipped on', 'It pays out behind you. Follow it back to get out'); } };
const R_OFF = { reel: 1, label: 'Unclip your line', use() { reelOff(); sfx |= 16; toast('Line unclipped', ''); } };
// what F does here: a relic, the line, or the ship's bell (story.js)
function reelPrompt(pr) {
  if (pr !== RL.pr) { RL.pr = pr; if (pr || (PZ.prompt && PZ.prompt.reel)) { PZ.prompt = pr; const e = $g('pr'); e.className = pr ? 'on' : ''; if (pr) e.innerHTML = promptHtml(pr.label); } }
}
function reelTick(dt) {
  const x = F[CX], y = F[CY] - 0.28, z = F[CZ], P = RL.P; let pr = null; RL.near = -1;
  for (let i = 0; i < CAVE.mouths.length; i++) { const W = CAVE.mouths[i][0], a = W[0] - x, b = W[1] - y, c = W[2] - z; if (a * a + b * b + c * c < 36) RL.near = i; }
  if (RL.e < 0) { if (RL.near >= 0) pr = R_ON; }
  else {
    let o = (RL.n - 1) * 3, a = x - P[o], b = y - P[o + 1], c = z - P[o + 2], d = sqrt(a * a + b * b + c * c);
    if (d > 40) { reelOff(); toast('Line lost', ''); }
    else {
      // wind in to the earliest stretch within reach
      for (let k = 0; k < RL.n - 4; k++) { const q = k * 3, u = P[q] - x, v = P[q + 1] - y, w = P[q + 2] - z; if (u * u + v * v + w * w < 5.3 && solidAt(x + u * 0.5, y + v * 0.5, z + w * 0.5) < 0.1) { RL.n = k + 1; RL.dirty = true; o = k * 3; a = -u; b = -v; c = -w; d = sqrt(a * a + b * b + c * c); break; } }
      if (d >= RSEG) { const m = floor(d / RSEG), X = P[o], Y = P[o + 1], Z = P[o + 2]; for (let k = 1; k <= m; k++) { const t = k * RSEG / d; reelPut(X + a * t, Y + b * t, Z + c * t); } }
      if (RL.n * RSEG > RL.far) RL.far = RL.n * RSEG;
      const W = CAVE.mouths[RL.e][0], h = hypot(W[0] - x, W[2] - z), sea = F[CVK] < 0.05;
      if (RL.far > 30 && RL.n < 5 && sea) { const n = mouthName(RL.e); reelOff(); acLine = true; sfx |= 2; toast(`Back at the ${n}`, 'Your line is wound in'); }
      else if (sea && (h > 25 || RL.n < 4)) pr = R_OFF;
      if (RL.n > 0) { o = (RL.n - 1) * 3; const X = x - F[FX] * 0.25 - F[UX] * 0.15, Y = y - 0.15, Z = z - F[FZ] * 0.25 - F[UZ] * 0.15; lineRing(RL.n - 1, P[o], P[o + 1], P[o + 2], X - P[o], Y - P[o + 1], Z - P[o + 2]); lineRing(RL.n, X, Y, Z, X - P[o], Y - P[o + 1], Z - P[o + 2]); }
    }
  }
  reelPrompt((PZ.act < 0 && relicNear() >= 0 ? R_REL : null) || pr || bellNear() || vilUse() || landUse());
  if ((RL.t += dt) > 0.25) { RL.t = 0; const s = RL.e < 0 ? '' : `Line ${round(RL.n * RSEG / 5) * 5} m, back to the ${mouthName(RL.e)}`; if (s !== RL.txt) $g('ln').textContent = RL.txt = s; }
}
function reelDraw(r, cx, cy, cz) {
  if (RL.e < 0 || RL.n < 1) return; r.setVertexBuffer(0, RL.vb); r.setVertexBuffer(1, inId); r.setIndexBuffer(RL.ib, 'uint32');
  for (let k = 0; k < RL.n; k += 64) { const q = min(k + 32, RL.n - 1) * 3, x = RL.P[q] - cx, y = RL.P[q + 1] - cy, z = RL.P[q + 2] - cz; if (x * x + y * y + z * z < 120 * 120) r.drawIndexed(min(64, RL.n - k) * 24, 1, k * 24); }
}
// kept with the dive, in decimetres
function reelSave() { if (!RL.dirty) return; RL.dirty = false; const a = []; for (let i = 0; i < RL.n * 3; i++) a.push(round(RL.P[i] * 10)); keep(SK('abyssLine'), JSON.stringify({ e: RL.e, far: RL.far, p: a })); }
function reelLoad() {
  try { const s = JSON.parse(lsGet(SK('abyssLine')) || 'null'); if (!s || !(s.e >= 0) || !CAVE.mouths[s.e] || !Array.isArray(s.p) || s.p.length < 3 || !s.p.every(Number.isFinite)) return;
    const l = s.p.length, W = CAVE.mouths[s.e][0]; if (hypot(s.p[0] / 10 - W[0], s.p[2] / 10 - W[2]) > 2 || hypot(s.p[l - 3] / 10 - F[CX], s.p[l - 2] / 10 - F[CY], s.p[l - 1] / 10 - F[CZ]) > 30) return; RL.e = s.e; RL.far = +s.far || 0; for (let i = 0; i + 2 < l; i += 3) reelPut(s.p[i] / 10, s.p[i + 1] / 10, s.p[i + 2] / 10); } catch {}
}
