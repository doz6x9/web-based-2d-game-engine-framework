# Engine stress test and benchmark

Run on 13 December 2026, on a 4-core cloud machine with no GPU. Each algorithm was timed in Node (V8, via Vitest) and in headless Chromium 158; the two agree within normal noise. The test maps are random: 18% walls, with grass, road (0.5), sand and swamp (3). Rendering has its own section at the end. Firefox and Safari could not be tested either: only Chromium is installed in this environment.

## Results (milliseconds)

| Map | A* across the map | A* short (~30 cells) | FOV r8 raycast / shadowcast | Lighting recompute 10 / 20 / 50 lights (r6) | Flood fill (400 limit) |
|---|---|---|---|---|---|
| 50×50 | 5–6 | 0.7 | 0.7–0.9 / 0.2–0.35 | 4–5 / 9 / 21 | 0.3–0.4 |
| 100×100 | 15–19 | 1.0 | 0.6 / 0.1 | 5–6 / 9 / 23–24 | 0.25 |
| 200×200 | 120–144 | 4.7–4.8 | 0.6–0.9 / 0.13–0.18 | 5 / 9–10 / 22–26 | 0.3–0.4 |
| 500×500 | 1,850–2,140 | 57–59 | 0.6–0.8 / 0.16–0.2 | 6–7 / 11–14 / 28–34 | 0.24–0.32 |
| 1000×1000 (Node only) | ~16,500 | ~480 | 0.9 / 0.16 | 9 / 16 / 37 | 0.5 |

Other numbers:
- When no light changes, a lighting update is only a signature check, which costs microseconds.
- Flood fill without a limit on a 1000×1000 open map takes about 3 seconds, which is why the 400-cell limit exists.
- Setting up a 1000×1000 map takes about 1.3–1.6 s for the grid and 0.7 s for the fog, with roughly 240 MB of heap.

## What it means

- **Up to about 100×100 cells:** comfortable. Everything fits in a 60 FPS frame (16.7 ms), except a full cross-map A* search (15–19 ms), and that runs once per click.
- **200×200:** usable. Short paths take about 5 ms, but a path across the whole map takes 120–140 ms, which shows as a small hitch.
- **500×500 and above:** A* becomes the bottleneck, at seconds per long path.
- **Lights:** about 0.45 ms each per recompute, so about 20 lights can all move every frame at 60 FPS.
- **The demo maps:** 30×30 and 48×30, far inside every limit.

## Next optimisations (not done)

1. A binary heap for the A* open list. It is a linear scan today, so the worst case is O(n²).
2. Cache the cheapest tile cost instead of rescanning the grid on every search.
3. Use shadowcasting for lights. It was 3–5× faster than the default raycasting in this test.
4. Use numeric cell keys instead of "x,y" strings in the sets and maps.

## Rendering stress test (PixiJS 8 renderer, real engine code)

Page: `render-stress/` (run `npm run bench:render` in `packages/engine` and open the printed address in each browser).
Run here: headless Chromium 158, **software WebGL (SwiftShader, no GPU)**, canvas 1280×720, zoom 1 (~40×23 cells on screen).
In this sandbox even an empty scene tops out near 48–52 fps, so read the numbers as relative. A laptop GPU will be faster.
Map = 2 layers (terrain + landmarks), drawn bottom-up, camera panning every frame.

| Scenario | FPS | Engine CPU / frame | Of which fog |
|---|---|---|---|
| 50² … 200² map, no light | 48 → 42 | 0.2 ms | 0 |
| 500² map, no light | 22 | 0.2 ms | 0 (GPU draws the whole-map fog) |
| 1000² map, no light | 8.5 | 0.2 ms | 0 (GPU) |
| 100² map, 1 moving light | 29 | 6.9 ms | 5.9 ms |
| 200² map, 1 moving light | 10 | 34 ms | 31 ms |
| 500² map, 1 moving light | 1.7 | 244 ms | 193 ms |
| 1000² map, 1 moving light | 0.4 | 1.2 s | 1.2 s |
| 200² at zoom 0.5 / 0.25 (4,300 / 16,500 tile sprites) | 33 / 24 | 0.8 / 2.4 ms | – |
| 100 → 10,000 moving entity sprites (100² map) | 46 → 40 | 0.24 → 0.94 ms | – |
| 1 / 10 / 20 / 50 lights moving every frame (100²) | 34 / 31 / 26 / 19 | 3.6 / 10 / 13 / 31 ms | ~6 ms |

**What holds up:** tile drawing is viewport-culled and reuses pooled sprites, so tiles drawn stay ~1,200 per frame and CPU stays ~0.2 ms from a 50² to a 1000² map. Entity culling keeps 10,000 moving sprites under 1 ms of engine time.

**Bottleneck found:** Fog of War is the one layer that is not culled. `renderFogOfWar` rebuilds one rectangle (plus a grid stroke) for **every map cell** whenever fog changes, which is every time a light moves, and the GPU then draws the whole-map fog every frame.

**Fix tried (experiment in the test page only, not in the engine):** draw fog only for the cells in view. Result:

| Scenario | As is | Culled fog |
|---|---|---|
| 1000² map, no light | 8.5 fps | 49 fps |
| 200² map, 1 moving light | 10 fps (31 ms fog) | 47 fps (0.7 ms fog) |
| 1000² map, 1 moving light | 0.4 fps (1.2 s fog) | 44 fps (1.0 ms fog) |
| 50 lights moving (100²) | 19 fps | 27 fps (now lighting is the cost: 22 ms) |

After that, the next limit is many lights moving at once (raycast FOV per light). Shadowcasting is about 3× faster per light (see the Node benchmark above).


![Rendering stress test page after a run](render-stress-screenshot.png)
