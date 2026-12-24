// Strike Night: seven matches over one week, and a city that carries its damage.
// Pure data and state. The browser passes localStorage in; tests pass a Map shim.
import { CHANGES, TRAM_BIT } from './changes.js'
import { landmarksFor } from './landmarks.js'

export const SAVE_KEY = 'crosswind.campaign'
// Story nights of this bot level or lower (Easy and Medium) owe a person a fair first contact
// (bots.js): the company's first burst goes past them, and they cannot be dropped at once.
export const FAIR_UP_TO = 6

// side: 'attack' plays team a, 'hold' plays team b. `broken` starts that change already done,
// `shut` starts it undone. The rest of a night's rules are options of the match (game.js).
export const MATCHES = [
  {
    day: 'Monday', title: 'Last Tram', map: 'storm', side: 'attack', level: 2, foe: 4.3, wins: 3, gear: ['pulse', 'gust', 'coach'], botWait: 3,
    // Nights 1 and 2 open no stores: he is handed a good gun (`issue`) and offered one thing on one key.
    // Monday's own thing is one man who comes for him alone.
    issue: 'gust', lone: true,
    big: 'YOU CARRY THE WIRE. SET IT UP AT A OR B',
    escort: true, lastTram: true,
    before: ['THE LAST TRAM RUNS AT NINE WITH COMPANY MEN ABOARD', 'THEY HAVE PUT A LAMP UNDER THE CLOCK AND ARE LOOKING FOR YOU', 'WE HAVE OUR PISTOLS AND TWO SORTS OF GUN FROM THE DOCKS', 'YOU CARRY THE WIRE. GET IT UP AT A OR B, THEN COME HOME'],
    won: ['THE WIRE HELD. THEY HEARD US AS FAR AS THE GASWORKS', 'YOUR MOTHER ASKED AT THE HALL IF YOU HAD EATEN', 'I TOLD HER YES'],
    lost: ['THE TRAM WENT THROUGH WITH ALL ITS LIGHTS ON', 'NOBODY IS BLAMING YOU', 'WE GO AGAIN BEFORE THEY SWEEP THE GLASS']
  },
  {
    day: 'Tuesday', title: 'Standpipe', map: 'storm', side: 'hold', level: 3, foe: 2.6, wins: 3, broken: 'hydrant', rule: 'wade', issue: 'vector',
    big: 'THE STREET IS FLOODED. WALK, OR THEY HEAR YOU',
    before: ['THEY HAVE OPENED THE STANDPIPE TO WASH US OFF THE STREET', 'NO. 9 RAN OFF THE LINE AND CAME OUT THROUGH THE STATION WALL. IT IS STILL THERE', 'THE WATER IS ANKLE DEEP AND IT CARRIES SOUND', 'WALK SOFT. HOLD THE SQUARE AND THE GALLERY'],
    won: ['CHILDREN FLOATED PAPER BOATS IN IT THIS MORNING', 'ONE BOAT WAS FOLDED FROM OUR LEAFLET', 'IT GOT QUITE FAR'],
    lost: ['THE SQUARE IS THEIRS AND THE GALLERY WITH IT', 'DAVY RUE CAME IN CARRYING A CAP THAT WAS NOT HIS', 'TAKE THE STREET BACK']
  },
  {
    day: 'Wednesday', title: 'Lamplighters', map: 'storm', side: 'attack', level: 4, foe: 4.9, wins: 3, broken: 'fusebox',
    big: 'THEIR BALLOON LIGHTS YOU UP. CUT ITS CABLE',
    lamps: true, rule: 'cable',
    before: ['THE CORPORATION PULLED THE AVENUE FUSES', 'THEY SENT A BALLOON UP WITH ONE RED LAMP. IT SITS ON THE AVENUE ROOFS', 'THE LAMPLIGHTERS PUT THE FUSES BACK, A FEW SECONDS AT A TIME', 'OLD ABEL WILL CALL BEFORE THE LAMPS COME UP', 'CROSS IN THE DARK. STAY OFF THE AVENUE WHILE IT IS LIT'],
    won: ['ABEL THE LAMPLIGHTER CAME TO THE HALL', 'HE HAS LIT THAT AVENUE FOR THIRTY ONE YEARS', 'HE SAID HE DID NOT MIND IT DARK ONCE'],
    lost: ['THE DARK DID NOT TAKE SIDES', 'WE ARE COUNTING THE CHALK ON THE AVENUE', 'GO AGAIN WHEN YOU CAN SEE YOUR OWN HANDS']
  },
  {
    day: 'Thursday', title: 'Night Boat', map: 'cape', side: 'hold', level: 4, foe: 5.15, wins: 3, live: 60,
    big: 'WHEN A RED FLARE BURSTS, STAND STILL',
    site: 'A', horn: 28, rule: 'flare',
    before: ['A BOAT REACHES THE CAPE BEFORE LIGHT WITH HIRED MEN ABOARD', 'IT COMES IN WITH EVERY PORTHOLE LIT, UNDER A STRING OF RED FLARES', 'THE TIDE GIVES THEM ONLY A MINUTE AT A TIME', 'WHEN THEIR HORN SOUNDS THEY WILL ALL COME AT ONCE', 'HOLD THE JETTY. DO NOT BE BRAVE TWICE'],
    won: ['THE BOAT TURNED ROUND IN THE FOG', 'ONE MAN AT THE RAIL TOOK OFF HIS CAP', 'I DO NOT KNOW WHAT HE MEANT BY IT'],
    lost: ['THEY ARE ASHORE', 'SOME OF THEM WERE AT SCHOOL WITH OUR BOYS', 'THEY LOOKED AT THE GROUND AS THEY PASSED']
  },
  {
    day: 'Friday', title: 'Bonded Stores', map: 'cape', side: 'attack', level: 5, foe: 5.4, wins: 3, money: 2400,
    big: 'A CRANE IS LOWERING GUNS. GET TO THEM FIRST',
    fund: 1500, shut: 'bond', rule: 'crate',
    before: ['THE STRIKE FUND THEY SEIZED IS IN THE BONDED STORES', 'OUR DOCKERS HAVE HOISTED THEIR BOAT OVER THE TOWN. IT IS STILL UP THERE', 'HERE IS A LITTLE FOR KIT. NOBODY IS PAID AGAIN TONIGHT', 'ALL OF IT WAS COLLECTED IN PENNIES', 'SHOOT THE TAG ON THE STORE DOOR TO BURN IT OPEN. THEN EVERY MAN CAN BUY AGAIN'],
    won: ['THREE HUNDRED AND TWELVE FAMILIES EAT THIS WEEK', 'MRS QUILL HAS HER RING BACK ON', 'SHE PAWNED IT LAST SUNDAY'],
    lost: ['THE FUND STAYS BEHIND THEIR IRON DOOR', 'THE HALL KITCHEN WILL MAKE SOUP WITHOUT MEAT', 'IF ANYONE ASKS, IT IS NOT BECAUSE OF YOU']
  },
  {
    day: 'Saturday', title: 'Troop Train', map: 'ridge', side: 'hold', level: 4, foe: 6.8, wins: 3, gear: ['pulse', 'prism'],
    big: 'TWO OF THEIR BOYS WILL NOT SHOOT. SEND THEM HOME',
    surrender: true, short: true, rule: 'boys',
    before: ['SOLDIERS ARE COMING DOWN BY THE MOUNTAIN LINE', 'THEIR TRAIN IS STOPPED ON THE VIADUCT WITH EVERY WINDOW LIT', 'RIFLES AND PISTOLS ONLY, AND NOT MANY CARTRIDGES', 'THEY ARE SOMEBODY\'S SONS. SO ARE YOU', 'IF ONE OF THEM ASKS TO GO, YOU WILL HAVE TO DECIDE'],
    won: ['THE TRAIN STOOD ON THE VIADUCT TILL MORNING', 'THE SOLDIERS SHARED THEIR TEA WITH THE SIGNALMAN', 'I HAD NOT PLANNED FOR THAT'],
    lost: ['THE TRAIN IS DOWN IN THE VALLEY', 'THE SIGNAL BOX LAMP IS STILL BURNING', 'SOMEONE MUST GO UP AND PUT IT OUT']
  },
  {
    day: 'Sunday', title: 'The Broadcast', map: 'storm', side: 'attack', level: 5, foe: 2.4, wins: 3, rule: 'clock',
    big: 'ONLY ONE SITE CAN SEND, AND THE CLOCK MOVES IT',
    before: ['THE WIRELESS STATION CAN CARRY ONE VOICE TONIGHT', 'THE CLOCK FACE IS DOWN. IT HANGS ON ITS CHAINS AND IS STILL LIT', 'BLACKWATER HAS NOT BEEN MENDED SINCE YOU SAW IT', 'GET US ON THE AIR'],
    won: ['THIS IS BLACKWATER', 'THEY HEARD IT IN EVERY KITCHEN', 'COME HOME. THE KETTLE IS ON'],
    lost: ['THE AIR WENT DEAD AT THE THIRD SENTENCE', 'PEOPLE HAVE LEFT THEIR SETS ON', 'THEY ARE STILL LISTENING. GO AGAIN']
  }
]

export const FINAL = ['THE STRIKE IS OVER. THE CITY WILL BE MENDED BY SPRING', 'SOME OF IT YOU WILL STILL SEE', 'YOU NEED NOT LOOK AWAY']
export const SETTLED = ['THEY OFFERED HALF THE RISE AND THE EIGHT HOURS. WE TOOK IT', 'SOME OF OUR MEN WILL NOT BE TAKEN BACK', 'I HAVE THEIR NAMES AND I WILL GO ON ASKING']
const FINAL_LOST = ['THE MEN WENT BACK THIS MORNING AT THE OLD RATE', 'WE TOOK THE BANNERS DOWN WITHOUT SPEAKING', 'YOUR MOTHER KEPT YOUR SUPPER WARM. COME HOME']
export const VERDICTS = {
  won: { title: 'The strike is won', lines: FINAL },
  settled: { title: 'A settlement', lines: SETTLED },
  lost: { title: 'The old rate', lines: FINAL_LOST }
}

// The week counts: a point a night, two for the broadcast. Six of the eight win the strike.
export const points = save => MATCHES.reduce((sum, m, i) => sum + (save.won[i] ? i === MATCHES.length - 1 ? 2 : 1 : 0), 0)
export const verdict = save => points(save) >= 6 ? 'won' : points(save) >= 3 ? 'settled' : 'lost'
// Whether the broadcast itself got out.
export const weekWon = save => !!save.won[MATCHES.length - 1]
export const ending = save => VERDICTS[verdict(save)].lines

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

export const newSave = () => ({ match: 0, maskByMap: {}, won: [], changes: [], nights: [], deeds: [], tutorial: 0 })

// What the man in the seat did himself on a night, as kept in save.deeds. A night with no entry
// (an old save) is unknown, which is not the same as nothing.
export const didNothing = d => !!d && !(d.kills || d.assists || d.hit?.length || d.set?.length || d.cut?.length || d.marks?.length ||
  d.home || d.cable || d.crate || d.boy)

export function loadSave(storage) {
  try {
    const s = JSON.parse(storage.getItem(SAVE_KEY))
    if (!s || !Number.isInteger(s.match) || s.match < 0 || s.match > MATCHES.length) return newSave()
    return {
      ...newSave(), ...s,
      maskByMap: { ...s.maskByMap }, won: Array.isArray(s.won) ? s.won : [], changes: Array.isArray(s.changes) ? s.changes : [],
      nights: Array.isArray(s.nights) ? s.nights : [], deeds: Array.isArray(s.deeds) ? s.deeds : []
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

// Davy Rue fights beside us from Tuesday. Three falls in a night and Nan Rue takes his place for the next.
const DAVY = 'Davy Rue', NAN = 'Nan Rue', HURT = 3
const mateFor = (save, index) => {
  if (!index) return null
  const last = save.nights?.[index - 1]?.mate
  return last?.name === DAVY && last.falls >= HURT ? NAN : DAVY
}

const COUNT = ['NO', 'ONE', 'TWO', 'THREE', 'FOUR', 'FIVE', 'SIX', 'SEVEN', 'EIGHT', 'NINE', 'TEN']
const count = n => COUNT[n] ?? String(n)

/** What a night's letter may say, from the finished match as the server snapshot reports it. */
export function nightRecord(options, state) {
  // Without the server's tally only the deciding round is known, and only that is reported.
  const tally = state.night ?? { wire: +(state.reason === 'Uplink complete'), cut: +(state.reason === 'Signal unlinked') }
  const man = options.mate && state.players?.find(p => p.name === options.mate)
  return {
    won: state.winner === options.team,
    wire: tally.wire || 0, cut: tally.cut || 0, cleared: tally.cleared || 0, time: tally.time || 0,
    home: tally.home || 0, shot: tally.shot || 0, air: tally.air || 0,
    // The nine o'clock leaving, as against a man moving the tram by hand.
    tram: !!(options.lastTram && !options.tram && state.tram?.activatedBy === -1),
    burned: options.map === 'cape' && !!((state.city?.mask ?? 0) & ~(state.city?.lent ?? 0) & bit('cape', 'bond')),
    mate: man ? { name: man.name, falls: man.deaths || 0, tags: man.kills || 0 } : null
  }
}

// One line on how the man beside you came through. The words turn over with the night, so a
// week of the same luck does not read as the same letter.
const MATE_HURT = [
  he => ' IS AT THE INFIRMARY. ' + he + ' ASKED AFTER YOU',
  () => ' WAS CARRIED TO THE INFIRMARY, STILL ARGUING',
  he => ' IS WITH THE DOCTOR. ' + he + ' WANTS TO KNOW IF YOU GOT HOME'
]
const MATE_CUT = [
  he => ' CAME IN WITH A CUT ' + he + ' WILL NOT DISCUSS',
  he => ' IS LIMPING AND SAYS ' + he + ' ALWAYS WALKED LIKE THAT',
  () => ' HAS A BANDAGED HAND AND BLAMES A DOOR',
  he => ' CAME IN SOAKED AND SAYS ' + he + ' HAS BEEN WORSE'
]
const MATE_WHOLE = [
  () => ' CAME IN WITHOUT A SCRATCH AND ASKED FOR TEA',
  he => ' IS NOT MARKED, AND ' + he + ' WILL NOT STOP SAYING SO',
  () => ' CAME IN WHOLE AND ATE TWO SUPPERS'
]
function mateLine(index, { mate }) {
  if (!mate) return []
  const first = mate.name.split(' ')[0].toUpperCase(), he = mate.name === NAN ? 'SHE' : 'HE'
  if (index === 1 && mate.tags && mate.falls < HURT) return ['DAVY RUE CAME IN CARRYING A CAP THAT WAS NOT HIS']
  const words = mate.falls >= HURT ? MATE_HURT : mate.falls ? MATE_CUT : MATE_WHOLE
  return [first + words[(index - 1) % words.length](he)]
}

// Saturday's soldiers who asked to go: the ones who got there and the ones who did not.
const soldierLines = ({ home, shot }) => [
  ...(home === 1 ? ['ONE SOLDIER WENT HOME TO HIS MOTHER'] : home ? [count(home) + ' SOLDIERS WENT HOME TO THEIR MOTHERS'] : []),
  ...(shot === 1 ? ['ONE ASKED TO GO AND WAS SHOT. SOMEONE MUST WRITE TO HIS MOTHER']
    : shot ? [count(shot) + ' ASKED TO GO AND WERE SHOT. SOMEONE MUST WRITE TO THEIR MOTHERS'] : [])
]

// The first line of a won night says how it was won.
function how(index, n) {
  const hold = MATCHES[index].side === 'hold', byCut = n.cut > 0 && n.cut >= n.cleared + n.time
  return [
    n.wire ? MATCHES[0].won[0] : 'THE SET NEVER SENT. WE TOOK THE STREET INSTEAD',
    byCut ? 'THEIR WIRE WENT UP AND WE BROUGHT IT DOWN' : 'THE SQUARE AND THE GALLERY ARE STILL OURS',
    n.wire ? 'THE WIRE SENT FROM AN AVENUE HALF IN THE DARK' : 'WE TOOK THE AVENUE WITHOUT SENDING A WORD',
    byCut ? 'THEY GOT THEIR WIRE UP ON THE JETTY AND WE PULLED IT DOWN' : 'THE JETTY IS STILL OURS',
    n.burned ? 'WE BURNED THE BOND OPEN AND CARRIED THE FUND OUT'
      : n.wire ? 'THE WIRE HELD. THE FUND IS OUT OF THE BOND' : 'WE CLEARED THE QUAY. THE FUND IS OUT OF THE BOND',
    byCut && hold ? 'THEY WIRED THE STATION AND WE PULLED IT OUT' : 'THE SOLDIERS GOT NO FARTHER THAN THE STATION',
    n.wire ? MATCHES[6].won[0] : 'THE STATION IS OURS. THE SET STAYED COLD'
  ][index]
}

/** The telegram after a night, from its record: it reports only what happened. */
export function letter(index, night) {
  const m = MATCHES[index]
  if (!night) return m.lost
  const lines = night.won ? [...m.won] : [...m.lost]
  if (night.won) {
    // Monday and Sunday open on the line about the wire; the rest keep their story after it.
    lines.splice(0, index === 0 || index === 6 ? 1 : 0, how(index, night))
    if (index === 0 && night.tram) lines.splice(1, 0, 'TRAM 17 IS STILL AT THE EAST END. NOBODY WILL DRIVE IT BACK')
    if (index === 1) lines[1] = 'CHILDREN FLOATED PAPER BOATS IN THE STREET THIS MORNING', lines[2] = 'ONE WAS FOLDED FROM OUR LEAFLET'
    if (index === 5 && night.shot) lines.splice(2)
    if (index === 6 && !night.wire) lines.splice(1, 1, 'PEOPLE WILL HAVE TO HEAR IT FROM US ON THEIR DOORSTEPS')
  } else {
    if (index === 0 && !night.tram) lines[0] = 'THEY CLEARED THE AVENUE BEFORE THE TRAM WAS DUE'
    // The line about Davy's cap gives way to what did happen to him.
    if (index === 1) lines.splice(1, 1)
    if (index === 4 && night.burned) lines[0] = 'THE BOND DOOR IS BURNED OPEN AND THE FUND IS STILL THEIRS'
    if (index === 6) lines[0] = night.wire ? 'IT WENT OUT ONCE. THEY HAD THE STATION BACK BEFORE MIDNIGHT'
      : night.air ? 'THE AIR WENT DEAD AT THE ' + ['FIRST', 'SECOND', 'THIRD'][night.air - 1] + ' SENTENCE'
        : 'THE SET NEVER WARMED'
  }
  if (index === 5) lines.push(...soldierLines(night))
  lines.push(...mateLine(index, night))
  return lines
}

// The one big sentence over a night's telegram: what changed, readable at a glance. [held, lost].
const BIG = [
  [n => n.wire ? 'OUR STORY GOT OUT. THE COAST HEARD US' : 'WE HELD THE STREET BUT SENT NOTHING', n => n.tram ? 'THE COMPANY\u2019S TRAM GOT THROUGH' : 'THEY CLEARED US OFF THE STREET'],
  [() => 'THE SQUARE IS STILL OURS', () => 'THEY TOOK THE SQUARE FROM US'],
  [n => n.wire ? 'OUR WIRE GOT OUT FROM THE DARK AVENUE' : 'WE TOOK THE AVENUE BUT SENT NOTHING', () => 'WE LOST THE AVENUE'],
  [() => 'THE HIRED MEN TURNED BACK', () => 'THE HIRED MEN ARE ASHORE'],
  [() => 'THE STRIKE MONEY IS OURS AGAIN', () => 'THE STRIKE MONEY IS STILL THEIRS'],
  [() => 'THE SOLDIERS\u2019 TRAIN IS STILL STUCK', () => 'THE SOLDIERS ARE COMING DOWN'],
  [n => n.wire ? 'ALL OF BLACKWATER HEARD US' : 'THE STATION IS OURS BUT WE SENT NOTHING',
    n => n.wire ? 'WE SPOKE ONCE, THEN LOST THE STATION' : n.air ? 'THEY CUT US OFF THE AIR' : 'OUR VOICE NEVER GOT OUT']
]
export const bigLine = (index, night) => BIG[index][night?.won ? 0 : 1](night ?? {})

/** Tonight's briefing: after a defeat its first line is what happened last time. */
export function briefing(save) {
  const i = save.match, m = MATCHES[i], mate = mateFor(save, i)
  const lines = [...m.before]
  if (i === 1) lines.push('DAVY RUE WALKS WITH YOU FROM TONIGHT. LOOK OUT FOR HIM')
  if (mate === NAN) lines.push('DAVY CANNOT STAND YET. NAN RUE ASKED FOR HIS PLACE')
  return save.won[i] === false ? [letter(i, save.nights?.[i])[0], ...lines.slice(1)] : lines
}

/** Sunday's three sentences, made of this player's own week. */
export function broadcastFor(save) {
  const six = MATCHES.length - 1, nights = save.nights ?? []
  const held = save.won.slice(0, six).filter(Boolean).length
  const first = held === six ? 'THIS IS BLACKWATER, AND WE HAVE HELD EVERY NIGHT THIS WEEK.'
    : !held ? 'THIS IS BLACKWATER, AND WE HAVE LOST EVERY NIGHT AND WE ARE STILL HERE.'
      : 'THIS IS BLACKWATER, AND WE HAVE HELD ' + count(held) + (held === 1 ? ' NIGHT' : ' NIGHTS') + ' OUT OF SIX.'
  const home = nights[5]?.home
  const davy = nights.slice(1, six).map(n => n?.mate).filter(Boolean)
  const second = home ? count(home) + (home === 1 ? ' SOLDIER' : ' SOLDIERS') + ' WENT HOME FROM THE MOUNTAIN ALIVE, BECAUSE WE LET ' + (home === 1 ? 'HIM' : 'THEM') + ' GO.'
    : davy.some(m => m.name === NAN) ? 'NAN RUE CAME OUT INTO THE STREET WHEN DAVY RUE COULD NOT.'
      : davy.length > 2 && davy.every(m => m.falls < HURT) ? 'DAVY RUE WENT OUT WITH US AND HE HAS COME HOME EVERY NIGHT.'
        : save.won[4] ? 'THREE HUNDRED AND TWELVE FAMILIES HAVE EATEN THIS WEEK ON THEIR OWN MONEY.'
          : 'OUR MOTHERS HAVE WAITED UP FOR US EVERY NIGHT THIS WEEK.'
  const mark = save.changes.findLast(c => c.map === 'storm') ?? save.changes.at(-1)
  const seen = mark ? changeText(mark.id) : nights[0]?.tram ? PHRASES.tram : null
  return [first, second, seen ? 'COME AND SEE: ' + seen.toUpperCase() : 'COME AND SEE WHAT WE ARE ASKING FOR.']
}

/** Which thing tonight's city shows, from the night before alone; null when there was none
 *  (client/remembers.js shows it, shared/remembered.js makes it solid). */
export function remembered(save, day) {
  const i = MATCHES.findIndex(m => m.day === day)
  if (i < 1 || typeof save.won[i - 1] !== 'boolean') return null
  const won = save.won[i - 1], last = save.nights?.[i - 1]
  // Sunday answers to Saturday's soldiers before it answers to the score.
  if (day === 'Sunday') return 'sun_' + (last?.home > 0 ? 'home' : last?.shot > 0 ? 'shot' : won ? 'held' : 'lost')
  return day.slice(0, 3).toLowerCase() + (won ? '_won' : '_lost')
}

// The city the current match starts in. A retry starts from this again, with whatever
// mark the lost night left (finishMatch).
export function matchOptions(save) {
  const m = MATCHES[save.match]
  let mask = save.maskByMap[m.map] || 0
  if (save.match === MATCHES.length - 1) {
    // The last night keeps only the three newest marks, so there is city left to change.
    const recent = [...new Set(save.changes.filter(c => c.map === m.map).map(c => c.id).reverse())].slice(0, 3)
    mask = recent.reduce((sum, id) => sum | bit(m.map, id), 0)
  }
  // The nine o'clock stays where it went.
  if (m.map === 'storm' && save.match > 0 && save.nights?.[0]?.tram) mask |= TRAM_BIT
  if (m.broken) mask |= bit(m.map, m.broken)
  if (m.shut) mask &= ~bit(m.map, m.shut)
  // Each defeat he fought through on the same night takes one level off the company (not off your own people), three at most.
  const eased = save.lost?.match === save.match ? Math.min(3, save.lost.times) : 0
  const options = { map: m.map, team: m.side === 'attack' ? 'a' : 'b', level: m.level,
    foeTeam: m.side === 'attack' ? 'b' : 'a',
    foeLevel: Math.max(1, Math.min(10, Math.round((m.foe + along(ANSWER, save.skill ?? UNKNOWN) - eased) * 10) / 10)),
    wins: m.wins, mask, tram: !!(mask & TRAM_BIT), landmarks: landmarksFor(save) }
  for (const key of ['money', 'gear', 'live', 'botWait', 'lastTram', 'escort', 'lamps', 'site', 'horn', 'fund', 'surrender', 'short', 'rule', 'issue', 'lone']) {
    if (m[key] !== undefined) options[key] = m[key]
  }
  // From Tuesday everybody, both sides, begins every round with at least the Relief Carbine.
  if (save.match > 0) options.floor = 'vector'
  const mate = mateFor(save, save.match)
  if (mate) options.mate = mate
  if (save.match === MATCHES.length - 1) options.broadcast = broadcastFor(save)
  const left = remembered(save, m.day)
  if (left) options.remembers = m.day === 'Thursday' && (save.boy === 'cut' || save.boy === 'spared') ? left + '_' + save.boy : left
  return options
}

/** A finished night again, after Sunday, in the city as it stands. Pass its result to nothing that saves. */
export function replayOptions(save, index) {
  const m = MATCHES[index]
  const options = matchOptions({ ...save, match: index, lost: undefined })
  let mask = (save.maskByMap[m.map] || 0) | (m.broken ? bit(m.map, m.broken) : 0)
  if (m.map === 'storm' && save.nights?.[0]?.tram) mask |= TRAM_BIT
  if (m.shut) mask &= ~bit(m.map, m.shut)
  return { ...options, mask, tram: !!(mask & TRAM_BIT) }
}

// state: the finished match as the server snapshot reports it. deeds: the player's own, if they were counted.
export function finishMatch(save, state, deeds) {
  // A replay after Sunday leaves the week as it was.
  if (save.match >= MATCHES.length) return save
  const m = MATCHES[save.match]
  const start = matchOptions(save)
  const night = nightRecord(start, state)
  const next = { ...save, maskByMap: { ...save.maskByMap }, won: [...save.won], changes: [...save.changes], nights: [...(save.nights ?? [])] }
  next.won[save.match] = night.won
  next.nights[save.match] = night
  next.deeds = [...(save.deeds ?? [])]
  next.deeds[save.match] = deeds ?? null
  // The boy in Wednesday's basket (night-rules.js). The last choice he made is the one kept:
  // a later attempt that never reached the winch does not undo it.
  if (m.day === 'Wednesday' && (state.boyGone || state.boySpared)) next.boy = state.boyGone ? 'cut' : 'spared'
  // A night he sat out says nothing about him and earns him no mercy.
  const tried = state.night?.tried !== false
  const skill = tried ? judged(save, state, start) : null
  if (skill != null) next.skill = skill
  const before = save.maskByMap[m.map] || 0
  // What the night's own story did to the city is not a mark anyone made.
  const scripted = (m.broken ? bit(m.map, m.broken) : 0) | (night.tram ? TRAM_BIT : 0)
  const ledger = state.ledger || []
  const mark = id => {
    const e = ledger.find(entry => entry.change === id)
    next.changes.push({ match: save.match, map: m.map, id, name: e?.name || '', round: e?.round || 1 })
  }
  if (!night.won) {
    next.lost = { match: save.match, times: (save.lost?.match === save.match ? save.lost.times : 0) + +tried }
    // A lost night still leaves its last mark. The door Friday is about stays shut.
    const kept = before | scripted | (m.shut ? bit(m.map, m.shut) : 0)
    const last = ledger.findLast(e => bit(m.map, e.change) & ~kept)
    if (last) {
      next.maskByMap[m.map] = before | bit(m.map, last.change)
      mark(last.change)
    }
    return next
  }
  // What a round only borrowed (round-events.js) is not a mark on the city.
  const mask = ((state.city?.mask ?? start.mask) | (state.tram?.activatedBy != null ? TRAM_BIT : 0)) & ~(state.city?.lent ?? 0)
  const ids = changesIn(m.map, mask & ~before & ~scripted)
  const order = id => ledger.findIndex(e => e.change === id)
  ids.sort((a, b) => order(a) - order(b))
  for (const id of ids) mark(id)
  // The last night starts from a trimmed city; keep what the week did before it.
  next.maskByMap[m.map] = mask | before
  next.match = save.match + 1
  return next
}
