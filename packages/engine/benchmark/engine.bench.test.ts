import { it } from 'vitest';
import { Grid, CellType } from '../src/core/Grid';
import { Vector } from '../src/core/Vector';
import { AStarPathfinder } from '../src/algorithms/AStar';
import { FieldOfView } from '../src/algorithms/FieldOfView';
import { FloodFill } from '../src/algorithms/FloodFill';
import { FogOfWar } from '../src/algorithms/FogOfWar';
import { LightingSystem } from '../src/systems/LightingSystem';

let seed = 42; const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32);
function makeMap(n: number): Grid {
  seed = 42; const g = new Grid(n, n);
  const types = [CellType.GRASS, CellType.GRASS, CellType.PATH, CellType.SWAMP, CellType.SAND];
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const r = rnd();
    g.setCellType(x, y, r < 0.18 ? CellType.CAVE_WALL : types[Math.floor(rnd() * types.length)]);
  }
  g.setCellType(0, 0, CellType.GRASS); g.setCellType(n - 1, n - 1, CellType.GRASS);
  return g;
}
const ms = (f: () => void, reps = 1) => { const t = performance.now(); for (let i = 0; i < reps; i++) f(); return (performance.now() - t) / reps; };
import { appendFileSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
// Results go to the console and to bench-out.txt in the OS temp folder.
const outFile = join(tmpdir(), 'bench-out.txt');
const log = (s: string) => { console.log(s); appendFileSync(outFile, s + '\n'); };
// BENCH_SIZES=50,100 limits the map sizes (the 1000x1000 run takes a minute or more).
const sizes = (process.env.BENCH_SIZES ?? '50,100,200,500,1000').split(',').map(Number);

it('bench', () => {
  for (const n of sizes) {
    const m0 = process.memoryUsage().heapUsed;
    let g!: Grid; const tGrid = ms(() => { g = makeMap(n); });
    const fov = new FieldOfView(g);
    let fog!: FogOfWar; const tFog = ms(() => { fog = new FogOfWar(n, n, fov); });
    const mem = (process.memoryUsage().heapUsed - m0) / 1e6;
    const pf = new AStarPathfinder(g);
    let len = 0;
    const reps = n <= 100 ? 10 : n <= 200 ? 3 : 1;
    const tLong = ms(() => { len = pf.findPath(new Vector(0, 0), new Vector(n - 1, n - 1)).length; }, reps);
    // typical game path: 30 cells away
    const c = Math.floor(n / 2); const gx = Math.min(n - 1, c + 20), gy = Math.min(n - 1, c + 10); g.setCellType(gx, gy, CellType.GRASS);
    g.setCellType(c, c, CellType.GRASS);
    const tShort = ms(() => pf.findPath(new Vector(c, c), new Vector(gx, gy)), 20);
    const src = new Vector(c, c);
    const tRay8 = ms(() => fov.calculateFOV(src, 8, 'raycast'), 50);
    const tShadow8 = ms(() => fov.calculateFOV(src, 8, 'shadowcast'), 50);
    const tRay15 = ms(() => fov.calculateFOV(src, 15, 'raycast'), 20);
    const tShadow15 = ms(() => fov.calculateFOV(src, 15, 'shadowcast'), 20);
    const lightRes: string[] = [];
    for (const k of [1, 10, 20, 50, 100]) {
      const ls = new LightingSystem(fov);
      for (let i = 0; i < k; i++) { const p = new Vector(Math.floor(rnd() * n), Math.floor(rnd() * n)); g.setCellType(p.x, p.y, CellType.GRASS); ls.addLight({ id: 'l' + i, position: p, radius: 6 }); }
      const t = ms(() => { ls.markDirty(); ls.update(fog); }, 5);
      const tIdle = ms(() => { ls.update(fog); }, 200);
      lightRes.push(`${k}:${t.toFixed(2)}ms(idle ${(tIdle * 1000).toFixed(1)}µs)`);
    }
    const ff = new FloodFill(g);
    const tFill400 = ms(() => ff.fillRoom(new Vector(0, 0), 400), 20);
    const tFillAll = ms(() => ff.fillRoom(new Vector(0, 0)), 1);
    log(`MAP ${n}x${n} (${n * n} cells): grid ${tGrid.toFixed(1)}ms, fog init ${tFog.toFixed(1)}ms, heap +${mem.toFixed(0)}MB`);
    log(`  A* corner-to-corner ${tLong.toFixed(2)}ms (path ${len}), A* short (~30 cells) ${tShort.toFixed(3)}ms`);
    log(`  FOV r8 ray ${tRay8.toFixed(3)} / shadow ${tShadow8.toFixed(3)} ms; r15 ray ${tRay15.toFixed(3)} / shadow ${tShadow15.toFixed(3)} ms`);
    log(`  Lighting full recompute (r6): ${lightRes.join(', ')}`);
    log(`  Flood fill: 400-cell limit ${tFill400.toFixed(3)}ms, unlimited ${tFillAll.toFixed(1)}ms`);
  }
}, 600000);
