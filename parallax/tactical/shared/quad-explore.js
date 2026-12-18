import { garden, gardenPaths } from './garden.js'
import * as quad from './quad.js'

// The reading room and lakeside rowing club open after the festival. A
// continuous waterside trail connects the lookout, lawns and boat slips.
const bounds={...quad.bounds,minZ:-140,maxX:138}
const boxes=quad.boxes.filter(b=>b.kind!=='library'&&!(b.kind==='rail'&&(b.z < -56||b.x>56)))
boxes.push(...garden)
const callouts=[...quad.callouts,...gardenPaths]
export const lake=[]
export const reading=[]
function add(parts,kind,x,z,w,d,h,y=0,tone=0) {
  const part={kind,x,z,w,d,h,y,tone}
  parts.push(part)
  boxes.push(part)
}
for(const s of [-1,1]){
  add(reading,'books',s*10.45,-9.28,18.1,.56,14.8)
  add(reading,'books',s*19.22,-15,.56,11,14.8)
  for(const x of [6.5,13.45]){
    add(reading,'desk',s*x,-15,4.9,2.18,1.15)
  }
}
add(reading,'books',0,-20.66,39,.68,14.8)
add(reading,'lintel',0,-9.28,2.8,.56,11.77,3.03)
add(reading,'roof',0,-15,39,12,2.5,14.8)

export const openings=[[-53,-31],[-12,12],[31,53]]
for(const [l,r] of [[-56,-53],[-31,-12],[12,31],[53,56]])add(lake,'fence',(l+r)/2,-56,r-l,.24,1.16)
for(const s of [-1,1]){
  if(s<0)add(lake,'fence',s*55.9,-69,.21,26,1.16)
  add(lake,'hall',s*27,-68,14,9,10.2,0,2)
  for(const x of [7,14,39,48])add(lake,'pine',s*x,-65,.75,.75,6.3)
  for(const x of [17,37,49])add(lake,'pine',s*x,-76,.67,.67,6.3)
  for(const x of [9,28,43])add(lake,'seat',s*x,-79.2,2.7,.6,1)
}
add(lake,'tower',-45,-70,5,5,26)
add(lake,'towerBase',-45,-70,7,7,1)
add(lake,'shed',5,-77,8,7,5.4)
add(lake,'shed',46,-87,12,10,5.4)
export const docks=[[-56,-82,56,-56],[-49,-100,-35,-82],[-6,-117,6,-82],
  [32,-100,54,-82],[-49,-106,54,-100],[-6,-139,6,-117],[-19,-140,19,-133]]
for (const [x0,z0,x1,z1] of [
  [-56,-82,-49,-82],[-35,-82,-6,-82],[6,-82,32,-82],[54,-82,56,-82],
  [-49,-106,-49,-82],[-35,-100,-35,-82],[32,-100,32,-82],[54,-106,54,-82],
  [-35,-100,-6,-100],[6,-100,32,-100],[-49,-106,-6,-106],[6,-106,54,-106],
  [-6,-100,-6,-82],[6,-100,6,-82],[-6,-133,-6,-106],[6,-133,6,-106],
  [-19,-133,-6,-133],[6,-133,19,-133],[-19,-140,-19,-133],[19,-140,19,-133],
  [-19,-140,19,-140]
])add(lake,'edge',(x0+x1)/2,(z0+z1)/2,x1-x0+.12,z1-z0+.12,2.47)
for(const [name,x,z] of [
  ['Reading room',0,-15],['Rowing club',27,-75],['Pines',-14,-68],['Campanile',-45,-70],
  ['Boat shed',42,-89],['Fisher’s pier',-40,-92],['Dock',0,-94],['Crews',20,-103],
  ['Lake Washington',0,-126],['Lookout',0,-137]
])callouts.push({name,x,z})
export const quadExplore={bounds,boxes,callouts}
