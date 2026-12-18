// The festival greenhouse is a fictional east wing. Every landing, flight,
// bench and planter is shared between the walking controller and the renderer.
export const garden=[]
export const gardenPaths=[
  ['Lily house',100,-8],['West gate',76,-16],['South stairs',100,18],
  ['Orchid walk',112,-23],['Palm court',88,0],['Cedar grove',81,-59],
  ['Botany',78,40],['Nursery',123,36],['North stairs',100,-33],['Arboretum',128,-52]
].map(([name,x,z])=>({name,x,z}))
export const gates=[[-78,-61],[-51,-39],[-20.5,-14.5],[5,11],[41,53]]
export const canopyHeight=4.56
export const ends=[-38,22]
export const sideBays=[[-38,-18],[-14,6],[10,22]]
export const lawns=[[57,-59,18,33],[57,-12,18,15],[57,15,18,14],
  [62,33,26,18],[79,-70,38,21],[123,-76,12,52],[123,-20,12,49],[106,32,29,21]]
function add(kind,x,z,w,d,h,y=0,role='',tone=0){
  garden.push({kind,x,z,w,d,h,y,role,tone,step:role==='stair'})
}
let start=-82
for(const [a,b] of gates){
  add('grille',56,(start+a)/2,.21,a-start,1.16)
  start=b
}
add('grille',56,(start+56)/2,.21,56-start,1.16)
add('grille',138,-13,.21,138,1.16)
for(const z of [-82,56])add('grille',97,z,82,.21,1.16)
for(const s of [-1,1]){
  for(const [a,b] of sideBays)add('wall',100+s*18,(a+b)/2,.28,b-a,6.6)
  for(const z of ends)add('wall',100+s*10.5,z,15,.28,6.6)
  for(const z of [-16,8])add('arch',100+s*18,z,.3,4,3.4,3.2)
  for(const z of [-30,-22,-9,0,16])add('fern',100+s*14.6,z,4.9,6,.74)
  for(const z of [-27,-1,15])add('palm',100+s*7.61,z,5.62,6.7,.72)
  add('lily',100+s*7.63,-9,5.69,6,.62)
  for(const z of [-20,4])add('pier',100+s*1.72,z,.32,.33,4.47)
  for(const z of [-9.7,-6.3])add('pier',100+s*11.6,z,.32,.32,4.46)
}
for(const z of ends)add('arch',100,z,6,.3,12.8,3.2)
for(const sign of [-1,1]){
  for(let i=0;i<24;i++){
    const z=-8+sign*(26.6-(i+.5)*.4)
    add('flight',100,z,4,.4,.19*(i+1),0,'stair')
  }
  const front=-8+sign*17
  add('canopy',100,front-sign*7.5,4,15,.31,canopyHeight-.31,'deck')
  for(const s of [-1,1]){
    add('guard',100+s*1.94,front-sign*7.5,.11,15,1,canopyHeight)
    add('guard',100+s*7,-8+sign*1.94,10,.11,1,canopyHeight)
  }
  add('guard',100+sign*11.94,-8,.11,4,1,canopyHeight)
}
add('canopy',100,-8,24,4,.31,canopyHeight-.31,'deck')
for(const [x,z,w,d,h] of [[71,41,16,13,10],[121,42,19,16,8],[133,-49,9,20,11],[65,-32,14,9,8]]){
  add('hall',x,z,w,d,h,0,'',1)
}
for(const [x,z] of [[59,-56],[67,-44],[61,-40],[70,-54],[65,-9],[62,1],[68,17],[60,22],[72,26],[61,36],
  [84,38],[87,50],[109,49],[133,32],[125,26],[131,12],[126,2],[131,-6],[128,-25],[132,-33],[126,-51],
  [134,-63],[128,-72],[104,-55],[81,-66],[84,-57],[91,-65],[99,-68],[109,-64],[113,-57],[115,-68]]){
  add('pine',x,z,.65,.65,7)
}
for(const x of [78,121])for(const z of [-44,-27,-3,19,33])add('lamp',x,z,.22,.22,4.4)
for(const z of [-45,29])for(const x of [89,111])add('bench',x,z,.63,2.29,.9)
