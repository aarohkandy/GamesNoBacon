import { blower } from './rotor.js'
import { hydroponics,orrery } from './orrery.js'
import * as T from 'three'
import { boxes } from '../../shared/arena.js'
import { capeExplore } from '../../shared/cape-explore.js'
import { fittings } from '../../shared/cupola.js'
import { dockyard } from '../orbital-geometry.js'
import { floorSeams,polishedDeck } from './floor.js'
import { stairHall,galleryBridge } from './stairs.js'
import { habitatFinishes } from './light.js'
import { shellWalls } from './shell.js'
import { equipment } from './furniture.js'
import { buildDome,controls } from './dome.js'

export function habitat(scene,stock,quality){
  const group=new T.Group()
  group.name='Aphelion / port habitat'
  scene.add(group)
  const {uniforms,materials,floor}=habitatFinishes(stock,quality==='low')
  const dock=dockyard(quality,materials)
  stairHall(dock)
  galleryBridge(dock)
  const air=blower(group,dock)
  shellWalls(dock)
  polishedDeck(group,floor)
  floorSeams(dock)
  const shutter=buildDome(group,dock,uniforms)
  let spin
  for(const [i,b] of fittings.entries()){
    dock.locate(b.x,b.z)
    if(['pilot','station','helm','glass'].includes(b.role))controls(dock.frame(0,0),b,dock.low)
    else if(b.role==='model')spin=orrery(group,dock,b)
    else if(b.role==='tree'||b.role==='seeds')hydroponics(dock,b,i)
    else equipment(dock,b)
  }
  const walls=dock.finish(group)
  walls.name='Aphelion / port structures'
  group.userData.reflection=uniforms
  group.visible=boxes===capeExplore.boxes
  return function update(time,camera){
    group.visible=boxes===capeExplore.boxes
    if(!group.visible)return
    uniforms.habitatTime.value=time
    air(time)
    spin?.(time)
    shutter(time,camera)
  }
}
