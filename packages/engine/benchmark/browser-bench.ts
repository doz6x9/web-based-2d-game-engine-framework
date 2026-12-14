import { Grid, CellType } from '../src/core/Grid';
import { Vector } from '../src/core/Vector';
import { AStarPathfinder } from '../src/algorithms/AStar';
import { FieldOfView } from '../src/algorithms/FieldOfView';
import { FloodFill } from '../src/algorithms/FloodFill';
import { FogOfWar } from '../src/algorithms/FogOfWar';
import { LightingSystem } from '../src/systems/LightingSystem';
let seed = 42; const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32);
function makeMap(n: number): Grid { seed = 42; const g = new Grid(n, n);
  const types = [CellType.GRASS, CellType.GRASS, CellType.PATH, CellType.SWAMP, CellType.SAND];
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const r = rnd(); g.setCellType(x, y, r < 0.18 ? CellType.CAVE_WALL : types[Math.floor(rnd() * types.length)]); }
  g.setCellType(0, 0, CellType.GRASS); g.setCellType(n - 1, n - 1, CellType.GRASS); return g; }
const ms = (f: () => void, reps = 1) => { const t = performance.now(); for (let i = 0; i < reps; i++) f(); return (performance.now() - t) / reps; };
export function run(sizes: number[]) { const out: any[] = [];
  for (const n of sizes) { const g = makeMap(n); const fov = new FieldOfView(g); const fog = new FogOfWar(n, n, fov); const pf = new AStarPathfinder(g);
    const reps = n <= 100 ? 10 : 2; const tLong = ms(() => pf.findPath(new Vector(0, 0), new Vector(n - 1, n - 1)), reps);
    const c = Math.floor(n / 2); g.setCellType(c, c, CellType.GRASS); const gx = Math.min(n-1,c+20), gy = Math.min(n-1,c+10); g.setCellType(gx, gy, CellType.GRASS);
    const tShort = ms(() => pf.findPath(new Vector(c, c), new Vector(gx, gy)), 10);
    const src = new Vector(c, c);
    const tRay = ms(() => fov.calculateFOV(src, 8, 'raycast'), 50), tShadow = ms(() => fov.calculateFOV(src, 8, 'shadowcast'), 50);
    const light: Record<number, number> = {};
    for (const k of [1, 10, 20, 50]) { const ls = new LightingSystem(fov);
      for (let i = 0; i < k; i++) { const p = new Vector(Math.floor(rnd() * n), Math.floor(rnd() * n)); g.setCellType(p.x, p.y, CellType.GRASS); ls.addLight({ id: 'l' + i, position: p, radius: 6 }); }
      light[k] = ms(() => { ls.markDirty(); ls.update(fog); }, 5); }
    const ff = new FloodFill(g); const tFill = ms(() => ff.fillRoom(new Vector(0, 0), 400), 20);
    out.push({ n, tLong, tShort, tRay, tShadow, light, tFill }); }
  return out; }
