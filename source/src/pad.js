// ============================================================================
// controller: any pad the browser reports in the standard layout (Xbox, PlayStation, Switch Pro). Left stick swims, right
// stick looks, the map gets a pointer and the menu a cursor. Read once a frame, and only while one is connected. Whatever
// was used last, pad or keyboard and mouse, decides which button names the screen shows.
// ============================================================================
const PADA = 1, PADB = 2, PADX = 4, PADY = 8, PADL = 16, PADR = 32, PADV = 256, PADM = 512, PADUP = 4096, PADDN = 8192, PADLT = 16384, PADRT = 32768;
let padOn = false, padN = 0, padI = -1, padWas = 0, padEat = 0, padMode = -1, padRep = 0, padDir = 0, padDirty = null, padShk = 0;
let padK = 1, padRum = 0.6, padInv = false;             // options: stick speed, vibration, inverted look
let pmf = 0, pmr = 0, pmu = 0, pbst = 0, padFast = 0;                // what the pad asks of swim(): forward, right, up, scooter
const PST = new Float64Array(4), PNAME = { A: 'A', B: 'B', X: 'X', Y: 'Y', LB: 'LB', RB: 'RB', LT: 'LT', RT: 'RT', MENU: 'Menu' };
// text for what is in use: the keyboard, the pad (with its button names: {X}) or touch
const say2 = (k, p, t = k) => !padOn ? touchOn ? t : kText(k) : p.replace(/\{(\w+)\}/g, (_, b) => PNAME[b]);
const promptHtml = (label) => `<b></b> ${label}`; // the button itself is drawn by the style sheet, so it changes with the device
function padNames(id) {
  const ps = /054c|playstation|dualshock|dualsense|sony/i.test(id), nin = /057e|nintendo|pro controller|joy-con/i.test(id);
  Object.assign(PNAME, ps ? { A: '✕', B: '○', X: '□', Y: '△', LB: 'L1', RB: 'R1', LT: 'L2', RT: 'R2', MENU: 'Options' } : nin ? { A: 'B', B: 'A', X: 'Y', Y: 'X', LB: 'L', RB: 'R', LT: 'ZL', RT: 'ZR', MENU: '+' } : { A: 'A', B: 'B', X: 'X', Y: 'Y', LB: 'LB', RB: 'RB', LT: 'LT', RT: 'RT', MENU: 'Menu' });
  document.documentElement.style.setProperty('--px', `"${PNAME.X}"`);
  for (const e of document.querySelectorAll('#kp [data-b]')) e.textContent = e.dataset.b.replace(/\{(\w+)\}/g, (_, b) => PNAME[b]);
}
function setPad(on) { if (on === padOn) return; padOn = on; document.documentElement.classList.toggle('pad', on); if (menu) words(); if (mapOn) mapDraw(); if (PH.on) photoHint(); }
addEventListener('gamepadconnected', (e) => { padN++; document.documentElement.classList.add('pads'); if (e.gamepad.mapping !== 'standard' && !menu) toast('Controller not recognised', 'Its buttons have no standard layout in this browser'); });
addEventListener('gamepaddisconnected', (e) => {
  padN = max(0, padN - 1); pmf = pmr = pmu = pbst = 0; padWas = 0; if (!padN) document.documentElement.classList.remove('pads');
  if (e.gamepad.index === padI) { padI = -1; if (padOn && !menu && !benching) padPause(); setPad(false); }
});
addEventListener('keydown', () => setPad(false), true); addEventListener('pointerdown', () => setPad(false), true); addEventListener('wheel', () => setPad(false), { capture: true, passive: true });
addEventListener('mousemove', (e) => { if (abs(e.movementX) + abs(e.movementY) > 2) setPad(false); }, true);
// the pause page; a captured mouse is let go first, and that opens the page (see pointerlockchange)
function padPause() { if (mapOn) mapKey(); if (document.pointerLockElement) document.exitPointerLock(); else ui(true); }
// a stick without its slack centre, pushed out evenly to 1
function padStick(g, i) { const x = g.axes[i] || 0, y = g.axes[i + 1] || 0, m = hypot(x, y), k = m < 0.14 ? 0 : min((m - 0.14) / 0.8, 1) / m; PST[i] = x * k; PST[i + 1] = y * k; }
// pressed buttons as bits: numbered as the browser does, but the triggers sit at 14 and 15 and left / right at 16 and 17
function padMask(g) { let m = 0; for (let i = 0; i < 16; i++) { const b = g.buttons[i]; if (b && (b.pressed || b.value > 0.3)) m |= 1 << (i === 6 ? 14 : i === 7 ? 15 : i > 13 ? i + 2 : i); } return m; }
function padTick(dt) {
  pmf = pmr = pmu = pbst = 0; if (benching || !document.hasFocus()) { padEat = -1; return; }
  // the pad in hand: the last one a button was pressed on
  const G = navigator.getGamepads(); let g = padI < 0 ? null : G[padI];
  for (let i = 0; i < G.length; i++) { const q = G[i]; if (!q || q === g || !q.connected || q.mapping !== 'standard') continue; if (!g || padMask(q)) { g = q; padI = i; padNames(q.id); padWas = 0; padEat = -1; break; } }
  if (!g) return;
  padStick(g, 0); padStick(g, 2); const raw = padMask(g), mode = menu ? 0 : mapOn ? 1 : PH.on ? 3 : 2;
  // a button that changed the page does nothing on the new one until it has been let go
  if (mode !== padMode) { padMode = mode; padEat = raw; padRep = 0.35; padDir = 0; } padEat &= raw;
  const m = raw & ~padEat, hit = m & ~padWas; padWas = m; if (raw || PST[0] || PST[1] || PST[2] || PST[3]) setPad(true); if (hit) sound();
  if (padShk < F[SHK] - 0.12 && !menu) padBuzz(g, min(F[SHK] * 1.4, 1)); padShk = F[SHK];
  if (mode === 0) return padMenu(dt, m, hit); if (mode === 3) return padPhoto(dt, m, hit);
  if (hit & PADM) return padPause(); if (hit & (PADY | PADV)) return mapKey();
  if (mode === 1) return padMap(dt, m, hit);
  const look = hypot(PST[2], PST[3]) * dt * padK; lkx += PST[2] * look * 3; lky += PST[3] * look * (padInv ? -2.1 : 2.1);
  if (runTog && hit & PADRT) padFast ^= 1; pbst = runTog ? padFast : m & PADRT ? 1 : 0; pmr = PST[0]; pmf = pbst && !PST[0] && !PST[1] ? 1 : -PST[1]; // the scooter pulls ahead by itself
  pmu = (m & (PADA | PADR) ? 1 : 0) - (m & (PADB | PADL) ? 1 : 0);
  if (hit & PADX) puzzleUse(); if (hit & PADUP) { torchOn = !torchOn; sfx |= 16; } if (hit & PADDN) logKey(); if (hit & 1 << 16) questKey(); if (hit & 1 << 17) photoStart();
}
function padBuzz(g, k) { if (padOn && padRum > 0) g.vibrationActuator?.playEffect?.('dual-rumble', { duration: 90 + 160 * k, strongMagnitude: k * padRum, weakMagnitude: k * padRum * 0.6 })?.catch(() => 0); }
// left stick or d-pad as steps: 1 up, 2 down, 4 left, 8 right, repeating while held
function padStep(dt, m, stick, fast) {
  const x = stick ? PST[0] : 0, y = stick ? PST[1] : 0, h = abs(x) > abs(y);
  const d = m & PADUP || (!h && y < -0.5) ? 1 : m & PADDN || (!h && y > 0.5) ? 2 : m & 1 << 16 || (h && x < -0.5) ? 4 : m & 1 << 17 || (h && x > 0.5) ? 8 : 0;
  if (d !== padDir) { padDir = d; padRep = 0.4; return d; } if (d && (padRep -= dt) <= 0) { padRep = fast && d > 2 ? 0.05 : 0.13; return d; } return 0;
}
// ---- the map: the left stick moves the pointer, the right one the chart, the triggers zoom
function padMap(dt, m, hit) {
  if (hit & PADB) return mapKey();
  const v = hypot(PST[0], PST[1]) * dt * 0.8, z = (m & PADRT ? 1 : 0) - (m & PADLT ? 1 : 0), pan = (PST[2] || PST[3]) && mapZ > 1;
  if (v || !MC.in) { MC.x = clamp(MC.x + PST[0] * v, 0, 1); MC.y = clamp(MC.y + PST[1] * v, 0, 1); MC.in = true; mapCursor(); mapLabel(); }
  if (z || pan) { mapHold(); mapZT = clamp(mapZT * exp(z * dt * 1.8), 1, 12); if (pan) { MA.x += PST[2] * MV.w * dt * 0.8; MA.z += PST[3] * MV.w * dt * 0.8; } mapT = 1; } MC.down = pan ? 2 : 0;
  if (hit & PADA) { const i = placeAt(); if (i >= 0) track(i === trackI ? -1 : i); } if (hit & PADX) mapPin();
  const d = padStep(dt, m, false); if (d === 1 || d === 2) { mapPick(d === 1 ? -1 : 1); mapLg.querySelector('.mr.on')?.scrollIntoView({ block: 'nearest' }); }
}
// ---- the menu: up and down walk the list, right or A opens a page and steps into it, B steps back out
function padMenu(dt, m, hit) {
  const pn = $('pn'), at = document.activeElement, inP = pn.contains(at), d = padStep(dt, m, true, inP && at.type === 'range'), on = ITEMS.find((b) => b.classList.contains('on'));
  if (padDirty && !padDir) { padDirty.dispatchEvent(new Event('change')); padDirty = null; } // let go of a slider: it plays its sample
  if (hit & PADM) { if (dived) go(); return; } if (PST[3]) pn.scrollTop += PST[3] * dt * 900;
  if (inP) {
    if (hit & PADB) { (on || bDive).focus(); return; }
    if (hit & PADA && at.type !== 'range') { at.click(); return; } if (!d) return;
    const L = padFields(), i = L.indexOf(at), row = (e) => e.type === 'range' ? e : e.parentNode;
    if (d > 2) { const s = d === 8 ? 1 : -1; if (at.type === 'range') { s > 0 ? at.stepUp() : at.stepDown(); at.dispatchEvent(new Event('input')); padDirty = at; } else if (L[i + s] && row(L[i + s]) === row(at)) L[i + s].focus(); return; }
    let j = i; const s = d === 1 ? -1 : 1; while (L[j] && row(L[j]) === row(at)) j += s; if (s < 0) while (j > 0 && row(L[j - 1]) === row(L[j])) j--; if (L[j]) L[j].focus(); return;
  }
  if (hit & PADB) { if (on) panel(null); else if (dived) go(); return; }
  const L = ITEMS.filter(seen), i = max(0, L.findIndex((b) => b.classList.contains('cur'))), b = L[i];
  if (hit & PADA || d === 8) { if (b.dataset.p) { if (b !== on) panel(b); padFields()[0]?.focus(); } else if (hit & PADA) b.click(); return; }
  if (d === 1 || d === 2) L[(i + (d === 1 ? -1 : 1) + L.length) % L.length].focus();
}
const padFields = () => [...$('pn').querySelectorAll('input, button')].filter((e) => e.offsetParent);
// after a dive begun with the pad: some browsers keep the sound off until a click or a key
const padSound = () => setTimeout(() => { if (padOn && !muted && AC && AC.state !== 'running') toast('Click once for sound', 'The browser waits for a click or a key'); }, 1500);
