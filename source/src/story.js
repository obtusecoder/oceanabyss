// ============================================================================
// the story: every relic is a page of one log, written by all who came looking for the same bell. The logbook (L) keeps the
// pages, what was met in the deep, and a clue to the next one. With the last page in, the bell on the galleon answers.
// ============================================================================
// one page per relic, in the order of RELICS: heading, who and when, text
const LOG = [
  ['The Merrow', 'Ines Valdor, master · 1704', 'Forty days out and the hold rides low. We carry silver, sugar, and one bronze bell that is on no manifest. My crew will not sleep on the deck where it hangs.'],
  ['A bell from below', 'Ines Valdor, master', 'The islanders say it was cast for a temple that stood on dry land, and that the sea came up to hear it. I paid them well. They took the money and wept.'],
  ['Flat water', 'Tomas, ship\'s surgeon', 'No wind for nine days. At dusk the bell sounds by itself, once, and something answers from under the keel. The men count the seconds between. It is getting shorter.'],
  ['Gun deck', 'Scratched into a tin cup', 'Whales all round the ship tonight. Dozens. They do not blow or feed. They only listen.'],
  ['Bow store', 'A carpenter\'s tally', 'Pump dry. Hull sound. No rock within ten leagues. If she goes down, let it be written that it was not the timber.'],
  ['The last entry', 'Ines Valdor, master', 'I know now what we took. A bell is half of a promise, and somebody down there kept the other half. I have ordered the boats away. I will see it home myself.'],
  ['Twenty-eight', 'Muster roll of the Merrow', 'Twenty-eight names, and beside each one a small drawing of a lamp. The ink on the last is still sharp: I. Valdor.'],
  ['The altar', 'Cut in the temple floor', 'Ring once for the living, once for the drowned, once for the sea. Whoever carries the bell away carries the tide with it.'],
  ['The empty frame', 'Cut in a temple column', 'Between these columns hung the voice of the water. We gave it four keepers and set them under the rock, so that it could never be called by chance.'],
  ['Flight Lieutenant Hale', 'Kneeboard, fighter aircraft · 1943', 'Engine fine. Compass turning like a clock hand. There is a ship under me, under the water, with every lamp lit. Going down for a look.'],
  ['Contact', 'Hydrophone log, submarine · 1943', '0214. Bell, bearing 270, very faint. 0215. Bell again. Captain says there is no such thing. 0216. We have all stopped talking.'],
  ['All quiet', 'Hydrophone log, last page', 'We cut the engines to hear it better. Nobody has asked to start them again. It is not a sad sound. I would like that to be known.'],
  ['Old listener', 'Tag on a rib bone, research vessel · 1968', 'Humpback, very old. Same animal photographed here in 1911, facing the same way. All of them face the same way. I took a bearing. It points at nothing on the chart.'],
  ['The boats', 'Carved on an anchor stock', 'We waited three nights where the Merrow went down. On the third her lamps came on beneath us, one after another. We cut the cables and rowed for home.'],
  ['A cable end', 'Brass tally on the chain', 'Tomas wanted to go back for her. We held him. God forgive us, we held him.'],
  ['Warm water', 'R. Okafor, diver · 1987', 'Everyone looks for the wreck and stops there. The bell came from the temple, and what woke it came from here. The water by the vents hums. Put your hand on the rock.'],
  ['First dive', 'R. Okafor, diver · 1987', 'Found the stone tail today. No one built it. I think it was left, the way you leave a light on for someone.'],
  ['In the kelp', 'R. Okafor, diver', 'The seals follow me until I turn towards the galleon. Then they stay behind and watch. Good manners, or good sense.'],
  ['Under the arch', 'R. Okafor, diver', 'Twenty-eight things were scattered when the Merrow broke her back. I have found eleven. Every one of them is warm.'],
  ['The canyon', 'R. Okafor, diver', 'I dreamed the bell again. In the dream I am not afraid of it. I am late.'],
  ['The grotto', 'R. Okafor, diver', 'If someone finds this: the four keepers are real. They sit in air, under the rock, behind doors that want thinking and not strength. Go in by the sinkholes. Clip on a line.'],
  ['High ground', 'R. Okafor, diver', 'The plateau is the only place out here where I can see the sun and still feel the bell. I come up here to remember which way is up.'],
  ['A letter, unsent', 'R. Okafor, diver', 'My air is good and my knees are not. I have left everything where I found it. It should be one person who carries it all home, all at once.'],
  ['The basin', 'R. Okafor, diver', 'It goes on down past my light. Things live there that have never seen a morning. They came up to look at me and were kind enough to leave.'],
  ['First keeper', 'On the plinth, Bell chamber', 'I keep the note. Without me it is only bronze.'],
  ['Second keeper', 'On the plinth, Mirror chamber', 'I keep the light, so that the lost can see who is calling.'],
  ['Third keeper', 'On the plinth, Column chamber', 'I keep the weight, so that what is raised may stay risen.'],
  ['Fourth keeper', 'On the plinth, Animal chamber', 'I keep the door. They have waited a long time, and they have been patient. Open it gently.'],
  ['The one who stayed', 'Tomas, ship\'s surgeon · 1705', 'We made this rock at dawn in the last boat. The others went on for home. I carried two of her things up the beach and told the men I would stay one night. Somebody should keep a light.'],
  ['Forty winters', 'Tomas, keeper of the light · 1744', 'Every night I lit it, and every night, far out, she answered. My hands are done now. There is oil below in the hut. If you have climbed this far, light it once for me, and watch the water.']];
const CHAPS = [['The Merrow', [0, 1, 2, 3, 4, 5, 6]], ['The shallows', [16, 17, 18, 19, 20]], ['Those who followed', [9, 10, 11, 12, 13, 14, 7, 8]], ['The far ends', [21, 22, 15, 23]], ['The keeper', [28, 29]], ['Under the rock', [24, 25, 26, 27]], ['Sightings', []]];
// a clue per place
const CLUES = {
  Galleon: 'Pages of the master\'s log are still aboard the galleon. Try her cabins at the stern, the gun deck and the hold.', 'Whale fluke': 'Someone left a page beside the great stone tail.', 'Kelp basin': 'Where the kelp stands tallest, a glint on the sand.',
  'Great arch': 'Swim under the Great arch and look down.', 'Sponge canyon': 'Between the walls of Sponge canyon.', 'Coral grotto': 'The grotto keeps a warning about what lies under the rock.', 'Temple ruins': 'The bell came from a temple. Look on its floor and at the foot of its columns.',
  'Fighter wreck': 'An aircraft came down looking at a ship with its lamps lit.', Submarine: 'A submarine stopped its engines to listen. Search the seabed along its hull.', 'Whale fall': 'An old listener lies on the bottom, facing the bell.', 'Anchor field': 'The boats cut their cables here and rowed for home.',
  'Lantern Mountain': 'One boat never went home. A mountain stands out of the water over the eastern plain: wade out on its west beach and take the path.', 'Hydrothermal vents': 'The water hums where it comes up hot, deep in the basin.', 'Reef plateau': 'High ground in the far south-west, bright enough to see the sun.', 'Deep basin': 'Down past the reach of daylight. Things live there.',
  'Bell chamber': 'The first keeper sits in air, under the rock, and wants to hear a tune.', 'Mirror chamber': 'The second keeper wants light, sent the right way round.', 'Column chamber': 'The third keeper weighs what you give it.', 'Animal chamber': 'The fourth keeper knows the animals by their order.' };
const BELL = [0, 0, 0], FIN = { t: -1, done: 0, st: 0, told: 0, y0: 0 }; let logCh = 0, logSel = -1, logWant = 0, cardT = 0, clueT = 0;
const cardEl = $g('en'), logEl = $g('lg');
function storyInit() { const p = bodyW(BODIES[0], 14.35, 4.4, 0); BELL[0] = p[0]; BELL[1] = p[1]; BELL[2] = p[2]; bGW = buf(PGD, BU.VERTEX); bEnc = buf(DPD, BU.VERTEX); skySet(SKY.h, SKY.s, 0); }
// the next page to look for: by chapter, the nearest one in it; -1 when all are in
function nextPage() { for (const [, L] of CHAPS) { let b = -1, m = 1e9; for (const i of L) if (!RELGOT[i]) { const d = hypot(RELP[i * 3] - F[CX], RELP[i * 3 + 2] - F[CZ]); if (d < m) { m = d; b = i; } } if (b >= 0) return b; } return -1; }
const COMP = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'];
function clue() {
  const i = trackI === QT && QP !== QBELL && QP !== QLAMP && qLeft(QP) ? qPage(QP) : nextPage(); if (i < 0) return FIN.done ? 'The log is closed. The sea is yours to wander.' : 'Every page is in. Go back to the galleon and ring the bell at her bow.';
  const x = RELP[i * 3] - qx(), z = RELP[i * 3 + 2] - qz(), d = hypot(x, z); return `${CLUES[RELICS[i].place]}${!VGE.on && RELICS[i].place === 'Anchor field' ? ' On the way there, follow the small lamps.' : ''} ${d < 40 ? 'You are close.' : `To the ${COMP[round(atan2(x, -z) / TAU * 8 + 8) % 8]}, ${d >= 950 ? (d / 1000).toFixed(1) + ' km' : round(d / 10) * 10 + ' m'}.`}`;
}
// the page itself, for a while, when its relic is picked up; also the lines of the ending
function card(h, s, t, secs) { cardEl.innerHTML = ''; for (const [tag, x] of [['b', h], ['i', s], ['p', t]]) if (x) { const e = document.createElement(tag); e.textContent = x; cardEl.append(e); } cardEl.className = 'on'; cardT = secs; hintEl.className = ''; }
function pageFound(i) { const L = LOG[i]; card(L[0], L[1], L[2], 7 + L[2].length * 0.045); clueT = cardT + 1.5; logCh = CHAPS.findIndex((c) => c[1].includes(i)); logSel = i; lgV = 0; }
const showClue = () => { hintEl.textContent = clue(); hintEl.className = 'on'; clueT = -9; };
// ---- the logbook page of the menu
function logDraw() {
  logEl.innerHTML = ''; const el = (t, x, c, to = logEl) => { const e = document.createElement(t); if (x) e.textContent = x; if (c) e.className = c; to.append(e); return e; }, again = (id) => { logDraw(); $g(id)?.focus(); };
  const top = el('p', '', 'lt lv'); ['Story', `Wildlife ${wildN()}/${WILD.length}`, `Achievements ${achN()}/${ACH.length}`].forEach((n, i) => { const b = el('button', n, i === lgV ? 'on' : '', top); b.id = 'lv' + i; b.onclick = () => { lgV = i; again(b.id); }; });
  if (lgV === 1) return wildDraw(el, again); if (lgV === 2) return achDraw(el); if (logCh > 5) logCh = 0;
  const tabs = el('p', '', 'lt'); CHAPS.slice(0, 6).forEach(([n, L], i) => { const got = L.filter((k) => RELGOT[k]).length, b = el('button', n, i === logCh ? 'on' : '', tabs); b.id = 'lt' + i; b.title = L.length ? `${got} of ${L.length} pages` : `${seenN} of ${ENC.length}`; b.onclick = () => { logCh = i; logSel = -1; again(b.id); }; });
  const L = CHAPS[logCh][1], S = !L.length, N = S ? ENC.map((_, i) => i) : L, has = (i) => S ? DP.seen[i] : RELGOT[i]; if (!has(logSel) || !N.includes(logSel)) logSel = N.find(has) ?? -1;
  const list = el('div', '', 'll'); for (const i of N) { const p = el('p', '', '', list); if (has(i)) { const b = el('button', S ? ENC[i].n : LOG[i][0], i === logSel ? 'on' : '', p); b.id = 'lp' + i; b.onclick = () => { logSel = i; again(b.id); }; } else el('span', S ? 'Not met yet' : `Missing · ${RELICS[i].place}`, '', p); }
  const t = el('div', '', 'le'); if (logSel >= 0) { if (S) el('p', ENC[logSel].t + '.', '', t); else { el('i', LOG[logSel][1], '', t); el('p', LOG[logSel][2], '', t); } } else el('p', S ? 'Rare animals rise out of the dark over the deepest ground, below 60 m. Be patient, and keep your torch on.' : 'No pages of this chapter yet.', '', t);
  const c = el('div', '', 'lc'); el('p', clue(), '', c); if (!(nRel === NREL && FIN.done)) { const b = el('button', 'Open quests', '', el('p', '', '', c)); b.id = 'lx'; b.onclick = () => { panel($('qb')); mark($('qb')); padFields()[0]?.focus(); }; }
}
// L in the water: the pause page with the logbook open. A captured mouse is let go first, which opens that page by itself
function logKey() { if (mapOn) mapKey(); logWant = 1; if (document.pointerLockElement) document.exitPointerLock(); else ui(true); }
// ---- the bell at the galleon's bow
const R_BELL = { reel: 1, label: 'Ring the bell', use() {
  if (FIN.t >= 0) return; sfx |= 4096; F[SHK] = max(F[SHK], 0.12); if (nRel === NREL && !FIN.done) { FIN.t = 0; FIN.st = 0; if (DP.k >= 0) deepGone(120); reelPrompt(null); return; }
  if (FIN.done) { sfx |= 8192; return; } if (cardT <= 0) card('', '', nRel ? `The note dies in the water. ${NREL - nRel} ${NREL - nRel === 1 ? 'page is' : 'pages are'} still missing.` : 'A dull note, and nothing answers. Something is missing.', 6); } };
const bellNear = () => { if (FIN.t >= 0) return null; const x = BELL[0] - F[CX], y = BELL[1] - F[CY], z = BELL[2] - F[CZ], d = x * x + y * y + z * z, c = cos(F[PIT]); return d < 9 && x * c * sin(F[YAW]) + y * sin(F[PIT]) - z * c * cos(F[YAW]) > 0.5 * sqrt(d) ? R_BELL : null; };
// ---- the ending: three strokes, night falls, twenty-eight lamps rise from the deck, the whales come, and it is morning
let LAMPQ = null; // where the lamps are lit
const FLINES = [[3, 'Once for the living.'], [9.5, 'Once for the drowned.'], [16, 'Once for the sea.'], [25, 'One after another, the lamps of the Merrow come on.'], [35, 'Twenty-eight of them. They have been waiting for someone to carry it all home.'], [46, 'Going up.']];
// their course: a straight line, a circle of WRA metres from angle WCO.a on through WCO.b radians, a straight line. WP3: x, -, z, yaw, roll
const WRA = 19, WVE = 4.2, WT0 = 34, WCO = { a: 0, b: 7, d: 1, bad: -1 }, WP3 = [0, 0, 0, 0, 0];
function whalePos(t) {
  const c = BODIES[0].c, q = (t - WT0) * WVE / WRA, u = clamp(q, 0, WCO.b), g = WCO.a + WCO.d * u, l = (q - u) * WRA, tx = -sin(g) * WCO.d, tz = cos(g) * WCO.d;
  WP3[0] = c[0] + cos(g) * WRA + tx * l; WP3[2] = c[2] + sin(g) * WRA + tz * l; WP3[3] = atan2(tx, -tz); WP3[4] = 0.3 * WCO.d * smooth(-9, 3, q * WRA) * (1 - smooth(-3, 9, (q - WCO.b) * WRA));
}
// the way in and out with the least rock on it
function whaleCourse() {
  const rock = (t) => { whalePos(t); const x = WP3[0], z = WP3[2]; return solidAt(x, -4.8, z) > -0.4 || solidAt(x, -6.4, z) > -0.4 || solidAt(x + 1.6, -4.8, z + 1.6) > -0.4 || solidAt(x - 1.6, -4.8, z - 1.6) > -0.4 ? 1 : 0; };
  let m = 1e9, A = 0, D = 1, B = 7; for (const d of [1, -1]) for (let k = 0; k < 40; k++) { WCO.a = k / 40 * TAU; WCO.d = d; WCO.b = 99; let n = 0; for (let t = WT0 - 17; t < WT0; t += 0.4) n += rock(t); if (n < m) { m = n; A = WCO.a; D = d; } }
  WCO.a = A; WCO.d = D; let w = 1e9; for (let b = 6.4; b < 10.2; b += 0.16) { WCO.b = b; const e = WT0 + b * WRA / WVE; let n = 0; for (let t = e; t < e + 17; t += 0.4) n += rock(t); if (n < w) { w = n; B = b; } } WCO.b = B; WCO.bad = m + w;
}
const finAt = (q) => FIN.a < q && FIN.t >= q; // passed second q in this step
function finTick(dt) {
  const S = FIN, at = finAt; S.a = S.t; const t = S.t += dt; if (!LAMPQ) LAMPQ = LOG.map((_, i) => bodyW(BODIES[0], -22 + 40 * i / 27, 5.2 + 2.5 * abs(i / 27 - 0.5), (i & 1 ? 1 : -1) * 2.6)); if (at(0.05)) { whaleCourse(); fairSky(); SKY.hold = 22; } if (at(6.5) || at(13)) { sfx |= 4096; F[SHK] = max(F[SHK], 0.1); } if (at(20) || at(29) || at(38) || at(47)) sfx |= 8192; if (at(22)) sfx |= 16384;
  for (const [q, x] of FLINES) if (at(q)) card('', '', x, q > 30 ? 7 : 5);
  // lamps: lit along the deck one by one, then climbing in a widening turn to the surface
  for (let i = 0; i < 28; i++) {
    const s = clamp((t - 20 - i * 0.45) / 1.5, 0, 1), r = max(t - 33 - i * 0.55, 0), q = LAMPQ[i], k = r * r * 0.055, h = min(k, 0.9 * r) , tw = i * 2.4 + r * 0.16, w = min(r * 0.32, 7), y = q[1] + h, f = s * clamp(-(y + 0.8) / 3, 0, 1);
    light(i, q[0] + sin(tw) * w + 0.12 * sin(t * 1.1 + i), min(y + 0.1 * sin(t * 1.7 + i * 2), -0.6), q[2] + cos(tw) * w, 1.5 * f, 0.95 * f, 0.42 * f, 0.085);
  }
  lights(28);
  // three whales, one behind the other: in from the open, around over the masts, and out again
  for (let i = 0; i < 3; i++) { const L = 11 - i * 1.5; whalePos(t - i * 4.6); encPut(i, 2, WP3[0], min(-4.4 + 0.5 * sin(t * 0.4 + i) - i * 0.2, -0.24 * L), WP3[2], t * 1.1 + i * 2, WP3[3], 0.05 * cos(t * 0.4 + i), WP3[4], L, 0.2 + i * 0.2, 1); }
  DP.n = 3; Q.writeBuffer(bEnc, 0, DPD, 0, 36);
  if (at(58)) SKY.hold = 6.9; if (at(66)) { S.done = 1; sfx |= 2; toast('The log is closed', `${foundN} of ${PLACES.length} places · ${seenN} of ${ENC.length} sightings · ${NREL} pages brought home`); toastT = 9; gameSave(); } if (at(76)) card('', 'R. Okafor would have liked this', 'The sea is yours now. Stay as long as you want.', 9);
  if (t > 98) { S.t = -1; DP.n = 0; DP.t = 120; lights(0); }
}
function storyTick(dt) {
  if (menu || benching) return; if (cardT > 0 && (cardT -= dt) <= 0) cardEl.className = '';
  // the clue after a page; also at the start of a dive, and when a long while has passed without a find
  if (clueT > 0) { if ((clueT -= dt) <= 0 && FIN.t < 0) { if (nRel === NREL && !FIN.done) toast('Every page is in', 'Go back to the galleon and ring the bell at her bow'); showClue(); } } else if (clueT < 0) { if (clueT < -1 && (clueT += dt) >= -1) { hintEl.className = ''; clueT = 0; FIN.told = 0; } } else if ((FIN.told += dt) > 240 && !FIN.done && !(toastT > 0)) showClue();
  if (FIN.t >= 0) finTick(dt); else deepTick(dt);
}
