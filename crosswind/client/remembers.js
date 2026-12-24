// The city remembers last night: from Tuesday, one big thing is where the player is first looking,
// put there by what they did the night before, and the man beside them says so.
// What hangs is slung from wall to wall over 3.5 m, where nobody walks; what lies or stands is solid
// where it needs to be (shared/remembered.js). Every variant is built at load (nights.js), so warm()
// compiles it; a night only shows one. No lights, no shadows. The things: remembers-things.js.
import { MATCHES, loadSave, letGo, verdict, didNothing, remembered } from '../shared/campaign.js'
import { thing, laid, spot } from './remembers-things.js'
import { streetHeight } from './rainstreet-height.js'
import { storage } from './launcher-mode.js'

export { remembered }

const DAYS = MATCHES.map(m => m.day)
const MAPS = MATCHES.map(m => m.map)
const live = typeof window !== 'undefined' && typeof Image !== 'undefined'

// The player's first place each night and where they look (shared/landmarks.js); how far ahead and to
// the right of it a hung thing is, and the walls its wire is strung between: metres to the left and
// right of it, and the wire's height. Laid things have their own spots (shared/remembered.js).
const PLACE = {
  Tuesday: { x: 7.3, z: -32.5, yaw: 1.48, ahead: 9.5, right: -3, walls: { left: 24.3, right: 8.15, y: 7.9 } },
  Wednesday: { x: 0, z: 34, yaw: -.04, ahead: 11, right: 0, walls: { left: 8.7, right: 8.3, y: 7.8 } },
  // Abel's side of the Cape is open: the right end of each wire is on a post on the house roof there.
  Thursday: { x: -5, z: -32, yaw: 2.85, ahead: 11, right: 0, lift: -.8, walls: { left: 11.6, right: 9.6, y: 8, post: 6.3, back: -1 } },
  Friday: { x: 0, z: 29, yaw: 0 },
  Saturday: { x: 9, z: -31, yaw: 3.07 },
  Sunday: { x: 0, z: 34, yaw: -.06, ahead: 11, right: 0, lift: -.8, walls: { left: 8.7, right: 8.3, y: 8.45 } }
}

// What is said under each thing. public/voice/remember_<id>.m4a holds exactly these words.
export const SAID = Object.freeze({
  tue_won: 'We heard your wire. Look what they hung up for us.',
  tue_lost: 'That tram got past us. Now their flags hang over our heads.',
  wed_won: 'We held the square.',
  wed_lost: 'They took the square. That was our banner.',
  thu_won: 'Old Abel lit every lamp he had. That is for you.',
  thu_lost: 'We lost the avenue. They are still chalking up the count.',
  fri_won: 'You turned that boat round. We kept her anchor.',
  fri_lost: 'They got ashore. That is their cargo coming in.',
  sat_won: 'You got the money out. There is bread for every house.',
  sat_lost: 'Our money is still shut behind that iron door.',
  sun_home: 'You let those boys go home. They left us their coats.',
  sun_shot: 'They asked to go. Those candles are for them.',
  sun_held: 'The army stopped at the station. Those are their rifles.',
  sun_lost: 'That train got through. The army is in the city.',
  nan: 'Davy cannot stand. I have come in his place.'
})

// The same things as the night's last page names them, before they are seen.
export const SEEN = Object.freeze({
  tue_won: 'Our red banner hung across Clock Court.',
  tue_lost: 'The Company\u2019s flags hung over Clock Court.',
  wed_won: 'Their lorry, burnt out across the rails.',
  wed_lost: 'Our banner, burnt, over the avenue.',
  thu_won: 'Every lamp Abel has, lit over the Cape.',
  thu_lost: 'The count of our dead, chalked up over the Cape.',
  fri_won: 'Their boat\u2019s anchor, lying on the quay.',
  fri_lost: 'Their cargo, stacked on the quay.',
  sat_won: 'Bread for every house, on a table at Frostline.',
  sat_lost: 'The iron door at Frostline, still shut.',
  sun_home: 'The coats of the soldiers who went home, under a white flag.',
  sun_shot: 'Black cloth and candles for the soldiers who were shot.',
  sun_held: 'The soldiers\u2019 rifles, stacked on the stones.',
  sun_lost: 'The army\u2019s colours over the avenue.'
})
// Wednesday's other memory (save.boy): the man beside you, a little after the first thing, and the
// night's last page. No recording says these, so they are read, not heard.
export const BOY_SAID = Object.freeze({
  spared: 'And that boy got down alive. He left you his lamp on the crate.',
  cut: 'You cut that boy loose. That is what came down.'
})
export const BOY_SEEN = Object.freeze({
  spared: 'The boy came down alive, and left us his lamp and cap.',
  cut: 'A torn cable and a dead lamp, from the basket you cut loose.'
})
// After Sunday there is no next night: there is Monday morning (story.js).
const MORNING = {
  won: 'The tram running again, and the street out to meet it.',
  settled: 'The tram running, and three men left standing by.',
  lost: 'The men walking back to work, heads down.'
}

/** What night `index` has put in front of the player next, for its last page: [heading, what].
 *  `save` already holds the night. A lost night can be fought again, so it is said as what will
 *  happen if the week moves on. */
export function foretold(save, index) {
  const won = save.won[index]
  if (typeof won !== 'boolean') return null
  const heading = won ? 'Tomorrow, because of tonight' : 'If the week moves on, you will find'
  const boy = DAYS[index + 1] === 'Thursday' && BOY_SEEN[save.boy]
  if (index < MATCHES.length - 1) return [heading, SEEN[remembered(save, DAYS[index + 1])] + (boy ? ' ' + boy : '')]
  return [won ? 'Monday morning, because of this week' : heading, MORNING[verdict(save.match > index ? save : letGo(save))]]
}

// ---- the things ------------------------------------------------------------------------------------
/** Builds every thing that can stand on this map. Returns show(time, dayKey). */
export function buildRemembers(scene, map) {
  const built = []
  for (const id of [...Object.keys(SAID), 'boy_spared', 'boy_cut']) {
    const day = id.startsWith('boy_') ? 'Thursday' : DAYS.find(d => d.slice(0, 3).toLowerCase() === id.slice(0, 3))
    if (!day || MAPS[DAYS.indexOf(day)] !== map) continue
    const at = PLACE[day], sin = Math.sin(at.yaw), cos = Math.cos(at.yaw)
    const group = thing(id, at.walls)
    if (laid(id)) {
      const [x, z] = spot(id)
      group.position.set(x, map === 'storm' ? streetHeight(x, z) : 0, z)
      // The door is let into the front of the wall it faces, which looks north.
      if (id === 'sat_lost') group.rotation.y = Math.PI
      // The crate faces the man who starts there.
      if (day === 'Thursday') group.rotation.y = at.yaw
    } else {
      group.position.set(at.x - sin * at.ahead + cos * at.right, at.lift ?? -.45, at.z - cos * at.ahead - sin * at.right)
      group.rotation.y = at.yaw
    }
    group.name = 'Remembers / ' + id
    group.visible = false
    group.userData = { id, day, hung: !laid(id) }
    scene.add(group)
    built.push(group)
  }
  let key = null, read = 0, on = null, also = null
  return (time, day) => {
    // The week is written when a night ends; once a second is soon enough to notice.
    if (day !== key || time - read > 1 || time < read) {
      key = day
      read = time
      const week = live ? loadSave(storage()) : null, id = week && remembered(week, day)
      on = built.find(g => g.userData.id === id) ?? null
      also = id && day === 'Thursday' ? built.find(g => g.userData.id === 'boy_' + week.boy) ?? null : null
    }
    for (const group of built) group.visible = group === on || group === also
    // What hangs from long ropes never quite stops moving.
    if (on?.userData.hung) on.rotation.z = Math.sin(time * .7) * .004
  }
}

// ---- the word for it ------------------------------------------------------------------------------
let said = '', since = null, clock = 0, then = null

/** Once a night, a moment into the first round: the one beside you says what hangs there.
 *  Returns { name, text, file } when it is time, else null. `quiet` while an opening shot is on. */
export function remark(game, player, day, quiet, now, save) {
  if (!game || !day || game.round !== 1 || (game.phase !== 'buy' && game.phase !== 'live') || quiet) {
    if (game?.phase === 'finished') said = ''
    since = null
    return null
  }
  // A match started over is a new night for this.
  if (game.time < clock) said = ''
  clock = game.time
  since ??= now
  if (now - since < 700) return null
  const match = game.seed + ' ' + day
  if (said === match) {
    // The boy comes second, when the first has been heard.
    if (then?.match !== match || now < then.at) return null
    const { word } = then
    then = null
    return word
  }
  const week = save ?? loadSave(storage())
  const id = remembered(week, day)
  if (!id) return null
  said = match
  const mate = game.players.find(p => p.mate && p.team === player.team)
  const boy = day === 'Thursday' && BOY_SAID[week.boy]
  then = boy ? { match, at: now + 5500, word: { name: mate?.name ?? 'Davy Rue', text: boy, file: null } } : null
  // Nan is only here because Davy was hurt last night: that comes first.
  const line = mate?.name === 'Nan Rue' ? 'nan' : id
  // These lines thank him. Say none after a night he did nothing in, nor hear a wire he never set.
  const did = week.deeds?.[DAYS.indexOf(day) - 1]
  if (line !== 'nan' && (didNothing(did) || (line === 'tue_won' && did && !did.set.length))) return null
  return { name: mate?.name ?? 'Davy Rue', text: SAID[line], file: 'remember_' + line }
}
