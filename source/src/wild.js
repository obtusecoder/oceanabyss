// ============================================================================
// the wildlife log and the achievements. An animal is entered by photographing it (photo.js), with the picture cut out around
// it; the rare ones of the deep also by meeting them. Achievements and records belong to the player, not to one dive.
// ============================================================================
// id, name, where to look, what is written once it is in
const WILD = [
  ['shark', 'Reef shark', 'Around the wrecks and ruins, a few metres off the bottom', 'It has to keep swimming to breathe, and up close it can feel the faint electricity of your heartbeat.'],
  ['dolphin', 'Dolphin', 'Near the surface in open water. Take the scooter and they come', 'They sleep with half a brain at a time, so the other half can remember to go up for air.'],
  ['whale', 'Humpback whale', 'Mid-water in the open ocean, on circles hundreds of metres wide', 'Only the males sing. Every whale in one ocean sings the same song, and it changes a little each year.'],
  ['turtle', 'Sea turtle', 'Over the reef plateau, and among the kelp and ruins', 'A female comes back to the beach she hatched on to lay her own eggs, decades later, steering by the Earth\'s magnetic field.'],
  ['ray', 'Eagle ray', 'In loose groups around the wrecks and ruins', 'It digs shellfish out of the sand with its snout and cracks them between flat plates of teeth.'],
  ['manta', 'Manta ray', 'Over the garden and out in the open. Your torch draws them in at night', 'It eats plankton. The biggest brain of any fish, and it may even know itself in a mirror.'],
  ['seal', 'Seal', 'Over the shallower ground, in small groups', 'Its whiskers can follow the wake of a fish that swam by half a minute ago.'],
  ['squid', 'Reef squid', 'In hovering schools above the shallows', 'Three hearts, blue blood, and skin that talks: it can show one pattern to the left and another to the right.'],
  ['jelly', 'Jellyfish', 'In blooms, drifting in open water', 'No brain, no heart, no bones. It has been doing this for five hundred million years.'],
  ['fish', 'Reef fish', 'In schools over the reef, the canyons and the wrecks', 'No one leads. Each fish watches its nearest neighbours, and the turn runs through the school like a wave.'],
  ['octo', 'Octopus', 'By its den among rocks. It wears their colours, so look for the eye', 'Two thirds of its nerves are in its arms. Each one tastes what it touches and half makes up its own mind.'],
  ['moray', 'Moray eel', 'In a hole between rocks, with only the head out', 'The open mouth is no threat, it is breathing. A second pair of jaws sits further back in the throat.'],
  ['crab', 'Crab', 'On the sand around rocky dens. Get down low', 'It outgrows its shell, climbs out of it backwards, and hides for days until the new one is hard.'],
  ['blind', 'Blind cave fish', 'In the passages under the seabed', 'Generations of dark took its eyes. It feels the walls by the way its own bow wave comes back.'],
  ['orca', 'Orca', 'In pods of four or five, over deep open water', 'Not a whale but the largest dolphin. Each family has its own dialect, and grandmothers lead the hunt.'],
  ['wshark', 'Whale shark', 'High up in open water, always on its way somewhere', 'The largest fish alive, and it eats almost nothing you could see. Its spots are as good as a fingerprint.'],
  ['hammer', 'Great hammerhead', 'Low over the sand in the open, its head swinging from side to side', 'The head is a detector. It feels the heartbeat of a ray buried in the sand, and pins it down with one side of the hammer.'],
  ['sting', 'Stingray', 'Under the sand near the wrecks and ruins. Look for two eyes', 'Its eyes are on top and its mouth is underneath, so it never sees what it is eating.'],
  ['grouper', 'Giant grouper', 'In the hold of the galleon', 'It feeds by opening its mouth so fast that the water rushes in and takes the prey with it.'],
  ['eel', 'Garden eel', 'In fields on open sand. Come slowly, or they are gone', 'It hardly ever leaves its burrow. Even courting pairs only lean across to each other.'],
  ['clown', 'Clownfish', 'Among the tentacles of an anemone, on the reef and in the garden', 'The largest in the anemone is the mother. If she dies, the father becomes female and takes her place.'],
  ['shore', 'Shore crab', 'On the beach of Lantern Mountain', 'It carries a little sea water in its gills and breathes from that, so it can stay ashore for hours.'],
  ['r0', 'Giant squid', 'Over the deepest ground, below 60 m', 'Eyes as large as dinner plates, the better to see a whale coming. No one filmed one alive in the deep until 2012.'],
  ['r1', 'Sperm whale', 'Over the deepest ground, below 60 m', 'The loudest animal there is. It hunts by sound, a kilometre down, on a single breath that lasts an hour.'],
  ['r2', 'Oarfish', 'Over the deepest ground, below 60 m', 'The longest bony fish in the sea. Most of the old stories about sea serpents are probably about this one.'],
  ['r3', 'Anglerfish', 'Over the deepest ground, below 60 m. Look for a small light', 'The light is alive: bacteria, glowing in the tip of a fin ray. Everything curious swims towards it.'],
  ['r4', 'String of lights', 'Over the deepest ground, below 60 m', 'A siphonophore. Thousands of small bodies that hatched from one egg and share one stomach. Some grow longer than a whale.']];
const WGOT = new Set(), WIX = new Map(WILD.map((w, i) => [w[0], i])); let WPIC = {}, lgV = 0, lgW = 0;
const WR0 = WIX.get('r0'), wildHas = (i) => WGOT.has(WILD[i][0]) || (i >= WR0 && !!DP.seen[i - WR0]), wildN = () => WILD.reduce((n, _, i) => n + (wildHas(i) ? 1 : 0), 0);
function wildLoad(s) { for (const id of Array.isArray(s?.a) ? s.a : []) if (WIX.has(id)) WGOT.add(id); try { const p = JSON.parse(lsGet(SK('abyssPics')) || 'null'); if (p && typeof p === 'object') for (const w of WILD) if (/^data:image\/jpeg;base64,/.test(p[w[0]])) WPIC[w[0]] = p[w[0]]; } catch {} }
// ---- what the camera sees: per kind the largest one in the frame, near enough and with no rock in between: id, x, y, size
const WSEE = new Map();
const WP2 = [0, 0, 0]; // where a point is on the screen, and how far ahead; false if out of the frame or behind rock (r: how much of the end of the way is the animal itself)
function wildAt(x, y, z, r, far) {
  const w = UB[3] * x + UB[7] * y + UB[11] * z + UB[15]; if (w < 0.25 || w > far) return false; const X = (UB[0] * x + UB[4] * y + UB[8] * z + UB[12]) / w, Y = (UB[1] * x + UB[5] * y + UB[9] * z + UB[13]) / w; if (abs(X) > 0.88 || abs(Y) > 0.88) return false;
  WP2[0] = X; WP2[1] = Y; WP2[2] = w; const a = x - F[CX], b = y - F[CY], c = z - F[CZ], d = hypot(a, b, c), n = d - r; for (let t = 0.5; t < n; t += 0.5) if (solidAt(F[CX] + a * t / d, F[CY] + b * t / d, F[CZ] + c * t / d) > 0.35) return false; return true;
}
function wildPut(id, x, y, z, len) { const w = UB[3] * x + UB[7] * y + UB[11] * z + UB[15], s = len / (2 * w * F[FOV]); if (w > 0 && s >= 0.05 && s > (WSEE.get(id)?.s ?? 0) && wildAt(x, y, z, len * 0.45 + 0.3, 45)) WSEE.set(id, { id, x: WP2[0], y: WP2[1], s }); }
// a school of small fish: each is scattered by the shader, so what counts is how many of one spread like it are in view
function wildSchool(s) {
  const f = Wd.fish, t = F[TIME]; let n = 0, X = 0, Y = 0; for (let k = 0; k < s[6]; k++) {
    const o = (s[5] + k) * 8, R = f[o + 3], j = (q) => ihash(k, q, 5) - 0.5, a = t * f[o + 5] + f[o + 7] * 6.3 + j(1) * 26 / R, x = f[o] + R * cos(a) + j(2) * 4, z = f[o + 2] + R * 0.6 * sin(a) + j(3) * 4; if (hypot(x - F[CX], z - F[CZ]) > 14) continue;
    let y = f[o + 1] + 2.2 * sin(3 * a + f[o + 7] * 17) + j(4) * 3; if (max(abs(x), abs(z)) > 187) y = min(max(y, max(hAt(x, z), hAt(x + 7, z) - 1, hAt(x - 7, z) - 1, hAt(x, z + 7) - 1, hAt(x, z - 7) - 1) + 3), -1.6); if (wildAt(x, y, z, 0.3, 14)) { n++; X += WP2[0]; Y += WP2[1]; }
  }
  if (n > 5) WSEE.set('fish', { id: 'fish', x: X / n, y: Y / n, s: 0.6 });
}
const WANI = ['shark', 'dolphin', 'whale', 'turtle', 'manta', 'seal', 'squid'], WEXI = ['sting', 'grouper', 'eel', 'clown', '', 'shore'], WCRI = ['octo', 'moray', 'crab', 'blind']; WANI[15] = 'orca'; WANI[16] = 'wshark'; WANI[17] = 'hammer';
function wildSee() {
  WSEE.clear(); const x = F[CX], z = F[CZ]; hardNear(x, F[CY], z); if (F[CVK] < 0.985) {
    for (const a of ANIM) if (a.near && abs(a.x - x) < 50 && abs(a.z - z) < 50) wildPut(a.k === 4 && a.len < 2.6 ? 'ray' : WANI[a.k], a.x, a.y, a.z, a.len);
    for (let i = 0; i < JEL.length; i += 8) if (abs(JEL[i] - x) < 40 && abs(JEL[i + 2] - z) < 40) { const q = JEL[i + 4] * 100, t = F[TIME]; wildPut('jelly', JEL[i] + sin(t * 0.07 + q) * 3, JEL[i + 1] + sin(t * 0.11 + q * 1.3) * 1.5, JEL[i + 2] + cos(t * 0.06 + q * 0.7) * 3, JEL[i + 3] * 1.5); };
for (const s of Wd.schools) if (abs(s[0] - x) < s[3] + 30 && abs(s[2] - z) < s[3] + 30) wildSchool(s);
  }
  for (let i = 0; i < 4; i++) for (let k = 0, D = CR_.D; k < CR_.n[i]; k++) { const o = (CR_.off[i] + k) * 12; if (abs(D[o] - x) < 30 && abs(D[o + 2] - z) < 30) wildPut(WCRI[i], D[o], D[o + 1], D[o + 2], D[o + 7]); }
  for (let i = 0, n = 0; i < 6; i++) if (WEXI[i]) for (let k = 0, D = EX.D; k < EX.n[i]; k++) { const o = (EX.off[i] + k) * 12, l = D[o + 7]; if (abs(D[o] - x) > 30 || abs(D[o + 2] - z) > 30) continue; // eels: a few of them up, not one
    if (i !== 2) wildPut(WEXI[i], D[o], D[o + 1], D[o + 2], l); else if (D[o + 10] > 0.5 && wildAt(D[o], D[o + 1] + l * 0.4, D[o + 2], 0.25, 9) && ++n > 7) WSEE.set('eel', { id: 'eel', x: WP2[0], y: WP2[1], s: 0.5 }); }
  if (DP.k >= 0) wildPut('r' + DP.k, DP.x, DP.y, DP.z, ENC[DP.k].len); return WSEE;
}
// the picture (a PNG) goes into the log for everything in it, cut out around each; returns the names that are new
async function wildLog(B, L) {
  if (!L.length) return []; const m = await createImageBitmap(B), c = document.createElement('canvas'), W = m.width, H = m.height, neu = []; c.width = 320; c.height = 180; const x = c.getContext('2d');
  for (const q of L) { const w = min(max(q.s * H * 1.7, W * 0.3), W, H * 16 / 9), h = w * 9 / 16; x.drawImage(m, clamp((q.x + 1) / 2 * W - w / 2, 0, W - w), clamp((1 - q.y) / 2 * H - h / 2, 0, H - h), w, h, 0, 0, 320, 180); WPIC[q.id] = c.toDataURL('image/jpeg', 0.78); if (!WGOT.has(q.id)) { WGOT.add(q.id); neu.push(WILD[WIX.get(q.id)][1]); } }
  m.close(); keep(SK('abyssPics'), JSON.stringify(WPIC)); const s = slotRead(SLOT); if (s) { s.a = [...WGOT]; keep(SK('abyssDive'), JSON.stringify(s)); } return neu; // (gameSave waits while the camera is away from the diver)
}
// ---- achievements
const STAT = { a: {}, leap: 0, dive: 0, deep: 0, km: 0 }, AQ = [];
let acT = 0, acRace = 0, acNight = 0, acLine = false;
const ACH = [
  ['first', 'First page', 'Recover a relic', () => nRel > 0], ['half', 'Half the story', 'Recover 15 relics', () => nRel > 14], ['pages', 'Every page', 'Recover all 30 relics', () => nRel === NREL], ['bell', 'The log is closed', 'Ring the bell when every page is in', () => FIN.done],
  ['ten', 'Getting about', 'Find 10 places', () => foundN > 9], ['chart', 'Cartographer', 'Find every place on the map', () => foundN === PLACES.length], ['great', 'Great halls', 'Find all seven great caverns', () => GREAT.every((g) => FOUND[PLACES.findIndex((p) => p[0] === g.name)])], ['line', 'There and back', 'Follow your line back out of a cave', () => acLine],
  ['keeper', 'A guest of the keeper', 'Solve a chamber', () => PZ.open.some((o) => o >= 1)], ['four', 'All four keepers', 'Solve every chamber', () => PZ.open.every((o) => o >= 1)], ['lamp', 'Lamplighter', 'Light the lamp on the mountain', () => LT.on], ['plank', 'High diver', 'Dive 15 m into the sea', () => STAT.dive >= 15],
  ['leap5', 'Flying fish', 'Leap 5 m out of the water', () => STAT.leap >= 5], ['leap10', 'Clear of the masts', 'Leap 10 m out of the water', () => STAT.leap >= 10], ['deep1', 'Past the light', 'Go down to 100 m', () => STAT.deep >= 100], ['deep2', 'The bottom of everything', 'Go down to 200 m. Only the caves are that deep', () => STAT.deep >= 200],
  ['race', 'One of the pod', 'Ride with dolphins beside you for 10 seconds', () => acRace > 10], ['night', 'Night dive', 'Spend 3 minutes under water at night', () => acNight > 180], ['storm', 'Weather permitting', 'Put your head out of the water in a storm', () => SKY.s > 0.94 && F[CY] > 0 && !LAND.zone], ['rare', 'Five from the deep', 'Meet all five rare animals', () => seenN === ENC.length],
  ['pic1', 'Naturalist', 'Photograph an animal for the logbook', () => WGOT.size > 0], ['picall', 'Every living thing', `Photograph all ${WILD.length} animals`, () => WGOT.size === WILD.length], ['km10', 'The long way round', 'Swim 10 km', () => STAT.km >= 10], ['km42', 'Marathon', 'Swim 42 km', () => STAT.km >= 42.2]];
const achN = () => ACH.reduce((n, a) => n + (STAT.a[a[0]] ? 1 : 0), 0), statSave = () => keep('abyssStat', JSON.stringify({ ...STAT, km: +STAT.km.toFixed(3), leap: +STAT.leap.toFixed(1), dive: +STAT.dive.toFixed(1), deep: +STAT.deep.toFixed(1) }));
function statMerge(o) { if (!o || typeof o !== 'object') return; for (const k of ['leap', 'dive', 'deep', 'km']) if (Number.isFinite(o[k])) STAT[k] = max(STAT[k], o[k]); for (const a of ACH) if (Number.isFinite(o.a?.[a[0]])) STAT.a[a[0]] ||= o.a[a[0]]; }
function achCheck(quiet) { let n = 0; for (const a of ACH) if (!STAT.a[a[0]] && a[3]()) { STAT.a[a[0]] = Date.now(); n++; if (!quiet) AQ.push(a); } if (n) statSave(); }
function statLoad() { try { statMerge(JSON.parse(lsGet('abyssStat') || 'null')); } catch {} AR.best = STAT.leap; achCheck(true); }
function achTick(dt) {
  diveT += dt; const v = hypot(F[VX], F[VY], F[VZ]); if (!F[AIR]) STAT.km += v * dt / 1000; if (-F[CY] > STAT.deep) STAT.deep = -F[CY];
  if (AQ.length && toastT <= 0 && cardT <= 0 && !F[AIR]) { const a = AQ.shift(); sfx |= 2; toast(a[1], `Achievement · ${a[2]}`); }
  if (SKY.day < 0.15 && F[SUB] >= 1) acNight += dt; if ((acT += dt) < 0.5) return; let r = 0; if (v > 6 && F[SUB] >= 1) for (const a of ANIM) if (a.k === 1 && a.near && a.d < 14) r = 1; acRace = r ? acRace + acT : 0; acT = 0; achCheck(false);
}
// ---- the logbook's pages for both
function wildDraw(el, again) {
  const list = el('div', '', 'll'); WILD.forEach((w, i) => { const h = wildHas(i), b = el('button', h ? w[1] : `? ${w[1]}`, (i === lgW ? 'on' : '') + (h ? '' : ' no'), el('p', '', '', list)); b.id = 'lw' + i; b.onclick = () => { lgW = i; again(b.id); }; });
  const w = WILD[lgW], t = el('div', '', 'le wl'); if (WPIC[w[0]]) { const m = el('img', '', '', t); m.src = WPIC[w[0]]; m.alt = w[1]; } const d = el('div', '', '', t); el('i', wildHas(lgW) ? w[1] : `${w[1]} · not in the log yet`, '', d); el('p', wildHas(lgW) ? w[3] : `${w[2]}.`, '', d);
  el('p', wildN() === WILD.length && WGOT.size === WILD.length ? 'Every animal in this ocean is in your log.' : `Photograph an animal in photo mode to add it, with your picture.${touchOn || padOn ? '' : ` Press ${kName('photo')} in the water.`}`, 'qi');
}
function achDraw(el) {
  const g = el('div', '', 'ac'); for (const a of ACH) { const h = STAT.a[a[0]], p = el('p', '', h ? 'ok' : '', g); el('b', (h ? '✓ ' : '') + a[1], '', p); el('span', a[2], '', p); }
  el('p', `Highest leap ${STAT.leap.toFixed(1)} m · highest dive ${round(STAT.dive)} m · deepest ${round(STAT.deep)} m · ${STAT.km.toFixed(1)} km swum`, 'qi');
}
