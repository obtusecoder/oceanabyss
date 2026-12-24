// ============================================================================
// the dive as a game: places to discover, relics to recover, a tracked destination on the compass, progress that is
// kept between visits, and the diver's breath (bubbles) and wake (silt). HUD drawing lives here too.
// ============================================================================
const $g = (id) => document.getElementById(id);
const hudEl = $g('hd'), cmpCv = $g('cp'), cmpX = cmpCv.getContext('2d'), toastEl = $g('ts'), hintEl = $g('ht'), dEl = $g('dp'), pEl = $g('pg');
let benching = false; // the scripted flight is running: no pickups, discoveries or saves
let wasDry = false, hudUp = false;
let sfx = 0;          // sound cues for audio.js: 1 breathe out, 2 discovery, 4 relic, 8 knock, 16 torch click
let foundN = 0, nRel = 0, trackI = -1, camFx = 1, lookK = 1, fovK = 1, saveT = 0, hudT = 0, toastT = 0, bubT = 0, bubN = 0, siltT = 0, lastTrk = '';
const FOUND = new Uint8Array(64);
// sound state lives here because the saved options are read before audio.js runs
let AC, OUT, chimeNow, setVol, preview, muted = false;
// volumes from the menu, 0 to 1.5: everything, then each group
const VOLS = { all: 1, sea: 1, music: 1, life: 1, diver: 1, fx: 1 };
// ---- relics: [place it belongs to, position]. In a set piece's own frame (body index), or on open ground
const RELICS = [], NREL = 30; // 24 in the open, one in each air chamber, two on the mountain
const RELM = new Float32Array(NREL * 8), RELP = new Float32Array(NREL * 3), RELGOT = new Uint8Array(NREL);
function placeRelics() {
  const inB = (i, x, y, z) => { const b = BODIES[i], p = bodyW(b, x, y, z); RELICS.push({ p, place: i ? MONS[i - 1][0] : 'Galleon' }); };
  // on open ground, at the nearest spot to (x, z) with no sponge, coral or boulder on top of it (out of the garden, outer.js keeps its own clear)
  const clearAt = (x, z) => { const h = hAt(x, z); if (solidAt(x, h + 0.35, z) > 0.12 || solidAt(x, h - 0.15, z) < 0.2) return false;
    for (const L of [Wd.props, Wd.chunks]) for (const { data: d } of L) for (let i = 0; i < d.length; i += 12) { const r = d[i + 3] * 1.3 + 0.6, a = d[i] - x, b = d[i + 2] - z; if (d[i + 3] > 0.25 && a * a + b * b < r * r && abs(d[i + 1] - h) < 4) return false; } return true; };
  const on = (place, X, Z) => { let x = X, z = Z; if (abs(X) < 187 && abs(Z) < 187) for (let k = 0; k < 400; k++) { const r = 0.45 * sqrt(k), a = k * 2.399963; if (clearAt(X + cos(a) * r, Z + sin(a) * r)) { x = X + cos(a) * r; z = Z + sin(a) * r; break; } } RELICS.push({ p: [x, hAt(x, z), z], place }); };
  // galleon: great cabin table, poop cabin, wardroom, gun deck, bow store, hold (both ends)
  inB(0, -23.4, 1.1, 0.4); inB(0, -23, 3.34, 1.6); inB(0, -16.6, 1.04, -0.5); inB(0, 5, -3.16, 3.4); inB(0, 19, -3.16, -1); inB(0, 9.8, -6.16, 0.5); inB(0, -18, -6.16, 0.8);
  inB(1, 0, 2.12, 0); inB(1, -17.2, 0.1, 6.5); inB(2, -1.5, 0.05, -4.4); inB(3, 9, 0, 6.4); inB(3, -20, 0, -6); inB(4, 2.5, 0.05, 4.8); inB(5, 0.4, 0, 2.8); inB(5, 8, 0, -3); inB(6, 12.5, 0, -10);
  on('Whale fluke', -10, 3); on('Kelp basin', 12, -80); on('Great arch', 4, -30); on('Sponge canyon', -60, 12); on('Coral grotto', 2, 78);
  on('Reef plateau', -1440, 1286); on('Reef plateau', -1380, 1330); on('Deep basin', 1476, -1390);
  CAVE.ch.forEach((c, i) => RELICS.push({ p: chW(i, 16, 0, 1.0), place: c.name }));
  RELICS.push({ p: hutW(HTAB[0], 0.78, HTAB[2]), place: 'Lantern Mountain' }, { p: [LAND.tw[0] - 1.5, LAND.tw[1] + TWH + 0.56, LAND.tw[2] + 1.3], place: 'Lantern Mountain' });
  RELICS.forEach((r, i) => {
    // monuments stand on ground that isn't perfectly level: nothing floats or sinks (7 lies on the temple's floor)
    if (i < 24 && r.place !== 'Galleon' && i !== 7) r.p[1] = hAt(r.p[0], r.p[2]) - 0.02;
    RELP.set([r.p[0], r.p[1] + 0.3, r.p[2]], i * 3); RELM.set([r.p[0], r.p[1] + 0.35, r.p[2], i < 24 || i > 27 ? 1 : 0, i * 0.37, 0, 0, 0], i * 8);
  });
}
// the cage around a chamber's relic is down: it shows its glint and can be taken
function relicFree(i) { if (RELGOT[i]) return; RELM[i * 8 + 3] = 1; Q.writeBuffer(bMark, i * 32, RELM, i * 8, 8); }
function takeRelic(i, quiet) {
  if (RELGOT[i]) return; RELGOT[i] = 1; nRel++;
  const r = RELICS[i]; RELM[i * 8 + 3] = 0; Q.writeBuffer(bMark, i * 32, RELM, i * 8, 8);
  if (quiet) return;
  sfx |= 4; toast('Relic recovered', nRel === NREL ? 'The collection is complete' : `${r.place} · ${nRel} of ${NREL}`); pageFound(i); progress(); gameSave();
}
// the relic within reach and roughly in view, or -1
function relicNear() {
  if (nRel === NREL) return -1; const vx = cos(F[PIT]) * sin(F[YAW]), vy = sin(F[PIT]), vz = -cos(F[PIT]) * cos(F[YAW]); let b = -1, bd = 6.5;
  for (let i = 0; i < NREL; i++) if (!RELGOT[i] && (i < 24 || i > 27 || PZ.open[i - 24] >= 1)) { const x = RELP[i * 3] - F[CX], y = RELP[i * 3 + 1] - F[CY], z = RELP[i * 3 + 2] - F[CZ], d = x * x + y * y + z * z; if (d < bd && (d < 1.7 || x * vx + y * vy + z * vz > 0.25 * sqrt(d))) { bd = d; b = i; } }
  return b;
}
const R_REL = { reel: 1, label: 'Pick up the relic', use() { const i = relicNear(); if (i >= 0) takeRelic(i); } }, R_RELC = { label: R_REL.label, use: R_REL.use }; // (in an air chamber the prompt is the puzzle's: puzzles.js)
// ---- progress, kept in localStorage
function gameSave() {
  if (front || PH.on) return; // the front page looks at the ship, not from where the diver is
  reelSave();
  const f = [], r = []; PLACES.forEach((p, i) => { if (FOUND[i]) f.push(p[0]); }); for (let i = 0; i < NREL; i++) if (RELGOT[i]) r.push(i);
  statSave(); keep(SK('abyssDive'), JSON.stringify({ v: 1, p: [F[CX], F[CY], F[CZ], F[YAW], F[PIT]].map((x) => +x.toFixed(2)), f, r, z: PZ.open.map((o) => +(o >= 1)), t: trackI < 0 ? '' : dest()[0], w: trackI === WP ? [round(WPT[1]), round(WPT[2])] : 0, h: +SKY.h.toFixed(2), s: [...DP.seen], e: FIN.done, vg: VGE.on + VGE.read, q: trackI === QT ? QP : '', k: SKY.told, l: LT.on, a: [...WGOT], pt: round(diveT), d: Date.now() }));
}
function gameLoad() {
  let s; try { s = JSON.parse(lsGet(SK('abyssDive')) || 'null'); } catch {}
  try { const o = JSON.parse(localStorage.abyssOpt || '{}'); setOpt('look', o.look ?? 1); setOpt('fov', o.fov ?? 1); setOpt('fx', o.fx ?? (CALM ? 0 : 1)); setOpt('txt', o.txt ?? 1); setInvM(o.minv); setTog(o.tog); setFull(o.full); setOpt('stick', o.stick ?? 1); setOpt('rum', o.rum ?? 0.6); setInv(o.inv); setSwap(o.swap); setSky(o.sky); setStorm(o.storm); for (const k in VOLS) setLevel(k, o.vol?.[k] ?? 1); } catch {}
  if (s && s.v === 1 && Array.isArray(s.p) && s.p.length === 5 && s.p.every(Number.isFinite)) {
    F[CX] = clamp(s.p[0], -2500, 2500); F[CY] = clamp(s.p[1], -262, dryAt(s.p[0], s.p[2]) ? 90 : -1); F[CZ] = clamp(s.p[2], -2500, 2500); F[YAW] = s.p[3]; F[PIT] = clamp(s.p[4], -1.5, 1.5);
    PLACES.forEach((p, i) => { if ((s.f || []).includes(p[0])) { FOUND[i] = 1; foundN++; } if (p[0] === s.t) trackI = i; });
    if (Array.isArray(s.w) && s.w.length === 2 && s.w.every(Number.isFinite)) { trackI = WP; WPT[1] = clamp(s.w[0], -2500, 2500); WPT[2] = clamp(s.w[1], -2500, 2500); }
    for (const i of s.r || []) if (i >= 0 && i < NREL) takeRelic(i, true);
    (s.z || []).forEach((o, c) => { if (o && c < 4) { puzzleRestore(c); relicFree(24 + c); } });
  }
  if (s && s.v === 1) { if (Number.isFinite(s.h)) SKY.h = clamp(s.h, 0, 23.99); if (Array.isArray(s.s)) for (let i = 0; i < 5; i++) if (s.s[i]) { DP.seen[i] = 1; seenN++; } FIN.done = s.e ? 1 : 0; VGE.on = +(s.vg > 0); VGE.read = +(s.vg > 1); SKY.told = s.k ? 1 : 0; LT.on = LT.k = s.l ? 1 : 0; if (CHAPS.some((_, c) => qSteps(c).includes(s.q)) && !qDone(s.q)) qFollow(s.q, true); } else if (!CAP) SKY.h = 9.5;
  if (CAP) SKY.left = 1e9; else { do nextSky(); while (SKY.kind === 'storm'); skyAll(SKY.kind); }
  // a dive saved before the caves were dug anew may be inside the rock: up to the open water above it
  if (solidAt(F[CX], F[CY], F[CZ]) > 0.1) F[CY] = dryAt(F[CX], F[CZ]) ? landUp(F[CX], F[CY], F[CZ]) : min(hAt(F[CX], F[CZ]) + 4, -2);
  if (s && s.v === 1) { wildLoad(s); diveT = +s.pt || 0; } statLoad(); reelLoad(); F[LGX] = F[CX]; F[LGY] = F[CY]; F[LGZ] = F[CZ]; progress(); saveOff = false;
}
let saveOff = true; // until the saved dive has been read
addEventListener('pagehide', () => { if (!saveOff && !CAP && !benching) gameSave(); });
// ---- options (menu sliders)
function fill(e, t) { const p = (e.value - e.min) / (e.max - e.min); e.style.setProperty('--v', `calc(${(p * 100).toFixed(1)}% + ${(0.5 - p).toFixed(3)} * var(--k, 1em))`); $g(e.id.replace('vo-', 'vn-').replace('op-', 'on-').replace('ph-', 'pv-')).textContent = t; }
function setOpt(k, v) {
  v = clamp(+v || 0, 0, 2); const e = $g('op-' + k);
  if (k === 'look') v = lookK = max(v, 0.2); else if (k === 'fov') v = fovK = clamp(v, 0.8, 1.4); else if (k === 'fx') v = camFx = min(v, 1); else if (k === 'stick') v = padK = max(v, 0.3); else if (k === 'txt') { v = textK = clamp(v, 0.8, 1.5); document.documentElement.style.setProperty('--ts', v); } else v = padRum = min(v, 1);
  e.value = v; fill(e, `${round(v * 100)}`);
}
function setInv(v) { padInv = !!v; $g('iv').textContent = padInv ? 'On' : 'Off'; }
// inverted look for the mouse and a finger; the scooter key as a switch; full screen from the next click on, and again with every dive
const CALM = matchMedia('(prefers-reduced-motion: reduce)').matches; let textK = 1, lookInv = false, runTog = false, fullOn = false;
function setInvM(v) { lookInv = !!v; $g('im').textContent = lookInv ? 'On' : 'Off'; }
function setTog(v) { runTog = !!v; $g('sh').className = runTog ? '' : 'on'; $g('ss').className = runTog ? 'on' : ''; ks = padFast = 0; }
function setFull(v) { fullOn = !!v; $g('fu').textContent = fullOn ? 'On' : 'Off'; }
async function fullGo() { if (!fullOn || mob || document.fullscreenElement) return; try { await document.documentElement.requestFullscreen(); await navigator.keyboard?.lock?.(['Escape']); } catch {} } // with the lock a tap on Esc is the game's; holding it leaves full screen
$g('im').onclick = () => { setInvM(!lookInv); keepOpt(); }; $g('sh').onclick = () => { setTog(false); keepOpt(); }; $g('ss').onclick = () => { setTog(true); keepOpt(); };
$g('fu').onclick = () => { setFull(!fullOn); keepOpt(); if (fullOn) fullGo(); else if (document.fullscreenElement) document.exitFullscreen().catch(() => 0); };
if (mob || !document.fullscreenEnabled) for (const e of document.querySelectorAll('.fsr')) e.hidden = true;
PWA.draw = () => { for (const e of document.querySelectorAll('.pwr')) e.hidden = !PWA.on; $g('ins').hidden = !PWA.ask; $g('ino').textContent = PWA.app ? 'Installed' : PWA.ask ? '' : PWA.ready ? /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && /Mac/.test(navigator.userAgent)) ? 'Ready. For an icon: Share, then Add to Home Screen' : 'Ready' : 'Getting ready'; };
$g('ins').onclick = async () => { const e = PWA.ask; if (!e) return; PWA.ask = null; await e.prompt(); PWA.draw(); }; PWA.draw();
const keepOpt = () => keep('abyssOpt', JSON.stringify({ look: lookK, txt: textK, minv: lookInv, tog: runTog, full: fullOn, fov: fovK, fx: camFx, stick: padK, rum: padRum, inv: padInv, swap: tcSwap, sky: SKY.mode, storm: SKY.on, vol: VOLS }));
for (const k of ['look', 'fov', 'fx', 'txt', 'stick', 'rum']) $g('op-' + k).oninput = (e) => { setOpt(k, e.target.value); keepOpt(); };
$g('iv').onclick = () => { setInv(!padInv); keepOpt(); };
// sound levels: 100 is the mix as made, 0 silent, 150 the most; letting go of a slider plays a sample of the group
function setLevel(k, v) { v = Number.isFinite(+v) ? clamp(+v, 0, 1.5) : 1; VOLS[k] = v; $g('vo-' + k).value = v; fill($g('vo-' + k), round(v * 100)); if (setVol) setVol(k); }
function soundPanel() {
  for (const k in VOLS) { const e = $g('vo-' + k); e.oninput = () => { sound(); setLevel(k, e.value); keepOpt(); }; e.onchange = () => { if (preview && k !== 'all') preview(k); }; }
  $g('mu').onclick = () => { sound(); mute(); }; $g('vr').onclick = () => { for (const k in VOLS) setLevel(k, 1); keepOpt(); };
}
// ---- HUD
function toast(a, b) { toastEl.innerHTML = ''; const h = document.createElement('b'), p = document.createElement('span'); h.textContent = a; p.textContent = b; toastEl.append(h, p); toastEl.className = 'on'; toastT = 4.5; }
function progress() { pEl.textContent = `${foundN}/${PLACES.length} places   ${nRel}/${NREL} relics`; }
const CMPW = mob ? 560 : 900, CMPH = 92, DIRS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
cmpCv.width = CMPW; cmpCv.height = CMPH;
let cmpYaw = 1e9, cmpD = -1;
// the tracked destination: a place, or the waypoint set on the map (trackI === WP)
const WP = 99, WPT = ['Waypoint', 0, 0]; const dest = () => (trackI < 0 ? null : trackI === WP ? WPT : trackI === QT ? QPT : (pFor !== trackI && pAim(trackI), PPT));
function compass() {
  const yaw = F[YAW] * 180 / PI, T = dest(), d = T ? T !== WPT ? T[3] : hypot(T[1] - F[CX], T[2] - F[CZ]) : -1;
  if (abs(yaw - cmpYaw) < 0.03 && abs(d - cmpD) < 0.5) return;
  cmpYaw = yaw; cmpD = d; const c = cmpX, k = 6, mid = CMPW / 2, half = mid / k; // 150 degrees across, 93 in larger type on a phone
  c.clearRect(0, 0, CMPW, CMPH); c.textAlign = 'center'; c.shadowColor = '#001018'; c.shadowBlur = 6; c.fillStyle = '#eaf8ff';
  for (let a = Math.ceil((yaw - 75) / 5) * 5; a < yaw + 75; a += 5) {
    const x = mid + (a - yaw) * k, f = max(0, 1 - abs(a - yaw) / half), n = ((a % 360) + 360) % 360; c.globalAlpha = f * (n % 15 ? 0.45 : 0.9);
    if (n % 45 === 0) { c.font = n % 90 ? '600 22px system-ui, sans-serif' : '800 30px system-ui, sans-serif'; c.fillText(DIRS[n / 45], x, 34); } else c.fillRect(x - 1, n % 15 ? 20 : 14, 2, n % 15 ? 10 : 18);
  }
  if (T) {
    let a = (atan2(T[1] - F[CX], -(T[2] - F[CZ])) * 180 / PI - yaw) % 360; if (a > 180) a -= 360; if (a < -180) a += 360;
    const out = abs(a) > half - 5, x = mid + clamp(a, 5 - half, half - 5) * k; c.globalAlpha = 1; c.fillStyle = '#ffd36b';
    c.beginPath(); if (out) { const s = a > 0 ? 1 : -1; c.moveTo(x + 12 * s, 54); c.lineTo(x - 6 * s, 44); c.lineTo(x - 6 * s, 64); } else { c.moveTo(x, 44); c.lineTo(x + 9, 54); c.lineTo(x, 64); c.lineTo(x - 9, 54); } c.fill();
    c.font = '700 20px system-ui, sans-serif'; c.textAlign = out ? (a > 0 ? 'right' : 'left') : 'center';
    const v = T !== WPT && T[4] !== undefined && abs(T[4] - F[CY]) > 2.5 ? T[4] > F[CY] ? ' ↑' : ' ↓' : ''; c.fillText((d < 15 ? 'here' : d >= 1000 ? (d / 1000).toFixed(1) + ' km' : round(d) + ' m') + v, out ? x - 14 * Math.sign(a) : x, out ? 61 : 86);
  }
  c.globalAlpha = 1; c.fillStyle = '#ffffff'; c.fillRect(mid - 1, 0, 2, 9);
}
// ---- particles: exhaled bubbles and stirred-up silt, two rings of NP (position, birth; velocity, size)
const NP = 256, PBD = new Float32Array(NP * 8).fill(-1e3), PSD = new Float32Array(NP * 8).fill(-1e3); let ipb = 0, ips = 0;
function emit(D, b, i, x, y, z, vx, vy, vz, sz) { const o = i * 8; D[o] = x; D[o + 1] = y; D[o + 2] = z; D[o + 3] = F[TIME]; D[o + 4] = vx; D[o + 5] = vy; D[o + 6] = vz; D[o + 7] = sz; Q.writeBuffer(b, o * 4, D, o, 8); }
function silt(x, y, z, n, v, s) { for (; n > 0; n--) { emit(PSD, bPS, ips, x + (rnd() - 0.5) * 0.8, y + 0.05, z + (rnd() - 0.5) * 0.8, (rnd() - 0.5) * v + F[VX] * 0.15, rnd() * v * 0.45, (rnd() - 0.5) * v + F[VZ] * 0.15, s * (0.6 + rnd() * 0.8)); ips = (ips + 1) % NP; } }
// ---- once a frame
function gameTick(dt) {
  if (menu || benching) return;
  // breathing: out for the first 40% of each breath; faster when working hard
  const b0 = F[BRE]; F[BRE] += dt * (0.2 + 0.12 * F[SPD]); if (F[BRE] >= 1) F[BRE] -= 1;
  const dry = F[SUB] < 0.9; if (dry !== wasDry) { wasDry = dry; sfx |= 256; if (dry && !PZ.told) { PZ.told = 1; toast('Air', say2('{move} to walk, {jump} to jump, {use} to interact', 'Left stick to walk, {A} to jump, {X} to interact', 'Left thumb to walk, the up arrow to jump. Tap a label to use things')); } }
  if (F[BRE] < b0 && !UB[81]) { sfx |= 1; bubN = 9 + rnd() * 6 | 0; bubT = 0; }
  if (bubN > 0 && (bubT -= dt) <= 0) {
    const n = bubN > 5 ? 2 : 1; bubT = 0.06 + rnd() * 0.09; bubN -= n;
    for (let i = 0; i < n; i++) { emit(PBD, bPB, ipb, F[CX] + F[FX] * 0.35 - F[UX] * 0.3 + (rnd() - 0.5) * 0.2, F[CY] - 0.28 + F[FY] * 0.3, F[CZ] + F[FZ] * 0.35 - F[UZ] * 0.3 + (rnd() - 0.5) * 0.2, F[VX] * 0.8 + (rnd() - 0.5) * 0.5, F[VY] * 0.8, F[VZ] * 0.8 + (rnd() - 0.5) * 0.5, 0.012 + 0.045 * rnd() * rnd()); ipb = (ipb + 1) % NP; }
  }
  // fins and the scooter stir up the bottom; so does running into it
  const gr = abs(F[CX]) < 186 && abs(F[CZ]) < 186 && inWreck ? 1e3 : F[CY] - hAt(F[CX], F[CZ]);
  if ((siltT -= dt) <= 0 && F[SUB] >= 1 && gr > 0 && gr < 2 && F[SPD] > 0.1) { siltT = 0.07; silt(F[CX] - F[VX] * 0.08, F[CY] - gr, F[CZ] - F[VZ] * 0.08, 1, 0.6 + F[SPD] * 2, 0.7); }
  if (hitV > 3.5) { sfx |= 8; silt(F[CX] + F[FX] * 0.3, F[CY] - 0.3, F[CZ] + F[FZ] * 0.3, 5, min(hitV * 0.25, 3), 0.6); }
  // places are discovered by coming near; relics are picked up with F (relicNear)
  for (let i = 0; i < PLACES.length; i++) if (!FOUND[i]) {
    const x = PLACES[i][1] - F[CX], z = PLACES[i][2] - F[CZ], r = PLACES[i][3] || 28, Y = PLACES[i][4];
    if (x * x + z * z < r * r && (Y === undefined ? F[CVK] < 0.9 : abs(F[CY] - Y) < 20)) { FOUND[i] = 1; foundN++; sfx |= 2; toast(PLACES[i][0], foundN === PLACES.length ? 'Every place in the ocean charted' : `Discovered · ${foundN} of ${PLACES.length}`); progress(); if (trackI === i) trackI = -1; gameSave(); }
  }
  if (trackI === WP && hypot(WPT[1] - F[CX], WPT[2] - F[CZ]) < 10) { trackI = -1; cmpYaw = 1e9; sfx |= 16; toast('Waypoint reached', ''); }
  reelTick(dt); storyTick(dt); landTick(dt); vilTick(); qTick(dt); achTick(dt);
  if (toastT > 0 && (toastT -= dt) <= 0) toastEl.className = '';
  compass();
  if ((hudT += dt) > 0.2) { hudT = 0; const up = LAND.zone && F[CY] > 1.9, s = `${max(0, up ? F[CY] - 1.7 : -F[CY]).toFixed(0)}`; if (dEl.textContent !== s) dEl.textContent = s; if (up !== hudUp) { hudUp = up; dEl.nextElementSibling.textContent = up ? 'm up' : 'm deep'; } }
  if ((saveT += dt) > 10) { saveT = 0; if (!CAP) gameSave(); }
}
// first dive: the controls, one line at a time
const HINTS = ['{move}  to swim, the mouse to look', '{up}  up · {down}  down · {run}  for the scooter', '{torch}  torch · {map}  map, right-click it to set a waypoint · {quests}  quests', 'Race to the surface with {run}, aiming up, to leap out of the water', 'Sinkholes lead down into the caves. Press {use} at the stake on the rim to clip on your line', 'Relics glint near the places you find. {use} picks one up. Each is a page of the log, {log} opens it'];
const PHINTS = ['Left stick to swim, right stick to look', '{A} or {RB} up · {B} or {LB} down · hold {RT} for the scooter', 'D-pad up for the torch · {Y} for the map, {X} on it sets a waypoint · D-pad left for quests', 'Race to the surface with {RT}, aiming up, to leap out of the water', 'Sinkholes lead down into the caves. Press {X} at the stake on the rim to clip on your line', 'Relics glint near the places you find. {X} picks one up. Each is a page of the log, D-pad down opens it'];
const THINTS = ['Left thumb to swim, right thumb to look', 'Hold the double arrow for the scooter, or tap it twice to keep it on', 'Arrows to go up and down, torch and map at the top', 'Race to the surface on the scooter, aiming up, to leap out of the water', 'Sinkholes lead down into the caves. At the stake on the rim, tap the label to clip on your line', 'Relics glint near the places you find. Tap the label to pick one up. Each is a page of the log. The log and your quests are in the menu'];
let hintI = 0;
function hints() { if (hintI || foundN || nRel) { if (!hintI) { hintI = 1; clueT = 6; } return; } const next = () => { if (hintI >= HINTS.length) { hintEl.className = ''; clueT = 2; return; } if (cardT > 0) { setTimeout(next, 2000); return; } hintEl.textContent = say2(HINTS[hintI], PHINTS[hintI] || HINTS[hintI], THINTS[hintI]); hintI++; hintEl.className = 'on'; setTimeout(next, 6000); }; setTimeout(next, 1500); }
