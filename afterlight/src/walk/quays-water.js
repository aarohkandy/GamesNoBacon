import * as T from 'three'
import { createStorm } from '../harbor/storm.js'
import { createBoat } from '../harbor/boat.js'
import { ferryTraffic } from './quays-ferry.js'
import { cold, gold, iron, ivory, seeded } from './quays-craft.js'

// Low Bell's lamps form broken columns of reflected light. The horizon and
// the close swell share a sea level, below the bottom course of the landing.
function tide(root, ripple, dawn, high) {
  const material = new T.ShaderMaterial({
    uniforms: {time:{value:0}, ripple:{value:ripple}, sky:{value:new T.Color(dawn?0x9ca093:0x45677b)}},
    vertexShader: `
      uniform float time;
      varying vec3 world;
      void main() {
        world = position;
        world.y += .078*sin(world.x*1.8 - time*2.4 + world.z*.7)
          + .05*cos(world.z*2.8 - time*3.1) + .036*sin(dot(world.xz,vec2(2.1,-1.9)) + time*2.8);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(world,1.);
      }`,
    fragmentShader: `
      varying vec3 world;
      uniform sampler2D ripple;
      uniform vec3 sky;
      uniform float time;
      float streak(vec3 ray, vec3 lamp) {
        vec3 slope = normalize(lamp-world) - ray;
        float beam = .0045 / (.0045 + dot(slope,slope));
        return beam*beam;
      }
      void main() {
        vec3 v = normalize(cameraPosition-world);
        vec2 uv = world.xz;
        vec2 n = texture2D(ripple,uv*vec2(.13,.12)+vec2(.033,.051)*time).rb
          + texture2D(ripple,uv.yx*vec2(.19,.24)-vec2(.012,.053)*time).br - 1.;
        vec3 normal = normalize(vec3(n.x*.41,1.,n.y*.39+.06*sin(uv.y*2.8-time*3.1)));
        vec3 ray = reflect(-v,normal);
        float fresnel = pow(1. - clamp(dot(v,normal),0.,1.),3.);
        vec3 light = mix(vec3(.005,.021,.028),sky,.12+.53*fresnel);
        float shine = streak(ray,vec3(-3.57,3.16,5.6)) + streak(ray,vec3(-22.,4.,-16.));
        // The closest lamp in each row only reflects within its own quay.
        float west = world.z + ray.z * (world.x+24.) / max(.01,-ray.x);
        float north = world.x + ray.x * (world.z+19.) / max(.01,-ray.z);
        float row = clamp(floor(west/6.+.5),-4.,4.);
        float col = clamp(floor((north+3.)/10.+.5),-2.,1.);
        shine += streak(ray, vec3(-24.,3.5,row*6.));
        shine += streak(ray, vec3(col*10.-3.,7.11,-19.35));
        light += shine * vec3(1.27,.53,.128);
        float wave = smoothstep(-.60,-.535,world.y);
        float foam = max(0.,1. - 1.5*abs(uv.x+5.)) * max(0.,.5+n.x);
        light += (wave*.09+foam*.16)*vec3(.59,.83,.87);
        gl_FragColor = vec4(mix(light,sky*.6,smoothstep(26.,74.,distance(world,cameraPosition))),1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  })
  const plane = new T.PlaneGeometry(156,156,high?150:90,high?150:90)
  plane.rotateX(-Math.PI/2)
  const p = plane.attributes.position
  for(let i=0;i<p.count;i++){
    const x=p.getX(i)/78, z=p.getZ(i)/78
    p.setXYZ(i,25*x+53*x**3,-.69,27*z+51*z**3)
  }
  plane.computeBoundingSphere()
  const mesh = new T.Mesh(plane,material)
  mesh.name = 'Low Bell / channel chop'
  root.add(mesh)
  return {
    update(t){material.uniforms.time.value=t},
    dispose(){plane.dispose();material.dispose()},
  }
}

function skyline(b, dawn) {
  const {box,post,rod} = b, rnd = seeded(8274)
  const lights = [[1.7,.63,.16],[.36,.43,.38],[.55,.23,.07],[.16,.29,.36]]
  for (let bank=0;bank<3;bank++) {
    for(let j=-6;j<=6;j++) {
      const across = bank === 0, d = 30 + rnd()*5
      const x = across ? -d : j*6, z = across ? j*6 : (bank===1?-d:d)
      const height = 5.6 + Math.floor(rnd()*5)*2.6
      const w=5.7+rnd()*.6
      const color = [0xa4b3b3,0xc2b6a3,0x869795,0x7d8884][(j+6)&3]
      box(j%2?'stone':'brick',color,x,height/2-1,z,across?6:w,height+2,across?w:6)
      box('iron',iron,x,height,z,across?6.35:w+.16,.31,across?w+.16:6.35)
      if (rnd()>.3) post('iron',iron,x+1,height+.84,z,.27,2.2,.23,7)
      // Seawall, cornices, recessed sash frames and telegraph stacks
      // give the mills a silhouette even between the spans of the bridge.
      const toward=across?1:-Math.sign(z)
      function front(key,c,u,y,dist,w,h,d) {
        const depth=toward*(3+dist)
        box(key,c,x+(across?depth:u),y,z+(across?u:depth),across?d:w,h,across?w:d)
      }
      front('stone',0x849293,0,.07,.37,w,1.49,.84)
      front('stone',ivory,0,.749,.4,w,.14,1.17)
      front('iron',0x526063,0,height-.53,.074,w,.128,.195)
      for (let y=1.91;y<height-.83;y+=2.55) for(let k=-1;k<=1;k++) {
        const u=k*1.68
        front('iron',iron,u,y,.039,1.089,1.54,.085)
        if(rnd()>.62)continue
        const shade=lights[Math.floor(rnd()*lights.length)]
        front('window',shade,u,y,.098,.905,1.335,.037)
        front('iron',iron,u,y+.17,.129,.91,.062,.029)
        front('iron',iron,u,y,.132,.062,1.34,.03)
      }
    }
  }
  // Breakwater at the foot of the mills, with a ladder at each mooring.
  box('stone',0xb2c0b7,-27.55,-.561,0,6.83,1.89,52.21)
  box('stone',ivory,-24.18,.357,0,.68,.154,52.31)
  for(let j=-4;j<=4;j++) {
    const z=j*6
    post('iron',iron,-24,1.92,z,.083,3.19)
    post('paint',ivory,-24,.513,z,.167,.224)
    post('lit',gold,-24,3.55,z,.136,.375,.176)
    post('iron',iron,-24,3.851,z,.261,.225,.046)
    post('timber',0x746257,-23.7,-.23,z+1,.23,2.25)
    if(j%2)continue
    for(const s of [-1,1])post('brass',ivory,-23.81,-.06,z-1.82+s*.37,.042,2.5)
    for(let i=0;i<5;i++)rod('brass',ivory,[-23.81,i*.31-.49,z-2.19],[-23.81,i*.31-.49,z-1.45],.037)
  }
  // River-side signal tower on the skyline above the stairs.
  const x=-4.8,z=-32
  for(let i=0;i<4;i++)box('stone',0x879998,x,11+i*4,z,7-i*1.3,6,7-i*1.3)
  for(let j=-2;j<=2;j++) {
    box('lit',dawn?cold:gold,x+j*.56,22.25,z+1.57,.21,5.65,.06)
    box('stone',ivory,x+j*.56+.23,22.25,z+1.61,.11,6.6,.2)
  }
  post('iron',iron,x,27.4,z,.36,4,.08)
  b.ball('lit',[2,.08,.025],x,29.45,z,.12)
  // The iron viaduct carries the hill railway over the shipping lane.
  box('iron',iron,-8,6.3,-21,46,1.12,3.1)
  box('iron',0x727a73,-8,7.69,-19.55,46,.079,.08)
  for(let j=0;j<39;j++){
    const x=-30+j*1.17
    post('iron',iron,x,7.23,-19.55,.047,.95,.047,6)
    box('iron',0x667475,x,6.3,-19.415,.063,.91,.156)
  }
  for(let k=-2;k<=1;k++) {
    const a=k*10-3
    box('stone',0x757e7c,a,3.1,-21,1.35,8.5,3.8)
    for(const side of [-1,1])rod('iron',iron,[a,3.9,-19.65],[a+side*3.1,5.9,-19.65],.25)
    box('stone',ivory,a,5.74,-21,1.91,.32,4.22)
    box('window',gold,a,7.11,-19.35,.28,.43,.12)
    if(k<1){
      const arch=[[a,3.05,-19.29],[a+1.18,4.79,-19.29],[a+3.1,5.48,-19.29],[a+6.9,5.48,-19.29],[a+8.82,4.79,-19.29],[a+10,3.05,-19.29]]
      b.rope('iron',0x45595a,arch,.18,20)
    }
  }
  for(const z of [-16,18]) {
    const x=-22
    box('iron',iron,x,3,z,1.35,8,1.4)
    for(const h of [6.25,6.82])rod('iron',iron,[x-1,h,z],[x+8,h+3,z],.105)
    for(let i=0;i<8;i++)rod('iron',iron,[x+i,6.6+.33*i,z],[x+i+.66,7.42+.33*i,z],.049)
    rod('iron',iron,[x+8,9.39,z],[x+8,2,z],.024)
    b.ball('lit',gold,x,4,z+.71,.13)
  }
}

function slip(b) {
  const {box,post,rod,rope,add}=b
  for(let i=0;i<5;i++) {
    const z=-8+i*4.4
    post('timber',0xad9581,-5.03,-.45,z,.17,2.7,.17)
    post('iron',iron,-5.03,.86,z,.177,.11)
    if (i===3) continue
    add('iron',0x182125,new T.TorusGeometry(.34,.109,7,20),-5.19,.027,z,[0,Math.PI/2,0])
  }
  for(const z of [-7.9,-5.15,-2.4,.35,3.1,7.65,9.7]) {
    post('iron',iron,-4.67,.53,z,.054,1.06)
    post('brass',ivory,-4.67,1.08,z,.08,.082)
    box('iron',iron,-4.67,.043,z,.235,.086,.24)
    if(z<3)for(const h of [.48,1])rod('iron',0x546360,[-4.67,h,z],[-4.67,h,z+2.75],.034)
  }
  for(const h of [.48,1])rod('iron',iron,[-4.67,h,7.65],[-4.67,h,9.7],.034)
  // Quince's line runs through two turns on the fat iron bollard.
  const x=-3.92,z=5.04
  b.shade(x,z,1.52,1.36)
  box('iron',0x303a3b,x,.06,z,.74,.115,.7)
  for(const s of [-1,1])for(const t of [-1,1])post('brass',ivory,x+s*.275,.125,z+t*.25,.038,.045,.038,6)
  post('iron',iron,x,.39,z,.212,.59,.164,20)
  post('brass',0xb5a37d,x,.685,z,.245,.085,.238,24)
  post('iron',iron,x,.744,z,.221,.034,.19,20)
  for(let j=0;j<5;j++)add('cloth',0xb5945e,new T.TorusGeometry(.23-j*.009,.029,6,22),x,.2+j*.06,z,[Math.PI/2,0,.1])
  rope('cloth',0xc4ac83,[[x,.41,z+.2],[-4.7,.36,5.54],[-5.48,.43,5.91],[-5.89,.8,6.3]],.036)
  for(let i=0;i<5;i++)add('cloth',0xa28661,new T.TorusGeometry(.19+i*.041,.019,5,26),x,.025+i*.006,5.93,[Math.PI/2,0,0])
  box('timber',0xb0a58f,-5.49,.012,6.65,1.5,.105,1.32,[0,0,-.09])
  for(const s of [-1,1])box('iron',iron,-5.49,.115,6.65+s*.64,1.53,.14,.092,[0,0,-.09])
}

export function waterfront(root,b,scene,{camera,motion,quality,route}) {
  const {dawn}=route
  skyline(b,dawn)
  slip(b)
  ferryTraffic(b,route)
  const animated = motion !== false
  const browser = typeof document !== 'undefined'
  const sea = tide(root,b.water,dawn,quality==='high')
  const boat = browser ? createBoat({quality:'low'}) : null
  if (boat) {
    boat.group.position.set(-8.1,-1.08,8.7)
    root.add(boat.group)
    boat.update(1,0,0)
  }
  const storm = browser ? createStorm(scene,{camera,quality,motion:animated&&!dawn}) : null
  const excluded = []
  scene.getObjectByName('Bellweather / coastal squall')?.traverse(child=>{
    if (child.name.startsWith('Signal ') || child.name === 'Bow spray') excluded.push(child)
  })
  return {
    update(seconds) {
      const t = animated ? seconds : 0
      storm?.update(t,22,0,0)
      for(const part of excluded) part.visible = false
      sea.update(t)
      if (boat) {
        boat.group.position.y=-1.08+.058*Math.sin(t*1.52)
        boat.group.rotation.z=.013*Math.sin(t*1.04)
      }
    },
    dispose(){
      storm?.dispose()
      boat?.dispose()
      sea.dispose()
    },
  }
}
