import * as THREE from 'three'
import { District } from './scenery-mesh.js'
import { lancet } from './skyline-station.js'

const tau = Math.PI*2
const brass = 0xb49354, green = 0x608b80, iron = 0x242e33, flint = 0x827d73
const v = (x,y,z) => new THREE.Vector3(x,y,z)
const at = (angle,r,z=0) => v(Math.cos(angle)*r,Math.sin(angle)*r,z)
const centre = v(0,25.27,46.55)

// A series of shallow polygonal drums, connected by an ogee roof. The ribs
// are real structure so they break up the horizontal reflections in the road.
function dome(f, low) {
  const n = low ? 24 : 36
  const pt = (angle,r,y) => [Math.sin(angle)*r,y,Math.cos(angle)*r - 8]
  const point = (angle,r,y) => f.pt(...pt(angle,r,y))
  const sections = [
    [7.71,8.06],[8.11,8.39],[8.41,8.39],[8.63,7.92],[10.21,7.92],[10.45,8.19],
    [10.74,8.19],[10.96,8.04],[11.85,7.96],[13.51,7.22],[14.94,5.95],
    [16.21,4.16],[16.73,2.85],[17.25,2.17],[17.57,2.31],[17.85,2.2],
    [18.52,1.68],[18.86,1.18],[19.13,.84]
  ]
  const greens = [0x648e82,0x4b756e,0x69877f,0x66817a,0x486862]
  const glass = [0x345362,0x527580,0x4e706d,0x89683f,0x385873]
  for (let i = 0; i < n; ++i) {
    const a = i*tau/n, b = (i+1)*tau/n
    for (let j = 1; j < sections.length; ++j) {
      const [y0,r0] = sections[j-1], [y1,r1] = sections[j]
      const bronze = greens[(i*17+j%3)%greens.length]
      const pane = j === 4 || j === 16 || (j >= 9 && j <= 12 && i%3 !== 0)
      const material = pane ? 'lit' : 'bronze'
      const color = pane ? (j === 4 ? (i%4 ? 0x90673e : 0x4f5968) :
        j === 16 ? 0xdfb167 : glass[(i*17+j)%glass.length]) : [2,6,14].includes(j) ? brass : bronze
      f.quad(material,color,point(a,r0,y0),point(b,r0,y0),point(b,r1,y1),point(a,r1,y1),
        null,pane ? [.35,.44,.85,.71] : [.7,.85,1,.9])
      if (j === 4 || j === 16 || (i%2 === 0 && j >= 8 && j <= 13)) {
        f.beam(pt(a,r0+.02,y0),pt(a,r1+.02,y1),j===4 ? .12 : .065,iron,'bronze',4)
      }
      if (!low && [9,10,11,12].includes(j)) {
        f.beam(pt(a,r1+.025,y1),pt(b,r1+.025,y1),.036,iron,'bronze',4)
      }
    }
    if (i%3 === 0) {
      f.beam(pt(a,8.22,10.54),pt(a,8.22,11.93),.08,iron,'bronze')
      f.beam(pt(a,8.22,11.84),pt(a+3*tau/n,8.22,11.84),.05,brass,'bronze')
    }
  }
}

// Rock-faced stone to shoulder height: no two blocks the same size, tone or projection.
function rustication(base) {
  let seed = 31
  const rand = () => (seed = (Math.imul(seed,1664525)+1013904223)>>>0)/4294967296
  for (let row = 0; row < 4; ++row) {
    for (let u = -18.6; u < 18.55;) {
      const w = Math.min(.9+rand()*.9, 18.6-u), tint = [0x8a8376,0x6f695e,0x948b7b,0x7a7265,0x615c54][Math.floor(rand()*5)]
      // The doorway stays clear.
      if (Math.abs(u+w/2) > 1.5) {
        // Only the face and the weathered top of each block can be seen.
        const l = u+.018, r = u+w-.018, foot = .02+row*.46, head = foot+.42, out = .2+rand()*.14
        const shade = row < 1 ? 0x55514a : tint
        base.quad('trim',shade,base.pt(l,foot,out),base.pt(r,foot,out),base.pt(r,head,out),base.pt(l,head,out))
        base.quad('trim',shade,base.pt(l,head,out),base.pt(r,head,out),base.pt(r,head+.02,.02),base.pt(l,head+.02,.02))
      }
      u += w
    }
  }
  base.relief(0,1.98,.4,37.3,.16,.42,0x9a9384,'trim')
}

// A plank door a person could walk through, under a stone arch, with a lamp on each side of it.
function doorway(base) {
  lancet(base,0,3.62,2.1,3.4,false,3,true)
  base.plane(0,1.68,.06,2.2,3.36,0x1d1813,'trim')
  for (let k = 0; k < 8; ++k) {
    const u = -.875+k*.25
    base.relief(u,1.62,.1+(k%3)*.008,.232,3.02,.07,[0x4a3626,0x3f2e21,0x55402d][(k*5)%3],'trim')
  }
  for (const y of [.62,1.9,2.9]) base.relief(0,y,.13,1.98,.09,.04,iron,'bronze')
  for (const u of [-.09,.09]) base.relief(u,1.24,.17,.05,.22,.06,brass,'bronze')
  for (const s of [-1,1]) {
    base.relief(s*1.18,1.66,.42,.34,3.32,.44,0x8e8678,'trim')
    base.relief(s*1.18,.3,.48,.44,.6,.5,0x6f695e,'trim')
    base.beam([s*1.55,2.62,.2],[s*1.55,3.02,.62],.028,iron,'bronze')
    base.relief(s*1.55,3.12,.74,.2,.27,.22,0xffb86a,'lit',true)
    base.plane(s*1.55,3.3,.8,.3,.09,iron,'bronze')
    // The lantern's glazing bars, so that it is a lamp and not a pale square.
    base.plane(s*1.55,3.12,.752,.022,.27,iron,'bronze')
    base.plane(s*1.55,3.1,.753,.2,.022,iron,'bronze')
  }
  base.relief(0,3.46,.52,2.9,.3,.56,0x9a9384,'trim')
  for (let step = 0; step < 2; ++step) base.relief(0,.08+(1-step)*.15,.58+step*.3,2.5+step*.34,.16,.62+step*.3,0x716b60,'trim')
}

// `frame` draws the masonry, which wears the houses' materials; `glass` the dome, which does not.
function conservatory(frame, glass, low) {
  const f = frame(0,38.55,0,-1)
  f.relief(0,3.98,-.61,37.18,7.96,14.7,0x97806e,'brick',true)
  for (const y of [.82,3.23,7.71]) {
    f.relief(0,y,-.186,37.42,.31,15.23,flint,'trim',true)
    f.relief(0,y-.246,-.21,37.34,.16,15.18,iron,'bronze',true)
  }
  const base = f.child(0,-.6)
  if (low) base.relief(0,1,.3,37.3,1.96,.34,0x7a7265,'trim')
  else rustication(base)
  for (let i = -6; i <= 6; ++i) {
    const x = i*2.79
    if (i) {
      // Three rooms have someone still in them; the rest are dark leaded glass.
      const lit = i === -4 || i === -1 || i === 3
      lancet(base,x,2.02,1.72,5.31,lit,3,low,true)
    } else doorway(base)
    // Stepped buttresses with weathered caps.
    const at = x+1.4
    base.relief(at,1.9,.74,.6,3.8,.76,0x8b8477,'trim')
    base.relief(at,5.25,.48,.46,2.9,.5,0x7e786c,'trim')
    for (const [y,v,w,h] of [[3.8,.78,.72,.2],[6.7,.54,.62,.18]]) {
      base.quad('trim',0x676157,base.pt(at-w/2,y,v),base.pt(at+w/2,y,v),base.pt(at+w/2-.08,y+h*2.2,.06),base.pt(at-w/2+.08,y+h*2.2,.06))
      base.plane(at,y-h/2,v+.02,w+.06,h,0x9a9384,'trim')
    }
    if (i%4 === 2) {
      // Iron downpipe and its hopper head.
      base.beam([at-.52,7.5,.14],[at-.52,.3,.14],.07,iron,'bronze')
      base.relief(at-.52,7.56,.27,.36,.3,.27,iron,'bronze',true)
    }
  }
  for (const s of [-1,1]) {
    const wing = f.child(s*12.32,0)
    wing.relief(0,7.12,.28,4.19,14.24,6.8,0xaca797,'brick',true)
    wing.relief(0,13.64,.58,4.79,.55,7.26,flint,'trim',true)
    const gallery = wing.child(0,.292)
    for (const x of [-.84,.84]) {
      lancet(gallery,x,8.36,1.17,4.68,true,2,low,true)
      gallery.relief(x*1.96,7.04,.194,.476,14.1,.285,flint,'trim')
    }
    for (const [v,y,w,h] of [[.34,8.16,4.67,.3],[.33,14.49,3.58,.65],[.19,15.22,2.91,.92]]) {
      wing.relief(0,y,v,w,h,5.81,green,'bronze',true)
    }
    wing.relief(0,15.96,-.44,1.71,.61,4.33,0x4a665b,'bronze',true)
    wing.beam([0,16,-2.56],[0,19.79,-2.56],.099,brass,'bronze')
    wing.relief(0,18.49,-2.31,.465,.62,.54,0xffc486,'lit',true)
    // Cast-iron flying struts tie the side towers to the dome.
    for (const z of [-2.41,-5.34]) {
      f.beam([s*12.3,14.93,z],[s*5.48,10.2,z],.15,green,'bronze')
      f.beam([s*12.3,10.08,z],[s*5.48,10.2,z],.155,iron,'bronze')
      for (let i = 0; i < 5; ++i) {
        f.beam([s*(6.33+i),10.23,z],[s*(6.33+i),10.83+.68*i,z],.077,brass,'bronze')
      }
    }
  }
  dome(glass(0,38.55,0,-1),low)
}

function wheel(parent, name, radius, tube, studCount, finish, low, accents = false) {
  const set = new District(), sides = low ? 5 : 7
  function band(r,thickness,color,offset=0) {
    const torus = new THREE.TorusGeometry(r,thickness,sides,low ? 40 : 64)
    set.shape(torus,color,v(0,0,offset),v(1,1,1))
    torus.dispose()
  }
  band(radius,tube,green)
  band(radius-.31,tube*.54,brass,.04)
  for (let i = 0; i < studCount; ++i) {
    const a = tau*i/studCount, cardinal = i%(studCount/4) === 0
    const size = cardinal ? .43 : .133
    set.span(at(a,radius-.39),at(a,radius+size),cardinal ? .093 : .06,brass,5)
    if (cardinal) {
      set.stone(Math.cos(a)*radius,Math.sin(a)*radius,0,.32,.32,.33,brass,0,0)
      for (const side of [-1,1]) {
        set.span(at(a+side*.114,radius),at(a,radius+.536),.071,brass,4)
      }
    }
  }
  if (accents) {
    for (const side of [-1,1]) {
      set.span(v(0,side*(radius-.25),0),v(0,side*(radius+1.25),0),.128,brass,8)
      set.span(v(-.672,side*radius,0),v(0,side*(radius+1.15),0),.077,brass,4)
      set.span(v(.672,side*radius,0),v(0,side*(radius+1.15),0),.077,brass,4)
    }
  }
  const mesh = set.finish(parent,name)
  mesh.material.dispose()
  mesh.material = finish
  return mesh
}

export function buildObservatory(frame, scene, low, masonry = frame) {
  conservatory(masonry,frame,low)
  const group = new THREE.Group()
  group.name = 'Blackwater / Vesper observatory'
  group.position.copy(centre)
  group.rotation.z = .28
  scene.add(group)
  const bronze = new THREE.MeshStandardMaterial({
    vertexColors:true, roughness:.293, metalness:.63, envMapIntensity:1.35
  })
  const fixed = wheel(group,'Vesper / declination',7.26,.215,32,bronze,low,true)
  fixed.rotation.y = -.25
  const outer = wheel(group,'Vesper / longitude',6.12,.184,24,bronze,low)
  const orbit = wheel(group,'Vesper / ecliptic',4.83,.161,20,bronze,low)
  const sun = new District()
  sun.span(v(0,-7.18,0),v(0,7.14,0),.113,0xf5ac43,8)
  const orb = new THREE.SphereGeometry(1.22,low ? 12 : 20, low ? 8 : 12)
  sun.shape(orb,0xf9ba60,v(0,0,0),v(1,1,1))
  orb.dispose()
  // Brass retaining hoops on the opal lamp. Dark ribs are baked into the
  // same animated mesh, keeping the extra detail out of the draw count.
  const hoop = new THREE.TorusGeometry(1.239,.058,5,low ? 20 : 36)
  for (const [x,y] of [[Math.PI/2,0],[0,0],[0,Math.PI/3],[0,-Math.PI/3]]) {
    sun.shape(hoop,0x291e14,v(0,0,0),v(1,1,1),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(x,y,0)))
  }
  hoop.dispose()
  for (let i = 0; i < 16; ++i) {
    const a = i*tau/16
    sun.span(at(a,1.07),at(a,i%4 ? 1.58 : 2.03),.064,0xe8aa55,5)
  }
  for (const s of [-1,1]) sun.stone(0,s*6.69,0,.272,.34,.272,0xf7c66f)
  const core = /** @type {THREE.Mesh} */ (sun.finish(group,'Vesper / meridian lamp'))
  if (!Array.isArray(core.material)) core.material.dispose()
  const lamp = new THREE.MeshStandardMaterial({
    vertexColors:true, color:0xf8c576, metalness:.44, roughness:.29,
    emissive:0xffc486, emissiveIntensity:1.32
  })
  // Light travels through more etched glass at grazing angles. The brighter
  // centre keeps its shape even through the storm's distance haze.
  lamp.onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <emissivemap_fragment>', `
      #include <emissivemap_fragment>
      float opal = pow(max(dot(normal, normalize(vViewPosition)), 0.), 2.5);
      totalEmissiveRadiance *= smoothstep(.08, .35, vColor.r) *
        mix(vec3(.68,.57,.39), vec3(2.36,3.52,4.08), opal);
    `)
  }
  core.material = lamp
  // As on a museum armillary sphere the latitude ring, ecliptic and pivot
  // are nested. Their radial clearances exceed the collars and raised pins.
  return time => {
    outer.rotation.set(.14, time*.157 + .94, -.56, 'ZXY')
    orbit.rotation.set(time*.23 + .91, .16, .54, 'ZYX')
    core.rotation.y = time*.081
    lamp.emissiveIntensity = 1.32 + .116*Math.sin(time*.67)
  }
}
