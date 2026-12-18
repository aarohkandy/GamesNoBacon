// The return pier forms a full loop with the fish hall and the north
// breakwater. Every void below is open water. The shared perimeter sweep
// derives collision and visible rails from these non-overlapping rectangles.
export const west=-144
export const westGates=[[-46,-39],[-17,-8],[23,33]]
export const westFloors=[]
export const westWorks=[]
export const westNames=[]
export const catwalk=3.42
export const tideBay={x:-107.5,near:-70,far:-94}

function quay(l,t,r,b,kind='westPier'){
  westFloors.push({l,t,r,b,kind})
}
function wall(role,l,t,r,b,h,y=0,tone=0){
  const part={kind:'west',role,x:(l+r)*.5,z:(t+b)*.5,w:r-l,d:b-t,y,h,tone}
  if(role==='stair')part.step=true
  westWorks.push(part)
}
function call(name,x,z){westNames.push({name,x,z})}

for(const [z,end] of westGates)quay(-70,z,-52,end)
quay(-116,-49,-70,42,'factory')
quay(-136,24,-116,42)
quay(west,-34,-136,42)
quay(-136,-34,-116,-24)
quay(-124,-4,-116,3)
quay(-113,-122,-102,-49)
quay(-113,-127.38,-52,-122)
quay(-132,-98,-113,-93)
quay(-138,-111,-132,-77)
quay(-87,-90,-77,-49)
quay(-102,-64,-87,-57)

// Open doorways on all sides. The end gallery can be reached from
// either end of the packing floor and overlooks the belts below.
const eaves=8.896
for(const z of [6,35.52]){
  wall('brick',-109,z,-96,z+.48,eaves)
  wall('brick',-87,z,-74,z+.48,eaves)
  wall('lintel',-96,z,-87,z+.48,eaves-3.03,3.03)
}
for(const [a,b] of [[6.48,10],[17.38,25.44],[31.61,35.52]]){
  wall('brick',-74.48,a,-74,b,eaves)
}
for(const [a,b] of [[10,17.38],[25.44,31.61]])wall('lintel',-74.48,a,-74,b,eaves-3.03,3.03)
for(const [a,b] of [[6.48,18.55],[25.3,35.52]])wall('brick',-109,a,-108.52,b,eaves)
wall('lintel',-109,18.55,-108.52,25.3,eaves-3.03,3.03)
wall('loft',-109,6,-74,36,.17,eaves)
for(const s of [-1,1]){
  const x=-91.5+s*11.29
  for(let i=0;i<18;i++){
    const a=12.6+i*.8
    wall('stair',x-1.91,a,x+1.91,a+.8,(i+1)*.19)
  }
  for(const dir of [-1,1]){
    const u=x+1.928*dir
    for(let j=0;j<6;j++){
      wall('hand',u-.07,12.6+2.4*j,u+.07,15+2.4*j,1.493+.57*j)
    }
  }
  wall('rail',x-1.96,34.437,x+1.96,34.59,.98,catwalk)
  wall('line',x-3.59*s-.968,15.6,x-3.59*s+.968,25.31,.937)
}
wall('deck',-106,27,-77,34.55,.224,catwalk-.224)
for(const [l,r] of [[-106,-104.786],[-100.78,-82.22],[-78.214,-77]]){
  wall('rail',l,27,r,27.121,1.074,catwalk)
}
for(const [l,r] of [[-106,-104.75],[-100.83,-82.17],[-78.25,-77]])wall('rail',l,34.432,r,34.589,1.074,catwalk)
for(const x of [-105.94,-77.06])wall('rail',x-.06,27.14,x+.06,34.47,1.077,catwalk)
for(const x of [-105.61,-99.04,-94.93,-88.07,-83.96,-77.39]){
  for(const z of [27.41,34.08]){
    wall('pillar',x-.13,z-.13,x+.13,z+.13,catwalk-.221)
  }
}
wall('mail',-90.09,30.01,-87.21,31.442,1.291,catwalk)
wall('press',-93.61,11.54,-89.39,15.64,2.748)
wall('bench',-96.1,21.72,-93.69,24.61,1.08)
wall('bench',-89.27,22.45,-87.71,25.12,1.3)
wall('stack',-108.5,2.55,-105.87,5.17,15.29)
wall('stack',-103.88,2.55,-101.25,5.17,13.42)

// The chamber doors move inside the lintels. Collision and path planning
// leave their projected openings free for both directions of approach.
for(const z of [tideBay.near,tideBay.far]){
  wall('gate',-112.3,z-.236,-109.59,z+.236,6.54)
  wall('gate',-105.41,z-.236,-102.7,z+.236,6.54)
  wall('hood',-109.59,z-.236,-105.41,z+.236,3.491,3.049)
}
for(const x of [-112.06,-102.94]){
  wall('lock',x-.234,-93.76,x+.234,-70.24,5.143)
  for(const z of [-90,-83.06,-76.12]){
    wall('valve',x+(x<-107?.325:-1.17),z-.802,x+(x<-107?1.17:-.325),z+.802,2.131)
  }
}
wall('cap',-112.3,-93.76,-102.7,-70.24,.281,5.14)
wall('shed',-84.84,-81.92,-79.16,-69.32,5.12)
wall('workshop',-134.69,31.09,-118.72,39.8,6.64)
wall('ice',-84.31,-42.37,-72.44,-29.29,5.596)
wall('auction',-112.11,-21.79,-93.01,-9.19,6.668)
for(const [x,z] of [[-74,-20],[-81,-6],[-75,-4],[-100,-36],[-106,-39],
  [-112,7],[-112,34],[-84,-86.1],[-110.65,-118],[-103.46,-104.68],[-135.81,-82.01]]){
  wall('load',x-1.3,z-.861,x+1.3,z+.861,1.524)
}
for(const [x,z] of [[-119.84,-1.88],[-131,-26.2],[-140.32,6],[-135.5,-106.63],[-101,-124.55]]){
  wall('lookout',x-.73,z-.413,x+.73,z+.413,1.393)
}
call('Cannery',-91.5,30.63)
call('Packing floor',-80.1,15.8)
call('Steam yard',-101.29,-1)
call('Auction hall',-104,-18)
call('Ice shed',-84,-41)
call('Lamp maker',-126,34)
call('Sea lions',-120,1)
call('Sea wall',-140,-7)
call('Float basin',-126,-28)
call('Tide lock',-107.5,-82)
call('Coast watch',-135,-97)
call('Return pier',-86,-124.88)
call('Weather post',-81,-76)
call('Dry dock',-91.2,-61)
