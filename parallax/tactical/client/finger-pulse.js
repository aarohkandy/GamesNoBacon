import * as T from 'three'

// One small optical highlight at the thumb/index contact. The broad scatter
// dies away first, leaving the narrow team-coloured thread to the target.
const masks = new Map()
function diffraction(team) {
  if (masks.has(team)) return masks.get(team)
  const edge = new T.Color(team==='b'?0x10dedc:0xff7228)
  const size = 96, pixels = new Uint8Array(size*size*4)
  for(let i=0;i<size*size;i++) {
    const x = (i%size+.5)*2/size-1, y = (Math.floor(i/size)+.5)*2/size-1
    const d = Math.hypot(x,y)
    const ray = (along,across) => Math.exp(-Math.abs(across)*84-Math.abs(along)*3.5)
    const star = ray(x,y)+.58*ray(y,x)+.37*ray(.65*x-.76*y,.76*x+.65*y)
    const white = Math.exp(-26*d*d)
    const strength = .96*Math.exp(-73*d*d)+.51*Math.exp(-12*d*d)+star
    const channel = v => Math.round(255*(v+white*(1-v)))
    pixels.set([channel(edge.r),channel(edge.g),channel(edge.b),
      Math.round(255*Math.min(1,strength)*(1-T.MathUtils.smoothstep(d,.65,1)))],4*i)
  }
  const result = new T.DataTexture(pixels,size,size)
  result.name = 'Contact / '+team
  result.magFilter = T.LinearFilter
  result.minFilter = T.LinearMipmapLinearFilter
  result.generateMipmaps = true
  result.needsUpdate = true
  masks.set(team,result)
  return result
}

export function fingerPulse(team) {
  const sprite = new T.Sprite(new T.SpriteMaterial({
    map:diffraction(team), blending:T.AdditiveBlending, transparent:true,
    depthTest:true, depthWrite:false, toneMapped:false, rotation:.092
  }))
  sprite.name = 'Finger contact'
  sprite.visible = false
  return sprite
}

export function strike(sprite, team, age, tip = null) {
  const t = age/.145
  sprite.visible = t>=0 && t<1
  if (!sprite.visible) return
  const camera = tip!==null
  // In the overlay, place optical scatter on the ray between the eye and
  // the closing fingers. That keeps the centre exact through the pinch.
  // In the arena it remains at the physical fingertip, occluded by cover.
  if (camera) sprite.position.copy(tip).multiplyScalar(.74)
  const diameter = camera ? -.193*sprite.position.z : .31
  sprite.scale.setScalar(diameter*(1-.34*t))
  sprite.material.opacity = (1-t)**1.28
  sprite.material.map = diffraction(team)
}

export function followPulse(team) {
  const group = new T.Group()
  group.name = 'pulseFlash'
  group.position.set(.021,.041,-.14)
  group.add(fingerPulse(team))
  return group
}

// Behind the shoulder, the glove itself can hide the scatter sprite. Light
// nearby cloth from the point of contact, in the same skinned draw. Each
// operator owns one intensity/position while sharing the kit maps and shader.
export function wristBounce(team, uniform, coat) {
  const material = uniform.clone()
  const energy = new T.Vector4(0,0,0,0)
  const centre = new T.Vector3()
  material.onBeforeCompile = shader => {
    coat(shader)
    shader.uniforms.contactLight = { value:energy }
    const header = 'uniform vec4 contactLight; varying vec3 vContact;\n'
    shader.vertexShader = header + shader.vertexShader.replace('#include <project_vertex>', `
      #include <project_vertex>
      vContact = (modelViewMatrix * vec4(contactLight.xyz, 1.)).xyz - mvPosition.xyz;
    `)
    shader.fragmentShader = header + shader.fragmentShader.replace('#include <opaque_fragment>', `
      if (contactLight.w != 0.) {
        float d2 = dot(vContact,vContact);
        float incidence = max(0.,dot(normal,vContact) * inversesqrt(d2+.00001));
        float energy = abs(contactLight.w) * (.29+.71*incidence);
        vec3 emission = contactLight.w > 0. ? vec3(1.,.34,.076) : vec3(.12,.88,1.);
        vec3 surface = vec3(.36) + 1.84*diffuseColor.rgb;
        outgoingLight += emission * surface * energy * (.0085 / (.00061+d2))
          * (1.-smoothstep(.008,.042,d2));
      }
      #include <opaque_fragment>
    `)
  }
  function light(body,source) {
    energy.w = 0
    if (!source?.visible) return
    body.worldToLocal(source.getWorldPosition(centre))
    const gain = source.children[0].material.opacity
    energy.set(centre.x,centre.y,centre.z,team==='a'?gain:-gain)
  }
  return {material,light}
}

// A server event can outlast a camera frame. Once tracking goes stale,
// only a new shot may illuminate that hand, even if the wrist reappears.
export function localShotAge() {
  let elapsed=Infinity
  return (motion,age,dt)=>{
    if(!motion){
      elapsed=Infinity
      return age
    }
    const trigger=motion.leftHanded?motion.left:motion.right
    const visible=Number.isFinite(trigger?.x)&&Number.isFinite(trigger?.y)
    const tracked=Number.isFinite(trigger?.reach?.lateral)&&Number.isFinite(trigger?.reach?.lift)
    if(!motion.webcam||!(visible||tracked)){
      elapsed=0
      return 10
    }
    elapsed=motion.firing?Infinity:elapsed+dt
    return age<elapsed?age:10
  }
}
