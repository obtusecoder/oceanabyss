// ============================================================================
// quests (J): the story as things to do. Each chapter of the log is a quest, each place with missing pages a step with a
// hint, a plainer one on request, and a waypoint. A quest waypoint knows the way: to a keeper's chamber it leads to the best
// way down and then along the passages, out of the caves when the step is elsewhere, and on to the next step when one is done.
// ============================================================================
const QT = 98, QPT = ['', 0, 0, 0, undefined], QBELL = 'The bell', QLAMP = 'The light'; // QT: trackI while a quest is followed; QPT: name, where to head, metres left, height to head for (in the caves)
let QP = '', qVia = '', qSel = '', qMore = 0, qCh = 0, qT = 0, qEnt = -1; // the step followed, the way in, and what the page shows
const QINTRO = ['A ship lies on the bottom with every lamp still aboard. Bring up the pages her crew left behind.', 'R. Okafor dived here before you, and left a page wherever there was something worth seeing.', 'Pilots, sailors and a very old whale all came to hear the same bell. So did the people who made it.', 'Two places at the edge of the chart, one bright and one black. Take the scooter.', 'One of the Merrow\'s crew never went home.', 'Four keepers sit in air, under the rock, behind doors that want thinking. Clip on a line before you go in.', 'With every page aboard, the bell can be rung for the last time.'];
// plainer hints, one per relic
const SPOT = ['On the table of the great cabin, at the stern.', 'In the poop cabin, one deck above the great cabin.', 'In the wardroom, just forward of the great cabin.', 'On the gun deck, below the main deck. The hatch amidships leads down.', 'In the bow store, at the forward end of the gun deck.', 'In the hold, at the very bottom, towards the bow.', 'In the hold, at the very bottom, towards the stern.',
  'On the temple\'s floor, in the middle.', 'On the sand by the great stone head.', 'On the sand beside the aircraft.', 'On the sand by the hull, towards the bow.', 'On the sand by the hull, on the other side, towards the stern.', 'On the sand beside the ribs.', 'On the sand beside the anchor.', 'On the sand, a little way along from the anchor.', 'On the bottom, a few metres out from the chimneys. Bring the torch.',
  'On the seabed near the tail. Look for the glint.', 'On the seabed among the kelp. Look for the glint.', 'On the seabed under the arch. Look for the glint.', 'On the floor of the canyon. Look for the glint.', 'On the seabed by the grotto. Look for the glint.', 'On the seabed near the top of the plateau. Look for the glint.', 'On the seabed near the top of the plateau. Look for the glint.', 'On the bottom, near 1.5 km east and 1.4 km north on the map. Bring the torch.',
  'Ring the bells in the order you hear them. The keeper is on the plinth behind the door.', 'Turn the stones until the light reaches the end. The keeper is on the plinth behind the door.', 'Turn the wheels until everything stands level. The keeper is on the plinth behind the door.', 'Set the stones in the right order. The keeper is on the plinth behind the door.',
  'In the hut, on the table. A side path leaves the main one just above the beach.', 'At the top of the tower on the summit. Take the stair around the outside.'];
const qPlace = (g) => (g === QBELL ? 'Galleon' : g === QLAMP ? 'Lantern Mountain' : g);
const qLeft = (g) => { let n = 0; for (let i = 0; i < NREL; i++) if (RELICS[i].place === g && !RELGOT[i]) n++; return n; };
const qDone = (g) => (g === QBELL ? !!FIN.done : g === QLAMP ? !!LT.on : !qLeft(g)), qOpen = (g) => (g === QBELL ? nRel === NREL : g === QLAMP ? !!RELGOT[29] : true);
const qSteps = (c) => (c === 6 ? [QBELL] : [...new Set(CHAPS[c][1].map((i) => RELICS[i].place)), ...(c === 4 ? [QLAMP] : [])]);
// where the diver is, also while the front page looks at the ship
const qx = () => (front ? HOME[0] : F[CX]), qy = () => (front ? HOME[1] : F[CY]), qz = () => (front ? HOME[2] : F[CZ]);
// the missing page of a place that is nearest, or -1
function qPage(g) { let b = -1, m = 1e9; for (let i = 0; i < NREL; i++) if (RELICS[i].place === g && !RELGOT[i]) { const d = hypot(RELP[i * 3] - qx(), RELP[i * 3 + 1] - qy(), RELP[i * 3 + 2] - qz()); if (d < m) { m = d; b = i; } } return b; }
function qPos(g, o) { if (g === QBELL) { o[0] = BELL[0]; o[1] = BELL[1]; o[2] = BELL[2]; return; } if (g === QLAMP) { o[0] = LAND.tw[0]; o[1] = LAND.tw[1] + TWH; o[2] = LAND.tw[2]; return; } const i = max(qPage(g), 0) * 3; o[0] = RELP[i]; o[1] = RELP[i + 1]; o[2] = RELP[i + 2]; }
// ---- the passages as a net: metres to a goal from every point of it, and the next point on the way there
let QN = null; const QR = new Map();
function qNet() {
  if (QN) return QN; const P = [], L = [], key = new Map(), at = (p) => { const k = `${round(p[0])},${round(p[2])},${round(p[1])}`; let i = key.get(k); if (i === undefined) { key.set(k, i = P.length); P.push(p); L.push([]); } return i; }, ends = [], mouth = [];
  for (const E of CAVE.edges) { const l = E.map(at); for (let k = 1; k < l.length; k++) { const a = l[k - 1], b = l[k], d = hypot(P[a][0] - P[b][0], P[a][1] - P[b][1], P[a][2] - P[b][2]); L[a].push([b, d]); L[b].push([a, d]); } ends.push(l[l.length - 1]); if (E.ent !== undefined) mouth[E.ent] = l[0]; }
  return QN = { P, L, mouth, room: ends.slice(CAVE.nc - 4, CAVE.nc) }; // the last four passages lead to the chambers
}
// the point of the net nearest to a place
const qNear = (p) => { let b = 0, m = 1e9; qNet().P.forEach((q, i) => { const d = hypot(q[0] - p[1], q[2] - p[2]) + abs(q[1] - p[4]) * 0.7; if (d < m) { m = d; b = i; } }); return b; };
// c: chamber 0 to 3, 4 for the nearest way out, 100 + i for place i
function qWay(c) {
  let w = QR.get(c); if (w) return w; const N = qNet(), n = N.P.length, D = new Float32Array(n).fill(1e9), X = new Int32Array(n).fill(-1), S = c < 4 ? [N.room[c]] : c >= 100 ? [qNear(PLACES[c - 100])] : [...N.mouth]; for (const s of S) D[s] = 0;
  for (let k = 0; k < S.length; k++) { const a = S[k]; for (const [b, d] of N.L[a]) if (D[a] + d < D[b] - 0.01) { D[b] = D[a] + d; X[b] = a; S.push(b); } } QR.set(c, w = { D, X }); return w;
}
const QO = [0, 0, 0], QCH = (g) => CAVE.ch.findIndex((c) => c.name === g);
// ---- the island: by water to the beach where the shortest way starts, then along the path you are nearest to
let QM = null; // ways: [goal 0 the light, 1 the hut; name of the beach; points [x, z]], and metres by water to each beach from every 16 m
const QG = 16, QN_ = 84, QX0 = IMX - QG * QN_ / 2, QZ0 = IMZ - QG * QN_ / 2;
function qIsle() {
  const [A, B, , C] = LAND.path.map((Q) => Q.map((q) => [q[0] + LX, q[1] + LZ])), at = (R, p) => { let j = 0, m = 1e9; R.forEach((q, i) => { const d = hypot(q[0] - p[0], q[1] - p[1]); if (d < m) { m = d; j = i; } }); return j; };
  const N = [...C].reverse(), j = at(A, C[0]), h = at(A, B[0]); QM = { ways: [[0, 'west beach', A], [0, 'north-west beach', [...N, ...A.slice(j)]], [1, 'west beach', [...A.slice(0, h), ...B]], [1, 'north-west beach', [...N, ...A.slice(h, j).reverse(), ...B]]], sea: new Uint8Array(QN_ * QN_), D: [] };
  for (let k = 0; k < QN_ * QN_; k++) { const x = QX0 + (k % QN_ + 0.5) * QG, z = QZ0 + (floor(k / QN_) + 0.5) * QG; let hi = -99; for (const a of [-13, 0, 13]) for (const b of [-13, 0, 13]) hi = max(hi, hAt(x + a, z + b)); QM.sea[k] = hi < -2.4 ? 1 : 0; }
  for (const w of [0, 1]) { const D = new Float32Array(QN_ * QN_).fill(1e9), [bx, bz] = QM.ways[w][2][0], S = []; for (let k = 0; k < D.length; k++) if (QM.sea[k]) { const d = hypot(QX0 + (k % QN_ + 0.5) * QG - bx, QZ0 + (floor(k / QN_) + 0.5) * QG - bz); if (d < 70) { D[k] = d; S.push(k); } }
    for (let s = 0; s < S.length; s++) { const k = S[s], x = k % QN_, z = floor(k / QN_); for (let b = -1; b < 2; b++) for (let a = -1; a < 2; a++) { const i = x + a, j = z + b, n = i + j * QN_; if ((!a && !b) || i < 0 || j < 0 || i >= QN_ || j >= QN_ || !QM.sea[n]) continue; const d = D[k] + QG * hypot(a, b); if (d < D[n] - 0.01) { D[n] = d; S.push(n); } } } QM.D.push(D); }
}
// can one swim straight from x, z to X, Z (the last metres up a beach apart)?
function qSwimTo(x, z, X, Z, end) {
  const l = hypot(X - x, Z - z), n = Math.ceil(l / 8), sx = (Z - z) / l * 11, sz = (x - X) / l * 11;
  for (let k = 1; k < n; k++) { const t = k / n, a = x + (X - x) * t, b = z + (Z - z) * t; if (l * (1 - t) < end) break; if (!inLand(a, b)) continue; if (hAt(a, b) > -1.2 || (l * t > 26 && (hAt(a + sx, b + sz) > -1.8 || hAt(a - sx, b - sz) > -1.8))) return false; } return true; // with room to either side
}
const QS = { x: 1e9, z: 0, g: -1, r: [0, 0, 0, ''] }; // the last answer, good for 6 m
function qClimb(x, z) {
  if (!QM) qIsle(); if (QPT[3] < 9) return; const goal = QP !== QLAMP && qPage(QP) === 28 ? 1 : 0;
  if (LAND.zone && !front) {
    let R = null, b = 0, m = 1e9, len = 1e9; for (let w = goal * 2; w < goal * 2 + 2; w++) { const W = QM.ways[w][2]; let j = 0, e = 1e9; for (let i = 0; i < W.length; i++) { const d = hypot(W[i][0] - x, W[i][1] - z); if (d < e) { e = d; j = i; } } const l = (W.length - j) * 0.5; if (e < m - 1 || (e < m + 1 && l < len)) { m = e; b = j; R = W; len = l; } }
    const k = b + 18, n = R.length; if (k >= n) return; const near = m > 30 ? b : k; QPT[1] = R[near][0]; QPT[2] = R[near][1]; QPT[3] = m + len + hypot(R[n - 1][0] - QO[0], R[n - 1][1] - QO[2]); return;
  }
  if (QS.g !== goal || hypot(QS.x - x, QS.z - z) > 6) {
    QS.x = x; QS.z = z; QS.g = goal; let best = 1e9; const r = QS.r; r[2] = 1e9;
    for (let w = 0; w < 2; w++) { const W = QM.ways[goal * 2 + w], [bx, bz] = W[2][0], walk = W[2].length * 0.5 * 1.3; let c = hypot(bx - x, bz - z), px = bx, pz = bz;
      if (!qSwimTo(x, z, bx, bz, 60)) { c = 1e9; for (let k = 0; k < QN_ * QN_; k++) { const e = QM.D[w][k]; if (e > 1e8) continue; const cx = QX0 + (k % QN_ + 0.5) * QG, cz = QZ0 + (floor(k / QN_) + 0.5) * QG, d = hypot(cx - x, cz - z); if (d + e < c - 0.5 && d > 14 && qSwimTo(x, z, cx, cz, 0)) { c = d + e; px = cx; pz = cz; } } }
      if (c + walk < best) { best = c + walk; r[0] = px; r[1] = pz; r[2] = c; r[3] = W[1]; } }
  }
  if (QS.r[2] < 1e8) { QPT[1] = QS.r[0]; QPT[2] = QS.r[1]; QPT[3] = QS.r[2]; qVia = QS.r[3]; }
}
// sets QPT for the step followed
function qAim() {
  if (!QP) return; const g = QP, x = qx(), z = qz(), y = qy(), c = QCH(qPlace(g)), inC = !front && F[CVK] > 0.5; qPos(g, QO); QPT[0] = qPlace(g); QPT[1] = QO[0]; QPT[2] = QO[2]; QPT[4] = undefined; qVia = '';
  QPT[3] = hypot(QO[0] - x, QO[2] - z); if (QPT[3] < 40) QPT[4] = QO[1]; if (c < 0 && !inC) { if (QPT[0] === 'Lantern Mountain') qClimb(x, z); return; }
  if (c >= 0) { const C = CAVE.ch[c]; if (inC && hypot(C.x - x, C.z - z) < 30 && abs(C.W - y) < 14) { QPT[4] = QO[1]; return; } }
  qVia = qRoute(QPT, qWay(c < 0 ? 4 : c), c < 0, inC, x, y, z, qEnt); qEnt = qR.e;
}
// the next point of the way W into T; returns what it leads to first ('' along the passages). cur: the way in being headed for
const qR = { e: -1, W: null, d: 0 };
function qRoute(T, W, out, inC, x, y, z, cur) {
  const N = qNet(); qR.e = cur;
  if (inC) { // along the passages: the point some 18 m further on
    let b = 0, m = 1e9; for (let i = 0; i < N.P.length; i++) { const p = N.P[i], a = p[0] - x, q = p[1] - y, e = p[2] - z, d = sqrt(a * a + q * q + e * e) + (qR.W === W && W.D[i] > qR.d + 6 ? 9 : 0); if (d < m) { m = d; b = i; } } // where passages cross it stays with the one it was on
    const D0 = W.D[b]; qR.W = W; qR.d = D0; let i = b; while (W.X[i] >= 0 && D0 - W.D[i] < 18) i = W.X[i]; const p = N.P[i]; T[1] = p[0]; T[2] = p[2]; T[4] = p[1]; T[3] = D0 + hypot(N.P[b][0] - x, N.P[b][1] - y, N.P[b][2] - z); return out ? 'out of the caves' : '';
  }
  // the way in that makes the whole journey shortest; the one being headed for is kept unless another is clearly better
  let b = -1, m = 1e9; CAVE.ents.forEach((e, i) => { const d = hypot(e.x - x, e.z - z) + W.D[N.mouth[i]] - (i === cur ? 80 : 0); if (d < m) { m = d; b = i; } }); qR.e = b; const e = CAVE.ents[b]; T[1] = e.x; T[2] = e.z; T[3] = hypot(e.x - x, e.z - z); return mouthName(b);
}
// ---- any place of the map: one inside the caves is reached the same way, and from inside the caves every other place starts with the way out
const PPT = ['', 0, 0, 0, undefined]; let pVia = '', pFor = -1, pEnt = -1;
const inRock = (p) => p[4] !== undefined;
function pAim(i) {
  const p = PLACES[i], x = qx(), y = qy(), z = qz(), inC = !front && F[CVK] > 0.5; if (pFor !== i) { pFor = i; pEnt = -1; } PPT[0] = p[0]; PPT[1] = p[1]; PPT[2] = p[2]; PPT[3] = hypot(p[1] - x, p[2] - z); PPT[4] = undefined; pVia = '';
  if (inRock(p)) { if (inC && PPT[3] < 30 && abs(p[4] - y) < 18) { PPT[4] = p[4]; return; } } else if (!inC || PPT[3] < 25) return;
  pVia = qRoute(PPT, qWay(inRock(p) ? 100 + i : 4), !inRock(p), inC, x, y, z, pEnt); pEnt = qR.e;
}
const pSay = (i) => { pAim(i); return pVia ? pVia === 'out of the caves' ? 'First out of the caves' : `Inside the caves, ${round(-PLACES[i][4])} m down. In by the ${pVia}` : inRock(PLACES[i]) ? 'On through the passages' : ''; };
// right above a place that lies in the rock, or below one that does not: say so, once for each
const pHint = new Set();
function pBelow() {
  if (front || menu || benching || toastT > 0 || F[CVK] > 0.3) return; for (let i = 0; i < PLACES.length; i++) { const p = PLACES[i]; if (!inRock(p) || FOUND[i] || pHint.has(i) || hypot(p[1] - F[CX], p[2] - F[CZ]) > 24) continue; pHint.add(i); const t = trackI; pAim(i); toast(`${p[0]} is below you`, `${round(F[CY] - p[4])} m down, inside the rock. The way in is the ${pVia}`); if (t < 0) { trackI = i; cmpYaw = 1e9; } return; }
}
const qSay = () => (qVia ? qVia === 'out of the caves' ? `${QP}: first ${qVia}` : `${QP}, in by the ${qVia}` : QP);
function qFollow(g, quiet) { QP = g; trackI = g ? QT : -1; qEnt = -1; cmpYaw = 1e9; qAim(); if (!quiet) sfx |= 16; }
// the next step: the nearest one left in the same quest, then the quests in order, then the bell
function qNext(from) {
  const pick = (c) => { let b = '', m = 1e9; for (const g of qSteps(c)) if (!qDone(g) && qOpen(g)) { qPos(g, QO); const d = hypot(QO[0] - qx(), QO[2] - qz()); if (d < m) { m = d; b = g; } } return b; };
  const c0 = from ? CHAPS.findIndex((_, c) => qSteps(c).includes(from)) : -1; let g = c0 >= 0 ? pick(c0) : ''; for (let c = 0; !g && c < 7; c++) g = pick(c); return g;
}
function qTick(dt) {
  if ((qT -= dt) > 0) return; qT = 0.3; pBelow(); if (trackI >= 0 && trackI < QT) { pAim(trackI); return; } if (trackI !== QT) return;
  if (qDone(QP)) { if (toastT > 0) return; const g = qNext(QP); qFollow(g); if (g) toast('Next on your compass', qSay()); gameSave(); return; }
  qAim();
}
const qHow = (g) => { qPos(g, QO); const x = QO[0] - qx(), z = QO[2] - qz(), d = hypot(x, z); return d < 40 ? 'Close by' : `${COMP[round(atan2(x, -z) / TAU * 8 + 8) % 8]}, ${d >= 950 ? (d / 1000).toFixed(1) + ' km' : round(d / 10) * 10 + ' m'}`; };
// ---- the page of the menu
const qsEl = $g('qs');
function questOpen() { qSel = trackI === QT ? QP : qNext(''); qMore = 0; const c = CHAPS.findIndex((_, i) => qSteps(i).includes(qSel)); qCh = c < 0 ? 6 : c; questDraw(); }
function questDraw() {
  qsEl.innerHTML = ''; const el = (t, x, c, to = qsEl) => { const e = document.createElement(t); if (x) e.textContent = x; if (c) e.className = c; to.append(e); return e; }, again = (id) => { questDraw(); $g(id)?.focus(); };
  const tabs = el('p', '', 'lt'); CHAPS.forEach(([n], c) => { const S = qSteps(c), b = el('button', (S.every(qDone) ? '✓ ' : '') + (c === 6 ? QBELL : n), c === qCh ? 'on' : '', tabs); b.id = 'qt' + c; b.onclick = () => { qCh = c; qSel = ''; qMore = 0; again(b.id); }; });
  el('p', QINTRO[qCh], 'qi q0'); const S = qSteps(qCh); if (!S.includes(qSel)) qSel = S.find((g) => !qDone(g)) || S[0];
  const list = el('div', '', 'll ql'); for (const g of S) { const p = el('p', '', '', list), n = RELICS.filter((r) => r.place === g).length, d = qDone(g), b = el('button', g === QBELL ? 'Ring the bell' : g === QLAMP ? 'Light the lamp' : g, g === qSel ? 'on' : '', p); b.id = 'qg' + S.indexOf(g); b.onclick = () => { qSel = g; qMore = 0; again(b.id); }; el('span', d ? '✓ Done' : `${n > 1 && g !== QBELL && g !== QLAMP ? `${n - qLeft(g)} of ${n} pages · ` : ''}${qHow(g)}`, '', p); }
  const g = qSel, t = el('div', '', 'le'), d = qDone(g), i = qPage(g), on = trackI === QT && QP === g, c = QCH(g);
  if (d) el('p', g === QBELL ? 'The log is closed. The sea is yours to wander.' : 'Nothing left to find here.', '', t);
  else if (!qOpen(g)) el('p', g === QBELL ? `${NREL - nRel} ${NREL - nRel === 1 ? 'page is' : 'pages are'} still missing.` : 'First read what the keeper of the light left behind.', '', t);
  else {
    el('p', g === QBELL ? 'Every page is in. Go back to the galleon and ring the bell at her bow.' : g === QLAMP ? 'Tomas asked for one thing: light it once for him, and watch the water.' : CLUES[g], '', t); if (qMore) el('p', g === QBELL ? 'It hangs above the deck, right at the front of the ship.' : g === QLAMP ? 'Climb the tower on the summit. The lamp stands in the middle of the top floor.' : SPOT[i], 'qm', t);
    const r = el('p', '', 'qb'), w = el('button', on ? 'Clear waypoint' : 'Set waypoint', on ? 'on' : '', r); w.id = 'qw'; w.onclick = () => { qFollow(on ? '' : g); if (!CAP || !front) gameSave(); again('qw'); };
    if (!qMore) { const m = el('button', 'Another hint', '', r); m.id = 'qh'; m.onclick = () => { qMore = 1; again('qw'); }; }
    if (on && qVia) el('p', qVia === 'out of the caves' ? 'Your compass leads out of the caves first.' : `Your compass leads to the ${qVia}, then ${c < 0 ? 'up the path' : 'on through the passages'}.`, 'qi'); else if (on) el('p', 'Your compass points the way, and moves on to the next step when this one is done.', 'qi'); else if (c >= 0) el('p', 'This one is deep under the rock. The waypoint leads you to the best way in.', 'qi');
  }
}
function questKey() { if (mapOn) mapKey(); logWant = 2; if (document.pointerLockElement) document.exitPointerLock(); else ui(true); }
