# Situations

One file each: `plays/<kind>.js`. A stop with a situation does not fight; its `waves` stay in places.js
(the lamps are placed from them) and are ignored. Do not edit campaign.js, index.js or places.js for this.

```js
export const at = { place: 'north-quay', stop: 2 }   // stop counts from 0: "stop 3" in the plan is 2
export function create(ctx, at) { return { update, goal, ... } }
```

- `at` may be a list (two stops). The `at` given to `create` is your entry, so put your own settings in it.
- `deed: false` drops that place's lamp deed.
- places.js `WAYS` says which stops of a place are played, in what order and from where. A stop left out never runs.
- `choice: { give: line, pass: line }` is said after that place's choice (Osei).
- No `at` = a stub: the place plays as today. `create` runs when you arrive; the stop's own `line` was said on the walk.
- Import from places.js (`LINES`) and crew.js if you need to, never from campaign.js.

## What create() returns

| | |
|---|---|
| `update(dt, { events, light, crewEvents }) -> done` | every frame. `events` = all hand events, swallowed ones too (close, burst, give, shield). `light` = both hands now. `crewEvents` = what the crew did (stopped, struck, scared, lit, catch, hit, lamp-hit) |
| `goal()` | the line on screen: an act from hand-help.js ACTS, `words(act, ctx.camera)` — what to do and what for, one plain sentence of nine words or fewer. `''` for none |
| `filter(event) -> true` | swallow a hand event: it then does nothing (no throw, no give, no catch) |
| `receiver(aim) -> boolean` | camera: may a slow opening GIVE at this aim? Return `undefined` to leave it to the crew |
| `targets() -> [{x,y,z}]` | camera: everything a throw is meant for (a throw with nothing listed near it is judged more strictly). A resting open hand fires at it by itself unless `receiver` says true there |
| `hurt(event) -> true` | a blow or lamp reached you and you have dealt with it (no lost window, no reeling) |
| `ghost` | `'fist'`, `'palm'`, `'give'` or unset: the faint hand showing what to do. Change it whenever |
| `look` | `{x, z, y?}` where the view turns (default the stop's `look`) |
| `restful` | true: keeps running while the camera sees no hands (otherwise the director pauses you) |
| `dispose()` | runs when the PLACE is left, not when you finish |

Return true from `update` to finish: anyone still hostile is then fought as usual, the last one stopped gets the
walk-up, and the night goes on. **Keep your own hard end timer under 80 s** (at 80 the director ends you).
Never dead-end, never punish somebody for doing what the screen said.

## ctx

| | |
|---|---|
| `crew` | the crew (crew.js): `members()`, `burst`, `give`, `lamps`, `reset` ... |
| `spawn(type, x, z, {look, now, aim, tag, untouchable}) -> id` | `crew.spawn`, at exactly that spot. `look`: a named person ('child', 'oldman', 'nurse', 'prybar'...). `aim`: a point a thrower throws at while keeping their ground. `tag: 'glass'`: their lamp is stopped only by a palm within 14 degrees of them, otherwise you get a `glass` event. `untouchable`: light passes them |
| `crew.tune(id, {aim, tag, untouchable})` | the same, on someone already there or still queued |
| `crew.lure(id, x, z, speed)` | call it EVERY frame they should walk; stop calling and they stop. They do not find a way round things: give them a clear straight path |
| `crew.ember(id)` | they go down with a coal in their hands and one `lit` event comes |
| `meet(name, {x, z}, opts) -> person` | a named person (lamp-set.js PEOPLE; opts.pose 'lantern', 'cup', 'stand'). The director updates them; to move one call `person.move(x, z, face)`, set `person.x`, `.z`, `.speed`. Gone when the place is left. May be null |
| `lamp(x, y, z, scale) -> {x, y, z, lamp, glass}` | a storm lantern in the street (y about .34 on the ground). Light it with `glass.emissiveIntensity` (.2 dim, 2.2 lit). Gone when the place is left |
| `openSpot(here, fars?, swing?, high?) -> {x, z}` | a spot you can really see, in front of you |
| `beacon` | the one spare point light: move it, set `intensity` (0 when done). May be undefined. NEVER add, remove or hide a light |
| `say(line)` | `{ who, text }`, from `LINES` so it has a voice |
| `end(line)` | said as the place is left, instead of places.js `end`; `end(null)` for nothing |
| `flare(event)` | the light and sound of a burst you swallowed in `filter`, touching nobody and with no miss sound |
| `flash`, `sound` | effects and audio; call with `?.` (`sound.ting?.(k)`, `flash.caught?.({x,y,z})`) |
| `camera` | true: hands on the webcam. false: mouse |
| `still()` | reduced motion |
| `join(on)` | mouse: false stops two held buttons making the big burst. Put back when you finish |
| `pose`, `body` | the eye `{x,y,z,yaw,pitch}` and where you stand `{x,z}`, live |
| `here`, `place` | this stop `{at, look, line, waves}` and the PLACES entry |
| `towards(point, aim, degrees) -> boolean` | is this hand aim on that `{x,z}`, left to right |
| `aimDir(aim) -> {x,y,z}` | a hand aim as a world direction |
| `setLampMask(mask?)`, `setLampDark(point)` | the street lamps (no argument = woken). setLampDark does nothing until the lamp team lands it |
| `windows(n)` | wake n windows in front of you |
| `earn(text)` | this place's third window: `earn('You ...: a window wakes.')` |
| `keep(name)` | they will be on the pier: pia aurel sena toma neri marek lio osei. A finished deed keeps the place's person; a situation that drops the deed must call this itself |
| `crouch(metres)` | lower the eye; `crouch(0)` stands (done for you when you finish) |
| `photo(worth)` | keep this frame for the album |
| `save`, `source`, `stage` | the night's save, the hand source, the THREE scene (add only meshes you made at create, with materials already warm) |

## A whole one

```js
export const at = { place: 'south-quay', stop: 1 }
export function create(ctx) {
  const lamp = ctx.lamp(-21.5, .34, 16.4)
  let t = 0, lit = 0
  return {
    ghost: 'fist',
    look: { x: lamp.x, z: lamp.z },
    update(dt, { events }) {
      t += dt
      if (!lit && events.some(e => e.type === 'burst' && ctx.towards(lamp, e.aim, 18))) {
        lit = t
        lamp.glass.emissiveIntensity = 2.2
      }
      return lit ? t > lit + 2 : t > 40
    },
    goal: () => lit ? '' : 'Throw at the lamp.'
  }
}
```

## The headless player

`tactical/tests/plays/<kind>.js` exports `drive(state) -> input`, called every frame of your situation:

```js
export function drive({ playing, play, stop, pose, crew, skill }) {
  return { at: { x: -21.5, y: .4, z: 16.4 }, fist: true }
}
```

`input` is what is held THIS frame: `at` (world point to aim at), `fist` (left button), `space`, `shield`
(right button), `shift` (held as `fist` is let go = give). Letting go throws, so hold `fist` for the charge you want
(lance after .8 s). Return null or `{}` for empty hands. `playing` is the object your `create` returned, so expose on
it whatever the driver needs to see. For the case above:

```js
let held = 0
export function drive({ dt }) {
  held = (held + dt) % 1.2
  return { at: { x: -21.5, y: .4, z: 16.4 }, fist: held < 1 }
}
```

## In the real page

`kit/segments.mjs`: `open('parallax', '<place id>')`, click `#carry-mouse`, move and hold the real mouse.
With `?qa=1&probe=1` in the address, `__night.state` shows `phase`, `play`, `stop` and `playing`.
