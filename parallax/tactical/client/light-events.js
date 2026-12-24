// BLACKOUT contract between input (fist.ts = camera, mouse-light.js = mouse), the director (campaign.js),
// hands (models.js rig) and light (flash.js). Change only through the lead.
//
// An input source has update(dt, nowMs) -> { events: LightEvent[], light: LightState }, and dispose().
//   aim  = { yaw, pitch } radians relative to the camera's forward. yaw + = right, pitch + = up.
//   hand = 'left' | 'right' | 'both'   (the PLAYER's hand)
//   t    = performance.now() of the camera capture or mouse event that caused it
// LightEvent:
//   { type:'close',  hand, aim, t }                      fist just closed (CATCH is judged from this)
//   { type:'burst',  hand, tier, charge, aim, t, by? }   tier = key of TIERS; charge in seconds; by 'lock' = the
//                                                        open palm's own shot, one a beat (mouse: left held)
//   { type:'give',   hand, open, aim, t }                every frame while opening slowly; open 0..1
//   { type:'shield', hand, on, aim, t }
//   { type:'fizzle', hand, t }                           hand lost while charged
// LightState (every frame; drives the hand rig, the gather glow, lean and pause):
//   { left: Hand, right: Hand, lean: -1|0|1, lostMs: number }        lostMs = time since any hand seen
//   gathering() -> null | { hand, k: 0..1, target }  an open palm (mouse: left held) gathering at a listed target; a
//            target may carry gather: seconds to ask for longer than the usual
//   Hand = { present, open: 0..1, charge: seconds (0 = not gathering), shield: bool, aim, joined: bool,
//            landmarks?: [{x,y,z}] x21 }   camera only, for posing the fingers
// Light: renderer.world.flash.burst({ origin:{x,y,z}, dir:{x,y,z}, cone /*deg half-angle*/, range, big })
//   passes the 3-per-second gate; returns false when it was refused (dim, but it still hits).
export const TIERS = Object.freeze({
  spark: { min: .15, cone: 18, range: 10 },
  lance: { min: .8, cone: 8, range: 28 },
  full: { min: 1.5, cone: 5, range: 40 },
  big: { min: .8, cone: 45, range: 18, cooldown: 2 }
})
// Metres a second a thrown light runs: impact.js draws it, crew.js answers when it arrives. Slow enough to see it go.
export const FRONT_SPEED = 55
export const tierFor = charge => charge >= TIERS.full.min ? 'full' : charge >= TIERS.lance.min ? 'lance' : 'spark'
export const idleHand = () => ({ present: false, open: 1, charge: 0, shield: false, joined: false, aim: { yaw: 0, pitch: 0 } })
