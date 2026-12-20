// A fictional spring festival on a compact lakeside campus. All playable
// courtyards, side passages, stairs, and elevations are authored for this game.
export const bounds = { minX:-56, maxX:56, minZ:-56, maxZ:56 }
export const sites = [
  {id:'A',x:-32,z:-7,r:4.8}, {id:'B',x:32,z:-7,r:4.8}
]
function start(z,sign,yaw) {
  return [[0,0],[-1.8,1.75],[1.8,1.75],[-3.75,3.5],[3.75,3.5]]
    .map(([x,depth])=>({x,z:z+sign*depth,yaw}))
}
export const spawns={a:start(38,1,0),b:start(-45,-1,Math.PI)}
export const callouts=[
  ['The Quad',0,36],['Cherry walk',0,18],['Red Square',0,-3],['Suzzallo',0,-12],
  ['Cloister',-23,-7],['Lawn',-11,26],['Reading terrace',-41,-6],
  ['West court',-32,-7],['Theatre',-46,27],['Gallery',-48,-27],
  ['Memorial gate',0,51],['North lawn',0,-46],['Drumheller',0,-32],
  ['Fountain steps',-17,-40],['Bell tower',-32,-38],['Pavilion',32,-7],
  ['Rainier walk',28,-37],['Observatory',46,-46],['Coffee cart',22,10],
  ['Arts court',40,28],['Garden',-36,12],['Lake walk',51,7]
].map(([name,x,z])=>({name,x,z}))

export const boxes=[]
function block(kind,x,z,w,d,h,tone=0,y=0) {
  boxes.push({kind,x,z,y,w,d,h,tone})
}
for(const s of [-1,1]) {
  block('rail',56.13*s,0,.26,112,1)
  block('rail',0,56.13*s,112,.26,1)
}
block('library',0,-15,39,12,17.3)
for(const s of [-1,1]){
  block('turret',s*18,-8.3,3,1.4,19.3)
  block('hall',s*30.5,-16.5,9,9,12,1)
  block('bridge',s*22.75,-16,6.5,6,8,0,4)
  block('hall',s*25,24,11,24,13,s+2)
  block('bridge',s*25,39.5,7,7,6,0,4.8)
  block('hall',s*28,48,18,10,11,1)
  block('hall',s*51,25,10,27,13,2)
  block('hall',s*48,-26,16,9,9,3)
  block('hall',s*21,-49,12,14,12,1)
  block('hall',s*34,-34,7,7,17,2)
  block('hall',s*10,53,10,6,9,1)
  block('stall',s*24,5,4,2.6,2.8,s+1)
  block('stall',s*40,28,3,5,2.9,1)
  block('stall',s*31,-23,5,2.8,2.75,1)
  block('stall',s*10,-27,4.4,2.6,2.8,0)
  block('plinth',s*13,-3,2.7,2.7,2.34,1)
  block('plinth',s*25,-6,2.7,2.7,1.7)
  block('plinth',s*32,-1,4.8,1.7,1.2)
  block('plinth',s*11,-41,4,2,1.4)
  block('plinth',s*40,-44,2,4,1.4)
  block('plinth',s*40,40,3,2,1.4)
  block('plinth',s*33,18,3.5,2,1.4)
  block('plinth',s*17,10,2,4,1.17)
  block('plinth',s*8,46,4,1.6,1.2)
  for(const z of [9,18,27,36]){
    block('cherry',s*5,z,.73,.73,2.56)
    block('cherry',s*14,z+1.7,.69,.69,2.42)
  }
  for(const [x,z] of [[12,44],[37,5],[44,18],[30,-44],[48,-37],[20,-28],[50,46]])
    block('cherry',s*x,z,.68,.68,2.42,1)
  for(const z of [13,23,32])block('bench',s*3.4,z,.67,2.2,.9)
  for(const z of [8,26,39])block('lamp',s*2.64,z,.23,.23,4.4)
}
block('bridge',0,53,10,3,2.1,0,6)
block('hall',-51,-3,10,18,10,3)
block('hall',47,-5,15,17,14,3)
block('stall',45,5,5,3,2.86)
block('basin',0,-33,11,11,.76)
block('plinth',-4,-50,2,2,2.3,1)
block('plinth',4,-50,2,2,2.3,1)
export const nav=[
  [0,38],[0,6],[0,-4],[-22.75,-7],[-22.75,-24],[22.75,-7],[22.75,-24],
  [-42,10],[-42,-20],[39,1],[39,10],[36,-10],[23,-32],[-22,-32],
  [-42,24],[40,20],[32,39],[-32,39],[10,-33],[-10,-33],[0,-45]
].map(([x,z])=>({x,z}))
