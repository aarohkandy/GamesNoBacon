import * as THREE from 'three'
import { launchSkiff } from './skiff.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'

/** Flight path is outside both traversable airlocks. The visible pass is a continuous bank. */
export function flightPose(time) {
  const s=(time+21)%80
  const a=s/80*Math.PI*2-Math.PI*.65
  // Cross the gap above the gantry diagonally. Nose follows the tangent.
  const u=Math.cos(a), v=Math.sin(a)
  return {x:172*v,y:74+13*u+4*Math.cos(a*2),z:-161+88*u+95*v,
    yaw:Math.atan2(172*u,95*u-88*v), bank:.58+.65*Math.cos(a-.15)}
}
// The flight is lit by the bright atmospheric limb below it. This term is
// local to the ship, so it costs no extra lights on the station materials.
export function illuminateHull(material){
  material.fog=false
  material.envMapIntensity=1.46
  if(!material.isMeshStandardMaterial)return
  material.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <lights_fragment_end>', `
      #include <lights_fragment_end>
      vec3 hullNormal = transformDirectionByInverseViewMatrix(normal, viewMatrix);
      float earthlight = max(dot(hullNormal, normalize(vec3(.18, -.54, .86))), 0.);
      float rim = pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),3.);
      reflectedLight.indirectDiffuse += material.diffuseContribution * (.045 + earthlight * vec3(.37,.51,.73));
      reflectedLight.indirectSpecular += vec3(.034,.055,.08) * rim;
    `)
  }
}
export function launchKestrel(scene){
  const inspect=launchSkiff(scene)
  const shuttle=new THREE.Group()
  shuttle.visible=false
  shuttle.name='Kestrel / relief flight'
  scene.add(shuttle)
  const plumes=[]
  const soft=new Uint8Array(64*64*4)
  for(let i=0;i<4096;i++){
    const d=Math.hypot(i%64-31.5,Math.floor(i/64)-31.5)/32
    soft.set([255,255,255,255*Math.max(0,1-d)**2.4],4*i)
  }
  const texture=new THREE.DataTexture(soft,64,64)
  texture.magFilter=THREE.LinearFilter
  texture.needsUpdate=true
  const nozzle=new THREE.SpriteMaterial({map:texture,transparent:true,blending:THREE.AdditiveBlending,
    depthWrite:false,fog:false,color:0x77dfff})
  const exhaust=new THREE.SpriteMaterial({map:texture,transparent:true,blending:THREE.AdditiveBlending,
    depthWrite:false,fog:false,color:0x419fff,opacity:.64})
  for(const s of [-1,1]){
    const core=new THREE.Sprite(nozzle)
    core.position.set(s*13.15,.32,-39)
    core.scale.set(14,14,1)
    const tail=new THREE.Sprite(exhaust)
    tail.position.set(s*13.15,.32,-42.5)
    tail.scale.set(18,7,1)
    shuttle.add(core,tail)
    plumes.push(tail)
  }
  new GLTFLoader().load('/models/kestrel.glb',model=>{
    model.scene.traverse(mesh=>{
      if(!(mesh instanceof THREE.Mesh))return
      illuminateHull(mesh.material)
      mesh.frustumCulled=true
    })
    shuttle.add(model.scene)
    shuttle.visible=true
  },undefined,error=>console.error('Unable to load the Kestrel rescue flight.',error))
  return (time,game,camera)=>{
    const pose=flightPose(time)
    shuttle.position.set(pose.x,pose.y,pose.z)
    shuttle.rotation.set(.058,pose.yaw,pose.bank,'YXZ')
    for(const tail of plumes)tail.scale.x=19+Math.sin(time*35)*1.2+Math.cos(time*13)*.5
    const flight=inspect(time,game,camera)
    // Blacked out: the relief flight is gone, and so is its roar.
    return scene.userData.blackout ? undefined : flight
  }
}
