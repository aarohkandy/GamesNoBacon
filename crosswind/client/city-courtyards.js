import { gooseneck } from './city-fittings.js'
// The west exchange and the cart entrances behind the shops use solid
// street-level collision like the buildings they replace. Their deep reveals
// sit entirely within the building footprint, backstopped by oak or bronze.
const stone=0xd6d0c3, basalt=0x818286, brass=0xbc9760, ebony=0x252928
const bronze=0x42605a, fir=0x91694f
const close=(a,b)=>Math.abs(a-b)<.05

export function yardStyle(f,w,b) {
  const east=f.nx>0, lateral=!f.nz
  if (lateral && close(Math.abs(f.x),8.5)) return ''
  if (f.x<=-16 && close(f.z,-16.8) && f.nz>0) return 'exchange'
  if (f.z>=-31.4 && f.z<-26 && f.nz>0 && w>8) return 'portico'
  if (Math.abs(f.x)>25 && w>10 && f.x*f.nx<0) return 'portico'
  if (f.nz>0 && b.x>19 && w>8 && f.z<-20) return 'portico'
  if (w<3.12) return 'service'
  if (f.nx*b.x>0 && lateral) return 'service'
  if (f.nz*b.z>0 && Math.abs(f.z)>22) return 'service'
  if (f.nx===0 && w>8 && Math.abs(f.z)>27 && b.tone%2) return 'portico'
  if (Math.abs(f.x)>14 && (b.tone+(east?1:0)+(f.nz>0?2:0))%4===1) return 'service'
  return ''
}

// Each radial voussoir has its own stone face, shaded reveal and slightly
// projecting outer edge. The rectangular spandrel is cut to the same arc.
function arch(f,w,tint,glassTile) {
  const r=Math.min(1.29,w*.37), spring=2.055
  const archRise=Math.min(1.064,r*.96)
  const point=(a,offset,z)=>f.pt((r+offset)*Math.cos(a),spring+(archRise+offset)*Math.sin(a),z)
  const outer=(a)=>f.pt((r+.24)*Math.cos(a),3.685,0)
  const n=13
  for (let i=0;i<n;i++) {
    const a=i*Math.PI/n,b=(i+1)*Math.PI/n
    const front=i===6?.206:.123, h=i===6?.319:.24
    const tintstone=i%4===0?0xe1d9cc:stone
    f.quad('stone',tint,point(a,.24,0),outer(a),outer(b),point(b,.24,0))
    f.quad('concrete',tintstone,point(a+.003,0,front),point(a+.003,h,front),point(b-.003,h,front),point(b-.003,0,front))
    f.quad('concrete',basalt,point(a,0,-.188),point(a,0,front),point(b,0,front),point(b,0,-.188))
    f.quad('stone',basalt,point(a,h,front),point(a,h,-.006),point(b,h,-.006),point(b,h,front))
    // Thin iron ring, with its glass fan centred behind the spokes.
    f.quad('iron',brass,point(a,-.069,-.116),point(a,0,-.116),point(b,0,-.116),point(b,-.069,-.116))
    if (i>0 && i%2===0) {
      const x=(r-.047)*Math.cos(a),y=spring+(archRise-.047)*Math.sin(a)
      f.beam([0,spring,-.109],[x,y,-.109],.021,bronze,'iron',4)
    }
  }
  for (const side of [-1,1]) {
    const outerHalf=(w/2-r-.24)
    f.plane(side*(w/2-outerHalf/2),3.685/2,0,outerHalf,3.685,tint,'stone')
    f.relief(side*(r+.12),spring/2,.091,.24,spring,.284,stone,'stone')
    f.relief(side*(r+.13),spring,.163,.38,.144,.31,stone,'concrete')
    f.relief(side*(r+.132),.241,.143,.37,.482,.273,basalt,'concrete')
    f.plane(side*(r+.12),1.083,.093,.089,.992,basalt,'stone')
    f.relief(side*r*.5,1.036,-.158,r,2.073,.058,tint,'timber',true)
    f.relief(side*r*.48,1.518,-.115,r-.163,.787,.07,ebony,'iron')
    f.plane(side*r*.48,1.513,-.108,r-.227,.692,stone,'pane',glassTile)
    f.plane(side*r*.48,1.513,-.094,.042,.711,bronze,'iron')
    for (let j=0;j<2;j++) {
      f.relief(side*r*.48,.478+j*.419,-.121,r-.185,.358,.058,fir,'timber')
      f.plane(side*r*.48,.478+j*.419,-.117,r-.268,.287,0x645449,'timber')
    }
    f.relief(side*.094,1.033,-.068,.039,.325,.064,brass,'iron',true)
  }
  f.relief(0,.084,.161,2*r+.12,.156,.37,basalt,'concrete')
  f.relief(0,1.08,-.079,.077,2.052,.13,bronze,'iron')
  f.relief(0,spring,-.065,r*2,.122,.18,bronze,'zinc')
  f.plane(0,spring+archRise*.5,-.187,r*2,archRise+.025,stone,'pane',glassTile)
  f.plane(0,spring+.039,-.054,.261,.109,brass,'iron')
}

function exchange(f,art,w,b,hero) {
  const n=Math.max(1,Math.round(w/3.81)), span=w/n
  const tint=hero ? 0xe0e1db : 0xbab9b1
  for (let j=0;j<n;j++) {
    const x=(j+.5-n/2)*span
    const bay=f.child(x,0)
    arch(bay,span,tint,art.windows.tiles[hero && j===1?5:8+(j+b.tone)%7])
    for (const side of [-1,1]) {
      const u=x+side*(span/2-.069)
      f.relief(u,1.864,.117,.146,3.65,.18,stone,'stone')
      f.relief(u,.336,.193,.178,.642,.213,basalt,'concrete')
      f.relief(u,3.473,.159,.215,.21,.188,stone,'concrete')
    }
  }
  f.relief(0,3.89,.045,w,.553,.337,stone,'stone')
  f.relief(0,3.583,.164,w+.064,.085,.214,stone,'concrete')
  f.relief(0,4.063,.31,w+.116,.214,.45,stone,'concrete')
  if (hero) {
    f.relief(0,3.797,.188,4.36,.437,.191,bronze,'iron')
    f.plane(0,3.799,.195,4.28,.394,stone,'sign',art.signs.tiles[9])
    for (const side of [-1,1]) gooseneck(f,side*1.05,4.2,.31,.2,true)
  }
}

function service(f,art,w,b) {
  const stoneTint=b.tone%2?0xc8c9c4:0xb0aead
  const mat=b.tone%2?'stone':'brick'
  const n=Math.max(1,Math.round(w/4.4)), span=w/n
  const shade=[0x526062,0x6c635e,0x435452][b.tone%3]
  f.plane(0,2.084,-.193,w,4.17,stoneTint,mat,null,[.37,.37,.89,.89])
  f.relief(0,3.643,.047,w,1.02,.283,stoneTint,mat)
  f.relief(0,4.027,.117,w+.032,.133,.31,basalt,'concrete')
  for (let i=0;i<n;i++) {
    const u=(i+.5-n/2)*span
    const cut=Math.min(3.33,span-.669)
    const g=f.child(u,0)
    // Slatted gilt shutters under a curved roller housing.
    g.plane(0,1.511,-.149,cut+.005,3.049,shade,'zinc',null,[.6,.6,.93,.93])
    for (let j=0;j<19;j++) {
      const y=.205+j*.145
      g.plane(0,y,-.137,cut,.025,0x313a39,'iron')
      g.plane(0,y+.021,-.13,cut,.017,0x808685,'iron')
    }
    g.relief(0,.159,-.081,cut,.144,.124,ebony,'iron')
    for (const side of [-1,1]) {
      const width=(span-cut)/2
      const x=side*(span-width)/2
      g.relief(x,1.555,.017,width,3.115,.25,stoneTint,mat)
      g.relief(x,.262,.094,width+.036,.527,.281,basalt,'concrete')
      g.relief(side*(cut/2-.033),1.537,-.046,.084,3.052,.174,ebony,'iron')
      g.relief(side*(cut/2-.034),2.949,.104,.177,.347,.23,shade,'iron')
      g.relief(side*cut*.32,.297,-.089,.199,.052,.063,brass,'iron')
    }
    g.relief(0,3.017,.109,cut+.084,.369,.295,shade,'zinc')
    g.relief(0,2.867,.139,cut+.133,.097,.351,ebony,'iron')
    g.plane(0,2.109,-.125,cut,1.49,0xffffff,'stain',art.grime.tiles[(b.tone+i)%7])
    if (cut>2.18 && i===0) {
      g.plane(-cut*.22,1.239,-.111,.658,.359,stone,'print',art.signs.tiles[20+b.tone%4])
    }
  }
}

export function buildYard(style,f,art,w,b) {
  if (style==='service') service(f,art,w,b)
  else exchange(f,art,w,b,style==='exchange')
}
