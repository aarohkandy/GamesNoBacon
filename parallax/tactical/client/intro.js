// The first minute of South Quay (DESIGN item 5). No DOM, no three.
// Fun in ten seconds: a mouse player starts with the fist already lit (`warm`),
// and crowbars walk in within seconds whether or not they act.
//
// DIRECTOR HOOK, for place 0 while save.seenIntro is false, instead of its stops:
//   const intro = createIntro({ crew, say })          // same crew and say({who,text}) the campaign uses
//   each frame: const s = intro.update(dt, { events, light, pose, alive: <living crew count> })
//     events/light = the input source's; pose = the camera pose {x,z,yaw}.
//   s.at, s.look  walk the camera to s.at, then face s.look
//   s.dim         0..1 black overlay        s.slow  multiply into crew.update's slow
//   s.ghost       null|'raise'|'fist'|'open'|'palm'|'give'   show a ghost hand doing it (stuck 8 s)
//   s.offerMouse  true once something has been stuck 20 s
//   s.window      true from the moment Pia has her light: the first window in town comes on
//   s.done        finish the place as usual (place.end plays, seenIntro saves)
//   Hits never restart during the intro. Keep routing bursts, shield and give to crew as usual.
//   intro.receiver(aim, pose) is true when Pia can be given light: OR it into fist.ts's `receiver`.

const at = (x, z) => ({ x, z })
export const PIA = Object.freeze(at(1.5, 22))
const START = at(-2.6, 26), BESIDE = at(-.4, 24.6)
export const QUAY = at(-2, 14)
const GHOST = 8, AUTO = 20
const angle = a => Math.atan2(Math.sin(a), Math.cos(a))
const iri = text => ({ who: 'Iri', text })
const pia = text => ({ who: 'Pia', text })

// min: seconds the beat always lasts. need: what the player must do (null = only min).
// auto: seconds before it goes on without them. hold: seconds to enjoy having done it.
export const BEATS = Object.freeze([
  { id: 'call', line: iri('If you can hear me, lift your hands.'), min: 0, need: 'raise', auto: 5, hold: 0 },
  { id: 'fist', line: iri('There you are. Close one. Tight.'), missed: iri('Close one hand. Tight.'), after: 'call', min: 0, need: 'fist', auto: 5, hold: 0 },
  { id: 'release', line: iri("That red is you. Now let go, all at once."), mouse: iri('That red is you. Now click, and let it go.'), missed: iri('Now open it, all at once.'), after: 'fist', min: 0, need: 'open', auto: 5, hold: 1.2 },
  { id: 'prybars', line: iri("Crowbars. Don't hurt them. Just make them look away."), min: 3, need: 'open',
    spawn: [['prybar', -3.3, 18], ['prybar', -.6, 17.6]] },
  // The camera walks up to them here (campaign.js). `missed` = said when the hands never did the thing.
  { id: 'bike', line: iri('Look at them. The tall one mended my bike when I was nine.'), missed: iri('They have gone back in. For now.'), after: 'prybars', min: 6 },
  { id: 'look', line: iri('Forty windows on this quay. Somebody is behind every one.'), min: 4 },
  { id: 'lamp', line: iri('Lamp coming. Hand flat, palm out. Hold it there.'), mouse: iri('Lamp coming. Hold the right button. Keep it held.'), min: 3, need: 'palm',
    spawn: [['thrower', -2.6, 17.5]] },
  { id: 'morrow', line: iri('The Morrow is out in that fog. Forty people, no harbour light.'), min: 5 },
  { id: 'only', line: iri("Those hands are the only light I've got for them."), min: 4 },
  { id: 'shelter', line: iri('Under the tram shelter. Someone small. Go gently.'), min: 4 },
  { id: 'pia', line: pia("I can't find our window. I only brought my tin."), min: 4, need: 'give',
    spawn: [['frightened', PIA.x, PIA.z, 'Pia']] },
  { id: 'warm', line: pia("It's warm. It stays if I don't breathe on it."), missed: pia("It's all right. I'll wait for the next one."), after: 'pia', min: 5 },
  { id: 'window', line: iri("Third floor. Look. That's the first one."), min: 5 },
  { id: 'ours', line: pia("That's ours. Mum will see it when she wakes."), missed: pia("That's ours. Is Mum awake?"), after: 'pia', min: 5 },
])

export function createIntro({ crew, say, warm = false }) {
  const spawnAll = beat => { for (const s of beat.spawn || []) crew.spawn(...s) }
  let i = -1, time, stuck, ready, alive, dim = 0, offerMouse = false, lit = false, told, spoke, early = false
  // What the player really did, so that no line says otherwise.
  const did = new Set()

  function enter(next) {
    i = next
    time = stuck = ready = spoke = 0
    alive = Infinity
    told = {}
    const beat = BEATS[i]
    if (!beat) return
    // A mouse player starts at 'release' with the fist already lit, so the red is real.
    say(beat.missed && !did.has(beat.after) && !(warm && beat.id === 'release') ? beat.missed : warm && beat.mouse || beat.line)
    spawnAll(beat)
    if (beat.id === 'warm') lit = true
  }

  const towardPia = (aim, pose, within) =>
    Math.abs(angle(pose.yaw - Math.atan2(pose.x - PIA.x, pose.z - PIA.z) - aim.yaw)) < within * Math.PI / 180

  const hands = light => [light.left, light.right]

  // Has the player done this beat's thing? `ready` latches the parts that take time.
  function met(beat, dt, { events, light, pose, alive: living }) {
    if (beat.need === 'raise') return hands(light).some(h => h.present)
    // Thrown before being asked: that is the lesson done.
    if (beat.need === 'fist') {
      if (events.some(e => e.type === 'burst')) early = true
      return early || hands(light).some(h => h.charge >= .8)
    }
    if (beat.id === 'release') {
      if (events.some(e => e.type === 'burst')) ready = 1
      return !!ready
    }
    if (beat.id === 'prybars') {
      // Each one stopped is progress, so the stuck clock starts again.
      if (living < alive) stuck = 0
      alive = living
      return living === 0
    }
    if (beat.need === 'palm') {
      if (hands(light).some(h => h.shield)) ready ||= .001
      if (!ready) return false
      ready += dt
      return ready > 5 || living === 0
    }
    // give
    for (const e of events) {
      if (e.type === 'close' && !told.how) {
        told.how = true
        say(iri("Not like that. Slowly. Like you're showing her."))
      }
      if (e.type === 'burst') {
        if (!told.flinch) say(pia('Ow. Too bright.'))
        told.flinch = true
        told.back = time + 3
      }
      if (e.type === 'give' && e.open >= .9 && towardPia(e.aim, pose, 20)) ready = 1
    }
    // A burst sends her into hiding; she comes back out.
    if (told.back && time > told.back) {
      told.back = 0
      crew.reset()
      spawnAll(beat)
    }
    return !!ready
  }

  enter(warm ? BEATS.findIndex(b => b.id === 'release') : 0)
  return {
    get beat() { return BEATS[i]?.id },
    receiver: (aim, pose) => BEATS[i]?.id === 'pia' && towardPia(aim, pose, 15),
    update(dt, ctx) {
      let beat = BEATS[i], ghost = null, done = false
      if (beat) {
        time += dt
        const hit = !beat.need || met(beat, dt, ctx)
        if (beat.need && !hit) {
          // The stuck clock waits for the line to land before it runs.
          stuck += dt
          if (stuck > Math.min(GHOST, (beat.auto ?? AUTO) - 1)) ghost = beat.need
        }
        const auto = beat.need && stuck > (beat.auto ?? AUTO)
        if (stuck > AUTO) offerMouse = true
        // A prompt leaves as soon as the hand has answered it.
        if (beat.id === 'prybars' && ctx.events.some(e => e.type === 'burst')) told.used = true
        done = hit || !!told.used || (beat.need === 'palm' && ready > 0)
        if (beat.need && hit) did.add(beat.id)
        // Once done, a beat with a need holds only a breath, not its whole minimum.
        if (hit) spoke += dt
        if (auto || (hit && time >= beat.min && (!beat.need || spoke >= (beat.hold ?? .8)))) {
          if (beat.id === 'prybars' || beat.id === 'lamp') (crew.calm || crew.reset).call(crew)
          enter(beat.id === 'fist' && early ? i + 2 : i + 1)
          beat = BEATS[i]
          ghost = null
          done = false
        }
      }
      const id = beat?.id
      const near = !beat || i >= BEATS.findIndex(b => b.id === 'shelter')
      return {
        beat: id || null,
        ask: beat?.need && !done ? id : null,
        at: near ? BESIDE : START,
        look: near ? PIA : QUAY,
        // The thrown lamp hangs at half speed until a palm rises.
        slow: id === 'lamp' && !ready ? 2 : 1,
        dim, ghost, offerMouse, window: lit, done: !beat, gave: did.has('pia'),
      }
    },
  }
}
