// ============================================================================
// keys: what each action is on, changed by clicking it under Controls. A key pressed is turned into the default key of its
// action first (kc), so the rest of the game only knows the defaults. Names on screen follow the keyboard's own layout.
// ============================================================================
const KDEF = { fwd: 'KeyW', left: 'KeyA', back: 'KeyS', right: 'KeyD', up: 'KeyE', down: 'KeyQ', run: 'ShiftLeft', use: 'KeyF', torch: 'KeyT', map: 'KeyM', quests: 'KeyJ', log: 'KeyL', photo: 'KeyP', mute: 'KeyU', stats: 'KeyH', bench: 'KeyB' };
const KB = { ...KDEF }, KM = new Map(), KNAME = { Space: 'Space', ShiftLeft: 'Shift', ShiftRight: 'Right Shift', ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', CapsLock: 'Caps Lock', Backspace: 'Backspace', PageUp: 'Page Up', PageDown: 'Page Down', Comma: ',', Period: '.', Slash: '/', Semicolon: ';', Quote: "'", BracketLeft: '[', BracketRight: ']', Minus: '-', Equal: '=', Backquote: '`', Backslash: '\\', IntlBackslash: '\\' };
let kWait = '', kSaid = '', kLay = null, kT = 0;
const KEYNO = /^(Escape|Enter|Tab|Digit[1-6]|Control.*|Alt.*|Meta.*|OS.*|ContextMenu|F\d+|)$/; // the browser's, or fixed in the game
const kShow = (c) => { const l = /^(Shift|Arrow|Space)/.test(c) ? '' : kLay?.get(c); return l && l.trim() ? l.toUpperCase() : KNAME[c] || c.replace(/^Key|^Digit/, '').replace(/^Numpad/, 'Num '); };
const kName = (a) => (a === 'move' ? ['fwd', 'left', 'back', 'right'].map(kName).join(' ') : a === 'jump' ? (KM.has('Space') ? kShow(KB.up) : 'Space') : kShow(KB[a]));
const kText = (s) => s.replace(/\{(\w+)\}/g, (_, a) => kName(a));
// a key event's place on the default keyboard; '' for a default key whose action has moved elsewhere
function kc(e) { const c = e.code, a = KM.get(c); if (a) return KDEF[a]; if (c === 'ShiftRight') return KB.run === 'ShiftLeft' ? 'ShiftLeft' : ''; for (const k in KDEF) if (KDEF[k] === c) return ''; return c; }
function keysSet(o) { for (const a in KDEF) KB[a] = typeof o?.[a] === 'string' && !KEYNO.test(o[a]) ? o[a] : KDEF[a]; if (new Set(Object.values(KB)).size < Object.keys(KDEF).length) Object.assign(KB, KDEF); KM.clear(); for (const a in KB) KM.set(KB[a], a); keysDraw(); }
function keysDraw() {
  document.documentElement.style.setProperty('--kf', JSON.stringify(kName('use')));
  for (const b of document.querySelectorAll('#k [data-k]')) { const a = b.dataset.k; b.textContent = a === kWait ? 'Press a key' : kName(a); b.classList.toggle('on', a === kWait); }
  for (const b of document.querySelectorAll('#k [data-n]')) b.textContent = kText(b.dataset.n);
  $g('ksp').hidden = KM.has('Space'); $g('kmsg').textContent = kWait ? 'Press the new key, or Esc to leave it as it is.' : kSaid || 'Click a key to change it.'; $g('krs').hidden = Object.keys(KDEF).every((a) => KB[a] === KDEF[a]);
}
function kStop(s = '') { kWait = ''; kSaid = s; kT = performance.now(); keysDraw(); }
for (const b of document.querySelectorAll('#k button[data-k]')) b.onclick = () => { if (performance.now() - kT < 300) return; kSaid = ''; kWait = b.dataset.k; keysDraw(); };
$g('krs').onclick = () => { try { localStorage.removeItem('abyssKeys'); } catch {} keysSet(null); kStop('Every key is back where it was.'); };
addEventListener('keydown', (e) => {
  if (!kWait) return; e.preventDefault(); e.stopImmediatePropagation(); const c = e.code, a = kWait; if (c === 'Escape') return kStop(); if (KEYNO.test(c)) { $g('kmsg').textContent = `${e.key || 'That key'} is already taken by the game or the browser. Try another.`; return; }
  const was = KM.get(c); if (was && was !== a) KB[was] = KB[a]; KB[a] = c; KM.clear(); for (const k in KB) KM.set(KB[k], k); // two actions swap keys
  keep('abyssKeys', JSON.stringify(Object.fromEntries(Object.entries(KB).filter(([k, v]) => v !== KDEF[k])))); kStop(was && was !== a ? `Swapped with ${document.querySelector(`#k button[data-k=${was}]`).dataset.w}.` : '');
}, true);
addEventListener('pointerdown', (e) => { if (kWait && !e.target.closest?.('#k button[data-k]')) kStop(); }, true);
{ let o = null; try { o = JSON.parse(localStorage.abyssKeys || 'null'); } catch {} keysSet(o); }
navigator.keyboard?.getLayoutMap?.().then((m) => { kLay = m; keysDraw(); }).catch(() => 0);
