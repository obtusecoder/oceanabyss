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
  return QN = { P, L, mouth, room: ends.slice(-4) }; // the last four passages lead to the chambers
}
// c: chamber 0 to 3, or 4 for the nearest way out
function qWay(c) {
  let w = QR.get(c); if (w) return w; const N = qNet(), n = N.P.length, D = new Float32Array(n).fill(1e9), X = new Int32Array(n).fill(-1), S = c < 4 ? [N.room[c]] : [...N.mouth]; for (const s of S) D[s] = 0;
  for (let k = 0; k < S.length; k++) { const a = S[k]; for (const [b, d] of N.L[a]) if (D[a] + d < D[b] - 0.01) { D[b] = D[a] + d; X[b] = a; S.push(b); } } QR.set(c, w = { D, X }); return w;
}
const QO = [0, 0, 0], QCH = (g) => CAVE.ch.findIndex((c) => c.name === g);
// ---- the mountain: around it by water to the west beach, then up the path (to the hut by its side path)
let QM = null; // [to the tower, to the hut], each a list of [x, z]
function qClimb(x, z) {
  if (!QM) { const [A, B] = LAND.path.map((Q) => Q.map((q) => [q[0] + LX, q[1] + LZ])); let j = 0, m = 1e9; A.forEach((q, i) => { const d = hypot(q[0] - B[0][0], q[1] - B[0][1]); if (d < m) { m = d; j = i; } }); QM = [A, [...A.slice(0, j), ...B]]; }
  const R = QM[QP !== QLAMP && qPage(QP) === 28 ? 1 : 0], n = R.length; if (QPT[3] < 9) return;
  if (LAND.zone && !front) { let b = 0, m = 1e9; for (let i = 0; i < n; i++) { const d = hypot(R[i][0] - x, R[i][1] - z); if (d < m) { m = d; b = i; } } const k = b + 18; if (m > 40 || k >= n) return; QPT[1] = R[k][0]; QPT[2] = R[k][1]; QPT[3] = m + (n - b) * 0.5 + hypot(R[n - 1][0] - QO[0], R[n - 1][1] - QO[2]); return; }
  const [bx, bz] = R[0], a = atan2(z - LZ, x - LX), r = hypot(x - LX, z - LZ), g = atan2(bz - LZ, bx - LX); let d = (g - a) % TAU; if (d > PI) d -= TAU; if (d < -PI) d += TAU; qVia = 'west beach';
  const vx = bx - x, vz = bz - z, t = clamp(((LX - x) * vx + (LZ - z) * vz) / (vx * vx + vz * vz), 0, 1); QPT[1] = bx; QPT[2] = bz; QPT[3] = hypot(vx, vz);
  if (hypot(x + vx * t - LX, z + vz * t - LZ) < 125 && abs(d) > 0.4) { const e = a + Math.sign(d) * min(abs(d), Math.acos(min(200 / r, 1)) + 0.4); QPT[1] = LX + cos(e) * 200; QPT[2] = LZ + sin(e) * 200; QPT[3] = hypot(QPT[1] - x, QPT[2] - z) + 200 * abs(g - e > PI ? g - e - TAU : e - g > PI ? e - g - TAU : g - e); }
}
// sets QPT for the step followed
function qAim() {
  if (!QP) return; const g = QP, x = qx(), z = qz(), y = qy(), c = QCH(qPlace(g)), inC = !front && F[CVK] > 0.5; qPos(g, QO); QPT[0] = qPlace(g); QPT[1] = QO[0]; QPT[2] = QO[2]; QPT[4] = undefined; qVia = '';
  QPT[3] = hypot(QO[0] - x, QO[2] - z); if (QPT[3] < 40) QPT[4] = QO[1]; if (c < 0 && !inC) { if (QPT[0] === 'Lantern Mountain') qClimb(x, z); return; }
  if (c >= 0) { const C = CAVE.ch[c]; if (inC && hypot(C.x - x, C.z - z) < 30 && abs(C.W - y) < 14) { QPT[4] = QO[1]; return; } }
  const N = qNet(), W = qWay(c < 0 ? 4 : c);
  if (inC) { // along the passages: the point some 18 m further on
    let b = 0, m = 1e9; for (let i = 0; i < N.P.length; i++) { const p = N.P[i], a = p[0] - x, q = p[1] - y, e = p[2] - z, d = a * a + q * q + e * e; if (d < m) { m = d; b = i; } }
    const D0 = W.D[b]; let i = b; while (W.X[i] >= 0 && D0 - W.D[i] < 18) i = W.X[i]; const p = N.P[i]; QPT[1] = p[0]; QPT[2] = p[2]; QPT[4] = p[1]; QPT[3] = D0 + sqrt(m); if (c < 0) qVia = 'out of the caves'; return;
  }
  // the way in that makes the whole journey shortest; the one being headed for is kept unless another is clearly better
  let b = -1, m = 1e9; CAVE.ents.forEach((e, i) => { const d = hypot(e.x - x, e.z - z) + W.D[N.mouth[i]] - (i === qEnt ? 80 : 0); if (d < m) { m = d; b = i; } }); qEnt = b; const e = CAVE.ents[b]; QPT[1] = e.x; QPT[2] = e.z; QPT[3] = hypot(e.x - x, e.z - z); qVia = mouthName(b);
}
const qSay = () => (qVia ? qVia === 'out of the caves' ? `${QP}: first ${qVia}` : `${QP}, in by the ${qVia}` : QP);
function qFollow(g, quiet) { QP = g; trackI = g ? QT : -1; qEnt = -1; cmpYaw = 1e9; qAim(); if (!quiet) sfx |= 16; }
// the next step: the nearest one left in the same quest, then the quests in order, then the bell
function qNext(from) {
  const pick = (c) => { let b = '', m = 1e9; for (const g of qSteps(c)) if (!qDone(g) && qOpen(g)) { qPos(g, QO); const d = hypot(QO[0] - qx(), QO[2] - qz()); if (d < m) { m = d; b = g; } } return b; };
  const c0 = from ? CHAPS.findIndex((_, c) => qSteps(c).includes(from)) : -1; let g = c0 >= 0 ? pick(c0) : ''; for (let c = 0; !g && c < 7; c++) g = pick(c); return g;
}
function qTick(dt) {
  if (trackI !== QT || (qT -= dt) > 0) return; qT = 0.3;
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
