import { parked } from './parked.js'
import { visitors } from './visitor.js'
import { hill } from '../../shared/bay-hill.js'
import { promenade } from '../bay-street.js'
import { parterres } from './garden.js'
import { pavement } from './grade.js'
import { houses } from './houses.js'
import { park } from './summit.js'

export function russianHill(kit,materials,uv,low){
  for(const b of hill)if(b.role==='landing')promenade(kit,b,low)
  pavement(kit,materials,low)
  parterres(kit,materials,low)
  houses(kit,materials,uv,low)
  park(kit,uv,low)
  visitors(kit,materials,uv,low)
  parked(kit,materials,uv,low)
}
