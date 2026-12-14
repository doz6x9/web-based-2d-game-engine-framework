import { GameEngine, Vector, TileRegistry } from '../../src/index';
const W = 1280, H = 720;
const engine = new GameEngine({ fitMapToView: false });
const status = (s: string) => (document.getElementById('status')!.textContent = s);
document.getElementById('ua')!.textContent = navigator.userAgent;
let seed = 1; const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32);
function mapJSON(n: number) { seed = 7;
  const T = [0, 0, 4, 3, 10, 11, 7, 5, 8, 9]; const terrain: number[][] = [], land: number[][] = [];
  for (let y = 0; y < n; y++) { const r: number[] = [], l: number[] = [];
    for (let x = 0; x < n; x++) { r.push(rnd() < 0.08 ? 1 : T[Math.floor(rnd() * T.length)]); l.push(rnd() < 0.1 ? 20 + Math.floor(rnd() * 9) : 0); }
    terrain.push(r); land.push(l); }
  return { name: 'stress', width: n, height: n, layers: [{ name: 'terrain', data: terrain }, { name: 'landmarks', data: land }], objects: [] } as any; }
const LANDMARK: Record<number, string> = { 20: 'flowers', 21: 'grass_tuft', 22: 'rock', 23: 'mushroom', 24: 'bones', 25: 'crack', 26: 'rubble', 27: 'banner', 28: 'ice_crystal' };
for (const [id, s] of Object.entries(LANDMARK)) TileRegistry.registerTile(Number(id), { cost: 1, walkable: true, sprite: s, name: s, color: 0x888888 });
const q = new URLSearchParams(location.search);
const R: any = engine.renderer; let fogMs = 0;
if (q.has('culledfog')) {
  // Experiment only: draw fog for the cells in view, rebuild when fog or the view cell changes.
  R.renderFogOfWar = function (fog: any, mw: number, mh: number) {
    const c = this.camera, pos = c.getPosition();
    const x0 = Math.max(0, Math.floor(pos.x) - 1), y0 = Math.max(0, Math.floor(pos.y) - 1);
    const x1 = Math.min(mw, Math.ceil(pos.x + c.getViewWidthInTiles()) + 2), y1 = Math.min(mh, Math.ceil(pos.y + c.getViewHeightInTiles()) + 2);
    const key = `${fog.version}:${x0},${y0},${x1},${y1}`; if (fog === this.lastFog && key === this.lastFogKey) return;
    this.lastFog = fog; this.lastFogKey = key; this.fogGraphics.clear(); const st = this.fogStyle, t = this.tileSize;
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { const f = fog.getFogState(x, y);
      if (f === 0) { this.fogGraphics.rect(x * t, y * t, t, t).fill({ color: st.unknownColor, alpha: 1 }); if (st.unknownGridColor !== null) this.fogGraphics.rect(x * t + 0.5, y * t + 0.5, t - 1, t - 1).stroke({ color: st.unknownGridColor, width: 1, alpha: 1 }); }
      else if (f === 1) this.fogGraphics.rect(x * t, y * t, t, t).fill({ color: st.exploredColor, alpha: st.exploredAlpha }); } };
}
const origFog = R.renderFogOfWar.bind(R); R.renderFogOfWar = (...a: any[]) => { const t = performance.now(); origFog(...a); fogMs += performance.now() - t; };
const origLight = engine.lighting.update.bind(engine.lighting); let lightMs = 0; (engine.lighting as any).update = (f: any) => { const t = performance.now(); const r = origLight(f); lightMs += performance.now() - t; return r; };
const results: any[] = []; (window as any).__results = results;
let cam = new Vector(5, 5), tStart = 0, work = 0, frames = 0;
let mover: ((dt: number) => void) | null = null;
engine.on('update', (dt: number) => { tStart = performance.now(); mover?.(dt); });
engine.on('beforeRender', () => engine.renderer.getCamera().centerOn(cam));
engine.on('afterRender', () => { work += performance.now() - tStart; frames++; });
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
function sceneStats() { let tiles = 0; const wc: any = (engine.renderer as any).worldContainer; for (const c of wc.children) if (c.children) for (const s of c.children) if (s.visible && s.texture) tiles++; return tiles; }
async function measure(name: string, secs = 4) {
  await sleep(700); const iv: number[] = []; let last = performance.now();
  const tick = () => { const now = performance.now(); iv.push(now - last); last = now; };
  const app = engine.renderer.getApp(); app.ticker.add(tick); const w0 = work, f0 = frames, fm0 = fogMs, lm0 = lightMs;
  await sleep(secs * 1000); app.ticker.remove(tick); iv.shift();
  const total = iv.reduce((a, b) => a + b, 0); const s = [...iv].sort((a, b) => a - b);
  const r = { name, fps: +(iv.length / (total / 1000)).toFixed(1), avg: +(total / iv.length).toFixed(2), p95: +s[Math.floor(s.length * 0.95)].toFixed(2), worst: +s[s.length - 1].toFixed(1), cpu: +((work - w0) / Math.max(1, frames - f0)).toFixed(2), sprites: sceneStats(), fog: +((fogMs - fm0) / Math.max(1, frames - f0)).toFixed(2), light: +((lightMs - lm0) / Math.max(1, frames - f0)).toFixed(2) };
  const tr = document.createElement('tr'); tr.innerHTML = `<td>${r.name}</td><td>${r.fps}</td><td>${r.avg}</td><td>${r.p95}</td><td>${r.worst}</td><td>${r.cpu}</td><td>${r.sprites}</td><td>${r.light}</td><td>${r.fog}</td>`; document.querySelector('#t tbody')!.appendChild(tr);
  results.push(r); console.log('RESULT', JSON.stringify(r)); return r; }
function clearScene() { for (const e of engine.getAllEntities()) engine.removeEntity(e.id); engine.lighting.clear(); mover = null; }
function load(n: number, zoom = 1) { clearScene(); engine.renderer.clearMapCache(); engine.loadMapData(mapJSON(n)); engine.renderer.getCamera().zoom = zoom; }
function pan(n: number, speed = 0.6) { let a = 0; return (dt: number) => { a += dt / 1000; const r = Math.max(0, n / 2 - 22); cam = new Vector(n / 2 + Math.cos(a * speed) * r, n / 2 + Math.sin(a * speed) * Math.max(0, n / 2 - 13)); }; }
async function run() {
  const only = new URLSearchParams(location.search).get('only') || 'ABCDE';
  if (only.includes('A')) for (const n of [50, 100, 200, 500, 1000]) { status(`A ${n}`); load(n); const p = pan(n); mover = p;
    await measure(`A · ${n}×${n} map, 2 layers, camera panning, no light`); }
  if (only.includes('B')) for (const n of [50, 100, 200, 500, 1000]) { status(`B ${n}`); load(n); const p = pan(n); const light = new Vector(5, 5); engine.lighting.addLight({ id: 'p', position: light, radius: 8 });
    mover = (dt) => { p(dt); light.x = Math.round(cam.x); light.y = Math.round(cam.y); };
    await measure(`B · ${n}×${n} map, panning + 1 moving light (fog changes)`); }
  if (only.includes('C')) for (const z of [1, 0.5, 0.25]) { status(`C ${z}`); load(200, z); mover = pan(200); await measure(`C · 200×200 map at zoom ${z} (more tiles on screen)`); }
  if (only.includes('D')) { load(100); for (const k of [100, 1000, 2000, 5000, 10000]) { status(`D ${k}`); clearScene(); seed = 3;
    for (let i = 0; i < k; i++) { const vx = rnd() - 0.5, vy = rnd() - 0.5; engine.addEntity({ id: 'g' + i, position: new Vector(rnd() * 99, rnd() * 99), spriteName: i % 2 ? 'goblin' : 'hero', isActive: true, update(this: any, dt: number) { this.position.x = (this.position.x + vx * dt / 100 + 100) % 100; this.position.y = (this.position.y + vy * dt / 100 + 100) % 100; } } as any); }
    mover = pan(100, 0.4); await measure(`D · ${k} moving sprites on 100×100 map`); } }
  if (only.includes('E')) { load(100); for (const k of [1, 10, 20, 50]) { status(`E ${k}`); clearScene(); seed = 5; const ls: Vector[] = [];
    for (let i = 0; i < k; i++) { const p = new Vector(50, 50); ls.push(p); engine.lighting.addLight({ id: 'l' + i, position: p, radius: 6 }); }
    let a = 0; mover = (dt) => { a += dt / 1000; cam = new Vector(50, 50); ls.forEach((p, i) => { p.x = Math.round(50 + Math.cos(a * 2 + i) * 18); p.y = Math.round(50 + Math.sin(a * 2.6 + i) * 10); }); };
    await measure(`E · ${k} lights moving every frame, 100×100 map`); } }
  clearScene(); status('done'); (window as any).__done = true; }
const cf = document.getElementById('cf') as HTMLInputElement; cf.checked = q.has('culledfog');
cf.onchange = () => { location.search = cf.checked ? '?culledfog' : ''; };
document.getElementById('run')!.onclick = () => run();
document.getElementById('copy')!.onclick = () => { const head = navigator.userAgent + (cf.checked ? ' [culled fog]' : ' [engine as is]'); const txt = head + '\n' + results.map((r) => `${r.name}\t${r.fps} fps\tavg ${r.avg}\tp95 ${r.p95}\tcpu ${r.cpu}\tlight ${r.light}\tfog ${r.fog}`).join('\n'); navigator.clipboard.writeText(txt).then(() => status('copied')); };
engine.initWithOptions({ canvas: document.getElementById('game') as HTMLCanvasElement, width: W, height: H, assets: [{ id: 'atlas', path: './atlas/sprites.json', type: 'spritesheet' }] } as any)
  .then(() => { engine.startGameLoop(); (document.getElementById('gl')!).textContent = 'Renderer: ' + ((engine.renderer.getApp().renderer as any).name ?? (engine.renderer.getApp().renderer.type === 1 ? 'webgl' : 'webgpu/other')); status('ready'); if (location.search.includes('auto')) run(); });
