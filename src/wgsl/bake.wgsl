// ---------- startup bakes + per-frame compute ----------
const NSCHOOL = 10u;
const PER_SCHOOL = 448u;

// ===== noise volume: 128^3, period 32 cells of 4 texels =====
@group(1) @binding(0) var noiseOut: texture_storage_3d<rgba8unorm, write>;
fn gradAt(c: vec3i, seed: u32) -> vec3f {
  let cc = vec3u((c % 32 + 32) % 32);
  let h = hashu(cc.x + cc.y * 32u + cc.z * 1024u + seed * 40503u);
  let z = rnd(h) * 2.0 - 1.0; let a = rnd(h ^ 0x9e3779b9u) * 6.2832; let r = sqrt(1.0 - z * z);
  return vec3f(r * cos(a), r * sin(a), z);
}
fn gnoise(p: vec3f, seed: u32) -> f32 {
  let i = vec3i(floor(p)); let f = fract(p);
  let w = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  var acc = 0.0;
  for (var k = 0; k < 8; k++) {
    let o = vec3i(k & 1, (k >> 1) & 1, (k >> 2) & 1);
    let g = gradAt(i + o, seed);
    let d = dot(g, f - vec3f(o));
    let wx = select(1.0 - w.x, w.x, o.x == 1); let wy = select(1.0 - w.y, w.y, o.y == 1); let wz = select(1.0 - w.z, w.z, o.z == 1);
    acc += d * wx * wy * wz;
  }
  return acc;
}
fn worley(p: vec3f) -> vec2f {
  let i = vec3i(floor(p)); let f = fract(p);
  var d1 = 9.0; var d2 = 9.0;
  for (var k = 0; k < 27; k++) {
    let o = vec3i(k % 3 - 1, (k / 3) % 3 - 1, k / 9 - 1);
    let cc = vec3u(((i + o) % 32 + 32) % 32);
    let h = hashu(cc.x * 7u + cc.y * 1931u + cc.z * 70241u + 99u);
    let pt = vec3f(o) + vec3f(rnd(h), rnd(h + 1u), rnd(h + 2u)) - f;
    let d = dot(pt, pt);
    if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) { d2 = d; }
  }
  return vec2f(sqrt(d1), sqrt(d2) - sqrt(d1));
}
@compute @workgroup_size(4, 4, 4) fn bakeNoise(@builtin(global_invocation_id) id: vec3u) {
  let p = (vec3f(id) + 0.5) / 4.0;
  let a = gnoise(p, 1u) * 0.95 + 0.5;
  let b = gnoise(p, 2u) * 0.95 + 0.5;
  let w = worley(p);
  textureStore(noiseOut, id, vec4f(sat(a), sat(b), sat(w.x), sat(w.y * 1.5)));
}

// ===== galleon =====
const SDIM = vec3u(640u, 384u, 208u);
fn hb(x: f32, y: f32) -> f32 { // half beam of the hull at station x, height y
  let t = x / 28.0;
  var plan = 6.4 * (1.0 - pow(sat(t), 1.8));
  plan *= 1.0 - 0.28 * pow(sat(-t), 2.0);
  let sec = pow(sat((y + 7.6) / 5.2), 0.5);
  return plan * sec * (1.0 - min(0.045 * max(y + 1.0, 0.0), 0.2));
}
fn topY(x: f32) -> f32 { let t = x / 28.0; return select(select(select(1.15, 3.95, x > 14.0), 4.35, x < -12.0), 7.25, x < -20.0) + select(1.2, 1.5, t < 0.0) * t * t * t * t + 1.1 * t * t; }
fn hullOuter(q: vec3f) -> f32 {
  // wales: raised strakes along the hull
  let wale = 0.12 * max(max(1.0 - abs(q.y + 0.9) * 6.0, 1.0 - abs(q.y + 3.1) * 6.0), 1.0 - abs(q.y - 1.0) * 7.0);
  let tr = -28.0 - 0.035 * q.z * q.z - 0.06 * max(q.y, 0.0);
  return max(max((abs(q.z) - hb(q.x, q.y) - max(wale, 0.0)) * 0.75, max(q.x - 28.0, tr - q.x)), max(-7.4 - q.y, q.y - topY(q.x)));
}
fn hullInner(q: vec3f) -> f32 {
  return max(max((abs(q.z) - hb(q.x, q.y) + 0.38) * 0.75, max(q.x - 27.4, -27.62 - q.x)), -6.95 - q.y);
}
fn bx(q: vec3f, lo: vec3f, hi: vec3f) -> f32 { return sdBox(q - (lo + hi) * 0.5, (hi - lo) * 0.5); }
fn cylY(q: vec3f, c: vec3f, r: f32, h: f32) -> f32 { let d = vec2f(length(q.xz - c.xz) - r, abs(q.y - c.y) - h); return min(max(d.x, d.y), 0.0) + length(max(d, vec2f(0.0))); }
// transverse bulkhead at x=xc spanning y0..y1 with a doorway |z-dz|<dw, 2.3 m high
fn bulk(q: vec3f, xc: f32, y0: f32, y1: f32, dz: f32, dw: f32) -> f32 {
  let w = bx(q, vec3f(xc - 0.11, y0, -8.0), vec3f(xc + 0.11, y1, 8.0));
  return max(w, -bx(q, vec3f(xc - 0.5, y0 - 0.2, dz - dw), vec3f(xc + 0.5, y0 + min(y1 - y0 - 0.35, 2.6), dz + dw)));
}
fn rep(x: f32, s: f32, lo: f32, hi: f32) -> f32 { return x - clamp(round(x / s), lo, hi) * s; }
fn shipSDF(q: vec3f) -> f32 {
  let ho = hullOuter(q);
  if (ho > 2.6 && q.y < 0.5) { return 2.5; }
  let hi = hullInner(q);
  let az = abs(q.z);
  let n1 = nz(q * 0.9).r - 0.5; let n2 = nz(q * 0.33 + 4.0).g - 0.5;
  // ---- shell with openings
  var cut = 1e3;
  cut = min(cut, sdBox(vec3f(rep(q.x + 9.5, 3.5, 0.0, 6.0), q.y + 1.9, az - 6.0), vec3f(0.45, 0.4, 3.0)));        // gun ports
  cut = min(cut, sdBox(vec3f(rep(q.x + 23.5, 6.0, 0.0, 1.0), q.y + 1.9, az - 6.0), vec3f(0.4, 0.35, 3.0)));       // aft cabin ports
  cut = min(cut, sdBox(vec3f(q.x + 28.0, q.y - 1.65, rep(q.z, 1.6, -2.0, 2.0)), vec3f(1.2, 0.75, 0.5)));          // great cabin stern windows
  cut = min(cut, sdBox(vec3f(q.x + 28.0, q.y - 4.75, rep(q.z, 1.7, -1.0, 1.0)), vec3f(1.2, 0.6, 0.5)));           // poop cabin windows
  cut = min(cut, sdBox(vec3f(q.x + 28.0, q.y + 1.9, az - 1.6), vec3f(1.2, 0.4, 0.45)));                           // stern chasers
  cut = min(cut, sdBox(vec3f(rep(q.x + 24.5, 2.2, 0.0, 1.0), q.y - 1.7, az - 5.0), vec3f(0.6, 0.6, 3.0)));        // quarter gallery windows
  cut = min(cut, sdBox(vec3f(rep(q.x + 25.0, 1.9, 0.0, 2.0), q.y - 4.8, az - 5.0), vec3f(0.5, 0.55, 3.0)));         // poop cabin side windows
  cut = min(cut, sdEll(q - vec3f(5.0, -4.7, -5.8), vec3f(3.2, 2.5, 3.0)) + n2 * 2.4 + n1 * 0.5);                  // port-side breach into the hold
  cut = min(cut, sdEll(q - vec3f(20.5, -1.4, 3.6), vec3f(2.4, 1.9, 2.6)) + n2 * 1.8);                             // starboard bow breach
  var d = max(max(ho, -hi), -cut);
  // ribs (frames) survive in the breaches
  let rx = rep(q.x, 1.4, -19.0, 19.0);
  let ribs = max(max(ho, -(hi + 0.26)), abs(rx) - 0.11);
  d = min(d, max(ribs, -(sdEll(q - vec3f(4.2, -4.9, -6.0), vec3f(1.5, 1.5, 3.0)) + n1 * 0.8)));
  // open gun-port lids, stern gallery with rail, quarter-gallery roofs
  {
    let lx = rep(q.x + 9.5, 3.5, 0.0, 6.0);
    let hbx = hb(q.x - lx, -1.4);
    var lq = vec3f(lx, q.y + 1.42, az - hbx - 0.1);
    let r2 = rot2(-1.35) * lq.zy; lq = vec3f(lq.x, r2.y, r2.x);
    d = min(d, sdBox(lq - vec3f(0.0, 0.0, 0.42), vec3f(0.5, 0.05, 0.42)));
    d = min(d, bx(q, vec3f(-29.3, 0.35, -4.3), vec3f(-27.8, 0.6, 4.3)));
    d = min(d, sdBox(vec3f(q.x + 29.2, q.y - 1.05, rep(q.z, 0.6, -7.0, 7.0)), vec3f(0.08, 0.5, 0.08)));
    d = min(d, bx(q, vec3f(-29.32, 1.5, -4.3), vec3f(-29.08, 1.68, 4.3)));
    d = min(d, bx(q, vec3f(-29.0, 2.9, -4.5), vec3f(-27.8, 3.15, 4.5)));
    d = min(d, bx(q, vec3f(-29.2, 5.75, -3.6), vec3f(-27.8, 6.0, 3.6)));
    d = min(d, bx(vec3f(q.x, q.y, az), vec3f(-26.2, 2.75, 4.3), vec3f(-21.2, 3.0, 5.6)));
    d = min(d, bx(vec3f(q.x, q.y, az), vec3f(-26.2, 0.3, 4.3), vec3f(-21.2, 0.55, 5.6)));
  }
  // keel, stem, rudder
  d = min(d, bx(q, vec3f(-27.5, -8.0, -0.22), vec3f(25.0, -7.2, 0.22)));
  d = min(d, bx(q, vec3f(-29.9, -7.4, -0.17), vec3f(-28.0, -0.8, 0.17)));
  // ---- decks (clipped to hull) with hatches, beams beneath
  var hatch = 1e3;
  hatch = min(hatch, bx(q, vec3f(2.5, -0.6, -1.7), vec3f(6.5, 0.6, 1.7)));            // main hatch (weather deck)
  hatch = min(hatch, bx(q, vec3f(9.4, -3.9, -1.3), vec3f(12.0, 0.6, 1.3)));           // fore hatch: weather + gun deck
  hatch = min(hatch, bx(q, vec3f(-10.6, -3.9, -1.2), vec3f(-8.2, 0.6, 1.2)));         // aft companion: weather + gun deck
  hatch = min(hatch, bx(q, vec3f(2.8, -3.9, -1.5), vec3f(6.2, -2.7, 1.5)));           // gun deck -> hold
  hatch = min(hatch, bx(q, vec3f(-24.6, 2.6, -1.0), vec3f(-22.4, 3.8, 1.0)));         // skylight over great cabin
  hatch = min(hatch, sdEll(q - vec3f(20.0, 2.8, 2.2), vec3f(2.4, 1.2, 2.0)) + n2 * 1.6); // collapsed forecastle deck
  hatch = min(hatch, sdEll(q - vec3f(-4.0, 0.0, -3.4), vec3f(2.2, 0.8, 1.6)) + n2 * 1.5); // rotted weather deck
  // rotted-through deck patches (continuous field, no per-cell discontinuities)
  hatch = min(hatch, max((0.71 - nz(q * vec3f(0.35, 0.0, 1.1) + 3.0).r) * 0.9, abs(q.y - 1.4) - 2.0) + 0.0 * abs(q.y));
  var decks = 1e3;
  decks = min(decks, abs(q.y + 6.3) - 0.12);
  decks = min(decks, abs(q.y + 3.3) - 0.12);
  decks = min(decks, abs(q.y) - 0.12);
  decks = min(decks, max(abs(q.y - 2.8) - 0.12, 14.0 - q.x));
  decks = min(decks, max(abs(q.y - 3.2) - 0.12, q.x + 12.0));
  decks = min(decks, max(abs(q.y - 6.1) - 0.12, q.x + 20.0));
  var beams = 1e3;
  let bxr = abs(rep(q.x, 1.4, -19.0, 19.0) - 0.7) - 0.1;
  beams = min(beams, max(bxr, abs(q.y + 3.56) - 0.15));
  beams = min(beams, max(bxr, abs(q.y + 0.26) - 0.15));
  beams = min(beams, max(max(bxr, abs(q.y - 2.94) - 0.15), q.x + 12.0));
  d = min(d, max(max(min(decks, beams), ho), -hatch));
  // ---- bulkheads / rooms
  var walls = 1e3;
  walls = min(walls, bulk(q, 14.0, 0.0, 2.8, 0.0, 1.1));          // forecastle
  walls = min(walls, bulk(q, -12.0, 0.0, 3.2, 0.0, 1.1));         // wardroom front
  walls = max(walls, -sdBox(vec3f(q.x + 12.0, q.y - 1.8, az - 3.0), vec3f(0.5, 0.5, 0.55)));
  walls = min(walls, bulk(q, -20.0, 0.0, 3.2, 0.0, 1.1));         // great cabin
  walls = min(walls, bulk(q, -20.0, 3.2, 6.1, 0.0, 1.1));         // poop cabin
  walls = min(walls, bulk(q, -14.0, -3.3, 0.0, 0.0, 1.1));        // gun deck aft
  walls = min(walls, bulk(q, 13.0, -3.3, 0.0, 0.0, 1.1));         // gun deck fore
  walls = min(walls, bulk(q, -12.0, -6.3, -3.3, 0.0, 1.1));       // hold aft
  walls = min(walls, bulk(q, 12.0, -6.3, -3.3, 0.0, 1.1));        // hold fore
  // aft gun-deck corridor with four cabins
  var corr = max(abs(az - 1.4) - 0.1, max(q.x + 14.0, max(-27.5 - q.x, max(abs(q.y + 1.65) - 1.65, 0.0))));
  corr = max(corr, -sdBox(vec3f(rep(q.x + 17.5, 6.0, -1.0, 0.0), q.y + 2.15, az - 1.4), vec3f(0.85, 1.2, 0.5)));
  walls = min(walls, corr);
  walls = min(walls, max(bx(q, vec3f(-20.8, -3.3, -8.0), vec3f(-20.6, 0.0, 8.0)), 1.4 - az));
  d = min(d, max(walls, ho));
  // ---- stairs to quarterdeck and forecastle (both sides)
  {
    let sx = clamp((-8.6 - q.x) / 3.4, 0.0, 1.0);
    let st = max(bx(vec3f(q.x, q.y, az), vec3f(-12.0, 0.0, 3.3), vec3f(-8.6, 3.2, 4.4)), q.y - (floor(sx * 8.0) + 1.0) * 0.4);
    let fx = clamp((q.x - 10.8) / 3.2, 0.0, 1.0);
    let ft = max(bx(vec3f(q.x, q.y, az), vec3f(10.8, 0.0, 2.6), vec3f(14.0, 2.8, 3.7)), q.y - (floor(fx * 7.0) + 1.0) * 0.4);
    d = min(d, max(min(st, ft), ho));
  }
  // balustrades at castle breaks, taffrail lanterns
  d = min(d, max(min(sdBox(vec3f(q.x + 12.0, q.y - 3.8, rep(q.z, 0.7, -4.0, 4.0)), vec3f(0.1, 0.55, 0.1)), sdBox(q - vec3f(-12.0, 4.35, 0.0), vec3f(0.14, 0.1, 3.2))), az - 3.2));
  d = min(d, max(min(sdBox(vec3f(q.x - 14.0, q.y - 3.35, rep(q.z, 0.7, -4.0, 4.0)), vec3f(0.1, 0.5, 0.1)), sdBox(q - vec3f(14.0, 3.9, 0.0), vec3f(0.14, 0.1, 3.2))), az - 3.2));
  {
    let lq = vec3f(q.x + 27.6, q.y - 7.25, rep(q.z, 2.3, -1.0, 1.0));
    d = min(d, min(sdBox(lq - vec3f(0.0, 0.45, 0.0), vec3f(0.07, 0.45, 0.07)), sdBox(lq - vec3f(0.0, 1.25, 0.0), vec3f(0.3, 0.38, 0.3)) - 0.05));
  }
  // ---- masts, tops, yards, bowsprit
  d = min(d, max(sdCapsule(q, vec3f(0.0, -7.0, 0.0), vec3f(0.0, 31.0, 0.0), 0.6 - 0.011 * (q.y + 7.0)), q.y - 29.5 - n1 * 1.5));
  d = min(d, max(sdCapsule(q, vec3f(16.0, -6.5, 0.0), vec3f(16.9, 26.0, 0.0), 0.52 - 0.01 * (q.y + 6.5)), q.y - 23.0 - n1 * 2.5));
  d = min(d, max(sdCapsule(q, vec3f(-16.0, -3.3, 0.0), vec3f(-16.0, 20.0, 0.0), 0.42 - 0.007 * (q.y + 3.3)), q.y - 18.5 - n1 * 2.0));
  d = min(d, sdCapsule(q, vec3f(-15.6, 18.4, 0.3), vec3f(-4.0, 6.5, 6.8), 0.26));                // fallen mizzen topmast leaning on the main yard
  d = min(d, cylY(q, vec3f(0.0, 17.5, 0.0), 1.9, 0.16));
  d = min(d, cylY(q, vec3f(0.0, 26.5, 0.0), 1.1, 0.12));
  d = min(d, cylY(q, vec3f(16.6, 15.0, 0.0), 1.6, 0.15));
  d = min(d, cylY(q, vec3f(-16.0, 12.5, 0.0), 1.3, 0.13));
  d = min(d, sdCapsule(q, vec3f(0.0, 15.0, -9.5), vec3f(0.6, 16.4, 9.5), 0.3));
  d = min(d, sdCapsule(q, vec3f(0.2, 24.0, -6.5), vec3f(0.0, 24.6, 6.5), 0.2));
  d = min(d, sdCapsule(q, vec3f(16.5, 13.5, -8.0), vec3f(16.4, 12.0, 8.0), 0.26));
  d = min(d, sdCapsule(q, vec3f(-16.0, 10.5, -6.0), vec3f(-15.8, 9.2, 6.0), 0.2));
  d = min(d, sdCapsule(q, vec3f(4.0, 0.4, -4.2), vec3f(12.5, 0.36, 3.2), 0.2));                 // yard fallen on deck
  d = min(d, sdCapsule(q, vec3f(24.5, 1.5, 0.0), vec3f(33.4, 5.0, 0.0), 0.42 - 0.02 * (q.x - 24.5)));
  d = min(d, max(max(az - 1.7 * (1.0 - sat((q.x - 26.0) / 6.0)), abs(q.y - 0.9 - (q.x - 26.0) * 0.25) - 0.3), max(26.0 - q.x, q.x - 31.5)));
  // ---- deck furniture
  d = min(d, min(cylY(q, vec3f(8.0, 0.6, 0.0), 0.5, 0.6), cylY(q, vec3f(8.0, 1.25, 0.0), 0.75, 0.12)));     // capstan
  {
    let wq = q - vec3f(-14.2, 4.45, 0.0);
    let ring = length(vec2f(length(wq.yz) - 0.75, wq.x)) - 0.1;
    let sp = min(sdBox(wq, vec3f(0.07, 0.75, 0.07)), sdBox(wq, vec3f(0.07, 0.07, 0.75)));
    d = min(d, min(min(ring, sp), bx(q, vec3f(-14.5, 3.2, -0.14), vec3f(-14.3, 4.4, 0.14))));               // wheel
  }
  // cannons on carriages at every other gun port (the rest broke loose), leaving open ports to swim through
  {
    let cx = rep(q.x + 9.5, 7.0, 0.0, 3.0);
    let hbx = hb(q.x - cx, -2.0);
    let cq = vec3f(cx, q.y, az);
    let barrel = sdCapsule(cq, vec3f(0.0, -2.05, hbx - 2.3), vec3f(0.0, -1.95, hbx + 0.25), 0.2 + 0.05 * sat((hbx - 1.0 - az) / 1.5));
    let carr = bx(cq, vec3f(-0.38, -3.2, hbx - 2.3), vec3f(0.38, -2.3, hbx - 0.9));
    d = min(d, min(barrel, carr));
  }
  // great cabin: table, benches, chest, shelves; wardroom table
  d = min(d, bx(q, vec3f(-25.4, 0.95, -0.9), vec3f(-22.0, 1.08, 0.9)));
  d = min(d, sdBox(vec3f(abs(q.x + 23.7) - 1.45, q.y - 0.5, az - 0.7), vec3f(0.09, 0.5, 0.09)));
  d = min(d, sdBox(vec3f(q.x + 23.7, q.y - 0.3, az - 1.5), vec3f(1.3, 0.3, 0.2)));
  d = min(d, bx(q, vec3f(-27.0, 0.1, -3.4), vec3f(-25.9, 0.9, -2.6)) - 0.04);
  d = min(d, max(bx(q, vec3f(-20.6, 0.1, 1.6), vec3f(-20.1, 2.9, 3.8)), -sdBox(vec3f(q.x + 20.5, rep(q.y - 0.5, 0.7, 0.0, 3.0), q.z - 2.7), vec3f(0.3, 0.26, 0.95))));
  d = min(d, bx(q, vec3f(-17.6, 0.9, -1.0), vec3f(-14.4, 1.02, 1.0)));
  d = min(d, sdBox(vec3f(abs(q.x + 16.0) - 1.4, q.y - 0.5, az - 0.8), vec3f(0.08, 0.5, 0.08)));
  // hold cargo: barrels and crates on a jittered grid, aisle down the middle. Each point checks its own
  // cell and the neighbouring ones, so the field stays a true distance where objects sit near cell edges.
  if (q.y < -2.6 && abs(q.x) < 13.0) {
    let cs = 1.45;
    let c0 = vec2f(round(q.x / cs), round(q.z / cs));
    var cargo = 1e3;
    for (var k = 0; k < 9; k++) {
      let ci = c0 + vec2f(f32(k % 3 - 1), f32(k / 3 - 1));
      let hh = hash12(ci + 7.3);
      if (abs(ci.y) < 0.5 || hh <= 0.35 || abs(ci.x) > 7.5) { continue; }
      let lp = vec3f(q.x - ci.x * cs + (hash12(ci + 1.1) - 0.5) * 0.2, q.y + 6.18, q.z - ci.y * cs + (hash12(ci + 2.2) - 0.5) * 0.2);
      var o: f32;
      if (hh > 0.7) {
        o = cylY(lp, vec3f(0.0, 0.6, 0.0), 0.44 + 0.05 * cos(lp.y * 2.6 - 1.56), 0.6);
        if (hh > 0.88) { o = min(o, cylY(lp, vec3f(0.0, 1.8, 0.0), 0.42, 0.58)); }
      } else { o = sdBox(lp - vec3f(0.0, 0.48, 0.0), vec3f(0.47, 0.48, 0.47)) - 0.015; }
      cargo = min(cargo, o);
    }
    d = min(d, max(cargo, hi + 0.1));
  }
  // stanchions down the centreline of gun deck and hold
  d = min(d, max(sdBox(vec3f(rep(q.x - 3.5, 7.0, -3.0, 1.0), q.y + 3.3, q.z), vec3f(0.14, 3.0, 0.14)), ho));
  // weathering
  return d + n1 * 0.012 + n2 * 0.015;
}
@group(1) @binding(0) var<storage, read_write> shipB: array<u32>;
@compute @workgroup_size(4, 4, 4) fn bakeShip(@builtin(global_invocation_id) id: vec3u) {
  if (id.x >= SDIM.x / 2u || id.y >= SDIM.y || id.z >= SDIM.z) { return; }
  let vs = SSZ / vec3f(SDIM);
  let p0 = SMIN + (vec3f(f32(id.x * 2u), f32(id.y), f32(id.z)) + 0.5) * vs;
  let a = clamp(shipSDF(p0), -2.0, 2.5);
  let b = clamp(shipSDF(p0 + vec3f(vs.x, 0.0, 0.0)), -2.0, 2.5);
  shipB[id.x + id.y * (SDIM.x / 2u) + id.z * (SDIM.x / 2u) * SDIM.y] = pack2x16float(vec2f(a, b));
}
// sky visibility (cosine-weighted cone marches through the baked ship volume), quarter resolution
@group(1) @binding(0) var shipAOut: texture_storage_3d<rgba8unorm, write>;
@compute @workgroup_size(4, 4, 4) fn bakeShipA(@builtin(global_invocation_id) id: vec3u) {
  let dim = SDIM / 4u;
  if (any(id >= dim)) { return; }
  let p = SMIN + (vec3f(id) + 0.5) / vec3f(dim) * SSZ;
  var acc = 0.0; var ws = 0.0;
  for (var k = 0u; k < 20u; k++) {
    let h = hashu(k * 977u + 13u);
    let z = 1.0 - 1.15 * (f32(k) + 0.5) / 20.0;             // slightly below the horizon too
    let a = f32(k) * 2.39996; let r = sqrt(max(1.0 - z * z, 0.0));
    let dl = vec3f(r * cos(a), z, r * sin(a));
    var t = 0.25; var vis = 1.0;
    for (var s = 0; s < 28; s++) {
      let q = p + dl * t;
      if (any(q < SMIN) || any(q > SMIN + SSZ)) { break; }
      let dd = textureSampleLevel(shipT, smpC, (q - SMIN) / SSZ, 0.0).r;
      if (dd < 0.03) { vis = 0.0; break; }
      t += max(dd, 0.1);
    }
    let w = max(z, 0.0) + 0.25;
    acc += vis * w; ws += w;
    _ = h;
  }
  textureStore(shipAOut, id, vec4f(acc / ws, 0.0, 0.0, 1.0));
}
// coarse ship distance field for camera collision (0.25 m)
@group(1) @binding(0) var<storage, read_write> colOut: array<f32>;
@compute @workgroup_size(4, 4, 4) fn bakeCol(@builtin(global_invocation_id) id: vec3u) {
  let dim = vec3u(256u, 152u, 80u);
  if (any(id >= dim)) { return; }
  colOut[id.x + id.y * dim.x + id.z * dim.x * dim.y] = textureSampleLevel(shipT, smpC, (vec3f(id) + 0.5) / vec3f(dim), 0.0).r;
}

// ===== streamed terrain volume =====
// A slab is a box of voxel columns [ox, ox+sx) x [oz, oz+sz) in world voxel coordinates.
// Pass 1 evaluates the raw field (with a 1-voxel border) into a scratch buffer, pass 2
// normalises it by its gradient (a good distance estimate) and stores it toroidally.
struct Slab { o: vec4i, };   // ox, oz, sx, sz
@group(1) @binding(0) var<storage, read_write> rawS: array<f32>;
@group(1) @binding(1) var<uniform> sl: Slab;
@group(1) @binding(2) var sdfOut: texture_storage_3d<r32float, write>;
@compute @workgroup_size(8, 8, 1) fn slabRaw(@builtin(global_invocation_id) id: vec3u) {
  let bxs = u32(sl.o.z) + 2u; let bzs = u32(sl.o.w) + 2u;
  if (id.x >= bxs || id.y >= bzs) { return; }
  let wx = (f32(sl.o.x + i32(id.x) - 1) + 0.5) * VOX;
  let wz = (f32(sl.o.y + i32(id.y) - 1) + 0.5) * VOX;
  let w = worldH(vec2f(wx, wz));
  let base = (id.x + id.y * bxs) * u32(VNY);
  for (var y = 0u; y < u32(VNY); y++) {
    let wy = VY0 + (f32(y) + 0.5) * VOX;
    var d = wy - w.h;
    if (abs(d) < 24.0 || length(vec2f(wx, wz) - GROTTO_C.xz) < 70.0 || length(vec2f(wx, wz) - SEAMT_C) < 150.0) { d = terrainField(vec3f(wx, wy, wz), w); }
    rawS[base + y] = clamp(d, -40.0, 40.0);
  }
}
fn rawAtS(x: i32, y: i32, z: i32) -> f32 {
  let bxs = sl.o.z + 2;
  let yy = clamp(y, 0, i32(VNY) - 1);
  return rawS[u32((x + z * bxs) * i32(VNY) + yy)];
}
@compute @workgroup_size(4, 8, 4) fn slabNorm(@builtin(global_invocation_id) id: vec3u) {
  if (id.x >= u32(sl.o.z) || id.y >= u32(VNY) || id.z >= u32(sl.o.w)) { return; }
  let x = i32(id.x) + 1; let y = i32(id.y); let z = i32(id.z) + 1;
  let f = rawAtS(x, y, z);
  let g = vec3f(rawAtS(x + 1, y, z) - rawAtS(x - 1, y, z), rawAtS(x, y + 1, z) - rawAtS(x, y - 1, z), rawAtS(x, y, z + 1) - rawAtS(x, y, z - 1)) / (2.0 * VOX);
  let d = clamp(f / max(length(g), 0.35), -16.0, 16.0);
  let tx = ((sl.o.x + i32(id.x)) % i32(VNX) + i32(VNX)) % i32(VNX);
  let tz = ((sl.o.y + i32(id.z)) % i32(VNX) + i32(VNX)) % i32(VNX);
  textureStore(sdfOut, vec3i(tx, y, tz), vec4f(d, 0.0, 0.0, 0.0));
}

// ===== sun shadow maps (light-space first-hit depth) =====
@group(1) @binding(0) var shadowOut: texture_storage_2d<rgba16float, write>;
struct ShB { c: vec4f, r: vec4u, };   // light-space centre xyz, extent; rows [r.x, r.y)
@group(1) @binding(1) var<uniform> shb: ShB;
fn lightBasis() -> mat2x3f { let ly = normalize(cross(LDIR, vec3f(1.0, 0.0, 0.0))); return mat2x3f(cross(ly, LDIR), ly); }
fn shadowRayFrom(o0: vec3f, shipOnly: bool) -> f32 {
  var o = o0 + LDIR * ((8.0 - o0.y) / LDIR.y);
  var t = 0.0;
  for (var i = 0; i < 320; i++) {
    let p = o - LDIR * t;
    if (p.y < VY0) { break; }
    if (!shipOnly && (p.x < u.win.x + 2.0 || p.z < u.win.y + 2.0 || p.x > u.win.z - 2.0 || p.z > u.win.w - 2.0)) { break; }
    var d: f32;
    if (shipOnly) { d = sdShipL(shipLocal(p)); } else { d = mapD(p); }
    if (d < 0.02) { return dot(p, LDIR); }
    t += max(d * 0.8, 0.02);
  }
  return -1e4;
}
@compute @workgroup_size(8, 8, 1) fn bakeShadow(@builtin(global_invocation_id) id: vec3u) {
  let y = id.y + shb.r.x;
  if (id.x >= 1024u || y >= shb.r.y) { return; }
  let B = lightBasis();
  let uv = (vec2f(f32(id.x), f32(y)) + 0.5) / 1024.0 - 0.5;
  textureStore(shadowOut, vec2u(id.x, y), vec4f(shadowRayFrom(shb.c.xyz + B[0] * uv.x * SHE + B[1] * uv.y * SHE, false), 0.0, 0.0, 1.0));
}
@compute @workgroup_size(8, 8, 1) fn bakeShadow2(@builtin(global_invocation_id) id: vec3u) {
  if (id.x >= 2048u || id.y >= 2048u) { return; }
  let B = lightBasis();
  let uv = (vec2f(id.xy) + 0.5) / 2048.0 - 0.5;
  let c = SHIP_C + vec3f(0.0, 4.0, 0.0);
  textureStore(shadowOut, id.xy, vec4f(shadowRayFrom(c + B[0] * uv.x * SH2 + B[1] * uv.y * SH2, true), 0.0, 0.0, 1.0));
}

// ===== caustic texture (tileable) + mips =====
@group(1) @binding(0) var cOut: texture_storage_2d<rgba8unorm, write>;
@compute @workgroup_size(8, 8, 1) fn bakeCaustic(@builtin(global_invocation_id) id: vec3u) {
  if (id.x >= 512u || id.y >= 512u) { return; }
  let uv = (vec2f(id.xy) + 0.5) / 512.0;
  // tileable voronoi edges, 9x9 cells, warped
  let N = 9.0;
  let wp = uv * N;
  var d1 = 9.0; var d2 = 9.0;
  let ic = floor(wp);
  for (var k = 0; k < 25; k++) {
    let o = vec2f(f32(k % 5 - 2), f32(k / 5 - 2));
    let c = ic + o;
    let cw = (c % N + N) % N;
    let h = hashu(u32(cw.x) * 73u + u32(cw.y) * 9277u + 5u);
    let pt = c + 0.5 + 0.38 * vec2f(sin(rnd(h) * 6.28), cos(rnd(h + 1u) * 6.28)) * vec2f(1.0, 0.9);
    let d = length(pt - wp);
    if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) { d2 = d; }
  }
  let e = d2 - d1;
  let c = exp(-e * 9.0) * 0.85 + exp(-e * 30.0) * 0.6;
  // smooth tileable noise for light shafts (from noise volume slice: period 32 -> tile)
  let s = nz(vec3f(uv * 32.0, 4.0)).r;
  let s2 = nz(vec3f(uv * 32.0 * 2.0, 9.0)).g;
  textureStore(cOut, id.xy, vec4f(sat(c), sat(s * 0.75 + s2 * 0.25), 0.0, 1.0));
}
@group(1) @binding(0) var mipSrc: texture_2d<f32>;
@group(1) @binding(1) var mipDst: texture_storage_2d<rgba8unorm, write>;
@compute @workgroup_size(8, 8, 1) fn mip2d(@builtin(global_invocation_id) id: vec3u) {
  let dim = textureDimensions(mipDst);
  if (id.x >= dim.x || id.y >= dim.y) { return; }
  let b = vec2i(id.xy) * 2;
  let v = textureLoad(mipSrc, b, 0) + textureLoad(mipSrc, b + vec2i(1, 0), 0) + textureLoad(mipSrc, b + vec2i(0, 1), 0) + textureLoad(mipSrc, b + vec2i(1, 1), 0);
  textureStore(mipDst, id.xy, v * 0.25);
}
@group(1) @binding(0) var mip3Src: texture_3d<f32>;
@group(1) @binding(1) var mip3Dst: texture_storage_3d<rgba8unorm, write>;
@compute @workgroup_size(4, 4, 4) fn mip3d(@builtin(global_invocation_id) id: vec3u) {
  let dim = textureDimensions(mip3Dst);
  if (any(id >= dim)) { return; }
  let b = vec3i(id) * 2;
  var v = vec4f(0.0);
  for (var k = 0; k < 8; k++) { v += textureLoad(mip3Src, b + vec3i(k & 1, (k >> 1) & 1, (k >> 2) & 1), 0); }
  textureStore(mip3Dst, id, v * 0.125);
}

// ===== placement: 32 m tiles streamed around the camera =====
struct Prop { p: vec4f, n: vec4f, };
const TILE = 32.0; const TN = 11u;
struct PlaceP { cls: u32, slots: u32, ntiles: u32, seed: u32, t: array<vec4i, 24>, };   // t: tile x, tile z
@group(1) @binding(0) var<storage, read_write> props: array<Prop>;
@group(1) @binding(1) var<uniform> pp: PlaceP;

// exact scene distance for placement: terrain evaluated from the world function (not the streamed
// volume, which may not cover this tile yet), plus set pieces
fn mapX(p: vec3f) -> f32 {
  var d = terrainField(p, worldH(p.xz)) * 0.7;
  let qs = p - SHIP_C - vec3f(0.0, 11.0, 0.0);
  if (dot(qs, qs) < 42.0 * 42.0) { d = min(d, sdShipL(shipLocal(p))); }
  let qf = p - FLUKE_C - vec3f(0.0, 11.0, 0.0);
  if (dot(qf, qf) < 24.0 * 24.0) { d = min(d, sdFluke(p).x); }
  for (var i = 0u; i < 6u; i++) {
    let c = mon.m[i];
    let q0 = p - vec3f(c.x, c.y + MONR[i].y, c.z);
    if (dot(q0, q0) < MONR[i].x * MONR[i].x) { let q1 = p - c.xyz; let rq = rot2(c.w) * q1.xz; d = min(d, sdMonument(i, vec3f(rq.x, q1.y, rq.y), p)); }
  }
  return d;
}
fn gradD(p: vec3f) -> vec3f {
  let e = 0.2;
  return nrmz(vec3f(mapX(p + vec3f(e, 0, 0)) - mapX(p - vec3f(e, 0, 0)), mapX(p + vec3f(0, e, 0)) - mapX(p - vec3f(0, e, 0)), mapX(p + vec3f(0, 0, e)) - mapX(p - vec3f(0, 0, e))), vec3f(0.0, 1.0, 0.0));
}
fn groundBelow(x: f32, z: f32, y0: f32) -> vec4f {
  var p = vec3f(x, y0, z);
  if (mapX(p) < 0.3) { return vec4f(0.0, 0.0, 0.0, -1.0); }
  for (var i = 0; i < 200; i++) {
    let d = mapX(p);
    if (d < 0.03) { return vec4f(p, 1.0); }
    p.y -= max(d * 0.85, 0.02);
    if (p.y < VY0 + 2.0) { break; }
  }
  return vec4f(0.0, 0.0, 0.0, -1.0);
}
@compute @workgroup_size(64) fn place(@builtin(global_invocation_id) id: vec3u) {
  let ti = id.x / pp.slots; let k = id.x % pp.slots;
  if (ti >= pp.ntiles) { return; }
  let tc = pp.t[ti].xy;
  let slotTile = u32(((tc.y % i32(TN)) + i32(TN)) % i32(TN)) * TN + u32(((tc.x % i32(TN)) + i32(TN)) % i32(TN));
  let idx = slotTile * pp.slots + k;
  var out: Prop; out.p = vec4f(0.0); out.n = vec4f(0.0, 1.0, 0.0, 0.0);
  let tseed = hashu((u32(tc.x + 4096) * 73856093u) ^ (u32(tc.y + 4096) * 19349663u) ^ (pp.cls * 83492791u));
  let t0 = vec2f(tc) * TILE;
  for (var a = 0u; a < 6u; a++) {
    let h = hashu(tseed + k * 7919u + a * 104729u);
    let r1 = rnd(h); let r2 = rnd(h + 1u); let r4 = rnd(h + 3u);
    var xz = t0 + vec2f(r1, r2) * TILE;
    if (pp.cls == 0u) {  // kelp grows in holdfast clumps of ~6 stipes
      let hc = hashu(tseed + (k / 6u) * 31337u + a * 7u);
      xz = t0 + vec2f(rnd(hc), rnd(hc + 1u)) * TILE + vec2f(cos(r1 * 6.2832), sin(r1 * 6.2832)) * (0.6 + r2 * 3.0);
    }
    let w = worldH(xz);
    // biome gates
    let dShip = shipFootW(xz); let dFl = length(xz - FLUKE_C.xz);
    if (pp.cls != 5u && (dShip < 12.0 || dFl < 11.0)) { continue; }
    let pm = rnd(h + 5u);
    switch (pp.cls) {
      case 0u: { if (pm > w.kelp * 1.2 || dShip < 30.0) { continue; } }
      case 1u: { if (pm > 0.15 + 0.85 * w.rock * (1.0 - w.deep)) { continue; } }                    // sea fans on rock
      case 2u: { if (pm > max(w.grass, 0.25 * w.shelf + 0.12 * (1.0 - w.sand))) { continue; } }      // seagrass / turf
      case 3u: { if (pm > 0.1 + 0.5 * w.shelf + 0.3 * w.rock) { continue; } }                        // sponges
      case 4u: { if (pm > w.shelf * 0.9 + 0.08) { continue; } }                                     // coral on the shelves
      case 5u: { if (pm > 0.05 + w.rock * 0.12 + w.deep * 0.4) { continue; } }                      // bubble vents
      default: {}
    }
    let g = groundBelow(xz.x, xz.y, min(w.h + 30.0, -1.0));
    if (g.w < 0.0) { continue; }
    let n = gradD(g.xyz);
    var minNy = array<f32, 6>(0.75, 0.3, 0.6, 0.5, 0.5, 0.3);
    if (n.y < minNy[min(pp.cls, 5u)]) { continue; }
    var s = 1.0;
    if (pp.cls == 0u) {
      var q = g.xyz + vec3f(0.0, 2.0, 0.0);
      var top = -3.0;
      for (var j = 0; j < 64; j++) { let d = mapX(q); if (d < 0.4) { top = q.y; break; } q.y += max(d, 0.3); if (q.y > -3.0) { break; } }
      s = min(select(mix(13.0, 40.0, pow(r4, 0.7)), 60.0, r4 > 0.5), top - g.y - 1.5);
      if (s < 6.0) { continue; }
    } else if (pp.cls == 1u) { s = mix(0.6, 1.5, r4); }
    else if (pp.cls == 2u) { s = mix(0.6, 1.3, r4); }
    else if (pp.cls == 3u) { s = mix(0.9, 2.0, r4 * r4); }
    else if (pp.cls == 4u) { s = mix(0.6, 1.5, r4); }
    out.p = vec4f(g.xyz, s);
    out.n = vec4f(n, rnd(h + 4u));
    break;
  }
  props[idx] = out;
}

// ===== monument ground heights (natural terrain, before levelling) =====
@group(1) @binding(0) var<storage, read_write> monOut: array<vec4f>;
@compute @workgroup_size(8) fn monInit(@builtin(global_invocation_id) id: vec3u) {
  if (id.x >= 8u) { return; }
  if (id.x >= 6u) { monOut[id.x] = vec4f(0.0, -1e4, 0.0, 0.0); return; }
  let m = MONS[id.x];
  monOut[id.x] = vec4f(m.x, worldHx(m.xy, false).h, m.y, m.w);
}
// ===== 5 km overview map: height + biome per 10 m cell (512^2) =====
@group(1) @binding(0) var<storage, read_write> mapOut: array<vec4f>;
@compute @workgroup_size(8, 8, 1) fn bakeMap(@builtin(global_invocation_id) id: vec3u) {
  if (id.x >= 512u || id.y >= 512u) { return; }
  let xz = (vec2f(id.xy) + 0.5) / 512.0 * 2.0 * WORLD_R - WORLD_R;
  let w = worldH(xz);
  mapOut[id.x + id.y * 512u] = vec4f(w.h, w.rock, w.kelp, w.grass + w.shelf * 2.0);
}
// ===== collision block: 32^3 samples (0.8 m) of the streamed field around a point =====
struct ColP { o: vec4f, };
@group(1) @binding(0) var<storage, read_write> colOut2: array<f32>;
@group(1) @binding(1) var<uniform> colp: ColP;
@compute @workgroup_size(4, 4, 4) fn colBlock(@builtin(global_invocation_id) id: vec3u) {
  if (any(id >= vec3u(32u))) { return; }
  let p = colp.o.xyz + (vec3f(id) + 0.5) * VOX;
  // terrain, sculptures and monuments only: the galleon has its own fine collision field, and on this
  // coarse 0.8 m grid its narrow openings (gun ports, gaps between frames) would smear shut
  var d = mapT(p);
  let qf = p - FLUKE_C - vec3f(0.0, 11.0, 0.0);
  if (dot(qf, qf) < 24.0 * 24.0) { d = min(d, sdFluke(p).x); }
  for (var i = 0u; i < 6u; i++) {
    let c = mon.m[i];
    let q0 = p - vec3f(c.x, c.y + MONR[i].y, c.z);
    if (dot(q0, q0) < MONR[i].x * MONR[i].x) { let q1 = p - c.xyz; let rq = rot2(c.w) * q1.xz; d = min(d, sdMonument(i, vec3f(rq.x, q1.y, rq.y), p)); }
  }
  colOut2[id.x + id.y * 32u + id.z * 1024u] = d;
}

// ===== fish update + cull =====
struct Fish { p: vec4f, v: vec4f, };
struct Ind { vc: u32, ic: atomic<u32>, fv: u32, fi: u32, };
@group(1) @binding(0) var<storage, read_write> fish: array<Fish>;
@group(1) @binding(1) var<storage, read_write> fvis: array<u32>;
@group(1) @binding(2) var<storage, read_write> find: Ind;

fn schoolCenter(s: u32, t: f32) -> vec3f {
  let c = u.anc[s];
  let w = (0.035 + f32(s % 3u) * 0.008) * select(1.0, -1.0, (s & 1u) == 1u);
  let a = t * w + f32(s) * 1.7;
  return c.xyz + vec3f(cos(a) * c.w, sin(a * 2.3) * 3.0, sin(a) * c.w * 0.75);
}
@compute @workgroup_size(64) fn fishInit(@builtin(global_invocation_id) id: vec3u) {
  let i = id.x; if (i >= NSCHOOL * PER_SCHOOL) { return; }
  let s = i / PER_SCHOOL;
  let h = hashu(i * 13u + 3u);
  let o = (vec3f(rnd(h), rnd(h + 1u), rnd(h + 2u)) - 0.5) * vec3f(10.0, 4.0, 10.0);
  fish[i].p = vec4f(schoolCenter(s, 0.0) + o, f32(s));
  fish[i].v = vec4f(0.0, 0.0, 1.0, rnd(h + 3u) * 6.28);
}
@compute @workgroup_size(64) fn fishStep(@builtin(global_invocation_id) id: vec3u) {
  let i = id.x; if (i >= NSCHOOL * PER_SCHOOL) { return; }
  let dt = clamp(u.misc.x, 0.0, 0.05);
  let t = u.cam.w;
  var f = fish[i];
  let s = i / PER_SCHOOL;
  if (distance(f.p.xyz, u.anc[s].xyz) > u.anc[s].w + 60.0) {
    let hh = hashu(i * 13u + 3u);
    f.p = vec4f(u.anc[s].xyz + (vec3f(rnd(hh), rnd(hh + 1u), rnd(hh + 2u)) - 0.5) * vec3f(10.0, 4.0, 10.0), f.p.w);
  }
  let h = hashu(i * 13u + 3u);
  let ang = t * (0.15 + rnd(h + 9u) * 0.1);
  var o = (vec3f(rnd(h + 4u), rnd(h + 5u), rnd(h + 6u)) - 0.5) * vec3f(9.0, 3.5, 9.0);
  let r = rot2(ang) * o.xz; o = vec3f(r.x, o.y + sin(t * 0.7 + f32(i)) * 0.6, r.y);
  let tgt = schoolCenter(s, t + 1.5) + o;
  var acc = (tgt - f.p.xyz) * 0.9 - f.v.xyz * 0.6;
  acc += (vec3f(nz(f.p.xyz * 0.2 + t * 0.1).r, nz(f.p.xyz * 0.2 + 7.0 - t * 0.1).g, nz(f.p.xyz * 0.2 + 13.0).r) - 0.5) * 6.0;
  let d = sdfTex(f.p.xyz);
  if (d < 5.0) {
    let e = 0.6; let p = f.p.xyz;
    let g = vec3f(sdfTex(p + vec3f(e, 0, 0)) - sdfTex(p - vec3f(e, 0, 0)), sdfTex(p + vec3f(0, e, 0)) - sdfTex(p - vec3f(0, e, 0)), sdfTex(p + vec3f(0, 0, e)) - sdfTex(p - vec3f(0, 0, e)));
    acc += normalize(g + vec3f(0.0, 1e-4, 0.0)) * (5.0 - d) * 4.0;
  }
  // flee the camera a little
  let toC = f.p.xyz - u.cam.xyz; let dc = length(toC);
  if (dc < 4.0) { acc += toC / max(dc, 0.1) * (4.0 - dc) * 6.0; }
  var v = f.v.xyz + acc * dt;
  let sp = length(v);
  v = v / max(sp, 1e-4) * clamp(sp, 1.2, 7.0);
  f.p = vec4f(f.p.xyz + v * dt, f.p.w);
  f.p.y = min(f.p.y, -2.0);
  f.v = vec4f(v, f.v.w + dt * (6.0 + sp * 2.0));
  fish[i] = f;
  // cull
  let vv = f.p.xyz - u.cam.xyz;
  let z = dot(vv, u.fwd.xyz);
  let dist = length(vv);
  if (dist < 140.0 && z > -1.0 && abs(dot(vv, u.right.xyz)) < z * u.right.w + 1.5 && abs(dot(vv, u.up.xyz)) < z * u.up.w + 1.5) {
    let k = atomicAdd(&find.ic, 1u);
    fvis[k] = i;
  }
}

// ===== generic prop cull =====
struct CullP { count: u32, maxDist: f32, radius: f32, pad: f32, };
@group(1) @binding(0) var<storage, read> cprops: array<Prop>;
@group(1) @binding(1) var<storage, read_write> cvis: array<u32>;
@group(1) @binding(2) var<storage, read_write> cind: Ind;
@group(1) @binding(3) var<uniform> cp: CullP;
@compute @workgroup_size(64) fn cull(@builtin(global_invocation_id) id: vec3u) {
  let i = id.x; if (i >= cp.count) { return; }
  let q = cprops[i].p;
  if (q.w <= 0.0) { return; }
  var c = q.xyz; var r = cp.radius * q.w;
  if (cp.pad > 0.5) { c.y += q.w * 0.5; r = q.w * 0.6 + 4.0; } // kelp: tall column
  let vv = c - u.cam.xyz;
  let z = dot(vv, u.fwd.xyz);
  let dist = length(vv);
  if (dist - r > cp.maxDist || z < -r) { return; }
  if (abs(dot(vv, u.right.xyz)) > z * u.right.w + r * 1.6 || abs(dot(vv, u.up.xyz)) > z * u.up.w + r * 1.6) { return; }
  let j = atomicAdd(&cind.ic, 1u);
  cvis[j] = i;
}
