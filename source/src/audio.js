// ============================================================================
// audio: procedural underwater ambience (no sample files)
// ============================================================================
// A fixed Web Audio graph, built on the first click / key / touch and driven by a 10 Hz timer, not the frame loop.
// Layers: rumble, surface wash, water rush (follows camera speed), drone, bubbles, chimes and distant whale calls.
const VOL = 0.78; // master level: about -18.5 LUFS, peaks near -5.5 dBFS
function mkSound(ac) {
  const sr = ac.sampleRate;
  // node of class C with options o, connected to every node / param in `to`; sources start at once
  const N = (C, o, ...to) => { const n = new C(ac, o); for (const d of to) n.connect(d); if (n.start) n.start(); return n; };
  const G = (gain, ...to) => N(GainNode, { gain }, ...to);
  const BQ = (type, frequency, Q, ...to) => N(BiquadFilterNode, { type, frequency, Q }, ...to);
  const lfo = (frequency, depth, to) => N(OscillatorNode, { frequency }, G(depth, to));
  const noise = (secs, f) => { const n = sr * secs | 0, b = new AudioBuffer({ length: n, numberOfChannels: 2, sampleRate: sr }); f(b.getChannelData(0), n); f(b.getChannelData(1), n); return b; };
  // seamless brown noise loop (the end cross-fades into the start)
  const nb = noise(11, (d, n) => { for (let i = 0, b = 0; i < n + 4096; i++) { b = (b + 0.02 * (rnd() * 2 - 1)) / 1.02; if (i < n) d[i] = b * 3.5; else { const k = (i - n) / 4096; d[i - n] = d[i - n] * k + b * 3.5 * (1 - k); } } });
  // reverb impulse: 5 s of noise that fades out and gets darker
  const ir = noise(5, (d, n) => { for (let i = 0, b = 0; i < n; i++) { const t = i / sr; b += (rnd() * 2 - 1 - b) * (0.04 + 0.5 * exp(-t * 2)); d[i] = b * (1 - exp(-t * 30)) * exp(-t * 1.5) * (1 - i / n); } });

  const lim = N(DynamicsCompressorNode, { threshold: -6, knee: 6, ratio: 20, attack: 0.003, release: 0.3 }, ac.destination);
  const out = OUT = G(0, lim), wet = N(ConvolverNode, { buffer: ir }, out);
  // a group: its level on the direct path (d) and into the reverb (w)
  const BUS = {}; for (const k of ['sea', 'music', 'life', 'diver', 'fx']) BUS[k] = { d: G(VOLS[k], out), w: G(VOLS[k], wet) };
  const { sea, music, life, diver, fx: fxb } = BUS;
  setVol = (k) => { const t = ac.currentTime, x = VOLS[k] * VOLS[k]; if (k === 'all') out.gain.setTargetAtTime(muted ? 0 : VOL * x, t, 0.05); else { BUS[k].d.gain.setTargetAtTime(x, t, 0.05); BUS[k].w.gain.setTargetAtTime(x, t, 0.05); } };
  for (const k in BUS) setVol(k);
  const src = (playbackRate, ...to) => N(AudioBufferSourceNode, { buffer: nb, loop: true, playbackRate }, ...to);
  // rumble
  const rum = G(0.34, sea.d); src(1, BQ('lowpass', 150, 0.7, rum)); lfo(0.07, 0.11, rum.gain); lfo(0.113, 0.08, rum.gain);
  // surface wash + water rush: the same noise played at another speed, so the loops never line up
  const wash = G(0.25, sea.d), wave = G(1, wash), rush = G(0, diver.d), rushF = BQ('bandpass', 300, 0.9, rush);
  const wind = G(0, sea.d); src(1.31, BQ('bandpass', 1400, 0.35, wind), BQ('bandpass', 520, 0.6, wind)); // in the open air
  const rain = G(0, sea.d), rainF = BQ('bandpass', 3200, 0.4, rain); src(2.7, rainF); const roll = G(0, sea.d, G(0.5, sea.w)), rollF = BQ('lowpass', 220, 0.5, roll); src(0.8, rollF); // rain, thunder
  src(0.63, BQ('bandpass', 420, 0.5, wave), rushF); lfo(0.09, 0.3, wave.gain); lfo(0.151, 0.25, wave.gain);
  // drone: stacked fifths on D, each note a pair of slightly detuned sines that slowly beat
  const pad = G(1, music.d, G(1.5, music.w));
  [73.42, 110, 164.81, 246.94, 369.99].forEach((f, i) => { const g = G(0.022 - i * 0.003, pad); N(OscillatorNode, { frequency: f }, g); N(OscillatorNode, { frequency: f + rr(0.03, 0.11) }, g); });
  // pooled voices: oscillator -> envelope -> pan -> dry + reverb
  const pool = (bus, n, send, type) => Array.from({ length: n }, () => { const p = N(StereoPannerNode, {}, bus.d, G(send, bus.w)), g = G(0, p); return { p, g, o: N(OscillatorNode, { type }, g) }; });
  const bub = pool(sea, 4, 0.12), chime = pool(music, 3, 1.2), whale = pool(life, 2, 2, 'triangle'), dolph = pool(life, 3, 0.7), splash = pool(diver, 3, 0.3), step_ = pool(diver, 2, 0.6);
  // one note: pitch glides f0 -> f1 over dur, level rises to vol in att then dies away
  const play = (vs, t, f0, f1, dur, vol, att, pan) => {
    const v = vs.shift(), f = v.o.frequency, g = v.g.gain; vs.push(v);
    v.p.pan.setValueAtTime(pan ?? rr(-0.7, 0.7), t);
    f.setValueAtTime(f0, t); f.exponentialRampToValueAtTime(f1, t + dur);
    g.setValueAtTime(0, t); g.linearRampToValueAtTime(vol, t + att); g.setTargetAtTime(0, t + att, (dur - att) / 5);
  };
  // the diver: air through the regulator (in: thin and high, out: a low bubbling rush), the scooter's motor
  const brF = BQ('bandpass', 900, 1.2), br = G(0, diver.d, G(0.15, diver.w)); brF.connect(br); src(1.9, brF);
  const gurg = G(0, diver.d); src(1.2, BQ('bandpass', 260, 1.5, gurg)); const gl = N(OscillatorNode, { frequency: 13, type: 'triangle' }), gd = G(0, gurg.gain); gl.connect(gd);
  const mot = G(0, diver.d), motO = N(OscillatorNode, { frequency: 60, type: 'sawtooth' }, BQ('lowpass', 240, 2, mot)), motO2 = N(OscillatorNode, { frequency: 121, type: 'triangle' }, G(0.4, mot));
  // inside the wreck: a low groan, timbers creaking now and then
  const hull = G(0, sea.d, G(1.2, sea.w)); lfo(0.05, 6, N(OscillatorNode, { frequency: 46, type: 'triangle' }, hull).frequency);
  const fx = pool(fxb, 4, 0.9), knock = pool(fxb, 2, 0.5), amb = pool(sea, 3, 0.9);
  const NOTES = [0, 2, 5, 7, 9, 12, 14, 17, 19]; // D major pentatonic, in semitones above A4
  let lt = ac.currentTime, tB = lt + 1.5, tC = lt + 5, tW = lt + 12, tK = lt + 6, tD = lt + 3, lx = F[CX], ly = F[CY], lz = F[CZ];
  const panOf = (a) => clamp(((a.x - F[CX]) * cos(F[YAW]) + (a.z - F[CZ]) * sin(F[YAW])) / (a.d + 2), -0.9, 0.9);
  const whistle = (t, pan, v, clicks) => { if (clicks) for (let n = 7 + rnd() * 9 | 0, tt = t; n--; tt += rr(0.03, 0.055)) play(dolph, tt, 3600, 2400, 0.022, 0.06 * v, 0.002, pan); else for (let n = 1 + rnd() * 2.4 | 0, tt = t; n--; tt += rr(0.3, 0.6)) { const f = rr(1700, 2900); play(dolph, tt, f, f * rr(1.3, 1.9), rr(0.25, 0.5), 0.05 * v, 0.06, pan); } };
  // a sample of a group while its slider is moved
  preview = (k) => { const t = ac.currentTime + 0.03; if (k === 'life') { whistle(t, 0, 0.8, false); play(whale, t + 0.5, 210, 300, 1.8, 0.1, 0.7); } else if (k === 'fx') [0, 7, 12].forEach((n, i) => play(fx, t + i * 0.12, 293.7 * pow(2, n / 12), 293.7 * pow(2, n / 12), 1.4, 0.085, 0.03)); else if (k === 'diver') { brF.frequency.setTargetAtTime(1500, t, 0.05); br.gain.setTargetAtTime(0.13, t, 0.1); pvT = t + 0.9; } else if (k === 'music') play(chime, t, 440, 440, 3, 0.05, 0.03); else for (let i = 0; i < 5; i++) { const f = rr(380, 1300); play(bub, t + i * 0.11, f, f * 1.8, 0.09, 0.07, 0.006); } };
  let pvT = 0;
  // the galleon's bell: deep, long, its partials beating
  const toll = () => { const t = ac.currentTime + 0.01; [[0.5, 0.13, 9], [1, 0.17, 7], [1.004, 0.1, 7], [1.19, 0.09, 5], [1.5, 0.06, 4], [2, 0.09, 3.4], [2.74, 0.04, 2], [4.1, 0.02, 1]].forEach(([m, v, d]) => { const g = G(0, fxb.d, G(1.1, fxb.w)), o = N(OscillatorNode, { frequency: 164.8 * m }, g); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + 0.006); g.gain.exponentialRampToValueAtTime(1e-4, t + d); o.stop(t + d + 0.1); }); };
  // the ending: slow chords that open upwards
  const choir = () => { const t0 = ac.currentTime + 0.1; [[146.8, 220, 293.7], [174.6, 220, 349.2], [196, 293.7, 392], [220, 329.6, 440], [146.8, 293.7, 440, 587.3], [146.8, 293.7, 370, 587.3]].forEach((C, i) => C.forEach((f, j) => { const t = t0 + i * 7, g = G(0, music.d, G(1.3, music.w)); for (const q of [1, 1.003]) { const o = N(OscillatorNode, { frequency: f * q, type: 'triangle' }, g); o.stop(t + 11); } g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.035 - j * 0.006, t + 3); g.gain.linearRampToValueAtTime(0, t + 10.5); })); };
  // a struck bell, at once: strike tone and its inharmonic partials
  chimeNow = (f) => { const t = ac.currentTime + 0.01; [[1, 0.16, 3.5], [2.02, 0.09, 2.4], [2.76, 0.07, 1.8], [5.4, 0.04, 0.7]].forEach(([m, v, d]) => { const g = G(0, fxb.d, G(0.8, fxb.w)), o = N(OscillatorNode, { frequency: f * m }, g); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + 0.004); g.gain.exponentialRampToValueAtTime(1e-4, t + d); o.stop(t + d); }); };
  out.gain.setTargetAtTime(VOL * VOLS.all * VOLS.all, lt, 1);
  return () => {
    const now = ac.currentTime, t = now + 0.05, dt = now - lt;
    if (dt <= 0) return;
    let v = hypot(F[CX] - lx, F[CY] - ly, F[CZ] - lz) / dt; if (v > 60) v = 0; // ignore jumps to a viewpoint
    lt = now; lx = F[CX]; ly = F[CY]; lz = F[CZ];
    rush.gain.setTargetAtTime(0.5 * pow(min(v / 26, 1), 1.2), t, 0.3); rushF.frequency.setTargetAtTime(220 + v * 14, t, 0.3);
    const s = clamp(1 + ly / 30, 0, 1); wash.gain.setTargetAtTime(0.25 + 0.55 * s * s, t, 0.5);
    const sp = F[SPD], bst = F[BST], q = sfx; sfx = 0;
    // breath: F[BRE] 0-0.4 out, 0.4-1 in
    const bp = F[BRE], air = !UB[81], ex = bp < 0.4 && !menu && air, inn = (bp > 0.55 && bp < 0.95 && !menu && air) || t < pvT;
    brF.frequency.setTargetAtTime(inn ? 1500 : 650, t, 0.1); br.gain.setTargetAtTime(inn ? 0.10 + 0.05 * sp : ex ? 0.07 : 0, t, inn ? 0.16 : 0.12);
    gurg.gain.setTargetAtTime(ex ? 0.3 : 0, t, 0.09); gd.gain.setTargetAtTime(ex ? 0.2 : 0, t, 0.09);
    mot.gain.setTargetAtTime(0.045 * bst, t, 0.15); motO.frequency.setTargetAtTime(48 + 62 * bst, t, 0.25); motO2.frequency.setTargetAtTime(97 + 125 * bst, t, 0.25);
    hull.gain.setTargetAtTime(inWreck ? 0.09 : 0, t, 0.8); rum.gain.setTargetAtTime(inWreck ? 0.2 : 0.34, t, 0.8);
    if (inWreck && t > tK) { let tt = t; const f = rr(70, 150); for (let n = 2 + rnd() * 5 | 0; n--;) { play(amb, tt, f * rr(0.9, 1.3), f * rr(0.7, 1.5), rr(0.12, 0.5), rr(0.04, 0.1), 0.03); tt += rr(0.08, 0.35); } tK = tt + rr(5, 16); }
    if (q & 2) [0, 7, 12, 16].forEach((n, i) => play(fx, t + i * 0.16, 293.7 * pow(2, n / 12), 293.7 * pow(2, n / 12), 3.2, 0.085, 0.05));
    if (q & 4) [12, 19, 24].forEach((n, i) => play(fx, t + i * 0.09, 293.7 * pow(2, n / 12), 293.7 * pow(2, n / 12), 1.8, 0.07, 0.01));
    if (q & 4096) toll(); if (q & 16384) choir(); if (q & 8192) { const f = rr(150, 230); play(whale, t, f, f * 1.7, 2.6, 0.2, 1, rr(-0.5, 0.5)); play(whale, t + 2.3, f * 1.5, f * 0.8, 3, 0.16, 1, rr(-0.5, 0.5)); }
    const st = SKY.s * (F[CVK] > 0.5 || front ? 0 : 1), rq = SKY.r * (F[CVK] > 0.5 || front ? 0 : 1), up_ = F[CY] > 0, dp = exp(min(F[CY], 0) / 14); rain.gain.setTargetAtTime(rq * (up_ ? 1.12 : 0.52 * dp), t, 0.4); rainF.frequency.setTargetAtTime(up_ ? 3200 : 1300, t, 0.1);
    if (q & 2048 && st > 0) { const g = roll.gain, v = up_ ? 1.5 : 0.35 + 0.75 * dp; rollF.frequency.setTargetAtTime(up_ ? 320 : 130, t, 0.05); g.cancelScheduledValues(t); g.setTargetAtTime(v, t, 0.06); g.setTargetAtTime(v * 0.35, t + 0.5, 0.25); g.setTargetAtTime(v * 0.6, t + 1.3, 0.3); g.setTargetAtTime(0, t + 2.2, 1.1); }
    if (q & 8) play(knock, t, 95, 42, 0.35, 0.3, 0.006);
    if (q & 16) play(fx, t, 1900, 1500, 0.05, 0.04, 0.003);
    // caves: the sea falls silent, drips echo; footsteps, splashes, a jump
    const cv = F[CVK], dry = UB[81]; if (cv > 0.5) { wash.gain.setTargetAtTime(0, t, 0.5); rum.gain.setTargetAtTime(dry ? 0.03 : 0.16, t, 0.6); }
    const open = F[CY] > 0; wind.gain.setTargetAtTime(open ? 0.2 + 0.5 * SKY.w + 0.4 * min(v / 20, 1) : 0, t, open ? 0.12 : 0.05); if (open) rum.gain.setTargetAtTime(0.02, t, 0.1);
    if (cv > 0.9 && t > tK) { const f = rr(700, 1900); play(amb, t, f, f * rr(1.3, 1.9), 0.09, rr(0.02, 0.07), 0.003); tK = t + rr(0.4, dry ? 1.6 : 5); }
    if (q & 64) play(step_, t, rr(120, 160), 60, 0.12, 0.16, 0.004); if (q & 128) play(splash, t, rr(300, 420), rr(700, 900), 0.18, 0.05, 0.03); if (q & 256) for (let i = 0; i < 5; i++) play(splash, t + i * 0.05, rr(250, 600), rr(700, 1200), 0.2, 0.09, 0.01);
    if (q & 512) play(splash, t, 130, 70, 0.22, 0.28, 0.008); // brushed against an animal
    // dolphins close by whistle and click, from where they are
    if ((q & 1024 || t > tD) && !menu) { tD = t + rr(1.2, 4); let b = null; for (let i = 0; i < nearN; i++) { const a = NEARA[i]; if ((a.k === 1 || a.k === 15) && a.d < 45 && (!b || a.d < b.d)) b = a; } if (b) whistle(t, panOf(b), min(1, 9 / (b.d + 3)), rnd() < 0.4); }
    if (t > tB) { // a burst of 1-6 bubbles: short rising blips, smaller bubbles higher and shorter
      let tt = t;
      for (let n = 1 + rnd() * rnd() * 6 | 0; n--;) { const f = rr(380, 1300); play(bub, tt, f, f * rr(1.4, 2.2), 0.05 + 40 / f, rr(0.03, 0.08), 0.006); tt += rr(0.07, 0.2); }
      tB = tt + rr(0.5, 5);
    }
    if (t > tC) { const f = 440 * pow(2, NOTES[rnd() * 9 | 0] / 12); play(chime, t, f, f, 5, rr(0.02, 0.04), 0.03); tC = t + rr(2.5, 9); }
    if (t > tW) { // a phrase of 2-3 slow glides, louder and placed when a whale is near
      let tt = t, w = null; for (let i = 0; i < nearN; i++) if (NEARA[i].k === 2) w = NEARA[i]; const wv = w ? 0.08 + 0.14 * min(1, 30 / (w.d + 10)) : 0.08, wp = w ? panOf(w) : undefined;
      for (let n = 2 + rnd() * 2 | 0; n--;) { const f = rr(170, 380), d = rr(1.6, 3.2); play(whale, tt, f, f * rr(0.6, 1.7), d, wv, d * 0.4, wp); tt += d * 0.8; }
      tW = tt + (w ? rr(7, 18) : rr(20, 50));
    }
  };
}
// called on every click / key / touch: builds the graph once and resumes it when the browser allows
function sound() {
  if (!AC) { AC = new AudioContext({ latencyHint: 'playback' }); setInterval(mkSound(AC), 100); }
  if (AC.state === 'suspended' && !document.hidden) AC.resume();
}
const mute = () => { muted = !muted; $g('mu').textContent = muted ? 'Off' : 'On'; if (OUT) setVol('all'); }; // U, or the switch in the menu
document.addEventListener('visibilitychange', () => { if (AC) document.hidden ? AC.suspend() : AC.resume(); });
