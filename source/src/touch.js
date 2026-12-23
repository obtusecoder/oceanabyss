// ============================================================================
// touch: the left thumb swims with a stick that appears where it lands, the right one looks around, and the buttons under
// it steer the view too while they are held. On the map a finger drags, two zoom, a tap tracks a place or sets a waypoint.
// ============================================================================
let touchOn = false, tcSwap = false, tmf = 0, tmr = 0, tmu = 0, tbst = 0; // what the thumbs ask of swim(): forward, right, up, scooter
const TF = new Map(), TP = [0, 0], tcEl = $g('tc'), stEl = $g('st'), knEl = $g('sn'); // TF: fingers down, by id
let tcLock = false, tcTap = -1e9, tcMoved = false, tcD0 = 0, tcZ0 = 1; // scooter kept on by a double tap; the map gesture
const tcRot = matchMedia('(orientation:portrait) and (pointer:coarse)'); // held upright: the page lies on its side
const tcPos = (t) => { TP[0] = tcRot.matches ? t.clientY : t.clientX; TP[1] = tcRot.matches ? innerWidth - t.clientX : t.clientY; return TP; };
const pageRect = (e) => { const r = e.getBoundingClientRect(); return tcRot.matches ? { left: r.top, top: innerWidth - r.right, width: r.height, height: r.width, right: r.bottom, bottom: innerWidth - r.left } : r; };
function setTouch(on) { if (on) setPad(false); if (on === touchOn) return; touchOn = on; document.documentElement.classList.toggle('touch', on); if (!on) touchDrop(); if (menu) words(); if (mapOn) mapDraw(); if (PH.on) photoHint(); }
function setSwap(v) { tcSwap = !!v; $g('tw').textContent = tcSwap ? 'On' : 'Off'; document.documentElement.classList.toggle('swap', tcSwap); }
$g('tw').onclick = () => { setSwap(!tcSwap); keepOpt(); };
// every finger is forgotten: the menu or the map opened, or the page lost them
function touchDrop() { TF.clear(); tcLock = false; tcEl.classList.remove('lock'); touchState(); MC.down = 0; }
function touchState() {
  let s = null, up = 0, dn = 0, fast = 0; for (const f of TF.values()) if (f.r === 'stick') s = f; else if (f.r === 'up') up = 1; else if (f.r === 'down') dn = 1; else if (f.r === 'fast') fast = 1;
  tmf = tmr = 0; stEl.classList.toggle('on', !!s);
  if (s) {
    const R = stEl.offsetWidth / 2 || 60, dx = s.x - s.x0, dy = s.y - s.y0, m = hypot(dx, dy), k = m ? min(m, R) / m : 0, a = min(max(m / R - 0.12, 0) / 0.8, 1);
    if (a > 0) { tmr = dx / m * a; tmf = -dy / m * a; } stEl.style.transform = `translate(${s.x0 - R}px, ${s.y0 - R}px)`; knEl.style.transform = `translate(${dx * k}px, ${dy * k}px)`;
  } else stEl.style.transform = knEl.style.transform = '';
  tbst = fast || tcLock ? 1 : 0; tmu = up - dn; if (tbst && !tmf && !tmr) tmf = 1; // the scooter pulls ahead by itself
  for (const b of tcEl.querySelectorAll('[data-t]')) b.classList.toggle('on', b.dataset.t === 'up' ? !!up : b.dataset.t === 'down' ? !!dn : b.dataset.t === 'fast' && !!tbst);
}
function touchStart(t) {
  const b = t.target.closest?.('[data-t]'), [x, y] = tcPos(t), left = x < body.clientWidth * (tcSwap ? 0.55 : 0.45); let r = b ? b.dataset.t : mapOn ? 'map' : left !== tcSwap ? 'stick' : 'look';
  if (r === 'use') { puzzleUse(); r = 'look'; }
  else if (r === 'torch') { torchOn = !torchOn; sfx |= 16; r = 'look'; } else if (r === 'chart') { mapKey(); return; }
  else if (r === 'stick' && [...TF.values()].some((f) => f.r === 'stick')) r = 'look';
  else if (r === 'fast') { const n = performance.now(); if (tcLock) { tcLock = false; r = 'look'; } else if (n - tcTap < 350) tcLock = true; tcTap = n; tcEl.classList.toggle('lock', tcLock); }
  TF.set(t.identifier, { r, x, y, x0: x, y0: y }); if (r === 'map') mapHoldTouch(true);
}
function touchMove(t) {
  const f = TF.get(t.identifier); if (!f) return; const [x, y] = tcPos(t), dx = x - f.x, dy = y - f.y; f.x = x; f.y = y;
  if (f.r === 'map') mapDragTouch(f, dy);
  else if (f.r !== 'stick') { const s = 1100 / min(innerWidth, innerHeight) * lookK; mdx += dx * s; mdy += dy * s; }
}
function touchEnd(t, tap) {
  const f = TF.get(t.identifier); if (!f) return; TF.delete(t.identifier); if (f.r !== 'map') return;
  if (TF.size) mapHoldTouch(false); else { MC.down = 0; mapT = 1; if (tap && !tcMoved) mapTapTouch(f.x, f.y); }
}
const touchAll = (e) => {
  setTouch(true); sound(); if (menu || benching || !(e.target === canvas || e.target.closest?.('[data-t]'))) return; e.preventDefault();
  for (const t of e.changedTouches) if (e.type === 'touchstart') touchStart(t); else if (e.type === 'touchmove') touchMove(t); else touchEnd(t, e.type === 'touchend');
  if (!mapOn) touchState();
};
for (const n of ['touchstart', 'touchmove', 'touchend', 'touchcancel']) addEventListener(n, touchAll, { passive: false });
addEventListener('gesturestart', (e) => e.preventDefault()); // Safari's page zoom
addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse' && abs(e.movementX) + abs(e.movementY) > 2) setTouch(false); }); addEventListener('keydown', (e) => { if (e.isTrusted && !e.repeat) setTouch(false); });
// ---- the map
const mapFingers = () => [...TF.values()].filter((f) => f.r === 'map');
// takes hold of the chart under the finger, or midway between two
function mapHoldTouch(first) {
  const L = mapFingers(), a = L[0], b = L[1], r = pageRect(mapCv); if (!a) return; if (first && !b) tcMoved = false; if (b) { tcMoved = true; tcD0 = max(hypot(a.x - b.x, a.y - b.y), 20); tcZ0 = mapZT; }
  const x = b ? (a.x + b.x) / 2 : a.x, y = b ? (a.y + b.y) / 2 : a.y; MC.x = (x - r.left) / r.width; MC.y = (y - r.top) / r.height; MC.in = MC.x >= 0 && MC.x <= 1 && MC.y >= 0 && MC.y <= 1; if (MC.in) { if (mapZ > 1 || b) mapHold(); MC.down = 2; }
}
function mapDragTouch(f, dy) {
  const L = mapFingers(), a = L[0], b = L[1], r = pageRect(mapCv); if (hypot(f.x - f.x0, f.y - f.y0) > 9) tcMoved = true; if (!tcMoved) return;
  if (!MC.in) { mapLg.scrollTop -= dy; return; } if (!b && mapZ <= 1) return; if (mapFol) mapHold();
  if (b) mapZ = mapZT = clamp(tcZ0 * hypot(a.x - b.x, a.y - b.y) / tcD0, 1, 12);
  MA.u = ((b ? (a.x + b.x) / 2 : a.x) - r.left) / r.width; MA.v = ((b ? (a.y + b.y) / 2 : a.y) - r.top) / r.height; mapT = 1;
}
function mapTapTouch(x, y) {
  const r = pageRect(mapCv); MC.x = (x - r.left) / r.width; MC.y = (y - r.top) / r.height; MC.in = MC.x >= 0 && MC.x <= 1 && MC.y >= 0 && MC.y <= 1;
  if (MC.in) { const near = 24 / r.width, i = placeAt(near); if (i >= 0) track(i === trackI ? -1 : i); else mapPin(near); return; }
  for (const el of mapLg.querySelectorAll('.mr')) { const q = pageRect(el); if (x >= q.left && x <= q.right && y >= q.top && y <= q.bottom) { const i = +el.dataset.i; track(i === trackI ? -1 : i); return; } }
}
// a phone that is put away: the dive is saved and paused
document.addEventListener('visibilitychange', () => { if (!document.hidden || !mob || menu || benching) return; if (!CAP && !saveOff) gameSave(); if (mapOn) mapKey(); ui(true); });
