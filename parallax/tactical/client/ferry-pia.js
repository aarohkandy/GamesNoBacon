// Pia in South Quay's ferry moment (campaign.js drives, ferry.js times it): she goes ahead on a captured walk,
// waits facing you, watches your lamp as your palm goes up, then turns to the road on her own feet, steps out and
// points as the posts catch, and looks back at you to say what she sees. `p` is lamp-set.js's person: her tin and
// flame follow her hands by themselves. Positions are the stage's, which is the street's (the world's).
import { Vector3 } from 'three'

const SHORT = .85 // crew-body `short`: under her scale, a stride covers that much less ground
// [clip, metres a second it was captured at, the fastest ground speed it takes]
/** @type {[string, number, number][]} */
const GAITS = [['walk_slow', .891, .7], ['walk', 1.222, .95], ['walk_fast', 1.538, 1.7], ['run', 2.932, 3]]
const TURN = 75 * Math.PI / 180 // from facing you to facing down the road
const STEP = .3
// her candle's light, metres from her head bone, and how strong while she waits and while she points
const CHIN = { ahead: .22, below: .22, still: 2.8, pointing: 2.8 }
// the arm: a little left of her chest and up at the lamps, the forefinger out
const AIM = 40 * Math.PI / 180, UP = 15 * Math.PI / 180, FINGERS = [.5, 0, .85, .95, .95]

/** `route`: the way to her spot, last point the spot. `eye`: where you will stand. `lamp`, `far`: the road's two ends.
 *  Returns { cue(beat), update(dt) }; cues are ferry.js's. */
export function createFerryPia(p, { route, speed, eye, lamp, far, glow = /** @type {{ intensity: number, position: import('three').Vector3 } | null} */ (null) }) {
  const root = p.group, kit = p.body.person, face = p.body.expression
  const S = (root.scale.x || 1) * SHORT
  const spot = route.at(-1), turned = Math.atan2(eye.x - spot.x, eye.z - spot.z) + TURN
  let way = [...route], walking = false, road = -1, back = false, stepped = 0, gazing = false, pointing = 0
  const at = new Vector3(), dir = new Vector3(), gaze = new Vector3(), you = new Vector3(eye.x, 1.55, eye.z)
  const goal = { position: new Vector3(), along: new Vector3(), palm: new Vector3(0, -1, 0), curl: FINGERS }

  // the tin's forearm: cupped up under her chin, and held a little higher once she has it in one hand
  const [upper] = p.pose.armL || [[.2, -.9, .45]], cupped = [-.5, .34, .84], lifted = [-.45, .48, .78]
  p.pose.armL = [upper, cupped]
  p.pose.armR = [[-.2, -.9, .45], [.5, .34, .84]]
  // Her candle lights her from under the chin: the flame's own light, kept there on the side her face is turned to
  // wherever the tin goes, so the warm is on her chin and in her eyes when she looks round at you.
  const under = new Vector3(), side = new Vector3(), to = new Vector3(), move = p.update
  p.update = (dt, moving) => {
    move(dt, moving)
    if (!glow) return
    p.body.head(under)
    const turn = root.rotation.y, at = face.look
    to.set(Math.sin(turn), 0, Math.cos(turn))
    if (at) {
      const x = at.x - under.x, z = at.z - under.z, d = Math.hypot(x, z) || 1
      to.set(to.x * .2 + x / d, 0, to.z * .2 + z / d).normalize()
    }
    // (her head turns at its own pace, and the light with it)
    if (side.lengthSq()) side.lerp(to, 1 - Math.exp(-dt / .25)).normalize()
    else side.copy(to)
    under.addScaledVector(side, CHIN.ahead).y -= CHIN.below
    glow.position.copy(root.parent.worldToLocal(under))
  }
  const [clip, made, most] = GAITS.find(g => speed <= g[2]) || GAITS.at(-1)
  const pace = Math.min(most, speed)
  const yaw = () => { dir.set(0, 0, 1).applyQuaternion(root.quaternion); return Math.atan2(dir.x, dir.z) }
  // as a plain heading: a turn made through the quaternion leaves rotation.y reading mirrored
  const head = to => root.rotation.set(0, to, 0)
  const ease = (to, rate, dt) => {
    const from = yaw()
    head(from + Math.atan2(Math.sin(to - from), Math.cos(to - from)) * Math.min(1, rate * dt))
  }
  const play = (name, options) => kit?.play(name, options)

  function walk(dt) {
    let left = pace * dt
    while (way.length && left > 0) {
      const to = way[0], x = to.x - root.position.x, z = to.z - root.position.z, d = Math.hypot(x, z)
      if (d <= left) {
        root.position.set(to.x, root.position.y, to.z)
        left -= d
        way.shift()
        continue
      }
      ease(Math.atan2(x, z), 9, dt)
      root.position.x += x / d * left
      root.position.z += z / d * left
      left = 0
    }
    if (!walking && way.length) walking = true, play(clip, { fade: .25, speed: pace / (made * S) })
    if (walking && !way.length) {
      walking = false
      play('idle', { fade: .3 })
      // a captured turn, round to face you
      kit?.face(at.set(eye.x, 0, eye.z))
    }
  }

  function point(dt) {
    pointing = Math.min(1, pointing + dt / .4)
    p.pose.wR = 1 - pointing
    p.pose.armL = [upper, cupped.map((v, i) => v + (lifted[i] - v) * pointing)]
    if (glow) glow.intensity = CHIN.still + (CHIN.pointing - CHIN.still) * pointing
    if (!kit) return
    const from = yaw() + AIM
    goal.along.set(Math.sin(from) * Math.cos(UP), Math.sin(UP), Math.cos(from) * Math.cos(UP))
    kit.joint('R UpperArm', at)
    const reach = at.distanceTo(kit.joint('R Forearm', gaze))
    goal.position.copy(at).addScaledVector(goal.along, reach * 1.9 + .06)
    kit.reach('right', goal)
  }

  if (glow) glow.intensity = CHIN.still
  return {
    cue(beat) {
      if (beat === 'palm') gazing = true
      if (beat === 'road' && road < 0) {
        road = 0
        way = []
        walking = false
        root.position.set(spot.x, root.position.y, spot.z)
        play('turn_left_90', { fade: .2, speed: 1.35 })
      }
      if (beat === 'windows') back = true
    },
    update(dt) {
      // the clips are played here, never by the body's own gait
      p.speed = 0
      head(yaw())
      if (road < 0) {
        if (walking || way.length) walk(dt)
        face.look = gazing ? gaze.set(lamp.x, lamp.y, lamp.z) : walking ? undefined : you
      } else {
        const was = road
        road += dt
        // round to the road, then one step out along it
        if (road > 1.5 && stepped < STEP) {
          if (was <= 1.5) play('walk_slow', { fade: .25, speed: 1 })
          const s = Math.min(STEP - stepped, .891 * S * dt * Math.min(1, (road - 1.5) / .2))
          stepped += s
          const to = yaw()
          root.position.x += Math.sin(to) * s
          root.position.z += Math.cos(to) * s
          if (stepped >= STEP) play('idle', { fade: .35 })
        }
        if (road > 1.3) ease(turned, 4, dt)
        if (road > 1.1 && road < 6.5) point(dt)
        else if (road >= 6.5) {
          kit?.reach('right', null)
          p.pose.wR = Math.min(1, (p.pose.wR ?? 1) + dt / .5)
          p.pose.armL = [upper, lifted.map((v, i) => v + (cupped[i] - v) * p.pose.wR)]
          if (glow) glow.intensity = CHIN.pointing + (CHIN.still - CHIN.pointing) * p.pose.wR
        }
        // her eyes run down the road with the posts, then come back to you
        const k = Math.min(1, road / 2)
        face.look = back ? you : gaze.set(lamp.x + (far.x - lamp.x) * k, lamp.y, lamp.z + (far.z - lamp.z) * k)
        // her mouth moves for her line
        const said = road - 3.5
        face.mouth = said > 0 && said < 1.7 ? .06 + .3 * Math.abs(Math.sin(said * 11) * Math.sin(said * 4.3)) : 0
      }
      p.x = root.position.x
      p.z = root.position.z
    }
  }
}
