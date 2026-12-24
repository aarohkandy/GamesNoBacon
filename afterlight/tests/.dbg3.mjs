import {run} from './bodies-run.mjs';
import {stageFor} from '../src/story/stage.js';
const {faults, seen} = await run(n=>[3,4,5,6,7].includes(n.chapter));
for (const f of faults.filter(f=>f.kind!=='clasped')) { const s = seen.find(s=>s.picture.key===f.key);
  const people = f.who.split(/\+| in /); const beats = stageFor(s.picture.note>=0?{...s.picture.node, stage:s.picture.node.stage.slice(0,s.picture.note+1)}:s.picture.node);
  console.log(f.kind, f.key, f.who, people.map(w=>{const p=beats.flatMap(b=>b.people.map(p=>({...p,when:b.when}))).filter(p=>({voss:'ines',mum:'oda'}[p.who]??p.who)===w && (p.when==='open'||p.when==='choice'||p.when<=s.picture.line)).at(-1); return w+':'+(p?.do||'-')+' job='+s.doing[w].job}).join(' | '), f.miss??''); }
