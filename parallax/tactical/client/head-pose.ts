import type { Landmark } from '../../src/tracking'

export type HeadHint = Readonly<{ yaw:number; pitch:number; roll:number }>

function valid(p?:Landmark): p is Landmark {
  return !!p && (p.visibility ?? 1)>=.61 && p.x>=0 && p.x<=1 && p.y>=0 && p.y<=1
}

function response(delta:number, threshold:number, gain:number, limit:number) {
  const magnitude = Math.min(limit,gain*Math.max(0,Math.abs(delta)-threshold))
  return magnitude ? Math.sign(delta)*magnitude : 0
}

// Estimate a small change in head orientation, in the player's mirrored
// frame. Project the nose onto the two local eye axes so that a tilt alone
// never reads as a turn. Shoulder scale keeps a whole-body lean separate.
function orientation(points:readonly Landmark[],aspect:number) {
  const nose=points[0], left=points[2], right=points[5], a=points[11], b=points[12]
  if (!valid(nose)||!valid(left)||!valid(right)||!valid(a)||!valid(b)) return
  const width = (a.x-b.x)*aspect
  const x = (left.x-right.x)*aspect, y = right.y-left.y
  const square = x*x+y*y
  if (!(width>.04 && x>width*.06 && x<width*.325 && Math.abs(y)<x*.89)) return
  const dx = ((left.x+right.x)*.5-nose.x)*aspect
  const dy = nose.y-(left.y+right.y)*.5
  const turn = (x*dx+y*dy)/square
  const drop = (x*dy-y*dx)/square
  if (Math.abs(turn)>.71 || drop<-.1 || drop>1.22) return
  const neck = ((a.y+b.y)*.5-nose.y)/width
  return { yaw:-turn, pitch:.43*neck-.78*drop, roll:-Math.atan2(y,x) }
}

/** Local follow view only. Retain three neutral angles until tracking is lost. */
export class HeadPose {
  private neutral?:HeadHint
  current?:HeadHint
  reset() {
    this.neutral=this.current=undefined
  }
  observe(points:readonly Landmark[],width?:number,height?:number) {
    const raw = orientation(points,width&&height ? width/height : 4/3)
    if (!raw) {
      this.current=undefined
      return
    }
    const rest = this.neutral ??= raw
    this.current = {
      yaw:response(raw.yaw-rest.yaw,.027,1.7,.41),
      pitch:response(raw.pitch-rest.pitch,.031,1.03,.25),
      roll:response(raw.roll-rest.roll,.021,.95,.34),
    }
  }
}
