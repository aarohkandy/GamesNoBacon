import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { visible } from '../shared/physics.js'

// Front of each receiver is local +Z. The first sits on the upper hull rail,
// the last is bolted to the aisle-facing side of the club's east server rack.
export const receiverSites = {
  quad: [
    { name:'Reading terrace', x:-42.56, y:4.46, z:-4, yaw:Math.PI/2, post:true, clue:'cup' },
    { name:'Arts court', x:45.61, y:1.48, z:23, yaw:-Math.PI/2 }
  ],
  cape: [
    { name: 'Hull Rail upstairs', x: -35.78, y: 4.32, z: 8.15, yaw: Math.PI/2, post: true, clue: 'cup' },
    { name: 'Lift perimeter', x: 35.81, y: 1.48, z: 1.42, yaw: -Math.PI/2 }
  ],
  bay: [
    { name: 'Crabwalk upstairs', x: -40.18, y: 4.82, z: -7.5, yaw: Math.PI/2, post: true, clue: 'ticket' },
    { name: 'Cable shed', x: 44.8, y: 1.48, z: 28, yaw: -Math.PI/2 }
  ],
  ridge: [
    { name: 'Skywalk', x: -30.29, y: 1.49, z: 2.22, yaw: Math.PI/2, clue: 'ticket' },
    { name: 'East Promenade upstairs', x: 35.16, y: 4.16, z: -5.04, yaw: -Math.PI/2 }
  ]
}

// The spoon rests against the rim of Vale's cup, between the aerials.
// Both keepsakes are baked into the receiver's single static mesh.
function coffeeCup(part) {
  const ceramic = 0xfff2d7, glaze = 0x117e88, spoon = 0xe4edfa
  const x = -.018, z = -.044
  part(new T.CylinderGeometry(.059,.046,.12,16,1,true),x,.27,z,ceramic)
  part(new T.CylinderGeometry(.058,.057,.009,16,1,true),x,.309,z,glaze)
  part(new T.TorusGeometry(.059,.0035,4,16).rotateX(Math.PI/2),x,.33,z,ceramic)
  part(new T.CircleGeometry(.0585,16).rotateX(-Math.PI/2),x,.3265,z,0x472519)
  part(new T.TorusGeometry(.032,.007,4,11,Math.PI*1.24).rotateZ(-Math.PI*.62),x+.056,.271,z,ceramic)
  return {
    before() {
      part(new T.CylinderGeometry(.0035,.0025,.105,6).rotateZ(.33),x-.06,.351,z,spoon)
      part(new T.SphereGeometry(1,8,4).scale(.007,.018,.0035).rotateZ(.33),x-.077,.4,z,spoon)
    },
    rescued() {
      // The spoon can no longer tap against the side of the cup.
      part(new T.CylinderGeometry(.0035,.0025,.143,6).rotateZ(Math.PI/2),x,.338,z,spoon)
      part(new T.SphereGeometry(1,8,4).scale(.018,.009,.004),x-.078,.339,z,spoon)
    }
  }
}

// The lost-property ticket has a child's whale over the fare and three
// unused rides. Clip it across the speaker, clear of the tuning ring.
function whaleTicket(part) {
  const paper = 0xffedbc, ink = 0x064270, foil = 0xf79748
  const angle = .065, c = Math.cos(angle), s = Math.sin(angle)
  function print(g,x,y,z,tint) {
    part(g.rotateZ(angle),.185+x*c-y*s,.054+x*s+y*c,.087+z,tint)
  }
  const card = new T.Shape()
  card.moveTo(-.068,-.109)
  card.lineTo(-.068,.109)
  card.lineTo(.068,.109)
  card.lineTo(.068,-.109)
  card.closePath()
  const punch = new T.Path()
  punch.absarc(-.041,-.077,.014,0,2*Math.PI,false)
  card.holes.push(punch)
  print(new T.ShapeGeometry(card,6),0,0,.0025,paper)
  print(new T.PlaneGeometry(.136,.015),0,.089,.0035,foil)
  print(new T.PlaneGeometry(.136,.005),0,-.046,.0035,ink)
  function stamp(x) {
    print(new T.CircleGeometry(.0144,12),x,-.077,.0035,ink)
    print(new T.CircleGeometry(.01,12),x,-.077,.005,foil)
  }
  stamp(0)
  stamp(.041)
  const whale = new T.Shape()
  whale.moveTo(-.052,.012)
  whale.bezierCurveTo(-.05,.062,-.004,.03,.025,.017)
  whale.quadraticCurveTo(.039,.012,.038,.028)
  whale.quadraticCurveTo(.02,.035,.024,.052)
  whale.lineTo(.042,.04)
  whale.lineTo(.057,.052)
  whale.quadraticCurveTo(.061,.034,.046,.028)
  whale.bezierCurveTo(.044,-.025,-.05,-.038,-.052,.012)
  print(new T.ShapeGeometry(whale,6),0,0,.004,ink)
  print(new T.CircleGeometry(.004,8),-.035,.017,.0055,paper)
  for (const sign of [-1,1]) {
    print(new T.CircleGeometry(1,8).scale(.0035,.009,1).rotateZ(sign*.56),-.03-sign*.008,.056,.004,ink)
  }
  part(new T.BoxGeometry(.044,.042,.02),.179,.165,.091,0xb4c9d3)
  return { before: () => stamp(-.041) }
}

function receiver(scene, site) {
  const group = new T.Group()
  group.name = 'Shortwave / ' + site.name
  group.position.set(site.x,site.y,site.z)
  group.rotation.y = site.yaw
  const pieces = []
  function part(g, x, y, z, tint) {
    const color = new T.Color(tint), rgb = []
    for(let i=0;i<g.attributes.position.count;i++) rgb.push(color.r,color.g,color.b)
    g.setAttribute('color',new T.Float32BufferAttribute(rgb,3))
    pieces.push(g.translate(x,y,z))
  }
  const box = (x,y,z,w,h,d,c) => part(new T.BoxGeometry(w,h,d),x,y,z,c)
  const black = 0x0b1526, silver = 0xa8b3ba, bronze = 0xd8913c
  if (site.post) {
    box(0,-.36,-.104,.083,.62,.076,silver)
    box(0,-.574,-.104,.24,.082,.13,black)
  }
  box(0,0,-.076,.46,.42,.225,black)
  box(0,0,.036,.436,.39,.028,silver)
  box(0,0,.056,.404,.363,.026,black)
  for (const sign of [-1,1]) {
    box(sign*.227,0,-.012,.045,.32,.14,bronze)
    for (const h of [-.165,.165]) {
      part(new T.CylinderGeometry(.014,.014,.014,6).rotateX(Math.PI/2),sign*.179,h,.074,silver)
    }
    box(sign*.158,.257,-.041,.04,.109,.06,bronze)
    box(sign*.158,.33,-.042,.012,sign>0?.18:.29,.012,silver)
  }
  for(let k=0;k<6;k++)box(.14,k*.038-.094,.071,.066,.013,.007,silver)
  part(new T.TorusGeometry(.138,.012,5,36),-.043,0,.073,bronze)
  part(new T.TorusGeometry(.084,.005,5,32),-.043,0,.073,silver)
  const clue = site.clue === 'cup' ? coffeeCup(part) : site.clue === 'ticket' ? whaleTicket(part) : null
  // Pack the two poses on either side of the shared indices. A win switches
  // the visible interval once. Neither the mesh nor its buffers change.
  function variant(build) {
    const start = pieces.length
    build?.()
    return pieces.splice(start)
  }
  const before = variant(clue?.before), rescued = variant(clue?.rescued)
  const count = batch => batch.reduce((n,g)=>n+g.index.count,0)
  const start = count(before), common = count(pieces), extra = count(rescued)
  const casing = mergeGeometries([...before,...pieces,...rescued])
  casing.setDrawRange(0,start+common)
  const chassis = new T.Mesh(casing,new T.MeshStandardMaterial({
    vertexColors:true,roughness:.37,metalness:.65
  }))
  const light = new T.MeshBasicMaterial({color:0xffcd69,toneMapped:false})
  const meter = new T.Mesh(new T.RingGeometry(.106,.125,48,1,Math.PI/2), light)
  meter.position.set(-.043,0,.082)
  const marker = new T.Mesh(new T.CircleGeometry(.029,12),light)
  marker.position.set(-.043,0,.081)
  group.add(chassis,meter,marker)
  scene.add(group)
  return {
    group,
    resolve(rescued) {
      casing.setDrawRange(rescued ? start : 0, common + (rescued ? extra : start))
    },
    indicate(time, done, amount, nearby) {
      light.color.setHex(done ? 0x74ffe8 : amount>0 ? 0xe2f7ff : 0xffc565)
      marker.scale.setScalar(done ? .75 : (nearby ? 1.75 : 1)+.28*Math.sin(time*4))
      meter.geometry.setDrawRange(0,6*Math.ceil(48*(done ? 1 : amount || .19)))
      meter.rotation.z = done || amount ? 0 : -time*2
    }
  }
}

// Two skins share the same parametric grid. The city's holographic ray flexes
// its wings in a travelling wave. In orbit, eight folded photovoltaic sheets
// deploy from a central hub. Geometry stays fixed on the GPU after upload.
function skySignal(scene, city) {
  const mesh = new T.Mesh(new T.PlaneGeometry(2,2,64,16),new T.ShaderMaterial({
    transparent:true,side:T.DoubleSide,depthWrite:false,blending:T.AdditiveBlending,
    uniforms:{age:{value:0}},
    defines:city ? { GLASSWING:1 } : {},
    vertexShader:`
      varying vec2 sheet;
      uniform float age;
      void main(){
        vec2 uv0 = uv;
        float u = uv0.x * 2. - 1.;
        float v = uv0.y;
        vec3 p;
        #ifdef GLASSWING
          float span = abs(u);
          float spine = exp(-span*span*15.);
          float chord = (1.-span)*(7.+8.*spine);
          float wing = sin(age*1.42-span*2.55-v*.56);
          float tail = 9.*exp(-span*span*910.)*pow(v,5.);
          p = vec3(15.*u, 4.6*wing*span*span+1.85*spine*sin(v*3.14159),
            (v-.55)*chord+5.*span*span-1.8*spine+tail);
          sheet = vec2(u,v);
        #else
          float theta = 6.2831853*uv0.x;
          float spoke = abs(fract(uv0.x*8.)-.5)*2.;
          float spread = smoothstep(.15,4.,age);
          float radius = 1.2+v*(10.5+6.*spoke)*(.04+.96*spread);
          p = vec3(radius*cos(theta),radius*sin(theta),v*(spoke*2.8+14.*(1.-spread)));
          sheet = vec2(uv0.x,v);
        #endif
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p,1.);
      }
    `,
    fragmentShader:`
      varying vec2 sheet;
      uniform float age;
      void main(){
        vec2 grid = sheet;
        vec3 rgb;
        float line;
        #ifdef GLASSWING
          float vein = grid.y + .24*sin(abs(grid.x)*4.);
          float ribs = .5+.5*cos(vein*67.-age*1.45);
          line = pow(ribs,10.)*.62 + pow(1.-grid.y,11.) + .45*pow(grid.y,8.);
          rgb = mix(vec3(.08,.85,1.),vec3(.68,.29,1.),abs(grid.x));
        #else
          float rib = abs(fract(grid.x*8.)-.5)*2.;
          line = pow(rib,22.) + pow(grid.y,35.) + .24*pow(.5+.5*cos(grid.y*110.),7.);
          rgb = mix(vec3(1.,.42,.09),vec3(1.,.91,.57),rib);
        #endif
        float beam = pow(.5+.5*cos(grid.y*6.28-age*1.85),18.);
        gl_FragColor = vec4(rgb*(.39+line+.42*beam),smoothstep(0.,1.7,age)*.72);
        #include <colorspace_fragment>
      }
    `
  }))
  mesh.name = city ? 'Glasswing' : 'Heliograph'
  mesh.material.forceSinglePass = true
  mesh.geometry.boundingSphere = new T.Sphere(new T.Vector3(),22)
  scene.add(mesh)
  return age=>{
    mesh.material.uniforms.age.value = age
    if(city){
      // The nose follows the tangent of an ellipse over Central Exchange.
      const angle = age*.14
      mesh.position.set(23*Math.cos(angle),41+3*Math.sin(age*.53),-15*Math.sin(angle))
      mesh.rotation.set(.08*Math.cos(age*.53),Math.atan2(23*Math.sin(angle),15*Math.cos(angle)),-.28,'YXZ')
    }else{
      mesh.position.set(11*Math.sin(age*.063),52+3*Math.sin(age*.12),-23)
      mesh.rotation.set(.74,.24*Math.cos(age*.11),age*.077,'YXZ')
    }
  }
}

const tuneRange=4.5, hintRange=7.5

// Test an ellipse in the plane of the display. The physical allowance covers
// the casing up close, particularly a level gaze from a crouch. The angular
// allowance accommodates steering noise without admitting the whole wall.
function acquisition(camera, gaze, delta, distanceSq, webcam, holding) {
  const along=delta.dot(gaze)
  if(along<=0 || along*along<distanceSq*.54)return false
  const m=camera.matrixWorld.elements
  const lateral=Math.abs(delta.x*m[0]+delta.y*m[1]+delta.z*m[2])
  const vertical=Math.abs(delta.x*m[4]+delta.y*m[5]+delta.z*m[6])
  const halfHeight=along*Math.tan(camera.fov*Math.PI/360)
  if(vertical>halfHeight+.21 || lateral>halfHeight*camera.aspect+.23)return false
  // An approach hint may be seen peripherally, but can never start a hold.
  const approach=distanceSq>tuneRange**2
  const width=approach ? along*.41 : Math.min(1.21,.21+along*(webcam ? .27 : .20))
  const height=approach ? along*.35 : Math.min(1.27,.39+along*(webcam ? .23 : .18))
  if((lateral/width)**2+(vertical/height)**2>(holding ? 1.25 : 1))return false

  // The radio itself may be visible beside a nearer directory or railing.
  // A reticle on that obstruction must not activate the radio behind it.
  const {x,y,z}=camera.position
  const depth=Math.max(0,along-.28)
  return visible(x,z,x+depth*gaze.x,z+depth*gaze.z,y,y+depth*gaze.y)
}

export function createRelay(scene, mapId, notify) {
  const sites = receiverSites[mapId]
  const radios = sites.map(site=>receiver(scene,site))
  const gaze = new T.Vector3(), delta = new T.Vector3()
  const key = 'parallax.relay.v1.'+mapId
  const city = mapId!=='cape'
  function discoveries() {
    try {
      const value = window.localStorage.getItem(key)
      return /^[123]$/.test(value) ? Number(value) : 0
    } catch(error) {
      console.warn('Could not read radio discoveries.',error)
      return 0
    }
  }
  let found=discoveries(), held=0, target=-1, lastPrompt=-Infinity, lastHint=-Infinity, reveal, start=0
  let rescued=false
  return (time, dt, player, camera, interact, playing, webcam=false, winner=null)=>{
    if (rescued !== (winner === 'b')) {
      rescued = winner === 'b'
      radios[0].resolve(rescued)
    }
    const eye = camera.position
    const active = playing && player?.alive && !player.waiting && !player.action && !player.interact
    let aimed = -1
    camera.getWorldDirection(gaze)
    for(let i=0;i<sites.length;i++){
      const site=sites[i], radio=radios[i]
      delta.subVectors(radio.group.position,eye)
      const d2=delta.lengthSq()
      radio.group.visible=d2<28*28
      if(!radio.group.visible)continue
      const done = !!(found & (1<<i))
      const front=delta.x*Math.sin(site.yaw)+delta.z*Math.cos(site.yaw)<0
      const nearby=active && !done && d2<=hintRange**2 && front &&
        acquisition(camera,gaze,delta,d2,webcam,interact && target===i && held>0) &&
        visible(eye.x,eye.z,site.x,site.z,eye.y,site.y)
      if(nearby){
        if(d2<=tuneRange**2)aimed=i
        else if(!interact && time-lastHint>9 && time-lastPrompt>4){
          notify('Shortwave signal · Move closer to the amber radio')
          lastHint=time
        }
      }
      radio.indicate(time,done,aimed===i ? held : 0,nearby)
    }
    if(aimed!==target || !interact)held=0
    if(aimed>=0){
      if(aimed!==target && time-lastPrompt>4 && !interact){
        notify(webcam ? 'Hold your free hand on the opposite shoulder to tune this radio' :
          'Hold E to tune this radio')
        lastPrompt=time
      }
      if(interact)held+=Math.min(.08,dt)/.85
      if(held>=1){
        // A second open game may have tuned the other receiver meanwhile.
        found|=discoveries()|(1<<aimed)
        held=0
        try { window.localStorage.setItem(key,String(found)) }
        catch(error) { console.warn('Could not save radio discoveries.',error) }
        if(found!==3)notify('Radio 1/2 · Next signal near '+sites[1-aimed].name)
        else {
          start=time
          notify(mapId==='quad' ? 'Glasswing online · Look up over the Quad' : mapId==='bay' ? 'Glasswing online · Look above the waterfront' : city ? 'Glasswing online · Look up over Central Exchange' : 'Solar sail deployed · Look up over Flight Deck')
        }
      }
    }
    target=aimed
    if(found===3){
      reveal??=skySignal(scene,city)
      reveal(time-start)
    }
  }
}
