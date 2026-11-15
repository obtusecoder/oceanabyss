# Ocean Abyss

A real-time fantasy underwater scene rendered with raw WebGPU. There is no engine and there are no assets. The deliverable is the single self-contained **`index.html`**: open it in a WebGPU browser (Chrome/Edge 113+), click to capture the mouse, and fly.

## Controls

| Key | Action |
| --- | --- |
| Mouse (click to lock) | Look |
| W A S D | Move |
| Q / E | Up / down |
| Shift | Swim fast (30 m/s) |
| M | Map of the whole 5 km world: where you are and which way you face, every place with its distance and compass direction (no teleporting) |
| P | Mark the current spot (kept in `localStorage`, shown on the map) |
| F | Diver's torch on/off |
| [ / ] | Render scale down/up (50–100%) |
| B | Run the 60 s scripted fly-through benchmark |
| H | Hide/show the help line |

`index.html?bench` starts the benchmark automatically. Its report (CPU frame interval avg/p99/max, frames over 16.7 ms, and GPU time from timestamp queries) appears on screen and in the console as `BENCH {...}`.

## The world

The world is 5 km × 5 km and bounded by cliffs that rise through the surface. Visibility is about 100 m, so it is easy to get lost; the map (M) shows where you are.

- **Streaming terrain:** a 320 m × 205 m-tall window of the world's signed-distance field (400×256×400 voxels of 0.8 m) follows the camera. It is regenerated on the GPU in 8 m slabs as you swim. Plants and props are placed on 32 m tiles around you, and the sun shadow map is re-centred as you move.
- **Biomes:**
  - Wide sand plains with dunes and seagrass meadows.
  - Shallow reef shelves.
  - Ridges and meandering channel valleys to follow.
  - A home kelp forest plus scattered kelp patches.
  - A deep basin behind a drop-off wall (to about 160 m, dark enough to need the torch).
  - A seamount rising to 9 m with a sea cave through it.
  - A rock grotto with a tunnel and a skylit chamber.
  - Five free-standing arches.
- **Places:** the home kelp forest, the galleon, the stone fluke, the grotto, the seamount sea cave, the drop-off and the arch plains, plus these monuments:
  - Sunken temple with a colossal head.
  - WWII fighter wreck.
  - Submarine.
  - Whale fall.
  - Anchor and cannon field.
  - Hydrothermal vents in the deep basin.
- **The galleon:** a 56 m three-masted wreck you can swim through, baked into its own fine distance volume.
  - Weather deck, forecastle and stern castle.
  - Gun deck with cannon, plus an aft corridor of cabins.
  - Wardroom and the captain's great cabin.
  - Cargo hold.
  - Tattered sails and rigging.
  - `tools/doortest.js` swims the camera through nine openings in the live loop (five doorways, a stern window, an empty gun port, the hull breach and a gap between frames); all nine pass. The diver keeps 15 cm from the ship's timbers and 35 cm from rock.
- **Wildlife:** fish schools, sharks, sea turtles, a humpback whale, dolphins, moon jellyfish, manta and eagle rays, bubbles and marine snow. Animals are re-homed ahead of you as you travel.
- **Look:**
  - Lighting: depth-dependent sun absorption, raymarched soft shadows near the camera, camera-following shadow maps beyond, animated caustics and god rays.
  - Water: a Snell's-window surface, plus a diver's torch with hard shadows and a visible beam.
  - Camera: PBR-neutral tonemapping with GPU auto-exposure.
- **Collision:** a 32³ block of the terrain field around the camera is read back so you can't pass through rock, including in caves. The galleon has its own 0.25 m collision field.

## Frame structure

1. Streaming (terrain slabs, flora tiles, shadow map rows, collision block) as needed, then compute: fish step plus frustum/distance culling of every instanced class into indirect draw arguments.
2. MSAA opaque raster: kelp, flora, fish, mantas.
3. Farthest raster depth per pixel (r32f), used as an early-out bound for the raymarch.
4. MSAA raymarch of terrain, set pieces and surface (per-sample depth test), then particles and bubbles; resolve.
5. Half-resolution god rays, then a 6-level bloom down/up chain.
6. Composite and tonemap to the swapchain.

All buffers, textures, bind groups and pass descriptors are created up front. The steady-state loop allocates nothing in JS. The only per-frame objects are the ones the WebGPU API itself requires (command encoder, pass encoders, command buffer, the swapchain view). Measured with the V8 sampling heap profiler after a 7,000-frame warm-up, these come to about 370 bytes/frame, all inside the WebGPU bindings (plus one boxed number, ~24 B, per frame while inside the galleon). Timestamp readback maps once every 256 frames.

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

## Measured workload

Raymarch steps per pixel at the six review poses (1280×720, `?steps` debug view):

| Pose | mean | p50 | p95 | p99 |
| --- | --- | --- | --- | --- |
| Kelp forest | 9.0 | 7 | 22 | 34 |
| Galleon exterior | 14.1 | 13 | 33 | 48 |
| Galleon gun deck | 20.5 | 19 | 47 | 66 |
| Great arch | 12.5 | 11 | 28 | 47 |
| Stone fluke | 15.1 | 12 | 40 | 63 |
| Looking up at the surface | 8.8 | 3 | 47 | 83 |

The cap is 140 steps. These numbers come from SwiftShader (CPU WebGPU), because the build machine has no GPU. They describe the workload, not the GPU timing. GPU timing has to come from running `index.html?bench` on the target machine.
