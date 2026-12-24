// Street-specific stonework and joinery. All projections over the footway stay
// above the playable head volume. The porticoes leave the walking lines clear.
const brass = 0xad8652, gold = 0xe1c08b, oxide = 0x526864, iron = 0x263331
const stone = 0xe0dbd0, blue = 0x40555e, lead = 0x777c7c
const white = 0xffeed9
const close = (a,b) => Math.abs(a-b)<.015

function bayWindow(f,art,u,base,rows,rich,style) {
  const p = f.child(u,0)
  const front = .731, shoulder = .048, width = 1.87
  const span = width/2
  const corners = [[-1.41,shoulder],[-span,front],[span,front],[1.41,shoulder]]
  const top = base + rows * 3.35
  const painted = style===0 ? oxide : blue
  const panel = style===0 ? 0x85918c : 0xb4b5ab
  const inside = [3,10,19,15,7,13,18,9,5,22,16,20]
  for (let k=0;k<3;++k) {
    const [x0,d0]=corners[k], [x1,d1]=corners[k+1]
    const distance=Math.hypot(x1-x0,d1-d0)
    const frame=p.child((x0+x1)/2,(d0+d1)/2,-Math.atan2(d1-d0,x1-x0))
    for (let j=0;j<rows;++j) {
      const y=base+j*3.35
      frame.relief(0,y+.42,.001,distance+.011,.84,.083,panel,'zinc',true)
      frame.relief(0,y+3.09,.007,distance+.011,.52,.098,panel,'zinc',true)
      frame.relief(0,y+.394,.044,distance-.18,.472,.054,painted,'zinc')
      frame.plane(0,y+.398,.049,distance-.245,.413,0x7a8785,'iron')
      frame.relief(0,y+.701,.13,distance+.035,.083,.163,stone,'concrete')
      frame.relief(0,y+.787,.089,distance+.045,.04,.109,brass,'iron')
      const tile = inside[(k+j*3+style*5)%inside.length]
      frame.plane(0,y+1.835,-.018,distance+.017,2.03,white,'pane',art.windows.tiles[tile])
      frame.relief(0,y+2.43,.055,distance+.01,.082,.085,painted,'iron',true)
      frame.relief(0,y+2.857,.061,distance+.013,.074,.097,brass,'iron',true)
      for (const sign of [-1,1]) {
        frame.relief(sign*(distance/2-.035),y+1.71,.082,.091,3.254,.177,painted,'zinc',true)
        if (rich) frame.relief(sign*(distance/2-.041),y+1.815,.12,.033,2.012,.056,brass,'iron',true)
        if (k===1) {
          frame.relief(sign*.32,y+1.85,.038,.064,2.072,.081,painted,'iron',true)
          if (rich) frame.plane(sign*.637,y+2.635,.043,.025,.412,brass,'iron')
        }
      }
      if (rich) {
        frame.relief(0,y+3.18,.138,distance+.062,.121,.21,0xc1c4ba,'concrete')
        frame.plane(0,y+2.959,.065,distance-.03,.09,brass,'iron')
      }
      frame.plane(0,y+1.78,.004,distance*.98,2.08,0xffffff,'stain',art.grime.tiles[(j+k+5)%6])
    }
    // Sloped folded zinc cheeks and an undercut cornice return.
    const q=(x,h,d)=>p.pt(x,h,d)
    p.quad('zinc',lead,q(x0,top,d0),q(x1,top,d1),q(x1*.66,top+.47,d1*.38),q(x0*.66,top+.47,d0*.38))
    p.quad('concrete',stone,q(x0*.79,base-.28,.017),q(x1*.79,base-.28,.017),q(x1,base,d1),q(x0,base,d0))
    frame.relief(0,base+.016,.107,distance+.112,.165,.216,stone,'concrete',true)
    frame.relief(0,top-.023,.115,distance+.104,.16,.27,lead,'zinc',true)
  }
  p.horizontal(0,top+.47,.19,1.54,.38,lead,'zinc')
  for (const sign of [-1,1]) {
    const x=sign*.73
    p.relief(x,base-.16,.355,.185,.49,.387,stone,'concrete')
    p.beam([x,base-.441,.071],[x,base+.013,.574],.134,stone,'concrete',7)
  }
}

function canopy(f,u,w,h,depth,rich,style) {
  const g = f.child(u,0)
  const n = Math.max(4,Math.round(w/.51))
  const material=style===0 ? blue : oxide
  const point = (x,t) => g.pt(x,h+.19*(1-t)+.074*Math.sin(t*Math.PI),depth*t)
  for (let i=0; i<n; ++i) {
    const l = (i/n-.5)*w, r=l+w/n
    for (let j=0;j<2;++j) {
      const a=j/2,b=(j+1)/2
      const v0=point(l,a),v1=point(r,a),v2=point(r,b),v3=point(l,b)
      g.quad('glass',i%3?0x333f43:0x455453,v0,v1,v2,v3)
      g.quad('zinc',0x8a8f86,v3,v2,v1,v0)
    }
    if (rich) {
      g.beam([l,h+.194,.01],[l,h-.009,depth],.022,brass,'iron',5)
      g.relief(l+w/(2*n),h-.138,depth+.046,.045,.188,.055,brass,'iron',true)
    }
  }
  g.relief(0,h-.114,depth,w+.09,.21,.096,material,'zinc',true)
  g.relief(0,h-.037,depth+.036,w+.15,.051,.151,brass,'iron',true)
  g.relief(0,h-.217,depth+.042,w+.12,.033,.15,gold,'iron',true)
  // One lamp under the awning; one long bar read as a strip tube.
  g.relief(0,h-.152,depth-.214,.12,.05,.08,0xffc373,'fixture',true)
  for (const sign of [-1,1]) {
    const x=sign*(w*.5-.14)
    g.beam([x,h-.12,.021],[x,h-.102,depth],.044,iron,'iron',7)
    g.beam([x,h+.568,.05],[x,h+.115,depth-.196],.018,brass,'iron',6)
    g.relief(x,h+.565,.22,.141,.168,.23,brass,'iron')
    if (rich) for (let i=0; i<8; ++i) {
      const t = i * Math.PI/16, a=(i+1)*Math.PI/16
      const at = v=>[x,h-.742+.64*Math.cos(v),.045+.56*(1-Math.sin(v))]
      g.beam(at(t),at(a),.019,brass,'iron',5)
    }
  }
}

function pilaster(f,u,base,top) {
  const h = top-base
  f.relief(u,base+h/2,.126,.428,h,.15,stone,'concrete')
  f.relief(u,base+.145,.225,.57,.29,.248,lead,'concrete')
  f.relief(u,base+.38,.183,.497,.186,.231,stone,'concrete')
  f.relief(u,top-.169,.21,.58,.31,.239,stone,'concrete')
  f.relief(u,top-.43,.172,.511,.088,.234,lead,'concrete')
  for (let i=-2; i<=2; ++i) f.relief(u+i*.066,base+h/2,.154,.039,h-1.08,.034,0xd4cebd,'concrete')
  for (const s of [-1,1]) {
    f.relief(u+s*.168,top-.282,.247,.076,.18,.069,gold,'zinc')
    f.relief(u+s*.198,top-.06,.22,.125,.131,.109,lead,'concrete')
  }
}

function shutter(f,u,y,w,h,sign,open) {
  const panel=f.child(u,0,sign*open)
  const x=sign*w/2
  panel.relief(x,y,.035,w,h,.085,oxide,'timber',true)
  for (const s of [-1,1]) panel.relief(x+s*(w/2-.04),y,.064,.069,h,.061,0x7f837a,'timber',true)
  panel.detail(() => {
    for (let k=-8; k<=8; ++k) {
      const y0=y+k*h/18
      panel.relief(x,y0,.066,w-.149,.062,.038,0x66736d,'timber')
    }
  })
  for (const s of [-1,1]) {
    panel.relief(x,y+s*h*.388,.092,w+.02,.061,.037,iron,'iron',true)
    panel.relief(0,y+s*h*.388,.086,.086,.144,.173,iron,'iron',true)
  }
}

// Shared elements are rare on the avenue. The hotel, café and station have
// different projecting windows, cornices and lengths of glazed pavement roof.
export function landmarks(f,w,b,art,rich) {
  const street = close(Math.abs(f.x),8.5) && f.x*f.nx<0
  if (street && b.room==='bar') {
    canopy(f,1.55,3.73,2.924,1.11,rich,1)
    for (const x of [-5.89,5.89]) pilaster(f,x,4.32,10.51)
    if (rich) {
      shutter(f,-4.05,5.796,.638,2.09,1,-.38)
      shutter(f,-.768,5.796,.643,2.065,-1,-.62)
    }
  } else if (street && b.room==='metro') {
    canopy(f,.015,5.09,2.851,1.09,rich,0)
    bayWindow(f,art,0,4.24,2,rich,0)
  } else if (street && close(f.z,20.4)) {
    canopy(f,-1.42,3.408,2.794,1.24,rich,0)
    bayWindow(f,art,-.974,4.31,3,rich,1)
    pilaster(f,-2.957,4.227,13.90)
  } else if (street && f.z<0 && f.nx===1 && w>6) {
    bayWindow(f,art,0,4.32,2,rich,1)
  } else if (b.room==='gallery' && (f.nz===1 || f.nx===-1)) {
    for (const u of [-w/2+.5,w/2-.5]) pilaster(f,u,4.3,10.52)
  } else if (f.nx===0 && w>7.95 && Math.abs(f.z)<25 && b.kind==='building' && b.tone%3===1) {
    canopy(f,0,w*.53,2.77,.83,rich,1)
  }
}

export function bayOverlap(f,u,row) {
  const street = close(Math.abs(f.x),8.5) && f.x*f.nx<0
  if (!street) return false
  if (f.nx<0 && close(f.z,20.4)) return row<3 && Math.abs(u+.974)<1.87
  if (f.nx<0 && close(f.z,11)) return row<2 && Math.abs(u)<1.9
  return f.z<0 && f.nx>0 && row<2 && Math.abs(u)<2.05
}

export function serviceDetails(f,u,y) {
  // Worn brass mail flap and street-level ceramic fuse box.
  const g = f.child(u,0)
  g.relief(0,y,.184,.38,.48,.19,0x8d938d,'zinc',true)
  g.relief(0,y,.197,.324,.397,.016,0x5e726b,'iron',true)
  g.relief(0,y+.017,.216,.157,.069,.04,blackened,'iron',true)
  g.plane(0,y+.02,.22,.09,.024,cream,'iron')
  g.plane(0,y-.098,.212,.21,.072,0xe0bd76,'iron')
  for (let i=0;i<10;i++) g.plane((i-4.5)*.017,y-.098,.213,i%3 ? .006 : .011,.037,blackened,'iron')
  for (const dx of [-.083,.085]) {
    g.beam([dx,.26,.115],[dx,y-.212,.115],.021,lead,'zinc',6)
    g.beam([dx,y+.214,.115],[dx,2.51,.115],.019,iron,'iron',6)
    for (let i=0;i<3;i++) g.relief(dx,.31+i*.34,.152,.054,.035,.102,iron,'iron')
  }
}
const blackened = 0x191e22, cream = 0xe4d7ac

// Dormers are visible from the far end of the boulevard, across the open
// relay square and when looking up from the hotel. The low preset keeps the
// mansard and omits the casements, lead hats and ridge seams as one unit.
export function dormers(f,art,w,top,roofH,inset,tone) {
  const street=close(Math.abs(f.x),8.5) && f.x*f.nx<0
  const square=close(f.z,-16.8) && f.nz>0 && f.x<-18
  const gallery=close(f.z,-3.5) && f.nz>0 && f.x>18
  if ((!street && !square && !gallery) || roofH<1.72 || w<5.75) return
  const count=Math.max(2,Math.floor(w/3.39)), span=(w-.97)/count
  f.detail(() => {
    for (let i=0;i<count;i++) {
      const p=f.child((i+.5-count*.5)*span,0)
      const gable=top+1.42
      p.relief(0,top+.79,-.094,1.134,1.29,.74,0x888987,'zinc',true)
      p.plane(0,top+.793,-.086,.922,1.057,stone,'pane',art.windows.tiles[(i+tone)%5===2?3:8+(tone+i)%7])
      p.relief(0,top+.242,.049,1.268,.124,.283,lead,'concrete')
      p.plane(0,top+.792,-.04,.057,1.064,oxide,'iron')
      p.plane(0,top+.957,-.039,.912,.059,oxide,'iron')
      for (const sign of [-1,1]) {
        p.relief(sign*.491,top+.792,-.018,.099,1.181,.15,lead,'zinc')
      }
      // Paired tapered roof panels intersect the slate behind the dormer.
      const q=(x,y,z)=>p.pt(x,gable+y,z)
      p.quad('zinc',lead,q(-.65,0,.092),q(.65,0,.092),q(.024,.321,.092),q(-.024,.321,.092))
      for (const side of [-1,1]) {
        const a=side===1 ? 0 : -.681, b=side===1 ? .681 : 0
        const rise=x => x===0 ? .371 : .02
        p.quad('zinc',lead,q(a,rise(a),.117),q(b,rise(b),.117),q(b,rise(b),-.905),q(a,rise(a),-.905))
        p.beam([side*.679,gable+.012,.12],[0,gable+.372,.12],.034,lead,'iron',5)
      }
    }
    for (let x=-w*.5+1.052;x<w*.5-inset;x+=.62) {
      f.beam([x,top+.05,-.017],[x,top+roofH+.031,-inset],.011,lead,'zinc',4)
    }
  })
}
