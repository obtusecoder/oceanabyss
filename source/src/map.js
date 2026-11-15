// ============================================================================
// map overlay (M: area around you, M again: the whole 5 km, M again: off). Shaded relief of the seabed, numbered
// places, where you are and which way you face, and the distance and compass bearing to every place.
// It only shows the way: there is no teleporting.
// ============================================================================
const MAPN = 384, mapEl = document.getElementById('mp'), mapCv = document.getElementById('mc'), mapLg = document.getElementById('ml'), mapCx = mapCv.getContext('2d');
let mapMode = 0, mapWorld = null, mapLocal = null, mapT = 0;
const MV = { x: 0, z: 0, w: 1 }; // view of the current base: corner x, z and width (m)
// relief of the square (x0, z0, w) with labelled places, as a canvas
function mapRender(x0, z0, w) {
  const n = 192, H = new Float32Array(n * n), c = document.createElement('canvas');
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) H[i + n * j] = hAt(x0 + (i + 0.5) / n * w, z0 + (j + 0.5) / n * w);
  c.width = c.height = n; const cx = c.getContext('2d'), im = cx.createImageData(n, n), px = w / n, ci = w > 2000 ? 20 : 5;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const h = H[i + n * j], hx = H[min(i + 1, n - 1) + n * j] - H[max(i - 1, 0) + n * j], hz = H[i + n * min(j + 1, n - 1)] - H[i + n * max(j - 1, 0)];
    // light from the north-west, slopes exaggerated so canyons read; shallow is light, deep is dark
    const sh = clamp(0.62 + (-hx - hz) / (4 * px) * (w > 2000 ? 6 : 1.5), 0.15, 1.3), t = clamp((h + 150) / 140, 0, 1);
    const ct = abs(((h % ci) + ci) % ci - ci / 2) > ci / 2 - ci * 0.06 ? 0.8 : 1, k = (i + n * j) * 4;
    im.data[k] = mix(4, 140, t * t * t) * sh * ct; im.data[k + 1] = mix(14, 172, t * t) * sh * ct; im.data[k + 2] = mix(40, 160, t) * sh * ct; im.data[k + 3] = 255;
  }
  cx.putImageData(im, 0, 0);
  const b = document.createElement('canvas'); b.width = b.height = MAPN;
  const bx = b.getContext('2d'); bx.imageSmoothingQuality = 'high'; bx.drawImage(c, 0, 0, MAPN, MAPN);
  // north arrow and scale bar
  bx.fillStyle = '#e8fbff'; bx.strokeStyle = '#e8fbff'; bx.lineWidth = 2; bx.font = '600 12px system-ui, sans-serif'; bx.textAlign = 'center';
  bx.beginPath(); bx.moveTo(MAPN - 22, 12); bx.lineTo(MAPN - 28, 30); bx.lineTo(MAPN - 22, 26); bx.lineTo(MAPN - 16, 30); bx.closePath(); bx.fill();
  bx.fillText('N', MAPN - 22, 44);
  const sl = w > 2000 ? 1000 : 100, sb = sl / w * MAPN;
  bx.beginPath(); bx.moveTo(12, MAPN - 14); bx.lineTo(12 + sb, MAPN - 14); bx.moveTo(12, MAPN - 18); bx.lineTo(12, MAPN - 10); bx.moveTo(12 + sb, MAPN - 18); bx.lineTo(12 + sb, MAPN - 10); bx.stroke();
  bx.textAlign = 'left'; bx.fillText(sl >= 1000 ? '1 km' : '100 m', 18 + sb, MAPN - 10);
  // numbered markers; names go where they overlap nothing else (otherwise the number alone, the list names it)
  const P = (x) => (x - x0) / w * MAPN, Pz = (z) => (z - z0) / w * MAPN;
  const rects = [[MAPN - 40, 0, 40, 50], [0, MAPN - 26, 90, 26]], vis = [];
  const hit = (a) => a[0] < 2 || a[1] < 2 || a[0] + a[2] > MAPN - 2 || a[1] + a[3] > MAPN - 2 || rects.some((r) => a[0] < r[0] + r[2] && r[0] < a[0] + a[2] && a[1] < r[1] + r[3] && r[1] < a[1] + a[3]);
  bx.font = '600 11px system-ui, sans-serif';
  PLACES.forEach((p, k) => { const x = P(p[1]), y = Pz(p[2]); if (x > -8 && y > -8 && x < MAPN + 8 && y < MAPN + 8) { vis.push(k); rects.push([x - 8, y - 8, 16, 16]); } });
  for (const k of vis) {
    const p = PLACES[k], x = P(p[1]), y = Pz(p[2]), tw = bx.measureText(p[0]).width + 6, th = 15;
    bx.fillStyle = '#ffd36b'; bx.beginPath(); bx.arc(x, y, 7, 0, TAU); bx.fill();
    bx.fillStyle = '#062433'; bx.textAlign = 'center'; bx.fillText(String(k + 1), x, y + 4);
    for (const [ox, oy] of [[10, -7], [-10 - tw, -7], [-tw / 2, -24], [-tw / 2, 9], [8, 4], [-8 - tw, 4], [8, -18], [-8 - tw, -18]]) {
      const r = [x + ox, y + oy, tw, th]; if (hit(r)) continue;
      rects.push(r); bx.fillStyle = '#03131cc0'; bx.fillRect(r[0], r[1], tw, th);
      bx.fillStyle = '#e8fbff'; bx.textAlign = 'left'; bx.fillText(p[0], r[0] + 3, r[1] + 11.5); break;
    }
  }
  return b;
}
const COMPASS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
function mapDraw() {
  const cx = F[CX], cz = F[CZ], yaw = F[YAW];
  let base;
  if (mapMode === 2) { base = mapWorld ||= mapRender(W0 + 40, W0 + 40, -2 * W0 - 80); MV.x = W0 + 40; MV.z = W0 + 40; MV.w = -2 * W0 - 80; }
  else {
    // the area map follows you in 200 m steps
    const sx = round(cx / 200) * 200 - 600, sz = round(cz / 200) * 200 - 600;
    if (!mapLocal || sx !== MV.lx || sz !== MV.lz) { mapLocal = mapRender(sx, sz, 1200); MV.lx = sx; MV.lz = sz; }
    base = mapLocal; MV.x = sx; MV.z = sz; MV.w = 1200;
  }
  const c = mapCx, x = (cx - MV.x) / MV.w * MAPN, y = (cz - MV.z) / MV.w * MAPN;
  c.drawImage(base, 0, 0);
  // you: an arrow pointing the way you face
  c.save(); c.translate(x, y); c.rotate(yaw); c.fillStyle = '#ff5a4f'; c.strokeStyle = '#fff'; c.lineWidth = 1.5;
  c.beginPath(); c.moveTo(0, -11); c.lineTo(7, 8); c.lineTo(0, 4); c.lineTo(-7, 8); c.closePath(); c.fill(); c.stroke(); c.restore();
  let s = `You: ${(-F[CY]).toFixed(0)} m deep, facing ${COMPASS[round(((yaw * 180 / PI) % 360 + 360) % 360 / 45) % 8]}\n${mapMode === 2 ? 'Whole ocean (5 km)' : 'Area around you (1.2 km)'} · M to switch\n\n`;
  PLACES.forEach((p, k) => {
    const dx = p[1] - cx, dz = p[2] - cz, d = hypot(dx, dz), b = ((atan2(dx, -dz) * 180 / PI) + 360) % 360;
    s += `${String(k + 1).padStart(2)}  ${p[0].padEnd(19)} ${d < 15 ? '  here' : `${d >= 1000 ? (d / 1000).toFixed(1).padStart(4) + ' km' : d.toFixed(0).padStart(4) + ' m '} ${COMPASS[round(b / 45) % 8].padEnd(2)} ${b.toFixed(0).padStart(3)}°`}\n`;
  });
  mapLg.textContent = s;
}
function mapKey() { mapMode = (mapMode + 1) % 3; mapEl.hidden = !mapMode; if (mapMode) mapDraw(); }
// called every frame: redraws ten times a second while the map is open
function mapTick(dt) { if (mapMode && (mapT += dt) > 0.1) { mapT = 0; mapDraw(); } }
