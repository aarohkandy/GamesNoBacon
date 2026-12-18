import { enamel, steam } from './market.js'
import { needleAtlas } from './evergreen.js'
import { boxes as active } from '../../shared/arena.js'
import { quadExplore } from '../../shared/quad-explore.js'
import { lakeside, town, closePath } from './shoreline.js'
import { readingRoom } from './reading-room.js'
import { cherries } from './yoshino.js'
import * as T from 'three'
import { boxes } from '../../shared/quad.js'
import { ornaments, terrace, banners } from './furnishings.js'
import { fallen, springAir } from './courtyard.js'
import { streetscape } from '../metro-kit.js'
import { scan } from '../bay-surfaces.js'
import { material } from './ground.js'
import { college, library } from './collegiate.js'
export { campusSky } from './air.js'

function surfaces(low){
  const std=opt=>new T.MeshStandardMaterial({vertexColors:true,...opt})
  return {
    banner:banners(), signs:enamel(low),
    pine:needleAtlas(low),
    pasture:std({roughness:.96}),
    oak:std({...scan('wood_planks',.93,low,.51),emissive:0x3b2315}),
    cloth:std({roughness:.83,emissive:0x321b0f}),
    awning:std({side:T.DoubleSide}),
    water:std({roughness:.081,metalness:.62,envMapIntensity:2.3}),
    glow:new T.MeshBasicMaterial({vertexColors:true}),
    shell:material('red_bricks_04',1.29,low,{vertexColors:true}),
    slate:material('roof_slates_02',.52,low,{vertexColors:true}),
    concrete:std(scan('concrete',.67,low,.67)),
    trim:std({roughness:.79}),
    glass:std({roughness:.15,metalness:.66,envMapIntensity:1.6}),
    metal:std({roughness:.422,metalness:.42}),
    steel:std({roughness:.51,metalness:.29}),
    wood:std(scan('wood_planks',.94,low,.48))
  }
}

export function campus(group,quality){
  const low=quality==='low'
  cherries(group,low)
  const kit=streetscape(low)
  fallen(group,low)
  const vapour=[]
  for(const b of boxes){
    if(b.kind==='library')library(kit,b,low)
    else if(['hall','bridge','turret'].includes(b.kind))college(kit,b,low)
    else if(b.kind!=='rail'||b.z>-56)ornaments(kit,b,vapour)
  }
  terrace(kit)
  const paints=surfaces(low)
  lakeside(kit,low)
  group.add(kit.finish('UW / collegiate quadrangle',paints))
  town(kit,low)
  group.add(kit.finish('UW / university district',paints))
  readingRoom(kit,low)
  const hall=kit.finish('UW / reading room',paints)
  closePath(kit)
  const closed=kit.finish('UW / festival boundary',paints)
  group.add(hall,closed)
  const spring=springAir(group,low)
  const rising=steam(group,vapour)
  return (time,camera,reduced)=>{
    closed.visible=active!==quadExplore.boxes
    hall.visible=!closed.visible && Math.abs(camera.position.x)<26 && Math.abs(camera.position.z+15)<29
    rising(time,camera,reduced)
    spring(time,camera,reduced)
  }
}
