# Realism plan

Progress (a stage starts only when the user says so; ticked off when done):

- [x] Stage 0: Floating rock and natural colours
- [x] Stage 1: Water and light (the plant sparkle line is on hold, see below)
- [x] Stage 2: Galleon (shared growth code: source/src/growth.js and seaGrowth() in shaders.js)
- [x] Stage 3: Reef and seabed (shapes: source/src/reef.js)
- [x] Stage 4: Animals (small fish: source/src/fish.js; skins and eyes: fsSwim in shaders.js)
- [x] Stage 5: Wrecks and ruins (models: source/src/wrecks.js; materials 17-21 of fsShip)
- [x] Stage 6: Caves and air chambers (shapes: caves.js; crystal: mat 12 in shaders.js)
- [x] Stage 7: The 30 relics (source/src/relics.js: twelve kinds of object, each find built on its own)
- [x] Stage 8: Land and sky (hut and tower, plants, beach, sky: a commit each)

Decisions by the user:

- Work is committed and backed up on the branch `claude/realism`. It is merged into the live
  branch (`claude/relaxed-franklin-b4doq6`) only when the user is happy with it.
- Stage 0 is narrowed: remove only the floating rock, and make the colour changes. Nothing else
  is removed as fantasy; the plants' sparkle and sheen stay unless the user says otherwise (this
  also puts the same line in Stage 1 on hold).
- Keep all of these: the stone whale tail, the diver-sized cave crystals, the glow-worms, the
  night plankton flashes, the lights that answer the lighthouse.
- Colour at depth: like colour-corrected dive footage. True colour nearby and in torchlight,
  fading to darker blue with distance.
- Kelp and coral both stay; make each area look natural.
- The heaviest new detail may be High only. Medium, Low and phones get new shapes only where
  there is room, and must not get slower.

Benchmark (`B`, 120 s, the user's RTX 3080 at 1920x1080), in ms:

| Version | fps avg | frame avg / p99 / max | GPU avg / p99 / max | heaviest |
|---|---|---|---|---|
| 1.3 (before) | 138 | 7.24 / 13.90 / 48.40 | 4.59 / 10.68 / 12.26 | 5 s (11.1) |
| 1.4 test 34 (all stages) | 137 | 7.32 / 13.90 / 14.20 | 4.75 / 10.62 / 11.60 | 5 s (11.0) |

The prompt, as given (Stage 0 as changed later):

---

Make everything in Ocean Abyss look realistic, like real dive footage.
No reference photo: use real wrecks, reefs and animals as the guide.
Save this prompt as REALISM.md in the project, tick stages off as they're
done, and re-read it at the start of each stage.
Read README.md and source/src first. List the effects already there, and
don't re-add them or just turn them up.

STAGE 0: FLOATING ROCK AND NATURAL COLOURS
(changed by the user: the only thing removed is floating rock; the colour
changes stay)
- Remove all the floating, bobbing boulder clusters (BOULD in world.js),
  including their small fragments, shadows and collision. No invisible
  rocks left behind
- Check the whole map for any other rock or terrain that floats with
  nothing holding it up, and remove it or join it to the ground. Keep real
  arches, overhangs, pillars and sinkholes
- Remove the purple tint to the water and light around the Coral grotto
- Give the magenta plant carpets natural colours: seagrass green and red,
  brown and green algae
Don't change the story, relics, map places or saved dives.

STAGE 1: WATER AND LIGHT
- Fix the flat cyan wash: near things keep their true colour, red fades
  first with depth, distance goes darker and bluer. Clear depth layers
- Real waves on the surface seen from below, with a natural bright window
- Finer drifting particles, slight haze changes with depth and place
- Remove unreal sparkle and rainbow sheen on plants

STAGE 2: GALLEON (full wreck)
- Growth and silt with real relief and shadow, not just colour. Wood
  detail that carries further without shimmer. Rust streaks, worn wood
- 3D growth: barnacles, sponges, soft coral, weed hanging from rails, gun
  ports and rigging. More in the light, little inside
- Sagging, split and missing planks, exposed ribs, broken rails, silt
  drifts and rubble on the seabed
- The visible model (galleon.js) and collision shape (ship.js) are
  separate. Change both together. Keep every way in and route through
- Build growth and silt as shared code for later stages

STAGE 3: REEF AND SEABED
A = better surfaces on current shapes. B = A plus new shapes
- Coral: B. 8+ types (branching, table, brain, fan, soft), polyp texture,
  colour variation, light through thin edges, some dead or broken
- Sponges: B. Pores, uneven rims, more variety. No clay look
- Kelp and plants: A. Veins, torn and spotted leaves, gas floats, growth
  on old blades
- Rock: A. Less crumpled foil: clear layers, cracks and encrusting life
- Sand: A. Shells, rubble, tracks and burrows, softer ripples
- Add small life: urchins, starfish, anemones, sea cucumbers

STAGE 4: ANIMALS
- Small fish: B. All schools share one shape. Make 6 to 8 species with
  real markings, silver flash as they turn, clear fins, and suitable depths
- Sharks, dolphins, whales, seals, turtles, rays, mantas: A. Real skin
  detail, scars, countershading, wet-looking eyes with depth, soft fin
  edges. Fix proportions only where clearly wrong
- Octopus, squid, moray, crabs, cave fish: A. Skin texture, suckers,
  slight translucency
- Jellyfish: B. They're flat pictures facing the camera; make them 3D
- Deep creatures: A. Keep them dark and only half seen
- Keep all behaviour, sizes and collisions as they are

STAGE 5: WRECKS AND RUINS
B = new detailed visible model, as galleon.js does it, keeping the current
shape for collision where it still fits
- Submarine: B. Plating, welds, railings, torn edges, pipes and frames
  inside the hole
- Fighter: B. Panel lines, rivets, open cockpit, bent propeller, wing ribs
- Whale fall: B. Real skull, separate vertebrae and ribs, pitted bone,
  worms and scavengers
- Temple: B. Chipped edges, cracked blocks, worn carving, weathered face
- Anchor and cannons: A. Thick lumpy rust, half buried
- Vents: A. Mineral layers, tube worms, thicker dark smoke

STAGE 6: CAVES AND AIR CHAMBERS
- Rock walls: A. Fine relief, wet sheen, flowstone and mineral stains
- Stalactites and crystals: B. More shapes, clear crystal with depth
- Buried temple and chamber props: A. Wear, dust and chipped edges

STAGE 7: THE 30 RELICS: B
They share two shapes in one gold material. Make 10 to 12 objects matching
their pages in story.js (tin cup, kneeboard, brass tally, bone tag) in
real materials: tarnished silver, green bronze, chipped ceramic. Keep the
glint so they're easy to spot

STAGE 8: LAND AND SKY
- Hut and tower: B. The hut walls are plain boxes: real rubble stone,
  broken edges, rotten wood, sagging thatch
- Palms, bushes and grass: A. Leaf variety, dead fronds, better bark
- Beach: A. Wet sand line, foam, seaweed, driftwood and shells
- Clouds, sea and gulls: A. Small fixes only

RULES
- Keep it WebGPU, all generated by code, in a single index.html
- Don't change controls, map, story, relic positions or saved dives
- High quality can cost more. Medium, Low and phones must not get slower
- Fine detail only up close, simpler versions further away
- Resolution drops by itself when the GPU is busy, so estimate the GPU cost
  of each stage. I'll run the B benchmark before and after
- Watch loading time and memory too. Tell me if either grows noticeably

HOW TO WORK
- Do one stage at a time. Work through every item in the stage without
  waiting for my OK, unless something would break the game or you need a
  decision from me
- Finish, check and commit each item locally before starting the next, so
  any one change can be undone
- STOP at the end of every stage. Give me the new index.html, a short list
  of what changed and where to look, and the estimated GPU cost. Don't
  start the next stage until I say so
- Check for shader errors, and test swimming around anything that changed
- Test renders are very slow without a graphics card, so keep them few and
  small. I'll take the proper screenshots on my PC
- After each item, give me the new index.html to try and tell me where to
  look. Don't push to GitHub until I say so
