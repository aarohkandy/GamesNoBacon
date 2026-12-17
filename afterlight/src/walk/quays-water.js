import * as T from 'three'
import { createStorm } from '../harbor/storm.js'
import { createBoat } from '../harbor/boat.js'
import { cold, gold, iron, ivory, oxide, seeded } from './quays-craft.js'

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
        vec3 light = lamp - world;
        vec2 slope = normalize(light).xz - ray.xz;
        return pow(.012 / (.012 + dot(slope,slope)),1.8);
      }
      void main() {
        vec3 v = normalize(cameraPosition-world);
        vec2 uv = world.xz;
        vec2 n = texture2D(ripple,uv*vec2(.13,.12)+vec2(.033,.051)*time).rb
          + texture2D(ripple,uv.yx*vec2(.19,.24)-vec2(.012,.053)*time).br - 1.;
        vec3 normal = normalize(vec3(n.x*.41,1.,n.y*.39+.06*sin(uv.y*2.8-time*3.1)));
        vec3 ray = reflect(-v,normal);
        float fresnel = pow(1. - clamp(dot(v,normal),0.,1.),3.);
        vec3 light = mix(vec3(.005,.025,.03),sky,.16+.66*fresnel);
        float shine = streak(ray,vec3(-4.7,3.65,5.6)) + streak(ray,vec3(-4.7,3.65,-4.5))
          + streak(ray,vec3(-9.1,1.8,1.)) + .6*streak(ray,vec3(-22.,4.,-16.));
        float nearest = floor((world.z + ray.z * abs(world.x + 29.) / max(.01,-ray.x))/6. + .5);
        shine += .62*streak(ray, vec3(-29.,3.5,nearest*6.));
        light += shine * vec3(1.25,.54,.116);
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
      const color = [0x354349,0x454f51,0x3b4242,0x2f3f46][j+6 & 3]
      box('paint',color,x,height/2-1,z,across?6:w,height+2,across?w:6)
      box('iron',iron,x,height,z,across?6.35:w+.16,.31,across?w+.16:6.35)
      if (rnd()>.3) post('iron',iron,x+1,height+.84,z,.27,2.2,.23,7)
      for (let y=1.55;y<height-.9;y+=2.55) for(let k=-2;k<=2;k++) {
        if(rnd()>.46) continue
        const shade=lights[Math.floor(rnd()*lights.length)]
        box('lit',shade,across?x+3.04:x+k*1.12,y,across?z+k*1.12:z-Math.sign(z)*3.04,
          across?.04:.54,.86,across?.54:.04)
      }
    }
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
  // Suspension viaduct and industrial gantries establish a working port.
  box('iron',iron,-8,6.3,-21,46,1.12,3.1)
  for(let k=-2;k<=1;k++) {
    const a=k*10-3
    box('stone',0x757e7c,a,3.1,-21,1.35,8.5,3.8)
    for(const side of [-1,1])rod('iron',iron,[a,3.9,-19.65],[a+side*3.1,5.9,-19.65],.25)
    box('lit',gold,a,7.05,-19.35,.28,.43,.12)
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

function slip(b, fleet) {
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
  for(let i=0;i<(fleet?6:2);i++){
    const x=-10-i*2.3,z=-6-(i%3)*3.25
    for(const s of [-1,1]) {
      box('paint',i%2?oxide:0x336160,x+s*.85,-.33,z,.11,.68,3.4)
      box('timber',ivory,x+s*.64,-.33,z-2.45,.11,.68,1.59,[0,s*.28,0])
    }
    box('iron',iron,x,-.32,z+1.64,1.6,.61,.1)
    box('timber',ivory,x,-.48,z,1.68,.31,3.6)
    box('timber',ivory,x,-.11,z,1.7,.1,.46)
    rod('iron',iron,[x,-.33,z+1.4],[x,1.55,z+1.4],.033)
    b.ball('lit',gold,x,1.54,z+1.4,.1)
  }
}

export function waterfront(root,b,scene,{camera,motion,quality,dawn,fleet}) {
  skyline(b,dawn)
  slip(b,fleet)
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
