// One ledger for everything said, or written up as said. No line again within four minutes, and no
// remark from two different people in one night. With no unused line left, nobody speaks.
export const AGAIN = 240
const words = text => String(text).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()

export function createAirtime(now = () => performance.now() / 1000) {
  const last = new Map() // words -> when
  const whose = new Map() // night and words -> who
  function fresh(text, who, night) {
    const key = words(text)
    return !(now() - last.get(key) < AGAIN) && (whose.get(night + ' ' + key) ?? who) === who
  }
  /** Takes the line for this man if it is unused; false means keep quiet. */
  function use(text, who, night) {
    if (!fresh(text, who, night)) return false
    const key = words(text)
    last.set(key, now())
    whose.set(night + ' ' + key, who)
    return true
  }
  /** A call: `speak` picks a recording among the wordings still unused; with none played, the given
   *  words are written up if they are unused. Returns the words to show, or null. */
  function call(text, who, night, speak) {
    const line = speak(wording => fresh(wording, who, night)) ?? text
    return use(line, who, night) ? line : null
  }
  return { fresh, use, call }
}
