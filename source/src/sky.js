// ============================================================================
// the hour and the weather. A day lasts 20 minutes, the night a little less than half of it; the weather turns by chance.
// Below the surface the light keeps its direction (the garden's shadows are drawn once) and changes strength and colour.
// ============================================================================
// h hour, s storm 0 to 1, left: seconds until the weather turns, fl lightning, th: seconds until its thunder,
// day 0 to 1, ex: how far the eye has opened, mode 0 passing 1 day 2 night, on: storms allowed, a: bearing of the bolt
// the weather's parts: s gloom, r rain, w wind, sw swell (slower to rise and to settle), cv cloud, below 0 a clear sky, wet the ground, pud how full its hollows stand
const WRN = () => (CAP ? rnd() : Math.random()); // pictures for tests always get the same weather
const SKY = { wet: 0, pud: 0, r: 0, w: 0, sw: 0, cv: 0, kind: 'sunny', h: 16, s: 0, left: 150, fl: 0, th: -1, bolt: 8, day: 1, ex: 1, mode: 0, on: true, a: 0, told: 0, hold: -1 };
// kind: gloom, rain, wind, swell, cloud, how often it comes, shortest stay in seconds
const WX = { clear: [0, 0, 0, 0, -0.6, 3, 140], sunny: [0, 0, 0.12, 0, 0, 4, 150], windy: [0.1, 0, 0.9, 0.6, 0.25, 2.5, 120], light: [0.36, 0.32, 0.25, 0.1, 0.5, 2.5, 110], shower: [0.05, 0.42, 0.25, 0.05, 0.12, 2, 110], heavy: [0.88, 0.9, 0.5, 0.4, 0.9, 2, 120], storm: [1, 1, 1, 1, 1, 1.6, 190] };
// at once: a kind of weather, or everything as far on as a storm of strength s
function skyAll(k, s) { const S = SKY, v = WX[k]; S.kind = k; S.s = s ?? v[0]; S.r = s === undefined ? v[1] : clamp(s * 1.5 - 0.35, 0, 1); S.w = s ?? v[2]; S.sw = s ?? v[3]; S.cv = s ?? v[4]; }
// the next kind by chance, never the same twice running; sunshine or a sunshower more often after rain
function nextSky() {
  const S = SKY, wet = WX[S.kind][1] > 0.5; let n = 0; const P = (k) => (k === S.kind || (k === 'storm' && !S.on) ? 0 : WX[k][5] * (wet && k === 'shower' ? 3 : 1)); for (const k in WX) n += P(k);
  n *= WRN(); for (const k in WX) if (P(k) && (n -= P(k)) <= 0) { S.kind = k; break; } S.left = WX[S.kind][6] * (1 + 0.7 * WRN());
}
function fairSky() { SKY.kind = 'sunny'; SKY.left = 240; }
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
function skySet(h, s, fl, only) { // only: ignore the weather's parts, all follow s
  const A = only || front || benching, S_ = SKY;
  const el = sin((h - 6) / 12 * PI), sun = smooth(-0.05, 0.4, el), day = smooth(-0.22, 0.38, el), w = smooth(0.02, 0.45, el), c = smooth(0, 0.4, el), ng = 1 - day, moon = smooth(0.02, 0.35, -el) * (1 - sun), o = 128;
  SKY.day = day; SKY.ex = 1 + 1.5 * ng + 0.3 * s * day; fl /= SKY.ex; const ds = 1 - 0.55 * s, ss_ = 1 - 0.9 * s;
  UB[o] = ((0.95 + 0.05 * c) * day + 0.030 * ng) * ds + 0.18 * fl; UB[o + 1] = ((0.72 + 0.28 * c) * day + 0.050 * ng) * ds + 0.21 * fl; UB[o + 2] = ((0.72 + 0.28 * c) * day + 0.088 * ng) * ds + 0.28 * fl; UB[o + 3] = ng;
  UB[o + 4] = ((1.25 - 0.25 * w) * sun + 0.050 * moon) * ss_ + 0.3 * fl; UB[o + 5] = ((0.62 + 0.38 * w) * sun + 0.066 * moon) * ss_ + 0.35 * fl; UB[o + 6] = ((0.3 + 0.7 * w) * sun + 0.092 * moon) * ss_ + 0.45 * fl; UB[o + 7] = s;
  // the body in the sky: the sun until it has set, then the moon, high in the middle of the night
  const nt = el < -0.05, y = nt ? 0.1 + 0.62 * max(-el - 0.05, 0) : 0.75 * el, a = 0.839 + (nt ? ((h + 12) % 24 - 12) * 0.12 : (h - 16) * 0.16), q = sqrt(max(1 - y * y, 0));
  UB[o + 8] = sin(a) * q; UB[o + 9] = max(y, -0.05); UB[o + 10] = -cos(a) * q; UB[o + 11] = fl;
  UB[o + 12] = clamp(1.9 - 1.8 * el, 0.25, 1.9); UB[o + 13] = A ? clamp(s * 1.5 - 0.35, 0, 1) : S_.r; UB[o + 16] = A ? s : S_.w; UB[o + 17] = A ? s : S_.sw; UB[o + 18] = A ? s : S_.cv; UB[o + 20] = A && !only ? 0 : S_.wet; UB[o + 21] = A && !only ? 0 : S_.pud; UB[o + 19] = clamp(UB[o + 13] * 3, 0, 1) * clamp(1 - 1.7 * s, 0, 1); UB[o + 14] = day; UB[o + 15] = SKY.a;
}
function skyTick(dt) {
  const S = SKY; if (front || benching) { skySet(16, 0, 0); return; } // the front page and the benchmark always show the same light
  if (!menu) {
    if (S.hold >= 0) { const d = ((S.hold - S.h) % 24 + 24) % 24; if (d < 0.02 || d > 20) S.hold = -1; else S.h += min(d, dt * 0.9); } // the ending moves the clock on by itself
    else if (S.mode) { const t = S.mode === 1 ? 14 : 0, d = ((t - S.h) % 24 + 36) % 24 - 12; S.h += clamp(d, -dt * 3, dt * 3); }
    else S.h += dt * 24 / 1200 * (S.h > 20 || S.h < 5 ? 1.35 : 1);
    if (S.h >= 24) S.h -= 24; else if (S.h < 0) S.h += 24;
    // the weather turns every two to five minutes, taking some twenty seconds over it
    if ((S.left -= dt) <= 0 || (S.kind === 'storm' && !S.on)) { nextSky(); if (S.kind === 'storm') { S.bolt = 24; if (F[CY] > -45 && F[CVK] < 0.5) toast('A storm is coming in', 'Watch it from the surface, or dive below the swell'); } }
    const v = WX[S.kind], q = dt / 22; S.s += clamp(v[0] - S.s, -q, q); S.r += clamp(v[1] - S.r, -q, q); S.w += clamp(v[2] - S.w, -q, q); S.sw += clamp(v[3] - S.sw, -q / 2.5, q / 2); S.cv += clamp(v[4] - S.cv, -q, q);
    // the ground is wet in seconds; puddles need a minute and a half of heavy rain, longer of light, and dry slowly, faster in the sun
    S.wet = clamp(S.wet + dt * (S.r > 0.04 ? S.r / 9 : -(0.4 + 0.6 * S.day) / 80), 0, 1); S.pud = clamp(S.pud + dt * (S.r > 0.04 ? max(S.r - 0.08, 0) / 85 : -(0.4 + 0.6 * S.day * (1 - S.s)) / 170), 0, 1);
    if (S.s > 0.8 && S.kind === 'storm' && (S.bolt -= dt) <= 0) { S.bolt = 7 + 15 * rnd(); S.fl = 0.55 + 0.45 * rnd(); S.a = F[YAW] + (rnd() - 0.5) * (rnd() < 0.6 ? 1.4 : 6.2); S.th = 0.5 + 3.5 * rnd(); }
    S.fl = S.fl < 0.004 ? 0 : S.fl * exp(-dt * 3.2); if (S.th > 0 && (S.th -= dt) <= 0) sfx |= 2048;
    nightLife(dt);
  }
  skySet(S.h, S.s, S.fl * (0.35 + 0.65 * camFx));
}
// ---- points of light, two kinds in one buffer: sparks the diver strikes from the plankton at night, and steady lights (deep.js, story.js)
const GSP = 160, GLI = 96, PGD = new Float32Array((GSP + GLI) * 8).fill(-9); for (let i = 0; i < GSP + GLI; i++) PGD[i * 8 + 7] = 0;
let bGW = null, igs = 0, sparkT = 0, litN = 0;
function nightLife(dt) {
  if (SKY.day > 0.25 || F[CVK] > 0.05 || inWreck || F[CY] > -0.6 || F[CY] < -70 || (sparkT -= dt) > 0) return;
  const v = sqrt(F[VX] * F[VX] + F[VY] * F[VY] + F[VZ] * F[VZ]); if (v < 1.2) return; sparkT = 0.03;
  for (let n = v > 9 ? 3 : 2; n--;) {
    const a = rnd() * TAU, r = 0.5 + 0.7 * rnd(), f = 1 + 0.12 * v + 1.6 * rnd(), c = cos(a) * r * 1.3, s = sin(a) * r, o = igs * 8;
    PGD[o] = F[CX] + F[FX] * f + F[RX] * c + F[UX] * s; PGD[o + 1] = F[CY] + F[FY] * f + F[RY] * c + F[UY] * s; PGD[o + 2] = F[CZ] + F[FZ] * f + F[RZ] * c + F[UZ] * s; PGD[o + 3] = F[TIME];
    PGD[o + 4] = F[RX] * c * 0.8 + F[VX] * 0.25; PGD[o + 5] = F[UY] * s * 0.8; PGD[o + 6] = F[RZ] * c * 0.8 + F[VZ] * 0.25; PGD[o + 7] = 0.004 + 0.012 * rnd() * rnd(); Q.writeBuffer(bGW, o * 4, PGD, o, 8); igs = (igs + 1) % GSP;
  }
  if (!SKY.told && !(toastT > 0)) { SKY.told = 1; toast('Living light', 'At night the plankton flashes where you stir the water'); }
}
// steady light i: position, colour, size; lightsOut: from i on none
function light(i, x, y, z, r, g, b, s) { const o = (GSP + i) * 8; PGD[o] = x; PGD[o + 1] = y; PGD[o + 2] = z; PGD[o + 3] = -1; PGD[o + 4] = r; PGD[o + 5] = g; PGD[o + 6] = b; PGD[o + 7] = s; }
function lights(n) { for (let i = n; i < litN; i++) PGD[(GSP + i) * 8 + 7] = 0; const m = max(n, litN); if (m) Q.writeBuffer(bGW, GSP * 32, PGD, GSP * 8, m * 8); litN = n; }
function setSky(m) { SKY.mode = m === 1 || m === 2 ? m : 0; $g('td').querySelectorAll('button').forEach((b, i) => b.classList.toggle('on', i === SKY.mode)); }
function setStorm(v) { SKY.on = v !== false; $g('wt').textContent = SKY.on ? 'On' : 'Off'; }
$g('td').querySelectorAll('button').forEach((b, i) => { b.onclick = () => { setSky(i); keepOpt(); }; }); $g('wt').onclick = () => { setStorm(!SKY.on); keepOpt(); };
