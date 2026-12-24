import * as THREE from 'three'

const ivory = '#dce0d2', gold = '#fcc365', cool = '#51e0db', tar = '#18232a'
const cityWhite = '#bdc8c3'

// The survey drawing is a single diffuse atlas. Paint follows the same
// footprints and site radii as the simulation. No overlaid coplanar polygons.
export function paintDeck(arena, city, quality) {
  const n = quality === 'low' ? 1024 : 2048
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = n
  let g = canvas.getContext('2d')
  if (!g) throw new Error('A 2D canvas is required for arena markings')
  g.setTransform(n / 74, 0, 0, n / 74, n / 2, n / 2)
  // Near the arrival camera a metre can fill hundreds of pixels. Reserve
  // a dense local decal instead of quadrupling the whole survey texture.
  const close = document.createElement('canvas')
  const pixels = quality === 'low' ? 512 : 1024
  close.width = close.height = pixels
  const center = city ? [-3,24.5] : [0,25.5]
  const detail = draw => {
    const old = g
    g = close.getContext('2d')
    if (!g) throw new Error('The arrival decal needs a 2D canvas')
    g.setTransform(pixels/8,0,0,pixels/8,(4-center[0])*pixels/8,(4-center[1])*pixels/8)
    draw()
    g = old
  }
  let state = 128825
  const random = () => (state = Math.imul(state, 1664525) + 1013904223 >>> 0) / 4294967296
  const rect = (x,z,w,d,c) => { g.fillStyle = c; g.fillRect(x-w/2,z-d/2,w,d) }
  function path(points, width, color, dash = []) {
    g.beginPath()
    g.setLineDash(dash)
    g.moveTo(points[0][0],points[0][1])
    for (let i = 1; i < points.length; i++) g.lineTo(points[i][0],points[i][1])
    g.lineWidth = width
    g.strokeStyle = color
    g.stroke()
    g.setLineDash([])
  }
  function stamp(str,x,z,w,h,c,angle=0) {
    g.save()
    g.translate(x,z)
    g.rotate(angle)
    g.scale(h/100,h/100)
    g.fillStyle = c
    g.font = '900 100px Arial, sans-serif'
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.fillText(str,0,0,100*w/h)
    g.restore()
  }
  function circle(x,z,r,weight,c,dash=[]) {
    g.beginPath()
    g.arc(x,z,r,0,2*Math.PI)
    g.strokeStyle = c
    g.lineWidth = weight
    g.setLineDash(dash)
    g.stroke()
    g.setLineDash([])
  }
  function grate(x,z,angle) {
    g.save()
    g.translate(x,z)
    g.rotate(angle)
    rect(0,0,2.66,.51,'#202b32')
    rect(0,0,2.57,.43,'#819097')
    rect(0,0,2.49,.34,'#111820')
    for(let i=-12;i<=12;i++) rect(i*.098,0,.042,.333,'#51636b')
    rect(0,0,2.54,.038,'#26343e')
    for(const i of [-1,1])rect(1.29*i,0,.053,.2,gold)
    g.restore()
  }
  function hatch(x,z,w,h,paint,angle=0) {
    g.save()
    g.translate(x,z)
    g.rotate(angle)
    rect(0,0,w,h,tar)
    const count=Math.floor(w/.46)
    for(let i=0;i<count;i++) {
      const p=(i-(count-1)*.5)*.46
      path([[p-.12,h*.42],[p+.12,-h*.42]],.17,paint)
    }
    g.restore()
  }
  function arrow(x,z,angle,c) {
    g.save()
    g.translate(x,z)
    g.rotate(angle)
    path([[-.58,-.24],[0,-.86],[.58,-.24]],.15,c)
    rect(0,.08,.16,1.62,c)
    g.restore()
  }

  if (city) {
    rect(0,0,74,74,'#444d59')
    // Worn junctions shared by pedestrians and the old maglev service lanes.
    for (const [x,z,w,d] of [[-3,27,66,7],[3,-28,65,7],[-31,2,6.5,55],[31,1,6.2,47],[-2.8,18,7.5,20],[.5,-15,7.1,20]]) {
      rect(x,z,w,d,'#353f4b')
      const alongX=w>d
      for(const side of [-1,1]){
        const a=alongX?0:side*(w*.5-.19), b=alongX?side*(d*.5-.19):0
        rect(x+a,z+b,alongX?w:.084,alongX?.084:d,'#9baaaa')
        for(const offset of [1.04,2.12]){
          const a=alongX?0:side*offset,b=alongX?side*offset:0
          rect(x+a,z+b,alongX?w:.25,alongX?.25:d,'#303944')
        }
      }
    }
    for(const [x0,x1,z] of [[-29,-11,27],[4,28,27],[-23,-6,-28],[11,27,-28]]) {
      for(const dz of [-.11,.11])rect((x0+x1)/2,z+dz,x1-x0,.106,'#d2a454')
    }
    for(const [x,z,angle,length] of [[3,-23.65,Math.PI,6.6],[-10,27,Math.PI/2,6.1],
      [6.8,27,Math.PI/2,6],[-31,-1,0,5.5],[31.2,-14,0,5.3],[.2,-5.8,0,5.9]]) {
      g.save(); g.translate(x,z); g.rotate(angle)
      for(let i=-4;i<=4;i++)rect(length*i/9,0,length/18,2.13,cityWhite)
      rect(0,1.48,length,.14,cityWhite)
      g.restore()
    }
    detail(()=>{
      for(let i=-4;i<=4;i++) rect(-3+.7*i,23,.35,2.13,cityWhite)
      rect(-3,24.48,6.3,.14,cityWhite)
      const x=-4,z=25.4
      circle(x,z,.59,.14,'#1a242d')
      circle(x,z,.57,.059,'#73838c')
      circle(x,z,.51,.041,'#111d25')
      circle(x,z,.465,.046,'#76828b',[.067,.035])
      circle(x,z,.405,.051,'#182128')
      circle(x,z,.35,.053,'#8a969b',[.034,.03])
      for(let i=-6;i<=6;i++)rect(x,z+i*.038,.44-Math.abs(i)*.022,.017,'#121d28')
      for(let i=0;i<8;i++){
        const angle=i*Math.PI/4
        circle(x+.574*Math.sin(angle),z+.574*Math.cos(angle),.019,.021,'#192630')
      }
      // Worn paint broken by flecks of exposed asphalt.
      g.globalCompositeOperation='destination-out'
      for(let i=0;i<2500;i++) rect(-6.2+random()*6.4,21.93+random()*2.63,
        .006+random()*.04,.006+random()*.022,'rgba(0,0,0,.66)')
    })
    for(const x of [-2.94,-3.15])rect(x,16.78,.094,9.3,'#e4ac49')
    arrow(-1.46,18.8,0,cityWhite)
    arrow(-4.65,19.7,Math.PI,cityWhite)
    arrow(-14,25.6,-Math.PI/2,cityWhite)
    arrow(12,28.3,Math.PI/2,cityWhite)
    for(const [x,z] of [[4,-27.6],[10.15,12.35],[-19.8,-3.5],[-32.1,11.15],[25.32,2.67]]) {
      circle(x,z,.58,.14,'#1e2931')
      circle(x,z,.574,.058,'#68727a')
      circle(x,z,.37,.058,'#1b242c')
      circle(x,z,.29,.055,'#798492',[.048,.074])
      for(let i=-4;i<=4;i++)rect(x,z+i*.046,.249,.022,tar)
    }
    // Hairline repair seams in the aggregate, kept below the street paint's contrast.
    for(let i=0;i<104;i++){
      let x=random()*72-36, z=random()*72-36
      const pts=[[x,z]]
      const dx=random()-.5,dz=random()-.5
      for(let j=0;j<10;j++){
        x+=dx+(random()-.5)*.33;z+=dz+(random()-.5)*.33
        pts.push([x,z])
      }
      path(pts,.023,'rgba(12,17,24,.5)')
    }
  } else {
    rect(0,0,74,74,'#515f69')
    const plates=['#586773','#4b5965','#53636e','#4f606b','#546570']
    for(let i=-10;i<10;i++)for(let j=-13;j<13;j++) {
      const x=i*4+2,z=j*3+1.5
      rect(x,z,3.94,2.94,plates[Math.floor(random()*plates.length)])
      const rim=[[x-1.95,z-1.34],[x-1.81,z-1.47],[x+1.81,z-1.47],[x+1.95,z-1.34],
        [x+1.95,z+1.34],[x+1.81,z+1.47],[x-1.81,z+1.47],[x-1.95,z+1.34],[x-1.95,z-1.34]]
      path(rim,.059,'#28343f')
      path(rim.slice(0,4),.021,'#8594a0')
      for(const a of [-1,1]) for(const b of [-1,1]) {
        rect(x+a*1.79,z+b*1.28,.107,.107,'#263541')
        rect(x+a*1.79,z+b*1.28,.043,.043,'#9ea9b1')
      }
      if(random()<.25) {
        rect(x-1.26,z+1.26,.62,.046,'#92989b')
        rect(x-1.25,z+1.15,.68,.05,'#27343b')
        rect(x-.85,z+1.15,.055,.05,gold)
      }
    }
    for(const side of [-1,1]){
      const a=side*2.79
      path([[a,35.5],[a,15.8],[a+side*1.04,14.74],[side*7,14.74]],.105,'#e1ab59')
      path([[a-side*.16,35.5],[a-side*.16,15.9]],.047,ivory)
      path([[a,-35.5],[a,-26.8],[side*7,-26.8]],.115,ivory)
      for(const x of [side*3.13,side*31.8]) {
        for(let j=0;j<22;j++){
          const z=-32+j*3
          rect(x,z,.19,.63,'#27323c')
          rect(x,z,.096,.47,j%4===0?gold:'#a4d8d7')
        }
      }
      for(const z of [28.8,-29.4]){
        path([[side*4,z],[side*25,z]],.111,'#c8d5d6',[2.3,.64])
        path([[side*4,z+.2],[side*25,z+.2]],.065,'#e59a3c')
      }
      for(const z of [-7,10,23,-21])hatch(side*10.8,z,2.3,.39,gold)
    }
    detail(()=>{
      for (const side of [-1,1]){
        const x=side*1.76
        arrow(x,25.52,side*Math.PI/2,ivory)
        stamp(side===-1?'A':'B',x,26.71,1.2,1.12,side===-1?gold:cool)
        rect(side*2.79,25.52,.105,7.42,'#dfae5b')
        rect(side*2.63,25.52,.047,7.42,ivory)
        for(let i=0;i<9;i++) rect(side*2.47,23.45+i*.42,.062,i%4===0?.18:.08,'#c8d1c5')
      }
      stamp('01',0,25.95,1.83,1.68,'#d6e2de')
      stamp('TRANSFER',0,24.97,2.16,.385,'#c3d0cb')
      // Narrow, straight voids left by the bridges of an industrial stencil.
      g.globalCompositeOperation='destination-out'
      rect(0,25.95,1.97,.021,'#000')
      for(let i=0;i<1550;i++)rect(-2.7+random()*5.4,24.81+random()*2.55,
        .009+random()*.054,.003+random()*.014,'rgba(0,0,0,.7)')
    })
    stamp('02',0,-27.35,1.97,1.72,ivory,Math.PI)
    hatch(0,22.22,5.51,.35,'#ebb34c')
    hatch(0,-15.36,5.5,.32,'#ebb34c')
    for(const [x,z] of [[-23.3,21.5],[18.27,8.63],[28.12,-19.5],[-17.09,3.1]]){
      hatch(x,z,3,.4,gold)
    }
  }
  for(const [x,z,a] of [[-6.98,25.4,1],[8,26,0],[-3.48,20.2,1],[4.62,-26.8,0],[-10,14.9,0],
    [-29.5,-11,1],[-17.6,-5.5,0],[3,-5.6,0],[28.2,-10.2,1],[18.5,13,0],[-32.6,18.6,1],
    [28.5,23.1,0],[10.54,-13.7,1],[-28,27,0],[15.3,2.48,0]]) grate(x,z,a*Math.PI*.5)

  for(const {id,x,z,r} of arena.sites) {
    const paint=id==='A'?gold:cool
    circle(x,z,r-.08,.185,paint)
    circle(x,z,r-.38,.059,ivory,[.6,.42])
    circle(x,z,1.96,.067,paint)
    stamp(id,x,z+.09,2.6,3.56,paint)
    for(let j=0;j<8;j++){
      const a=j*Math.PI*.25
      const dx=Math.sin(a),dz=Math.cos(a)
      path([[x+dx*(r-.58),z+dz*(r-.58)],[x+dx*r,z+dz*r]],.135,paint)
    }
  }
  // Worn edges, skid scuffs, rivulets and tiny chips cut into the paint.
  for(let i=0;i<10900;i++){
    const x=random()*74-37,z=random()*74-37
    const size=.012+random()*.068
    rect(x,z,size*(.7+random()*2.4),size,random()<.72?'rgba(21,28,36,.38)':'rgba(193,207,201,.18)')
  }
  const atlas=new THREE.CanvasTexture(canvas)
  atlas.name=city?'Rain / street markings':'Aphelion / flight-deck markings'
  atlas.colorSpace=THREE.SRGBColorSpace
  atlas.anisotropy=4
  atlas.needsUpdate=true
  const stencil=new THREE.CanvasTexture(close)
  stencil.name=city?'Rain / crosswalk paint':'Aphelion / transfer stencil'
  stencil.colorSpace=THREE.SRGBColorSpace
  stencil.anisotropy=8
  return { atlas, stencil, center }
}
