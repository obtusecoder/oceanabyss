// ============================================================================
// map (M opens / closes it, the scroll wheel zooms): a sea chart of the whole 5 km ocean in the style of a game map.
// Depth-tinted shaded relief with contours and a grid, a compass, an icon for every place, you with your view cone and
// the trail you swam. The side list gives each place's distance and an arrow pointing to it from the way you face.
// It only shows the way: there is no teleporting.
// ============================================================================
const MAPN = 1024, mapEl = document.getElementById('mp'), mapCv = document.getElementById('mc'), mapLg = document.getElementById('ml'), mapCx = mapCv.getContext('2d');
const MW0 = W0 + 40, MWW = -2 * W0 - 80; // charted square: corner and width (m)
let mapOn = false, mapBase = null, mapDet = null, mapT = 0, mapZ = 1, mapZT = 1;
// the view keeps world point x, z at the fraction u, v of the chart: you in the middle, or what the mouse took hold of
const MA = { x: 0, z: 0, u: 0.5, v: 0.5 }, MC = { x: 0.5, y: 0.5, in: true, down: 0, moved: 0 }; let mapFol = true;
const MV = { x: MW0, z: MW0, w: MWW };
// trail of where you have been: one point every 15 m, oldest overwritten
const TRN = 4096, TRAIL = new Float32Array(TRN * 2); let trN = 0, trK = 0;
// depth colour ramp: shallow sand-turquoise, mid teal, deep navy, abyss near-black blue
const RAMP = [[66, 176, 162, 138], [38, 128, 132, 96], [14, 104, 138, 78], [4, 142, 164, 98], [2, 236, 220, 172], [-0.5, 214, 226, 204], [-6, 168, 214, 205], [-25, 92, 178, 190], [-50, 40, 128, 162], [-80, 22, 84, 128], [-120, 12, 46, 86], [-160, 6, 20, 46]];
function rampAt(h, o) {
  let i = 0; while (i < RAMP.length - 2 && h < RAMP[i + 1][0]) i++;
  const a = RAMP[i], b = RAMP[i + 1], t = clamp((h - a[0]) / (b[0] - a[0]), 0, 1);
  o[0] = mix(a[1], b[1], t); o[1] = mix(a[2], b[2], t); o[2] = mix(a[3], b[3], t);
}
// shaded relief of the square (x0, z0, w) at n x n samples, drawn into a canvas of size px
function relief(x0, z0, w, n, px) {
  const H = new Float32Array((n + 2) * (n + 2)), c = document.createElement('canvas'), col = [0, 0, 0];
  for (let j = -1; j <= n; j++) for (let i = -1; i <= n; i++) H[i + 1 + (n + 2) * (j + 1)] = hAt(x0 + (i + 0.5) / n * w, z0 + (j + 0.5) / n * w);
  c.width = c.height = n; const cx = c.getContext('2d'), im = cx.createImageData(n, n), cell = w / n, ci = w > 2000 ? 10 : w > 600 ? 5 : 2;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const k = i + 1 + (n + 2) * (j + 1), h = H[k], hx = (H[k + 1] - H[k - 1]) / (2 * cell), hz = (H[k + n + 2] - H[k - n - 2]) / (2 * cell);
    // light from the north-west plus a little ambient occlusion from the slope
    const nl = 1 / sqrt(hx * hx + hz * hz + 1), sh = clamp(0.55 + (-hx * 0.6 - hz * 0.6 + 0.55) * nl * 0.75, 0.25, 1.35);
    rampAt(h, col);
    // contours: thin lines every ci metres, a stronger one every 5
    const f = (((h / ci) % 1) + 1) % 1, fw = max(abs(hx), abs(hz)) * cell / ci + 0.04, line = clamp(1 - min(f, 1 - f) / fw, 0, 1);
    const major = abs(((h / (ci * 5)) % 1 + 1) % 1 - 0.5) > 0.5 - fw / 5 ? 1 : 0;
    const lk = 1 - line * (major ? 0.32 : 0.16), o = (i + n * j) * 4;
    im.data[o] = col[0] * sh * lk; im.data[o + 1] = col[1] * sh * lk; im.data[o + 2] = col[2] * sh * lk; im.data[o + 3] = 255;
  }
  cx.putImageData(im, 0, 0);
  const b = document.createElement('canvas'); b.width = b.height = px;
  const bx = b.getContext('2d'); bx.imageSmoothingQuality = 'high'; bx.drawImage(c, 0, 0, px, px);
  return b;
}
const ICON = { wreck: '#e8b04a', ruin: '#d8c9a0', nature: '#5fd0a8', deep: '#7aa8ff', cave: '#c9a6ff' };
const kindOf = (name) => /Galleon|wreck|Submarine|Anchor/.test(name) ? 'wreck' : /Lantern|ruins|fluke|arch|Window pillar|Tunnel/i.test(name) ? 'ruin' : /Deep|vents/i.test(name) ? 'deep' : /chamber$|cave|pillars$|chasm|forest|Buried|terraces/.test(name) ? 'cave' : /Sinkhole|hole|mouth|Chimney|Well|Rift|Gullet|Drop|Shaft/.test(name) ? 'cave' : 'nature';
function icon(c, kind, x, y, s) {
  c.save(); c.translate(x, y);
  c.shadowColor = '#000a'; c.shadowBlur = 6 * s;
  c.fillStyle = '#071c28e6'; c.strokeStyle = ICON[kind]; c.lineWidth = 2 * s;
  c.beginPath(); c.moveTo(0, -11 * s); c.lineTo(9 * s, 0); c.lineTo(0, 11 * s); c.lineTo(-9 * s, 0); c.closePath(); c.fill(); c.stroke();
  c.shadowBlur = 0; c.fillStyle = ICON[kind]; c.beginPath();
  if (kind === 'wreck') { c.moveTo(-5 * s, 1 * s); c.lineTo(5 * s, 1 * s); c.lineTo(3 * s, 4 * s); c.lineTo(-3 * s, 4 * s); c.closePath(); c.fillRect(-0.7 * s, -5 * s, 1.4 * s, 6 * s); }
  else if (kind === 'ruin') { c.fillRect(-4.5 * s, -4 * s, 2 * s, 7 * s); c.fillRect(2.5 * s, -4 * s, 2 * s, 7 * s); c.fillRect(-5 * s, -5 * s, 10 * s, 1.5 * s); }
  else if (kind === 'deep') { c.arc(0, 0, 3.5 * s, 0, TAU); }
  else if (kind === 'cave') { c.arc(0, 1.5 * s, 4 * s, PI, TAU); c.lineTo(4 * s, 4.5 * s); c.lineTo(-4 * s, 4.5 * s); }
  else { c.moveTo(0, -5 * s); c.quadraticCurveTo(4 * s, 0, 0, 5 * s); c.quadraticCurveTo(-4 * s, 0, 0, -5 * s); }
  c.fill(); c.restore();
}
function mapDraw() {
  const c = mapCx, N = MAPN, cx = F[CX], cz = F[CZ], yaw = F[YAW];
  mapBase ||= relief(MW0, MW0, MWW, 512, N);
  // view: the whole ocean at zoom 1; zoomed in, centred on you until it is dragged or zoomed about the mouse
  mapZ += (mapZT - mapZ) * 0.35; if (abs(mapZ - mapZT) < 0.002) mapZ = mapZT;
  const w = MWW / mapZ; if (mapFol) { MA.x = cx; MA.z = cz; MA.u = MA.v = 0.5; } let x0 = MA.x - MA.u * w, z0 = MA.z - MA.v * w;
  x0 = clamp(x0, MW0, MW0 + MWW - w); z0 = clamp(z0, MW0, MW0 + MWW - w);
  MV.x = x0; MV.z = z0; MV.w = w;
  const P = (x) => (x - x0) / w * N, Pz = (z) => (z - z0) / w * N, s0 = N / 720, s = touchOn ? N / clamp(mapCv.clientWidth * 1.15, 300, 720) : s0; // text stays readable on a phone's small chart
  c.fillStyle = '#04121b'; c.fillRect(0, 0, N, N);
  c.imageSmoothingQuality = 'high';
  c.drawImage(mapBase, (x0 - MW0) / MWW * N, (z0 - MW0) / MWW * N, w / MWW * N, w / MWW * N, 0, 0, N, N);
  // zoomed in: a sharper chart of just this area once the wheel settles
  if (mapZ === mapZT && mapZ > 2.5 && !MC.down) {
    const d = mapDet; // one chart covers a wide margin: redrawn only when you swim out of it or zoom on
    if (!d || x0 < d.x || z0 < d.z || x0 + w > d.x + d.s || z0 + w > d.z + d.s || d.s > w * 2.6 || d.s < w * 1.2) { const m = w * 1.8, x = x0 - w * 0.4, z = z0 - w * 0.4; mapDet = { x, z, s: m, img: relief(x, z, m, 384, N * 1.5) }; }
  }
  if (mapDet && mapZ > 2.5) { const d = mapDet, k = N / w; c.drawImage(d.img, (d.x - x0) * k, (d.z - z0) * k, d.s * k, d.s * k); }
  // grid every km (every 100 m close in), labelled like a chart
  const gs = w > 1500 ? 1000 : w > 600 ? 250 : 100;
  c.strokeStyle = '#cfefff22'; c.lineWidth = 1 * s; c.fillStyle = '#cfefff88'; c.font = `600 ${11 * s}px system-ui, sans-serif`; c.textAlign = 'left';
  for (let g = Math.ceil(x0 / gs) * gs; g < x0 + w; g += gs) { const p = P(g); c.beginPath(); c.moveTo(p, 0); c.lineTo(p, N); c.stroke(); c.fillText(`${g >= 0 ? 'E' : 'W'} ${abs(g) >= 1000 ? abs(g / 1000) + ' km' : abs(g) + ' m'}`, p + 4 * s, N - 8 * s); }
  for (let g = Math.ceil(z0 / gs) * gs; g < z0 + w; g += gs) { const p = Pz(g); c.beginPath(); c.moveTo(0, p); c.lineTo(N, p); c.stroke(); c.fillText(`${g <= 0 ? 'N' : 'S'} ${abs(g) >= 1000 ? abs(g / 1000) + ' km' : abs(g) + ' m'}`, 6 * s, p - 4 * s); }
  // the caves: passages as a faint dotted web, sinkholes as rings
  c.strokeStyle = '#c9a6ff'; c.globalAlpha = 0.6; c.lineWidth = 1.6 * s; c.setLineDash([2 * s, 4 * s]); for (const E of CAVE.edges) { c.beginPath(); E.forEach((p, k) => { const x = P(p[0]), y = Pz(p[2]); k ? c.lineTo(x, y) : c.moveTo(x, y); }); c.stroke(); } c.setLineDash([]); c.globalAlpha = 1;
  // your trail
  if (trN > 1) {
    c.strokeStyle = '#ffffffaa'; c.lineWidth = 2 * s; c.setLineDash([3 * s, 5 * s]); c.beginPath();
    const n = min(trN, TRN); for (let i = 0; i < n; i++) { const k = (trK - n + i + TRN) % TRN; const px = P(TRAIL[k * 2]), pz = Pz(TRAIL[k * 2 + 1]); i ? c.lineTo(px, pz) : c.moveTo(px, pz); }
    c.lineTo(P(cx), Pz(cz)); c.stroke(); c.setLineDash([]);
  }
  // the line you are clipped to
  if (RL.n > 1) { c.strokeStyle = '#ff9a3d'; c.lineWidth = 2.5 * s; c.beginPath(); for (let i = 0; i < RL.n; i++) { const x = P(RL.P[i * 3]), y = Pz(RL.P[i * 3 + 2]); i ? c.lineTo(x, y) : c.moveTo(x, y); } c.lineTo(P(cx), Pz(cz)); c.stroke(); }
  // places, labels only where they fit
  const rects = [touchOn ? [0, 0, 0, 0] : [N - 112 * s, 0, 112 * s, 112 * s], [0, N - 64 * s, 230 * s, 64 * s]]; // the compass and the scale bar
  const hit = (a) => a[0] < 4 || a[1] < 4 || a[0] + a[2] > N - 4 || a[1] + a[3] > N - 4 || rects.some((r) => a[0] < r[0] + r[2] && r[0] < a[0] + a[2] && a[1] < r[1] + r[3] && r[1] < a[1] + a[3]);
  for (const p of PLACES) { const x = P(p[1]), y = Pz(p[2]); rects.push([x - 12 * s, y - 13 * s, 24 * s, 26 * s]); }
  c.font = `600 ${13 * s}px system-ui, sans-serif`;
  PLACES.forEach((p) => {
    const x = P(p[1]), y = Pz(p[2]); if (x < -20 || y < -20 || x > N + 20 || y > N + 20) return;
    const id = PLACES.indexOf(p);
    if (id === trackI || (trackI === QT && p[0] === QPT[0])) { c.strokeStyle = '#ffd36b'; c.lineWidth = 2.5 * s; c.beginPath(); c.arc(x, y, 18 * s, 0, TAU); c.stroke(); }
    if (inRock(p)) { c.strokeStyle = '#c9a6ff'; c.lineWidth = 1.5 * s; c.setLineDash([3 * s, 3 * s]); c.beginPath(); c.arc(x, y, 14 * s, 0, TAU); c.stroke(); c.setLineDash([]); } // dashed: under the rock
    c.globalAlpha = FOUND[id] ? 1 : 0.72; icon(c, kindOf(p[0]), x, y, s); c.globalAlpha = 1;
    const nm = inRock(p) ? `${p[0]} · ${round(-p[4])} m down` : p[0], tw = c.measureText(nm).width + 12 * s, th = 20 * s;
    for (const [ox, oy] of [[14, -10], [-14 - tw / s, -10], [-tw / 2 / s, -36], [-tw / 2 / s, 15]]) {
      const r = [x + ox * s, y + oy * s, tw, th]; if (hit(r)) continue;
      rects.push(r); c.fillStyle = '#071c28cc'; c.beginPath(); c.roundRect(r[0], r[1], tw, th, 5 * s); c.fill();
      c.fillStyle = '#eaf8ff'; c.textAlign = 'left'; c.fillText(nm, r[0] + 6 * s, r[1] + 14.5 * s); break;
    }
  });
  // you: a view cone and an arrow
  const px = P(cx), pz = Pz(cz);
  c.save(); c.translate(px, pz); c.rotate(yaw);
  const g = c.createRadialGradient(0, 0, 0, 0, 0, 90 * s); g.addColorStop(0, '#ffe9a066'); g.addColorStop(1, '#ffe9a000');
  c.fillStyle = g; c.beginPath(); c.moveTo(0, 0); c.arc(0, 0, 90 * s, -PI / 2 - 0.55, -PI / 2 + 0.55); c.closePath(); c.fill();
  c.shadowColor = '#000'; c.shadowBlur = 8 * s; c.fillStyle = '#ff6a4d'; c.strokeStyle = '#fff'; c.lineWidth = 2 * s;
  c.beginPath(); c.moveTo(0, -14 * s); c.lineTo(9 * s, 10 * s); c.lineTo(0, 5 * s); c.lineTo(-9 * s, 10 * s); c.closePath(); c.fill(); c.stroke(); c.restore();
  // compass rose (there is no room for it on a phone) and scale bar
  if (!touchOn) { c.save(); c.translate(N - 62 * s, 62 * s); c.fillStyle = '#071c28cc'; c.beginPath(); c.arc(0, 0, 44 * s, 0, TAU); c.fill();
  c.strokeStyle = '#cfefff66'; c.lineWidth = 1.5 * s; c.beginPath(); c.arc(0, 0, 38 * s, 0, TAU); c.stroke();
  for (let k = 0; k < 4; k++) { c.rotate(PI / 2); c.fillStyle = k === 3 ? '#ff6a4d' : '#eaf8ff'; c.beginPath(); c.moveTo(0, -34 * s); c.lineTo(6 * s, 0); c.lineTo(-6 * s, 0); c.closePath(); c.fill(); }
  c.fillStyle = '#eaf8ff'; c.font = `700 ${12 * s}px system-ui, sans-serif`; c.textAlign = 'center'; c.fillText('N', 0, -46 * s + 4 * s); c.restore(); }
  const sl = w > 3000 ? 1000 : w > 1200 ? 500 : w > 500 ? 200 : 50, sb = sl / w * N, bx = 24 * s, by = N - 34 * s;
  c.fillStyle = '#071c28cc'; c.beginPath(); c.roundRect(bx - 10 * s, by - 22 * s, sb + 80 * s, 34 * s, 6 * s); c.fill();
  c.fillStyle = '#eaf8ff'; c.fillRect(bx, by, sb, 4 * s); c.fillRect(bx, by - 6 * s, 2 * s, 10 * s); c.fillRect(bx + sb - 2 * s, by - 6 * s, 2 * s, 10 * s);
  c.font = `600 ${12 * s}px system-ui, sans-serif`; c.textAlign = 'left'; c.fillText(sl >= 1000 ? '1 km' : sl + ' m', bx + sb + 8 * s, by + 5 * s);
  // a line to the tracked place
  const T = dest(); if (T) { c.strokeStyle = '#ffd36bcc'; c.lineWidth = 2 * s; c.setLineDash([8 * s, 7 * s]); c.beginPath(); c.moveTo(px, pz); c.lineTo(P(T[1]), Pz(T[2])); c.stroke(); c.setLineDash([]); }
  if (trackI === WP) { // the waypoint: a pin with its point on the spot
    const x = P(WPT[1]), y = Pz(WPT[2]); c.save(); c.translate(x, y); c.shadowColor = '#000'; c.shadowBlur = 8 * s; c.fillStyle = '#ffd36b'; c.strokeStyle = '#3a2a00'; c.lineWidth = 1.5 * s;
    c.beginPath(); c.moveTo(0, 0); c.bezierCurveTo(-4 * s, -9 * s, -10 * s, -12 * s, -10 * s, -20 * s); c.arc(0, -20 * s, 10 * s, PI, TAU); c.bezierCurveTo(10 * s, -12 * s, 4 * s, -9 * s, 0, 0); c.closePath(); c.fill(); c.shadowBlur = 0; c.stroke(); c.fillStyle = '#3a2a00'; c.beginPath(); c.arc(0, -20 * s, 3.6 * s, 0, TAU); c.fill(); c.restore();
  }
  mapLabel();
  // side list in the order set when the map was opened (nearest first): distance and which way to turn
  let h = `<div class=mh><b>${LAND.zone && F[CY] > 1.9 ? `${(F[CY] - 1.7).toFixed(0)} m up` : `${max(0, -F[CY]).toFixed(0)} m deep`}</b><span>${foundN}/${PLACES.length} places · ${nRel}/${NREL} relics</span></div>`;
  if (trackI === WP) { const dx = WPT[1] - cx, dz = WPT[2] - cz, d = hypot(dx, dz); h += `<div class="mr on" data-i=${WP}><i style="transform:rotate(${atan2(dx, -dz) - yaw - PI / 2}rad)">➤</i><span>Waypoint</span><em>${d >= 1000 ? (d / 1000).toFixed(1) + ' km' : d.toFixed(0) + ' m'}</em></div>`; }
  if (trackI === QT) { const dx = QPT[1] - cx, dz = QPT[2] - cz, d = QPT[3]; h += `<div class="mr on" data-i=${QT}><i style="transform:rotate(${atan2(dx, -dz) - yaw - PI / 2}rad)">➤</i><span>Quest: ${QP}${qVia ? `<u>${qVia === 'out of the caves' ? 'first ' + qVia : 'in by the ' + qVia}</u>` : ''}</span><em>${d >= 1000 ? (d / 1000).toFixed(1) + ' km' : d.toFixed(0) + ' m'}</em></div>`; }
  for (const i of mapOrd) {
    const p = PLACES[i], dx = p[1] - cx, dz = p[2] - cz, d = hypot(dx, dz); let rt = 0, rg = 0; for (let k = 0; k < NREL; k++) if (RELICS[k].place === p[0]) { rt++; rg += RELGOT[k]; }
    h += `<div class="mr${i === trackI ? ' on' : ''}" data-i=${i}><i style="transform:rotate(${atan2(dx, -dz) - yaw - PI / 2}rad)">➤</i><span>${p[0]}${FOUND[i] ? ' <s>✓</s>' : ''}${inRock(p) ? `<u>In the caves, ${round(-p[4])} m down${i === trackI && pVia ? pVia === 'out of the caves' ? '' : ` · in by the ${pVia}` : ''}</u>` : ''}${rt ? `<u>${rg}/${rt} relics</u>` : ''}</span><em>${d < 15 ? 'here' : d >= 1000 ? (d / 1000).toFixed(1) + ' km' : d.toFixed(0) + ' m'}</em></div>`;
  }
  mapLg.innerHTML = h + `<div class=mf>${say2('Right-click: waypoint · Click: track a place<br>Scroll to zoom · Drag to move · {map} or Esc to close', '{X}: waypoint · {A}: track a place<br>{LT} {RT}: zoom · Right stick: move<br>D-pad: pick from the list · {B}: close', 'Tap: waypoint, or track a place<br>Pinch to zoom · Drag to move')}</div>`;
}
let mapOrd = [];
// moves the tracked destination up or down the list; 0 clears it. The compass and the map point to it
function mapPick(d) { const n = mapOrd.length, k = mapOrd.indexOf(trackI); trackI = d ? mapOrd[k < 0 ? (d > 0 ? 0 : n - 1) : (k + d + n) % n] : -1; cmpYaw = 1e9; if (trackI >= 0 && trackI < QT) { const q = pSay(trackI); if (q) toast(PLACES[trackI][0], q); } mapDraw(); gameSave(); }
function mapKey() { mapOn = !mapOn; touchDrop(); mapEl.hidden = !mapOn; if (mapOn) { mapOrd = PLACES.map((p, i) => i).sort((a, b) => hypot(PLACES[a][1] - F[CX], PLACES[a][2] - F[CZ]) - hypot(PLACES[b][1] - F[CX], PLACES[b][2] - F[CZ])); mapT = 0; mapFol = true; MC.x = MC.y = 0.5; MC.down = 0; mapDraw(); mapCursor(); } canvas.style.cursor = mapOn ? 'none' : ''; }
addEventListener('wheel', (e) => { if (!mapOn || menu) return; e.preventDefault(); if (!MC.in) { mapLg.scrollTop += e.deltaY; return; } mapHold(); mapZT = clamp(mapZT * (e.deltaY < 0 ? 1.25 : 0.8), 1, 12); mapT = 0.05; }, { passive: false });
// ---- the mouse belongs to the map while it is open. With the mouse captured the pointer is moved here, inside the panel;
// MC: position on the chart (0 to 1, outside for the list), over the chart or not, button held, distance dragged
const curEl = document.getElementById('mk'), labEl = document.getElementById('mq'); let curX = 0, curY = 0;
function mapHold() { mapFol = false; MA.x = MV.x + MC.x * MV.w; MA.z = MV.z + MC.y * MV.w; MA.u = MC.x; MA.v = MC.y; }
function mapCursor() { const r = mapCv.getBoundingClientRect(); curX = r.left + MC.x * r.width; curY = r.top + MC.y * r.height; curEl.style.transform = `translate(${curX}px, ${curY}px)`; }
function mapMove(e, locked) {
  const r = mapCv.getBoundingClientRect(), l = mapLg.getBoundingClientRect(); if (locked) { curX = clamp(curX + e.movementX, r.left, l.right); curY = clamp(curY + e.movementY, r.top, r.bottom); } else { curX = e.clientX; curY = e.clientY; }
  MC.x = (curX - r.left) / r.width; MC.y = (curY - r.top) / r.height; MC.in = MC.x >= 0 && MC.x <= 1 && MC.y >= 0 && MC.y <= 1; curEl.style.transform = `translate(${curX}px, ${curY}px)`;
  if (MC.down === 1) { MC.moved += abs(e.movementX) + abs(e.movementY); if (MC.moved > 5 && mapZ > 1) { MA.u = MC.x; MA.v = MC.y; mapT = 1; } } else mapLabel();
}
// what is under the pointer: the place, or position and depth
const placeAt = (bd = 0.02) => { let b = -1; PLACES.forEach((p, i) => { const d = hypot((p[1] - MV.x) / MV.w - MC.x, (p[2] - MV.z) / MV.w - MC.y); if (d < bd) { bd = d; b = i; } }); return b; };
function mapLabel() {
  let t = ''; if (MC.in) { const i = placeAt(), x = clamp(MV.x + MC.x * MV.w, -2500, 2500), z = clamp(MV.z + MC.y * MV.w, -2500, 2500); t = i >= 0 ? PLACES[i][0] + (inRock(PLACES[i]) ? ` · in the caves, ${round(-PLACES[i][4])} m down` : '') : `${hAt(x, z) > 0 ? `${round(hAt(x, z))} m high` : `${round(-hAt(x, z))} m deep`} · ${round(hypot(x - F[CX], z - F[CZ]))} m away`; } if (labEl.textContent !== t) labEl.textContent = t;
}
const track = (i) => { trackI = i; cmpYaw = 1e9; sfx |= 16; if (i >= 0 && i < QT) { const s = pSay(i); if (s) toast(PLACES[i][0], s); } mapDraw(); gameSave(); };
// set the waypoint under the pointer, or take it away by a click on its pin
function mapPin(near = 0.017) {
  const x = clamp(MV.x + MC.x * MV.w, -2500, 2500), z = clamp(MV.z + MC.y * MV.w, -2500, 2500), px = (WPT[1] - MV.x) / MV.w - MC.x, pz = (WPT[2] - MV.z) / MV.w - MC.y;
  if (trackI === WP && abs(px) < near && pz > -near * 0.7 && pz < near * 2.65) track(-1); else { WPT[1] = x; WPT[2] = z; track(WP); }
}
addEventListener('contextmenu', (e) => e.preventDefault());
addEventListener('mousedown', (e) => { if (!mapOn || menu) return; e.preventDefault(); if (e.button === 0 && MC.in) { mapHold(); MC.down = 1; MC.moved = 0; } });
addEventListener('mouseup', (e) => {
  if (!mapOn || menu) return; const drag = MC.moved > 5 && mapZ > 1; MC.down = MC.moved = 0;
  if (e.button === 2 && MC.in) mapPin();
  else if (e.button === 0 && !drag) {
    let i = MC.in ? placeAt() : -1; if (!MC.in) for (const el of mapLg.querySelectorAll('.mr')) { const r = el.getBoundingClientRect(); if (curX >= r.left && curX <= r.right && curY >= r.top && curY <= r.bottom) i = +el.dataset.i; }
    if (i >= 0) track(i === trackI ? -1 : i);
  }
});
// called every frame: records the trail; redraws the open map ten times a second (more while the zoom glides)
function mapTick(dt) {
  const k = ((trK - 1) + TRN) % TRN;
  if (!trN || hypot(F[CX] - TRAIL[k * 2], F[CZ] - TRAIL[k * 2 + 1]) > 15) { TRAIL[trK * 2] = F[CX]; TRAIL[trK * 2 + 1] = F[CZ]; trK = (trK + 1) % TRN; trN++; }
  if (mapOn && ((mapT += dt) > 0.1 || mapZ !== mapZT)) { mapT = 0; mapDraw(); }
}
