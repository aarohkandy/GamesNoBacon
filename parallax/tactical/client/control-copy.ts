type Sides = { aimSide: string; supportSide: string }

// Copy is derived from the selected hand. The mirrored screen coordinates,
// the anatomical labels on the skeleton and left/right travel stay unchanged.
export function instructions({ aimSide: aim, supportSide: off }: Sides) {
  const support = off[0].toUpperCase()+off.slice(1)
  return {
    walk: 'Step in place or lift your '+off+' hand. Lean sideways to strafe.',
    aim: 'Lift your '+aim+' wrist into the brackets. Reach past them to keep turning.',
    fire: 'Open your '+aim+' hand, then pinch thumb and index. Open to stop.',
    link: 'Lower your '+off+' hand in view, then rest it on your '+aim+' shoulder.',
    prepare: 'Open your '+off+' hand to your '+off+', then hold a pinch.',
    focus: support+' pinch below chest',
    reload: support+' pinch at chest',
    swap: support+' pinch above eyes',
  }
}

const preference = 'parallax.motion.v1'
export function readOptions() {
  try {
    const value = JSON.parse(localStorage.getItem(preference) || 'null')
    // Legacy settings stored the old default even for a hand or eye change.
    // Only an explicit choice in the new travel scheme opts into wrist travel.
    return { left: value?.left === true, eyes: value?.eyes !== false, torso: value?.travel !== 'hand', steady: value?.steady !== false }
  } catch { return { left:false, eyes:true, torso:true, steady:true } }
}
export function saveOptions(left: boolean, eyes: boolean, torso: boolean, steady = true) {
  try { localStorage.setItem(preference,JSON.stringify({left,eyes,travel:torso?'lean':'hand',steady})) }
  catch { /* Optional preferences are kept in memory when storage is blocked. */ }
}
