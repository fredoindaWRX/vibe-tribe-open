// Fetches the 2K and 4K ground textures (CC0, Poly Haven) at build time, so the deploy upload stays small.
// Runs as `npm run build`. Files are saved as JPG next to any local WebP copies; the browser tries WebP, then JPG,
// then falls back to the 1K set. Every file's MD5 is checked. Skips anything already present.
import { mkdir, writeFile, access, readdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'public', 'assets');
const TEX2K = ['anti_skid_tiles', 'forrest_ground_01', 'hexagonal_concrete_paving', 'leafy_grass', 'smooth_concrete_floor', 'white_oak_veneer', 'laminate_floor', 'herringbone_parquet', 'long_white_tiles', 'large_grey_tiles', 'hangar_concrete_floor', 'rubber_tiles', 'dashed_anti_skid_tiles', 'farm_furrows', 'farm_soil', 'sparse_grass', 'forest_floor', 'mud_forest', 'coast_sand_01', 'wood_chip_path', 'flower_scattered_dirt', 'forest_leaves_02'];
const TEX4K = ['farm_furrows', 'farm_soil', 'sparse_grass', 'forest_floor', 'mud_forest', 'coast_sand_01', 'wood_chip_path', 'flower_scattered_dirt', 'leafy_grass', 'forest_leaves_02'];
const MAPS = [['Diffuse', 'diff'], ['nor_gl', 'nor'], ['arm', 'arm']];
const UA = { 'User-Agent': 'vibe-tribe-asset-fetch/1.0' };
const exists = p => access(p).then(() => true, () => false);

async function one(id, res, folder) {
  const dir = path.join(ROOT, folder); await mkdir(dir, { recursive: true });
  const todo = [];
  for (const [, name] of MAPS) if (!(await exists(path.join(dir, `${id}_${name}.webp`))) && !(await exists(path.join(dir, `${id}_${name}.jpg`)))) todo.push(name);
  if (!todo.length) return;
  const files = await (await fetch('https://api.polyhaven.com/files/' + id, { headers: UA })).json();
  for (const [key, name] of MAPS) {
    if (!todo.includes(name)) continue;
    const e = files[key]?.[res]?.jpg; if (!e) { console.log('no', key, res, id); continue; }
    const buf = Buffer.from(await (await fetch(e.url, { headers: UA })).arrayBuffer());
    if (createHash('md5').update(buf).digest('hex') !== e.md5) throw new Error('md5 mismatch ' + e.url);
    await writeFile(path.join(dir, `${id}_${name}.jpg`), buf);
  }
  console.log(res, id);
}
const jobs = [...TEX2K.map(id => [id, '2k', 'tex2k']), ...TEX4K.map(id => [id, '4k', 'tex4k'])];
let failed = 0;
for (let i = 0; i < jobs.length; i += 6) await Promise.all(jobs.slice(i, i + 6).map(j => one(...j).catch(e => { failed++; console.warn('skip', j[0], j[1], e.message); })));
// a failed download is not fatal: the browser falls back to the 1K textures that ship with the app
console.log('hd textures done', failed ? `(${failed} skipped)` : '');
// tell the browser which HD files are really here, so it never asks for one that isn't (no 404s in the console)
const list = []; for (const f of ['tex2k', 'tex4k']) for (const n of await readdir(path.join(ROOT, f)).catch(() => [])) list.push(f + '/' + n);
await writeFile(path.join(ROOT, 'hd.json'), JSON.stringify(list));
console.log('hd.json', list.length, 'files');
