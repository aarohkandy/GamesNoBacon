import * as T from 'three'

export const iron = 0x27383a, ivory = 0xe1d7b6, ochre = 0xb47841, oxide = 0x922f21
export const gold = [4.5, 1.76, .41], cold = [.52, 1.2, 1.6]

export function seeded(seed) {
  return () => {
    seed = Math.imul(seed, 1664525) + 1013904223 | 0
    return (seed >>> 0) / 4294967296
  }
}

function relief() {
  const n = 128, data = new Uint8Array(n * n * 4), rnd = seeded(111)
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const x = i * Math.PI / 64, y = j * Math.PI / 64
    const wave = Math.sin(x * 2 + Math.sin(y * 3)) + Math.cos(y * 5 - x * 3) + .6 * Math.sin(x * 9 + y * 17)
    const k = (j * n + i) * 4
    data[k] = 127 + 66 * Math.sin(x * 3 + y * 15 + wave) + 48 * (rnd() - .5)
    data[k + 1] = 147 + wave * 29 + 41 * (rnd() - .5)
    data[k + 2] = 124 + 66 * Math.cos(x * 9 - y * 27 + wave) + 54 * (rnd() - .5)
    data[k + 3] = 255
  }
  const tex = new T.DataTexture(data, n, n)
  tex.wrapS = tex.wrapT = T.RepeatWrapping
  tex.magFilter = T.LinearFilter
  tex.minFilter = T.LinearMipmapLinearFilter
  tex.generateMipmaps = tex.needsUpdate = true
  return tex
}

function painted(w, h, draw) {
  if (typeof document === 'undefined') return null
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')
  if (!ctx) return null
  draw(ctx)
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 4
  return map
}

// Static details are transformed once into a handful of indexed surfaces.
// Project the scanned stone, timber and enamel in metres along each face.
export function workshop(parent, quality) {
  const high = quality === 'high'
  const textures = new Set(), geometry = new Set(), materials = new Map()
  const scans = new Map()
  // A moving or switchable assembly has a separate set of batches. Its
  // materials and textures are still shared with the fixed architecture.
  const groups = new Map()
  let target = parent
  function assembly(name,draw) {
    const group = new T.Group()
    group.name = name
    const previous = target
    previous.add(group)
    target = group
    draw()
    target = previous
    return group
  }
  const water = relief()
  textures.add(water)
  const tint = color => Array.isArray(color) ? new T.Color().fromArray(color) : new T.Color(color)
  const remember = map => { if (map) textures.add(map); return map }
  function finish(key, roughness, metalness, tile = '', scale = 1, wet = false) {
    if (tile && !scans.has(tile) && typeof document !== 'undefined') {
      const map = new T.TextureLoader().load(new URL('../../assets/models/' + tile + '.jpg', import.meta.url).href)
      map.wrapS = map.wrapT = T.MirroredRepeatWrapping
      map.colorSpace = T.SRGBColorSpace
      map.anisotropy = high ? 5 : 2
      scans.set(tile, remember(map))
    }
    const map = scans.get(tile) || null
    const mat = new T.MeshStandardMaterial({
      vertexColors: true, map, roughness, metalness,
      roughnessMap: wet ? water : null, bumpMap: wet ? water : high ? map : null,
      bumpScale: wet ? .016 : .037,
    })
    mat.userData.metres = scale
    materials.set(key, mat)
  }
  finish('iron', .4, .52)
  finish('cloth', .89, 0, 'boat-enamel', 2.28)
  finish('brass', .31, .71, 'boat-brass', .66)
  finish('timber', .54, .035, 'boat-deck', 2.65)
  finish('brick', .68, .03, 'city-brick', 4.5)
  finish('stone', .62, .035, 'city-stone', 3.3)
  finish('planks', .46, .12, 'boat-deck', 2.65, true)
  finish('paving', .49, .08, 'city-stone', 3.1, true)
  finish('paint', .53, .1, 'boat-enamel', 1.95)
  materials.set('lit', new T.MeshBasicMaterial({ vertexColors:true }))
  const pane = remember(painted(256,256,ctx=>{
    const glass=ctx.createRadialGradient(154,91,9,131,117,174)
    glass.addColorStop(0,'#fffdf6')
    glass.addColorStop(.54,'#dbd0b7')
    glass.addColorStop(1,'#715543')
    ctx.fillStyle=glass
    ctx.fillRect(0,0,256,256)
    const rnd=seeded(713)
    for(let j=0;j<700;j++){
      const x=rnd()*256,y=rnd()*256
      ctx.fillStyle=j%2?'#fffcdf1d':'#3c312a1c'
      ctx.fillRect(x,y,.7+rnd(),1+31*rnd()**6)
    }
    for(let j=0;j<10;j++){
      ctx.fillStyle='#33262365'
      ctx.fillRect(rnd()*227,232-rnd()**3*45,6+18*rnd(),71)
    }
  }))
  materials.set('window',new T.MeshBasicMaterial({map:pane, vertexColors:true}))
  materials.set('glass', new T.MeshStandardMaterial({
    vertexColors:true, roughness:.17, metalness:.5, opacity:.44, transparent:true,
    depthWrite:false, side:T.DoubleSide, forceSinglePass:true,
  }))
  const radial = (...stops) => remember(painted(128, 128, ctx => {
    const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64)
    for (const [t, c] of stops) g.addColorStop(t, c)
    ctx.fillStyle = g
    ctx.fillRect(0, 0, 128, 128)
  }))
  const shadow = radial([0, '#000000cf'], [.52, '#0000007d'], [1, '#00000000'])
  materials.set('shadow', new T.MeshBasicMaterial({ map: shadow, transparent:true, depthWrite:false }))
  const glow = radial([0, '#ffffffe7'], [.15, '#ffde9d73'], [.48, '#ffd19722'], [1, '#ffbb8000'])
  const flare = new T.SpriteMaterial({
    color: 0xffb369, map: glow, transparent:true, opacity:.78, depthWrite:false, blending:T.AdditiveBlending,
  })
  function halo(x,y,z,size) {
    if (!glow) return
    const orb = new T.Sprite(flare)
    orb.scale.setScalar(size)
    orb.position.set(x,y,z)
    parent.add(orb)
  }
  function add(key, color, g, x, y, z, rotation = null) {
    if (!groups.has(target)) groups.set(target,new Map())
    const bins=groups.get(target)
    const mat = materials.get(key)
    if (!bins.has(mat)) bins.set(mat, {p:[],n:[],uv:[],c:[],i:[]})
    const {p,n,uv,c,i} = bins.get(mat)
    const start = p.length / 3, rgb = tint(color), size = mat.userData.metres
    if (rotation) g.applyQuaternion(rotation.isQuaternion ? rotation : new T.Quaternion().setFromEuler(new T.Euler(...rotation)))
    g.translate(x,y,z)
    const a = g.attributes
    for (let j = 0; j < a.position.count; j++) {
      const px=a.position.getX(j), py=a.position.getY(j), pz=a.position.getZ(j)
      const nx=a.normal.getX(j), ny=a.normal.getY(j), nz=a.normal.getZ(j)
      p.push(px,py,pz)
      n.push(nx,ny,nz)
      const ao = size ? (.89 + ny * .11) * (.74 + .26 * Math.min(1, Math.max(0,py*3 + ny))) : 1
      c.push(rgb.r * ao,rgb.g * ao,rgb.b * ao)
      if (!size || g.type !== 'BoxGeometry') uv.push(a.uv.getX(j),a.uv.getY(j))
      else uv.push((Math.abs(nx) > .7 ? pz : px) / size, (Math.abs(ny) > .7 ? pz : py) / size)
    }
    if (g.index) for (const k of g.index.array) i.push(start + k)
    else for (let k=0;k<a.position.count;k++) i.push(start+k)
    g.dispose()
  }
  const box = (key,c,x,y,z,w,h,d,r=null) => add(key,c,new T.BoxGeometry(w,h,d),x,y,z,r)
  const post = (key,c,x,y,z,r,h,top=r,sides=12) => add(key,c,new T.CylinderGeometry(top,r,h,sides),x,y,z)
  const ball = (key,c,x,y,z,a,b=a,d=a) => add(key,c,new T.SphereGeometry(1,10,7).scale(a,b,d),x,y,z)
  function rod(key,c,a,b,r,n=8) {
    const v = new T.Vector3(...b).sub(new T.Vector3(...a))
    const g = new T.CylinderGeometry(r,r,v.length(),n)
    const q = new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),v.normalize())
    add(key,c,g,(a[0]+b[0])*.5,(a[1]+b[1])*.5,(a[2]+b[2])*.5,q)
  }
  function rope(key,c,points,r,segments = 15) {
    const spline = new T.CatmullRomCurve3(points.map(v=>new T.Vector3(...v)))
    add(key,c,new T.TubeGeometry(spline,segments,r,6),0,0,0)
  }
  function shade(x,z,w,d) {
    if (shadow) add('shadow',0xffffff,new T.PlaneGeometry(w,d),x,.005,z,[-Math.PI/2,0,0])
  }
  function sign(text,x,y,z,w,h,yaw=0,paper=false) {
    const map = remember(painted(768,160,ctx=>{
      ctx.fillStyle = paper ? '#c0a675' : '#153333'
      ctx.fillRect(0,0,768,160)
      ctx.strokeStyle = paper ? '#493527' : '#bea779'
      ctx.lineWidth = 4
      ctx.strokeRect(8,8,752,144)
      ctx.lineWidth = 1
      ctx.strokeRect(16,16,736,128)
      ctx.fillStyle = paper ? '#392519' : '#ffe0a9'
      ctx.font = 'bold 84px Georgia, serif'
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillText(text,384,85,700)
      const random = seeded(673)
      ctx.fillStyle = '#0d181b32'
      for (let i=0;i<2600;i++) ctx.fillRect(random()*768,random()*160,random()*3,random()*1.8)
    }))
    if (!map) return
    const key = 'sign/' + materials.size
    materials.set(key, new T.MeshStandardMaterial({map, roughness:.54, metalness:.11, emissiveMap:map, emissive:0x584a37}))
    add(key,0xffffff,new T.PlaneGeometry(w,h),x,y,z,[0,yaw,0])
  }
  function flush() {
    for (const [output,bins] of groups) for (const [mat,bin] of bins) {
      const g = new T.BufferGeometry()
      g.setIndex(bin.i)
      for (const [key,arr] of Object.entries({position:bin.p,normal:bin.n,color:bin.c,uv:bin.uv})) {
        g.setAttribute(key,new T.Float32BufferAttribute(arr,key==='uv'?2:3))
      }
      g.computeBoundingSphere()
      geometry.add(g)
      const mesh = new T.Mesh(g,mat)
      mesh.name = 'South Quay / ' + [...materials].find(([,value]) => value === mat)[0]
      output.add(mesh)
    }
    groups.clear()
  }
  function dispose() {
    geometry.forEach(g=>g.dispose())
    textures.forEach(t=>t.dispose())
    materials.forEach(m=>m.dispose())
    flare.dispose()
    groups.clear()
  }
  return { assembly,add,box,post,ball,rod,rope,shade,sign,halo,flush,dispose,water }
}
