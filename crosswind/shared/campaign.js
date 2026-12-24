// Strike Night: seven matches over one week, and a city that carries its damage.
// Pure data and state. The browser passes localStorage in; tests pass a Map shim.
import { CHANGES, TRAM_BIT } from './changes.js'

export const SAVE_KEY = 'crosswind.campaign'

// side: 'attack' plays team a, 'hold' plays team b. `broken` starts that change already done.
export const MATCHES = [
  {
    day: 'Monday', title: 'Last Tram', map: 'storm', side: 'attack', level: 2, foe: 2.3, wins: 3, gear: ['pulse', 'gust'], botWait: 8,
    before: ['THE LAST TRAM RUNS AT NINE WITH COMPANY MEN ABOARD', 'WE HAVE PISTOLS AND TWO GUNS FROM THE DOCKS', 'GET THE WIRE UP AT A OR B. THEN COME HOME'],
    won: ['THE WIRE HELD. THEY HEARD US AS FAR AS THE GASWORKS', 'YOUR MOTHER ASKED AT THE HALL IF YOU HAD EATEN', 'I TOLD HER YES'],
    lost: ['THE TRAM WENT THROUGH WITH ALL ITS LIGHTS ON', 'NOBODY IS BLAMING YOU', 'WE GO AGAIN BEFORE THEY SWEEP THE GLASS']
  },
  {
    day: 'Tuesday', title: 'Standpipe', map: 'storm', side: 'hold', level: 3, foe: 2.2, wins: 3, broken: 'hydrant',
    before: ['THEY HAVE OPENED THE STANDPIPE TO WASH US OFF THE STREET', 'THE WATER IS ANKLE DEEP AND IT CARRIES SOUND', 'WALK SOFT. HOLD BOTH CORNERS'],
    won: ['CHILDREN FLOATED PAPER BOATS IN IT THIS MORNING', 'ONE BOAT WAS FOLDED FROM OUR LEAFLET', 'IT GOT QUITE FAR'],
    lost: ['THE CORNER IS THEIRS AND THE COAL STORE WITH IT', 'DAVY RUE CAME IN CARRYING A CAP THAT WAS NOT HIS', 'TAKE THE STREET BACK']
  },
  {
    day: 'Wednesday', title: 'Lamplighters', map: 'storm', side: 'attack', level: 4, foe: 3.3, wins: 3, broken: 'fusebox',
    before: ['THE CORPORATION PULLED THE AVENUE FUSES', 'THE LAMPLIGHTERS HAVE REFUSED TO PUT THEM BACK', 'GOOD MEN. DO NOT WASTE THEIR DARK'],
    won: ['A LAMPLIGHTER CALLED ABEL CAME TO THE HALL', 'HE HAS LIT THAT AVENUE FOR THIRTY ONE YEARS', 'HE SAID HE DID NOT MIND IT DARK ONCE'],
    lost: ['THE DARK DID NOT TAKE SIDES', 'WE ARE COUNTING THE CHALK ON THE AVENUE', 'GO AGAIN WHEN YOU CAN SEE YOUR OWN HANDS']
  },
  {
    day: 'Thursday', title: 'Night Boat', map: 'cape', side: 'hold', level: 4, foe: 3.3, wins: 3, live: 75,
    before: ['A BOAT REACHES THE CAPE BEFORE LIGHT WITH HIRED MEN', 'THE TIDE GIVES THEM SEVENTY FIVE SECONDS A TRY', 'HOLD THE JETTY. DO NOT BE BRAVE TWICE'],
    won: ['THE BOAT TURNED ROUND IN THE FOG', 'ONE MAN AT THE RAIL TOOK OFF HIS CAP', 'I DO NOT KNOW WHAT HE MEANT BY IT'],
    lost: ['THEY ARE ASHORE', 'SOME OF THEM WERE AT SCHOOL WITH OUR BOYS', 'THEY LOOKED AT THE GROUND AS THEY PASSED']
  },
  {
    day: 'Friday', title: 'Bonded Stores', map: 'cape', side: 'attack', level: 5, foe: 4.5, wins: 3, money: 2400,
    before: ['THE STRIKE FUND THEY SEIZED IS IN THE BONDED STORES', 'HERE IS A LITTLE FOR KIT. SPEND IT WELL', 'ALL OF IT WAS COLLECTED IN PENNIES'],
    won: ['THREE HUNDRED AND TWELVE FAMILIES EAT THIS WEEK', 'MRS QUILL HAS HER RING BACK ON', 'SHE PAWNED IT ON SUNDAY'],
    lost: ['THE FUND STAYS BEHIND THEIR IRON DOOR', 'THE HALL KITCHEN WILL MAKE SOUP WITHOUT MEAT', 'IF ANYONE ASKS, IT IS NOT BECAUSE OF YOU']
  },
  {
    day: 'Saturday', title: 'Troop Train', map: 'ridge', side: 'hold', level: 4, foe: 3.2, wins: 4, gear: ['pulse', 'prism'],
    before: ['SOLDIERS ARE COMING DOWN BY THE MOUNTAIN LINE', 'RIFLES AND PISTOLS ONLY. THERE ARE NOT MANY ROUNDS', 'THEY ARE SOMEBODY\'S SONS. SO ARE YOU'],
    won: ['THE TRAIN STOOD AT THE HALT TILL MORNING', 'THE SOLDIERS SHARED THEIR TEA WITH THE SIGNALMAN', 'I HAD NOT PLANNED FOR THAT'],
    lost: ['THE TRAIN IS DOWN IN THE VALLEY', 'THE SIGNAL BOX LAMP IS STILL BURNING', 'SOMEONE MUST GO UP AND PUT IT OUT']
  },
  {
    day: 'Sunday', title: 'The Broadcast', map: 'storm', side: 'attack', level: 5, foe: 4.6, wins: 5,
    before: ['THE WIRELESS STATION CAN CARRY ONE VOICE TONIGHT', 'BLACKWATER IS AS YOU LEFT IT. SOME OF IT IS BROKEN', 'GET US ON THE AIR'],
    won: ['THIS IS BLACKWATER', 'THEY HEARD IT IN EVERY KITCHEN', 'COME HOME. THE KETTLE IS ON'],
    lost: ['THE AIR WENT DEAD AT THE THIRD SENTENCE', 'PEOPLE LEFT THEIR SETS ON AFTERWARDS', 'THEY ARE STILL LISTENING. GO AGAIN']
  }
]

export const FINAL = ['THE STRIKE IS OVER. THE CITY WILL BE MENDED BY SPRING', 'SOME OF IT YOU WILL STILL SEE', 'YOU NEED NOT LOOK AWAY']
const FINAL_LOST = ['THE MEN WENT BACK THIS MORNING AT THE OLD RATE', 'WE TOOK THE BANNERS DOWN WITHOUT SPEAKING', 'YOUR MOTHER KEPT YOUR SUPPER WARM. COME HOME']

// The broadcast decides how the week is remembered.
export const weekWon = save => !!save.won[MATCHES.length - 1]
export const ending = save => weekWon(save) ? FINAL : FINAL_LOST

// Giving up a lost night moves the week on; the city stays as that night began.
export const letGo = save => ({ ...save, match: Math.min(MATCHES.length, save.match + 1) })

const PHRASES = {
  tram: 'Tram 17 stands east.',
  hydrant: 'The standpipe is running and the street is under water.',
  chandlery: 'The chandlery is burned through.',
  crane: 'The crane load lies across Dock Lane.',
  fusebox: 'The avenue is dark.',
  shutter: 'The Gallery shutter is down.',
  column: 'The water column has burst and the yard is ice.',
  drift: 'The snow ledge lies across Cliff Walk.',
  net: 'The cargo net is down across the Portico.',
  sluice: 'The sluice is open and the yard is under water.',
  bond: 'The bonded store is burned through.'
}

export const changeText = id => PHRASES[id] ||
  Object.values(CHANGES).flat().find(c => c.id === id || c.name === id)?.name || String(id)

// One line of the server's ledger: { round, name, team, change }.
export const ledgerLine = e => changeText(e.change) + (e.name ? ' ' + e.name + ', round ' + e.round + '.' : '') +
  (e.crushed ? ' Under the load: ' + e.crushed.join(', ') + '.' : '')

const bit = (map, id) => {
  if (id === 'tram') return TRAM_BIT
  const i = CHANGES[map].findIndex(c => c.id === id)
  return i < 0 ? 0 : 1 << i
}

/** Change ids set in a map's mask, the tram first. */
export const changesIn = (map, mask) => [
  ...(mask & TRAM_BIT ? ['tram'] : []), ...CHANGES[map].filter((c, i) => mask & (1 << i)).map(c => c.id)
]

export const newSave = () => ({ match: 0, maskByMap: {}, won: [], changes: [], tutorial: 0 })

export function loadSave(storage) {
  try {
    const s = JSON.parse(storage.getItem(SAVE_KEY))
    if (!s || !Number.isInteger(s.match) || s.match < 0 || s.match > MATCHES.length) return newSave()
    return {
      ...newSave(), ...s,
      maskByMap: { ...s.maskByMap }, won: Array.isArray(s.won) ? s.won : [], changes: Array.isArray(s.changes) ? s.changes : []
    }
  } catch {
    return newSave()
  }
}

export function storeSave(storage, save) {
  try { storage.setItem(SAVE_KEY, JSON.stringify(save)) }
  catch (err) { console.warn('Could not save the campaign.', err) }
}

// The company answers to the man in the seat: how far above or below the night's measure it
// starts, by his skill on the bot scale. The match then moves it round by round (game.js).
// Set from simulated weeks: every night is usually won within two tries, few are walkovers.
const ANSWER = [[0, -1.2], [2, -.8], [4, 0], [7, .8], [10, 1.6]]
// Kills a round at each skill, measured the same way.
const TOLL = [[0, 1], [.2, 1.5], [.43, 2], [.71, 4], [1.78, 7], [2.6, 10]]
const along = (curve, x) => {
  const i = curve.findIndex(([at]) => at >= x)
  if (i <= 0) return (i < 0 ? curve.at(-1) : curve[0])[1]
  const [a, va] = curve[i - 1], [b, vb] = curve[i]
  return va + (vb - va) * (x - a) / (b - a)
}
const UNKNOWN = 3

// What tonight said about him. A kill against a harder company counts for more.
function judged(save, state, start) {
  const me = state.players?.find(p => !p.bot && p.team === start.team)
  const rounds = (state.score?.a ?? 0) + (state.score?.b ?? 0)
  if (!me || !rounds) return save.skill
  const tonight = Math.max(0, Math.min(10, along(TOLL, (me.kills || 0) / rounds) + .5 * (start.foeLevel - MATCHES[save.match].foe)))
  return Math.round((save.skill == null ? tonight : (save.skill + tonight) / 2) * 10) / 10
}

// The city the current match starts in. A lost match leaves the save alone,
// so the replay starts from exactly this again.
export function matchOptions(save) {
  const m = MATCHES[save.match]
  let mask = save.maskByMap[m.map] || 0
  if (save.match === MATCHES.length - 1) {
    // The last night keeps only the three newest marks, so there is city left to change.
    const recent = [...new Set(save.changes.filter(c => c.map === m.map).map(c => c.id).reverse())].slice(0, 3)
    mask = recent.reduce((sum, id) => sum | bit(m.map, id), 0)
  }
  if (m.broken) mask |= bit(m.map, m.broken)
  // Each defeat on the same night takes one level off the company (not off your own people), three at most.
  const eased = save.lost?.match === save.match ? Math.min(3, save.lost.times) : 0
  const options = { map: m.map, team: m.side === 'attack' ? 'a' : 'b', level: m.level,
    foeTeam: m.side === 'attack' ? 'b' : 'a',
    foeLevel: Math.max(1, Math.min(10, Math.round((m.foe + along(ANSWER, save.skill ?? UNKNOWN) - eased) * 10) / 10)),
    wins: m.wins, mask, tram: !!(mask & TRAM_BIT) }
  for (const key of ['money', 'gear', 'live', 'botWait']) if (m[key] !== undefined) options[key] = m[key]
  return options
}

// state: the finished match as the server snapshot reports it.
export function finishMatch(save, state) {
  const m = MATCHES[save.match]
  const start = matchOptions(save)
  const won = state.winner === start.team
  const next = { ...save, maskByMap: { ...save.maskByMap }, won: [...save.won], changes: [...save.changes] }
  next.won[save.match] = won
  const skill = judged(save, state, start)
  if (skill != null) next.skill = skill
  if (!won) {
    next.lost = { match: save.match, times: (save.lost?.match === save.match ? save.lost.times : 0) + 1 }
    return next
  }
  const mask = (state.city?.mask ?? start.mask) | (state.tram?.activatedBy != null ? TRAM_BIT : 0)
  const before = save.maskByMap[m.map] || 0
  const ids = changesIn(m.map, mask & ~before)
  const ledger = state.ledger || []
  const order = id => ledger.findIndex(e => e.change === id)
  ids.sort((a, b) => order(a) - order(b))
  for (const id of ids) {
    const e = ledger.find(entry => entry.change === id)
    next.changes.push({ match: save.match, map: m.map, id, name: e?.name || '', round: e?.round || 1 })
  }
  // The last night starts from a trimmed city; keep what the week did before it.
  next.maskByMap[m.map] = mask | before
  next.match = save.match + 1
  return next
}
