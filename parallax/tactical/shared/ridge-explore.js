import { corners, eastLimit, lanternGates, lanternWalk } from './lantern-walk.js'
import * as ridge from './ridge.js'
import { block, cutRail, perimeter } from './walkway.js'

const quay=ridge.boxes.find(b=>b.kind==='curb'&&b.x<ridge.bounds.minX)
export const boardwalk=cutRail(quay,false,[[5.4,10.5],[18.75,24]])
export const wharf=[
  {l:-75,t:5.4,r:-36,b:10.5},
  {l:-75,t:18.75,r:-36,b:24},
  {l:-75,t:10.5,r:-54,b:18.75},
  {l:-87,t:5.4,r:-75,b:24},
  {l:-85,t:24,r:-67,b:33.5},
  {l:-74,t:-8,r:-66,b:5.4},
  {l:-81,t:-17,r:-66,b:-8}
]
export const northDeck=5.1
export const wharfEdge=perimeter(wharf,(line,horizontal)=>!horizontal&&line===-36)
const part=(role,l,t,r,b,h,y=0)=>block(role,l,t,r,b,h,y)
export const lookout=[
  part('deck',-81,-17,-66,-8,northDeck),
  part('balustrade',-81,-17,-80.8,-8,1.2,northDeck),
  part('balustrade',-81,-17,-66,-16.8,1.2,northDeck),
  part('balustrade',-66.2,-17,-66,-8,1.2,northDeck),
  part('balustrade',-81,-8.2,-72,-8,1.2,northDeck),
  part('balustrade',-68,-8.2,-66,-8,1.2,northDeck)
]
for(let i=0;i<30;i++){
  const lo=4-(i+1)*.4,hi=4-i*.4,h=northDeck*(i+1)/30
  lookout.push(part('stair',-72,lo,-68,hi,h))
  for(const x of [-72.17,-68])lookout.push(part('stepRail',x,lo,x+.17,hi,1.19+h))
}

export const wharfShops=[
  part('ticket',-63,11.4,-55.1,16.58,3.53),
  part('grill',-83.7,11.1,-77.2,16.3,3.81),
  part('lantern',-73.5,25.16,-68.7,30.93,3.37),
  part('shed',-51,5.61,-46.3,7.28,2.47),
  part('baggage',-44.6,22.65,-41.4,23.75,1.22),
  part('baggage',-50.4,19.1,-47.63,20.27,1.18),
  part('baggage',-71.8,-14.7,-68.23,-13.55,1.26,northDeck),
  part('baggage',-83.7,20.5,-82,22.2,1.35),
  part('bench',-80,6.12,-76.3,6.95,1.07),
  part('bench',-80,30,-76.3,30.72,1.07),
  part('bench',-77.7,-10.18,-74.1,-9.5,1.07,northDeck),
  part('bench',-60.62,20.66,-56.92,21.47,1.07)
]

export const ridgeExplore={
  bounds:{...ridge.bounds,minX:-87,maxX:eastLimit},
  boxes:[...ridge.boxes.filter(b=>b!==quay&&b!==lanternGates.rail),...boardwalk.sections,...wharfEdge,...lookout,...wharfShops,...lanternWalk],
  callouts:[...ridge.callouts,...corners,
    {name:'Ticket office',x:-57,z:18},{name:'Boat landing',x:-46,z:8},
    {name:'Fisherman’s pier',x:-44,z:21},{name:'Pier 57',x:-81,z:28},
    {name:'Carousel',x:-76,z:16},{name:'North lookout',x:-75,z:-11},
    {name:'Bainbridge gate',x:-80,z:7},{name:'Timber steps',x:-70,z:2}]
}
