// A continuous north-facing grade with two foot stairs. The roadway,
// curb, hydrangeas and their collision bands use the same centreline.
// The only two navigable surfaces in a cell are street and raised ground.
export const hillBase=64
export const hillTop=160
export const summit=19.2
export const south=186
export const hillGate=8
export const gradeSteps=128
export const gradeRun=(hillTop-hillBase)/gradeSteps
export const gradeRise=summit/gradeSteps
export const driveWidth=4.58
export const stairEdge=16.65
export const hill=[]
export const hillNames=[]

function part(role,l,t,r,b,y,h,tone=0){
  const box={kind:'hill',role,x:(l+r)*.5,z:(t+b)*.5,w:r-l,d:b-t,y,h,tone}
  if(role==='stair')box.step=true
  hill.push(box)
}
function call(name,x,z){hillNames.push({name,x,z})}

const span=hillTop-hillBase
export function grade(z){
  return Math.min(summit,Math.max(0,(z-hillBase+gradeRun)*summit/span))
}
// Eight interior hairpins and two half turns lead to straight exits.
// Increasing the bend factor creates a longer straight between turns.
const factor=3.11
const amplitude=13.17/Math.atan(factor)
const rate=9*Math.PI/span
export function curve(z){
  const angle=(z-hillBase)*rate
  const value=factor*Math.cos(angle)
  const x=-amplitude*Math.atan(value)
  const slope=amplitude*factor*rate*Math.sin(angle)/(1+value*value)
  return {x,slope}
}
export function offset(z,d){
  const {x,slope}=curve(z)
  const dx=d/Math.hypot(1,slope)
  return [x+dx,z-dx*slope]
}

const sampleCount=gradeSteps*5
export const bends=Array.from({length:sampleCount+1},(_,i)=>hillBase+i*span/sampleCount)
const edges=[-1,1].map(s=>bends.map(z=>offset(z,s*driveWidth*.5)))
function boundary(edge,z){
  let l=0,r=edge.length-1
  while(l+1<r){
    const mid=Math.floor((l+r)/2)
    if(edge[mid][1]<z)l=mid
    else r=mid
  }
  const [a,u]=edge[l],[b,v]=edge[r]
  return a+(b-a)*(z-u)/(v-u)
}
export function borders(z){
  return [boundary(edges[0],z),boundary(edges[1],z)]
}

for(const side of [-1,1]){
  const x=side*52
  part('rim',x-.09,52,x+.09,south,0,summit+1.25)
  const a=side*hillGate
  part('landing',Math.min(a,x),52,Math.max(a,x),52.24,0,1.07)
}
part('rim',-52,south,52,south+.18,summit,1.27)
for(let j=0;j<gradeSteps;j++){
  const z=hillBase+j*gradeRun,top=(j+1)*gradeRise
  part('stair',-52,z,52,z+gradeRun,0,top)
  const left=borders(z),next=borders(z+gradeRun)
  const l=Math.min(left[0],next[0])-.18,r=Math.max(left[1],next[1])+.18
  // Leave a short connection to the two stairs at each outer bend.
  if(l>-14.76)part('garden',-stairEdge,z,l,z+gradeRun,top,1.11)
  if(r<14.76)part('garden',r,z,stairEdge,z+gradeRun,top,1.11)
}
part('pad',-52,hillTop,52,south,0,summit)

// Four irregular rows of Queen Anne and Italianate homes leave a long
// service street on either side and mid-block passages across each row.
for(const side of [-1,1]){
  for(let k=0;k<2;k++)for(let j=0;j<9;j++){
    if(k===0&&(j===3&&side<0||j===5&&side>0))continue
    const tint=(j*11+k*7+(side>0?3:0))%17
    const x=side*(k===0?21.1:41.8)
    const t=65.25+10.49*j+.19*((tint+1)%4)
    const b=t+9.29-.177*(tint%3)
    const y=grade(b)+8.67+(tint%4)*.71
    const d=(k===0?9.48:9.41)-.339*(tint%4)
    part('house',Math.min(x,x+side*d),t,Math.max(x,x+side*d),b,0,y,tint)
    const center=(t+b)*.5,door=center+.219*(b-t-.05)
    const outer=x-side*.894
    part('stoop',Math.min(outer,x),door-.86,Math.max(outer,x),door+.86,grade(center)-.38,1.388,tint)
  }
}
for(const s of [-1,1]){
  for(const x of [22.5,30.63,41.07,47.64]){
    part('yard',s*x-.84,54.16,s*x+.84,55.84,0,2.82)
  }
}

// Each side street carries a phone line and a row of trees between
// the passing lane and the doors. Cars alternate on the two curbs.
for(const s of [-1,1]){
  for(let j=0;j<4;j++){
    const x=s*31.237,z=70.5+25.76*j
    part('post',x-.112,z-.112,x+.112,z+.112,grade(z)-.17,7.37,j)
    const u=s*40.855,v=z+4.917
    part('yard',u-.528,v-.644,u+.528,v+.644,grade(v)-.062,3.65)
  }
  for(let i=0;i<2;i++){
    const x=s*36+(i===0?-1:1)*s*3.193,z=88+i*44.2+s*3.11
    part('sedan',x-.943,z-2.312,x+.943,z+2.312,grade(z)-.491,1.987,i+(s>0?2:0))
  }
}
part('visitor',-1.712,64.003,1.712,64.473,0,3.674)
part('visitor',-18.634,164.863,-15.214,165.326,summit,3.519,1)

// A shaded outdoor gallery wraps a fluted tower. Its roof is deliberately
// not a walkable third level above the hill.
export const monument={x:-33,z:174}
part('tower',-38.24,168.76,-27.76,179.24,summit,49.76)
part('gallery',-43,165.64,-23,182.43,summit+4.37,.36)
for(const x of [-42.36,-38.3,-35.6,-30.4,-27.7,-23.64]){
  for(const z of [166.25,181.82])part('column',x-.269,z-.269,x+.269,z+.269,summit,4.42)
}
for(const x of [-42.36,-23.64])for(const z of [170.14,177.89]){
  part('column',x-.269,z-.269,x+.269,z+.269,summit,4.42)
}
part('fare',-3.87,168.31,3.87,171.64,summit,3.77)
part('ticketShelf',-1.74,167.77,1.74,168.31,summit,1.08)
part('depot',20,174,32,182,summit,8.11)
part('depot',40,168,49,182,summit,6.41,1)
for(const x of [-15.5,10.5,18.4,35.3]){
  part('settee',x-1.6,166.33,x+1.6,167.17,summit,.991)
}
for(const [x,z] of [[-48,166],[-48,177],[-19,178],[-10,181],[-8,168],
  [8,175],[14,170],[16,181],[43,164],[48,163]]){
  part('yard',x-.95,z-.96,x+.95,z+.96,summit,4.4)
}

call('Russian Hill',0,57)
call('Hyde Steps',-18.3,97)
call('Lombard',0,108)
call('Jones Steps',18.3,125)
call('Upper Hyde',-36,116)
call('Leavenworth',36,108)
call('Telegraph Hill',-32,158)
call('Pioneer Park',-12,174)
call('Coit Tower',-33,168)
call('Lombard kiosk',0,166)
call('Crest depot',32,170)
