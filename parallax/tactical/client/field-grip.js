import * as THREE from 'three'
import { Parts, loft } from './model-parts.js'

const leather = 0x393b39, welt = 0x1b201f, worn = 0x565449, palm = 0x484944
const thread = 0x777362
const twill = 0x77715a, olive = 0x545441, webbing = 0x454539
const textiles = new Map([[twill,0],[leather,1],[welt,1],[worn,2],[palm,3],[thread,4],[olive,5],[webbing,5]])
const cache = new Map()

// Stations are in millimetres, in the same frame as the tagger. Transport the
// cross section around each joint so a bent finger keeps a continuous glove.
function glove(name) {
  const parts = new Parts(true)
  const shade = [], textile = []
  function form(color, stations, sides = 10, folds = false) {
    const panel = textiles.get(color) ?? 1
    const centers = stations.map(([x,y,z])=>new THREE.Vector3(x,y,z))
    let across = new THREE.Vector3(1,0,0)
    const rings = centers.map((center,i)=>{
      const [, , ,width,height=width,light=1] = stations[i]
      const tangent = centers[Math.min(i+1,centers.length-1)].clone()
        .sub(centers[Math.max(0,i-1)]).normalize()
      if(Math.abs(tangent.dot(across))>.97) across.set(0,0,1)
      across.addScaledVector(tangent,-across.dot(tangent)).normalize()
      const up = new THREE.Vector3().crossVectors(tangent,across)
      return Array.from({length:sides},(_,j)=>{
        const a = 2*Math.PI*j/sides
        const tuck = folds ? Math.sin(5*a+i*.43)*.046+Math.cos(3*a-i*.61)*.061 : 0
        const bias = folds ? Math.cos(2*a+i*.28)*5+Math.sin(a-i*.14)*7 : 0
        textile.push(panel)
        shade.push(light*(1+1.8*tuck)*(.92+.08*Math.sin(a)))
        return center.clone().addScaledVector(across,width*Math.cos(a)*(1+tuck))
          .addScaledVector(up,height*Math.sin(a)*(1+tuck))
          .addScaledVector(tangent,bias).multiplyScalar(.001).toArray()
      })
    })
    parts.add(loft(rings,true),color)
    // The seam follows the actual folded surface, including the elbow and
    // the changing thumb radius. Stitch spacing stays constant in millimetres.
    return function trim(path, cord = welt, radius = 1, sewn = false) {
      const points = path.map(([row,j]) => {
        const at = k => new THREE.Vector3(...rings[row][k%sides]).multiplyScalar(1000)
        const index = Math.floor(j)
        return at(index).lerp(at(index+1),j-index)
      })
      form(cord, points.map(v => [...v.toArray(),radius]), 6)
      if (!sewn) return
      const curve = new THREE.CurvePath()
      for (let i=1; i<points.length; i++) curve.add(new THREE.LineCurve3(points[i-1],points[i]))
      const count = Math.floor(curve.getLength()/4.6)
      for (let i=0; i<count; i++) {
        form(thread,[.17,.72].map(d=>[...curve.getPoint((i+d)/count).toArray(),radius+.19]),4)
      }
    }
  }
  function finish() {
    const result = parts.build(name)
    const mesh = result.children[0]
    if (!(mesh instanceof THREE.Mesh)) throw new Error('Missing field glove mesh')
    mesh.geometry.setAttribute('textile', new THREE.Uint8BufferAttribute(textile, 1))
    const {color} = mesh.geometry.attributes
    for(let i=0;i<color.count;i++) {
      const k = shade[i]
      color.setXYZ(i,color.getX(i)*k,color.getY(i)*k,color.getZ(i)*k)
    }
    return result
  }
  return {form,finish}
}

// Folded canvas, cinched by a narrower strap over the wrist. The seam and
// the compressed creases share the arm's axis even on the short sidearm.
function sleeve(form, wrist, end) {
  const start = new THREE.Vector3(...wrist)
  const axis = new THREE.Vector3(...end).sub(start)
  const length = axis.length()
  axis.normalize()
  function band(color, profile, fold=false) {
    return form(color,profile.map(([distance,r,h,k])=>[
      ...start.clone().addScaledVector(axis,distance).toArray(),r,h,k
    ]),16,fold)
  }
  band(leather,[[-25,31,34,.62],[-9,39,40],[18,41,40],[49,43,41,.6]])
  const cuff = band(twill,[[31,38,39,.48],[38,49,47,.78],[43,54,51],[55,53,50],
    [65,49,46,.58],[74,58,56],[90,59,54],[99,52,53,.68],[122,63,61],
    [142,61,59],[153,58,55,.76],[177,66,63],[215,67,66],[length,75,72]],true)
  band(webbing,[[2,40,40,.5],[5,43,43],[28,45,44],[31,42,42,.53]])
  const banding = band(olive,[[7,43,43],[9,44,44],[24,45,45],[26,44,44]])
  const arc = (row, start, end) => Array.from({length:end-start+1},(_,i)=>[row,start+i])
  for (const row of [1,2]) banding(arc(row,0,8),webbing,.71,true)
  for (const sector of [2,5]) {
    cuff([[1,sector],[2,sector],[3,sector],[4,sector],[5,sector],
      [6,sector],[7,sector],[8,sector],[9,sector],[10,sector],[11,sector],
      [12,sector]],olive,1.07,sector===2)
  }
  band(welt,[[30,41,42],[32,44,44],[36,44,44]])
}

function triggerHand() {
  const {form,finish} = glove('trigger')
  // Palm wraps behind the raked handle, its heel meeting the wrist.
  const heel = form(leather,[[46,-111,87,9,22],[49,-115,104,17,38],[49,-117,137,20,48],
    [40,-120,162,30,48],[32,-124,184,35,41],[41,-132,208,30,34]],14)
  heel([[2,2],[3,2],[4,2],[5,2]],webbing,.89,true)
  heel([[2,5],[3,5],[4,5],[5,5]],welt,.63)
  form(palm,[[26,-116,141,17,33],[8,-110,161,26,40],[-7,-108,173,22,34],[-12,-113,178,7,16]])
  // The thumb saddle widens into the heel of the palm and narrows sharply
  // at the flex crease. A separate leather patch follows its back surface.
  const thumb = form(palm,[[41,-130,198,23,27],[25,-117,188,27,29],[8,-99,174,24,22],
    [-13,-86,162,19,18,.87],[-25,-80,151,15,16,.71],[-36,-76,136,17,16],
    [-44,-71,120,14,13],[-48,-67,110,13,11],[-47,-65,91,13,12],[-46,-65,80,7,8]])
  thumb([[1,6],[2,6],[3,6],[4,6],[5,6],[6,6],[7,6],[8,6]],leather,.83,true)
  thumb([[4,6],[4,7],[4,8],[4,9]],welt,.57)
  thumb([[7,6],[7,7],[7,8],[7,9]],leather,.63)
  form(welt,[[35,-118,219,4],[25,-107,211,19,6],[9,-93,197,19,6],
    [-7,-80,180,15,5],[-13,-79,175,5,3]])
  const saddle = form(worn,[[34,-117,221,3],[24,-106,214,17,5],[9,-92,200,16,5],
    [-7,-80,182,12,4],[-12,-79,177,4,2]])
  saddle([[1,6],[2,6],[3,6],[3,7],[3,8],[3,9],[2,9],[1,9]],leather,.8,true)
  saddle([[2,6],[2,7],[2,8],[2,9]],olive,.86)
  for(let i=0;i<3;i++){
    const y=-102-i*24,z=68+i*5,r=13-i*.9
    form(i===2?leather:palm,[[52,y,119+i*4,r],[48,y,95+i*5,r+1],
      [39,y,z+4,r],[28,y,z-7,r-.8],[5,y+1,z-9,r],
      [-17,y+3,z-6,r-1],[-34+i*4,y+5,z+6,r-2],[-35+i*4,y+6,z+13,5]])
  }
  // Index crooks inwards independently, above the remaining three digits.
  form(palm,[[53,-89,119,15],[53,-81,93,15],[47,-76,63,13],
    [34,-75,45,12],[13,-76,43,11],[4,-76,49,9],[1,-77,54,5]])
  sleeve(form,[41,-132,204],[223,-314,514])
  return finish()
}

function bracePistol(form) {
  const heel = form(leather,[[-37,-108,45,13,24],[-50,-116,69,21,42],
    [-57,-119,97,24,50],[-66,-126,128,26,44],[-88,-143,164,32,35]],14)
  heel([[1,3],[2,3],[3,3],[4,3]],welt,.81,true)
  heel([[2,4],[3,4],[4,4]],olive,.84)
  const thumb = form(worn,[[-66,-122,112,19,27],[-64,-102,93,21,23],[-64,-88,79,18,17],
    [-60,-81,65,16,14],[-57,-76,55,17,15],[-50,-67,33,12,13],[-46,-62,12,11],[-46,-62,6,5]])
  thumb([[1,7],[2,7],[3,7],[4,7],[5,7],[6,7]],leather,.83,true)
  thumb([[3,6],[3,7],[3,8],[3,9]],leather,.62)
  form(welt,[[-82,-121,133,4],[-82,-112,114,6,18],[-79,-101,91,6,15],[-77,-94,76,4,9]])
  form(leather,[[-85,-121,132,3],[-85,-112,114,5,16],[-81,-101,91,5,13],[-79,-94,76,4,7]])
  form(thread,[[-85,-103,124,1],[-87,-98,114,1],[-83,-91,98,1],[-80,-88,81,.9]],5)
  for(let i=0;i<4;i++){
    const y=-96-i*22,z=46+i*5,r=12-i*.6
    form(i===0?worn:palm,[[-57,y,86+i*3,r+2],[-50,y,z+9,r+1],
      [-33,y,z-4,r],[0,y+1,z-7,r],[25-i*3,y+1,z-4,r-1],
      [38-i*4,y+2,z+8,r-2],[39-i*4,y+2,z+14,5]])
  }
  sleeve(form,[-84,-142,159],[-310,-296,432])
}

function braceLong(form,id) {
  const z=id==='gust'?-191:id==='vector'?-254:-314
  const w=id==='gust'?68:id==='vector'?59:73
  const y=id==='gust'?-61:id==='vector'?-47:-45
  form(leather,[[-w+13,y-5,z-48,15,18],[-w+16,y-6,z-34,29,28],
    [-w+15,y-9,z-7,35,35],[-w+7,y-12,z+23,36,38],
    [-w-13,y-22,z+52,35,38],[-w-29,y-33,z+76,33,35]],14)
  // Four fingers scoop up under the fore-end, with the little finger
  // closer to the wrist. The thumb lies forward along the left shoulder.
  for(let i=0;i<4;i++){
    const t=z-37+i*24,r=13.3-i*.75,x=w-i*4
    form(i===0?worn:palm,[[-w+1,y-16,t+7,r+2],[-w+31,y-23,t+2,r+1],
      [1,y-17,t,r],[x-22,y-12,t,r-1],[x-3,y-7,t,r-1],
      [x+6,y+7,t-1,r-2],[x+7,y+20-i*2,t-3,8],[x+6,y+25-i*2,t-4,4]])
  }
  const thumb = form(palm,[[-w-18,y-12,z+45,20],[-w-18,y+7,z+27,22],
    [-w-14,y+32,z+6,18],[-w-11,y+42,z-15,15],
    [-w-9,y+49,z-44,14],[-w-8,y+49,z-59,10],[-w-7,y+48,z-63,5]])
  thumb([[0,7],[1,7],[2,7],[3,7],[4,7],[5,7]],webbing,.8,true)
  thumb([[3,6],[3,7],[3,8],[3,9]],olive,.7)
  form(worn,[[-w-28,y-14,z+21,5,10],[-w-25,y-7,z+2,8,14],
    [-w-19,y-8,z-20,7,12],[-w-13,y-10,z-34,3,6]])
  sleeve(form,[-w-26,y-33,z+71],[-340,-284,252])
}

export function fieldGrip(id) {
  if(!cache.has(id)){
    const {form,finish} = glove('support')
    if(id==='pulse') bracePistol(form)
    else braceLong(form,id)
    const group = new THREE.Group()
    group.name = 'Field grip'
    group.add(finish(),triggerHand())
    cache.set(id,group)
  }
  return cache.get(id).clone()
}
