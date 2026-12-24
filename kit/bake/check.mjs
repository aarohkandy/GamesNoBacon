// bake.py --check: do the shipped maps still fit the set's meshes? Same id, count and shape test as apply.js.
//   node check.mjs <dump.json of today> <bake.json of the maps>
import { readFileSync } from 'node:fs';
const [now, was] = process.argv.slice(2).map(f => JSON.parse(readFileSync(f)).meshes);
const today = new Map(now.map(m => [m.id, m])), baked = new Map(was.map(m => [m.id, m]));
const gone = was.filter(m => !today.has(m.id)).map(m => m.id);
const changed = was.filter(m => today.has(m.id) && (today.get(m.id).count !== m.count || today.get(m.id).h !== m.h)).map(m => m.id);
const added = now.filter(m => !baked.has(m.id)).map(m => m.id);
if (gone.length + changed.length + added.length === 0) console.log(`maps fit: ${was.length} meshes`);
else {
  console.log(`STALE BAKE: ${gone.length} gone, ${changed.length} changed shape, ${added.length} never baked (of ${was.length}). Re-bake.`);
  for (const [k, list] of Object.entries({ gone, changed, added })) if (list.length) console.log(`  ${k}: ${list.slice(0, 20).join(', ')}`);
  process.exit(1);
}
