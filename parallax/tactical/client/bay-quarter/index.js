import { grove } from './grove.js'
import { cityAtlas } from './atlas.js'
import { avenue } from './avenue.js'
import { landmarks } from './landmarks.js'
import { blocks } from './blocks.js'
import { signal } from './signal.js'
import { grantGate } from './gate.js'

export function california(kit,materials,uv,low){
  materials.district=cityAtlas(uv,low)
  blocks(kit,uv,low)
  landmarks(kit,uv,low)
  avenue(kit,uv,low)
  signal(kit,uv,low)
  grantGate(kit,uv,low)
  grove(kit,materials,low)
}
