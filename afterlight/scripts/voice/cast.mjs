// Adds engine (owner's casting), render priority and Maya1 tags to the list from build-full.mjs. usage: node cast.mjs full.json
import { readFileSync, writeFileSync } from 'node:fs';
import { nodes } from '../../src/story/index.js';
// Owner heard Mara, Teo, Sil, Ines, Oda. The rest: Maya1 where feeling shows, Qwen3 where the person holds it in.
const MAYA = new Set(['Mara', 'Teo', 'Sil', 'Fishwife', 'Porter', 'Bride', 'Nurse', 'Old man', 'Aboard the debt ship']);
// Mum's last words on the lantern are the one Maya1 line that is not a Maya1 speaker's.
const LAST_WORDS = 'Teo. Mara. Wake up.';
const MAIN = new Set(['Mara', 'Teo', 'Sil', 'Voss', 'Mum']);
const tags = new Map(readFileSync(new URL('maya-tags.txt', import.meta.url), 'utf8').split('\n').filter(l => /^\d/.test(l))
  .map(l => { const [n, tag, where] = l.split('|'); return [+n, [tag, where.trim()]]; }));
const rows = JSON.parse(readFileSync(process.argv[2], 'utf8'));
const scenes = new Map(nodes.map(s => [s.id, s]));
const uses = new Map(); // id -> scenes that speak it
for (const s of nodes) for (const r of rows) {
  if (s.lines.some(([who, text]) => who === r.speaker && (typeof text === 'string' ? text === r.text : String(text).includes(r.text)))) {
    (uses.get(r.id) ?? uses.set(r.id, []).get(r.id)).push(s.id);
  }
}
for (const r of rows) {
  r.engine = r.text === LAST_WORDS || MAYA.has(r.speaker) ? 'maya1' : 'qwen3';
  const at = (uses.get(r.id) ?? []).map(id => scenes.get(id));
  // Render order: the tape, the first chapter, the endings, the rest. Minor roles come last: they are the ones that may be missed.
  r.priority = r.text === LAST_WORDS ? 0 : r.night ? 1 : at.some(s => s.chapter === 1) ? 1 : !MAIN.has(r.speaker) ? 5
    : at.some(s => s.ending) ? 2 : at.some(s => s.chapter <= 4) ? 3 : 4;
  r.tag = tags.get(r.n) ?? null;
}
writeFileSync(process.argv[2], JSON.stringify(rows));
const count = k => Object.entries(rows.reduce((a, r) => (a[r[k]] = (a[r[k]] || 0) + 1, a), {}));
console.log(count('engine'), count('priority'));
