import { port,habitat,crewCalls } from './cupola.js'
import { boardingSteps,shuttle } from './tern-ramp.js'
import * as cape from './cape.js'
import { block, cutRail, perimeter } from './walkway.js'

const fore=cape.boxes.find(b=>b.kind==='wall'&&b.z<cape.bounds.minZ)
const aft=cape.boxes.find(b=>b.kind==='wall'&&b.z>cape.bounds.maxZ)
export const north=cutRail(fore,true,[[-4,4]])
export const south=cutRail(aft,true,[[-2,4]])
export const launch=[
  {l:-4,t:-46,r:4,b:-36},
  {l:-10,t:-55,r:10,b:-46},
  {l:-4,t:-76,r:4,b:-55},
  {l:-9.75,t:-92,r:9.75,b:-76},
  {l:-3.6,t:-104,r:3.6,b:-92},
  {l:-9.75,t:-113,r:9.75,b:-104}
]
export const launchEdge=perimeter(launch,(line,horizontal)=>horizontal&&line===-36)
export const emergency=block('airlock',-2,-89,2,-86,3.88)
export const hatch=.974
export const launchSystems=[
  block('isolation',-3.94,-75,-3.36,-56,3.57),
  block('isolation',3.36,-75,3.94,-56,3.57),
  block('ceiling',-4,-75,4,-56,.48,3.56),
  block('jamb',-2,-89,-hatch,-86,3.88),
  block('jamb',hatch,-89,2,-86,3.88),
  block('lintel',-hatch,-89,hatch,-86,1.152,2.728),
  block('capsule',-6.6,-84,-4.1,-79,2.13),
  block('capsule',4.1,-84,6.6,-79,2.13),
  block('cell',-8.66,-50,-6.4,-47.1,2.48),
  block('cell',6.4,-50,8.66,-47.1,2.48),
  block('pump',-7.8,-111,-5.93,-107,1.45),
  block('pump',5.93,-111,7.8,-107,1.45),
  block('scope',-1.35,-112.71,1.35,-111.91,1.16)
]

// Tern's existing pad is 1.10 m above street level. The rear pilot ladder,
// flight surfaces and splayed skids are not axis aligned. A stepped footprint
// follows the walkable perimeter as far as the two maintenance towers.
const pad=shuttle.y
export const recovery=[
  block('pad',-11.39,37.66,13.39,60.34,pad),
  block('bridge',-11.39,37.66,-2,37.84,1.24,pad),
  block('bridge',4,37.66,13.39,37.84,1.24,pad),
  block('bridge',-11.39,60.16,13.39,60.34,1.24,pad),
  block('edge',-11.39,37.66,-10.82,60.34,1.24,pad),
  block('edge',12.82,37.66,13.39,60.34,1.24,pad),
  block('rail',-2.2,35.22,-2,37.68,2.33),
  block('rail',4,35.22,4.2,37.68,2.33)
]
for(let i=0;i<6;i++){
  const z=35.26+i*.4
  recovery.push(block('stair',-2,z,4,z+.4,pad*(i+1)/6))
}
const footprint=[
  [-6.45,42.91,-1.21,44.1],[-6.57,44,6.27,45.14],[-6.46,45,7.7,46.17],
  [-6.18,46,9.14,47.13],[-5.56,47,10.43,48.16],[-4.72,48,11.61,50.09],
  [-2.71,50,11.24,51.16],[-2.48,51,8.22,52.21],[-2.48,52.21,6.44,53.17],[-2.48,53,4.3,54.21],
  [-2.11,54,6.17,55.17],[-1.44,55,5.7,56.13],[-.35,56,5.84,58.12],[1.63,58,5.41,59.04],
  [-10.84,41.83,-8.87,45.73],[10.92,46.23,12.88,50.05]
]
for(const [l,t,r,b] of footprint)recovery.push(block('craft',l,t,r,b,5.98,pad))

recovery.push(...boardingSteps())

export const capeExplore={
  bounds:{...cape.bounds,minX:-99,minZ:-113,maxZ:60.34},
  boxes:[...cape.boxes.filter(b=>b!==fore&&b!==aft&&b!==port.rail),...north.sections,...south.sections,
    ...port.sections,...habitat,...launchEdge,...launchSystems,...recovery],
  callouts:[...cape.callouts,...crewCalls,
    {name:'Tern berth',x:1,z:41},{name:'Tern service',x:10.42,z:57.09},
    {name:'Launch rails',x:0,z:-43},{name:'Quarantine',x:0,z:-64},
    {name:'Escape pods',x:1,z:-81},{name:'Sun deck',x:0,z:-99},
    {name:'Forward observatory',x:0,z:-109}]
}
