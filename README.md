# Ocean Abyss

A real-time fantasy underwater scene rendered with raw WebGPU. There is no engine and there are no assets. The deliverable is the single self-contained **`index.html`**: open it in a WebGPU browser (Chrome/Edge 113+), click to capture the mouse, and fly.

## Controls

| Key | Action |
| --- | --- |
| Mouse (click to lock) | Look |
| W A S D | Move |
| Q / E | Up / down |
| Shift | Fast |
| M | Map: places of interest and saved spots (click to travel) |
| 1–7 | Jump to a place of interest |
| P | Save the current spot (kept in `localStorage`, shown on the map) |
| B | Run the 60 s scripted fly-through benchmark |
| H | Hide/show the help line |

`index.html?bench` starts the benchmark automatically. When it ends, a report appears on screen and is logged to the console as `BENCH {...}`. It covers the CPU frame interval (avg, p99, max, frames over 16.7 ms) and GPU time from timestamp queries (total plus a per-stage split). The same object is available as `window.__bench`.

## What is in the world

The world is bounded at ±256 m. A rim of cliffs rises through the surface at about 200 m. With roughly 100 m of visibility, the rim cannot be seen from the start.

- **Terrain:** a 640×125×640 signed-distance volume baked on the GPU at startup (0.8 m voxels, gradient-normalised). It is raymarched per pixel, with fine noise detail added at hit time. It includes a winding canyon with mesas and strata ledges, a great arch spanning the canyon, a free-standing arch, sea stacks, a mushroom overhang and a cluster of floating boulders.
- **Set pieces:** an analytic-SDF sunken galleon (listing, breached hull with ribs, broken masts, stern castle) and a stone whale-fluke sculpture on a plinth.
- **Life and flora:** all drawn as instanced geometry generated in the vertex shaders, with no vertex buffers. Placement is done on the GPU against the SDF.
  - Swaying kelp stipes with wavy translucent blades and glinting gold/green specks.
  - Iridescent fronds, magenta ground-cover tufts, barrel sponges and branching coral.
  - 4,480 schooling fish simulated in a compute shader that steers around terrain.
  - Seven flapping manta rays.
  - Bubble streams from vents, marine snow and sparkles.
- **Lighting:** sun absorption by depth, a baked light-space shadow map, animated chromatic caustics, SDF ambient occlusion, depth-varying fog/inscatter (cyan near the surface, deep blue in the distance), a Snell's-window water surface with exact Fresnel and total internal reflection, half-resolution raymarched god rays, a bloom chain, ACES tonemapping and dithering.
- **Anti-aliasing:** 4× MSAA. The terrain raymarch writes `frag_depth`, so it composites per-sample against the raster geometry. Thin geometry is clamped to a minimum pixel width, sub-pixel particles and specks are energy-conserving, and procedural detail fades by pixel footprint.

## Frame structure

1. Compute: fish step plus frustum/distance culling of every instanced class into indirect draw arguments.
2. MSAA opaque raster: kelp, flora, fish, mantas.
3. Farthest raster depth per pixel (r32f), used as an early-out bound for the raymarch.
4. MSAA raymarch of terrain, set pieces and surface (per-sample depth test), then particles and bubbles; resolve.
5. Half-resolution god rays, then a 6-level bloom down/up chain.
6. Composite and tonemap to the swapchain.

All buffers, textures, bind groups and pass descriptors are created up front. The steady-state loop allocates nothing in JS. The only per-frame objects are the ones the WebGPU API itself requires (command encoder, pass encoders, command buffer, the swapchain view). Measured with the V8 sampling heap profiler, these come to about 370 bytes/frame, all inside the WebGPU bindings. Timestamp readback maps once every 256 frames.

## Source and build

```
src/main.js            host code (device, bakes, frame loop, input, map, bench)
src/wgsl/common.wgsl   shared uniforms, noise, SDFs, lighting, fog
src/wgsl/bake.wgsl     startup bakes + per-frame compute (fish, culling)
src/wgsl/scene.wgsl    raster shaders, terrain/surface raymarch, particles
src/wgsl/post.wgsl     god rays, bloom, composite
tools/build.js         inlines + minifies into index.html (node tools/build.js [--dev])
tools/shot.js          renders fixed camera poses (capture mode, readback to PNG)
tools/record.js        renders fly-through segments frame by frame to PNG/MP4
tools/alloc.js         measures steady-state JS heap allocations per frame
tools/check.js         compiles all WGSL and prints diagnostics
```

`npm i && node tools/build.js` regenerates `index.html`.
