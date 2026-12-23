import { groundAt } from '../client/rainstreet-maps.js'
import { surfaceAt } from '../client/footing.js'
let p=0,n=0
for (let x=-6.4;x<6.4;x+=.1) for (let z=-32;z<32;z+=.1) { n++; if(groundAt(x,z)>.502 && groundAt(x,z,1)<.5) p++ }
console.log('road under water %', (100*p/n).toFixed(1))
for (const [x,z] of [[2,5],[2,8]]) console.log(x,z,groundAt(x,z).toFixed(3), surfaceAt('storm',x,z))
