import { busker,strappedCase } from './busker.js'
import { boxes } from '../../shared/arena.js'
import { ridgeExplore } from '../../shared/ridge-explore.js'
import { streetscape } from '../metro-kit.js'
import { silk } from './silk.js'
import { pane } from './interiors.js'
import { friendshipGate, strings, lanternMaterial } from './gate.js'
import { blocks } from './blocks.js'
import { viaduct } from './station.js'
import { gardens } from './terrace.js'

export function kingStreet(scene,materials,loc,clock,low){
  const shop=streetscape(low),gate=streetscape(low)
  const district={...materials,silk:silk(loc,low,clock),lantern:lanternMaterial(clock),pane:pane(clock)}
  busker(shop,loc)
  strappedCase(shop)
  blocks(shop,loc,low)
  gardens(shop,loc,low)
  viaduct(shop,gate,loc,low)
  friendshipGate(shop,loc,low)
  strings(shop,low)
  const locks=gate.finish('Seattle / King Street shutters',district)
  const blocksGroup=shop.finish('Seattle / King Street',district)
  scene.add(locks,blocksGroup)
  function update(){
    locks.visible=boxes!==ridgeExplore.boxes
  }
  update()
  return update
}
