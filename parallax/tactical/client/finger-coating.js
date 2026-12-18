// The palm and wrist occupy the middle of the existing wear map. The two
// margins hold one little armour patch for every moving finger segment.
const patches = Array.from({length:15},(_,i)=>({
  u:i<8 ? -64 : 64, v:-66.5+19*(i%8)
}))

export function scorePlates(stroke, scrape) {
  for(const [id,{u,v}] of patches.entries()) {
    const digit = Math.floor(id/3), segment = id%3
    const sign = digit===4 || digit===0 ? -1 : 1
    const chip = (id*7+3)%13/13
    // A recessed flange runs down either side. Leave most of the ceramic
    // centre intact, with deeper rubs where thumb and index meet the cell.
    for(const s of [-1,1]) {
      stroke(u+8.4*s,v-5.6,u+7.1*s,v+4.4,.85,-.8,.74)
      stroke(u+7.1*s,v+4.4,u+4.6*s,v+6,.74,-.67,.67)
    }
    if(segment===0) {
      stroke(u-4.6,v-5.6,u+4.6,v-5.6,.53,-.64,.55)
      stroke(u-1,v+.82,u+1,v+.82,1.65,-.9,.74)
      stroke(u-1,v+1.5,u+1,v+1.5,.57,.76,.36)
    } else if(segment===1) {
      // Serrated over-centre rib on the middle joint.
      for(const off of [-2.9,.15,3.2]) {
        stroke(u-5.2,v+off-.53*sign,u+5.2,v+off+.53*sign,.69,-.78,.58)
        stroke(u-4.1,v+off+.4-.53*sign,u+4.1,v+off+.4+.53*sign,.23,.5,.32)
      }
    } else {
      stroke(u-5.3,v-3.7,u+5.3,v-3.7,.7,-.78,.48)
    }
    scrape(u+sign*(5.9-chip),v-5+chip*6,-sign*(2.2+chip*3),2+chip,
      digit===0 || digit===4 ? 1.04 : .77)
    scrape(u-sign*5.5,v+4.3-chip*2,sign*2.1,1.2,.39+chip*.26)
  }
}

export function fitPlates(geometry, painted, span) {
  const { color, position, skinIndex, finish, uv } = geometry.attributes
  const parts = patches.map(()=>({ indices:[], width:0, height:0 }))
  for(let i=0;i<painted;i++) {
    const bone = skinIndex.getX(i)
    if(bone<3 || finish.getY(i)>.5) continue
    // Keep the separate painted index stripe on the same team colour.
    if(bone===3 && color.getX(i)>color.getY(i)*3) continue
    const part = parts[bone-3]
    part.width = Math.max(part.width,Math.abs(position.getX(i)))
    part.height = Math.max(part.height,position.getY(i)+1)
    part.indices.push(i)
  }
  for (const [id,{indices,width,height}] of parts.entries()) {
    if(!width || !height) continue
    const {u,v} = patches[id]
    for(const i of indices) {
      const x = 11*position.getX(i)/width
      const y = 15*((position.getY(i)+1)/height-.5)
      uv.setXY(i,.5+(u+x)/span,.5+(v+y)/span)
      finish.setX(i,.5)
    }
  }
}
