// ============================================================================
// photo mode (P): the dive stops and the camera leaves the diver, up to PHR metres. Its own hour, storm, lens, brightness,
// colour and focus blur; saves a PNG as large as the window, or 4K. The diver's whole state is kept aside and put back at
// the end, and nothing here runs or takes memory while the mode is off.
// ============================================================================
const PH = { on: false, F: null, move: false, big: false, busy: false, drag: false, torch: true, pix: 0, det: 1, h: 0, s: 0, ex: 1, sat: 1, blur: 0, lens: 0, roll: 0, w: 0, hh: 0, view: null, src: null, dp: null, tex: null, bg: null, pass: null, pipe: null, ub: null, msgT: 0, mw: 3840, seeT: 0, see: '' }, PHR = 40, PHU = new Float32Array(8);
const phEl = $g('ph'), phMsg = $g('pq'), PHMM = (v) => 12 * pow(8, v), phHtml = document.documentElement.classList; // lens: 12 to 96 mm
const PHS = { h: (v) => { const m = round(v * 60) % 1440; return `${floor(m / 60)}:${`${m % 60}`.padStart(2, "0")}`; }, s: (v) => `${round(v * 100)}`, lens: (v) => `${round(PHMM(v))} mm`, roll: (v) => `${round(v)}°`, ex: (v) => `${round(v * 100)}`, sat: (v) => `${round(v * 100)}`, blur: (v) => `${round(v * 100)}` };
function photoSet(k, v) { const e = $g('ph-' + k); PH[k] = clamp(+v, +e.min, +e.max); e.value = PH[k]; fill(e, PHS[k](PH[k])); }
for (const k in PHS) $g('ph-' + k).oninput = (e) => photoSet(k, e.target.value);
function photoBtns() { $g('ph-mv').textContent = PH.move ? 'Moving' : 'Frozen'; $g('ph-tr').textContent = torchOn ? 'On' : 'Off'; $g('ph-sz').textContent = PH.big ? '4K' : 'Screen'; }
const photoReset = () => { photoSet('h', SKY.h); photoSet('s', SKY.s); photoSet('lens', Math.log(12 / (0.6 * fovK) / 12) / Math.log(8)); photoSet('roll', 0); photoSet('ex', 1); photoSet('sat', 1); photoSet('blur', 0); };
function photoSay(t, s = 3) { phMsg.textContent = t; phMsg.className = t ? 'on' : ''; clearTimeout(PH.msgT); if (t && s) PH.msgT = setTimeout(() => { phMsg.className = ''; }, s * 1e3); }
const photoPanel = (show) => { phHtml.toggle('phx', !show); if (!show) document.activeElement.blur(); };
function photoHint() { $g('ph-t').textContent = say2('{move}, {down} and {up} to move, {run} for faster. Drag to look, wheel for the lens. Enter saves, {stats} hides this.', 'Sticks to move and look, {RB} and {LB} up and down, {RT} and {LT} for the lens. {X} saves, {Y} hides this.', 'Left thumb to move, right thumb to look.'); }
function photoStart() {
  if (PH.on || menu || benching || front) return; if (mapOn) mapKey(); if (!CAP) gameSave();
  PH.on = true; PH.F = F.slice(); PH.torch = torchOn; PH.pix = pix; PH.det = det; PH.move = false; release(); mdx = mdy = lkx = lky = l2x = l2y = 0; F[VX] = F[VY] = F[VZ] = F[SPD] = F[FEX] = F[FEY] = F[SHK] = F[BST] = 0;
  PH.seeT = 0; PH.see = '-'; photoReset(); photoBtns(); photoHint(); phHtml.add('ph'); photoPanel(true); phEl.hidden = false; wantLock = false; if (document.pointerLockElement) document.exitPointerLock(); sfx |= 16;
}
const PHKEEP = () => [TIME, LAST, HUDT, GPU, S2X, S2Z, TD, TOR]; // what goes on from where it is
function photoEnd(back) {
  if (!PH.on) return; PH.on = PH.drag = false; const K = PHKEEP().map((i) => [i, F[i]]); F.set(PH.F); for (const [i, v] of K) F[i] = v;
  torchOn = PH.torch; hitV = 0; mdx = mdy = lkx = lky = l2x = l2y = 0; cmpYaw = 1e9; release(); phEl.hidden = true; phHtml.remove('ph', 'phx'); photoSay(''); document.activeElement.blur();
  if (!PH.busy) { pix = PH.pix; det = PH.det; resize(); } photoFree(); if (back) { wantLock = true; if (!mob && !touchOn && !padOn) capture(); }
}
const photoKey = () => (PH.on ? photoEnd(true) : photoStart());
// the animals in the frame, by name; one that is not in the wildlife log yet has a dot
function photoSee() { const L = [...wildSee().keys()], s = L.map((id) => WILD[WIX.get(id)][1] + (WGOT.has(id) ? '' : ' •')).join(', '); if (s === PH.see) return; PH.see = s; $g('ph-in').textContent = s ? `In the frame: ${s}` : 'No animal in the frame'; $g('ph-lg').hidden = !s; }
async function photoNote(B, L, s) { const n = await wildLog(B, L); PH.see = '-'; photoSee(); photoSay(n.length ? `${s}New in your logbook: ${n.join(', ')}` : s || 'The logbook has the new picture', n.length ? 5 : 3); }
// into the logbook without saving a file
async function photoLog() { if (!PH.on || PH.busy) return; const L = [...wildSee().values()], big = PH.big; if (!L.length) return; PH.busy = true; PH.big = false; sfx |= 16; photoSay('Saving…', 0); try { await photoNote(await photoShoot(), L, ''); } catch (e) { console.error(e); photoSay('The picture could not be saved', 5); } finally { PH.busy = false; PH.big = big; } }
// ---- the camera: glides, never into rock, and never half in and half out of the water
function photoMove(dt) {
  const mf = kf - kb + pmf + tmf, mr = kr - kl + pmr + tmr, mu = ku - kd + pmu + tmu, sp = ks || pbst ? 10 : 3, k = 1 - exp(-dt * 7), D = PH.F, px = F[CX], py = F[CY], pz = F[CZ], cp = cos(F[PIT]), sy = sin(F[YAW]), cy = cos(F[YAW]);
  F[VX] += ((sy * cp * mf + cy * mr) * sp - F[VX]) * k; F[VY] += ((sin(F[PIT]) * mf + mu) * sp - F[VY]) * k; F[VZ] += ((-cy * cp * mf + sy * mr) * sp - F[VZ]) * k;
  F[MX] = F[VX] * dt; F[MY] = F[VY] * dt; F[MZ] = F[VZ] * dt; hitV = 0;
  if (abs(F[MX]) + abs(F[MY]) + abs(F[MZ]) > 1e-5) {
    hardNear(px, py, pz); collide(); hitV = 0; let y = F[CY]; if (F[CVK] < 0.5 && y > -0.9 && y < 0.8 && !LAND.zone) y = F[VY] > 0.05 || (F[VY] > -0.05 && py > 0) ? 0.8 : -0.9;
    let x = clamp(F[CX], -2500, 2500), z = clamp(F[CZ], -2500, 2500); y = max(y, -262); const dx = x - D[CX], dy = y - D[CY], dz = z - D[CZ], r = hypot(dx, dy, dz);
    if (r > PHR) { x = D[CX] + dx * PHR / r; y = D[CY] + dy * PHR / r; z = D[CZ] + dz * PHR / r; } F[CX] = x; F[CY] = y; F[CZ] = z;
    if ((r > PHR || y !== py + F[MY]) && solidAt(x, y, z) > 0) { F[CX] = px; F[CY] = py; F[CZ] = pz; F[VX] = F[VY] = F[VZ] = 0; }
  }
  F[ROL] = PH.roll * PI / 180; F[FOV] = 12 / PHMM(PH.lens); F[SPD] = F[FEX] = F[FEY] = 0;
  if (F[CY] > 0) UB[81] = 1; UB[126] = 9; UB[127] = 0; // no drops on this lens
}
// the hour and the storm of the picture; with "Moving", the animals go on with their day around the diver
const PHP = new Float64Array(6);
function photoTick(dt) {
  if ((PH.seeT -= dt) <= 0) { PH.seeT = 0.4; photoSee(); }
  skySet(PH.h >= 24 ? 0 : PH.h, PH.s, 0, abs(PH.s - SKY.s) > 0.03); if (!PH.move) return; const D = PH.F; for (let i = 0; i < 3; i++) { PHP[i] = F[CX + i]; PHP[i + 3] = F[VX + i]; F[CX + i] = D[CX + i]; F[VX + i] = 0; }
  fauna(dt); critters(dt); more(dt); for (let i = 0; i < 3; i++) { F[CX + i] = PHP[i]; F[VX + i] = PHP[i + 3]; }
}
// ---- focus and colour, a pass of their own after the finished picture. The middle of the frame is sharp
const W_PHOTO = () => W_FS + /*wgsl*/`
@group(0) @binding(0) var t: texture_2d<f32>;
@group(0) @binding(1) var s: sampler;
@group(0) @binding(2) var tDp: texture_depth${AA > 1 ? '_multisampled' : ''}_2d;
@group(0) @binding(3) var<uniform> u: vec4f; // blur in heights of the picture, colour, near plane
fn away(uv: vec2f) -> f32 { let sz = vec2f(textureDimensions(tDp)); return u.z / max(textureLoad(tDp, vec2i(clamp(uv * sz, vec2f(0.), sz - 1.)), 0), 2e-4 * u.z); }
fn coc(z: f32, f: f32) -> f32 { return min(abs(1. / f - 1. / z) * min(f, 10.), 1.) * u.x; } // as in a lens: focused far away, everything far is sharp
@fragment fn fs(@builtin(position) fc: vec4f) -> @location(0) vec4f {
  let sz = vec2f(textureDimensions(t)); let uv = fc.xy / sz; var c = textureSampleLevel(t, s, uv, 0.).rgb;
  if (u.x > 0.) {
    var f = 0.; for (var i = 0; i < 9; i++) { let o = vec2f(f32(i % 3) - 1., f32(i / 3) - 1.) * .012; f += 1. / away(vec2f(.5) + o * vec2f(sz.y / sz.x, 1.)); } f = 9. / f;
    let z = away(uv); let cc = coc(z, f); let px = 1. / sz.y;
    var sum = c * c; var w = 1.;
    for (var i = 0; i < 110; i++) {
      let r = sqrt((f32(i) + .5) / 110.) * u.x; let a = f32(i) * 2.3999632; let q = uv + vec2f(cos(a) * sz.y / sz.x, sin(a)) * r; let zs = away(q); var k = coc(zs, f); if (zs > z) { k = min(k, cc * 1.6); }
      let m = smoothstep(r - 1.5 * px, r + .5 * px, k); let p = textureSampleLevel(t, s, q, 0.).rgb; sum += p * p * m; w += m;
    }
    c = sqrt(sum / w);
  }
  return vec4f(clamp(mix(vec3f(dot(c, vec3f(.2126, .7152, .0722))), c, u.y), vec3f(0.), vec3f(1.)), 1.);
}
`;
function photoPass(e) {
  if (PH.blur <= 0 && PH.sat === 1) return null;
  if (!PH.pipe) { PH.pipe = full(W_PHOTO(), LDR); PH.ub = device.createBuffer({ size: 16, usage: BU.UNIFORM | BU.COPY_DST }); }
  if (!PH.tex) {
    PH.tex = tex(W, H, LDR, TU.RENDER_ATTACHMENT | TU.TEXTURE_BINDING); const v = PH.tex.createView(); PH.pass = { colorAttachments: [colorAtt(v, true)] };
    PH.bi = device.createBindGroup({ layout: PH.pipe.getBindGroupLayout(0), entries: [{ binding: 0, resource: PH.src }, { binding: 1, resource: sClamp }, { binding: 2, resource: PH.dp }, { binding: 3, resource: { buffer: PH.ub } }] });
    PH.bg = device.createBindGroup({ layout: pUp2.getBindGroupLayout(0), entries: [{ binding: 0, resource: v }, { binding: 1, resource: sClamp }, { binding: 2, resource: { buffer: uboU } }] });
  }
  PHU[0] = PH.blur * PH.blur * 0.035; PHU[1] = PH.sat; PHU[2] = NEAR; Q.writeBuffer(PH.ub, 0, PHU, 0, 4);
  const r = e.beginRenderPass(PH.pass); r.setPipeline(PH.pipe); r.setBindGroup(0, PH.bi); r.draw(3); r.end(); return PH.bg;
}
function photoFree() { if (PH.tex) PH.tex.destroy(); PH.tex = PH.bg = PH.bi = null; }
// ---- the picture: one frame at full size and full draw distance into a texture of its own, read back and saved
async function photoShoot() {
  const big = PH.big && !mob; let w = DW, h = DH; if (big) { const k = min(PH.mw / DW, PH.mw * 0.5625 / DH); if (k > 1) { w = round(DW * k) & ~1; h = round(DH * k) & ~1; } }
  const p0 = pix, d0 = det; device.pushErrorScope('validation'); device.pushErrorScope('out-of-memory'); let T, b; const row = (w * 4 + 255) & ~255;
  try {
    PH.w = w; PH.hh = h; pix = big ? w * h : min(w * h, mob ? 16e5 : PIXMAX); det = 1; resize();
    T = tex(w, h, FMT, TU.RENDER_ATTACHMENT | TU.COPY_SRC); b = device.createBuffer({ size: row * h, usage: BU.COPY_DST | BU.MAP_READ }); PH.view = T.createView(); render();
    const e = device.createCommandEncoder(); e.copyTextureToBuffer({ texture: T }, { buffer: b, bytesPerRow: row }, [w, h]); Q.submit([e.finish()]);
  } finally { PH.view = null; PH.w = 0; pix = PH.on ? p0 : PH.pix; det = PH.on ? d0 : PH.det; resize(); }
  const E = [await device.popErrorScope(), await device.popErrorScope()].find(Boolean); if (E) { T?.destroy(); b?.destroy(); throw new Error(E.message); }
  await b.mapAsync(GPUMapMode.READ); const s = new Uint8Array(b.getMappedRange()), im = new ImageData(w, h), d = im.data, sw = FMT.startsWith('bgra');
  for (let y = 0; y < h; y++) for (let x = 0, i = y * row, o = y * w * 4; x < w; x++, i += 4, o += 4) { d[o] = s[sw ? i + 2 : i]; d[o + 1] = s[i + 1]; d[o + 2] = s[sw ? i : i + 2]; d[o + 3] = 255; }
  b.unmap(); b.destroy(); T.destroy(); const c = document.createElement('canvas'); c.width = w; c.height = h; c.getContext('2d').putImageData(im, 0, 0); return new Promise((ok, no) => c.toBlob((x) => (x ? ok(x) : no(new Error('no picture'))), 'image/png'));
}
async function photoTake() {
  if (!PH.on || PH.busy) return; PH.busy = true; sfx |= 16; photoSay('Saving…', 0);
  try {
    const L = [...wildSee().values()], B = await photoShoot(), t = new Date(), n = (x) => `${x}`.padStart(2, '0'), name = `ocean-abyss-${t.getFullYear()}-${n(t.getMonth() + 1)}-${n(t.getDate())}-${n(t.getHours())}${n(t.getMinutes())}${n(t.getSeconds())}.png`, f = new File([B], name, { type: 'image/png' });
    let done = false; if (mob && navigator.canShare?.({ files: [f] })) try { await navigator.share({ files: [f] }); done = true; } catch (e) { if (e.name === 'AbortError') { photoSay(''); if (L.length) await photoNote(B, L, ''); return; } } // a phone's own sheet has "Save image"
    if (!done) { const a = document.createElement('a'), u = URL.createObjectURL(B); a.href = u; a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(u), 6e4); } const s = done ? 'Done' : 'Saved to your downloads'; if (L.length) await photoNote(B, L, `${s}. `); else photoSay(s);
  } catch (e) { console.error(e); if (PH.big) { PH.big = false; photoBtns(); photoSay('4K was too much for this graphics card. Size is back to Screen', 6); } else photoSay('The picture could not be saved', 5); } finally { PH.busy = false; }
}
// ---- buttons, keys, mouse
$g('ph-mv').onclick = () => { PH.move = !PH.move; photoBtns(); }; $g('ph-tr').onclick = () => { torchOn = !torchOn; photoBtns(); }; $g('ph-sz').onclick = () => { PH.big = !PH.big; photoBtns(); };
$g('ph-go').onclick = photoTake; $g('ph-lg').onclick = photoLog; $g('ph-rs').onclick = photoReset; $g('ph-hd').onclick = () => photoPanel(false); $g('ph-sh').onclick = () => photoPanel(true); $g('ph-ex2').onclick = () => photoEnd(true);
function photoKeys(e) {
  if (e.ctrlKey || e.metaKey || e.altKey) return; const c = kc(e); if (/^Arrow/.test(e.code) && document.activeElement.type === 'range') return; if (/^(Key[WASDQEU]|Space|ShiftLeft)$/.test(c)) return key(e, 1); if (e.repeat) return;
  if (c === 'KeyP' || c === 'Escape') photoEnd(true); else if (c === 'Enter' && !/^ph-/.test(document.activeElement.id)) photoTake(); else if (c === 'KeyH') photoPanel(phHtml.contains('phx')); else if (c === 'KeyT') $g('ph-tr').onclick();
}
addEventListener('pointerdown', (e) => { if (PH.on && e.pointerType === 'mouse' && e.target.id === 'c') { PH.drag = true; document.activeElement.blur(); } }); addEventListener('pointerup', () => { PH.drag = false; });
addEventListener('mousemove', (e) => { if (PH.on && PH.drag && !document.pointerLockElement) { const k = lookK * F[FOV] / 0.6; mdx += e.movementX * k; mdy += e.movementY * k; } });
for (const e of phEl.querySelectorAll('button')) e.addEventListener('pointerup', () => setTimeout(() => e.blur(), 0)); // a click leaves the keys to the camera
addEventListener('wheel', (e) => { if (PH.on && e.target.id === 'c') photoSet('lens', PH.lens - Math.sign(e.deltaY) * 0.04); }, { passive: true });
// controller: sticks fly, the d-pad walks the panel
function padPhoto(dt, m, hit) {
  if (hit & PADM) return padPause(); if (hit & PADB) return photoEnd(true); if (hit & PADX) photoTake(); if (hit & PADY) photoPanel(phHtml.contains('phx'));
  const look = hypot(PST[2], PST[3]) * dt * padK * F[FOV] / 0.6, z = (m & PADRT ? 1 : 0) - (m & PADLT ? 1 : 0); lkx += PST[2] * look * 3; lky += PST[3] * look * (padInv ? -2.1 : 2.1); pmr = PST[0]; pmf = -PST[1]; pmu = (m & PADR ? 1 : 0) - (m & PADL ? 1 : 0); if (z) photoSet('lens', PH.lens + z * dt * 0.5);
  if (phHtml.contains('phx')) return; const L = [...phEl.querySelectorAll('input, button')].filter((e) => e.offsetParent), at = document.activeElement, i = L.indexOf(at), d = padStep(dt, m, false, i >= 0 && at.type === 'range'); if (hit & PADA && i >= 0 && at.type !== 'range') at.click(); if (!d) return;
  if (i < 0) L[0].focus(); else if (d < 3) L[(i + (d === 1 ? -1 : 1) + L.length) % L.length].focus(); else if (at.type === 'range') { d === 8 ? at.stepUp() : at.stepDown(); at.dispatchEvent(new Event('input')); } else L[(i + (d === 8 ? 1 : -1) + L.length) % L.length].focus();
}
