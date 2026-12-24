import { ACESFilmicToneMapping, Mesh } from 'three'
import { tintProbes } from './gi.js'
import { night } from './nights.js'
import { ridgeSun } from './alpine-weather.js'
import { boxes, sites } from '../shared/ridge.js'
import { district } from './arena-mesh.js'
import { dressStation } from './ridge-details.js'
import { furnishRooms } from './ridge-interior.js'
import { bakeLamps, doorways, indoors, lightRooms } from './ridge-light.js'
import { bounceLight } from './ridge-bounce.js'
import { lanes, layTracks, snowCaps, treadSnow } from './ridge-snow.js'
import { finishRidgeMaterial, shadeGround } from './ridge-materials.js'
import { stackFreight } from './dress-cover.js'
import { ridgeOcclusion, ridgeSigns, ridgeSurfaces } from './ridge-surfaces.js'
const live = typeof window !== 'undefined' && typeof Image !== 'undefined'
const cargo = []

const pearl = 0x857d6c, rock = 0x87909a
const iron = 0x41515f, steel = 0x62798a, trim = 0x4a5d6e, slate = 0x40545f
const teak = 0xab876e, fir = 0x7d6a62
const orange = 0xb4542c, teal = 0x2a6d80, amber = 0xc9a25e, oxide = 0x8a4632
const colors = [0xb48c76, 0x628f99, 0xcab28c, 0x9c7b6e]
const cases = [0x8a5232, 0x566670, 0x8c7a5e]
const sides = [[0,1],[1,0],[0,-1],[-1,0]]

// Keep the sun disk, mountain lighting and the directional shadow in agreement.
// A low winter key leaves the lanes cool and gives each bank a long grazing edge.
// The dusk that the map was baked under: what a night's row starts from.
const dusk = { fog: [0x41597a, 30, 520], key: [0xffb07e, 2.4], exposure: 1.3 }

// The station takes its base light from the row of the night that is on (nights.js):
// fog, sky, key, exposure, the probe switch for the baked sky light, and `land` for
// scenery that paints its own light. A field left out is dusk.
function followNight(scene, overlay, key, renderer) {
  let held = null
  const flat = (name, color) => {
    const material = /** @type {any} */ (scene.getObjectByName(name))?.material
    material?.color.copy(color)
  }
  // The hook rides on the sky, which is drawn every frame. The scene's own hook belongs to
  // render.js, which sets it after this and would drop anything chained there.
  const dome = /** @type {any} */ (scene.getObjectByName('Alpine afternoon'))
  if (!dome) return
  const before = dome.onBeforeRender
  dome.onBeforeRender = (...args) => {
    before.apply(dome, args)
    const row = night.row
    tintProbes(...(row.probe ?? []))
    // Every frame: the reflection probe is taken after the first and sets its own.
    const [scale = 1] = row.probe ?? []
    scene.environmentIntensity = .18 * scale
    overlay.environmentIntensity = .72 * Math.sqrt(scale)
    if (row === held) return
    held = row
    const [fog, near, far] = row.fog ?? dusk.fog
    scene.fog.color.set(fog)
    scene.fog.near = near
    scene.fog.far = far
    if (scene.background?.isColor) scene.background.copy(scene.fog.color)
    const [colour, intensity, at] = row.key ?? dusk.key
    key.color.set(colour)
    key.intensity = intensity
    if (at) key.position.set(...at)
    else key.position.copy(ridgeSun)
    renderer.toneMappingExposure = dusk.exposure * (row.exposure ?? 1)
    const sky = dome.material.uniforms
    sky.nightMix.value = row.sky ? 1 : 0
    if (row.sky) {
      sky.nightZenith.value.set(row.sky[0])
      sky.nightHorizon.value.set(row.sky[1])
      // The glow sits behind the ridge on the side the light comes from.
      sky.glowAt.value.copy(key.position).normalize()
      sky.glowColour.value.set(row.glow ?? colour)
    }
    else sky.glowAt.value.copy(ridgeSun)
    sky.sunLight.value.set(colour).multiplyScalar(intensity)
    const [left, cast = 0xffffff] = row.land ?? [1]
    sky.nightDim.value.set(cast).multiplyScalar(left)
    // The far trees are flat pictures with no lights of their own.
    flat('Far tree line', sky.nightDim.value)
  }
}

export function configureRidgeLighting(scene, overlay, key, hemi, renderer) {
  if (renderer) bakeLamps(renderer)
  renderer.toneMapping = ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.3
  key.position.copy(ridgeSun)
  // The last of the sun grazes in low. Everything it misses is lit by the sky, by
  // light thrown back off the snow (both baked) and by the lamps and windows.
  key.color.set(0xffb07e)
  key.intensity = 2.4
  key.shadow.normalBias = .021
  key.shadow.radius = 1.75
  // No flat fill: the sky is in the bounce probes, where roofs and walls can block it.
  hemi.color.set(0x8fb1d6)
  hemi.groundColor.set(0x6c727c)
  hemi.intensity = 0
  bounceLight(renderer, scene, hemi, overlay)
  scene.fog.color.set(0x41597a)
  // Thin mountain air: the station stays crisp, the village and peaks fade to blue.
  scene.fog.near = 30
  scene.fog.far = 520
  if (scene.background?.isColor) scene.background.copy(scene.fog.color)
  if (renderer) followNight(scene, overlay, key, renderer)
}

export function buildRidge(scene, quality = 'high') {
  const low = quality === 'low'
  const surfaces = ridgeSurfaces(low)
  const {frame, build} = district(low,surfaces,() => ridgeOcclusion(low))
  const {texture,loc} = ridgeSigns()
  const world = frame(0,0)
  const lights = []
  const caps = snowCaps()
  let seed = 40888
  const rand = () => (seed = (Math.imul(seed,1664525)+1013904223) >>> 0) / 4294967296
  const exposed = (f,u,y=1.55,depth=.32) => {
    const [x,,z] = f.p(u,y,depth)
    return !boxes.some(b => y >= b.y && y < b.y+b.h && Math.abs(x-b.x)<=b.w/2 && Math.abs(z-b.z)<=b.d/2)
  }
  function faces(b, draw) {
    for (const [nx,nz] of sides) {
      const w = nx ? b.d : b.w, d = nx ? b.w : b.d
      const x = b.x + nx*d*.5, z = b.z + nz*d*.5
      if (Math.abs(x)>36.01 || Math.abs(z)>36.01) continue
      draw(frame(x,z,nx,nz),w,nx,nz)
    }
  }
  function sign(f,key,u,y,w,h,v=.18) {
    f.solid(u,y,v-.04,w+.075,h+.07,.08,iron,'metal')
    f.face(u,y,v+.003,w,h,0xffffff,'graphics',loc[key])
  }
  function diagonal(f,u0,y0,u1,y1,v,thick,color) {
    const length=Math.hypot(u1-u0,y1-y0)
    const du=(y1-y0)*thick/length*.5, dy=(u0-u1)*thick/length*.5
    const points = d => [
      f.p(u0+du,y0+dy,d), f.p(u1+du,y1+dy,d),
      f.p(u1-du,y1-dy,d), f.p(u0-du,y0-dy,d)
    ]
    const a=points(v+.07), b=points(v-.07)
    f.quad('timber',color,a[0],a[1],a[2],a[3])
    f.quad('timber',color,b[3],b[2],b[1],b[0])
    for (let i=0; i<4; i++) f.quad('timber',color,b[i],b[(i+1)%4],a[(i+1)%4],a[i])
  }
  function glass(f,u,y,w,h,warm=false,v=.065,view='') {
    f.face(u,y,v,w+.14,h+.15,iron,'metal')
    const [x,,z]=f.p(u,y,v)
    const style=(warm?0:2)+(Math.round(x*17+z*11+y*9)&1)
    // The pane carries its own odds for curtains, blind and how brightly the room burns.
    const odds=Math.floor(Math.abs(Math.sin(x*12.9898+z*78.233+y*37.719))*16777215)
    f.face(u,y,v+.006,w,h,odds,'glazing',loc[view || 'room'+style])
    if (!low) {
      for (const side of [-1,1]) {
        f.solid(u+w*side*.49,y,v+.033,.052,h,.055,trim,'metal')
        f.face(u+w*side*.49,y,v+.062,.012,h-.03,steel)
      }
      f.solid(u,y+h*.5,v+.028,w+.075,.085,.084,trim,'metal')
      f.face(u,y+h*.5+.021,v+.071,w+.06,.016,steel)
    }
    if (warm && h>1 && y<2) {
      // The lit pane is a light of its own: see ridge-light.js.
      const [x,,z]=f.p(u,0,v), [ox,,oz]=f.p(u,0,v+1)
      lights.push({kind:'window',x,y,z,nx:ox-x,nz:oz-z,w,h,power:9,range:8})
    }
    f.face(u,y,v+.025,.055,h,trim)
    f.face(u,y+h*.095,v+.026,w,.05,trim)
    f.solid(u,y-h*.5-.09,v+.035,w+.26,.12,.17,slate,'metal')
    if (!low) f.top(u,y-h*.5-.026,v+.045,w+.22,.155,0xf7fbff,'plaster')
  }
  function hatch(f,u,color) {
    f.face(u,1.23,.05,1.49,2.46,iron)
    f.face(u,1.185,.06,1.32,2.37,color,'metal')
    glass(f,u,1.72,1.03,.52,rand()<.56,.075)
    for (const side of [-1,1]) {
      f.solid(u+side*.76,1.26,.085,.115,2.52,.17,trim,'metal')
      f.face(u+side*.583,1.15,.073,.035,2.29,iron)
    }
    f.solid(u,2.52,.112,1.78,.155,.28,steel,'metal')
    caps.top(f,u,2.6,.12,1.8,.3,.1,{step:2})
    f.solid(u+.473,1.13,.119,.21,.056,.068,amber,'metal')
    f.face(u,.25,.076,1.15,.34,steel,'metal')
    // A caged bulb under the lintel.
    f.solid(u,2.415,.16,.16,.05,.14,iron,'metal')
    f.solid(u,2.345,.16,.085,.09,.085,0xffd9a0,'glow')
    for (const s of [-1,1]) f.solid(u+s*.062,2.34,.16,.012,.11,.012,iron,'metal')
    const [x,,z]=f.p(u,0,.4), [ox,,oz]=f.p(u,0,1.4)
    lights.push({kind:'lantern',x,y:2.34,z,nx:ox-x,nz:oz-z,power:4,range:4.5,color:[1,.66,.34]})
  }

  // The gables have independent timber end panels, a dark fascia, a separate
  // powder cap and an overhang. The occupied floor always ends at the collider.
  function gable(b) {
    const longX=b.w>b.d
    const f=frame(b.x,b.z,longX?1:0,longX?0:1)
    const half=(longX?b.d:b.w)*.5, depth=(longX?b.w:b.d)*.5
    const span=half+.72, d=depth+.66
    const edge=b.h-.19, ridge=edge+Math.min(2.28,span*.46)
    for (const side of [-1,1]) {
      const end=frame(b.x+(longX?side*depth:0),b.z+(longX?0:side*depth),longX?side:0,longX?0:side)
      end.quad('timber',teak,end.p(-half,b.h-.21,0),end.p(half,b.h-.21,0),end.p(.02,ridge,0),end.p(-.02,ridge,0))
      end.solid(0,b.h-.05,.09,half*2+.2,.16,.2,fir,'timber')
      const ventH=(ridge-b.h)*.4
      end.face(0,b.h+ventH,.04,.71,ventH,iron,'metal')
      for (let j=-1;j<=1;++j) end.face(0,b.h+ventH+j*.12,.051,.76,.041,steel)
      if (!low) {
        diagonal(end,-half+.05,b.h,.0,ridge-.07,.085,.13,teak)
        diagonal(end,.0,ridge-.07,half-.05,b.h,.085,.13,teak)
      }
      const l=side<0 ? -span:0, r=side<0 ? 0:span
      const yl=l?edge:ridge, yr=r?edge:ridge
      const a=f.p(l,yl,d), bb=f.p(r,yr,d), c=f.p(r,yr,-d), dd=f.p(l,yl,-d)
      const e=f.p(l,yl+.19,d), g=f.p(r,yr+.19,d), i=f.p(r,yr+.19,-d), j=f.p(l,yl+.19,-d)
      f.quad('timber',fir,e,g,i,j)
      f.quad('timber',fir,dd,c,bb,a)
      f.quad('timber',teak,a,bb,g,e)
      f.quad('timber',teak,c,dd,j,i)
      f.solid(side*span,edge+.025,0,.16,.31,2*d,iron,'metal')
      // The snow lies deep on the slope and curls over the eave.
      caps.add(f.p(side*(span+.04),edge+.17,-d),f.p(0,ridge+.19,-d),f.p(0,ridge+.19,d),f.p(side*(span+.04),edge+.17,d),
        .3+rand()*.08,{round:[1,0,1,1]})
      // Struts carry the deep eaves back to the wall.
      if (!low) {
        const n=Math.max(2,Math.round(depth*2/2.3))
        for (let k=0;k<n;k++) diagonal(f,side*half,edge-.74,side*(half+.6),edge-.01,(k/(n-1)-.5)*(depth*2-.3),.11,teak)
        for (const end of [-1,1]) {
          const u=side*(half-.13), near=end*(depth+.02), far=end*(depth+.58)
          const at=(dy,v,du) => f.p(u+du,edge+dy,v)
          f.quad('timber',teak,at(-.74,near,-.06),at(-.74,near,.06),at(-.01,far,.06),at(-.01,far,-.06))
          f.quad('timber',teak,at(-.01,far,-.06),at(-.01,far,.06),at(-.74,near,.06),at(-.74,near,-.06))
        }
      }
    }
    caps.add(f.p(-.38,ridge+.27,-d-.02),f.p(.38,ridge+.27,-d-.02),f.p(.38,ridge+.27,d+.02),f.p(-.38,ridge+.27,d+.02),.2)
    if (b.w+b.d>12) {
      f.solid(half*.42,ridge-.1,-depth*.54,.7,2.34,.81,rock,'stone')
      f.solid(half*.42,ridge+1.04,-depth*.54,.94,.2,1.03,iron,'metal')
      caps.top(f,half*.42,ridge+1.13,-depth*.54,.92,1.02,.19)
    }
  }

  function lodge(b) {
    const {x,z,w,d,h,tone}=b
    const color=colors[tone]
    world.solid(x,h*.5,z,w,h,d,color,'timber')
    world.solid(x,.49,z,w+.05,.98,d+.05,0x9b9994,'stone')
    world.solid(x,2.85,z,w+.17,.18,d+.17,fir,'timber')
    faces(b,(f,span,nx,nz) => {
      const bays=Math.max(1,Math.floor(span/2.17))
      const step=span/bays, entrance=bays>1 ? Math.floor(bays*.49):-1
      for (let i=0;i<bays;i++) {
        const u=step*(i+.5)-span/2
        if (!exposed(f,u)) continue
        if (i===entrance) hatch(f,u,tone===1?0x395561:0x71442e)
        else glass(f,u,1.76,Math.min(1.6,step*.69),1.23,rand()<.5)
        if (h>4.55 && exposed(f,u,3.81)) {
          glass(f,u,3.77,Math.min(1.91,step*.74),1.11,rand()<.2)
          if (!low && (i+tone)%3===0) {
            for (const s of [-1,1]) f.face(u+s*step*.427,3.76,.033,.243,1.19,fir,'timber')
          }
        }
      }
      for (let i=0;i<=bays;i++) {
        const u=(i-bays/2)*(span-.16)/bays
        if (!exposed(f,u,2.35)) continue
        f.solid(u,h*.5,.038,.132,h,.112,fir,'timber')
        if (!low) f.solid(u,.245,.075,.165,.49,.14,steel,'metal')
      }
      if (span>4 && h>5.1 && exposed(f,0,4.8)) {
        f.face(0,h-.48,.08,span-.2,.23,fir,'timber')
        if (!low) {
          for (let u=-span/2+.24;u<span/2-.08;u+=.58) {
            f.solid(u,h-.35,.165,.105,.122,.33,teak,'timber')
          }
        }
      }
      if (nz===1 && x===-21.5) sign(f,'cocoa',0,3.96,3,.79)
      if (nz===1 && x===-15.5) sign(f,'patrol',0,3.81,1.5,.58)
      if (nz===1 && x===13.75) sign(f,'shop',0,3.88,2.4,.71)
      if (nx===1 && x===-27.25) sign(f,'contour',0,1.84,.84,1.12,.206)
      if (nz===-1 && Math.abs(x+6.65)<.01) sign(f,'survey',0,3.85,2,.56)
      if (nz===-1 && Math.abs(x-7.075)<.01) sign(f,'depot',0,3.85,2,.61)
    })
    gable(b)
  }

  function curb(b) {
    const {x,z,w,d,h}=b
    world.solid(x,h/2,z,w,h,d,b.kind==='spruce' ? 0x71695e : rock,'stone')
    world.solid(x,h-.105,z,w+.048,.11,d+.048,steel,'metal')
    caps.top(world,x,h-.045,z,w+.05,d+.05,b.kind==='spruce' ? .12 : .1)
    const boundary=Math.max(w,d)>40
    faces(b,(f,span) => {
      if (span<1.2) return
      if (boundary) {
        for (let t=-span/2+1.05;t<span/2;t+=4.5) {
          f.solid(t,h*.5,.064,.15,h,.13,slate,'metal')
          f.face(t,h*.66,.131,.116,.29,oxide)
        }
      } else if (b.tone===1) {
        f.face(0,h*.575,.034,span-.12,.131,oxide)
      }
    })
  }

  function crate(b) {
    const {x,z,w,d,h,tone}=b
    const frameColor=tone===2 ? fir : iron
    const top=boxes.some(o=>o.y>0 && Math.abs(x-o.x)<o.w/2 && Math.abs(z-o.z)<o.d/2)
    world.solid(x,h*.5,z,w,h,d,cases[tone],tone===2?'timber':'metal')
    for (const y of [.103,h-.103]) world.solid(x,y,z,w+.034,.155,d+.034,frameColor,'metal')
    if (!top) caps.top(world,x,h,z,w+.02,d+.02,.07)
    faces(b,(f,span)=>{
      if (!exposed(f,0,h*.5,.16)) return
      for (const side of [-1,1]) {
        const u=side*(span/2-.117)
        f.solid(u,h*.5,.029,.108,h-.026,.062,frameColor,'metal')
        f.face(u,h-.11,.065,.165,.173,steel,'metal')
        f.face(u,h-.11,.066,.081,.061,iron)
        if (!low) {
          // Worn corner castings and the draw latch across the lid joint.
          f.face(u,.103,.066,.164,.136,slate,'metal')
          f.face(u,.109,.067,.078,.045,iron)
          f.face(u-side*.038,h*.5,.063,.011,h-.37,0x78888a)
          const lock=side*span*.308
          f.solid(lock,h-.186,.038,.135,.227,.074,iron,'metal')
          f.face(lock,h-.175,.078,.09,.181,steel,'metal')
          f.solid(lock,h-.133,.083,.117,.043,.033,0x9da8a0,'metal')
          f.face(lock,h-.211,.082,.038,.072,iron)
        }
      }
      if (tone===2) {
        diagonal(f,-span*.42,.17,span*.42,h-.17,.029,.092,0x8a6848)
      } else {
        const ribs=Math.max(2,Math.floor((span-.34)/.32))
        for (let i=0;i<ribs;i++) {
          const u=(i+.5-ribs*.5)*(span-.34)/ribs
          if (low) f.face(u,h*.5,.012,.026,h-.4,frameColor)
          else {
            // Two sloped returns and a crown in the pressed sheet metal.
            const edge=(l,r,dl,dr,c)=>f.quad('metal',c,
              f.p(u+l,.185,dl),f.p(u+r,.185,dr),f.p(u+r,h-.185,dr),f.p(u+l,h-.185,dl))
            edge(-.063,-.034,.001,.036,frameColor)
            edge(-.034,.034,.036,.036,cases[tone])
            edge(.034,.063,.036,.001,cases[tone])
          }
        }
        f.face(0,h*.5,.041,.48,.156,iron)
        f.face(0,h*.5,.044,.405,.104,0x151f24)
        f.solid(0,h*.5+.039,.064,.352,.045,.055,rock,'metal')
      }
      if (span>1.34) {
        const plate=tone===2 ? .012:.044
        f.solid(span*.245,.331,plate*.5,.413,.201,plate,frameColor,'metal')
        f.face(span*.245,.331,plate+.002,.377,.176,0xc9bfa9,'graphics',loc.equip)
        if (!low) {
          f.face(0,h-.28,.103,span-.12,.5,0xc19979,'weather',loc.sleet)
          if (tone!==2) f.face(0,h-.105,.021,.341,.078,0xd8c6a0,'graphics',loc.hatch)
        }
      }
    })
  }

  function panel(b) {
    const {x,z,w,d,h,tone}=b
    const isHall=h>3
    world.solid(x,h*.5,z,w,h,d,isHall ? 0xc19467 : colors[tone],'timber')
    world.solid(x,.185,z,w+.04,.37,d+.04,slate,'metal')
    world.solid(x,h-.104,z,w+.052,.2,d+.052,iron,'metal')
    if (!isHall) caps.top(world,x,h,z,w+.06,d+.06,h<2 ? .09 : .2)
    faces(b,(f,span)=>{
      if (span<.95 || !exposed(f,0)) return
      const [px,,pz]=f.p(0,1,.3)
      const inside=isHall && indoors(px,1,pz)
      for (const s of [-1,1]) {
        f.solid(s*(span/2-.096),h*.5,.058,.15,h,.121,inside?0x6d5442:trim,inside?'timber':'metal')
      }
      if (isHall) {
        if (inside) {
          // Green dado, a chair rail, limewash to the ceiling: a dark coat stands out against it.
          f.face(0,.62,.04,span-.02,1.24,0x6d9a84,'timber')
          f.face(0,(1.24+h)/2,.038,span-.02,h-1.24,0xfff8e8,'timber')
          f.solid(0,1.27,.055,span-.05,.085,.09,0x8a6c52,'timber')
        } else {
          f.face(0,.967,.04,span-.22,1.08,0x49636d,'metal')
          f.solid(0,1.57,.055,span-.18,.095,.098,trim,'metal')
        }
        if (span>1.95) {
          const n=Math.ceil((span-.6)/2.3)
          for (let i=0;i<n;++i) {
            const u=(i-(n-1)/2)*(span-.6)/n
            glass(f,u,3.04,(span-.6)/n-.14,1.35,(i+Math.round(x+z))%3===0,.065,inside?'dusk':'')
          }
        }
      } else if (span>1.24) {
        f.face(0,h-.51,.02,span-.31,.195,pearl)
        f.face(0,h-.73,.021,span-.31,.077,oxide)
        if (!low) {
          for (let u=-span*.5+.3;u<span*.5-.15;u+=.34) f.face(u,.69,.013,.05,.51,iron)
        }
      }
    })
  }

  function canopy(b) {
    const {x,z,w,d,h,y,tone}=b
    const hall=w>10
    const floor=frame(x,z)
    floor.solid(0,y+h*.5,0,w,h,d,colors[tone],h>1?'timber':'metal')
    floor.solid(0,y+h-.12,0,w+.47,.21,d+.47,iron,'metal')
    caps.top(floor,0,y+h-.02,0,w+.5,d+.5,.27)
    floor.solid(0,y+.064,0,w+.22,.15,d+.22,slate,'metal')
    // Ceiling rafters align with the structural ribs and pool lights over each bay.
    const count=Math.max(2,Math.round(d/3.2))
    for (let j=0;j<=count;j++) {
      const v=(j-count*.5)*(d-.35)/count
      // The beam ends stop short of the outer face, or the two would flicker.
      floor.solid(0,y-.13,v,w-.06,.22,.175,teak,'timber')
      if (hall) {
        floor.solid(0,y-.43,v,w-.06,.18,.145,trim,'metal')
        if (!low) {
          const n=Math.round(w/1.4), bay=(w-.16)/n
          for (let i=0;i<n;++i) {
            const u=(i-n/2)*bay
            diagonal(floor,u,y-(i%2?.43:.1),u+bay,y-(i%2?.1:.43),v,.079,0x6b5240)
          }
        }
      }
    }
    floor.top(0,.012,0,w-.02,d-.02,hall?0x9a8a74:0x8e8272,'deck')
    // Boot wear down the middle of the hall.
    if (hall) for (let k=0, v=-d/2+.7; v<d/2-.7; k++, v+=1.3) {
      const u=.34*Math.sin(k*1.7)
      floor.top(u,.014,v,1.55+.45*Math.sin(k*2.9+1),1.32,0x86765f,'deck')
      floor.top(u+.2*Math.sin(k*4.3),.016,v,.62+.24*Math.sin(k*5.1),1.32,0x75654f,'deck')
    }
    if (h>1) {
      faces(b,(f,span) => {
        const n=Math.floor(span/1.92)
        for (let i=0;i<n;i++) {
          const u=(i-(n-1)*.5)*(span-.35)/n
          glass(f,u,y+h*.5,(span-.35)/n-.205,h-.86,rand()<.2)
        }
        for (const s of [-1,1]) f.solid(s*(span*.5-.142),y+h*.5,.15,.23,h,.2,iron,'metal')
      })
    }
  }

  function stationClock() {
    const south=frame(0,7.5)
    // A summit clock sits over the centre span, visible from both arrival roads.
    south.solid(0,7.26,-1.42,3.95,5.4,3.92,colors[1],'timber')
    south.solid(0,9.96,-1.42,4.36,.21,4.32,iron,'metal')
    caps.top(south,0,10.07,-1.42,4.39,4.38,.28)
    south.solid(0,10.67,-1.42,.104,1.12,.104,iron,'metal')
    south.solid(0,11.27,-1.42,.16,.18,.16,amber,'metal')
    for (const side of [-1,1]) {
      const f=side===1 ? frame(0,8.06) : frame(0,4.1,0,-1)
      f.face(0,8.33,.04,2.73,2.73,0xffffff,'graphics',loc.clock)
      for (const j of [-1,1]) f.solid(j*1.73,7.44,.04,.13,4.98,.155,iron,'metal')
      if (side===1) sign(f,'horizon',0,5.75,2.9,.81,.185)
    }
    for (const [u,v] of [[-4.38,7.56],[4.62,7.56]]) {
      const f=frame(u,v)
      sign(f,u<0?'AL':'BR',0,3.74,1.25,.54,.13)
      for (const o of [-.45,.45]) f.solid(o,4.2,.057,.04,.42,.04,iron,'metal')
    }
    const office=frame(0,-4.56,0,-1)
    sign(office,'hall',0,5.42,2.2,.65,.21)
    for (const offset of [-5.35,4.96]) sign(office,offset<0?'BL':'AR',offset,3.76,1.25,.54,.14)
    // An elevated return pipe and painted tie-down straps run below the roof.
    for (const u of [-6.45,6.45]) {
      south.solid(u,3.926,-6,.22,.16,11.8,teak,'metal')
      for (let j=0;j<5;j++) south.solid(u,3.965,-1-j*2.43,.315,.32,.1,slate,'metal')
    }
    const heart=frame(.95,11.3)
    sign(heart,'arrival',0,1.28,1.9,.63,.19)
    sign(frame(1.1,-24,0,-1),'survey',0,1.38,2,.56,.19)
    sign(frame(-17.03,-16),'A',-1.5,2.1,1.6,.7,.222)
    sign(frame(-27.5,-18.93,-1,0),'A',0,1.76,1.6,.7,.205)
    sign(frame(22,-17.45),'B',-1.05,2.3,1.6,.7,.214)
    sign(frame(29.2,-11.4,-1,0),'contour',0,1.9,.9,1.2,.22)
    sign(frame(14.8,-4.75,1,0),'hazard',0,2.2,1.1,.69,.219)
    // Door signs hang across each broad entrance, above the maximum jump.
    const exits=['shop','hall','depot','arrival']
    const galleries=[[20.7,.31,0,1],[14,-10.5,-1,0],[25.65,-18.26,0,-1],[30,-4.1,1,0]]
    for (const [i,[x,z,nx,nz]] of galleries.entries()) {
      const f=frame(x,z,nx,nz)
      sign(f,'B',0,3.91,1.6,.7,.12)
      // The inward face names the place reached through each exit.
      const inside=frame(x,z,-nx,-nz)
      inside.face(0,3.91,-.037,2.2,.7,0xffffff,'graphics',loc[exits[i]])
      for (const s of [-1,1]) f.solid(s*.6,4.56,.07,.035,.62,.035,slate,'metal')
    }
    sign(frame(-24.25,6.51),'AL',-.02,2.2,1.25,.54,.215)
    sign(frame(-12.5,2,1,0),'AR',0,2.12,1.25,.54,.224)
    sign(frame(21.375,4.81),'BR',0,1.38,1.25,.54,.184)
    sign(frame(12,10,-1,0),'BL',0,2.14,1.25,.54,.224)
  }

  function signal(site) {
    const col=site.id==='A' ? orange:teal
    const f=frame(site.x,site.z)
    const y=.033
    function sector(r0,r1,a0,a1,color) {
      const p=(r,a) => f.p(Math.cos(a)*r,y,Math.sin(a)*r)
      f.quad('flat',color,p(r0,a0),p(r0,a1),p(r1,a1),p(r1,a0))
    }
    for (let i=0;i<96;++i) {
      const a=i*Math.PI/48, b=(i+1)*Math.PI/48
      // Brushed on in dashes and scuffed through wherever people have walked.
      if (i%8<6 && rand()>.18) sector(site.r-.2,site.r-rand()*.07,a+rand()*.012,b,col)
    }
    f.top(0,.039,0,2.1,2.1,col,'graphics',loc['mark'+site.id])
  }

  world.top(0,0,0,73.5,73.5,0xf0f6fd,'paving')
  for (const b of boxes) {
    switch (b.kind) {
      case 'trunk': break // The alpine forest already draws each collidable trunk.
      case 'lodge': lodge(b); break
      case 'spruce':
      case 'curb': curb(b); break
      case 'panel': panel(b); break
      case 'bin': if (live) cargo.push(b); else crate(b); break
      case 'canopy': canopy(b); break
      case 'plug': break
      case 'column': break // client/city-changes.js draws the standpipe.
      case 'stove': break // ridge-interior.js draws the barrel stoves.
      default: throw new Error('Unexpected Frostline fixture: '+b.kind)
    }
  }
  stationClock()
  stackFreight(scene, cargo.splice(0), low)
  dressStation(frame, loc, low, lights, caps)
  furnishRooms(scene, frame, loc, low)
  for (const site of sites) signal(site)
  const group=build(texture)
  group.name='Frostline / alpine weather station'
  for (const mesh of group.children) {
    const kind=mesh.name.split(' / ').pop()
    mesh.name='Frostline / '+kind
    if (mesh instanceof Mesh) finishRidgeMaterial(mesh,kind,surfaces.snow,texture)
  }
  group.add(caps.mesh(/** @type {Mesh} */ (group.getObjectByName('Frostline / plaster')).material))
  // Patched into the light chunk before anything compiles: see ridge-light.js.
  lightRooms(low, lights)
  // What a night needs to dress the streets: where light falls and where men can walk.
  group.userData.streetLamps = [...lights, ...doorways]
  group.userData.lanes = lanes()
  shadeGround(group)
  treadSnow(group.getObjectByName('Frostline / paving'), low)
  layTracks(scene, group.getObjectByName('Frostline / paving'), low)
  scene.add(group)
  return group
}
