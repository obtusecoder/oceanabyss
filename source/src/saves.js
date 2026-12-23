// ============================================================================
// saved dives: three of them, each with its own line, wildlife log and pictures. The first keeps the names used before there
// were three. A dive can be written to a file and read back, here or on another device. Starting over asks first.
// ============================================================================
const lsGet = (k) => { try { return localStorage[k] || ''; } catch { return ''; } }, lsDel = (k) => { try { localStorage.removeItem(k); } catch {} };
const SLOT = clamp(+lsGet('abyssSlot') | 0, 0, 2), SK = (k, s = SLOT) => (s ? k + (s + 1) : k), SPARTS = ['abyssDive', 'abyssLine', 'abyssPics'];
let diveT = 0, svAsk = -1, svMsg = '', svInto = 0; // diveT: seconds spent in this dive
const slotRead = (s) => { try { const d = JSON.parse(lsGet(SK('abyssDive', s)) || 'null'); return d && d.v === 1 ? d : null; } catch { return null; } };
const slotFree = () => [0, 1, 2].find((s) => s !== SLOT && !slotRead(s)) ?? -1, slotErase = (s) => { for (const k of SPARTS) lsDel(SK(k, s)); };
const hoursOf = (t) => (t < 3600 ? `${round(t / 60)} min` : `${floor(t / 3600)} h ${round(t % 3600 / 60)} min`), some = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
const slotText = (d) => (d ? `${some((d.f || []).length, 'place')}, ${some((d.r || []).length, 'relic')}${d.pt > 59 ? `, ${hoursOf(d.pt)}` : ''}${d.d ? ` · ${new Date(d.d).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })}` : ''}` : 'Empty');
function slotGo(s) { saveOff = true; keep('abyssSlot', s); location.reload(); }
const mkEl = (t, x, c, to) => { const e = document.createElement(t); if (x) e.textContent = x; if (c) e.className = c; to.append(e); return e; };
const mkBtn = (x, to, f, id) => { const b = mkEl('button', x, '', to); b.onclick = f; if (id) b.id = id; return b; };
function savesDraw(at) {
  const E = $g('sv'); E.innerHTML = ''; for (let s = 0; s < 3; s++) {
    const d = slotRead(s), r = mkEl('div', '', 'sr' + (s === SLOT ? ' on' : ''), E), h = mkEl('p', '', '', r); mkEl('b', `Dive ${s + 1}`, '', h); mkEl('span', slotText(d) + (s === SLOT ? ' · open now' : ''), '', h); const p = mkEl('p', '', 'qb', r);
    if (svAsk === s) { mkBtn('Keep it', p, () => { svAsk = -1; savesDraw('se' + s); }, 'sk' + s); mkBtn(`Erase dive ${s + 1} for good`, p, () => { slotErase(s); svAsk = -1; if (s === SLOT) { saveOff = true; location.reload(); } else savesDraw('sg' + s); }, 'sy' + s); continue; }
    if (s !== SLOT) mkBtn(d ? 'Open' : 'Start here', p, () => slotGo(s), 'sg' + s); if (d) { mkBtn('Save to a file', p, () => saveOut(s), 'so' + s); mkBtn('Erase', p, () => { svAsk = s; savesDraw('sk' + s); }, 'se' + s); } else mkBtn('Load from a file', p, () => { svInto = s; $g('fi').click(); }, 'sl' + s);
  }
  mkEl('p', svMsg || 'Dives are kept in this browser. Save one to a file to back it up, or to carry it to another device.', 'qi', E); svMsg = ''; if (at) $g(at)?.focus();
}
// New dive: what it would cost, and a way that costs nothing
function newDraw() {
  const E = $g('nd'), f = slotFree(); E.innerHTML = ''; mkEl('p', `Dive ${SLOT + 1} has ${some(foundN, 'place')} and ${some(nRel, 'relic')}.`, 'nh', E); mkEl('p', f >= 0 ? 'You can keep it and begin another beside it, or erase it and start again. Erasing cannot be undone.' : 'All three dives are in use. Starting again erases this one, and that cannot be undone.', 'qi', E);
  if (f >= 0) mkBtn(`Keep it, and begin dive ${f + 1}`, mkEl('p', '', '', E), () => slotGo(f), 'nk'); mkBtn('Go back', mkEl('p', '', '', E), () => { panel(null); $g('nw').focus(); }, 'nb'); mkBtn(`Erase dive ${SLOT + 1} and start again`, mkEl('p', '', '', E), () => { saveOff = true; slotErase(SLOT); location.reload(); }, 'ne');
}
// ---- files
const saveFile = (s) => { const J = (k) => { try { return JSON.parse(lsGet(SK(k, s)) || 'null'); } catch { return null; } }; return JSON.stringify({ game: 'Ocean Abyss', v: 1, dive: J('abyssDive'), line: J('abyssLine'), pics: J('abyssPics'), stat: STAT }); };
async function saveOut(s) {
  const t = new Date(), n = (x) => `${x}`.padStart(2, '0'), name = `ocean-abyss-dive-${s + 1}-${t.getFullYear()}-${n(t.getMonth() + 1)}-${n(t.getDate())}.json`, B = new Blob([saveFile(s)], { type: 'application/json' }), f = new File([B], name, { type: 'application/json' });
  if (mob && navigator.canShare?.({ files: [f] })) try { await navigator.share({ files: [f] }); return; } catch (e) { if (e.name === 'AbortError') return; }
  const a = document.createElement('a'), u = URL.createObjectURL(B); a.href = u; a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(u), 6e4); svMsg = 'Saved to your downloads.'; savesDraw('so' + s);
}
// only what a dive can hold is taken from a file, piece by piece; null if it is not a dive at all
function saveClean(o) {
  const D = o?.dive, num = (a, n) => (Array.isArray(a) ? a.filter(Number.isFinite).slice(0, n) : []), str = (a) => (Array.isArray(a) ? a.filter((x) => typeof x === 'string' && x.length < 60).slice(0, 99) : []), st = (x) => (typeof x === 'string' && x.length < 60 ? x : ''), nn = (x) => (Number.isFinite(x) && x > 0 ? x : 0);
  if (o?.game !== 'Ocean Abyss' || D?.v !== 1 || num(D.p, 5).length !== 5) return null; const pics = {}; for (const w of WILD) { const u = o.pics?.[w[0]]; if (typeof u === 'string' && u.length < 9e4 && /^data:image\/jpeg;base64,[\w+/=]+$/.test(u)) pics[w[0]] = u; }
  const L = o.line, line = L && Number.isInteger(L.e) && Array.isArray(L.p) && L.p.length < 6e4 && L.p.every(Number.isFinite) ? { e: L.e, far: nn(L.far), p: L.p } : null;
  return { dive: { v: 1, p: num(D.p, 5), f: [...new Set(str(D.f))].filter((x) => PLACES.some((p) => p[0] === x)), r: [...new Set(num(D.r, 99))].filter((i) => Number.isInteger(i) && i >= 0 && i < NREL), z: num(D.z, 4), t: st(D.t), w: num(D.w, 2).length === 2 ? num(D.w, 2) : 0, h: nn(D.h), s: num(D.s, 5), e: D.e ? 1 : 0, q: st(D.q), k: D.k ? 1 : 0, l: D.l ? 1 : 0, a: str(D.a), pt: nn(D.pt), d: nn(D.d) }, line, pics };
}
$g('fi').onchange = async (e) => {
  const f = e.target.files[0], s = svInto; e.target.value = ''; if (!f) return; let o = null, j = null; try { if (f.size < 4e6) { j = JSON.parse(await f.text()); o = saveClean(j); } } catch {}
  if (!o) { svMsg = 'That file is not an Ocean Abyss dive.'; savesDraw('sl' + s); return; } if (slotRead(s)) return savesDraw();
  try { localStorage.setItem(SK('abyssDive', s), JSON.stringify(o.dive)); if (o.line) localStorage.setItem(SK('abyssLine', s), JSON.stringify(o.line)); localStorage.setItem(SK('abyssPics', s), JSON.stringify(o.pics)); } catch { slotErase(s); svMsg = 'This browser has no room left for another dive.'; savesDraw('sl' + s); return; }
  statMerge(j.stat); statSave(); if (s === SLOT) { saveOff = true; location.reload(); return; } svMsg = `Loaded into dive ${s + 1}.`; savesDraw('sg' + s);
};
