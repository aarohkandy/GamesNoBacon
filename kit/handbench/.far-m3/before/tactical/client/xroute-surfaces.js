import * as T from 'three'

// World-scale machining, pressed ribs, water marks and small tool scratches.
// Pack a height-derived normal separately from the brushed-metal roughness.
function brushed(low) {
  const size = low ? 96 : 192
  const height = new Float32Array(size*size)
  const albedo = new Uint8ClampedArray(4*size*size)
  const normal = new Uint8Array(4*size*size), finish = new Uint8Array(4*size*size)
  let seed = 37843
  const random = () => (seed = Math.imul(seed,1664525)+1013904223>>>0)/4294967296
  const index = (x,y) => ((y+size)%size)*size+(x+size)%size
  for (let y=0;y<size;y++) {
    const streak = random()*.25
    for (let x=0;x<size;x++) {
      const u = 2*Math.PI*x/size, v = 2*Math.PI*y/size
      const i = index(x,y)
      const grain = random()*.4+streak
      const damp = Math.sin(3*u+Math.sin(5*v))*Math.cos(3*v+Math.sin(2*u))
      height[i] = grain+.75*damp+(y%(size/6)===0 ? -.42 : 0)
      const rough = 157+42*grain+61*damp
      const patina=225+26*grain+16*damp+7*Math.cos(17*u+Math.sin(v*4))
      albedo.set([patina,patina,patina,255],4*i)
      finish.set([205,rough,225,255],i*4)
    }
  }
  for (let i=0;i<22;i++) {
    const x = Math.floor(random()*size), y = Math.floor(random()*size)
    const length = size*(.03+.1*random())
    for (let j=0;j<length;j++) {
      const i=index(x+j,y+Math.floor(j*.25))
      height[i]-=.7
      albedo.set([181,185,189,255],4*i)
    }
  }
  for (let y=0;y<size;y++) for (let x=0;x<size;x++) {
    const dx = height[index(x-1,y)]-height[index(x+1,y)]
    const dy = height[index(x,y-1)]-height[index(x,y+1)]
    normal.set([128+dx*29,128+dy*29,251,255],index(x,y)*4)
  }
  function texture(bytes) {
    const t = new T.DataTexture(bytes,size,size,T.RGBAFormat)
    t.wrapS = t.wrapT = T.RepeatWrapping
    t.magFilter = T.LinearFilter
    t.minFilter = T.LinearMipmapLinearFilter
    t.generateMipmaps = true
    t.anisotropy = low ? 1 : 4
    t.needsUpdate = true
    return t
  }
  return { map:texture(new Uint8Array(albedo.buffer)), normalMap:texture(normal),roughnessMap:texture(finish) }
}

// Four signs on a small shared sheet. Words remain legible in the dark even
// when the camera is below the landing or directly facing a stair riser.
function signs(city,low) {
  const canvas = document.createElement('canvas')
  const scale = low ? .5 : 1
  canvas.width = 1024*scale
  canvas.height = 768*scale
  const c = canvas.getContext('2d')
  c.scale(scale,scale)
  const rows = city ? [
    ['02','RELAY  CLUB','NIGHT SERVICE      /      LEVEL  02'],
    ['B','CONCOURSE','BALCONY      /      WEST EXIT'],
    ['19','AFTER  HOURS','UPLINK   7.19      /      LISTENING'],
    ['01','EAST  QUAY','STREET      /      ACCESS']
  ] : [
    ['07','HULL  RAIL','PORT SIDE      /      ACCESS  07'],
    ['A','TURBINE','OVERLOOK      /      PORT SIDE'],
    ['K','KESTREL','RESCUE   061      /      INBOUND'],
    ['01','PRESSURE  DOOR','LOWER TRACK      /      CLEAR']
  ]
  for (let i=0;i<4;i++) {
    const [id,main,sub] = rows[i], y = 192*i
    const accent = city ? ['#ff769e','#9dfff1','#ffab68','#9dfff1'][i] : i%2 ? '#8eeaff' : '#ffc36a'
    c.fillStyle = city ? '#0e192c' : '#152330'
    c.fillRect(0,y,1024,192)
    c.fillStyle = accent
    c.fillRect(13,y+11,169,170)
    c.fillRect(201,y+13,800,3)
    c.fillStyle = '#09111e'
    c.textAlign='center'
    c.font='900 117px Arial, sans-serif'
    c.fillText(id,97,y+137,145)
    c.textAlign='left'
    c.fillStyle='#ecfbff'
    c.font='900 98px Arial, sans-serif'
    c.fillText(main,205,y+115,761)
    c.fillStyle=accent
    c.font='bold 34px monospace'
    c.fillText(sub,211,y+164,735)
    for (let j=0;j<7;j++) c.fillRect(933+10*j,y+134,5,29)
  }
  const t = new T.CanvasTexture(canvas)
  t.colorSpace = T.SRGBColorSpace
  t.anisotropy = low ? 1 : 4
  return t
}

function feather() {
  const n = 64
  const data = new Uint8Array(n*n*4)
  for(let y=0;y<n;y++) for(let x=0;x<n;x++) {
    const r = Math.hypot((x+.5)/n-.5,(y+.5)/n-.5)*2
    data.set([255,255,255,255*Math.pow(Math.max(0,1-r*r),2.8)],4*(x+n*y))
  }
  const t = new T.DataTexture(data,n,n)
  t.minFilter = t.magFilter = T.LinearFilter
  t.needsUpdate = true
  return t
}

export function routeMaterials(city,low) {
  const maps = brushed(low)
  const pbr = (metalness,roughness,strength) => new T.MeshStandardMaterial({
    ...maps, metalness, roughness, normalScale: new T.Vector2(strength,strength), vertexColors:true
  })
  const light = value => new T.MeshBasicMaterial({
    vertexColors:true, color:new T.Color(value,value,value)
  })
  const glow = feather()
  return {
    steel:pbr(.59,.63,.36), trim:pbr(.75,.45,.24), shell:pbr(.34,.69,.46),
    led:light(2.3), pulse:light(1.9),
    signs:new T.MeshBasicMaterial({ map:signs(city,low),vertexColors:true,toneMapped:false }),
    glow:new T.MeshBasicMaterial({ map:glow, vertexColors:true, transparent:true, opacity:.36,
      blending:T.AdditiveBlending, depthWrite:false }),
    shade:new T.MeshBasicMaterial({ map:glow, vertexColors:true, transparent:true, opacity:.7, depthWrite:false })
  }
}

export function placard(f,u,y,v,width,index) {
  const h = width*3/16
  const lo = 1-(index+1)/4+.003, hi = 1-index/4-.003
  f.box(u,y,v-.039,width+.066,h+.066,.078,0x121a22)
  f.face(u,y,v+.003,width,h,0xffffff,'signs',[0,lo,1,lo,1,hi,0,hi])
}

export function spill(f,x,y,z,w,d,color=0x000000) {
  const p = (u,v) => f.p(x+w*u*.5,y,z+d*v*.5)
  f.quad(color ? 'glow' : 'shade',color,p(-1,1),p(1,1),p(1,-1),p(-1,-1),[0,0,1,0,1,1,0,1])
}
