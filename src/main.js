'use strict';
/* global WGSL_COMMON, WGSL_BAKE, WGSL_SCENE, WGSL_POST */
(async () => {
  const $ = (id) => document.getElementById(id);
  const cv = $('c'), msg = $('msg'), hud = $('hud');
  const Q = new URLSearchParams(location.search);
  const CAPTURE = Q.has('capture'), OFF = Q.has('offscreen'), BENCH = Q.has('bench'), SKIP = +Q.get('skip') || 0, DBGNAN = Q.has('dbg') ? +Q.get('dbg') : Q.has('steps') ? 2 : Q.has('nan') ? 1 : 0;
  const fail = (m) => { msg.textContent = m; msg.style.display = 'block'; throw new Error(m); };
  if (!navigator.gpu) fail('WebGPU is not available in this browser.');
  const ad = await navigator.gpu.requestAdapter({ powerPreference: 'high-performance' });
  if (!ad) fail('No WebGPU adapter.');
  const TS = ad.features.has('timestamp-query') && !Q.has('nots');
  const L = ad.limits;
  const dev = await ad.requestDevice({
    requiredFeatures: TS ? ['timestamp-query'] : [],
    requiredLimits: { maxStorageBufferBindingSize: Math.min(L.maxStorageBufferBindingSize, 268435456), maxBufferSize: Math.min(L.maxBufferSize, 268435456) },
  });
  dev.lost.then((i) => fail('GPU device lost: ' + i.message));
  dev.addEventListener('uncapturederror', (e) => console.error('GPUERR ' + e.error.message));
  const ctx = cv.getContext('webgpu');
  const FMT = CAPTURE || OFF ? 'rgba8unorm' : navigator.gpu.getPreferredCanvasFormat();
  if (!CAPTURE && !OFF) ctx.configure({ device: dev, format: FMT, alphaMode: 'opaque' });

  const chk = async (l) => { if (!Q.has('chk')) return; dev.queue.submit([dev.createCommandEncoder().finish()]); await dev.queue.onSubmittedWorkDone(); console.log('chk ' + l); };
  const GU = GPUBufferUsage, TU = GPUTextureUsage, SS = GPUShaderStage;
  const mod = async (code, name) => {
    const m = dev.createShaderModule({ code });
    const info = await m.getCompilationInfo();
    for (const x of info.messages) if (x.type === 'error') fail(name + ':' + x.lineNum + ':' + x.linePos + ' ' + x.message);
    return m;
  };
  const [mBake, mScene, mPost] = await Promise.all([mod(WGSL_COMMON + WGSL_BAKE, 'bake'), mod(WGSL_COMMON + WGSL_SCENE, 'scene'), mod(WGSL_COMMON + WGSL_POST, 'post')]);

  const buf = (size, usage) => dev.createBuffer({ size, usage });
  const tex = (o) => dev.createTexture(o);
  const res = (r) => (r instanceof GPUBuffer ? { buffer: r } : r);
  const BG = (layout, o) => dev.createBindGroup({ layout, entries: Object.keys(o).map((k) => ({ binding: +k, resource: res(o[k]) })) });

  // ---------------- shared resources ----------------
  const ubuf = buf(176, GU.UNIFORM | GU.COPY_DST);
  const uf = new Float32Array(44);
  const smp = dev.createSampler({ addressModeU: 'repeat', addressModeV: 'repeat', addressModeW: 'repeat', magFilter: 'linear', minFilter: 'linear', mipmapFilter: 'linear' });
  const smpC = dev.createSampler({ magFilter: 'linear', minFilter: 'linear' });
  const noiseT = tex({ size: [128, 128, 128], dimension: '3d', format: 'rgba8unorm', mipLevelCount: 8, usage: TU.STORAGE_BINDING | TU.TEXTURE_BINDING });
  const SD = [640, 125, 640];
  const sdfT = tex({ size: SD, dimension: '3d', format: 'r16float', usage: TU.COPY_DST | TU.TEXTURE_BINDING });
  const shadowT = tex({ size: [1024, 1024], format: 'rgba16float', usage: TU.STORAGE_BINDING | TU.TEXTURE_BINDING });
  const causT = tex({ size: [512, 512], format: 'rgba8unorm', mipLevelCount: 10, usage: TU.STORAGE_BINDING | TU.TEXTURE_BINDING });
  const SHD = [512, 304, 160];
  const shipT = tex({ size: SHD, dimension: '3d', format: 'r16float', usage: TU.COPY_DST | TU.TEXTURE_BINDING });
  const shipA = tex({ size: [128, 76, 40], dimension: '3d', format: 'rgba8unorm', usage: TU.STORAGE_BINDING | TU.TEXTURE_BINDING });
  const shadow2T = tex({ size: [2048, 2048], format: 'rgba16float', usage: TU.STORAGE_BINDING | TU.TEXTURE_BINDING });
  const nV = noiseT.createView(), sdfV = sdfT.createView(), shV = shadowT.createView(), cauV = causT.createView();
  const spV = shipT.createView(), saV = shipA.createView(), sh2V = shadow2T.createView();

  const VFC = SS.VERTEX | SS.FRAGMENT | SS.COMPUTE;
  const G0L = dev.createBindGroupLayout({ entries: [
    { binding: 0, visibility: VFC, buffer: {} },
    { binding: 1, visibility: VFC, sampler: {} },
    { binding: 2, visibility: VFC, texture: { viewDimension: '3d' } },
    { binding: 3, visibility: VFC, texture: { viewDimension: '3d' } },
    { binding: 4, visibility: VFC, texture: {} },
    { binding: 5, visibility: VFC, texture: {} },
    { binding: 6, visibility: VFC, sampler: {} },
    { binding: 7, visibility: VFC, texture: { viewDimension: '3d' } },
    { binding: 8, visibility: VFC, texture: { viewDimension: '3d' } },
    { binding: 9, visibility: VFC, texture: {} },
  ] });
  const g0 = BG(G0L, { 0: ubuf, 1: smp, 2: nV, 3: sdfV, 4: shV, 5: cauV, 6: smpC, 7: spV, 8: saV, 9: sh2V });
  const ent = (b, vis, o) => Object.assign({ binding: b, visibility: vis }, o);
  const ro = { buffer: { type: 'read-only-storage' } }, rw = { buffer: { type: 'storage' } };
  const L_PV = dev.createBindGroupLayout({ entries: [ent(0, SS.VERTEX, ro), ent(1, SS.VERTEX, ro)] });
  const L_CS3 = dev.createBindGroupLayout({ entries: [ent(0, SS.COMPUTE, rw), ent(1, SS.COMPUTE, rw), ent(2, SS.COMPUTE, rw)] });
  const L_CULL = dev.createBindGroupLayout({ entries: [ent(0, SS.COMPUTE, ro), ent(1, SS.COMPUTE, rw), ent(2, SS.COMPUTE, rw), ent(3, SS.COMPUTE, { buffer: {} })] });
  const L_RAW = dev.createBindGroupLayout({ entries: [ent(0, SS.COMPUTE, rw), ent(1, SS.COMPUTE, rw)] });
  const L_PL = dev.createBindGroupLayout({ entries: [ent(0, SS.COMPUTE, rw), ent(1, SS.COMPUTE, { buffer: {} })] });
  const L_MAP = dev.createBindGroupLayout({ entries: [ent(0, SS.COMPUTE, rw)] });
  const L_T = dev.createBindGroupLayout({ entries: [ent(0, SS.FRAGMENT, { texture: { sampleType: 'unfilterable-float' } })] });
  const L_DMS = dev.createBindGroupLayout({ entries: [ent(0, SS.FRAGMENT, { texture: { sampleType: 'depth', multisampled: true } })] });
  const L_F = dev.createBindGroupLayout({ entries: [ent(0, SS.FRAGMENT, { texture: {} })] });
  const L_CMP = dev.createBindGroupLayout({ entries: [ent(0, SS.FRAGMENT, { texture: {} }), ent(1, SS.FRAGMENT, { texture: {} }), ent(2, SS.FRAGMENT, { texture: {} })] });
  const PL = (...g) => dev.createPipelineLayout({ bindGroupLayouts: [G0L, ...g] });
  const CP = (layout, entryPoint) => dev.createComputePipeline({ layout, compute: { module: mBake, entryPoint } });
  const CPA = (layout, entryPoint) => dev.createComputePipelineAsync({ layout, compute: { module: mBake, entryPoint } });

  // ---------------- startup bake ----------------
  msg.textContent = 'Growing the abyss…'; msg.style.display = 'block';
  const submit = (f) => { const e = dev.createCommandEncoder(); f(e); dev.queue.submit([e.finish()]); };
  const pass = (e, pl, groups, x, y = 1, z = 1) => { const p = e.beginComputePass(); p.setPipeline(pl); groups.forEach((g, i) => g && p.setBindGroup(i, g)); p.dispatchWorkgroups(x, y, z); p.end(); };
  dev.queue.writeBuffer(ubuf, 0, uf);

  const pNoise = CP('auto', 'bakeNoise');
  const pMip3 = CP('auto', 'mip3d'), pMip2 = CP('auto', 'mip2d');
  submit((e) => {
    pass(e, pNoise, [BG(pNoise.getBindGroupLayout(0), {}), BG(pNoise.getBindGroupLayout(1), { 0: noiseT.createView({ mipLevelCount: 1 }) })], 32, 32, 32);
    for (let l = 1, s = 64; l < 8; l++, s >>= 1) {
      pass(e, pMip3, [BG(pMip3.getBindGroupLayout(0), {}), BG(pMip3.getBindGroupLayout(1), { 0: noiseT.createView({ baseMipLevel: l - 1, mipLevelCount: 1 }), 1: noiseT.createView({ baseMipLevel: l, mipLevelCount: 1 }) })], Math.ceil(s / 4), Math.ceil(s / 4), Math.ceil(s / 4));
    }
  });
  await chk('noise');
  const sdfBytes = SD[0] * SD[1] * SD[2] * 2;
  const rawB = buf(sdfBytes, GU.STORAGE), normB = buf(sdfBytes, GU.STORAGE | GU.COPY_SRC);
  const pRaw = CP(PL(L_RAW), 'bakeRaw'), pNorm = CP(PL(L_RAW), 'bakeNorm');
  const gRaw = BG(L_RAW, { 0: rawB, 1: normB });
  submit((e) => pass(e, pRaw, [g0, gRaw], 40, 80));
  submit((e) => {
    pass(e, pNorm, [g0, gRaw], 40, 32, 160);
    e.copyBufferToTexture({ buffer: normB, bytesPerRow: SD[0] * 2, rowsPerImage: SD[1] }, { texture: sdfT }, SD);
  });
  const shipB = buf(SHD[0] * SHD[1] * SHD[2] * 2, GU.STORAGE | GU.COPY_SRC);
  const pShip = CP(PL(L_MAP), 'bakeShip'), pShipA = CP('auto', 'bakeShipA'), pCol = CP(PL(L_MAP), 'bakeCol');
  const colN = 256 * 152 * 80;
  const colB = buf(colN * 4, GU.STORAGE | GU.COPY_SRC), colR = buf(colN * 4, GU.MAP_READ | GU.COPY_DST);
  submit((e) => {
    pass(e, pShip, [g0, BG(L_MAP, { 0: shipB })], 64, 76, 40);
    e.copyBufferToTexture({ buffer: shipB, bytesPerRow: SHD[0] * 2, rowsPerImage: SHD[1] }, { texture: shipT }, SHD);
  });
  submit((e) => {
    pass(e, pShipA, [BG(pShipA.getBindGroupLayout(0), { 6: smpC, 7: spV }), BG(pShipA.getBindGroupLayout(1), { 0: saV })], 32, 19, 10);
    pass(e, pCol, [g0, BG(L_MAP, { 0: colB })], 64, 38, 20);
    e.copyBufferToBuffer(colB, 0, colR, 0, colN * 4);
  });
  await dev.queue.onSubmittedWorkDone();
  rawB.destroy(); normB.destroy(); shipB.destroy();

  await chk('sdf');
  const pShadow = CP('auto', 'bakeShadow'), pShadow2 = CP('auto', 'bakeShadow2'), pCaus = CP('auto', 'bakeCaustic');
  submit((e) => {
    pass(e, pShadow, [BG(pShadow.getBindGroupLayout(0), { 1: smp, 2: nV, 3: sdfV, 6: smpC, 7: spV }), BG(pShadow.getBindGroupLayout(1), { 0: shV })], 128, 128);
    pass(e, pShadow2, [BG(pShadow2.getBindGroupLayout(0), { 1: smp, 2: nV, 3: sdfV, 6: smpC, 7: spV }), BG(pShadow2.getBindGroupLayout(1), { 0: sh2V })], 256, 256);
    pass(e, pCaus, [BG(pCaus.getBindGroupLayout(0), { 1: smp, 2: nV }), BG(pCaus.getBindGroupLayout(1), { 0: causT.createView({ mipLevelCount: 1 }) })], 64, 64);
    for (let l = 1, s = 256; l < 10; l++, s >>= 1) {
      pass(e, pMip2, [BG(pMip2.getBindGroupLayout(0), {}), BG(pMip2.getBindGroupLayout(1), { 0: causT.createView({ baseMipLevel: l - 1, mipLevelCount: 1 }), 1: causT.createView({ baseMipLevel: l, mipLevelCount: 1 }) })], Math.ceil(s / 8), Math.ceil(s / 8));
    }
  });

  await chk('shadow');
  // placements: kelp, fronds, tufts, sponges, coral, vents
  const CLS = [[1500, 175, 1, 1], [3200, 125, 2.4, 0], [40000, 62, 0.6, 0], [1100, 135, 1.8, 0], [2600, 135, 1.2, 0], [16, 0, 0, 0]];
  const pPlace = CP(PL(L_PL), 'place');
  const props = CLS.map((c) => buf(c[0] * 32, GU.STORAGE));
  submit((e) => CLS.forEach((c, i) => {
    const pb = buf(16, GU.UNIFORM | GU.COPY_DST); dev.queue.writeBuffer(pb, 0, new Uint32Array([i, c[0], 17 + i * 31, 0]));
    pass(e, pPlace, [g0, BG(L_PL, { 0: props[i], 1: pb })], Math.ceil(c[0] / 64));
  }));

  await chk('place');
  // fish
  const NFISH = 10 * 448;
  const fishB = buf(NFISH * 32, GU.STORAGE);
  const IND_STRIDE = 256, NIND = 7;
  const indB = buf(IND_STRIDE * NIND, GU.STORAGE | GU.INDIRECT | GU.COPY_DST | GU.COPY_SRC);
  const ind2B = buf(16, GU.INDIRECT | GU.COPY_DST), ind3B = buf(16, GU.INDIRECT | GU.COPY_DST);
  const indTpl = buf(IND_STRIDE * NIND, GU.COPY_SRC | GU.COPY_DST);
  // vertex counts: 0 stalk,1 frond,2 tuft,3 sponge,4 coral,5 fish ; ind2 = blades
  const VC = [36 * 5 * 6, 9 * 7 * 6, 6 * 3 * 6, 12 * 16 * 6, 10 * 6 * 3 * 6, 8 * 6 * 6 + 6, 0];
  { const t = new Uint32Array(IND_STRIDE * NIND / 4); VC.forEach((v, i) => { t[i * 64] = v; }); dev.queue.writeBuffer(indTpl, 0, t); dev.queue.writeBuffer(ind2B, 0, new Uint32Array([36 * 6 * 6, 0, 0, 0])); dev.queue.writeBuffer(ind3B, 0, new Uint32Array([36 * 6, 0, 0, 0])); }
  const fvis = buf(NFISH * 4, GU.STORAGE);
  const gFish = BG(L_CS3, { 0: fishB, 1: fvis, 2: { buffer: indB, offset: 5 * IND_STRIDE, size: 16 } });
  const pFishInit = CP(PL(L_CS3), 'fishInit'), pFish = await CPA(PL(L_CS3), 'fishStep');
  submit((e) => pass(e, pFishInit, [g0, gFish], Math.ceil(NFISH / 64)));
  // cull bind groups
  const pCull = await CPA(PL(L_CULL), 'cull');
  const vis = CLS.map((c) => buf(Math.max(c[0], 1) * 4, GU.STORAGE));
  const gCull = [];
  for (let i = 0; i < 5; i++) {
    const cb = buf(16, GU.UNIFORM | GU.COPY_DST);
    const d = new ArrayBuffer(16); new Uint32Array(d, 0, 1)[0] = CLS[i][0]; new Float32Array(d, 4, 3).set([CLS[i][1], CLS[i][2], CLS[i][3]]);
    dev.queue.writeBuffer(cb, 0, d);
    gCull.push(BG(L_CULL, { 0: props[i], 1: vis[i], 2: { buffer: indB, offset: i * IND_STRIDE, size: 16 }, 3: cb }));
  }
  const gPV = [0, 1, 2, 3, 4].map((i) => BG(L_PV, { 0: props[i], 1: vis[i] }));
  const gFV = BG(L_PV, { 0: fishB, 1: fvis });
  const gVent = BG(L_PV, { 0: props[5], 1: vis[5] });

  await chk('fish');
  // minimap + coarse collision field readback (once)
  const pMap = CP(PL(L_MAP), 'bakeMap');
  const mapB = buf(256 * 256 * 4, GU.STORAGE | GU.COPY_SRC), mapR = buf(256 * 256 * 4, GU.MAP_READ | GU.COPY_DST);
  submit((e) => { pass(e, pMap, [g0, BG(L_MAP, { 0: mapB })], 32, 32); e.copyBufferToBuffer(mapB, 0, mapR, 0, 256 * 256 * 4); });
  await mapR.mapAsync(GPUMapMode.READ);
  const HMAP = new Float32Array(mapR.getMappedRange().slice(0));
  mapR.unmap();
  await colR.mapAsync(GPUMapMode.READ);
  const COL = new Float32Array(colR.getMappedRange().slice(0));
  colR.unmap(); colR.destroy(); colB.destroy();

  await chk('map');
  // ---------------- render targets ----------------
  const MS = 4, HDR = 'rgba16float';
  let W = 0, H = 0, OW = 0, OH = 0, RS = Math.max(0.5, Math.min(1, +Q.get('scale') || 1)), T = null, capT = null, capV = null, capB = null;
  const blend = (s, d) => ({ color: { srcFactor: s, dstFactor: d, operation: 'add' }, alpha: { srcFactor: s, dstFactor: d, operation: 'add' } });
  const RP = (o) => dev.createRenderPipelineAsync(o);
  const opaque = (vs, fs, layout) => RP({
    layout, vertex: { module: mScene, entryPoint: vs }, fragment: { module: mScene, entryPoint: fs, targets: [{ format: HDR }] },
    primitive: { topology: 'triangle-list', cullMode: 'none' }, depthStencil: { format: 'depth32float', depthWriteEnabled: true, depthCompare: 'greater' }, multisample: { count: MS },
  });
  const plPV = PL(L_PV), pl0 = PL();
  const [pStalk, pBlade, pFrond, pTuft, pSponge, pCoral, pFishR, pManta, pSail, pRope, pBladder] = await Promise.all([
    ['vsStalk', 'fsKelp', plPV], ['vsBlade', 'fsKelp', plPV], ['vsFrond', 'fsClump', plPV], ['vsTuft', 'fsClump', plPV],
    ['vsSponge', 'fsSponge', plPV], ['vsCoral', 'fsCoral', plPV], ['vsFish', 'fsFish', plPV], ['vsManta', 'fsManta', pl0], ['vsSail', 'fsSail', pl0], ['vsRope', 'fsRope', pl0], ['vsBladder', 'fsBladder', plPV],
  ].map((a) => opaque(...a)));
  const pTerrain = await RP({ layout: PL(L_T), vertex: { module: mScene, entryPoint: 'vsFull' }, fragment: { module: mScene, entryPoint: 'fsTerrain', targets: [{ format: HDR }] },
    depthStencil: { format: 'depth32float', depthWriteEnabled: true, depthCompare: 'greater-equal' }, multisample: { count: MS } });
  const transp = (vs, fs, layout, b) => RP({ layout, vertex: { module: mScene, entryPoint: vs }, fragment: { module: mScene, entryPoint: fs, targets: [{ format: HDR, blend: b }] },
    depthStencil: { format: 'depth32float', depthWriteEnabled: false, depthCompare: 'greater' }, multisample: { count: MS } });
  const pSnow = await transp('vsSnow', 'fsSnow', pl0, blend('one', 'one'));
  const pBubble = await transp('vsBubble', 'fsBubble', plPV, blend('one', 'one-minus-src-alpha'));
  const pMaxT = await RP({ layout: PL(L_DMS), vertex: { module: mScene, entryPoint: 'vsFull' }, fragment: { module: mScene, entryPoint: 'fsMaxT', targets: [{ format: 'r32float' }] } });
  const post = (fs, layout, format, b) => RP({ layout, vertex: { module: mPost, entryPoint: 'vsFull' }, fragment: { module: mPost, entryPoint: fs, targets: [{ format, blend: b }] } });
  const pRays = await post('fsRays', PL(L_DMS), HDR);
  const [pDown0, pDown, pUp] = await Promise.all([post('fsDown0', PL(L_F), HDR), post('fsDown', PL(L_F), HDR), post('fsUp', PL(L_F), HDR, blend('one', 'one'))]);
  const pComp = await post('fsComposite', PL(L_CMP), FMT);

  await chk('pipelines');
  // timestamps
  const TSF = 256, TSN = 4;
  let qs = null, qResolve = null, qRead = null;
  const tsW = [];
  if (TS) {
    qs = dev.createQuerySet({ type: 'timestamp', count: TSF * TSN });
    qResolve = buf(TSF * TSN * 8, GU.QUERY_RESOLVE | GU.COPY_SRC);
    qRead = [buf(TSF * TSN * 8, GU.MAP_READ | GU.COPY_DST), buf(TSF * TSN * 8, GU.MAP_READ | GU.COPY_DST)];
    for (let i = 0; i < 4; i++) tsW.push({ querySet: qs, beginningOfPassWriteIndex: undefined, endOfPassWriteIndex: undefined });
  }

  const cAtt = { view: null, loadOp: 'clear', storeOp: 'store', clearValue: { r: 0, g: 0, b: 0, a: 1 } };
  const dAtt = { view: null, depthLoadOp: 'clear', depthStoreOp: 'store', depthClearValue: 0 };
  const dOpaque = { colorAttachments: [cAtt], depthStencilAttachment: dAtt };
  const cAtt2 = { view: null, resolveTarget: undefined, loadOp: 'load', storeOp: 'discard' };
  const dAtt2 = { view: null, depthLoadOp: 'load', depthStoreOp: 'store' };
  const dTerrain = { colorAttachments: [cAtt2], depthStencilAttachment: dAtt2 };
  const simple = () => ({ colorAttachments: [{ view: null, loadOp: 'clear', storeOp: 'store', clearValue: { r: 0, g: 0, b: 0, a: 1 } }] });
  const dMaxT = simple(), dRays = simple(), dComp = simple();
  const dDown = [], dUp = [], gDown = [], gUp = [];
  let gMaxT, gTerrain, gRays, gComp;
  const NB = 6;
  if (TS) { dOpaque.timestampWrites = tsW[0]; dTerrain.timestampWrites = tsW[1]; dComp.timestampWrites = tsW[2]; }
  const cpDesc = TS ? { timestampWrites: tsW[3] } : {};

  function resize() {
    const dpr = window.devicePixelRatio || 1, FX = CAPTURE || OFF;
    const w = Math.max(8, Math.round((FX ? +Q.get('w') || 2560 : cv.clientWidth * dpr))), h = Math.max(8, Math.round((FX ? +Q.get('h') || 1440 : cv.clientHeight * dpr)));
    const iw = Math.max(8, Math.round(w * RS)), ih = Math.max(8, Math.round(h * RS));
    if (w === OW && h === OH && iw === W && ih === H) return;
    OW = w; OH = h; cv.width = w; cv.height = h;
    resizeInner(iw, ih);
  }
  function resizeInner(w, h) {
    W = w; H = h;
    if (T) for (const k in T) (Array.isArray(T[k]) ? T[k] : [T[k]]).forEach((t) => t.destroy());
    const RA = TU.RENDER_ATTACHMENT, TB = TU.TEXTURE_BINDING;
    T = {
      msC: tex({ size: [w, h], format: HDR, sampleCount: MS, usage: RA }),
      msD: tex({ size: [w, h], format: 'depth32float', sampleCount: MS, usage: RA | TB }),
      hdr: tex({ size: [w, h], format: HDR, usage: RA | TB }),
      mt: tex({ size: [w, h], format: 'r32float', usage: RA | TB }),
      rays: tex({ size: [w >> 1, h >> 1], format: HDR, usage: RA | TB }),
      bl: [],
    };
    for (let i = 0, bw = w >> 1, bh = h >> 1; i < NB; i++, bw = Math.max(1, bw >> 1), bh = Math.max(1, bh >> 1)) T.bl.push(tex({ size: [bw, bh], format: HDR, usage: RA | TB }));
    cAtt.view = T.msC.createView(); dAtt.view = T.msD.createView();
    cAtt2.view = cAtt.view; cAtt2.resolveTarget = T.hdr.createView(); dAtt2.view = dAtt.view;
    dMaxT.colorAttachments[0].view = T.mt.createView();
    dRays.colorAttachments[0].view = T.rays.createView();
    const dmsV = T.msD.createView();
    gMaxT = BG(L_DMS, { 0: dmsV }); gRays = gMaxT;
    gTerrain = BG(L_T, { 0: T.mt.createView() });
    const blV = T.bl.map((t) => t.createView());
    dDown.length = dUp.length = gDown.length = gUp.length = 0;
    for (let i = 0; i < NB; i++) {
      const d = simple(); d.colorAttachments[0].view = blV[i]; dDown.push(d);
      gDown.push(BG(L_F, { 0: i === 0 ? T.hdr.createView() : blV[i - 1] }));
    }
    for (let i = NB - 2; i >= 0; i--) {
      dUp.push({ colorAttachments: [{ view: blV[i], loadOp: 'load', storeOp: 'store' }] });
      gUp.push(BG(L_F, { 0: blV[i + 1] }));
    }
    if (CAPTURE || OFF) { capT = tex({ size: [OW, OH], format: 'rgba8unorm', usage: RA | TU.COPY_SRC }); capV = capT.createView(); capB = buf(OW * OH * 4, GU.COPY_DST | GU.MAP_READ); }
    gComp = BG(L_CMP, { 0: T.hdr.createView(), 1: T.rays.createView(), 2: blV[0] });
  }

  await chk('resize-def');
  // ---------------- camera & input ----------------
  const cam = new Float64Array([-10, -26, 45, 0.25, 0.05, 0, 0, 0]);
  if (Q.has('at')) { const a = Q.get('at').split(',').map(Number); for (let i = 0; i < 5; i++) cam[i] = a[i]; } // x y z yaw pitch vx vy vz
  const keys = new Uint8Array(256);
  const TORCH = new Float32Array([Q.has('notorch') ? 0 : 1]);
  const KC = { KeyW: 1, KeyA: 2, KeyS: 3, KeyD: 4, KeyQ: 5, KeyE: 6, ShiftLeft: 7, ShiftRight: 7 };
  addEventListener('keydown', (e) => { const k = KC[e.code]; if (k) { keys[k] = 1; e.preventDefault(); } onKey(e); });
  addEventListener('keyup', (e) => { const k = KC[e.code]; if (k) keys[k] = 0; });
  addEventListener('blur', () => keys.fill(0));
  cv.addEventListener('click', () => { if (!CAPTURE && document.pointerLockElement !== cv) cv.requestPointerLock(); });
  addEventListener('mousemove', (e) => {
    if (document.pointerLockElement !== cv) return;
    cam[3] += e.movementX * 0.0022; cam[4] = Math.max(-1.5, Math.min(1.5, cam[4] - e.movementY * 0.0022));
  });
  // ship-local <-> world (must match shipLocal() in WGSL)
  const SC = new Float64Array([-80, -38.3, 66]), c1 = Math.cos(0.6), s1 = Math.sin(0.6), cr = Math.cos(0.11), sr = Math.sin(0.11), cq = Math.cos(-0.03), sq = Math.sin(-0.03);
  const V3 = new Float64Array(12); // scratch: 0-2 in/out, 3-5 gradient
  const toLocal = () => {
    const qx = V3[0] - SC[0], qy = V3[1] - SC[1], qz = V3[2] - SC[2];
    const x1 = c1 * qx - s1 * qz, z1 = s1 * qx + c1 * qz, z2 = cr * z1 - sr * qy, y2 = sr * z1 + cr * qy;
    V3[0] = cq * x1 - sq * y2; V3[1] = sq * x1 + cq * y2; V3[2] = z2;
  };
  const rotWorld = (o) => { // rotate local vector V3[o..o+2] into world axes
    const x1 = cq * V3[o] + sq * V3[o + 1], y2 = -sq * V3[o] + cq * V3[o + 1], z1 = cr * V3[o + 2] + sr * y2, y = -sr * V3[o + 2] + cr * y2;
    V3[o] = c1 * x1 + s1 * z1; V3[o + 1] = y; V3[o + 2] = -s1 * x1 + c1 * z1;
  };
  const toWorld = () => { rotWorld(0); V3[0] += SC[0]; V3[1] += SC[1]; V3[2] += SC[2]; };
  // trilinear sample of the 0.25 m ship distance field at local V3[6..8] -> ST[10]
  const colAt = () => {
    const fx = (V3[6] + 34) * (256 / 68) - 0.5, fy = (V3[7] + 8.5) * (152 / 40) - 0.5, fz = (V3[8] + 10.5) * (80 / 21) - 0.5;
    if (fx < 0 || fy < 0 || fz < 0 || fx >= 255 || fy >= 151 || fz >= 79) { ST[10] = 9; return; }
    const ix = fx | 0, iy = fy | 0, iz = fz | 0, tx = fx - ix, ty = fy - iy, tz = fz - iz, i = ix + iy * 256 + iz * 38912;
    const a = (COL[i] * (1 - tx) + COL[i + 1] * tx) * (1 - ty) + (COL[i + 256] * (1 - tx) + COL[i + 257] * tx) * ty;
    const b = (COL[i + 38912] * (1 - tx) + COL[i + 38913] * tx) * (1 - ty) + (COL[i + 39168] * (1 - tx) + COL[i + 39169] * tx) * ty;
    ST[10] = a * (1 - tz) + b * tz;
  };
  // keep the camera 0.4 m off the ship's timbers; sets ST[11] = 1 when inside the ship's volume
  const shipCollide = () => {
    const bx = cam[0] - SC[0], by = cam[1] - SC[1] - 11, bz = cam[2] - SC[2];
    if (bx * bx + by * by + bz * bz > 1600) { ST[11] = 0; return; }
    V3[0] = cam[0]; V3[1] = cam[1]; V3[2] = cam[2]; toLocal();
    const lx = V3[0], ly = V3[1], lz = V3[2];
    V3[6] = lx; V3[7] = ly; V3[8] = lz; colAt();
    const d = ST[10];
    ST[11] = d < 8 ? 1 : 0;
    if (d >= 0.4) return;
    const e = 0.2;
    V3[6] = lx + e; colAt(); let gx = ST[10]; V3[6] = lx - e; colAt(); gx -= ST[10]; V3[6] = lx;
    V3[7] = ly + e; colAt(); let gy = ST[10]; V3[7] = ly - e; colAt(); gy -= ST[10]; V3[7] = ly;
    V3[8] = lz + e; colAt(); let gz = ST[10]; V3[8] = lz - e; colAt(); gz -= ST[10];
    const gl = Math.hypot(gx, gy, gz);
    if (gl < 1e-5) return;
    const k = Math.min(0.4 - d, 0.5) / gl;
    V3[3] = gx * k; V3[4] = gy * k; V3[5] = gz * k; rotWorld(3);
    cam[0] += V3[3]; cam[1] += V3[4]; cam[2] += V3[5];
    const vn = (cam[5] * V3[3] + cam[6] * V3[4] + cam[7] * V3[5]) / (V3[3] * V3[3] + V3[4] * V3[4] + V3[5] * V3[5] + 1e-9);
    if (vn < 0) { cam[5] -= V3[3] * vn; cam[6] -= V3[4] * vn; cam[7] -= V3[5] * vn; }
  };
  // coarse collision from the minimap heightfield (topmost surface) + hard world bounds
  const groundAt = (x, z) => {
    const fx = Math.max(0, Math.min(254.999, (x + 256) / 2 - 0.5)), fz = Math.max(0, Math.min(254.999, (z + 256) / 2 - 0.5));
    const ix = fx | 0, iz = fz | 0, tx = fx - ix, tz = fz - iz, i = ix + iz * 256;
    ST[6] = (HMAP[i] * (1 - tx) + HMAP[i + 1] * tx) * (1 - tz) + (HMAP[i + 256] * (1 - tx) + HMAP[i + 257] * tx) * tz;
  };

  // POIs and saved spots
  const POI = [
    ['Kelp Cathedral', -10, -26, 45, 0.25, 0.05], ['Stone Fluke', -12, -33, -76, -0.81, 0.22],
    ['Drifting Stones', -28, -26, -6, -0.9, 0.05], ['Great Arch', 104, -40, 52, 0.06, 0.12], ['Mushroom Rock', -105, -34, 40, -0.81, 0.15], ['Lone Arch', -85, -40, -5, -0.93, 0.05],
  ];
  // ship places are authored in ship-local space: [name, x, y, z, look x, y, z]
  [['The Galleon', 35, 6.5, 31, -0.74, -0.1, -0.66], ['Galleon: Main Deck', 12.6, 1.8, 2.2, -1, 0.1, -0.12], ['Galleon: Gun Deck', 8.6, -1.6, 1.1, -1, 0, -0.03],
    ["Galleon: Captain's Cabin", -20.8, 1.7, 0, -1, -0.05, 0], ['Galleon: Cargo Hold', 9, -4.6, 0.75, -1, 0, -0.02]].forEach((s, i) => {
    V3[0] = s[1]; V3[1] = s[2]; V3[2] = s[3]; toWorld(); const px = V3[0], py = V3[1], pz = V3[2];
    V3[0] = s[4]; V3[1] = s[5]; V3[2] = s[6]; rotWorld(0);
    POI.splice(1 + i, 0, [s[0], px, py, pz, Math.atan2(V3[0], -V3[2]), Math.atan2(V3[1], Math.hypot(V3[0], V3[2]))]);
  });
  let saves = [];
  try { saves = JSON.parse(localStorage.getItem('oa.saves') || '[]'); } catch (e) { saves = []; }
  const goTo = (p) => { cam[0] = p[1]; cam[1] = p[2]; cam[2] = p[3]; cam[3] = p[4]; cam[4] = p[5]; cam[5] = cam[6] = cam[7] = 0; };
  const mapEl = $('map'), mctx = mapEl.getContext('2d'), listEl = $('list');
  let mapOn = false;
  const mapBg = document.createElement('canvas'); mapBg.width = mapBg.height = 256;
  {
    const x = mapBg.getContext('2d'), im = x.createImageData(256, 256);
    for (let i = 0; i < 65536; i++) {
      const y = HMAP[i], k = Math.max(0, Math.min(1, (y + 52) / 40));
      const r = 10 + 60 * k * k, g = 40 + 110 * k, b = 70 + 120 * k;
      const shade = i % 256 > 0 ? Math.max(-30, Math.min(30, (HMAP[i] - HMAP[i - 1]) * 6)) : 0;
      im.data.set([r + shade, g + shade, b + shade, 255], i * 4);
    }
    x.putImageData(im, 0, 0);
  }
  function buildList() {
    listEl.innerHTML = '';
    const add = (p, i, saved) => {
      const b = document.createElement('button');
      b.textContent = (saved ? '★ ' : (i + 1) + '  ') + p[0];
      b.onclick = () => { goTo(p); };
      if (saved) { const x = document.createElement('span'); x.textContent = ' ✕'; x.onclick = (e) => { e.stopPropagation(); saves.splice(i, 1); persist(); }; b.appendChild(x); }
      listEl.appendChild(b);
    };
    POI.forEach((p, i) => add(p, i, false)); saves.forEach((p, i) => add(p, i, true));
  }
  const persist = () => { try { localStorage.setItem('oa.saves', JSON.stringify(saves)); } catch (e) { /* storage blocked */ } buildList(); };
  buildList();
  function onKey(e) {
    if (e.code === 'KeyM') { mapOn = !mapOn; $('panel').style.display = mapOn ? 'flex' : 'none'; if (mapOn) document.exitPointerLock(); }
    else if (e.code === 'KeyP') { saves.push(['Spot ' + (saves.length + 1), +cam[0].toFixed(1), +cam[1].toFixed(1), +cam[2].toFixed(1), +cam[3].toFixed(3), +cam[4].toFixed(3)]); persist(); flash('Location saved'); }
    else if (e.code === 'KeyH') { hud.style.display = hud.style.display === 'none' ? 'block' : 'none'; }
    else if (e.code === 'KeyB') { startBench(); }
    else if (e.code === 'BracketLeft' || e.code === 'BracketRight') { RS = Math.max(0.5, Math.min(1, RS + (e.code === 'BracketLeft' ? -0.05 : 0.05))); flash('Render scale ' + Math.round(RS * 100) + '%'); }
    else if (e.code === 'KeyF') { TORCH[0] = 1 - TORCH[0]; flash(TORCH[0] ? 'Torch on' : 'Torch off'); }
    else if (/^Digit[1-9]$/.test(e.code)) goTo(POI[+e.code[5] - 1]);
  }
  const ST = new Float64Array(16); // mutable doubles kept unboxed: 0 last,1 simT,2 hudT,3 flashT,4 bench t0,5 bench start
  const flash = (s) => { msg.textContent = s; msg.style.display = 'block'; ST[3] = 1.5; };
  function drawMap() {
    const s = mapEl.width / 256;
    mctx.setTransform(1, 0, 0, 1, 0, 0);
    mctx.drawImage(mapBg, 0, 0, mapEl.width, mapEl.height);
    mctx.font = '12px system-ui'; mctx.textAlign = 'center';
    for (let i = 0; i < POI.length; i++) {
      const p = POI[i], x = (p[1] + 256) / 2 * s, y = (p[3] + 256) / 2 * s;
      mctx.fillStyle = '#ffd27a'; mctx.beginPath(); mctx.arc(x, y, 4, 0, 6.2832); mctx.fill();
      mctx.fillStyle = '#e8fbff'; mctx.fillText(p[0], x, y - 8);
    }
    mctx.fillStyle = '#ff7ad9';
    for (let i = 0; i < saves.length; i++) { const p = saves[i]; mctx.beginPath(); mctx.arc((p[1] + 256) / 2 * s, (p[3] + 256) / 2 * s, 3, 0, 6.2832); mctx.fill(); }
    const cx = (cam[0] + 256) / 2 * s, cz = (cam[2] + 256) / 2 * s;
    mctx.setTransform(Math.cos(cam[3]), Math.sin(cam[3]), -Math.sin(cam[3]), Math.cos(cam[3]), cx, cz);
    mctx.fillStyle = '#fff'; mctx.beginPath(); mctx.moveTo(0, -9); mctx.lineTo(6, 7); mctx.lineTo(-6, 7); mctx.closePath(); mctx.fill();
  }

  // scripted fly-through (Catmull-Rom through waypoints, 60 s)
  const WPL = [
    -10, -26, 48, -14, -29, 18, -24, -32, -14, -25, -31, -50, -17, -30, -79, -10, -28, -58, 4, -12, -42, 32, -9, -20, 104, -20, -12,
    107, -36, 14, 112, -36, 42, 116, -15, 70, 60, -6, 84, -18, -24, 62,
    // galleon leg, ship-local (flag 1e9): over the bow, down the main hatch, aft along the gun deck, up the companionway, out over the stern
    1e9, 38, 9, -4, 1e9, 21, 7.2, 1.7, 1e9, 9, 3.0, 1.3, 1e9, 5, -1.3, 0.9, 1e9, 1.5, -1.7, 1.2, 1e9, -6, -1.7, 0.9, 1e9, -9.4, -1.2, 0.5, 1e9, -9.6, 2.4, 0.2, 1e9, -15, 6.8, -2.5, 1e9, -30, 12, -9,
    -66, -24, 70, -30, -27, 56, -10, -26, 48,
  ];
  const WPA = [];
  for (let i = 0; i < WPL.length;) {
    if (WPL[i] === 1e9) { V3[0] = WPL[i + 1]; V3[1] = WPL[i + 2]; V3[2] = WPL[i + 3]; toWorld(); WPA.push(V3[0], V3[1], V3[2]); i += 4; }
    else { WPA.push(WPL[i], WPL[i + 1], WPL[i + 2]); i += 3; }
  }
  const WP = new Float32Array(WPA);
  const NWP = WP.length / 3, FLY = 60;
  const fp = new Float32Array(6);
  function pathAt(o) {
    const u = Math.max(0, Math.min(0.99999, ST[9] / FLY)) * (NWP - 1), i = u | 0, f = u - i;
    for (let k = 0; k < 3; k++) {
      const p0 = WP[Math.max(i - 1, 0) * 3 + k], p1 = WP[i * 3 + k], p2 = WP[Math.min(i + 1, NWP - 1) * 3 + k], p3 = WP[Math.min(i + 2, NWP - 1) * 3 + k];
      o[k] = 0.5 * (2 * p1 + (-p0 + p2) * f + (2 * p0 - 5 * p1 + 4 * p2 - p3) * f * f + (-p0 + 3 * p1 - 3 * p2 + p3) * f * f * f);
    }
  }
  const la = new Float32Array(3), lb = new Float32Array(3);
  function flyCam() {
    ST[9] = ST[8]; pathAt(la); ST[9] = ST[8] + 1.1; pathAt(lb);
    cam[0] = la[0]; cam[1] = la[1]; cam[2] = la[2];
    const dx = lb[0] - la[0], dy = lb[1] - la[1], dz = lb[2] - la[2];
    cam[3] = Math.atan2(dx, -dz); cam[4] = Math.atan2(dy, Math.hypot(dx, dz)) * 0.7;
  }

  // ---------------- per-frame ----------------
  const FOVY = 1.05;
  function writeUniforms(frame) {
    const time = ST[1], dt = ST[7];
    const cy = Math.cos(cam[3]), sy = Math.sin(cam[3]), cp = Math.cos(cam[4]), sp = Math.sin(cam[4]);
    const fx = sy * cp, fy = sp, fz = -cy * cp;
    const rx = cy, ry = 0, rz = sy;
    const ux = ry * fz - rz * fy, uy = rz * fx - rx * fz, uz = rx * fy - ry * fx;
    const ty = Math.tan(FOVY / 2), tx = ty * W / H, n = 0.05;
    const px = cam[0], py = cam[1], pz = cam[2];
    // column-major vp: rows = right/tx, up/ty, (0,0,0,n), fwd
    uf[0] = rx / tx; uf[4] = ry / tx; uf[8] = rz / tx; uf[12] = -(rx * px + ry * py + rz * pz) / tx;
    uf[1] = ux / ty; uf[5] = uy / ty; uf[9] = uz / ty; uf[13] = -(ux * px + uy * py + uz * pz) / ty;
    uf[2] = 0; uf[6] = 0; uf[10] = 0; uf[14] = n;
    uf[3] = fx; uf[7] = fy; uf[11] = fz; uf[15] = -(fx * px + fy * py + fz * pz);
    uf[16] = px; uf[17] = py; uf[18] = pz; uf[19] = time;
    uf[20] = rx; uf[21] = ry; uf[22] = rz; uf[23] = tx;
    uf[24] = ux; uf[25] = uy; uf[26] = uz; uf[27] = ty;
    uf[28] = fx; uf[29] = fy; uf[30] = fz; uf[31] = n;
    uf[32] = W; uf[33] = H; uf[34] = 1 / W; uf[35] = 1 / H;
    uf[36] = dt; uf[37] = DBGNAN; uf[38] = 2 * ty / H; uf[39] = TORCH[0];
    uf[40] = 1 / OW; uf[41] = 1 / OH; uf[42] = OW; uf[43] = OH;
    dev.queue.writeBuffer(ubuf, 0, uf);
  }
  const subArr = [null];
  let frameNo = 0, tsSlot = 0, tsBatch = 0, tsPending = false;
  const gpuMs = new Float64Array(16384), gpuOpq = new Float64Array(16384), gpuTer = new Float64Array(16384);
  let gpuN = 0;
  const gpuLastA = new Float64Array(1);
  const BENCH_ON = { on: false, n: 0, armed: false };
  const frameMs = new Float64Array(20000);
  const tsBench = new Uint8Array(TSF); // slot recorded during bench?

  function encode() {
    const enc = dev.createCommandEncoder();
    enc.copyBufferToBuffer(indTpl, 0, indB, 0, IND_STRIDE * NIND);
    if (TS) { const b = tsSlot * TSN; tsW[3].beginningOfPassWriteIndex = b; tsW[3].endOfPassWriteIndex = undefined; tsW[0].endOfPassWriteIndex = b + 1; tsW[1].endOfPassWriteIndex = b + 2; tsW[2].endOfPassWriteIndex = b + 3; }
    const cp = enc.beginComputePass(cpDesc);
    cp.setBindGroup(0, g0);
    if (!(SKIP & 1)) {
    cp.setPipeline(pFish); cp.setBindGroup(1, gFish); cp.dispatchWorkgroups(NFISH / 64);
    cp.setPipeline(pCull);
    for (let i = 0; i < 5; i++) { cp.setBindGroup(1, gCull[i]); cp.dispatchWorkgroups(Math.ceil(CLS[i][0] / 64)); }
    }
    cp.end();
    enc.copyBufferToBuffer(indB, 4, ind2B, 4, 4);
    enc.copyBufferToBuffer(indB, 4, ind3B, 4, 4);
    // opaque raster
    let p = enc.beginRenderPass(dOpaque);
    p.setBindGroup(0, g0);
    if (!(SKIP & 2)) {
    p.setPipeline(pStalk); p.setBindGroup(1, gPV[0]); p.drawIndirect(indB, 0);
    p.setPipeline(pBlade); p.drawIndirect(ind2B, 0);
    p.setPipeline(pFrond); p.setBindGroup(1, gPV[1]); p.drawIndirect(indB, IND_STRIDE);
    p.setPipeline(pTuft); p.setBindGroup(1, gPV[2]); p.drawIndirect(indB, 2 * IND_STRIDE);
    p.setPipeline(pSponge); p.setBindGroup(1, gPV[3]); p.drawIndirect(indB, 3 * IND_STRIDE);
    p.setPipeline(pCoral); p.setBindGroup(1, gPV[4]); p.drawIndirect(indB, 4 * IND_STRIDE);
    p.setPipeline(pFishR); p.setBindGroup(1, gFV); p.drawIndirect(indB, 5 * IND_STRIDE);
    p.setPipeline(pManta); p.draw(22 * 12 * 6 + 24, 7);
    p.setPipeline(pSail); p.draw(20 * 14 * 6, 3);
    p.setPipeline(pRope); p.draw(16 * 4 * 6, 29);
    p.setPipeline(pBladder); p.setBindGroup(1, gPV[0]); p.drawIndirect(ind3B, 0);
    }
    p.end();
    p = enc.beginRenderPass(dMaxT); if (!(SKIP & 4)) { p.setPipeline(pMaxT); p.setBindGroup(0, g0); p.setBindGroup(1, gMaxT); p.draw(3); } p.end();
    p = enc.beginRenderPass(dTerrain);
    p.setBindGroup(0, g0);
    if (!(SKIP & 8)) { p.setPipeline(pTerrain); p.setBindGroup(1, gTerrain); p.draw(3); }
    if (!(SKIP & 16)) {
    p.setPipeline(pSnow); p.draw(6, 26000);
    p.setPipeline(pBubble); p.setBindGroup(1, gVent); p.draw(6, 16 * 160);
    }
    p.end();
    p = enc.beginRenderPass(dRays); if (!(SKIP & 32)) { p.setPipeline(pRays); p.setBindGroup(0, g0); p.setBindGroup(1, gRays); p.draw(3); } p.end();
    if (!(SKIP & 64)) {
    p = enc.beginRenderPass(dDown[0]); p.setPipeline(pDown0); p.setBindGroup(0, g0); p.setBindGroup(1, gDown[0]); p.draw(3); p.end();
    for (let i = 1; i < NB; i++) { p = enc.beginRenderPass(dDown[i]); p.setPipeline(pDown); p.setBindGroup(0, g0); p.setBindGroup(1, gDown[i]); p.draw(3); p.end(); }
    for (let i = 0; i < NB - 1; i++) { p = enc.beginRenderPass(dUp[i]); p.setPipeline(pUp); p.setBindGroup(0, g0); p.setBindGroup(1, gUp[i]); p.draw(3); p.end(); }
    }
    dComp.colorAttachments[0].view = CAPTURE || OFF ? capV : ctx.getCurrentTexture().createView();
    p = enc.beginRenderPass(dComp); if (!(SKIP & 128)) { p.setPipeline(pComp); p.setBindGroup(0, g0); p.setBindGroup(1, gComp); p.draw(3); } p.end();
    let readIdx = -1;
    if (TS) {
      tsBench[tsSlot] = BENCH_ON.on ? 1 : 0;
      if (++tsSlot === TSF) {
        tsSlot = 0;
        if (!tsPending) { readIdx = tsBatch & 1; enc.resolveQuerySet(qs, 0, TSF * TSN, qResolve, 0); enc.copyBufferToBuffer(qResolve, 0, qRead[readIdx], 0, TSF * TSN * 8); }
      }
    }
    subArr[0] = enc.finish();
    dev.queue.submit(subArr);
    if (readIdx >= 0) { tsPending = true; tsBatch++; const rb = qRead[readIdx]; const flags = tsBench.slice(0); rb.mapAsync(GPUMapMode.READ).then(() => onTimestamps(rb, flags)); }
  }
  function onTimestamps(rb, flags) {
    const a = new BigInt64Array(rb.getMappedRange());
    for (let f = 0; f < TSF; f++) {
      const b = f * TSN;
      const tO = Number(a[b + 1] - a[b]), tT = Number(a[b + 2] - a[b + 1]), tA = Number(a[b + 3] - a[b]);
      if (tA > 0 && tA < 1e9) {
        gpuLastA[0] = tA / 1e6;
        if (flags[f] && gpuN < gpuMs.length) { gpuMs[gpuN] = tA / 1e6; gpuOpq[gpuN] = tO / 1e6; gpuTer[gpuN] = tT / 1e6; gpuN++; }
      }
    }
    rb.unmap(); tsPending = false;
  }

  // ---------------- bench ----------------
  function startBench() {
    if (CAPTURE) return;
    BENCH_ON.on = false; BENCH_ON.n = 0; gpuN = 0; ST[5] = performance.now() + 1500; BENCH_ON.armed = true;
    hud.style.display = 'none'; flash('Fly-through benchmark: 60 s');
  }
  const pct = (arr, n, q) => { const s = Array.from(arr.subarray(0, n)).sort((x, y) => x - y); return s[Math.min(n - 1, Math.floor(q * (n - 1)))]; };
  function finishBench() {
    BENCH_ON.on = false;
    const n = BENCH_ON.n;
    const st = (arr, k) => { let s = 0, mx = 0; for (let i = 0; i < k; i++) { s += arr[i]; if (arr[i] > mx) mx = arr[i]; } return { avg: s / k, p99: pct(arr, k, 0.99), max: mx, n: k }; };
    const r = { adapter: (ad.info && (ad.info.vendor + ' ' + ad.info.architecture + ' ' + ad.info.description)) || '', res: W + 'x' + H, frame: st(frameMs, n), gpu: gpuN ? st(gpuMs, gpuN) : null, gpuOpaque: gpuN ? st(gpuOpq, gpuN) : null, gpuTerrainParticles: gpuN ? st(gpuTer, gpuN) : null };
    const over = []; for (let i = 0; i < n; i++) if (frameMs[i] > 16.7) over.push(+frameMs[i].toFixed(2));
    r.framesOver16_7ms = over.length;
    window.__bench = r;
    const f = (o) => o ? `avg ${o.avg.toFixed(2)}  p99 ${o.p99.toFixed(2)}  max ${o.max.toFixed(2)} ms  (n=${o.n})` : 'n/a (no timestamp-query)';
    $('rep').textContent = `Fly-through ${r.res}\nCPU frame interval: ${f(r.frame)}\nGPU frame time:     ${f(r.gpu)}\n  compute+opaque:   ${f(r.gpuOpaque)}\n  terrain+particles:${f(r.gpuTerrainParticles)}\nframes >16.7 ms: ${over.length}\n${r.adapter}`;
    $('rep').style.display = 'block'; hud.style.display = 'block';
    console.log('BENCH', JSON.stringify(r));
  }

  // ---------------- main loop ----------------
  resize();
  msg.style.display = 'none';
  ST[0] = performance.now();
  function frame(now) {
    requestAnimationFrame(frame);
    const rdt = Math.min(0.1, (now - ST[0]) / 1000); ST[0] = now;
    ST[1] += rdt;
    resize();
    if (BENCH_ON.armed && now >= ST[5]) { BENCH_ON.armed = false; BENCH_ON.on = true; ST[4] = now; BENCH_ON.n = 0; ST[0] = now; }
    if (BENCH_ON.on) {
      const bt = (now - ST[4]) / 1000;
      if (BENCH_ON.n > 0 || bt > 0) { if (BENCH_ON.n < frameMs.length) frameMs[BENCH_ON.n] = rdt * 1000; BENCH_ON.n++; }
      if (bt >= FLY) finishBench(); else { ST[8] = bt; flyCam(); }
    } else if (!BENCH_ON.armed) {
      const sp = keys[7] ? 26 : 7;
      const cy = Math.cos(cam[3]), sy = Math.sin(cam[3]), cp = Math.cos(cam[4]), spp = Math.sin(cam[4]);
      const f = keys[1] - keys[3], s = keys[4] - keys[2], v = keys[5] - keys[6];
      const tx = (sy * cp * f + cy * s) * sp, ty = (spp * f + v) * sp, tz = (-cy * cp * f + sy * s) * sp;
      const k = 1 - Math.exp(-rdt * 3.5);
      cam[5] += (tx - cam[5]) * k; cam[6] += (ty - cam[6]) * k; cam[7] += (tz - cam[7]) * k;
      cam[0] += cam[5] * rdt; cam[1] += cam[6] * rdt; cam[2] += cam[7] * rdt;
      const r = Math.max(Math.abs(cam[0]), Math.abs(cam[2]));
      if (r > 172) { const s2 = 172 / r; cam[0] *= s2; cam[2] *= s2; }
      shipCollide();
      groundAt(cam[0], cam[2]); const g = ST[6] + (ST[11] ? 0.25 : 1.6);
      if (cam[1] < g) { cam[1] += (g - cam[1]) * Math.min(1, rdt * 10); if (cam[6] < 0) cam[6] = 0; }
      if (cam[1] > -1.5) cam[1] = -1.5;
    }
    ST[7] = rdt;
    writeUniforms(frameNo++);
    encode();
    if (mapOn) drawMap();
    if (ST[3] > 0) { ST[3] -= rdt; if (ST[3] <= 0) msg.style.display = 'none'; }
    ST[2] += rdt;
    if (ST[2] > 0.5 && hud.style.display !== 'none' && !BENCH_ON.on) { ST[2] = 0; $('gpu').textContent = TS ? gpuLastA[0].toFixed(2) + ' ms GPU' : ''; }
  }
  if (CAPTURE) {
    // deterministic hooks for verification renders
    const simStep = () => submit((e) => { const p = e.beginComputePass(); p.setBindGroup(0, g0); p.setPipeline(pFish); p.setBindGroup(1, gFish); p.dispatchWorkgroups(NFISH / 64); p.end(); });
    window.__shot = async (x, y, z, yaw, pitch, time, warm) => {
      cam[0] = x; cam[1] = y; cam[2] = z; cam[3] = yaw; cam[4] = pitch;
      const steps = warm || 0;
      for (let i = 0; i < steps; i++) { ST[1] = time - (steps - i) / 30; ST[7] = 1 / 30; writeUniforms(i); simStep(); }
      ST[1] = time; ST[7] = 1 / 30; writeUniforms(steps); encode();
      return readCap();
    };
    const readCap = async () => {
      submit((e) => e.copyTextureToBuffer({ texture: capT }, { buffer: capB, bytesPerRow: OW * 4 }, [OW, OH]));
      await capB.mapAsync(GPUMapMode.READ);
      const u8 = new Uint8Array(capB.getMappedRange());
      let s = ''; for (let i = 0; i < u8.length; i += 32768) s += String.fromCharCode.apply(null, u8.subarray(i, i + 32768));
      capB.unmap();
      return btoa(s);
    };
    window.__fly = async (t, dt, sim) => { ST[8] = t; flyCam(); ST[1] = t; ST[7] = dt; writeUniforms(0); if (sim) { simStep(); await dev.queue.onSubmittedWorkDone(); return null; } encode(); return readCap(); };
    window.__poi = (i, time, warm) => { const p = POI[i]; return window.__shot(p[1], p[2], p[3], p[4], p[5], time, warm); };
    window.__pois = () => POI;
    window.__ground = (x, z) => (groundAt(x, z), ST[6]);
    window.__dbg = { dev, ctx, encode, writeUniforms, indTpl, indB, ind2B };
    window.__ready = true;
  } else {
    requestAnimationFrame(frame);
    if (BENCH) setTimeout(startBench, 2500);
  }
})().catch((e) => { const m = document.getElementById('msg'); m.textContent = String(e && e.message || e); m.style.display = 'block'; console.error(e); window.__err = String(e); });
