import { boxes } from './cape.js'
import { block, cutRail } from './walkway.js'

// Port access starts at the western end of the arrival road. Thirty-four
// shallow treads clear the top of the habitation spine by more than a metre.
export const port=cutRail(boxes.find(b=>b.kind==='wall'&&b.x< -36),false,[[26.28,29.82]])
export const height=6.46, tread=.33, stairCount=34, arrival=26.28
export const landing=arrival-tread*stairCount
export const center=-83.5
export const stairway=[]
for(let j=0;j<stairCount;j++) {
  const z=arrival-j*tread
  stairway.push(block('stair',-46,z-tread,-40,z,height*(j+1)/stairCount))
}

const mount=(role,l,t,r,b,h=1.14)=>block(role,l,t,r,b,h,height)
export const upper=[
  mount('deck',-99,-19,-68,20,.415),
  mount('deck',-68,11.64,-40,landing,.415)
].map(b=>({...b,y:height-b.h}))
const wall=(l,t,r,b,h=5.84)=>mount('partition',l,t,r,b,h)
export const partitions=[
  // Oxygen bay, deck lounge, mess and chart room share a sunlit central stair.
  wall(-99,19.52,-68,20),
  wall(-99,-19,-98.52,19.52),
  wall(-68.48,-19,-68,11.64),
  wall(-68.48,landing,-68,19.52),
  wall(-99,-19,-68,-18.52,8.35),
  wall(-98.52,-4.92,-86.31,-4.44),
  wall(-80.69,-4.92,-68.48,-4.44),
  wall(-90.82,-4.44,-90.47,1.57),
  wall(-90.82,4.72,-90.47,11.34),
  wall(-90.82,14.82,-90.47,19.52),
  wall(-98.52,9.13,-90.82,9.47),
  wall(-76.53,-4.44,-76.18,1.57),
  wall(-76.53,4.72,-76.18,11.34),
  wall(-76.53,14.82,-76.18,19.52),
  wall(-76.18,9.13,-68.48,9.47)
]
export const fittings=[
  // Self-contained sleeping berths and drafting table.
  mount('bunk',-98.52,-4.44,-96.66,1.76,3.78),
  mount('bunk',-98.52,4.43,-96.66,9.13,3.78),
  mount('desk',-94.79,-2.31,-92.59,.43),
  mount('desk',-94.79,6.14,-92.59,8.14),
  // Crew mess. Banquettes on one side keep a continuous accessible aisle.
  mount('galley',-98.52,9.47,-97.34,19.52,3.41),
  mount('counter',-96.23,10.23,-94.88,18.61,1.06),
  mount('table',-93.14,9.47,-90.82,11.63),
  mount('table',-93.14,15.15,-90.82,18.24),
  // Loose tools stay behind the worktop lip in both service rooms.
  mount('reservoir',-72.15,-4.44,-68.48,-2.85,3.62),
  mount('tank',-69.67,-2.57,-68.48,8.93,3.28),
  mount('desk',-74.31,5.76,-71.63,7.43),
  mount('seeds',-75.86,-4.14,-73.27,-.52,3.07),
  mount('locker',-75.92,9.47,-69.48,10.21,3.92),
  mount('locker',-75.92,18.68,-69.48,19.52,3.92),
  // The bridge is clear down the middle into the cupola.
  mount('tree',-89.73,6.92,-87.66,10.11,.74),
  mount('tree',-79.34,6.92,-77.27,10.11,.74),
  mount('settee',-90.17,16.37,-86.46,18.58),
  mount('settee',-80.54,16.37,-76.83,18.58),
  mount('model',-85.24,15.85,-81.76,19.29,2.17),
  // Consoles sit low against the glazing. The central standing space faces
  // the approaching shuttle with the planetary limb directly behind it.
  mount('helm',-96.62,-18.52,-87.6,-16.73,1.43),
  mount('helm',-79.4,-18.52,-70.38,-16.73,1.43),
  mount('station',-94.78,-12.91,-88.52,-10.64),
  mount('station',-78.48,-12.91,-72.22,-10.64),
  mount('glass',-87.6,-18.52,-79.4,-18.07,1.04),
  mount('pilot',-87.51,-14.52,-86.11,-13.06,1.55),
  mount('pilot',-80.89,-14.52,-79.49,-13.06,1.55)
]

export const habitat=[
  // Solid foundations retain stair boundaries when descending rapidly.
  block('rail',-46.25,landing,-46,arrival,height+1.25),
  block('rail',-40,11.41,-39.75,arrival,height+1.25),
  block('rail',-46.25,arrival,-46,30.05,2.74),
  block('rail',-46.25,29.82,-36,30.05,2.74),
  block('rail',-40,26.02,-36,arrival,2.74),
  block('rail',-68,11.41,-40,11.64,height+3.44),
  block('rail',-68,landing,-46,landing+.23,height+3.44),
  block('ceiling',-68,11.64,-47.66,landing,.36,height+3.57),
  block('ceiling',-99,-4.92,-68,20,.49,height+5.75),
  block('ceiling',-99,-19,-68,-4.92,.49,height+8.35),
  ...upper,...stairway,...partitions,...fittings
]

export const crewCalls=[
  {name:'Port stair',x:-43,z:24},{name:'Glass bridge',x:-56,z:13.3},
  {name:'Suit lockers',x:-72,z:13.3},{name:'Oxygen bay',x:-72,z:3.1},
  {name:'Crew lounge',x:center,z:12},{name:'Galley',x:-94,z:13},
  {name:'Quarters',x:-94,z:3.1},{name:'Star chart',x:center,z:.5},
  {name:'Cupola',x:center,z:-14}
]
