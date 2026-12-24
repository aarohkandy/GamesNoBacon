import {run} from './bodies-run.mjs';
const {seen, faults} = await run(n=>n.chapter>=3);
for (const s of seen.filter(s=>s.picture.key.startsWith('spire-impostor:2'))) { console.log(JSON.stringify(s.doing)); for (const x of s.samples??[]) { const m=x.mara; console.log(m.left.miss.toFixed(2), m.left.on, m.right.miss.toFixed(2), m.right.on, m.left.at.map(v=>v.toFixed(2)).join(), m.right.at.map(v=>v.toFixed(2)).join()); } }
console.log(faults.filter(f=>f.kind==='short'));
