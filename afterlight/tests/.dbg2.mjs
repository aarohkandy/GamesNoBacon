import {pictures, act} from './bodies-run.mjs';
const p = pictures().find(p=>p.key==='returns:1 shot 0');
globalThis.DBG=1; let n=0; const log=console.log; console.log=(...a)=>{ if(a[0]!=='w'||n++%40===0) log(...a)}; await act(p);
