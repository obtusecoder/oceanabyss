// ============================================================================
// renderer, camera and input
// ============================================================================
const $ = (id) => document.getElementById(id);
const canvas = $('c'), info = $('i'), body = document.body;
// loading bar: each stage glides it to `to` (the share done) over ~`ms` on the compositor, so it moves while this
// thread is busy
let loaded = 0, dead; // dead: the graphics device was lost
const say = (m, to, ms) => {
  if (!dead) $('s').textContent = m;
  const a = $('b').animate({ transform: [`scaleX(${loaded})`, `scaleX(${to})`] }, { duration: ms, fill: 'forwards', easing: 'cubic-bezier(.3,.5,.5,1)' });
  loaded = to;
  // go on once the animation runs: one not started before the thread gets busy stays stuck (timer: hidden tabs)
  return new Promise((r) => { a.ready.then(() => setTimeout(r)); setTimeout(r, document.hidden ? 0 : 1e3); });
};
const fail = (m) => { throw new Error(m, { cause: 1 }); }; // cause marks a message that is shown as it is
const ios = /iPhone|iPad/.test(navigator.userAgent) || (/Mac/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
if (!navigator.gpu) fail(ios ? 'This scene needs WebGPU: iOS or iPadOS 26 or newer.' : 'This scene needs WebGPU. Try a current Chrome or Edge.');
const adapter = await navigator.gpu.requestAdapter({ powerPreference: 'high-performance' });
if (!adapter) fail('No WebGPU adapter found.');
$('w').hidden = ios || !!navigator.userAgentData; // only Chromium-based browsers have it
const hasTS = adapter.features.has('timestamp-query');
const device = await adapter.requestDevice({ requiredFeatures: hasTS ? ['timestamp-query'] : [] });
let gpuErr = 0; // something could not be drawn: said once in the game, not only in the console
device.addEventListener('uncapturederror', (e) => { console.error('GPU: ' + e.error.message); gpuErr ||= 1; });
// out of memory or a GPU timeout: reload a level lower, or on Low say what happened
device.lost.then((l) => {
  if (l.reason === 'destroyed') return; // the page is closing
  if (LV < 2) { keep('abyssal', LV + 1); location.reload(); }
  dead = body.className = 'l e'; $('s').textContent = 'The graphics device was lost. Reload the page to try again.';
});
// ?capture: render into an offscreen texture that the verification tools read back (no canvas presentation)
const CAPQ = new URLSearchParams(location.search), CAP = CAPQ.has('capture'), DBG = CAPQ.get('dbg') || '', BARE = CAPQ.has('bare'); // ?bare: the garden without plants and small rocks (tests)
const ctx = canvas.getContext('webgpu'), FMT = CAP ? 'rgba8unorm' : navigator.gpu.getPreferredCanvasFormat();
const Q = device.queue, HDR = 'rgba16float', DEPTH = 'depth32float';
const TU = GPUTextureUsage, BU = GPUBufferUsage, SS = GPUShaderStage;

// 'x - ${n}' with a negative n makes 'x--2': '--' is a token of its own in WGSL. Chrome lets it pass, Firefox does not
const mod = (code) => device.createShaderModule({ code: code.replace(/--/g, '- -') });
// the verification tools can keep generated arrays between runs (window.__memo); in the game this just runs f
const memo = (name, key, f) => window.__memo ? window.__memo(name, key, f) : f();
const buf = (data, usage) => { const b = device.createBuffer({ size: (data.byteLength + 3) & ~3, usage: usage | BU.COPY_DST }); Q.writeBuffer(b, 0, data.buffer || data, data.byteOffset || 0, data.byteLength); return b; };
const tex = (w, h, format, usage, o = {}) => device.createTexture({ size: [w, h, o.d || 1], format, usage, mipLevelCount: o.mips || 1, sampleCount: o.samples || 1, dimension: o.d ? '3d' : '2d' });

// ---------------------------------------------------------------- static resources
const sRep = device.createSampler({ addressModeU: 'repeat', addressModeV: 'repeat', magFilter: 'linear', minFilter: 'linear', mipmapFilter: 'linear', maxAnisotropy: LV > 1 ? 1 : 8 });
const sClamp = device.createSampler({ magFilter: 'linear', minFilter: 'linear' });
const sCmp = device.createSampler({ compare: 'less-equal', magFilter: 'linear', minFilter: 'linear' });
const tShadow = tex(SHADOW, SHADOW, DEPTH, TU.RENDER_ATTACHMENT | TU.TEXTURE_BINDING);
const tDummy = tex(1, 1, DEPTH, TU.RENDER_ATTACHMENT | TU.TEXTURE_BINDING);
const tShadow2 = tex(2048, 2048, DEPTH, TU.RENDER_ATTACHMENT | TU.TEXTURE_BINDING), tDummy2 = tex(1, 1, DEPTH, TU.RENDER_ATTACHMENT | TU.TEXTURE_BINDING);
const tWater = tex(WATER, WATER, HDR, TU.RENDER_ATTACHMENT | TU.TEXTURE_BINDING, { mips: 5 });
const tDetail = tex(1024, 1024, 'rgba8unorm', TU.RENDER_ATTACHMENT | TU.TEXTURE_BINDING, { mips: 11 });
const tVol = tex(NX / 2, NY / 2, 'rg8unorm', TU.TEXTURE_BINDING | TU.COPY_DST, { d: NZ / 2 });
const tMap = tex(512, 512, 'rgba8unorm', TU.TEXTURE_BINDING | TU.COPY_DST);
await say('Shaping the ocean floor…', 0.12, 900);
await genHeight(); // the 5 km open-ocean seabed (outer.js)

const UB = new Float32Array(152), UBS = new Float32Array(152), UBS2 = new Float32Array(152);
const ubo = device.createBuffer({ size: 608, usage: BU.UNIFORM | BU.COPY_DST }), uboS = device.createBuffer({ size: 608, usage: BU.UNIFORM | BU.COPY_DST }), uboS2 = device.createBuffer({ size: 608, usage: BU.UNIFORM | BU.COPY_DST });
const WT = new Float32Array(4), uboW = device.createBuffer({ size: 16, usage: BU.UNIFORM | BU.COPY_DST });

const VF = SS.VERTEX | SS.FRAGMENT;
const bgl0 = device.createBindGroupLayout({ entries: [
  { binding: 0, visibility: VF, buffer: {} },
  { binding: 1, visibility: VF, sampler: {} }, { binding: 2, visibility: VF, sampler: {} }, { binding: 3, visibility: VF, sampler: { type: 'comparison' } },
  { binding: 4, visibility: VF, texture: { sampleType: 'depth' } },
  { binding: 5, visibility: VF, texture: {} }, { binding: 6, visibility: VF, texture: {} },
  { binding: 7, visibility: VF, texture: { viewDimension: '3d' } }, { binding: 8, visibility: VF, texture: {} }, { binding: 9, visibility: VF, texture: { sampleType: 'unfilterable-float' } }, { binding: 10, visibility: VF, texture: { sampleType: 'depth' } }] });
const mkBG0 = (u, sh, sh2) => device.createBindGroup({ layout: bgl0, entries: [
  { binding: 0, resource: { buffer: u } }, { binding: 1, resource: sRep }, { binding: 2, resource: sClamp }, { binding: 3, resource: sCmp },
  { binding: 4, resource: sh.createView() }, { binding: 5, resource: tWater.createView() }, { binding: 6, resource: tDetail.createView() },
  { binding: 7, resource: tVol.createView() }, { binding: 8, resource: tMap.createView() }, { binding: 9, resource: tH.createView() }, { binding: 10, resource: sh2.createView() }] });
const bg0 = mkBG0(ubo, tShadow, tShadow2), bg0s = mkBG0(uboS, tDummy, tDummy2), bg0s2 = mkBG0(uboS2, tDummy, tDummy2);
const pl0 = device.createPipelineLayout({ bindGroupLayouts: [bgl0] });

const bglBlit = device.createBindGroupLayout({ entries: [{ binding: 0, visibility: SS.FRAGMENT, texture: {} }, { binding: 1, visibility: SS.FRAGMENT, sampler: {} }] });
const plBlit = device.createPipelineLayout({ bindGroupLayouts: [bglBlit] });
const mBlit = mod(W_BLIT);
const blitPipe = (entry, format, add) => device.createRenderPipeline({ layout: plBlit, vertex: { module: mBlit, entryPoint: 'vs' },
  fragment: { module: mBlit, entryPoint: entry, targets: [{ format, blend: add ? { color: { srcFactor: 'one', dstFactor: 'one' }, alpha: { srcFactor: 'one', dstFactor: 'one' } } : undefined }] } });
const pMip8 = blitPipe('fsMip', 'rgba8unorm'), pMip16 = blitPipe('fsMip', HDR), pDown0 = blitPipe('fsDown0', HDR), pDown = blitPipe('fsDown', HDR), pUp = blitPipe('fsUp', HDR, true);
const blitBG = (view) => device.createBindGroup({ layout: bglBlit, entries: [{ binding: 0, resource: view }, { binding: 1, resource: sClamp }] });
const colorAtt = (view, clear) => ({ view, loadOp: clear ? 'clear' : 'load', storeOp: 'store', clearValue: [0, 0, 0, 0] });

// vertex layouts
const A = (shaderLocation, offset, format) => ({ shaderLocation, offset, format });
const vbSolid = { arrayStride: 16, attributes: [A(0, 0, 'float32x3'), A(1, 12, 'snorm8x4')] };
const ibSolid = { arrayStride: 48, stepMode: 'instance', attributes: [A(2, 0, 'float32x4'), A(3, 16, 'float32x4'), A(4, 32, 'float32x4')] };
const ibLeaf = { arrayStride: 36, stepMode: 'instance', attributes: [A(0, 0, 'float32x4'), A(1, 16, 'float32x4'), A(2, 32, 'unorm8x4')] };
const ibSwim = { arrayStride: 48, stepMode: 'instance', attributes: [A(2, 0, 'float32x4'), A(3, 16, 'float32x4'), A(4, 32, 'float32x4')] };
const ibAnim = { arrayStride: 32, stepMode: 'instance', attributes: [A(2, 0, 'float32x4'), A(3, 16, 'float32x4')] };
const ibBub = { arrayStride: 32, stepMode: 'instance', attributes: [A(0, 0, 'float32x4'), A(1, 16, 'float32x4')] };
const ibSnow = { arrayStride: 16, stepMode: 'instance', attributes: [A(0, 0, 'float32x4')] };

const scenePipe = (m, vsE, fsE, buffers, o = {}) => device.createRenderPipeline({ layout: pl0,
  vertex: { module: m, entryPoint: vsE, buffers, constants: o.constants },
  fragment: { module: m, constants: o.fc, entryPoint: fsE, targets: [{ format: HDR, blend: o.blend }] },
  primitive: { topology: o.strip ? 'triangle-strip' : 'triangle-list', cullMode: o.cull || 'none' },
  depthStencil: { format: DEPTH, depthWriteEnabled: !o.blend, depthCompare: 'greater' }, multisample: { count: AA } });
const shadowPipe = (m, vsE, buffers, o = {}) => device.createRenderPipeline({ layout: pl0,
  vertex: { module: m, entryPoint: vsE, buffers, constants: o.constants },
  primitive: { topology: o.strip ? 'triangle-strip' : 'triangle-list', cullMode: o.cull || 'none' },
  depthStencil: { format: DEPTH, depthWriteEnabled: true, depthCompare: 'less', depthBias: 2, depthBiasSlopeScale: 1.5 } });

const LDR = 'rgb10a2unorm'; // graded image before the final upscale
await say('Compiling shaders…', 0.05, 300);
planCaves(); rseed(5150); caveMouths(); landInit(); isleCaves();
const mSolid = mod(W_SOLID.replace('/*ENT*/', entList())), mLeaf = mod(W_LEAF), mAnim = mod(CAP && CAPQ.has('row') ? W_ANIM.replace('/*ROW*/', 'if (i.a.w < 0.) { let q = i.p * i.b.z; let c0 = cos(i.b.y); let s0 = sin(i.b.y); let w = i.a.xyz + vec3f(q.x * c0 + q.z * s0, q.y, q.z * c0 - q.x * s0); o.cp = g.vp * vec4f(w, 1.); o.wp = w; o.n = vec3f(i.n.x * c0 + i.n.z * s0, i.n.y, i.n.z * c0 - i.n.x * s0); o.op = i.p; o.sd = i.b.x; o.lt = 1.; o.ax = i.n.w; return o; }') : W_ANIM), mSurf = mod(W_SURF), mSpr = mod(W_SPR);
const pTerrain = scenePipe(mSolid, 'vs', 'fs', [vbSolid, ibSolid], { cull: 'back' });
const vbGrid = { arrayStride: 4, attributes: [A(0, 0, 'uint16x2')] }, ibPatch = { arrayStride: 32, stepMode: 'instance', attributes: [A(1, 0, 'float32x4'), A(2, 16, 'float32x4')] };
const vbShipL = { arrayStride: 28, attributes: [A(0, 0, 'float32x3'), A(1, 12, 'snorm8x4'), A(2, 16, 'float32x2'), A(3, 24, 'uint8x4')] }, ibShipL = { arrayStride: 32, stepMode: 'instance', attributes: [A(4, 0, 'float32x4'), A(5, 16, 'float32x4')] };
const pShip = scenePipe(mSolid, 'vsShip', 'fsShip', [vbShipL, ibShipL]), pShipSh = shadowPipe(mSolid, 'vsShipS', [vbShipL, ibShipL]);
const pClip = scenePipe(mSolid, 'vsClip', 'fs', [vbGrid, ibPatch]), pClipSh = shadowPipe(mSolid, 'vsClipS', [vbGrid, ibPatch]);
bOutL = device.createBuffer({ size: NSLOT * LCAP * 36, usage: BU.VERTEX | BU.COPY_DST }); bOutR = device.createBuffer({ size: NSLOT * RK * RCAP * 48, usage: BU.VERTEX | BU.COPY_DST });
const PM = patchMesh(), vbPatch = buf(PM.v, BU.VERTEX), ixPatch = buf(PM.ix, BU.INDEX), bPatch = device.createBuffer({ size: PATCH.byteLength, usage: BU.VERTEX | BU.COPY_DST });
const pSolid = scenePipe(mSolid, 'vs', 'fs', [vbSolid, ibSolid]);
const pLeaf = scenePipe(mLeaf, 'vs', 'fs', [ibLeaf], { strip: true, constants: HIQ ? { ROWS: 16, FL: 1 } : { ROWS: 9 }, fc: HIQ ? { FL: 1 } : undefined }), LEAFN = HIQ ? 32 : 18;
const pLeaf9 = HIQ ? scenePipe(mLeaf, 'vs', 'fs', [ibLeaf], { strip: true, constants: { ROWS: 9 } }) : pLeaf;
const pLeaf5 = scenePipe(mLeaf, 'vs', 'fs', [ibLeaf], { strip: true, constants: { ROWS: 5 } });
const pLeafS = scenePipe(mLeaf, 'vs', 'fs', [ibLeaf], { strip: true, constants: { ROWS: 3, FAR: 70 } });
const pLeafF = scenePipe(mLeaf, 'vs', 'fs', [ibLeaf], { strip: true, constants: { ROWS: 3 } });
const pFish = scenePipe(mAnim, 'vsFish', 'fsFish', [vbSolid, ibSwim]);
const pManta = scenePipe(mAnim, 'vsManta', 'fsManta', [vbSolid, ibSwim]), pSwim = scenePipe(mAnim, 'vsSwim', 'fsSwim', [vbSolid, ibSwim]);
landGpu();
const pSurf = scenePipe(mSurf, 'vs', 'fs', [], { strip: true }), pBack = scenePipe(mSurf, 'vsB', 'fsB', [], { strip: true });
const pBub = scenePipe(mSpr, 'vsBub', 'fsBub', [ibBub], { strip: true, blend: { color: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha' }, alpha: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha' } } });
const ADD = { color: { srcFactor: 'one', dstFactor: 'one' }, alpha: { srcFactor: 'one', dstFactor: 'one' } };
const pSnow = scenePipe(mSpr, 'vsSnow', 'fsSnow', [ibSnow], { strip: true, blend: ADD }), pJelly = scenePipe(mSpr, 'vsJelly', 'fsJelly', [ibBub], { strip: true, blend: ADD });
const pGl = scenePipe(mLeaf, 'vsGl', 'fsGl', [ibBub], { strip: true, blend: ADD, constants: { ROWS: 7 } });
const pSolidSh = shadowPipe(mSolid, 'vs', [vbSolid, ibSolid]), pTerrSh = shadowPipe(mSolid, 'vs', [vbSolid, ibSolid], { cull: 'front' });
const pLeafSh = shadowPipe(mLeaf, 'vs', [ibLeaf], { strip: true, constants: { ROWS: 3 } });

const mWater = mod(W_WATER);
const pWater = device.createRenderPipeline({ layout: 'auto', vertex: { module: mWater, entryPoint: 'vs' }, fragment: { module: mWater, entryPoint: 'fs', targets: [{ format: HDR }] } });
const bgWater = device.createBindGroup({ layout: pWater.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer: uboW } }] });
const waterViews = [0, 1, 2, 3, 4].map((m) => tWater.createView({ baseMipLevel: m, mipLevelCount: 1 }));
const waterBG = waterViews.map((v) => blitBG(v));
const waterPass = waterViews.map((v) => ({ colorAttachments: [colorAtt(v, true)] }));

const ALPHA = { color: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha' }, alpha: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha' } };
const pJel = scenePipe(mSpr, 'vsJel', 'fsJel', [vbSolid, ibAnim], { blend: ALPHA });
const pPB = scenePipe(mSpr, 'vsPB', 'fsBub', [ibBub], { strip: true, blend: ALPHA }), pSilt = scenePipe(mSpr, 'vsSilt', 'fsSilt', [ibBub], { strip: true, blend: ALPHA }), pPlume = scenePipe(mSpr, 'vsPlume', 'fsPlume', [ibBub], { strip: true, blend: ALPHA }), pMark = scenePipe(mSpr, 'vsMark', 'fsMark', [ibBub], { strip: true, blend: ADD }), pGlow = scenePipe(mSpr, 'vsGlow', 'fsGlow', [ibBub], { strip: true, blend: ADD });
const pWorm = scenePipe(mSpr, 'vsWorm', 'fsWorm', [ibBub], { strip: true, blend: ADD }), pBeam = scenePipe(mSpr, 'vsBeam', 'fsBeam', [ibBub], { strip: true, blend: ADD }), pPool = scenePipe(mSolid, 'vsPool', 'fsPool', [ibSnow], { strip: true, blend: ALPHA });
const mRays = mod(W_RAYS), mPost = mod(W_POST), mRB = mod(W_RBLUR);
const full = (code, format) => { const m = mod(code); return device.createRenderPipeline({ layout: 'auto', vertex: { module: m, entryPoint: 'vs' }, fragment: { module: m, entryPoint: 'fs', targets: [{ format }] } }); };
const pAO = full(W_AO, 'rg16float'), pAOB = full(W_AOB, 'rg16float'), pUp2 = full(W_UP, FMT), pFx = LV > 1 ? full(W_FXAA, LDR) : null;
const UPU = new Float32Array(4), uboU = device.createBuffer({ size: 16, usage: BU.UNIFORM | BU.COPY_DST });
const pRB = device.createRenderPipeline({ layout: 'auto', vertex: { module: mRB, entryPoint: 'vs' }, fragment: { module: mRB, entryPoint: 'fs', targets: [{ format: HDR }] } });
const pRays = device.createRenderPipeline({ layout: 'auto', vertex: { module: mRays, entryPoint: 'vs' }, fragment: { module: mRays, entryPoint: 'fs', targets: [{ format: HDR }] } });
const pPost = device.createRenderPipeline({ layout: 'auto', vertex: { module: mPost, entryPoint: 'vs' }, fragment: { module: mPost, entryPoint: 'fs', targets: [{ format: LDR }] } });

// ---------------------------------------------------------------- sun + shadow matrix
const SUN = (() => { const v = [0.27, 1, -0.24], l = hypot(...v); return v.map((c) => c / l); })();
// orthographic view along the sun into m[0..15]: half width R around (x, y, z), depth d0..d1 along the sun
const SLR = [SUN[1], -SUN[0], 0]; { const l = hypot(...SLR); SLR[0] /= l; SLR[1] /= l; }
const SLU = [SUN[1] * SLR[2] - SUN[2] * SLR[1], SUN[2] * SLR[0] - SUN[0] * SLR[2], SUN[0] * SLR[1] - SUN[1] * SLR[0]];
function shadowMat(m, x, y, z, R, d0, d1) {
  const L = SUN, lr = SLR, lu = SLU;
  m[0] = lr[0] / R; m[4] = lr[1] / R; m[8] = lr[2] / R; m[12] = -(lr[0] * x + lr[1] * y + lr[2] * z) / R;
  m[1] = lu[0] / R; m[5] = lu[1] / R; m[9] = lu[2] / R; m[13] = -(lu[0] * x + lu[1] * y + lu[2] * z) / R;
  m[2] = -L[0] / (d1 - d0); m[6] = -L[1] / (d1 - d0); m[10] = -L[2] / (d1 - d0); m[14] = (d1 + L[0] * x + L[1] * y + L[2] * z) / (d1 - d0);
  m[3] = 0; m[7] = 0; m[11] = 0; m[15] = 1;
}
{
  const m = UBS;
  shadowMat(m, 0, 0, 0, 225, -175, 125);
  for (let i = 0; i < 16; i++) { UBS[16 + i] = m[i]; UB[16 + i] = m[i]; }
  for (let i = 0; i < 3; i++) { UB[48 + i] = UBS[48 + i] = UBS2[48 + i] = SUN[i]; }
  UBS2[58] = 1;
  UBS[32] = 0; UBS[33] = -20; UBS[34] = 0; UBS[35] = 0; UBS[58] = 1;
  Q.writeBuffer(uboS, 0, UBS);
}

// ---------------------------------------------------------------- world generation
if (DBG === 'compile') { await device.queue.onSubmittedWorkDone(); window.__ready = true; fail('compiled'); }
await say('Sculpting the seabed…', 0.25, 1200);
// marks a load in progress (quality.js); leaving the page before it ends is not a crash
keep('abyssalLoad', 1);
addEventListener('pagehide', () => keep('abyssalLoad', ''));
let D;
{
  const prims = primBuffer();
  const m = mod(W_DENS), p = device.createComputePipeline({ layout: 'auto', compute: { module: m, entryPoint: 'main' } });
  const size = NX * NY * NZ * 4;
  D = await memo('dens', W_DENS + prims.join(), async () => {
  const u = new ArrayBuffer(48), uu = new Uint32Array(u), uf = new Float32Array(u);
  uu[0] = NX; uu[1] = NY; uu[2] = NZ; uf[4] = OX; uf[5] = OY; uf[6] = OZ; uf[7] = VS;
  uu[8] = MESAS.length; uu[9] = ARCHES.length; uu[10] = HOLES.length; uu[11] = CLEARS.length;
  const bu = buf(new Uint8Array(u), BU.UNIFORM), bp = buf(prims, BU.STORAGE);
  const bd = device.createBuffer({ size, usage: BU.STORAGE | BU.COPY_SRC }), br = device.createBuffer({ size, usage: BU.MAP_READ | BU.COPY_DST });
  const bg = device.createBindGroup({ layout: p.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer: bu } }, { binding: 1, resource: { buffer: bd } }, { binding: 2, resource: { buffer: bp } }] });
  // 64 layers per submit, so no single GPU job runs into a driver timeout
  for (let z0 = 0; z0 < NZ; z0 += 64) {
    uu[3] = z0; const bz = buf(new Uint8Array(u), BU.UNIFORM), e1 = device.createCommandEncoder(), c1 = e1.beginComputePass();
    c1.setPipeline(p); c1.setBindGroup(0, device.createBindGroup({ layout: p.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer: bz } }, { binding: 1, resource: { buffer: bd } }, { binding: 2, resource: { buffer: bp } }] }));
    c1.dispatchWorkgroups(NX / 4, NY / 4, 16); c1.end(); Q.submit([e1.finish()]);
    await Q.onSubmittedWorkDone(); bz.destroy();
  }
  const e = device.createCommandEncoder();
  e.copyBufferToBuffer(bd, 0, br, 0, size);
  Q.submit([e.finish()]);
  await br.mapAsync(GPUMapMode.READ);
  const G = new Float32Array(br.getMappedRange().slice(0));
  br.unmap(); br.destroy(); bd.destroy(); return G;
  });
  shipPlace(D); // sets the galleon on the seabed and clears the rock out of its hull
  // rock connected to the seabed: each column's unbroken run up from the bottom is, and the rock above a gap
  // (overhangs, specks) is when it touches rock that is. What never connects is a speck of noise floating in
  // the water (surface nets would make it a small box), so it becomes water
  const S = NX * NY, R = new Uint8Array(D.length), O = [1, -1, NX, -NX, S, -S], b = new Uint8Array(NX), L = [];
  for (let i = 0; i < D.length;) { b.fill(1); for (let y = 0; y < NY; y++) for (let x = 0; x < NX; x++, i++) if (D[i] <= 0) b[x] = 0; else if (b[x]) R[i] = 1; else L.push(i); }
  for (let k = 1; k; L.reverse()) { k = 0; for (const i of L) if (!R[i] && O.some((o) => R[i + o])) R[i] = k = 1; }
  for (const i of L) if (!R[i]) D[i] = -D[i];
}
// Distance to the rock for collide(), in 1/127 m (> 0 in rock, clamped to ±1 m), kept only in the 4x4x4-voxel
// bricks near the surface, out to 189 m each way (the garden's rock ends at 186 m). CI per brick: 0 all water, 1 all rock, n brick n-2 in CG.
const CO = 4, CN = 126, CI = new Uint16Array(CN * CN * NY / 4);
let CG = new Int8Array(64 * 65534);
const cv = (x, y, z) => { const b = CI[(x >> 2) + CN * ((y >> 2) + NY / 4 * (z >> 2))]; return b > 1 ? CG[b * 64 - 128 + (x & 3) + 4 * (y & 3) + 16 * (z & 3)] : b * 254 - 127; };
{
  let n = 0;
  for (let bz = 0; bz < CN; bz++) for (let by = 1; by < NY / 4 - 1; by++) for (let bx = 0; bx < CN; bx++) {
    let lo = 127, hi = -127;
    for (let z = 0; z < 4; z++) for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) {
      const i = CO + bx * 4 + x + NX * (by * 4 + y + NY * (CO + bz * 4 + z)), gz = D[i + NX * NY] - D[i - NX * NY];
      const gx = D[i + 1] - D[i - 1], g = D[i + NX] - D[i - NX], l = sqrt(gx * gx + g * g + gz * gz) / 1.5;
      const q = round(clamp(D[i] / max(l, 0.05), -1, 1) * 127);
      CG[n * 64 + x + 4 * y + 16 * z] = q; if (q < lo) lo = q; if (q > hi) hi = q;
    }
    CI[bx + CN * (by + NY / 4 * bz)] = lo === hi && lo * lo === 16129 ? +(lo > 0) : (n++, n + 1);
  }
  CG = CG.slice(0, n * 64);
}
await say('Carving canyons…', 0.32, 400);
const T = buildTerrain(D);

// preset viewpoints (position, look-at), keys 1-6; the world generator dresses the scene around them
const POSES = [
  [10, 1.3, 7, -9, -31, -10],
  [50, 1.3, 34, 58, -23, 8],
  [-26, 2.2, -100, 0, -9, -108],
  [-55, 1.5, -18, -60, -30, 8],
  [10, 1.2, -62, 6, -22, -90],
  [3, 1.6, 62, 1, -28, 100],
];
// 120 s camera path (position, look-at, time; Catmull-Rom): the garden, over and through the galleon, then out across
// the open ocean. A y above 500 means that many metres above the seabed, minus 1000. dev.js flies along it (G, B).
const FLY = new Float32Array([
  10, -42.2, 7, -9, -31, -10, 0,
  7.5, -41.8, 5.5, -10, -31, -12, 2.5,
  9, -40.5, 18, 17, -37, 42, 6,
  22, -39.2, 40, 48, -36, 45, 10,
  38, -39.2, 46, 57, -27, 18, 14,
  48, -34, 40, 61, -30, 22, 17.5,
  54, -28, 30, 61, -32, 10, 20.5,
  63, -29, 12, 61.5, -34, -2.5, 23.5,
  61.5, -32, -2.5, 61.8, -40, -2.5, 26.5,
  61.9, -40.1, -2, 61.9, -40.1, 10, 29.5,
  61.9, -40.1, 4, 61.7, -40.1, 14, 32,
  61.6, -40.1, 11.4, 61, -34, 12, 35,
  61, -34.5, 11.4, 61, -29, 24, 38,
  61, -28, 24, 80, -28, 20, 41,
  90, -26, 0, 180, -30, -120, 45,
  180, -30, -120, 400, 1006, -470, 50,
  400, 1006, -470, 470, 1001, -520, 57,
  520, 1004, -540, 600, 1003, -480, 62,
  1150, 1012, 150, 1240, 1004, 240, 76,
  1290, 1010, 270, 1240, 1003, 230, 81,
  800, 1006, 560, 720, 1002, 640, 95,
  700, 1004, 660, 650, 1004, 700, 100,
  400, 1010, 500, 300, 1010, 380, 110,
  250, 1012, 300, 150, 1012, 200, 120,
]);
const FLYS = 7, FLYN = FLY.length / FLYS, FLYT = FLY[FLY.length - 1];
for (let i = 0; i < FLYN; i++) for (const o of [1, 4]) { const k = i * FLYS + o; if (FLY[k] > 500) FLY[k] = hAt(FLY[k - 1], FLY[k + 1]) + FLY[k] - 1000; }
const flyPts = [];
// per-frame float state lives in one preallocated array, so the frame loop allocates no heap numbers
const F = new Float64Array(56), P6 = new Float64Array(6);
const CX = 0, CY = 1, CZ = 2, YAW = 3, PIT = 4, FX = 5, FY = 6, FZ = 7, RX = 8, RZ = 9, UX = 10, UY = 11, UZ = 12, VX = 13, VY = 14, VZ = 15, TIME = 16, FLT = 17, LAST = 18, GPU = 19, HUDT = 20, SPL = 21, MX = 22, MY = 23, MZ = 24, TOR = 25, S2X = 26, S2Z = 27, TD = 28, ROL = 29, FOV = 30, BST = 31, RY = 32, LGX = 33, LGY = 34, LGZ = 35, SHK = 36, BRE = 37, NEARD = 38, SUB = 44, GRD = 45, CVK = 46, CVG = 47, AIR = 48, SPD = 39, FEX = 40, FEY = 41, STP = 42, EMT = 43;
F[S2X] = F[S2Z] = 1e9; F[FOV] = 0.6; F[SUB] = 1;
// aim the camera from P6 = position + look-at point
function aim() {
  const dx = P6[3] - P6[0], dy = P6[4] - P6[1], dz = P6[5] - P6[2];
  F[CX] = P6[0]; F[CY] = P6[1]; F[CZ] = P6[2];
  F[YAW] = atan2(dx, -dz); F[PIT] = atan2(dy, sqrt(dx * dx + dz * dz));
}
const lookAt = (x, y, z, tx, ty, tz) => { P6[0] = x; P6[1] = y; P6[2] = z; P6[3] = tx; P6[4] = ty; P6[5] = tz; aim(); };
// camera spline (Catmull-Rom over position + look-at) at parameter F[SPL]
function flyRaw() {
  const s = F[SPL]; let i = floor(s) | 0; if (i > FLYN - 2) i = FLYN - 2;
  const u = s - i, i0 = (i > 0 ? i - 1 : 0) * FLYS, i1 = i * FLYS, i2 = (i + 1) * FLYS, i3 = (i + 2 < FLYN ? i + 2 : FLYN - 1) * FLYS;
  for (let o = 0; o < 6; o++) {
    const a = FLY[i0 + o], b = FLY[i1 + o], c = FLY[i2 + o], d = FLY[i3 + o];
    P6[o] = 0.5 * (2 * b + (c - a) * u + (2 * a - 5 * b + 4 * c - d) * u * u + (3 * b - a - 3 * c + d) * u * u * u);
  }
  aim();
}
// camera on the scripted path at time F[FLT]: each segment takes the time its points give
function flyAt() {
  const t = F[FLT] < 0 ? 0 : F[FLT] > FLYT ? FLYT : F[FLT]; let i = 0;
  while (i < FLYN - 2 && FLY[(i + 1) * FLYS + 6] <= t) i++;
  const t0 = FLY[i * FLYS + 6], t1 = FLY[(i + 1) * FLYS + 6]; let u = (t - t0) / (t1 - t0); u = u < 0 ? 0 : u > 1 ? 1 : u;
  F[SPL] = i + u; flyRaw();
}
for (let t = 0; t <= FLYT; t += 0.1) { F[FLT] = t; flyAt(); flyPts.push([F[CX], F[CY], F[CZ]]); }
for (const p of POSES) flyPts.push([p[0], -40, p[2]]);

await say('Growing kelp…', 0.73, 2500);
const Wd = makeWorld(D, T, flyPts, POSES);
for (const p of POSES) p[1] += Wd.gy(p[0], p[2]);
PLACES.unshift(['Galleon', SHIP.c[0], SHIP.c[2]]);
PLACES.push(['Deep basin', 1500, -1350, 160], ['Reef plateau', -1450, 1300, 120]); PLACES.push(['Lantern Mountain', LAND.tw[0], LAND.tw[2], 145], ['Diving plank', LAND.edge[0], LAND.edge[2], 7]);
// the map reads the garden's own seabed in the middle
for (let j = 0; j < WN; j++) { const z = W0 + (j + 0.5) * WC; if (abs(z) < 186) for (let i = 0; i < WN; i++) { const x = W0 + (i + 0.5) * WC; if (abs(x) < 186) HM[(i + j * WN) * 2] = Wd.gy(x, z); } }
D = Wd.gy = T.smp = null; // with gy goes the generator's working memory (about 200 MB)

await say('Building set pieces…', 0.94, 1200);
// mesh ids: 0-3 boulders, 4-9 free, 10 whale fluke, 11 free, 12 manta, 13 free,
// 14-20 rock chunks + pebbles, 21-22 free, 23-25 far LOD of the large rock chunks
const meshes = [meshChunk(1, 3), meshChunk(7, 3), meshChunk(13, 3), meshChunk(22, 3),
  ...[0, 1, 2, 3, 4, 5].map(() => meshChunk(9, 0))].map((m) => m.build());
const MON = await buildMons();
const GAL = await buildShip(), vbShip = buf(GAL.vb, BU.VERTEX), ixShip = buf(GAL.ib, BU.INDEX), inShipB = buf(new Float32Array([...SHIP.c, 1, ...SHIP.q]), BU.VERTEX);
const SL3 = [0, 0, 0], drawShip = (r, n) => { r.setVertexBuffer(0, vbShip); r.setVertexBuffer(1, inShipB); r.setIndexBuffer(ixShip, 'uint32'); r.drawIndexed(n); };
meshes.push(meshFluke(), meshChunk(9, 0).build(), // 11: free
  meshManta().build(), meshChunk(9, 0).build(), // 13: free
 
  meshChunk(3).build(), meshChunk(11).build(), meshChunk(29).build(), meshChunk(5, 3).build(), meshChunk(17, 3).build(), meshChunk(41, 3).build(), meshChunk(9, 1).build(), meshChunk(9, 0).build(), meshChunk(9, 0).build(), meshChunk(5, 2, 1).build(), meshChunk(17, 2, 1).build(), meshChunk(41, 2, 1).build());
// sponges and corals, then small life (reef.js): [fine mesh, plain mesh]
const PROPM = [], reefM = (f, n) => { for (let i = 0; i < n; i++) { const a = f(i, 1).build(), b = HIQ || LV < 2 ? f(i, 0).build() : a; meshes.push(a); if (b !== a) meshes.push(b); PROPM.push([b, a]); } }; reefM(propMesh, NPROP); reefM(tinyMesh, NTINY);
const FISHM = FSP.map((_, i) => { const a = fishMesh(i, 0).build(), b = HIQ ? fishMesh(i, 1).build() : a; meshes.push(a); if (b !== a) meshes.push(b); return [b, a]; }); // [fine, plain] of each small fish (fish.js)
const JELM = jellyMesh(HIQ).build(); meshes.push(JELM);
for (const m of MON) if (m.mesh) { m.mi = meshes.length; meshes.push(m.mesh); }
const SWI = meshes.length; for (const m of await buildLife()) meshes.push(m);
const LIFE = makeLife(); faunaInit(LIFE, Wd.mantas); const JEL = makeJellies(), ibJel = buf(JEL, BU.VERTEX), JELB = Array.from({ length: JEL.length / 560 }, (_, b) => { let x = 0, z = 0; for (let i = 0; i < 70; i++) { x += JEL[b * 560 + i * 8] / 70; z += JEL[b * 560 + i * 8 + 2] / 70; } return [x, z]; }); // blooms of 70: their middles
// caves: rock, dripstone and crystals; guideline, chamber furniture and puzzle pieces in the galleon's vertex format
await say('Hollowing out the caves…', 0.97, 1500);
await buildCaves(); critterInit(); moreInit();
const cavPair = (a, b) => { const k = meshes.push(a.build()) - 1; return [k, b ? meshes.push(b.build()) - 1 : k]; };
dressCaves([...Array.from({ length: NDRIP }, (_, k) => cavPair(dripMesh(k, 0), HIQ && dripMesh(k, 1))), [14, 14], [15, 15], ...Array.from({ length: NCRYS }, (_, k) => cavPair(crysMesh(k)))]);
const cavX = new Hard(); buildPuzzles(cavX); const cavXp = cavX.i.length; caveLine(cavX); caveTemple(cavX); reelInit();
const vbCavX = (() => { const n = cavX.n, u = new Uint8Array(n * 28), f = new Float32Array(u.buffer), b = new Uint8Array(cavX.b.buffer); for (let i = 0; i < n; i++) { const q = i * 28, s = i * 8; for (let k = 0; k < 3; k++) { f[i * 7 + k] = cavX.p[i * 5 + k]; u[q + 12 + k] = b[s + k]; } u[q + 15] = 112; f[i * 7 + 4] = cavX.p[i * 5 + 3]; f[i * 7 + 5] = cavX.p[i * 5 + 4]; u[q + 24] = b[s + 4]; u[q + 25] = b[s + 5]; } return buf(u, BU.VERTEX); })(), ixCavX = buf(new Uint32Array(cavX.i), BU.INDEX);
PZ.stat = PZ.parts.reduce((L, p) => { const [a, n] = p.r; return L.flatMap(([s, e]) => a >= s && a < e ? [[s, a], [a + n, e]] : [[s, e]]); }, [[0, cavXp]]).filter(([s, e]) => e > s);
PZ.buf = buf(PINST, BU.VERTEX); PZ.bb = buf(PZ.beams, BU.VERTEX); PZ.worms = makeWorms(); PZ.wb = buf(PZ.worms, BU.VERTEX);
const inId = buf(new Float32Array([0, 0, 0, 1, 0, 0, 0, 1]), BU.VERTEX), inCave = buf(new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 11, 0, 1, 0]), BU.VERTEX), bPool = buf(new Float32Array(CAVE.ch.flatMap((c) => [c.x, c.W, c.z, 26])), BU.VERTEX);
CAVE.ch.forEach((c) => PLACES.push([c.name, c.x, c.z, 20, c.W])); GREAT.forEach((g) => PLACES.push([g.name, g.x, g.z, min(g.e[2], 34), g.y]));
const bShaft = buf(new Float32Array(GREAT.flatMap((g) => g.beams.flatMap(([a, w, b, k]) => [...a, w, ...b, k]))), BU.VERTEX); CAVE.ents.forEach((e, i) => PLACES.push([`${['Sinkhole', 'Blue hole', 'Dark mouth', 'Chimney', 'Well', 'Rift', 'Gullet', 'Drop', 'Shaft', 'Swallow hole', 'The green pool', 'Bay cave'][i]}`, e.x, e.z, 14]));

placeRelics(); relicBuild(); ldr.rel = relicLand();
for (const { data: d } of Wd.tiny) for (let i = 0; i < d.length; i += 12) if (RELICS.some((r) => hypot(d[i] - r.p[0], d[i + 1] - r.p[1], d[i + 2] - r.p[2]) < 0.9)) d[i + 3] = 0; // no urchin sits on a relic
const bMark = buf(RELM, BU.VERTEX), bPB = buf(PBD, BU.VERTEX), bPS = buf(PSD, BU.VERTEX);
const NPLUME = [40, 24, 14][LV], bPlume = buf(new Float32Array(Array.from({ length: NPLUME }, (_, k) => VENTS_W.flatMap((v, j) => [...v, k / NPLUME, VENTP[j][2] / 9, j * 1.7, NPLUME, 0])).flat()), BU.VERTEX);
const ibMon = buf(new Float32Array(MON.flatMap((m) => m.inst)), BU.VERTEX), inMon = buf(new Float32Array(MON.flatMap((m) => m.inst.slice(0, 8))), BU.VERTEX);
let nV = 0, nI = 0;
for (const m of meshes) { m.v0 = nV; m.i0 = nI; nV += m.nv; nI += m.ib.length; }
const allV = new Uint8Array(nV * 16), allI = new Uint32Array(nI);
for (const m of meshes) { allV.set(new Uint8Array(m.vb), m.v0 * 16); allI.set(m.ib, m.i0); }
const vbMesh = buf(allV, BU.VERTEX), ibMesh = buf(allI, BU.INDEX);
const vbTerrain = buf(new Uint8Array(T.vb), BU.VERTEX), ibTerrain = buf(T.ib, BU.INDEX);
const nSolid = Wd.solids.data.length / 12;
const solidData = new Float32Array((nSolid + 1) * 12); solidData.set(Wd.solids.data); solidData.set([0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 1, 0], nSolid * 12);
const ibSolids = buf(solidData, BU.VERTEX);
const ibChunk = Wd.chunks.map((c) => buf(c.data, BU.VERTEX)), ibProp = Wd.props.map((c) => buf(c.data, BU.VERTEX)), ibTiny = Wd.tiny.map((c) => buf(c.data, BU.VERTEX));
const REEF_N = HIQ ? 7 : 3, TINY_D = LV > 1 ? 9 : 22; // how far out (m) the fine reef meshes and the small life are drawn
const ibBig = buf(new Uint8Array(Wd.big.buf), BU.VERTEX), ibBigF = buf(new Uint8Array(Wd.bigF.buf), BU.VERTEX), ibSmall = buf(new Uint8Array(Wd.small.buf), BU.VERTEX);
schoolInit(); const ibBubbles = buf(Wd.bubbles, BU.VERTEX), ibSnowB = buf(Wd.snow, BU.VERTEX);
const ibGl = buf(Wd.glints, BU.VERTEX), nGl = Wd.glints.length / 8;
const nBub = Wd.bubbles.length / 8, nSnow = Wd.snow.length / 4;
const MANTA = meshes[12];
Q.writeTexture({ texture: tVol }, Wd.volD, { bytesPerRow: NX, rowsPerImage: NY / 2 }, [NX / 2, NY / 2, NZ / 2]);
Q.writeTexture({ texture: tMap }, Wd.gm, { bytesPerRow: 2048 }, [512, 512]);

// ---------------------------------------------------------------- one-time bakes: detail texture, shadow map
{
  const m = mod(W_DETAIL), p = device.createRenderPipeline({ layout: 'auto', vertex: { module: m, entryPoint: 'vs' }, fragment: { module: m, entryPoint: 'fs', targets: [{ format: 'rgba8unorm' }] } });
  const e = device.createCommandEncoder();
  let r = e.beginRenderPass({ colorAttachments: [colorAtt(tDetail.createView({ baseMipLevel: 0, mipLevelCount: 1 }), true)] });
  r.setPipeline(p); r.draw(3); r.end();
  for (let i = 1; i < 11; i++) {
    r = e.beginRenderPass({ colorAttachments: [colorAtt(tDetail.createView({ baseMipLevel: i, mipLevelCount: 1 }), true)] });
    r.setPipeline(pMip8); r.setBindGroup(0, blitBG(tDetail.createView({ baseMipLevel: i - 1, mipLevelCount: 1 }))); r.draw(3); r.end();
  }
  r = e.beginRenderPass({ colorAttachments: [], depthStencilAttachment: { view: tShadow.createView(), depthClearValue: 1, depthLoadOp: 'clear', depthStoreOp: 'store' } });
  r.setBindGroup(0, bg0s);
  r.setPipeline(pTerrSh);
  r.setVertexBuffer(0, vbTerrain); r.setVertexBuffer(1, ibSolids); r.setIndexBuffer(ibTerrain, 'uint32');
  r.drawIndexed(T.ib.length, 1, 0, 0, nSolid);
  r.setPipeline(pSolidSh); r.setVertexBuffer(0, vbMesh); r.setIndexBuffer(ibMesh, 'uint32');
  for (let i = 0; i < 12; i++) { const g = Wd.solids.ranges[i]; if (g[1]) r.drawIndexed(meshes[i].ib.length, g[1], meshes[i].i0, meshes[i].v0, g[0]); }
  // small rocks, sponges and corals (~35M triangles) only on High: too much for a phone's driver
  const all = !LV && !CAPQ.has('quick'); // ?quick: the verification tools skip them
  if (all) for (let i = 0; i < NCHUNK; i++) { r.setVertexBuffer(1, ibChunk[i]); r.drawIndexed(meshes[14 + i].ib.length, Wd.chunks[i].n, meshes[14 + i].i0, meshes[14 + i].v0, 0); }
  if (all) for (let i = 0; i < NPROP; i++) if (Wd.props[i].n) { const m = PROPM[i][1]; r.setVertexBuffer(1, ibProp[i]); r.drawIndexed(m.ib.length, Wd.props[i].n, m.i0, m.v0, 0); }
  r.setPipeline(pShipSh); drawShip(r, GAL.nBig);
  r.setPipeline(pLeafSh); r.setVertexBuffer(0, ibBig); r.draw(6, Wd.big.n);
  r.end();
  Q.submit([e.finish()]);
}
// the GPU has its own copies now: let go of the generator's (about 300 MB)
Wd.chunks.slice(0, 6).forEach((c) => hardAdd(c.data, 0, HMIN)); hardPack();
for (const o of [Wd.big, Wd.bigF, Wd.small, ...Wd.chunks, ...Wd.props]) o.buf = o.data = 0;
Wd.glints = Wd.volD = Wd.gm = T.vb = T.ib = T.wp = T.wn = 0;

// ---------------------------------------------------------------- render targets (rebuilt on resize)
// The scene is drawn at `pix` pixels and scaled up to the window. frame() tunes it and the draw distance scale `det`
// for 60 fps; both start where the last visit left them.
const PIXMAX = 2560 * 1440, PIXMIN = mob ? 25e4 : 5e5, DETMIN = 0.4;
let passFx, bgFx;
let W = 0, H = 0, DW = 0, DH = 0, pix = +SV[1] || (LV > 1 ? 41e4 : mob ? 1280 * 720 : PIXMAX), det = +SV[2] || 1, dynN = 0, dynT = 0, dynG = 0, dynGN = 0, dynBad = 0, dynOk = 0, dynWait = 3;
let capT, capV, capB;
let passUp, bgUp, passAO, passAOB, bgAO, bgAOB, passScene, passRays, passBlur, bgBlur, passPost, bgRays, bgPost, bloomPass = [], bloomBG = [], targets = [];
const NB = 6;
function resize() {
  DW = max(2, round(canvas.clientWidth * devicePixelRatio)); DH = max(2, round(canvas.clientHeight * devicePixelRatio));
  if (CAP) { DW = +CAPQ.get('w') || 2560; DH = +CAPQ.get('h') || 1440; if (!PH.w) pix = DW * DH; }
  if (PH.w) { DW = PH.w; DH = PH.hh; } // a picture is being taken: the window keeps its size
  const s = min(1, sqrt(pix / (DW * DH)));
  const w = max(2, round(DW * s) & ~1), h = max(2, round(DH * s) & ~1);
  if (w === W && h === H && canvas.width === DW && canvas.height === DH) return;
  dynN = dynG = dynGN = 0; dynT = -300; // let the new size settle before measuring again
  W = w; H = h; if (!PH.w) { canvas.width = DW; canvas.height = DH; } photoFree();
  if (CAP) { capT?.destroy(); capT = tex(W, H, FMT, TU.RENDER_ATTACHMENT | TU.COPY_SRC); capV = capT.createView(); capB?.destroy(); capB = device.createBuffer({ size: W * H * 4, usage: BU.COPY_DST | BU.MAP_READ }); }
  else if (!PH.w) ctx.configure({ device, format: FMT, alphaMode: 'opaque' });
  for (const t of targets) t.destroy();
  const tMS = tex(AA > 1 ? W : 1, H, HDR, TU.RENDER_ATTACHMENT, { samples: AA }), tDp = tex(W, H, DEPTH, TU.RENDER_ATTACHMENT | TU.TEXTURE_BINDING, { samples: AA });
  const tRes = tex(W, H, HDR, TU.RENDER_ATTACHMENT | TU.TEXTURE_BINDING), tRay = tex(W / 2, H / 2, HDR, TU.RENDER_ATTACHMENT | TU.TEXTURE_BINDING), tRay2 = tex(W / 2, H / 2, HDR, TU.RENDER_ATTACHMENT | TU.TEXTURE_BINDING);
  const tL = tex(W, H, LDR, TU.RENDER_ATTACHMENT | TU.TEXTURE_BINDING), tAO = tex(W / 2, H / 2, 'rg16float', TU.RENDER_ATTACHMENT | TU.TEXTURE_BINDING), tAO2 = tex(W / 2, H / 2, 'rg16float', TU.RENDER_ATTACHMENT | TU.TEXTURE_BINDING);
  targets = [tMS, tDp, tRes, tRay, tRay2, tL, tAO, tAO2]; let vUp = tL.createView();
  if (pFx) { const t = tex(W, H, LDR, TU.RENDER_ATTACHMENT | TU.TEXTURE_BINDING); targets.push(t); bgFx = device.createBindGroup({ layout: pFx.getBindGroupLayout(0), entries: [{ binding: 0, resource: vUp }, { binding: 1, resource: sClamp }] }); vUp = t.createView(); passFx = { colorAttachments: [colorAtt(vUp, true)] }; }
  const bl = [];
  for (let i = 0; i < NB; i++) { const t = tex(max(1, W >> (i + 1)), max(1, H >> (i + 1)), HDR, TU.RENDER_ATTACHMENT | TU.TEXTURE_BINDING); bl.push(t); targets.push(t); }
  PH.src = vUp; const vDp = PH.dp = tDp.createView(), vRes = tRes.createView(), vRay = tRay.createView(), vRay2 = tRay2.createView(), vBl = bl.map((t) => t.createView());
  // without anti-aliasing (Low) the scene goes straight into the resolve target, and tMS is one unused column
  passScene = { colorAttachments: [{ view: AA > 1 ? tMS.createView() : vRes, resolveTarget: AA > 1 ? vRes : undefined, loadOp: 'clear', storeOp: AA > 1 ? 'discard' : 'store', clearValue: [0, 0, 0, 1] }],
    depthStencilAttachment: { view: vDp, depthClearValue: 0, depthLoadOp: 'clear', depthStoreOp: 'store' } };
  passRays = { colorAttachments: [colorAtt(vRay, true)] };
  passBlur = { colorAttachments: [colorAtt(vRay2, true)] };
  bgBlur = device.createBindGroup({ layout: pRB.getBindGroupLayout(0), entries: [{ binding: 0, resource: vRay }] });
  passPost = { colorAttachments: [colorAtt(tL.createView(), true)] };
  passUp = { colorAttachments: [{ view: null, loadOp: 'clear', storeOp: 'store', clearValue: [0, 0, 0, 1] }] };
  bgUp = device.createBindGroup({ layout: pUp2.getBindGroupLayout(0), entries: [{ binding: 0, resource: vUp }, { binding: 1, resource: sClamp }, { binding: 2, resource: { buffer: uboU } }] });
  UPU[0] = 1 / DW; UPU[1] = 1 / DH; UPU[2] = W / DW;
  passAO = { colorAttachments: [colorAtt(tAO.createView(), true)] }; passAOB = { colorAttachments: [colorAtt(tAO2.createView(), true)] };
  bgAO = device.createBindGroup({ layout: pAO.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer: ubo } }, { binding: 1, resource: vDp }] });
  bgAOB = device.createBindGroup({ layout: pAOB.getBindGroupLayout(0), entries: [{ binding: 0, resource: tAO.createView() }] });
  bgRays = device.createBindGroup({ layout: pRays.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer: ubo } }, { binding: 1, resource: sRep }, { binding: 2, resource: sCmp },
    { binding: 3, resource: tShadow.createView() }, { binding: 4, resource: tWater.createView() }, { binding: 5, resource: vDp }, { binding: 6, resource: tVol.createView() }, { binding: 7, resource: sClamp }, { binding: 8, resource: tShadow2.createView() }] });
  bgPost = device.createBindGroup({ layout: pPost.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer: ubo } }, { binding: 1, resource: sClamp }, { binding: 2, resource: vRes },
    { binding: 3, resource: vRay2 }, { binding: 4, resource: vBl[0] }, { binding: 5, resource: vDp }, { binding: 6, resource: tAO2.createView() }] });
  bloomPass = []; bloomBG = [];
  // down: res -> b0 -> ... -> b5 ; up: b5 -> b4 (additive) ... -> b0
  for (let i = 0; i < NB; i++) { bloomPass.push({ colorAttachments: [colorAtt(vBl[i], true)] }); bloomBG.push(blitBG(i ? vBl[i - 1] : vRes)); }
  for (let i = NB - 1; i > 0; i--) { bloomPass.push({ colorAttachments: [colorAtt(vBl[i - 1], false)] }); bloomBG.push(blitBG(vBl[i])); }
  UB[52] = W; UB[53] = H; UB[54] = 1 / W; UB[55] = 1 / H;
}
resize();
addEventListener('resize', resize);

// ---------------------------------------------------------------- timing (GPU timestamp queries)
let qs, qResolve, qRead = [], tsBegin, tsEnd;
if (hasTS) {
  qs = device.createQuerySet({ type: 'timestamp', count: 2 });
  qResolve = device.createBuffer({ size: 16, usage: BU.QUERY_RESOLVE | BU.COPY_SRC });
  for (let i = 0; i < 6; i++) {
    const b = device.createBuffer({ size: 16, usage: BU.MAP_READ | BU.COPY_DST });
    const o = { b, busy: false, done: null };
    o.done = () => {
      const a = new BigInt64Array(b.getMappedRange());
      const ms = Number(a[1] - a[0]) / 1e6; F[GPU] = ms; b.unmap(); o.busy = false;
      if (dynT > 0 && ms > 0 && ms < 1e3) { dynG += ms; dynGN++; }
    };
    o.fail = () => { o.busy = false; };
    qRead.push(o);
  }
  tsBegin = { querySet: qs, beginningOfPassWriteIndex: 0 }; tsEnd = { querySet: qs, endOfPassWriteIndex: 1 };
}

// ---------------------------------------------------------------- frame
let hud = false, torchOn = true;
let rfT = 1e3 / 60, rfN = 0, rfMin = 1e9, dynTgt = 11.7; // display refresh period (ms) and the GPU time to aim for
let kf = 0, kb = 0, kl = 0, kr = 0, ku = 0, kd = 0, ks = 0, mdx = 0, mdy = 0, lkx = 0, lky = 0, l2x = 0, l2y = 0, hN = 0, hMax = 0, hMin = 1e9, hPer = 1e9, hLate = 0, hTot = 0;
const NEAR = 0.1, EXPO = 0.72, RAYS = 0.54;
const submitList = [null];
const passSh2 = { colorAttachments: [], depthStencilAttachment: { view: tShadow2.createView(), depthClearValue: 1, depthLoadOp: 'clear', depthStoreOp: 'store' } };
const rowOrd = new Uint8Array(CELLS);
// Draws the cells of a cell-sorted buffer that are in view and within [minD, maxD) (scaled by `det`, but not for the
// terrain) as merged runs, nearest rows first.
function drawCells(r, start, lo, hi, mar, indexed, verts, minD, maxD) {
  const cx = F[CX], cy = F[CY], cz = F[CZ], fx = F[FX], fy = F[FY], fz = F[FZ], rx = F[RX], rz = F[RZ], ux = F[UX], uy = F[UY], uz = F[UZ];
  const ds = indexed === 1 ? 1 : det * det, TANH = F[FOV], ry = F[RY];
  const tx = TANH * W / H, hw = CELLW * 0.5, ex = hw + mar, min2 = minD * minD * ds, max2 = maxD * maxD * ds;
  for (let k = 0; k < CELLS; k++) {
    const rw = rowOrd[k], row = rw * CELLS, pz = OZ + (rw + 0.5) * CELLW - cz, hz = max(abs(pz) - hw, 0);
    let run = -1;
    for (let x = 0; x <= CELLS; x++) {
      const c = row + x; let v = false;
      if (x < CELLS) {
        const l = lo[c], h = hi[c];
        if (l <= h) {
          const px = OX + (x + 0.5) * CELLW - cx, py = (l + h) * 0.5 - cy, ey = (h - l) * 0.5 + mar, hx = max(abs(px) - hw, 0), h2 = hx * hx + hz * hz;
          if (h2 < max2 && h2 >= min2) {
            const lim = px * fx + py * fy + pz * fz + ex * abs(fx) + ey * abs(fy) + ex * abs(fz);
            if (lim >= 0 && abs(px * rx + py * ry + pz * rz) - ex * (abs(rx) + abs(rz)) - ey * abs(ry) <= lim * tx) v = abs(px * ux + py * uy + pz * uz) - ex * (abs(ux) + abs(uz)) - ey * abs(uy) <= lim * TANH;
          }
        }
      }
      if (v) { if (run < 0) run = c; } else if (run >= 0) {
        const a = start[run], n = start[c] - a;
        if (n > 0) { if (indexed === 1) r.drawIndexed(n * 6, 1, a * 6, 0, nSolid); else if (indexed) r.drawIndexed(indexed.ib.length, n, indexed.i0, indexed.v0, a); else r.draw(verts, n, 0, a); }
        run = -1;
      }
    }
  }
}
// is open-ocean tile slot s within maxD (scaled by det) and in front of the camera? leaves its distance in F[TD]
function tileVis(s, cx, cy, cz, maxD) {
  const k = slotKey[s], tx = Math.round(k / 4096), tz = k - tx * 4096, px = (tx + 0.5) * TS - cx, pz = (tz + 0.5) * TS - cz, py = (slotLo[s] + slotHi[s]) * 0.5 - cy;
  const hx = max(abs(px) - TS / 2, 0), hz = max(abs(pz) - TS / 2, 0), d = sqrt(hx * hx + hz * hz); F[TD] = d;
  if (d > maxD * det) return false;
  return inView(px, py, pz, TS * 0.71 + (slotHi[s] - slotLo[s]) * 0.5);
}
// does a sphere (centre relative to the camera) touch the view frustum?
function inView(px, py, pz, r) {
  const f = px * F[FX] + py * F[FY] + pz * F[FZ]; if (f < -r) return false;
  const th = F[FOV], tw = th * W / H, h = px * F[RX] + py * F[RY] + pz * F[RZ], v = px * F[UX] + py * F[UY] + pz * F[UZ];
  return abs(h) <= f * tw + r * sqrt(1 + tw * tw) && abs(v) <= f * th + r * sqrt(1 + th * th);
}
// is a solid body (galleon, monument) in view and near enough to show through the water?
function bodyVis(b, cx, cy, cz, maxD) { const x = b.c[0] - cx, y = b.c[1] - cy, z = b.c[2] - cz, m = maxD + b.r; return x * x + y * y + z * z < m * m && inView(x, y, z, b.r); }
// metres from a point to the box round a body
function bodyAway(b, x, y, z) { const m = b.m, dx = x - b.c[0], dy = y - b.c[1], dz = z - b.c[2]; let s = 0; for (let k = 0; k < 3; k++) { const l = m[k * 3] * dx + m[k * 3 + 1] * dy + m[k * 3 + 2] * dz, e = max(b.o[k] - l, l - b.o[k] - (b.cn[k] - 1) * b.gs, 0); s += e * e; } return sqrt(s); }
const ENTR = 230; // from this close the sinkholes are open, and their rock is drawn
// cave rock, dripstone, the guideline and the chambers near the camera
function drawCaves(r, cx, cy, cz) {
  const O = CAVE.org, I = CAVE.info, D = F[CVK] > 0.2 ? 230 : 120, H = CCH / 2, far = F[CVK] < 0.02;
  r.setPipeline(pSolid); r.setVertexBuffer(0, CAVE.vb); r.setVertexBuffer(1, inCave); r.setIndexBuffer(CAVE.ib, 'uint16');
  for (let i = 0; i < CAVE.n; i++) { const n = I[i * 4 + 2]; if (!n) continue; const x = O[i * 3] + H - cx, y = O[i * 3 + 1] + H - cy, z = O[i * 3 + 2] + H - cz; let near = x * x + y * y + z * z < D * D; if (!near && far) for (let k = 0; k < CAVE.ents.length && !near; k++) { const e = CAVE.ents[k], ex = e.x - cx, ez = e.z - cz; near = ex * ex + ez * ez < ENTR * ENTR && abs(x - ex) < 34 && abs(z - ez) < 34 && abs(y - e.h + cy) < 45; } if (near && inView(x, y, z, 26)) r.drawIndexed(n, 1, I[i * 4 + 1], I[i * 4]); }
  r.setVertexBuffer(0, vbMesh); r.setVertexBuffer(1, CAVE.decB); r.setIndexBuffer(ibMesh, 'uint32');
  for (const [mi, mf, L] of CAVE.dec) for (let i = 0; i < L.length; i++) { const q = L[i], x = q[0] - cx, y = q[1] - cy, z = q[2] - cz; const d2 = x * x + y * y + z * z; if (d2 < 90 * 90 && inView(x, y, z, 28)) { const m = meshes[d2 < 30 * 30 ? mf : mi]; r.drawIndexed(m.ib.length, q[4], m.i0, m.v0, q[3]); } }
  r.setPipeline(pShip); r.setVertexBuffer(0, vbCavX); r.setVertexBuffer(1, inId); r.setIndexBuffer(ixCavX, 'uint32');
  for (const [p, a, n] of CAVE.lineR) { const x = p[0] - cx, y = p[1] - cy, z = p[2] - cz; if (x * x + y * y + z * z < 90 * 90) r.drawIndexed(n, 1, a); }
  reelDraw(r, cx, cy, cz); r.setVertexBuffer(0, vbCavX); r.setIndexBuffer(ixCavX, 'uint32');
  for (const [p, a, n] of CAVE.sets) if (hypot(p[0] - cx, p[2] - cz) < 130) r.drawIndexed(n, 1, a);
  if (PZ.act < 0) return; for (const [s, e] of PZ.stat) r.drawIndexed(e - s, 1, s);
  r.setVertexBuffer(1, PZ.buf); for (let i = 0; i < PZ.parts.length; i++) { const p = PZ.parts[i]; if (p.c === PZ.act) r.drawIndexed(p.r[1], 1, p.r[0], 0, i); }
}
// where the diver is with respect to the caves: darkness, chamber, water level; fills the cave part of the uniforms
function caveTick(dt) {
  const x = F[CX], y = F[CY], z = F[CZ], below = hAt(x, z) - y, c = below > 1 ? caveD(x, y, z) : 3; let k = 0;
  if (c < 2.9 && below > 1) k = clamp((below - 1) / 14, 0.02, 1); else for (const e of CAVE.ents) if (hypot(e.x - x, e.z - z) < ENTR) k = 0.001;
  F[CVK] = k; PZ.act = -1; for (let i = 0; i < 4; i++) { const C = CAVE.ch[i]; if (hypot(C.x - x, C.z - z) < 46 && abs(y - C.W) < 26) PZ.act = i; }
  const C = PZ.act < 0 ? null : CAVE.ch[PZ.act], inC = C && hypot(C.x - x, C.z - z) < 24; F[SUB] = inC ? clamp((C.W - y + 1.45) / 1.35, 0, 1) : 1;
  LAND.zone = !inC && inLand(x, z) && y > -2.5 && landAt(x, z) > -2 ? 1 : 0; if (LAND.zone) F[SUB] = clamp((1.9 - y) / 1.6, 0, 0.62);
  UB[80] = k; UB[81] = inC && y > C.W ? 1 : 0; UB[82] = C ? C.W : -1e3; UB[83] = C ? 1 : 0; if (C) puzzleTick(dt); else if (PZ.prompt && !PZ.prompt.reel) { PZ.prompt = null; $g('pr').className = ''; } greatTick(x, y, z); for (let i = 0; i < 32; i++) UB[84 + i] = LAMP[i];
}
// the torch by an air chamber's pool: in air, and in the clear shallows, nothing takes the glare off the rock
function chamberDim() { if (PZ.act < 0) return 1; if (UB[81]) return 0.11; const C = CAVE.ch[PZ.act]; return 1 - 0.85 * smooth(24, 13, hypot(C.x - F[CX], C.z - F[CZ])) * smooth(C.W - 8, C.W - 3, F[CY]); }
// in or near a great cavern: its lights and the haze that shows its size, coming up as you enter
function greatTick(x, y, z) {
  const lit = 0.3 + 0.7 * SKY.day * (1 - 0.4 * SKY.s); // daylight through the holes in the roof
  F[CVG] = 0; if (PZ.act >= 0 || F[CVK] < 0.02) { LAMP[31] = 0; return; }
  for (let i = 0; i < GREAT.length; i++) { const g = GREAT[i], d = gIn(g, x, y, z); if (d > 1.7) continue; const k = clamp((1.7 - d) / 0.6, 0, 1); F[CVG] = i + 1; UB[82] = 1e3; UB[83] = 1;
    for (let j = 0; j < 3; j++) { const l = g.lamps[j], o = j * 8; LAMP[o] = l[0][0]; LAMP[o + 1] = l[0][1]; LAMP[o + 2] = l[0][2]; LAMP[o + 3] = l[1]; for (let q = 0; q < 3; q++) LAMP[o + 4 + q] = l[2][q] * k * lit; }
    LAMP[27] = 0; for (let q = 0; q < 3; q++) LAMP[24 + q] = g.haze[q] * k * lit; LAMP[31] = k * lit; }
}
// draws the open-ocean shadow map (matrix already in uboS2)
function shadow2(e, cx, cz) {
  const r = e.beginRenderPass(passSh2); r.setBindGroup(0, bg0s2);
    r.setPipeline(pClipSh); r.setVertexBuffer(0, vbPatch); r.setVertexBuffer(1, bPatch); r.setIndexBuffer(ixPatch, 'uint16'); r.drawIndexed(PQ * PQ * 6, NPATCH);
    r.setPipeline(pSolidSh); r.setVertexBuffer(0, vbMesh); r.setVertexBuffer(1, ibMon); r.setIndexBuffer(ibMesh, 'uint32');
    let hard = 0; for (let i = 0; i < MON.length; i++) { const b = BODIES[i + 1], dx = b.c[0] - cx, dz = b.c[2] - cz; if (dx * dx + dz * dz > (240 + b.r) * (240 + b.r)) continue; if (MON[i].hard) hard = 1; if (MON[i].mesh) { const m = meshes[MON[i].mi]; r.drawIndexed(m.ib.length, 1, m.i0, m.v0, i); } }
    if (hard) { r.setPipeline(pShipSh); for (let i = 0; i < MON.length; i++) { const h = MON[i].hard, b = BODIES[i + 1], dx = b.c[0] - cx, dz = b.c[2] - cz; if (h && dx * dx + dz * dz < (240 + b.r) * (240 + b.r)) { r.setVertexBuffer(0, h.vb); r.setVertexBuffer(1, inMon); r.setIndexBuffer(h.ib, 'uint32'); r.drawIndexed(h.to[0], 1, 0, 0, i); } } r.setPipeline(pSolidSh); r.setVertexBuffer(0, vbMesh); r.setIndexBuffer(ibMesh, 'uint32'); }
    r.setVertexBuffer(1, bOutR);
    for (let s = 0; s < NSLOT; s++) if (slotKey[s] !== -1) for (let k = 0; k < RT; k++) { const n = slotNR[s * RK + k]; if (n) { const m = k < RP ? meshes[RMESH[k]] : PROPM[k - RP][1]; r.drawIndexed(m.ib.length, n, m.i0, m.v0, (s * RK + k) * RCAP); } }
    r.setPipeline(pLeafSh); r.setVertexBuffer(0, bOutL);
    for (let s = 0; s < NSLOT; s++) if (slotKey[s] !== -1 && slotNL[s]) r.draw(6, slotNL[s], 0, s * LCAP);
    r.end();
}
let render = () => {
  // camera basis (right vector is horizontal)
  const cx = F[CX], cy = F[CY], cz = F[CZ], pitch = F[PIT] + F[FEX], yaw = F[YAW] + F[FEY], TANH = F[FOV];
  const cp = cos(pitch), fy = sin(pitch), hx = cos(yaw), hz = sin(yaw), fx = cp * hz, fz = -cp * hx;
  const vx = -hz * fy, vy = hz * fx - hx * fz, vz = hx * fy, cr = cos(F[ROL]), sr = sin(F[ROL]);
  const rx = hx * cr + vx * sr, ry = vy * sr, rz = hz * cr + vz * sr, ux = vx * cr - hx * sr, uy = vy * cr, uz = vz * cr - hz * sr;
  F[FX] = fx; F[FY] = fy; F[FZ] = fz; F[RX] = rx; F[RY] = ry; F[RZ] = rz; F[UX] = ux; F[UY] = uy; F[UZ] = uz;
  const asp = W / H, sx = 1 / (TANH * asp), sy = 1 / TANH, m = UB;
  m[0] = rx * sx; m[4] = ry * sx; m[8] = rz * sx; m[12] = -(rx * cx + ry * cy + rz * cz) * sx;
  m[1] = ux * sy; m[5] = uy * sy; m[9] = uz * sy; m[13] = -(ux * cx + uy * cy + uz * cz) * sy;
  m[2] = 0; m[6] = 0; m[10] = 0; m[14] = NEAR;
  m[3] = fx; m[7] = fy; m[11] = fz; m[15] = -(fx * cx + fy * cy + fz * cz);
  m[32] = cx; m[33] = cy; m[34] = cz; m[35] = F[TIME];
  m[36] = rx; m[37] = ry; m[38] = rz; m[39] = TANH * asp;
  m[40] = ux; m[41] = uy; m[42] = uz; m[43] = TANH;
  m[44] = fx; m[45] = fy; m[46] = fz; m[47] = NEAR;
  // haze: clearer and murkier water every few hundred metres, a little thicker in the stirred-up top layer, clearest in the deep
  { const n = sin(cx * 0.0071 + 1.7 * sin(cz * 0.0043)) * sin(cz * 0.0061 + 0.8 + sin(cx * 0.0029)), dp = clamp((-cy - 45) / 70, 0, 1);
    m[51] = 1 + (1 - F[CVK]) * (0.2 * n + 0.16 * exp(min(cy, 0) / 7) - 0.16 * dp); }
  let ek = (-cy - 8) / 26; ek = ek < 0 ? 0 : ek > 1 ? 1 : ek;
  m[56] = EXPO * (0.6 + 0.4 * ek) * (1 + 0.5 * F[CVK]); { const x = 1 + (SKY.ex - 1) * (1 - F[CVK]); m[56] *= x; m[59] = F[TOR] / pow(x, 0.7); } m[57] = RAYS; if (cy > 0) m[56] = EXPO * 0.74 * (1 + 1.3 * (1 - SKY.day)); m[58] = det;
  // like a dive camera, the picture darkens a little when it is pointed at the bright surface
  if (cy < 0 && fy > 0) m[56] *= 1 - 0.42 * fy * fy * (3 - 2 * fy) * exp(cy / 60) * (1 - F[CVK]);
  if (PH.on) m[56] *= PH.ex;
  m[76] = F[LGX]; m[77] = F[LGY]; m[78] = F[LGZ]; m[79] = F[SPD];
  // open-ocean shadow map: re-rendered around the camera after it has moved 40 m, or when new tiles have settled in
  let sh2 = false;
  if (F[CVK] < 0.985 && max(abs(cx), abs(cz)) > 20 && (abs(cx - F[S2X]) > 40 || abs(cz - F[S2Z]) > 40 || (tileNew && !tileWait))) {
    sh2 = true; tileNew = 0; F[S2X] = round(cx / 16) * 16; F[S2Z] = round(cz / 16) * 16;
    shadowMat(UBS2, F[S2X], cy < -110 ? -120 : -60, F[S2Z], 170, -260, 260);
    UBS2[12] = round(UBS2[12] * 1024) / 1024; UBS2[13] = round(UBS2[13] * 1024) / 1024; // whole texels: shadows don't crawl when it moves
    for (let i = 0; i < 16; i++) { UBS2[16 + i] = UBS2[i]; m[60 + i] = UBS2[i]; }
    Q.writeBuffer(uboS2, 0, UBS2);
  }
  if (patches(cx, cz)) Q.writeBuffer(bPatch, 0, PATCH);
  Q.writeBuffer(ubo, 0, UB);
  WT[0] = F[TIME]; Q.writeBuffer(uboW, 0, WT);

  { let cr = floor((cz - OZ) / CELLW) | 0; cr = cr < 0 ? 0 : cr > CELLS - 1 ? CELLS - 1 : cr; let n = 0; rowOrd[n++] = cr; for (let d = 1; d < CELLS; d++) { if (cr - d >= 0) rowOrd[n++] = cr - d; if (cr + d < CELLS) rowOrd[n++] = cr + d; } }
  const e = device.createCommandEncoder();
  let slot = null;
  if (hasTS) { for (let i = 0; i < qRead.length; i++) if (!qRead[i].busy) { slot = qRead[i]; break; } }
  waterPass[0].timestampWrites = slot ? tsBegin : undefined;
  passUp.timestampWrites = slot ? tsEnd : undefined;
  // animated water texture + mips
  let r = e.beginRenderPass(waterPass[0]); r.setPipeline(pWater); r.setBindGroup(0, bgWater); r.draw(3); r.end();
  for (let i = 1; i < 5; i++) { r = e.beginRenderPass(waterPass[i]); r.setPipeline(pMip16); r.setBindGroup(0, waterBG[i - 1]); r.draw(3); r.end(); }
  if (sh2) shadow2(e, cx, cz);
  const above = cy > 0; if (above) landFrame(e, cx, cy, cz);
  // ambient occlusion, shafts and the scene. Garden content is skipped once the camera is far outside it
  const inGarden = max(abs(cx), abs(cz)) < 420 && F[CVK] < 0.985, sea = F[CVK] < 0.985, inCaveZ = F[CVK] > 0;
  r = e.beginRenderPass(passScene);
  r.setBindGroup(0, bg0);
  if (above) landDraw(r); else {
  r.setPipeline(pTerrain); r.setVertexBuffer(0, vbTerrain); r.setVertexBuffer(1, ibSolids); r.setIndexBuffer(ibTerrain, 'uint32');
  if (sea) drawCells(r, T.start, T.lo, T.hi, 1.5, 1, 0, 0, 240);
  r.setPipeline(pClip); r.setVertexBuffer(0, vbPatch); r.setVertexBuffer(1, bPatch); r.setIndexBuffer(ixPatch, 'uint16');
  if (sea) for (let i = 0; i < NPATCH; i++) {
    const o = i * 8, w = PATCH[o + 2] * PQ, x0 = PATCH[o], z0 = PATCH[o + 1];
    if (x0 > -186 && z0 > -186 && x0 + w < 186 && z0 + w < 186) continue;
    if (inView(x0 + w / 2 - cx, hAt(x0 + w / 2, z0 + w / 2) - cy, z0 + w / 2 - cz, w * 0.71 + 24)) r.drawIndexed(PQ * PQ * 6, 1, 0, 0, i);
  }
  r.setVertexBuffer(1, ibSolids);
  r.setPipeline(pSolid); r.setVertexBuffer(0, vbMesh); r.setIndexBuffer(ibMesh, 'uint32');
  for (let i = 0; i < 12; i++) { const g = Wd.solids.ranges[i]; if (g[1] && inGarden) r.drawIndexed(meshes[i].ib.length, g[1], meshes[i].i0, meshes[i].v0, g[0]); }
  // the galleon: rooms, cargo and fine rigging only from close by
  if (sea && bodyVis(SHIP, cx, cy, cz, 200)) {
    shipL(cx, cy, cz, SL3); const ex = max(abs(SL3[0]) - 29, 0), ey = max(abs(SL3[1]) - 7, 0), ez = max(abs(SL3[2]) - 7, 0), away = hypot(ex, ey, ez); // metres from her hull
    r.setPipeline(pShip); drawShip(r, away < (LV ? 30 : 40) ? GAL.nBig : GAL.nExt);
    if (away < 16) for (let k = 0; k < GAL.fine.length; k++) if (GAL.fine[k][1] && abs(SL3[0] - (k * 8 - 28)) < 20) r.drawIndexed(GAL.fine[k][1], 1, GAL.fine[k][0]);
    r.setPipeline(pSolid); r.setVertexBuffer(0, vbMesh); r.setIndexBuffer(ibMesh, 'uint32');
  }
  if (inCaveZ) { drawCaves(r, cx, cy, cz); r.setPipeline(pSolid); r.setVertexBuffer(0, vbMesh); r.setIndexBuffer(ibMesh, 'uint32'); }
  r.setVertexBuffer(1, ibMon);
  let hard = 0; if (sea) for (let i = 0; i < MON.length; i++) if (bodyVis(BODIES[i + 1], cx, cy, cz, 230)) { if (MON[i].hard) hard = 1; if (MON[i].mesh) { const m = meshes[MON[i].mi]; r.drawIndexed(m.ib.length, 1, m.i0, m.v0, i); } }
  if (hard) { // the detailed models (wrecks.js): fittings and insides only from close by, fine growth closer still
    r.setPipeline(pShip); for (let i = 0; i < MON.length; i++) { const h = MON[i].hard, b = BODIES[i + 1]; if (!h || !bodyVis(b, cx, cy, cz, 230)) continue; const a = bodyAway(b, cx, cy, cz); r.setVertexBuffer(0, h.vb); r.setVertexBuffer(1, inMon); r.setIndexBuffer(h.ib, 'uint32'); r.drawIndexed(a < 14 ? h.to[2] : a < h.near * (LV ? 0.7 : 1) ? h.to[1] : h.to[0], 1, 0, 0, i); }
    r.setPipeline(pSolid); r.setVertexBuffer(0, vbMesh); r.setIndexBuffer(ibMesh, 'uint32');
  }
  if (nRel < NREL) relicDraw(r, cx, cy, cz);
  if (!BARE && sea) for (let i = 0; i < NCHUNK; i++) {
    const c = Wd.chunks[i], big = i > 2 && i < 6; r.setVertexBuffer(1, ibChunk[i]);
    drawCells(r, c.start, c.lo, c.hi, 3, meshes[14 + i], 0, 0, i > 5 ? 30 : big ? 40 : 96);
    if (big) drawCells(r, c.start, c.lo, c.hi, 3, meshes[20 + i], 0, 40, 150);
  }
  if (!BARE && sea) for (let i = 0; i < NPROP; i++) { // the fine sponges and corals within arm's reach, the plain ones further off
    const c = Wd.props[i], [a, b] = PROPM[i]; if (!c.n) continue; r.setVertexBuffer(1, ibProp[i]);
    if (a !== b) drawCells(r, c.start, c.lo, c.hi, 3, a, 0, 0, REEF_N); drawCells(r, c.start, c.lo, c.hi, 3, b, 0, a !== b ? REEF_N : 0, 110);
  }
  if (!BARE && sea) for (let i = 0; i < NTINY; i++) { const c = Wd.tiny[i], [a, b] = PROPM[NPROP + i]; if (!c.n) continue; r.setVertexBuffer(1, ibTiny[i]); if (a !== b) drawCells(r, c.start, c.lo, c.hi, 1, a, 0, 0, 3); drawCells(r, c.start, c.lo, c.hi, 1, b, 0, a !== b ? 3 : 0, TINY_D); }
  if (sea) {
  r.setPipeline(pFish); r.setVertexBuffer(1, ibFish); for (const G of SHG) { // only the groups in view, the fine fish only when the group is around you
    if (!G.on) continue; const dx = G.ox - cx, dy = G.oy - cy, dz = G.oz - cz, d = hypot(dx, dz) - G.hr; if (d > 140 || !inView(dx, dy, dz, G.hr)) continue;
    const m = FISHM[G.k][d < 4 ? 0 : 1]; r.drawIndexed(m.ib.length, G.n, m.i0, m.v0, G.i0);
  }
  r.setVertexBuffer(1, ibAn); r.setPipeline(pSwim); let sw4 = false;
  for (let i = 0; i < nearN; i++) {
    const a = NEARA[i], dx = a.x - cx, dy = a.y - cy, dz = a.z - cz; if (dx * dx + dz * dz > 230 * 230 || !inView(dx, dy, dz, a.len * 1.3)) continue;
    if ((a.k === 4) !== sw4) { sw4 = !sw4; r.setPipeline(sw4 ? pManta : pSwim); }
    const m = a.k === 4 ? MANTA : meshes[SWI + a.k - (a.k > 4 ? 1 : 0)]; r.drawIndexed(m.ib.length, 1, m.i0, m.v0, a.o / 12);
  }
  if (CAP && window.__zoo) for (const q of window.__zoo) { const k = q[9], b = q.b ||= buf(new Float32Array(q), BU.VERTEX), m = k === 4 ? MANTA : meshes[SWI + k - (k > 4 ? 1 : 0)]; r.setPipeline(k === 4 ? pManta : pSwim); r.setVertexBuffer(1, b); r.drawIndexed(m.ib.length, 1, m.i0, m.v0, 0); }
  crittersDraw(r, 0, 3); moreDraw(r);
  }
  if (F[CVK] > 0.02) crittersDraw(r, 3, 4);
  if (sea) encDraw(r);
  // kelp and plants: 9-row blades up close, 5 rows mid-range, a decimated set far away
  if (!BARE && sea) {
  r.setPipeline(pLeaf); r.setVertexBuffer(0, ibBig); drawCells(r, Wd.big.start, Wd.big.lo, Wd.big.hi, 5, false, LEAFN, 0, 24);
  r.setPipeline(pLeaf5); drawCells(r, Wd.big.start, Wd.big.lo, Wd.big.hi, 5, false, 10, 24, 58);
  r.setPipeline(pLeafF); r.setVertexBuffer(0, ibBigF); drawCells(r, Wd.bigF.start, Wd.bigF.lo, Wd.bigF.hi, 5, false, 6, 58, 150);
  r.setPipeline(pLeafS); r.setVertexBuffer(0, ibSmall); drawCells(r, Wd.small.start, Wd.small.lo, Wd.small.hi, 1.5, false, 6, 0, 70);
  }
  // open-ocean tiles: rocks, then plants with the blade detail by distance
  r.setPipeline(pSolid); r.setVertexBuffer(0, vbMesh); r.setVertexBuffer(1, bOutR); r.setIndexBuffer(ibMesh, 'uint32');
  for (let s = 0; s < NSLOT; s++) {
    if (!sea || slotKey[s] === -1 || !tileVis(s, cx, cy, cz, 150)) continue;
    const fine = F[TD] < REEF_N * 0.5 ? 0 : 1; for (let k = F[TD] < TINY_D ? RK : RT; --k >= 0;) { const n = slotNR[s * RK + k]; if (n) { const m = k < RP ? meshes[RMESH[k]] : PROPM[k - RP][fine]; r.drawIndexed(m.ib.length, n, m.i0, m.v0, (s * RK + k) * RCAP); } }
  }
  if (sea) lairsDraw(r, cx, cy, cz);
  r.setVertexBuffer(0, bOutL);
  for (let s = 0; s < NSLOT; s++) {
    if (!sea || slotKey[s] === -1 || !slotNL[s] || !tileVis(s, cx, cy, cz, 150)) continue;
    r.setPipeline(F[TD] < 10 ? pLeaf : F[TD] < 30 ? pLeaf9 : F[TD] < 64 ? pLeaf5 : pLeafF); r.draw(F[TD] < 10 ? LEAFN : F[TD] < 30 ? 18 : F[TD] < 64 ? 10 : 6, slotNL[s], 0, s * LCAP);
  }
  if (sea) { r.setPipeline(pSurf); r.draw(4); }
  if (DBG !== 'noback') { r.setPipeline(pBack); r.draw(4); }
  r.setPipeline(pBub); r.setVertexBuffer(0, ibBubbles); r.draw(4, nBub);
  r.setPipeline(pGl); r.setVertexBuffer(0, ibGl); r.draw(4, nGl);
  r.setPipeline(pSnow); r.setVertexBuffer(0, ibSnowB); r.draw(4, nSnow);
  if (sea) for (let b = 0; b < JELB.length; b++) { // a bloom you are in or near: bodies close by, pictures further off
    const dx = JELB[b][0] - cx, dz = JELB[b][1] - cz, d = hypot(dx, dz); if (d > 170 || !inView(dx, -30 - cy, dz, 62)) continue;
    r.setPipeline(pJelly); r.setVertexBuffer(0, ibJel); r.draw(4, 70, 0, b * 70);
    if (d < 88) { r.setPipeline(pJel); r.setVertexBuffer(0, vbMesh); r.setVertexBuffer(1, ibJel); r.setIndexBuffer(ibMesh, 'uint32'); r.drawIndexed(JELM.ib.length, 70, JELM.i0, JELM.v0, b * 70); }
  }
  if (F[CVG] > 0) { r.setPipeline(pBeam); r.setVertexBuffer(0, bShaft); r.draw(4, 3, 0, (F[CVG] - 1) * 3); }
  if (PZ.act >= 0) {
    r.setPipeline(pPool); r.setVertexBuffer(0, bPool); r.draw(4, 1, 0, PZ.act);
    r.setPipeline(pWorm); r.setVertexBuffer(0, PZ.wb); r.draw(4, PZ.worms.length / 8);
    if (PZ.act === 1) { r.setPipeline(pBeam); r.setVertexBuffer(0, PZ.bb); r.draw(4, 8); }
  }
  if (sea && hypot(VENTS_W[0][0] - cx, VENTS_W[0][2] - cz) < 190) { r.setPipeline(pPlume); r.setVertexBuffer(0, bPlume); r.draw(4, NPLUME * 4); } // black smoke over the vents
  r.setPipeline(pMark); r.setVertexBuffer(0, bMark); r.draw(4, NREL);
  if (litN || SKY.day < 0.4) { r.setPipeline(pGlow); r.setVertexBuffer(0, bGW); r.draw(4, GSP + GLI); }
  r.setPipeline(pSilt); r.setVertexBuffer(0, bPS); r.draw(4, NP);
  r.setPipeline(pPB); r.setVertexBuffer(0, bPB); r.draw(4, NP);
  }
  r.end();
  if (LV < 2) {
    r = e.beginRenderPass(passAO); r.setPipeline(pAO); r.setBindGroup(0, bgAO); r.draw(3); r.end();
    r = e.beginRenderPass(passAOB); r.setPipeline(pAOB); r.setBindGroup(0, bgAOB); r.draw(3); r.end();
  }
  // light shafts
  r = e.beginRenderPass(passRays); if (DBG !== 'norays' && !above) { r.setPipeline(pRays); r.setBindGroup(0, bgRays); r.draw(3); } r.end();
  r = e.beginRenderPass(passBlur); r.setPipeline(pRB); r.setBindGroup(0, bgBlur); r.draw(3); r.end();
  // bloom
  for (let i = 0; i < bloomPass.length; i++) {
    r = e.beginRenderPass(bloomPass[i]); r.setPipeline(i === 0 ? pDown0 : i < NB ? pDown : pUp); r.setBindGroup(0, bloomBG[i]); r.draw(3); r.end();
  }
  // composite
  r = e.beginRenderPass(passPost); r.setPipeline(pPost); r.setBindGroup(0, bgPost); r.draw(3); r.end();
  if (pFx) { r = e.beginRenderPass(passFx); r.setPipeline(pFx); r.setBindGroup(0, bgFx); r.draw(3); r.end(); }
  UPU[3] = F[TIME]; Q.writeBuffer(uboU, 0, UPU); const bgP = PH.on ? photoPass(e) : null;
  passUp.colorAttachments[0].view = PH.view ? PH.view : CAP ? capV : ctx.getCurrentTexture().createView();
  r = e.beginRenderPass(passUp); r.setPipeline(pUp2); r.setBindGroup(0, bgP || bgUp); r.draw(3); r.end();
  if (slot) { e.resolveQuerySet(qs, 0, 2, qResolve, 0); e.copyBufferToBuffer(qResolve, 0, slot.b, 0, 16); }
  submitList[0] = e.finish();
  Q.submit(submitList);
  if (slot) { slot.busy = true; slot.b.mapAsync(GPUMapMode.READ).then(slot.done, slot.fail); }
}

// CS[j] = distance to the rock (metres, < 0 in water) at the camera + CE[3j..3j+2]: the camera, then ±0.375 m on
// each axis for the gradient
const CE = new Float64Array([0, 0, 0, .375, 0, 0, -.375, 0, 0, 0, .375, 0, 0, -.375, 0, 0, 0, .375, 0, 0, -.375]), CS = new Float64Array(7);
const sd = (j) => { CS[j] = solidAt(F[CX] + CE[j * 3], F[CY] + CE[j * 3 + 1], F[CZ] + CE[j * 3 + 2]); };
// how deep a point is in anything solid (negative: free water, clamped at about -3)
function solidAt(wx, wy, wz) {
  // out in the open ocean: height above the seabed (scaled for slopes up to ~45 degrees)
  const cd = wy < hAt(wx, wz) + 9 ? caveD(wx, wy, wz) : 3;
  let w = -3; for (let k = 0; k < BODIES.length; k++) { const d = bodyD(BODIES[k], wx, wy, wz); if (d > w) w = d; }
  w = hardD(wx, wy, wz, w); if (inLand(wx, wz)) return landD(wx, wy, wz, w, cd);
  if (cd < 3 || wy < -57) { let t = (hAt(wx, wz) - wy) * 0.75; t = (cd < t ? cd : t) + 0.3; return t > w ? t : w; } // in or beside a cave: rock where both the seabed and the cave wall say so
  if (abs(wx) > 187 || abs(wz) > 187) { const t = (hAt(wx, wz) - wy) * 0.75 + 0.3; return t > w ? t : w; }
  const x = (wx - OX) / VS - CO, y = (wy - OY) / VS, z = (wz - OZ) / VS - CO;
  const ix = x | 0, iy = y | 0, iz = z | 0, u = x - ix, v = y - iy, a = cv(ix, iy, iz), b = cv(ix, iy + 1, iz), c = cv(ix, iy, iz + 1), d = cv(ix, iy + 1, iz + 1);
  const p = a + (cv(ix + 1, iy, iz) - a) * u, q = b + (cv(ix + 1, iy + 1, iz) - b) * u, r = c + (cv(ix + 1, iy, iz + 1) - c) * u, s = d + (cv(ix + 1, iy + 1, iz + 1) - d) * u;
  const e = p + (q - p) * v, t = (e + (r + (s - r) * v - e) * (z - iz)) / 127 + 0.3;
  return t > w ? t : w;
}
// Moves the camera by F[MX..MZ] in steps shorter than its radius CR (so it can't pass through thin rock or planks),
// pushing it back out after each step and dropping velocity into the wall, so it slides along. The diver is 0.2 m
// around the eye for the ship (fits its 0.8 m gun ports) and 0.5 m for the rock (sd() adds the difference).
const CR = 0.2;
let inWreck = 0, hitV = 0; // inside the galleon's hull; speed of this frame's hardest knock (m/s)
// The diver as a body in water: thrust against linear + quadratic drag in water that itself moves (a slow drift and
// the swell near the surface), so strokes build up speed and let you glide. Shift is an underwater scooter: a push
// that spools up, with less drag and a wider view. Close quarters hold you to a careful pace.
function swim(dt, turn, mf, mr, mu, bst) {
  const yaw = F[YAW], pitch = F[PIT], cp = cos(pitch), sy = sin(yaw), cw = cos(yaw), t = F[TIME];
  let ax = sy * cp * mf + cw * mr, ay = sin(pitch) * mf + mu, az = -cw * cp * mf + sy * mr; const al = sqrt(ax * ax + ay * ay + az * az);
  const sub = F[SUB], air = 1 - sub; if (air > 0.35) { ax = sy * mf + cw * mr; ay = 0; az = -cw * mf + sy * mr; }
  if (al > 1) { ax /= al; ay /= al; az /= al; }
  const on = al > 0.01 ? 1 : 0, tight = inWreck ? 1 : F[NEARD] > -1.2 ? 0.35 : 0;
  F[BST] += ((bst && on && !inWreck ? 1 : 0) - F[BST]) * (1 - exp(-dt * (bst && on ? 1.7 : 1.1)));
  const b = F[BST];
  // kicks: thrust pulses gently with the fin stroke
  if (air < 0.02 || F[AIR]) F[STP] += dt * (on ? 5.2 + 2 * b : 1.2); // on foot: with the steps, in walk()
  const kick = 1 + 0.22 * (1 - b) * sin(F[STP]);
  const T = (13.5 * (1 - (inWreck ? 0.6 : 0.3 * tight)) * kick * (1 - b) + 68 * (1 - 0.45 * tight) * b), k1 = 0.9, k2 = 0.15 * (1 - b) + 0.021 * b;
  // water velocity: a slow wandering drift, plus the swell's orbital motion fading over the top 15 m; still in the wreck
  const sw = inWreck ? 0 : (0.55 + 1.15 * SKY.sw) * exp(F[CY] / (7 + 5 * SKY.sw)), dr = inWreck ? 0 : 0.16;
  const wx = dr * sin(t * 0.05 + F[CZ] * 0.004) + sw * sin(t * 0.9 + F[CX] * 0.09), wz = dr * cos(t * 0.041 + F[CX] * 0.003) + sw * 0.4 * cos(t * 0.9 + F[CX] * 0.09);
  const wy = sw * 0.6 * cos(t * 0.9 + F[CX] * 0.09) + 0.05 * sin(F[BRE] * TAU); // lungs: rise a little breathing in
  if (!F[AIR] && sub > 0.99 && F[CY] > 1.6) { F[AIR] = 1; AR.auto = 1; AR.dive = F[CY]; } // off a cliff or a ledge
  if (air > 0.02 && !F[AIR]) { walk(dt, ax, ay, az, sub, mu, bst); return camera(dt, 0, 0, on, 0, 0); }
  if (F[AIR] > 0) return fly(dt, turn, mr, sy * mf + cw * mr, -cw * mf + sy * mr);
  let vx = F[VX] - wx, vy = F[VY] - wy, vz = F[VZ] - wz; const v0 = sqrt(vx * vx + vy * vy + vz * vz), q = 1 / (1 + (k1 + k2 * v0) * dt);
  vx = (vx + ax * T * dt) * q + wx; vy = (vy + ay * T * dt) * q + wy; vz = (vz + az * T * dt) * q + wz;
  let x = F[CX] + vx * dt, y = F[CY] + vy * dt, z = F[CZ] + vz * dt;
  if (x < -2500) { x = -2500; vx = 0; } else if (x > 2500) { x = 2500; vx = 0; } if (z < -2500) { z = -2500; vz = 0; } else if (z > 2500) { z = 2500; vz = 0; }
  // at the surface: fast enough and the diver leaps clear of it; holding Space lifts the head out for a look around
  if (y > -0.9) {
    if (vy > 5.5 && b > 0.25) { leapOff(vx, vy, vz); return camera(dt, turn, mr, on, b, sw); }
    vy = 0; y = F[CY] + ((mu > 0 ? 0.75 + (0.18 + 0.3 * SKY.sw) * sin(t * 0.9) : -1) - F[CY]) * (1 - exp(-dt * 5));
  } else if (y < -262) y = -262;
  F[VX] = vx; F[VY] = vy; F[VZ] = vz; F[MX] = x - F[CX]; F[MY] = y - F[CY]; F[MZ] = z - F[CZ];
  hitV = 0; hardNear(F[CX], F[CY], F[CZ]); collide(); F[NEARD] = CS[0]; F[GRD] = 0;
  camera(dt, turn, mr, on, b, sw);
}
// out of the water in an air chamber: weight, footing, a jump; partly afloat while wading. The body is two spheres, eyes
// and feet, 1.2 m apart
function walk(dt, ax, ay, az, sub, mu, run) {
  if (LAND.zone && F[CY] < landAt(F[CX], F[CZ]) + 0.5) { F[CY] = landUp(F[CX], F[CY], F[CZ]); F[VY] = 0; } // never inside the island
  const air = 1 - sub, g = F[GRD], sp = (run ? (LAND.zone ? 7.4 : 5.6) : LAND.zone ? 3.9 : 3.3) * (1 - 0.45 * sub) * (LAND.zone ? landSlope(ax, az, dt) : 1), k = 1 - exp(-dt * (g ? 32 - 24 * sub : 6)); // firm footing: up to speed and stopped within a tenth of a second, softer the deeper you wade
  if (!LAND.zone) LS.on = 0; if (LS.on) { landSlide(ax, az, dt); mu = 0; } else { F[VX] += (ax * sp - F[VX]) * k; F[VZ] += (az * sp - F[VZ]) * k; } F[VY] -= 9.8 * air * dt; F[VY] *= 1 / (1 + 2.2 * sub * dt); F[VY] += mu * sub * sub * 16 * dt;
  if (mu > 0 && g && !jumpHeld) { F[VY] = 4.1; F[GRD] = 0; sfx |= 32; } jumpHeld = mu > 0;
  F[MX] = F[VX] * dt; F[MY] = F[VY] * dt; F[MZ] = F[VZ] * dt; if (F[GRD] === 1) F[MY] -= min(hypot(F[MX], F[MZ]) * 0.95, 0.16); // feet follow the ground downhill instead of skipping down it
  const vy0 = F[VY], was = g > 0.05; if (!was) airT += dt; hitV = 0; collide(); if (PZ.act >= 0) puzzleBlock();
  F[CY] -= 1.2; let up = 0; for (let k = 0; k < 3; k++) { sd(0); const s = CS[0] + CR; if (s <= 0) break; for (let j = 1; j < 7; j++) sd(j); let gx = CS[1] - CS[2], gy = CS[3] - CS[4], gz = CS[5] - CS[6]; const l = sqrt(gx * gx + gy * gy + gz * gz); if (l < 0.075) break; gx /= l; gy /= l; gz /= l;
    if (gy < -0.62) { up = 1; F[CY] += min(s / -gy, 0.12); if (F[VY] < 0) F[VY] = 0; } else { F[CX] -= gx * s; F[CY] -= gy * s; F[CZ] -= gz * s; const vn = F[VX] * gx + F[VY] * gy + F[VZ] * gz; if (vn > 0) { F[VX] -= gx * vn; F[VY] -= gy * vn; F[VZ] -= gz * vn; } } }
  F[CY] += 1.2; F[GRD] = up ? 1 : max(0, g - dt * 8) > 0.4 ? g - dt * 8 : 0; const v = hypot(F[VX], F[VZ]); F[NEARD] = CS[0]; if (up) { if (!was && airT > 0.22) { fallV = -vy0; stepD = 0; sfx |= 32768; } airT = 0; }
  if (up && v > 0.6 && !LS.on) { const st = 1.45 + max(v - 4, 0) * 0.24; F[STP] += v * dt * TAU / st; stepD += v * dt; if (stepD > st) { stepD = 0; sfx |= sub > 0.1 ? 128 : 64; } } // longer strides at a run
}
let jumpHeld = false, stepD = 0, airT = 0, fallV = 0;
// what the eye does with the motion
function camera(dt, turn, mr, on, b, sw) {
  const t = F[TIME];
  const sp = sqrt(F[VX] * F[VX] + F[VY] * F[VY] + F[VZ] * F[VZ]), sn = sp > 24 ? 1 : sp / 24;
  F[SPD] = sn;
  // the diver as plants feel it: trails the eye by a fraction of a second
  const lk = 1 - exp(-dt * 5); F[LGX] += (F[CX] - F[LGX]) * lk; F[LGY] += (F[CY] - 0.5 - F[LGY]) * lk; F[LGZ] += (F[CZ] - F[LGZ]) * lk;
  const lx = F[CX] - F[LGX], lz = F[CZ] - F[LGZ]; if (lx * lx + lz * lz > 100) { F[LGX] = F[CX]; F[LGY] = F[CY]; F[LGZ] = F[CZ]; }
  // camera: leans into turns and strafes, nods with the kick, jolts on a knock, widens with speed
  if (hitV > 3) { const h = (hitV - 3) / 14; if (h > F[SHK]) F[SHK] = h > 1 ? 1 : h; }
  F[SHK] *= exp(-dt * 6);
  let lean = -turn / (dt > 1e-4 ? dt : 1e-4) * 0.035 - mr * 0.025 * (1 - b); lean = lean < -0.09 ? -0.09 : lean > 0.09 ? 0.09 : lean;
  F[ROL] += ((lean * camFx + (sw * 0.03 * sin(t * 0.9) + (F[SUB] < 1 ? 0 : 0.004 * sin(t * 0.6))) * camFx) - F[ROL]) * (1 - exp(-dt * 4));
  const nod = (0.0022 * (on ? 1 : 0.35) * (1 - b) + 0.0012) * camFx, sk = F[SHK] * 0.05 * camFx;
  F[FEX] = nod * sin(F[STP]) + sk * sin(t * 47); F[FEY] = nod * 0.7 * cos(F[STP] * 0.5) + sk * 0.8 * sin(t * 39 + 1);
  F[FOV] += (0.6 * fovK * (1 + 0.16 * sn * b) - F[FOV]) * (1 - exp(-dt * 3));
}
function collide() {
  const n = floor(sqrt(F[MX] * F[MX] + F[MY] * F[MY] + F[MZ] * F[MZ]) / 0.18) + 1;
  for (let i = 0; i < n; i++) {
    F[CX] += F[MX] / n; F[CY] += F[MY] / n; F[CZ] += F[MZ] / n;
    for (let k = 0; k < 2; k++) {
      sd(0); const s = CS[0] + CR; if (s <= 0) break;
      for (let j = 1; j < 7; j++) sd(j);
      let gx = CS[1] - CS[2], gy = CS[3] - CS[4], gz = CS[5] - CS[6]; const l = sqrt(gx * gx + gy * gy + gz * gz);
      if (l < 0.075) break; // flat: deep in rock
      gx /= l; gy /= l; gz /= l; const vn = F[VX] * gx + F[VY] * gy + F[VZ] * gz;
      F[CX] -= gx * s; F[CY] -= gy * s; F[CZ] -= gz * s;
      if (vn > hitV) hitV = vn;
      if (vn > 0) { F[VX] -= gx * vn; F[VY] -= gy * vn; F[VZ] -= gz * vn; }
    }
  }
}

function frame(now) {
  requestAnimationFrame(frame);
  const dtr = now - F[LAST]; F[LAST] = now;
  // the display's refresh period: the shortest frame-to-frame time seen over 2 s of steady running
  if (dtr > 4 && dtr < 40) { if (dtr < rfMin) rfMin = dtr; if (++rfN > 240) { rfT = min(max(rfMin, 6.06), 16.7); rfN = 0; rfMin = 1e9; dynTgt = rfT * 0.7; } }
  step(dtr);
}
function step(dtr) {
  let dt = dtr / 1000; if (dt > 0.1) dt = 0.1;
  // Dynamic resolution for 60 fps: every second (0.4 s behind the menu) scale the load by k
  if (dtr < 1e3 && (dynT += dtr) > 0 && (dynN++, dynT > (menu ? 400 : 1000))) {
    const a = dynT / dynN, g = dynGN ? dynG / dynGN : 0; let k = 1;
    // with GPU timing: aim for 70% of the display's refresh period (60 to 165 Hz), so a 144 Hz screen gets 144 fps
    if (g) { if (g > dynTgt * 1.16 || g < dynTgt * 0.84) k = dynTgt / g; }
    // without: slow for two periods in a row means fewer pixels, and twice as long before trying to go back up
    else if (a > rfT * 1.06 + .3) { dynOk = 0; if (++dynBad > 1) { k = rfT * .9 / a; dynBad = 0; dynWait = min(dynWait * 2, 60); } }
    // at the display's rate there is no telling if there is room, so try a little more now and then
    else { dynBad = 0; if (a < rfT * .75) k = rfT * .9 / a; else if (++dynOk > dynWait) { k = 1.17; dynOk = 0; } }
    k = k < 0.5 ? 0.5 : k > 1.7 ? 1.7 : k; const top = min(PIXMAX, DW * DH), mid = max(top / 2, PIXMIN), was = pix + det;
    // too slow: pixels down to `mid` first, then draw distance, then the remaining pixels; faster goes back the same way
    if (k < 1 ? pix > mid || det <= DETMIN : pix < mid || det >= 1) {
      const end = k < 1 ? (det > DETMIN ? mid : PIXMIN) : det < 1 ? mid : top;
      pix *= k; if (k < 1 ? pix < end : pix > end) pix = end;
    } else { det *= sqrt(k); det = det < DETMIN ? DETMIN : det > 1 ? 1 : det; }
    if (was !== pix + det && !PH.on) keep('abyssal', [LV, pix < top ? pix | 0 : '', det]); // nothing kept at full resolution
    dynN = dynT = dynG = dynGN = 0; resize();
  }
  if (!PH.on || PH.move) F[TIME] += dt;
  {
    if (padN) padTick(dt);
    // looking: in water through two cascaded low-pass stages, a body in water turns softly; on foot and in the air at once
    const kq = F[SUB] < 0.6 || F[AIR] ? 1 : 1 - exp(-dt * 30); lkx += mdx * 0.0022; lky += mdy * (lookInv ? -0.0022 : 0.0022); mdx = 0; mdy = 0;
    const ax = lkx * kq, ay = lky * kq; lkx -= ax; lky -= ay; l2x += ax; l2y += ay;
    const dyw = l2x * kq, dpt = l2y * kq; l2x -= dyw; l2y -= dpt;
    const yaw = F[YAW] + dyw; let pitch = F[PIT] - dpt; pitch = pitch < -1.55 ? -1.55 : pitch > 1.55 ? 1.55 : pitch;
    F[YAW] = yaw; F[PIT] = pitch; if (F[AIR] && abs(dpt) > 0.003) AR.auto = 0; caveTick(PH.on ? 0 : dt);
    if (PH.on) photoMove(dt); else if (front) frontPose(dt); else swim(dt, dyw, kf - kb + pmf + tmf, kr - kl + pmr + tmr, ku - kd + pmu + tmu, ks || pbst || tbst ? 1 : 0); if (!PH.on) airTick(dt);
    // torch: brighter the deeper it gets and inside the wreck, faint in the sunlit shallows
    shipL(F[CX], F[CY], F[CZ], _sl);
    inWreck = F[CVK] > 0.5 ? 0 : shullOuter(_sl[0], _sl[1], _sl[2]) < 0 && _sl[1] < stopY(_sl[0]) - 0.3 ? 1 : 0;
    let dk = (-F[CY] - 20) / 22; dk = dk < 0 ? 0 : dk > 1 ? 1 : dk; if (inWreck > dk) dk = inWreck; if (F[CVK] > dk) dk = F[CVK]; if ((F[CY] < 0 || LAND.zone) && 0.75 * (1 - SKY.day) > dk) dk = 0.75 * (1 - SKY.day);
    F[TOR] += ((torchOn ? 6.5 * (0.12 + 0.88 * dk) + 7 * clamp((-F[CY] - 60) / 60, 0, 1) * (F[CVK] > 0.5 ? 0.85 : 1) : 0) * chamberDim() - F[TOR]) * (1 - exp(-dt * 5));
  }
  if (gpuErr === 1 && !menu) { gpuErr = 2; toast('Something could not be drawn', 'Try a newer browser or graphics driver'); }
  if (PH.on) photoTick(dt); else { skyTick(dt); fauna(dt); critters(dt); more(dt); gameTick(dt); }
  if (F[CVK] < 0.985) tilesUpdate(F[CX], F[CZ]);
  render();
  mapTick(dt);
  if (hud) {
    hN++; if (dtr > hMax) hMax = dtr; if (dtr < hMin) hMin = dtr; if (dtr > hPer * 1.5) { hLate++; hTot++; }
    F[HUDT] += dtr / 1000;
    if (F[HUDT] > 0.5) { info.textContent = `${(hN / F[HUDT]).toFixed(0)} fps  ·  worst frame ${hMax.toFixed(1)} ms  ·  late frames ${hLate} (total ${hTot})  ·  GPU ${F[GPU].toFixed(2)} ms  ·  ${W}x${H} (${W * 100 / DW | 0}%)`; F[HUDT] = 0; hPer = hMin; hN = 0; hMax = 0; hMin = 1e9; hLate = 0; }
  }
}

// ---------------------------------------------------------------- input
const key = (e, v) => {
  if (v && mapOn && /^(Arrow(Up|Down)|Backspace)$/.test(e.code)) { if (!e.repeat) mapPick(e.code === 'ArrowUp' ? -1 : e.code === 'ArrowDown' ? 1 : 0); return; }
  const c = kc(e); if (v && !e.ctrlKey && !e.metaKey && (c === 'Space' || KM.has(e.code)) && !(PH.on && document.activeElement !== body)) e.preventDefault();
  switch (c) {
    case 'KeyW': kf = v; break; case 'KeyS': kb = v; break; case 'KeyA': kl = v; break; case 'KeyD': kr = v; break;
    case 'KeyE': case 'Space': ku = v; break; case 'KeyQ': kd = v; break; case 'ShiftLeft': if (!runTog) ks = v; else if (v && !e.repeat) ks ^= 1; break;
    default: if (v && !e.repeat) {
      if (c === 'KeyH') { hud = !hud; hTot = 0; hPer = 1e9; info.textContent = ''; }
      else if (c === 'KeyU') mute();
      else if (c === 'KeyT') { torchOn = !torchOn; sfx |= 16; }
      else if (c === 'KeyM') mapKey();
      else if (c === 'KeyL') logKey();
      else if (c === 'KeyJ') questKey();
      else if (c === 'KeyP') photoStart();
      else if (c === 'KeyF') puzzleUse();
      else if (c === 'Escape') back();
      else if (c >= 'Digit1' && c <= 'Digit6') lookAt(...POSES[c.charCodeAt(5) - 49]);
    }
  }
};
// behind the menu only the stats and mute keys work
// (Esc closes whatever is open: the map, then the menu once the dive has begun)
addEventListener('keydown', (e) => {
  const c = kc(e); if (menu && (c === 'Escape' || (c === 'KeyL' && !logEl.hidden) || (c === 'KeyJ' && !qsEl.hidden)) && dived && !e.repeat) { go(); return; }
  if (PH.on) { photoKeys(e); return; }
  if (menu && dived && !front && !e.repeat && (c === 'KeyL' || c === 'KeyJ')) { const b = $(c === 'KeyL' ? 'lb' : 'qb'); panel(b); mark(b); return; }
  if (menu && c !== 'KeyH' && c !== 'KeyU') return; sound(); if (c !== 'Escape') regrab(); key(e, 1);
});
addEventListener('keyup', (e) => key(e, 0));
const release = () => { kf = kb = kl = kr = ku = kd = ks = padFast = 0; touchDrop(); };
const capture = () => { sound(); const p = canvas.requestPointerLock({ unadjustedMovement: true }); return p && p.catch ? p.catch(() => canvas.requestPointerLock()).catch(() => 0) : Promise.resolve(); };
// Esc in the browser frees the mouse, and it can't be taken back until a second later and a key or button is pressed:
// after Esc has closed the map or the menu, the first chance is used
let freeT = -1e9, wantLock = false, grabT = 0, dived = false;
const regrab = () => { const n = performance.now(); if (wantLock && !menu && !PH.on && !mob && !touchOn && !document.pointerLockElement && n - freeT > 1300 && n - grabT > 300 && (!navigator.userActivation || navigator.userActivation.isActive)) { grabT = n; capture(); } };
function back() { if (performance.now() - freeT < 250) return; if (mapOn) { mapKey(); wantLock = true; } else if (document.pointerLockElement) document.exitPointerLock(); else ui(true); }
canvas.addEventListener('click', () => { if (mapOn || PH.on) return; if (document.pointerLockElement === canvas) puzzleUse(); else capture(); });
addEventListener('mousemove', (e) => { if (mapOn && !menu) { mapMove(e, document.pointerLockElement === canvas); return; } if (document.pointerLockElement === canvas) { const k = lookK * F[FOV] / 0.6; mdx += e.movementX * k; mdy += e.movementY * k; } else regrab(); });
addEventListener('blur', release);

// ---------------------------------------------------------------- menu
// Two pages in one: the front page, with the galleon in view, and the pause page over wherever the diver is. The scene keeps
// rendering behind both. Esc, losing the mouse or the corner button open the pause page.
let menu = true, front = 0; // front: seconds spent on the front page
const HOME = new Float64Array(6), bDive = $('d'), ITEMS = [...$('g').children], seen = (b) => !b.hidden && !b.classList.contains(front ? 'pz' : 'fr');
const mark = (b) => { for (const x of ITEMS) x.classList.toggle('cur', x === b); };
const panel = (b) => { const on = b && !b.classList.contains('on'); for (const x of ITEMS) x.classList.toggle('on', on && x === b); const P = on ? b.dataset.p.split(' ') : []; for (const k of ['op', 'au', 'k', 'kp', 'gp', 'kt', 'lg', 'qs', 'sv', 'nd']) $(k).hidden = !P.includes(k); if (kWait) kStop(); if (P.includes('sv')) { svAsk = -1; savesDraw(); } if (P.includes('nd')) newDraw(); if (P.includes('lg')) logDraw(); if (P.includes('qs')) questOpen(); };
for (const b of ITEMS) { b.onmouseenter = b.onfocus = () => mark(b); if (b.dataset.p) b.onclick = () => panel(b); }
$('g').onmouseleave = () => mark(ITEMS.find((b) => b.classList.contains('on')) || bDive);
addEventListener('keydown', (e) => { // arrows walk the list
  const k = e.code === 'ArrowDown' ? 1 : e.code === 'ArrowUp' ? -1 : 0; if (!menu || !k || /^(op|vo)-/.test(document.activeElement.id)) return;
  const L = ITEMS.filter(seen), i = L.findIndex((b) => b.classList.contains('cur')); e.preventDefault(); L[(i + k + L.length) % L.length].focus();
});
const whereAmI = () => {
  const y = F[CY], d = max(0, round(-y)); let n = null, m = 260; for (const p of PLACES) { const h = hypot(p[1] - F[CX], p[2] - F[CZ]) + (p[4] === undefined ? 0 : abs(p[4] - y)); if (h < m) { m = h; n = p[0].replace(/^The /, ''); } }
  if (LAND.zone) return ['On dry land,', y > 40 ? 'near the top of Lantern Mountain' : 'on Lantern Mountain'];
  return [y > -1.5 ? 'At the surface,' : `${d} m down,`, n ? `near the ${n}` : F[CVK] > 0.5 ? 'deep in the caves' : 'in open water'];
};
const words = () => {
  const T = front ? ['Ocean', 'Abyss'] : whereAmI(); $('h1').replaceChildren(T[0] + ' ', document.createElement('br'), T[1]); bDive.textContent = !front ? 'Resume' : foundN || nRel ? 'Continue dive' : 'Dive in'; $('nw').hidden = !(foundN || nRel);
  $('ft').textContent = !front ? say2('Esc to go back to the water', '{B} to go back to the water', '') : foundN || nRel ? `${SLOT || slotRead(1) || slotRead(2) ? `Dive ${SLOT + 1}: ` : ''}${foundN} of ${PLACES.length} places found, ${nRel} of ${NREL} relics` : '';
};
// off the galleon's bow, rocking a little
const BOWV = bowView();
const frontPose = (dt) => {
  front += dt; const [a, b] = BOWV, dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2]; F[CX] = a[0]; F[CY] = a[1] + 0.12 * sin(front * 0.4); F[CZ] = a[2]; F[YAW] = atan2(dx, -dz) + 0.012 * camFx * sin(front * 0.13); F[PIT] = atan2(dy, hypot(dx, dz)) + 0.006 * camFx * sin(front * 0.21);
  F[VX] = F[VY] = F[VZ] = F[SPD] = F[FEX] = F[FEY] = 0; F[ROL] = 0.008 * camFx * sin(front * 0.3); F[FOV] = 0.6 * fovK; F[LGX] = F[CX]; F[LGY] = F[CY]; F[LGZ] = F[CZ];
};
const jump = () => { F[S2X] = 1e9; F[VX] = F[VY] = F[VZ] = 0; F[LGX] = F[CX]; F[LGY] = F[CY]; F[LGZ] = F[CZ]; cmpYaw = 1e9; };
// a new dive: open sand east of the galleon, facing her, some 60 m short of the first place and clear of every relic
const START = [152, -34, -14, 61, -27, 2];
const toFront = () => { HOME[0] = F[CX]; HOME[1] = dryAt(F[CX], F[CZ]) ? landUp(F[CX], F[CY], F[CZ]) : min(F[CY], -1); HOME[2] = F[CZ]; HOME[3] = F[YAW]; HOME[4] = F[PIT]; F[AIR] = 0; front = 1e-3; frontPose(0); jump(); };
const ui = (m) => {
  if (dead) return; if (m) photoEnd();
  menu = m; body.className = m ? (front ? 'm f' : 'm') : document.pointerLockElement ? 'g p' : 'g';
  // focus the dive button so Enter works (delayed: it can't take focus while still hidden)
  if (m) { panel(null); words(); mark(bDive); if (logWant) { const b = $(logWant > 1 ? 'qb' : 'lb'); logWant = 0; panel(b); mark(b); } release(); setTimeout(() => menu && (ITEMS.find((b) => b.classList.contains('on')) || bDive).focus(), 100); } else document.activeElement.blur();
};
const go = () => {
  if (front) { front = 0; F[CX] = HOME[0]; F[CY] = HOME[1]; F[CZ] = HOME[2]; F[YAW] = HOME[3]; F[PIT] = HOME[4]; jump(); }
  sound(); ui(false); dived = wantLock = true; hints();
  // phones: go fullscreen and ask for landscape; where that is refused the CSS rotation still applies
  if (mob) document.documentElement.requestFullscreen?.()?.then(() => screen.orientation.lock('landscape')).catch(() => 0);
  if (mob) navigator.wakeLock?.request('screen').catch(() => 0); // the scooter can run on without a finger on the screen
  const held = padOn ? padSound() : !mob && !touchOn && capture();
  if (held?.then) held.then(fullGo); else fullGo(); // the mouse first: asked for together, the browser refuses it
};
bDive.onclick = go; $('o').onclick = () => ui(true); $('mm').onclick = () => { go(); if (!mapOn) mapKey(); };
$('pm').onclick = () => { ui(false); dived = true; photoStart(); };
$('lv').onclick = () => { if (!CAP) gameSave(); if (mapOn) mapKey(); dived = false; toFront(); ui(true); };
// detail buttons: the current level is lit, the others reload the page with theirs
$('q').querySelectorAll('button').forEach((b, i) => { if (i === 2 - LV) b.className = 'on'; else b.onclick = () => { keep('abyssal', 2 - i); location.reload(); }; });
document.addEventListener('pointerlockchange', () => {
  if (PH.on) { if (document.pointerLockElement) document.exitPointerLock(); body.className = 'g'; return; }
  if (document.pointerLockElement) { wantLock = false; ui(false); return; }
  freeT = performance.now(); if (mapOn && !menu) { mapKey(); wantLock = true; ui(false); } else ui(true); // Esc with the map open only closes the map
});

// draw the first frame and wait for the GPU to finish it (pipelines get compiled on first use) before the reveal
if (mob) setTouch(true); soundPanel(); lookAt(...START); storyInit(); gameLoad(); if (!CAP || CAPQ.has('front')) toFront();
await say('Letting the light in…', 1, 400);
if (!CAPQ.has('quick')) render();
await Q.onSubmittedWorkDone();
setTimeout(keep, 15e3, 'abyssalLoad', ''); // the load counts as survived after 15 s of frames
if (CAP) {
  // verification hooks: render one frame at a given pose and time, return the pixels (RGBA8, base64)
  window.__shot = async (x, y, z, yaw, pitch, t, torch = 0) => {
    F[CX] = x; F[CY] = y; F[CZ] = z; F[YAW] = yaw; F[PIT] = pitch; F[TIME] = t; F[TOR] = torch;
    F[ROL] = F[FEX] = F[FEY] = F[SPD] = 0; F[FOV] = 0.6; F[LGX] = x; F[LGY] = y; F[LGZ] = z;
    for (let i = 0; i < 60; i++) tilesUpdate(x, z);
    F[S2X] = 1e9; caveTick(0.016); airTick(0); if (!window.__still) fauna(0.001); critters(0.001); more(0.001);
    render();
    const e = device.createCommandEncoder(); e.copyTextureToBuffer({ texture: capT }, { buffer: capB, bytesPerRow: W * 4 }, [W, H]); Q.submit([e.finish()]);
    await capB.mapAsync(GPUMapMode.READ); const u8 = new Uint8Array(capB.getMappedRange()); let s = '';
    for (let i = 0; i < u8.length; i += 32768) s += String.fromCharCode.apply(null, u8.subarray(i, i + 32768));
    capB.unmap(); return btoa(s);
  };
  // verification: run the game loop without a display (n steps of dt seconds with keys held), returns the diver's state
  window.__sim = (n, dt, keys = '', draw = false) => {
    menu = false; kf = +keys.includes('w'); kb = +keys.includes('s'); kl = +keys.includes('a'); kr = +keys.includes('d'); ku = +keys.includes('e'); kd = +keys.includes('q'); ks = +keys.includes('+');
    const rd = render; if (!draw) render = () => {}; const t0 = performance.now(); let mx = 0;
    for (let i = 0; i < n; i++) { const a = performance.now(); step(dt * 1e3); mx = max(mx, performance.now() - a); }
    render = rd;
    return { p: [F[CX], F[CY], F[CZ]], v: [F[VX], F[VY], F[VZ]], d: CS[0], inWreck, ms: (performance.now() - t0) / n, worst: mx, nRel, found: foundN };
  };
  window.__put = (x, y, z, yaw = 0, pitch = 0) => { F[CX] = x; F[CY] = y; F[CZ] = z; F[VX] = F[VY] = F[VZ] = 0; F[YAW] = yaw; F[PIT] = pitch; };
  window.__look = (x, y) => { mdx += x; mdy += y; };
  window.__vel = (p, yaw, pitch) => { F[YAW] = yaw; F[PIT] = pitch; };
  window.__local = (x, y, z) => shipW(x, y, z); window.__solid = (x, y, z) => { const p = shipW(x, y, z); return bodyD(SHIP, p[0], p[1], p[2]); };
  window.__info = () => ({ life: LIFE.map((a) => Array.from(a.subarray(0, 40))), jel: Array.from(JEL.subarray(0, 8)), mantas: Array.from(Wd.mantas), rel: RELICS.map((r) => [r.p, max(...BODIES.map((b) => bodyD(b, r.p[0], r.p[1] + .35, r.p[2]))), hAt(r.p[0], r.p[2])]), places: PLACES, ship: SHIP.c });
  window.__step = (n, dt) => { const rd = render; render = () => {}; for (let i = 0; i < n; i++) step(dt * 1e3); render = rd; }; window.__touch = () => ({ touchOn, tmf, tmr, tmu, tbst, n: TF.size }); window.__pad = () => ({ padOn, menu, mapOn, torchOn, mapZ, mapZT, MC: [MC.x, MC.y], MV: [MV.x, MV.z, MV.w], trackI, wp: Array.from(WPT).slice(1, 3), bst: F[BST], yaw: F[YAW], pitch: F[PIT], front, prompt: PZ.prompt && PZ.prompt.label });
  window.__vil = { st: VGE, at: vilL, use: vilUse, tick: vilTick, clue }; window.__bodies = () => BODIES.map((b) => ({ c: b.c })); window.__bodyD = (k, x, y, z) => bodyD(BODIES[k], x, y, z); window.__bodyW = (k, x, y, z) => bodyW(BODIES[k], x, y, z);
  window.__hard = () => ({ n: nbrN, near: Array.from(NBR.subarray(0, nbrN * 8)), all: [...HMAP.values()].reduce((s, a) => s + a.length / 8, 0) }); window.__hardD = (x, y, z) => { hardNear(x, y, z); return hardD(x, y, z, -3); }; window.__bricks = () => CG.length / 64; window.__front = () => front; window.__ui = ui; window.__home = HOME; window.__bow = BOWV;
  window.__cave = () => ({ len: CAVE.len, reach: CAVE.reach, chunks: CAVE.n, tris: CAVE.ni / 3, verts: CAVE.nv, ents: CAVE.ents, mouths: CAVE.mouths, cords: CAVE.cords, ch: CAVE.ch, edges: CAVE.edges.map((P) => ({ ent: P.ent, P })) }); window.__cd = caveD; window.__great = GREAT; window.__reel = RL; window.__air = AR; window.__crit = CR_; window.__gt = (dt) => { menu = false; saveOff = false; caveTick(dt); gameTick(dt); }; window.__use = puzzleUse; window.__rload = reelLoad; window.__gW = gW; window.__nodes = CAVE.nodes; window.__chW = chW; window.__pz = PZ; window.__use = puzzleUse; window.__F = F; window.__got = () => Array.from(RELGOT);
  window.__fauna = (k) => ANIM.map((a, i) => ({ i, k: a.k, x: a.x, y: a.y, z: a.z, hx: a.hx, hy: a.hy, hz: a.hz, R: a.R, d: a.d, sp: a.sp, yaw: a.yaw, len: a.len, near: a.near, flee: a.flee, look: a.look, cap: a.K.cap, ell: a.K.ell })).filter((a) => k === undefined || a.k === k); window.__solidAt = solidAt; window.__anim = ANIM; window.__ex = EX; window.__ftick = fauna;
  window.__map = mapKey; window.__save = gameSave;
  window.__levels = async (on) => { sound(); for (const k in VOLS) setLevel(k, k === 'all' || on.includes(k) ? 1 : 0); menu = false; F[SPD] = 1; const an = new AnalyserNode(AC, { fftSize: 2048 }); OUT.connect(an); await new Promise((r) => setTimeout(r, 900)); let e = 0, n = 0; const d = new Float32Array(2048); for (let i = 0; i < 30; i++) { if (i === 3) for (const k in VOLS) if (k !== 'all') preview(k); F[BST] = 1; await new Promise((r) => setTimeout(r, 60)); an.getFloatTimeDomainData(d); for (const v of d) { e += v * v; n++; } } OUT.disconnect(an); return sqrt(e / n); };
  window.__audio = async () => { sound(); for (let i = 0; i < 40; i++) { step(50); sfx |= i === 20 ? 30 : 0; await new Promise((r) => setTimeout(r, 50)); } return AC.state; };
  window.__bench = async (n) => { menu = false; window.__nodraw = 1; dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyB' })); for (let i = 0; i < n; i++) { F[LAST] += 200; step(200); } return info.textContent; };
  window.__sky = (h, s = 0, fl = 0) => { SKY.h = h; skyAll(s > 0.5 ? 'storm' : 'sunny', s); skySet(h, s, fl); }; window.__wx = (k) => { skyAll(k); SKY.left = 1e9; skySet(SKY.h, SKY.s, 0); }; window.__wk = WX; window.__at2 = hAt; window.__gl = gameLoad; window.__caveinfo = () => ({ ents: CAVE.ents.map((e) => [e.x | 0, e.z | 0, e.r | 0]), cr: CR_.L.map((l) => [l.x | 0, l.z | 0]), ch: CAVE.ch.map((c) => [c.name, c.x | 0, c.W | 0, c.z | 0]), nodes: CAVE.nodes.map((n) => [n.x | 0, n.y | 0, n.z | 0, n.r | 0, n.g ? 'G' + n.g.t : 0]), edges: CAVE.edges.map((P) => P.map((p) => [p[0] | 0, p[1] | 0, p[2] | 0, +p[3].toFixed(1)])) }); window.__pud = (w, p) => { SKY.wet = w; SKY.pud = p; }; window.__S = SKY; window.__D = DP; window.__come = deepCome; window.__fin = FIN; window.__take = (i) => takeRelic(i); window.__bell = BELL; window.__use = puzzleUse; window.__clue = clue; window.__land = LAND; window.__lt = LT; window.__at = (x, z) => landAt(x, z); window.__home1 = () => { toFront(); return [HOME[0], HOME[1], HOME[2]]; }; window.__ls = LS; window.__pos = () => [F[CX], F[CY], F[CZ]]; window.__rel = (i) => !!RELGOT[i]; window.__use2 = () => { const u = landUse(); return u && u.label; }; window.__air1 = () => [F[AIR], F[GRD], F[SUB], AR.dive]; window.__wc = WCO; window.__wp = (t) => { whalePos(t); return WP3.slice(); }; window.__log = LOG; window.__PG = PGD; window.__sfxr = () => { const s = sfx; sfx = 0; return s; }; window.__sfx = () => sfx;
  window.__poses = () => POSES.map((p) => p.slice());
  window.__h = (x, z) => hAt(x, z);
  window.__jel = () => Array.from(JEL);
  window.__sch = (i) => { const G = SHG.find((g) => g.si === i); return [G.on ? G.ox : G.hx, G.on ? G.oy : G.hy, G.on ? G.oz : G.hz, G.k]; }; window.__shg = SHG; window.__sfd = () => SFD; window.__shx = () => SHX; window.__stick = schoolTick; window.__mk = mkSound; window.__sfxr = () => { const s = sfx; sfx = 0; return s; }; window.__sfx = (q, v = 0) => { sfx |= q; fallV = v; }; window.__day = (q) => { SKY.day = q; }; window.__land = LAND; window.__setv = (x, y, z) => { F[VX] = x; F[VY] = y; F[VZ] = z; }; window.__pos = () => [F[CX], F[CY], F[CZ]];
  window.__row = (x, y, z, st, yaw) => { FISHM.forEach((m, k) => { m[1] = m[0]; Object.assign(SHG[k], { on: true, ox: x, oy: y, oz: z, hr: 20, k, i0: k, n: 1 }); Q.writeBuffer(ibFish, k * 48, new Float32Array([x + (k % 3 - 1) * st, y - ((k / 3 | 0) - 1) * st * 0.6, z, -1, 0.2 + k * 0.07, yaw, 0.33, 0, 0, 0, 0, 0])); }); SHG.length = 8; window.__still = 1; }; // a row of the small fish, side on (with ?row)
  // one of every living thing in rows on the open seabed round (x, z): k from .. to, seeds from sd
  window.__studio = (x, z, a, b, sd, sc, w = 1.5) => { const s = slotKey.indexOf(floor(x / TS) * 4096 + floor(z / TS)); if (s < 0) return 'no tile'; for (let k = 0; k < RK; k++) slotNR[s * RK + k] = 0; slotNL[s] = 0; const n = b - a, W = min(n, 6); for (let i = 0; i < n; i++) { const k = RP + a + i, px = x + (i % W - (W - 1) / 2) * w, pz = z - (i / W | 0) * w * 1.1, sp = k < RT ? k - RP : k - RT, q = i * 0.7; Q.writeBuffer(bOutR, (s * RK + k) * RCAP * 48, new Float32Array([px, hAt(px, pz) - 0.04 * (k < RT ? 1 : 0), pz, sc, 0, sin(q), 0, cos(q), k < RT ? isSponge(sp) ? 4 : 5 : 14, (sd + i * 0.377) % 1, 1, sp])); slotNR[s * RK + k] = 1; } return s; };
  window.__mon = () => MON.map((m, i) => [MONS[i][0], m.hard ? [m.hard.nv, m.hard.to.map((v) => v / 3 | 0)] : [m.mesh.nv, m.mesh.ib.length / 3]]);
  window.__ph = { TIME, see: () => [...wildSee().values()].map((q) => [q.id, +q.x.toFixed(2), +q.y.toFixed(2), +q.s.toFixed(2)]), log: photoLog, P: PH, start: photoStart, end: photoEnd, take: photoTake, set: photoSet, shoot: async () => { const b = new Uint8Array(await (await photoShoot()).arrayBuffer()); let s = ''; for (let i = 0; i < b.length; i += 32768) s += String.fromCharCode.apply(null, b.subarray(i, i + 32768)); return btoa(s); } };
  window.__pl = { list: () => PLACES.map((p) => p.slice()), aim: (i) => { pAim(i); return [pVia, ...PPT]; }, track, found: () => [...FOUND], hint: pBelow }; window.__q = { set: (g) => qFollow(g), get: () => { qAim(); return [trackI === QT ? QP : '', qVia, ...QPT]; }, steps: () => CHAPS.map((_, c) => qSteps(c)), done: qDone, way: qWay, net: qNet };
  window.__ship = () => [SHIP.c, SHIP.q, GAL.nv, GAL.ib.length / 3, GAL.nExt / 3, GAL.nBig / 3];
  window.__ready = true;
} else {
  ui(true);
  requestAnimationFrame((t) => { F[LAST] = t; requestAnimationFrame(frame); });
}
