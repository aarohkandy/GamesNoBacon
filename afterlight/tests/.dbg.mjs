import {pictures, act} from './bodies-run.mjs';
for (const key of process.argv.slice(2)) {
const p = pictures().find(p=>p.key===key);
const {doing, samples} = await act(p);
console.log(key, JSON.stringify(doing));
for (const who of Object.keys(doing)) for (const s of samples.filter((_,i)=>i%(+process.env.STEP||3)===0)) console.log(who, 'pelvis', s[who].pelvis.map(x=>x.toFixed(3)).join(','), 'L', s[who].left.at.map(x=>x.toFixed(2)).join(','), s[who].left.on?'on':'', s[who].left.miss.toFixed(2), 'R', s[who].right.at.map(x=>x.toFixed(2)).join(','), s[who].right.on?'on':'', s[who].right.miss.toFixed(2));
}
