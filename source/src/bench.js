// ============================================================================
// benchmark (B): 120 s along the scripted route (FLY in main.js) through the whole world at full resolution, then a
// report. G flies the same route just to watch. B, G or 1-6 stop it.
// ============================================================================
{
  const LOGN = 1 << 16, logFrame = new Float32Array(LOGN), logGpu = new Float32Array(LOGN), logT = new Float32Array(LOGN), logGT = new Float32Array(LOGN); // times into the route (s)
  let resume = null, flying = false, bench = false, last = 0, nFrame = 0, nGpu = 0;
  const stop = () => { flying = bench = false; dynT = 0; benching = false; hudEl.style.visibility = ''; [F[CX], F[CY], F[CZ], F[YAW], F[PIT]] = resume; F[VX] = F[VY] = F[VZ] = 0; };
  const report = () => {
    const st = (a, n) => { const s = Array.from(a.subarray(0, n)).sort((x, y) => x - y); let sum = 0; for (const v of s) sum += v; return { n, avg: sum / n, p99: s[min(n - 1, floor(n * 0.99))], max: s[n - 1] }; };
    const fm = (o) => `avg ${o.avg.toFixed(2)}  p99 ${o.p99.toFixed(2)}  max ${o.max.toFixed(2)} ms`;
    const f = st(logFrame, nFrame);
    let late = 0; for (let i = 0; i < nFrame; i++) if (logFrame[i] > 16.8) late++;
    // where on the route the slowest frames were: the 3 worst, and the heaviest second for the GPU
    const worst = Array.from({ length: nFrame }, (_, i) => i).sort((x, y) => logFrame[y] - logFrame[x]).slice(0, 3).map((i) => `${logFrame[i].toFixed(0)} ms at ${logT[i].toFixed(1)} s`).join(', ');
    let hs = 0, hv = 0; for (let k = 0; k < FLYT; k++) { let q = 0, c = 0; for (let i = 0; i < nGpu; i++) if (logGT[i] >= k && logGT[i] < k + 1) { q += logGpu[i]; c++; } if (c && q / c > hv) { hv = q / c; hs = k; } }
    const a = adapter.info || {};
    info.textContent = `Ocean Abyss benchmark, ${FLYT} s, ${W}x${H}, ${f.n} frames (${(1000 / f.avg).toFixed(0)} fps average)\nframe  ${fm(f)}   over 16.8 ms: ${late}\nslowest ${worst}\nGPU    ${nGpu ? fm(st(logGpu, nGpu)) : 'timing unavailable'}${hv ? `   heaviest at ${hs} s (${hv.toFixed(1)} ms)` : ''}\nCPU    ${fm(st(logCpu, nFrame))}\n${a.vendor || ''} ${a.architecture || ''} ${a.description || ''}\n${kText('{bench} to run again, {stats} to clear')}`;
  };
  // frame() moves the free camera and then calls render(): step in between and put the camera on the path instead
  let t0 = 0; const logCpu = new Float32Array(LOGN), draw = render;
  render = () => {
    if (flying) {
      const dtr = F[LAST] - last; last = F[LAST]; F[ROL] = F[FEX] = F[FEY] = F[SPD] = 0; F[FOV] = 0.6;
      F[FLT] += min(dtr / 1000, 0.1); flyAt();
      if (bench) { if (nFrame < LOGN) { logT[nFrame] = F[FLT]; logFrame[nFrame++] = dtr; } if (F[GPU] > 0 && nGpu < LOGN) { logGT[nGpu] = F[FLT]; logGpu[nGpu++] = F[GPU]; } }
      if (F[FLT] >= FLYT) { if (bench) report(); stop(); }
    }
    t0 = performance.now(); if (!CAP || !window.__nodraw) draw(); if (bench && nFrame) logCpu[nFrame - 1] = performance.now() - t0;
  };
  addEventListener('keydown', (e) => {
    if (menu || e.repeat || PH.on) return;
    const c = kc(e); if (c === 'KeyG' || c === 'KeyB') {
      if (flying) stop();
      else {
        flying = true; bench = c === 'KeyB'; F[FLT] = 0; resume = [F[CX], F[CY], F[CZ], F[YAW], F[PIT]]; last = F[LAST]; nFrame = nGpu = 0;
        // a benchmark hides the stats line and holds the resolution: dynT at -Infinity keeps frame() from tuning it
        benching = true; hudEl.style.visibility = 'hidden'; // depth, compass and progress are the diver's, who is not swimming now
        if (bench) { hud = false; info.textContent = ''; pix = PIXMAX; det = 1; resize(); dynT = -Infinity; }
      }
    } else if (flying && /Digit[1-6]/.test(e.code)) stop();
  });
}
