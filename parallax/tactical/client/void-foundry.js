const coal=0x121b24, slate=0x304455, steel=0x657686, graphite=0x202b35, zinc=0x9daab2
const rust=0x86482d, ochre=0xc66127, blue=0x4fc9ff, sodium=0xff8a22, white=0xc3ebff
const sides=[-1,1]

// Gas storage and a pair of inspection gantries. Thin railings and grab posts
// give the metre-scale windows a second, human-scale frame of reference.
function relayRoof(h,x,y,z,tall,low) {
  const upper=y+(tall?2.87:.54)
  const dir=Math.sign(x)
  h.box(x,upper,z,7.27,.41,6.83,graphite)
  h.box(x,upper+.17,z,5.92,.21,5.97,coal)
  for(const side of sides) {
    const u=x+1.33*side
    h.tube([u,upper+1.13,z-2.63],[u,upper+1.13,z+2.63],2.23,tall?steel:slate)
    h.tube([u,upper+1.13,z-2.64],[u,upper+1.13,z-3.24],2.13,steel,.46)
    h.tube([u,upper+1.13,z+2.64],[u,upper+1.13,z+3.24],2.13,steel,.46)
    for(const d of sides) {
      h.tube([u,upper+1.13,z+1.25*d],[u,upper+1.13,z+1.6*d],2.42,d>0?ochre:graphite)
      if(!low)h.box(u,upper+.31,z+1.4*d,2.55,.91,.59,slate)
    }
  }
  if(low)return
  h.box(x-dir*3.44,upper+.24,z,.92,.21,7.45,slate)
  for(let k=-3;k<=3;k++)h.box(x-dir*3.85,upper+.82,z+k,.075,1.24,.073,k%2?zinc:ochre)
  for(const height of [.91,1.44])h.box(x-dir*3.85,upper+height,z,.09,.08,6.33,ochre)
}

export function habitat(h,x,skin,top,z,i,quality,tall) {
  const s=Math.sign(x)
  const low=quality==='low'
  const edge=skin-s*1.33
  if(i%3===0||tall)relayRoof(h,x,top,z,tall,low)
  // A continuous dark reveal seats the portholes in the hull. Add external
  // latches and a narrow overhang over each run of lit windows.
  h.box(skin,top-1.36,z,.26,.94,9.47,coal)
  h.box(skin-.22*s,top-.82,z,.78,.13,9.84,steel)
  h.box(skin-.18*s,top-1.94,z,.61,.14,9.84,graphite)
  for(let j=-3;j<=3;j++) {
    const u=z+j*1.345
    h.box(skin-.26*s,top-1.26,u+.55,.27,1.18,.12,slate)
    if(!low)h.box(skin-.27*s,top-1.43,u,.09,.063,1.06,graphite)
  }
  if(!tall)return
  const height=top*.41
  h.box(edge,height,z,.37,top*.42,6.67,coal)
  h.box(edge-s*.1,top*.62,z,.51,.26,6.57,steel)
  h.box(edge-s*.38,top*.63,z,.13,.14,5.96,blue,2.2)
  h.box(edge-s*.23,top*.24,z,.64,.33,6.47,graphite)
  for(const d of sides) {
    const at=z+d*3.72
    const left=edge-.34*s
    h.box(left,height,at,1.75,top*.58,.77,slate)
    h.box(left-s*.65,height,at,.77,top*.46,.47,ochre)
    h.box(left-s*1.08,top*.62,at,.17,.47,.53,white,3.7)
    h.box(left-s*1.08,top*.235,at,.17,.54,.56,sodium,2.5)
    for(let n=0;n<5;n++)h.box(left-s*.83,top*(.208+n*.097),at,.53,.13,.77,steel)
    h.beam([left-s*.62,top*.22,at],[left-s*3.15,-1,at],.91,.71,steel)
    h.box(left-s*2.14,-.32,at,2.47,1.02,1.4,slate)
  }
  for(let j=0;j<9;j++){
    const y=top*(.276+j*.0385)
    h.beam([edge-.36*s,y,z-3.23],[edge-.36*s,y+.055,z+3.23],.31,.17,j%4?steel:slate)
  }
  for(let j=-1;j<=1;j++){
    h.tube([edge-s*.74,top*.23,z+1.61*j],[edge-s*.74,top*.65,z+1.61*j],.31,j===0?rust:graphite)
  }
  // A row of cold valves, idle status lights and a brake rail under the vanes.
  const foot=edge-s*1.61
  h.box(foot,.067,z,4.45,1.09,7.57,graphite)
  h.box(foot,.68,z,4.61,.18,7.76,steel)
  for(let k=-2;k<=2;k++) {
    const zz=z+1.36*k
    h.box(foot,.97,zz,1.65,.44,.93,coal)
    h.box(foot-s*.86,.99,zz,.11,.07,.86,k===-1?sodium:blue,2.36)
    if(!low)h.tube([foot+s*2,top*.21,zz],[foot-s*.67,1.13,zz],.54,k===-1?ochre:slate)
  }
  if(low)return
  // Cable trays and reinforcement as seen from the outside of the station.
  const out=2*x-skin
  for(const d of sides) {
    h.beam([out,-2,z+4.57*d],[out,top-1.93,z+4.57*d],1.66,1.49,steel,0,.55)
    h.box(out,top*.41,z+d*3.37,1.17,top*.95,.86,slate)
    h.box(out+s*.63,top*.39,z+d*3.37,.15,top*.68,.27,ochre)
  }
  for(let j=-2;j<=2;j++) {
    const u=z+j*1.12
    h.tube([out,-.97,u],[out,top*.65,u],1.03,j===1?rust:graphite)
    h.tube([out,top*.64,u],[out,top*.78,u],1.21,steel,.74)
  }
}

function craneRoof(h,x,height,z,s) {
  const top=height+4.09
  // Maintenance platform on a flared collar.
  h.beam([x,top-.21,z],[x,top+.62,z],15.47,14.21,slate,0,.81,8)
  h.box(x,top+.58,z,7.82,.33,10.94,graphite)
  h.box(x,top+.67,z,6.84,.38,7.25,steel)
  h.box(x,top+.87,z,6.41,.14,6.28,coal)
  for(const d of sides) {
    const u=x+d*5.23
    h.box(u,top+.66,z,2.6,.51,10.74,s===d?ochre:slate)
    h.box(u,top+.87,z,1.94,.44,9.31,coal)
    for(let k=-5;k<=5;k++)h.box(u,top+1.14,z+.8*k,2.11,.26,.34,steel)
  }
  for(const d of sides) {
    const w=z+d*5.2
    h.box(x,top+.81,w,8.12,.94,1.56,steel)
    h.box(x,top+1.29,w,7.84,.19,.66,graphite)
    h.box(x,top+1.4,w,3.86,.09,.18,d===1?white:sodium,2.4)
  }
}

// The back of the crane is visible from the Kestrel. Expose its lift, supply
// lines and sawtooth hatches there. Outboard faces are as detailed as the bay.
export function derrick(h,x,height,z,s,quality) {
  const low=quality==='low', outer=x+s*7.42, near=z-6.86
  craneRoof(h,x,height,z,s)
  h.box(x,height+.13,near,12.57,1.93,.19,coal)
  h.box(outer-.23*s,height+.13,z,.41,1.89,12.62,coal)
  for(let j=-5;j<=5;j++) {
    h.box(x+j,height+.39,near-.18,.72,.82,.19,j%3?white:blue,j===2?.06:1.98)
    h.box(outer+s*.036,height+.35,z+j,.26,.77,.74,j%3?white:sodium,j===-3?.08:1.92)
  }
  for(const d of sides) {
    const w=z+d*6.8
    h.box(x,height-1.1,w,14.39,.31,1.38,steel)
    h.box(x,height+1.42,w,14.73,.45,1.15,slate)
    for(let j=-3;j<=3;j++){
      h.box(x+j*2,height+.2,w,.16,2.65,1.17,slate)
      if(!low)h.box(x+j*2,height-1.07,w+d*.71,.87,.18,.13,j===-2?sodium:blue,2.42)
    }
    h.beam([outer,height-3,w],[outer-s*.59,height+3.14,w],1.31,1.19,slate,0,.67)
    h.beam([outer-s*.7,height-4,w],[outer-s*2,height-2,w],1.75,1.12,ochre)
    h.box(outer-s*.26,height-2.19,w,1.53,.41,1.61,steel)
  }
  h.box(outer,height-1.13,z,1.06,.39,14.29,steel)
  h.box(outer,height+1.58,z,.93,.31,14.27,slate)
  const rise=height-5.57
  for(const d of sides) {
    const u=z+d*5.25
    h.beam([outer+3.2*s,-7,u],[outer,rise+1.42,u],2.2,3.41,slate,0,.72,8)
    h.tube([outer+2.94*s,-4,u],[outer+s*.58,rise+1.17,u],1.18,steel)
    h.tube([outer+s,-4,u+d*1.33],[outer,rise+.54,u+d*1.33],.84,ochre)
    for(let j=0;j<6;j++) {
      const height=j*rise/6
      h.box(outer+(2.39-j*.39)*s,height,u,1.86,.87,2.41,j%3?graphite:ochre)
    }
  }
  for(let i=0;i<5;i++){
    const y=(i+.1)*rise/5, w=rise/5
    h.box(outer,y+w*.51,z,2.31,w-.51,8,graphite)
    h.box(outer+1.1*s,y+w*.51,z,.38,w-.78,7.83,coal)
    for(let k=0;k<4;k++)h.box(outer+1.46*s,y+.76+k*w*.212,z,.88,.38,7.38,slate)
    h.box(outer+1.27*s,y+w-.19,z,1.46,.37,8.3,steel)
    h.box(outer+2.04*s,y+w-.18,z,.12,.18,5.11,i%3?blue:sodium,3.1)
    if(!low)for(let k=-2;k<=2;k++)h.box(outer+2.11*s,y+w*.5,z+k*1.37,.58,w-.61,.42,k===-2?ochre:steel)
  }
  // Two illuminated pulleys, hoisting cylinders and a triangulated backstay.
  const u=x-25.3*s, apex=height+5.53
  for(const d of sides) {
    const w=z+d*1.4
    h.beam([x-2*s,apex,w],[u,height-3.38,w],.16,.17,steel)
    h.beam([x-3*s,apex,w],[u+10*s,height-3.38,w],.22,.24,steel)
    h.box(u,height-5.37,w,2.87,4.64,2.19,slate)
    h.tube([u,height-5.33,w+d*.77],[u,height-5.33,w+d*1.21],2.42,ochre)
    h.tube([u,height-5.33,w+d*1.21],[u,height-5.33,w+d*1.36],1.39,graphite)
    h.tube([u,height-5.33,w+d*1.36],[u,height-5.33,w+d*1.48],.73,sodium,1,3.15)
    if(low)continue
    for(let j=0;j<8;j++){
      const t=x-s*(9.11+j*2.17)
      h.box(t,height-3.16,w,.86,.63,.94,j%3?slate:ochre)
      h.box(t,height-2.76,w,.51,.18,.74,d<0?blue:sodium,3.32)
    }
  }
}
