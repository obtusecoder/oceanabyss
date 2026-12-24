// ============================================================================
// audio: procedural underwater ambience (no sample files)
// ============================================================================
// A fixed Web Audio graph, built on the first click / key / touch and driven by a 10 Hz timer, not the frame loop.
// Two worlds that never sound together: under water (rumble, wash, crackling reef, drone, bubbles, whales), all behind a filter
// that closes with depth; and the open air of the island (wind, leaves, surf, birds, crickets, footsteps on whatever is underfoot).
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
  // white noise for everything crisp: steps, surf, leaves; and the reef's crackle, thousands of tiny snaps
  const wb = noise(4, (d, n) => { for (let i = 0; i < n; i++) d[i] = (rnd() * 2 - 1) * 0.5; }), wsrc = (r, ...to) => N(AudioBufferSourceNode, { buffer: wb, loop: true, playbackRate: r }, ...to);
  const cb = noise(7, (d, n) => { for (let k = 0; k < 900; k++) { const p = rnd() * (n - 400) | 0, a = 0.05 + 0.95 * pow(rnd(), 7), f = rr(0.5, 1.4); for (let i = 0; i < 160; i++) d[p + i] += a * exp(-i / 22) * sin(i * f); } });
  // everything under water goes through here
  const aqF = BQ('lowpass', 6000, 0.3), aqD = G(1, sea.d), aqW = G(1, sea.w), aqM = G(1, music.d), aqMW = G(1, music.w), aqL = G(1, life.d), aqLW = G(1, life.w); aqF.connect(aqD);
  const sub_ = { d: aqF, w: aqW }, subM = { d: aqM, w: aqMW }, subL = { d: aqL, w: aqLW };
  const crk = G(0, aqF); N(AudioBufferSourceNode, { buffer: cb, loop: true }, BQ('highpass', 1800, 0.5, crk));
  // the island: leaves, surf (a near and a far swell), crickets
  const airG = G(0, sea.d), leaf_ = G(0, airG), leafF = BQ('bandpass', 4200, 0.5, leaf_); wsrc(0.8, leafF);
  const surfP = N(StereoPannerNode, {}, airG), surfB = G(0.0, surfP), surfF = BQ('lowpass', 700, 0.4, surfB), surfH = G(0, surfP), surfHF = BQ('bandpass', 3600, 0.4, surfH), surfR = G(0, airG), surfRF = BQ('lowpass', 260, 0.4, surfR); wsrc(0.7, surfF, surfHF); src(1.1, surfRF);
  const cric = G(0, airG), crG = [G(0, cric), G(0, cric)]; N(OscillatorNode, { frequency: 4350 }, crG[0]); N(OscillatorNode, { frequency: 3920 }, crG[1]);
  const slid = G(0, diver.d); wsrc(0.5, BQ('bandpass', 1100, 0.6, slid));
  // a burst of noise: from f0 to f1, up in a, gone after d
  const ns = (t, to, type, f0, f1, Q, a, d, v, pan = 0) => { const p = N(StereoPannerNode, { pan }, ...to), g = G(0, p), f = BQ(type, f0, Q, g), n = new AudioBufferSourceNode(ac, { buffer: wb, loop: true, playbackRate: rr(0.85, 1.15) }); n.connect(f); n.start(t, rnd() * 3.5); n.stop(t + a + d + 0.05); f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + a + d); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + a); g.gain.setTargetAtTime(0, t + a, d / 4); };
  const thump = (t, to, f0, f1, d, v) => { const g = G(0, ...to), o = new OscillatorNode(ac, { frequency: f0 }); o.connect(g); o.start(t); o.stop(t + d + 0.05); o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + d); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + 0.004); g.gain.setTargetAtTime(0, t + 0.004, d / 4); };
  // what is underfoot
  const ground = () => {
    if (F[SUB] > 0.1) return 'wade'; if (!LAND.zone) return 'cave'; const x = F[CX], z = F[CZ], h = landAt(x, z), ft = F[CY] - 1.75;
    const T = LAND.tw, H = LAND.hut, E = LAND.edge; if (hypot(x - T[0], z - T[2]) < 7) return ft > T[1] + TWH + 0.9 ? 'wood' : 'stone'; if (hypot(x - H.x, z - H.z) < 3.4) return 'wood'; if (hypot(x - E[0], z - E[2]) < 4 && ft > h + 0.12) return 'wood'; if (ft > h + 0.35) return 'stone';
    const s = hypot(landAt(x + 0.8, z) - landAt(x - 0.8, z), landAt(x, z + 0.8) - landAt(x, z - 0.8)) / 1.6; if (SKY.pud > 0.45 && s < 0.12 && h > 2.6 && fbm(x * 0.35, 5, z * 0.35, 2) > 0.52) return 'puddle';
    if (h < 2.9) return 'sand'; if (s > 0.62) return 'stone'; return LAND.D[floor(x - IMX + LHF) + floor(z - IMZ + LHF) * LN] < 1.1 ? 'dirt' : 'grass';
  };
  let foot = 1; const stG = G(2.4, diver.d), stW = G(1.6, diver.w);
  // one step, heel then toe; v 0 .. 1 how hard
  const tread = (t, v, land) => {
    const k = ground(), to = k === 'cave' ? [stG, G(0.9, stW)] : [stG], q = (0.45 + 0.65 * v) * rr(0.82, 1.12), r = rr(0.88, 1.14), p = 0.16 * (foot = -foot), l = (0.105 - 0.045 * v) * rr(0.9, 1.1);
    if (k === 'sand') { ns(t, to, 'lowpass', 900 * r, 420, 0.4, 0.018, 0.13, 0.42 * q, p); ns(t + l, to, 'bandpass', 2300 * r, 1300, 0.6, 0.03, 0.15, 0.11 * q, p); thump(t, to, 85, 50, 0.09, 0.12 * q); }
    else if (k === 'grass') { thump(t, to, 98 * r, 55, 0.09, 0.2 * q); ns(t, to, 'lowpass', 620 * r, 300, 0.5, 0.006, 0.08, 0.36 * q, p); for (let n = 3 + rnd() * 3 | 0; n--;) ns(t + rr(0, l + 0.07), to, 'bandpass', rr(2200, 5200), rr(1800, 3600), 0.8, 0.008, rr(0.03, 0.08), rr(0.11, 0.24) * q, p); }
    else if (k === 'dirt') { thump(t, to, 105 * r, 58, 0.08, 0.24 * q); ns(t, to, 'lowpass', 1100 * r, 480, 0.5, 0.004, 0.07, 0.34 * q, p); for (let n = 4 + rnd() * 4 | 0; n--;) ns(t + rr(0, l + 0.05), to, 'bandpass', rr(1500, 3800), rr(1300, 2600), 2, 0.002, rr(0.012, 0.03), rr(0.08, 0.2) * q, p); }
    else if (k === 'wood') { const f = rr(150, 185); thump(t, to, f, f * 0.86, 0.1, 0.13 * q); thump(t, to, f * 2.3, f * 2.1, 0.05, 0.07 * q); ns(t, to, 'bandpass', 900 * r, 500, 1.5, 0.003, 0.05, 0.4 * q, p); ns(t + l, to, 'bandpass', 640 * r, 420, 2, 0.004, 0.05, 0.26 * q, p); if (rnd() < 0.12) { const c = rr(240, 420); thump(t + 0.05, to, c, c * rr(1.1, 1.4), 0.2, 0.025); } }
    else if (k === 'puddle' || k === 'wade') { const w = k === 'wade' ? 1.25 : 0.8; ns(t, to, 'bandpass', 900 * r, 2600, 0.7, 0.012, 0.16 * w, 0.34 * q * w, p); ns(t + l, to, 'bandpass', 1900 * r, 700, 0.8, 0.03, 0.2 * w, 0.2 * q * w, p); thump(t, to, 130, 70, 0.1, 0.13 * q); for (let n = 3 + rnd() * 3 | 0; n--;) { const f = rr(700, 1700); thump(t + rr(0.03, 0.22), to, f, f * 1.7, 0.03, rr(0.012, 0.035) * q); } }
    else { thump(t, to, 150 * r, 80, 0.05, 0.2 * q); ns(t, to, 'bandpass', 1700 * r, 1100, 1.2, 0.0015, 0.035, 0.5 * q, p); ns(t + l, to, 'bandpass', 2600 * r, 1500, 1, 0.004, 0.05, 0.2 * q, p); if (rnd() < 0.35) ns(t + l + 0.03, to, 'highpass', 3200, 2600, 0.7, 0.002, 0.03, 0.09 * q, p); }
    if (SKY.wet > 0.4 && (k === 'grass' || k === 'dirt' || k === 'stone')) ns(t + 0.02, to, 'bandpass', 1300 * r, 2100, 1.4, 0.02, 0.09, 0.12 * q * SKY.wet, p);
    if (land > 0) { thump(t, to, 80, 38, 0.2, 0.35 * land); ns(t, to, 'lowpass', 700, 200, 0.4, 0.004, 0.18, 0.4 * land, 0); }
  };
  // birds: three singers with a tune of their own each, and gulls along the shore
  const chirp = (t, f0, f1, d, v, pan, w = 0) => { const p = N(StereoPannerNode, { pan }, life.d, G(0.1, life.w)), g = G(0, p), o = new OscillatorNode(ac, { frequency: f0 }); o.connect(g); if (w) { const m = new OscillatorNode(ac, { frequency: w }), a = G(f0 * 0.07, o.frequency); m.connect(a); m.start(t); m.stop(t + d + 0.05); } o.start(t); o.stop(t + d + 0.06); o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + d); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + min(d * 0.3, 0.02)); g.gain.setTargetAtTime(0, t + d * 0.7, d * 0.12); };
  const bird = (t, v) => {
    const pan = rr(-0.9, 0.9), k = rnd() * 4 | 0, q = v * rr(0.35, 1); let tt = t;
    if (k === 0) { const f = rr(3300, 3900); for (let n = 2 + rnd() * 3 | 0; n--; tt += 0.42) { chirp(tt, f * 1.25, f * 1.2, 0.13, q, pan); chirp(tt + 0.18, f, f * 0.97, 0.16, q * 0.85, pan); } }
    else if (k === 1) { const f = rr(4200, 5600); for (let n = 7 + rnd() * 9 | 0; n--; tt += 0.075) chirp(tt, f, f * 0.72, 0.045, q * 0.6, pan); }
    else if (k === 2) for (let n = 4 + rnd() * 5 | 0, f = 2600; n--; tt += rr(0.12, 0.26)) { f = rr(2100, 3800); chirp(tt, f, f * rr(0.75, 1.35), rr(0.07, 0.17), q * 0.8, pan, rnd() < 0.3 ? 38 : 0); }
    else { const f = rr(560, 640); for (const [a, d] of [[0, 0.16], [0.24, 0.42], [0.74, 0.18], [1, 0.16]]) chirp(t + a, f * (d > 0.3 ? 1.12 : 1), f * 0.94, d, q * 0.75, pan); }
  };
  const gull = (t, v) => { const p = N(StereoPannerNode, { pan: rr(-0.8, 0.8) }, life.d, G(0.15, life.w)), f = BQ('bandpass', 1900, 1.1, p), b = rr(780, 960); let tt = t; for (let n = 2 + rnd() * 5 | 0; n--; tt += rr(0.27, 0.36)) { const g = G(0, f), o = new OscillatorNode(ac, { type: 'sawtooth', frequency: b }); o.connect(g); o.start(tt); o.stop(tt + 0.4); o.frequency.setValueAtTime(b * 0.85, tt); o.frequency.exponentialRampToValueAtTime(b * 1.45, tt + 0.06); o.frequency.exponentialRampToValueAtTime(b * 0.8, tt + 0.27); g.gain.setValueAtTime(0, tt); g.gain.linearRampToValueAtTime(v, tt + 0.04); g.gain.setTargetAtTime(0, tt + 0.14, 0.05); } };
  // how far the sea is, and to which side; how thick the trees are
  const shoreD = [999, 0], coast = () => { const x = F[CX], z = F[CZ]; let b = 999, bx = 0, bz = 0; for (const r of [8, 18, 35, 60, 100, 160]) { for (let k = 0; k < 12; k++) { const a = k * TAU / 12, X = x + cos(a) * r, Z = z + sin(a) * r; if (!inLand(X, Z) || landAt(X, Z) < 0.2) { b = r; bx += cos(a); bz += sin(a); } } if (b < 999) break; } const l = hypot(bx, bz) || 1; shoreD[0] = hypot(b, max(F[CY] - 2, 0)); shoreD[1] = clamp((bx * cos(F[YAW]) + bz * sin(F[YAW])) / l * 0.75, -0.75, 0.75); let n = 0; for (let j = -2; j < 3; j++) for (let i = -2; i < 3; i++) { const L = LAND.gr.get(gKey(x + i * 12, z + j * 12)); if (L) n += min(L.length, 4); } wood_ += (min(n / 34, 1) - wood_) * 0.5; };
  let wood_ = 0, tCo = 0, tSw = 0, tBi = 0, tGu = 0, tCr = 0, tLap = 0, wasUp = -1, exH = false;
  // rumble
  const rum = G(0.34, sub_.d); src(1, BQ('lowpass', 150, 0.7, rum)); lfo(0.07, 0.11, rum.gain); lfo(0.113, 0.08, rum.gain);
  // surface wash + water rush: the same noise played at another speed, so the loops never line up
  const wash = G(0.25, sub_.d), wave = G(1, wash), rush = G(0, diver.d), rushF = BQ('bandpass', 300, 0.9, rush);
  const wind = G(0, sea.d); src(1.31, BQ('bandpass', 1400, 0.35, wind), BQ('bandpass', 520, 0.6, wind)); // in the open air
  const rain = G(0, sea.d), rainF = BQ('bandpass', 3200, 0.4, rain); src(2.7, rainF); const roll = G(0, sea.d, G(0.5, sea.w)), rollF = BQ('lowpass', 220, 0.5, roll); src(0.8, rollF); // rain, thunder
  src(0.63, BQ('bandpass', 420, 0.5, wave), rushF); lfo(0.09, 0.3, wave.gain); lfo(0.151, 0.25, wave.gain);
  // drone: stacked fifths on D, each note a pair of slightly detuned sines that slowly beat
  const pad = G(0.8, subM.d, G(1.5, subM.w));
  [73.42, 110, 164.81, 246.94, 369.99].forEach((f, i) => { const g = G(0.022 - i * 0.003, pad); N(OscillatorNode, { frequency: f }, g); N(OscillatorNode, { frequency: f + rr(0.03, 0.11) }, g); });
  // pooled voices: oscillator -> envelope -> pan -> dry + reverb
  const pool = (bus, n, send, type) => Array.from({ length: n }, () => { const p = N(StereoPannerNode, {}, bus.d, G(send, bus.w)), g = G(0, p); return { p, g, o: N(OscillatorNode, { type }, g) }; });
  const bub = pool(sub_, 4, 0.12), chime = pool(subM, 3, 1.2), whale = pool(subL, 2, 2, 'triangle'), dolph = pool(life, 3, 0.7), splash = pool(diver, 3, 0.3);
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
  const pvW = pool(life, 1, 2, 'triangle'), pvC = pool(music, 1, 1.2), pvB = pool(sea, 2, 0.12); // heard above water too
  preview = (k) => { const t = ac.currentTime + 0.03; if (k === 'life') { whistle(t, 0, 0.8, false); play(pvW, t + 0.5, 210, 300, 1.8, 0.1, 0.7); } else if (k === 'fx') [0, 7, 12].forEach((n, i) => play(fx, t + i * 0.12, 293.7 * pow(2, n / 12), 293.7 * pow(2, n / 12), 1.4, 0.085, 0.03)); else if (k === 'diver') { brF.frequency.setTargetAtTime(1500, t, 0.05); br.gain.setTargetAtTime(0.13, t, 0.1); pvT = t + 0.9; } else if (k === 'music') play(pvC, t, 440, 440, 3, 0.05, 0.03); else for (let i = 0; i < 5; i++) { const f = rr(380, 1300); play(pvB, t + i * 0.11, f, f * 1.8, 0.09, 0.07, 0.006); } };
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
    rush.gain.setTargetAtTime(F[CY] > 0 || UB[81] ? 0 : 0.5 * pow(min(v / 26, 1), 1.2), t, F[CY] > 0 ? 0.08 : 0.3); rushF.frequency.setTargetAtTime(220 + v * 14, t, 0.3);
    const s = clamp(1 + ly / 30, 0, 1); wash.gain.setTargetAtTime(0.2 + 0.5 * s * s, t, 0.5);
    aqF.frequency.setTargetAtTime(ly > 0 ? 6000 : 1100 + 5200 * exp(ly / 26), t, 0.4); // the deeper, the duller
    { const up = ly > 0 ? 1 : 0; if (up !== wasUp) { wasUp = up; for (const g of [aqD, aqW, aqM, aqMW, aqL, aqLW]) g.gain.setTargetAtTime(up ? 0 : 1, t, up ? 0.05 : 0.07); airG.gain.setTargetAtTime(up, t, up ? 0.07 : 0.03); } }
    crk.gain.setTargetAtTime(F[CVK] > 0.4 || ly > 0 ? 0 : 0.11 * exp(-max(ly - hAt(lx, lz), 0) / 12) * clamp(1.25 + ly / 70, 0.1, 1), t, 0.8);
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
    const st = SKY.s * (F[CVK] > 0.5 || front ? 0 : 1), rq = SKY.r * (F[CVK] > 0.5 || front ? 0 : 1), up_ = F[CY] > 0, dp = exp(min(F[CY], 0) / 14); rain.gain.setTargetAtTime(rq * (up_ ? (LAND.zone && hypot(lx - LAND.hut.x, lz - LAND.hut.z) < 3 ? 0.5 : 1.12) : 0.52 * dp), t, 0.4); rainF.frequency.setTargetAtTime(up_ ? 3200 : 1300, t, 0.1);
    if (q & 2048 && st > 0) { const g = roll.gain, v = up_ ? 1.5 : 0.35 + 0.75 * dp; rollF.frequency.setTargetAtTime(up_ ? 320 : 130, t, 0.05); g.cancelScheduledValues(t); g.setTargetAtTime(v, t, 0.06); g.setTargetAtTime(v * 0.35, t + 0.5, 0.25); g.setTargetAtTime(v * 0.6, t + 1.3, 0.3); g.setTargetAtTime(0, t + 2.2, 1.1); }
    if (q & 8) play(knock, t, 95, 42, 0.35, 0.3, 0.006);
    if (q & 16) play(fx, t, 1900, 1500, 0.05, 0.04, 0.003);
    // caves: the sea falls silent, drips echo; footsteps, splashes, a jump
    const cv = F[CVK], dry = UB[81]; if (cv > 0.5) { wash.gain.setTargetAtTime(0, t, 0.5); rum.gain.setTargetAtTime(dry ? 0.03 : 0.16, t, 0.6); }
    const open = F[CY] > 0; wind.gain.setTargetAtTime(open ? 0.035 + 0.45 * SKY.w * (0.75 + 0.25 * sin(now * 0.6)) + 0.03 * min(max(ly, 0) / 40, 1) + (LAND.zone ? 0 : 0.4 * min(v / 20, 1)) : 0, t, open ? 0.12 : 0.05); if (open) rum.gain.setTargetAtTime(0.02, t, 0.1);
    if (cv > 0.9 && t > tK) { const f = rr(700, 1900); play(amb, t, f, f * rr(1.3, 1.9), 0.09, rr(0.02, 0.07), 0.003); tK = t + rr(0.4, dry ? 1.6 : 5); }
    if (q & 192) { if (q & 64 || F[SUB] > 0.1 && F[SUB] < 0.9) tread(t - 0.04, clamp((min(v, 9) - 2.5) / 5, 0, 1), 0); else ns(t, [diver.d], 'bandpass', 700, 1500, 0.6, 0.03, 0.25, 0.22); }
    if (q & 32768) { tread(t - 0.04, 1, clamp(fallV / 11, 0.15, 1)); } if (q & 32) ns(t - 0.04, [diver.d], 'lowpass', 900, 400, 0.5, 0.01, 0.09, 0.2);
    if (q & 256) { ns(t - 0.04, [diver.d, G(0.2, diver.w)], 'lowpass', 2600, 380, 0.4, 0.012, 0.7, 0.75); ns(t, [diver.d], 'highpass', 2400, 1500, 0.4, 0.05, 0.9, 0.2); thump(t - 0.04, [diver.d], 110, 42, 0.3, 0.4); for (let i = 0; i < 6; i++) play(bub, t + 0.12 + i * rr(0.05, 0.1), rr(300, 800), rr(800, 1500), 0.12, 0.08, 0.008); }
    slid.gain.setTargetAtTime(LS.on ? 0.3 : 0, t, 0.08);
    if (shScare > 0) { ns(t, [diver.d], 'bandpass', 260, 620, 0.7, 0.03, 0.4, 0.5 * shScare, rr(-0.4, 0.4)); shScare = 0; } // a school bolts: a soft whump of water
    // at the surface, wavelets slap against mask and tank
    if (abs(ly) < 1.3 && !LAND.zone && t > tLap) { ns(t, [diver.d], 'bandpass', rr(400, 700), rr(900, 1500), 0.8, 0.07, rr(0.2, 0.4), rr(0.08, 0.2) * (1 + SKY.sw), rr(-0.6, 0.6)); tLap = t + rr(0.5, 1.7) / (1 + SKY.sw); }
    if (ly > 0) {
      if (t > tCo) { tCo = t + 0.5; coast(); }
      const day = SKY.day, near = exp(-shoreD[0] / 38), far = exp(-shoreD[0] / 170), calm = 1 - min(SKY.r * 1.3, 1);
      const gust = 0.6 + 0.4 * sin(now * 0.37) + 0.3 * sin(now * 1.13 + 2); leaf_.gain.setTargetAtTime(wood_ * (0.024 + 0.22 * SKY.w * gust + 0.02 * gust), t, 0.4); leafF.frequency.setTargetAtTime(3500 + 900 * gust, t, 0.5);
      surfR.gain.setTargetAtTime(far * (0.1 + 0.16 * SKY.sw), t, 0.5); surfP.pan.setTargetAtTime(shoreD[1] * (1 - near * 0.5), t, 0.3);
      if (t > tSw) { // one breaker: it gathers, falls, and hisses back down the sand
        const T = rr(4.5, 7.5), a = rr(0.6, 1) * (1 + 0.6 * SKY.sw), g = surfB.gain, h = surfH.gain, c = t + T * 0.3; g.setTargetAtTime(0.42 * a * near, t, T * 0.12); g.setTargetAtTime(0.75 * a * near, c, 0.09); g.setTargetAtTime(0.1 * near, c + 0.5, T * 0.16);
        surfF.frequency.setTargetAtTime(420, t, 0.4); surfF.frequency.setTargetAtTime(1500, c, 0.12); surfF.frequency.setTargetAtTime(500, c + 0.6, 0.8); h.setTargetAtTime(0.22 * a * near * near, c + 0.1, 0.18); h.setTargetAtTime(0.012 * near, c + 0.9, T * 0.17); tSw = t + T;
      }
      if (day > 0.35 && calm > 0.25 && t > tBi) { if (wood_ > 0.15) bird(t, 0.05 * calm * (0.35 + wood_)); tBi = t + rr(0.7, 5) / (0.4 + wood_); }
      if (day > 0.3 && t > tGu) { if (shoreD[0] < 130) gull(t, 0.055 * (0.4 + near) * (0.5 + 0.5 * calm)); tGu = t + rr(7, 24); }
      cric.gain.setTargetAtTime(day < 0.4 && calm > 0.3 ? 0.016 * (0.35 + wood_) * calm * (1 - day * 2) : 0, t, 1.5);
      if (t > tCr) { crG.forEach((c, j) => { let tt = t + j * 0.31; for (let n = 0; n < 3; n++, tt += 0.055) { c.gain.setTargetAtTime(1, tt, 0.006); c.gain.setTargetAtTime(0, tt + 0.026, 0.007); } }); tCr = t + rr(0.55, 0.8); }
    } else if (surfB) { tSw = 0; }
    { const e = ex && !exH; exH = ex; if (e) { let tt = t + 0.05; for (let n = 5 + rnd() * 6 | 0; n--; tt += rr(0.05, 0.16)) { const f = rr(260, 900); play(bub, tt, f, f * rr(1.5, 2.3), 0.06 + 40 / f, rr(0.025, 0.06), 0.006, rr(-0.25, 0.25)); } } } // the breath out goes up in bubbles
    if (q & 512) play(splash, t, 130, 70, 0.22, 0.28, 0.008); // brushed against an animal
    // dolphins close by whistle and click, from where they are
    if ((q & 1024 || t > tD) && !menu) { tD = t + rr(1.2, 4); let b = null; for (let i = 0; i < nearN; i++) { const a = NEARA[i]; if ((a.k === 1 || a.k === 15) && a.d < 45 && (!b || a.d < b.d)) b = a; } if (b) whistle(t, panOf(b), min(1, 9 / (b.d + 3)), rnd() < 0.4); }
    if (t > tB && ly < 0) { // a burst of 1-6 bubbles: short rising blips, smaller bubbles higher and shorter
      let tt = t;
      for (let n = 1 + rnd() * rnd() * 6 | 0; n--;) { const f = rr(380, 1300); play(bub, tt, f, f * rr(1.4, 2.2), 0.05 + 40 / f, rr(0.03, 0.08), 0.006); tt += rr(0.07, 0.2); }
      tB = tt + rr(3, 11);
    }
    if (t > tC && ly < 0) { const f = 440 * pow(2, NOTES[rnd() * 9 | 0] / 12); play(chime, t, f, f, 5, rr(0.02, 0.04), 0.03); tC = t + rr(6, 20); }
    if (t > tW && ly < 0) { // a phrase of 2-3 slow glides, louder and placed when a whale is near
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
