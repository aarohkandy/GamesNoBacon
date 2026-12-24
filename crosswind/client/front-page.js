// The wait before a night, printed: the front page of that night's paper with one press photograph of
// its landmark. The photographs are ray traced from the game's own scene (public/press) and screened
// here into halftone dots, at the very size they are shown, so the dots never beat against the glass.
//   press.loading(on)        with the loading screen; resolves once the page is up
//   press.progress(share)    the one line at the foot
//   press.play(day?)         before a night (or a quick match): resolves when the page is folded away
//   press.clipping(day, caption)  the same photograph, for the page between nights
//   press.last(save)          Monday the 24th, after the morning: the week in seven lines; any key
import { mapId } from '../shared/arena.js'
import { MATCHES, loadSave, verdict, changeText } from '../shared/campaign.js'
import { storage } from './launcher-mode.js'

const PAPERS = {
  Monday: {
    date: 'Monday, 17 November 1947', head: 'Searchlight under the clock',
    deck: 'Company lamp hunts pickets on Clock Avenue',
    one: 'The last tram leaves at nine with company men aboard. Under the station clock they have rigged an arc lamp, and since dusk its beam has been searching the street for strikers.',
    two: 'Tonight the strikers must get their own story out. Stand the telegraph set at A or B and guard it until it has sent. If it goes through, the whole coast will hear it.',
    oneMore: 'Pickets carry pistols and two sorts of gun from the docks, and mean to use the dark while it lasts.',
    twoMore: 'If it does not, the tram goes through with all its lights on and the week begins with a beating.',
    order: 'Set the wire at A or B. First to three rounds.',
    caption: 'The company’s lamp over Clock Avenue last evening.'
  },
  Tuesday: {
    date: 'Tuesday, 18 November 1947', head: 'Tram 9 through station wall',
    deck: 'Car still hangs over the flooded street',
    one: 'No. 9 ran off the line and burst out of the upper floor of the station. There it hangs. Below, the company has opened the standpipe to wash the strikers off the street.',
    two: 'The water is ankle deep and carries every step. The company means to send its own wire and call in the army. Hold the Square and the Gallery until the night is out.',
    oneMore: 'People are asked to keep their children indoors and to walk softly in the Square.',
    twoMore: 'Davy Rue goes out with the pickets from tonight. His family ask that somebody look out for him.',
    order: 'Keep their wire off A and B. First to three rounds.',
    caption: 'No. 9 at first light, nose down above the avenue.'
  },
  Wednesday: {
    date: 'Wednesday, 19 November 1947', head: 'Balloon sits on the avenue',
    deck: 'Lamps cut. Strikers must cross in the dark',
    one: 'The Corporation has pulled the avenue fuses, and a company balloon with one red lamp has settled among the roofs beside the station clock.',
    two: 'The lamplighters will put the fuses back a few seconds at a time, and old Abel will call first. Cross while it is dark, set the wire at A or B, and keep off the avenue when it is lit.',
    oneMore: 'Abel has lit that avenue for thirty one years. He was never before asked to leave it dark.',
    twoMore: 'A man caught by the lamps on the open road will be seen from one end of it to the other.',
    order: 'Cross in the dark. Set the wire. First to three.',
    caption: 'The balloon above Clock Avenue, its cables fast to the roofs.'
  },
  Thursday: {
    date: 'Thursday, 20 November 1947', head: 'Red flares over the Cape',
    deck: 'Boat of hired men due before light',
    one: 'A boat is bound for Cape Solis with hired men aboard, and five red flares hang over the harbour to bring her in. The tide gives them only a minute at a time.',
    two: 'When her horn sounds they will all come at once. The jetty is their way ashore. Keep their wire off Site A and they go home without landing their strike breakers.',
    oneMore: 'She is coming in with every porthole lit and makes no secret of what she carries.',
    twoMore: 'Some of the men aboard were at school with our boys. The Committee asks nobody to be brave twice.',
    order: 'Keep their wire off Site A. First to three rounds.',
    caption: 'Parachute flares over the town, seen from the lower streets.'
  },
  Friday: {
    date: 'Friday, 21 November 1947', head: 'Dockers hang boat over town',
    deck: 'Strike fund still locked in the bonded stores',
    one: 'Dockers lifted the company’s launch out of the harbour and hung it from the great crane above the roofs. It was still streaming water at dusk.',
    two: 'The seized strike fund, collected in pennies, lies behind the iron door of the bonded stores. Burn the door open by its tag. Until then nobody is paid again.',
    oneMore: 'Three hundred and twelve families are waiting on that money to eat this week.',
    twoMore: 'The Committee has found a little for kit tonight. There will be no more.',
    order: 'Set the wire at A or B. First to three rounds.',
    caption: 'The launch aloft over Cape Solis yesterday evening.'
  },
  Saturday: {
    date: 'Saturday, 22 November 1947', head: 'Troop train halts on viaduct',
    deck: 'Soldiers held above Frostline station',
    one: 'Soldiers coming down by the mountain line are stopped on the viaduct with every carriage window lit. They are not expected to wait there long.',
    two: 'The strikers have rifles, pistols and few cartridges. Hold the station. Some of those on the train are barely old enough to shave, and if one asks to go, somebody must decide.',
    oneMore: 'The signalman says the windows are full of faces, and that somebody aboard is making tea.',
    twoMore: 'If the train gets down into the valley, the soldiers will be in Blackwater by morning.',
    order: 'Hold A and B. Rifles and pistols. First to four.',
    caption: 'The train standing on the viaduct after dark.'
  },
  Sunday: {
    date: 'Sunday, 23 November 1947', head: 'Clock face down, still lit',
    deck: 'One voice may go out on the wireless tonight',
    one: 'The face of the station clock has been blown from its tower. It hangs on its chains above the court, still lit, in the worst storm of the week.',
    two: 'The wireless station can carry one voice tonight. Get the strikers on the air and every kitchen in Blackwater will hear it. Win or lose, the week ends here.',
    oneMore: 'Blackwater has not been mended since Monday, and the marks of the week are on every street.',
    twoMore: 'The clock stopped when the face came down. Nobody has tried to set it going.',
    order: 'Get the wire up at A or B. First to five rounds.',
    caption: 'The fallen face above Clock Court.'
  },
  'quick-storm': {
    date: 'Late extra, November 1947', head: 'Blackwater stays out',
    deck: 'Great red banner let down on Clock Avenue',
    one: 'Strikers dropped a banner four storeys high beside the station clock as the company’s men moved up the avenue in the rain.',
    two: 'Both sides want the wire. One must set a telegraph at A or B and see it send; the other must stop it, or cut it before it is through.',
    oneMore: 'The company foreman was heard to say that it would not be up until morning.',
    twoMore: 'The rain has not let up since noon, and the street lamps are the only light.',
    order: 'Set the wire at A or B, or stop it.',
    caption: 'The banner over the avenue, as seen from the tram stop.'
  },
  'quick-cape': {
    date: 'Late extra, November 1947', head: 'Red sails for eight hours',
    deck: 'Great barque gets under way past Cape Solis',
    one: 'A barque under blood red canvas, with a figure eight on her main course, stood out past the quay this morning. The town knows what eight hours means.',
    two: 'Ashore the fight goes on. One side must set a telegraph at A or B and see it send; the other must stop it, or cut it before it is through.',
    oneMore: 'Eight hours for work, eight for rest and eight our own is the oldest of the demands.',
    twoMore: 'She is expected to stand off the sea wall until the matter is settled.',
    order: 'Set the wire at A or B, or stop it.',
    caption: 'The barque seen over the harbour roofs.'
  },
  'quick-ridge': {
    date: 'Late extra, November 1947', head: 'Mail plane in station roof',
    deck: 'Letters all over the square at Frostline',
    one: 'The morning mail plane came down on the station hall and stayed there, red tail higher than anything on the mountain. Sacks lie burst across the roof.',
    two: 'Under the wreck the fight goes on. One side must set a telegraph at A or B and see it send; the other must stop it, or cut it before it is through.',
    oneMore: 'The pilot is said to have walked down to the signal box and asked for tea.',
    twoMore: 'The station clock, directly under her nose, is still keeping good time.',
    order: 'Set the wire at A or B, or stop it.',
    caption: 'R.M. 7 where she struck, above the station clock.'
  }
}

// The last paper of the week. A settled week has the trams out too, so it shares the won photograph.
const LAST = {
  won: { head: 'The trams run again', deck: 'Strike won. Blackwater goes back at the new rate', photo: 'last-won', caption: 'Tram 17 on Clock Avenue this morning.' },
  settled: { head: 'Half the rise, eight hours', deck: 'The Committee accepts. Trams out this morning', photo: 'last-won', caption: 'Tram 17 on Clock Avenue this morning.' },
  lost: { head: 'Back at the old rate', deck: 'Depot gates chained. No tram this morning', photo: 'last-lost', caption: 'Clock Avenue and the chained depot gate this morning.' }
}

// What a night was, from its record: [held, lost]. An old save may have no record.
const HAPPENED = [
  [n => n.wire ? 'The set sent from Clock Avenue.' : 'The street held; the set never sent.', n => n.tram ? 'The nine o\u2019clock tram went through.' : 'The avenue was cleared before nine.'],
  [() => 'Square and Gallery held.', () => 'Square and Gallery taken.'],
  [n => n.wire ? 'Our wire sent from a dark avenue.' : 'The dark avenue was taken.', () => 'The avenue was lost in the dark.'],
  [() => 'The hired men\u2019s boat turned back.', () => 'The hired men came ashore.'],
  [() => 'The strike fund is out of the bond.', n => n.burned ? 'The bond burned, the fund still theirs.' : 'The fund stays behind the iron door.'],
  [() => 'The troop train held on the viaduct.', () => 'The troop train came down.'],
  [n => n.wire ? 'Every kitchen heard the broadcast.' : 'The station taken, the set cold.', n => n.wire ? 'It went out once; the station was retaken.' : n.air ? 'The air went dead at sentence ' + n.air + '.' : 'The set never warmed.']
]
const number = (n, one, many) => n === 1 ? 'One ' + one : n + ' ' + many

/** One line a night: { day, held, text }. Only what the record and the city's marks say. */
export function weekLines(save) {
  return MATCHES.map((match, i) => {
    const held = !!save.won[i], record = save.nights?.[i] ?? {}, mate = record.mate
    const parts = [HAPPENED[i][held ? 0 : 1](record)]
    if (mate) parts.push(mate.name + (mate.falls >= 3 ? ' is in the infirmary.' : mate.falls ? ' came home cut.' : ' came home whole.'))
    if (record.home) parts.push(number(record.home, 'soldier went home.', 'soldiers went home.'))
    if (record.shot) parts.push(number(record.shot, 'was shot asking to go.', 'were shot asking to go.'))
    const mark = save.changes?.findLast(c => c.match === i)
    if (mark) parts.push(changeText(mark.id))
    return { day: match.day, held, text: parts.join(' ') }
  })
}

const picture = key => '/press/' + key + '.webp'
const dom = typeof document !== 'undefined'
const INK = [28, 25, 21], PAPER = [217, 208, 188]

const STYLE = `
.fp { position: fixed; inset: 0; z-index: 60; display: grid; place-items: center; overflow: hidden; perspective: 1400px;
  background: radial-gradient(ellipse at 50% 40%, #241a12, #080605 75%); animation: fp-in .22s both; transition: background-color .5s, opacity .5s .08s }
.fp-sheet { --w: min(95vw, 146vh); width: var(--w); height: calc(var(--w) * .66); font-size: calc(var(--w) / 100); box-sizing: border-box;
  padding: 1.3em 2.2em 1em; display: flex; flex-direction: column; color: #1c1915; text-align: center; transform: rotate(-.35deg);
  font: 400 calc(var(--w) / 100)/1.3 Baskerville, 'Libre Baskerville', Georgia, serif; overflow: hidden;
  background: linear-gradient(90deg, #0000 49.6%, #0000001c 50%, #fff2 50.3%, #0000 50.8%), radial-gradient(ellipse at 45% 35%, #e4dcc9, #d5ccb6 60%, #bdb097);
  box-shadow: 0 2em 4em #000d, inset 0 0 5em #6b4a1c40; transition: transform .55s cubic-bezier(.5,0,.8,.4) }
.fp-mast { display: grid; grid-template-columns: 1fr auto 1fr; align-items: center; gap: 1.5em }
.fp-mast b { font: 700 6.1em/1 'Bodoni 72', Didot, 'Times New Roman', serif; letter-spacing: -.005em; white-space: nowrap }
.fp-mast i { font-style: normal; font-size: .92em; line-height: 1.35; text-transform: uppercase; letter-spacing: .08em; border: .12em double; padding: .35em .5em; justify-self: start; white-space: pre-line }
.fp-mast i + b + i { justify-self: end }
.fp-date { margin-top: .5em; padding: .22em 0; border-top: .28em double; border-bottom: .09em solid; display: flex; justify-content: space-between; font-size: 1.05em; text-transform: uppercase; letter-spacing: .14em }
.fp-head { margin: .12em 0 0; font: 800 6.5em/1.08 var(--display, sans-serif); text-transform: uppercase; letter-spacing: .012em; white-space: nowrap }
.fp-deck { margin: 0 0 .35em; font-style: italic; font-size: 1.85em; line-height: 1.15; border-bottom: .06em solid #1c1915; padding-bottom: .3em }
.fp-body { flex: 1; min-height: 0; display: grid; grid-template-columns: 62em 1fr 1fr; grid-template-rows: 1fr auto; gap: .8em 1.3em; margin-top: .9em; text-align: left }
.fp-photo { margin: 0; grid-row: span 2 }
.fp-photo canvas { display: block; width: 100%; aspect-ratio: 8 / 5; outline: .12em solid #1c1915; outline-offset: -.06em }
.fp-photo figcaption { font-style: italic; font-size: 1.08em; padding-top: .3em; text-align: center }
.fp-col { font-size: 1.56em; line-height: 1.34; text-align: justify; hyphens: auto; -webkit-hyphens: auto; border-left: .05em solid #1c191566; padding-left: .75em }
.fp-col { overflow: hidden }
.fp-col p { margin: 0 }
.fp-col p + p { text-indent: 1.1em }
.fp-col p:first-child::first-line { font-variant: small-caps; letter-spacing: .03em }
.fp-order { grid-column: 2 / -1; align-self: end; border: .25em double; padding: .5em .8em .6em; text-align: center }
.fp-order b { display: block; font: italic 400 1.45em/1.2 Baskerville, Georgia, serif }
.fp-order span { display: block; font: 800 2.5em/1.04 var(--display, sans-serif); text-transform: uppercase; letter-spacing: .02em; text-wrap: balance }
.fp-foot { display: flex; align-items: center; gap: 1.2em; margin-top: .5em; font-size: 1.05em; text-transform: uppercase; letter-spacing: .2em }
.fp-foot s { flex: 1; height: .22em; background: #1c191526; text-decoration: none }
.fp-foot s i { display: block; height: 100%; background: #1c1915; transform: scaleX(0); transform-origin: left; transition: transform .3s linear }
.fp.fold { opacity: 0; pointer-events: none }
.fp.fold .fp-sheet { transform: translateY(42vh) rotateX(72deg) scale(.55) }
@keyframes fp-in { from { opacity: 0 } }
.fp-week { grid-column: 2 / -1; grid-row: span 2; margin: 0; padding: 0 0 0 1.1em; list-style: none; text-align: left; border-left: .05em solid #1c191566; display: flex; flex-direction: column; min-height: 0 }
.fp-week li { font-size: 1.34em; line-height: 1.2; padding: .14em 0 .1em 1.5em; position: relative; border-top: .06em solid #1c191540; flex: 1 }
.fp-week li::before { content: ''; position: absolute; left: 0; top: .34em; width: .8em; height: .8em; box-sizing: border-box; border: .13em solid #1c1915 }
.fp-week li.held::before { background: #1c1915 }
.fp-week b { display: block; font: 800 1.12em/1.1 var(--display, sans-serif); text-transform: uppercase; letter-spacing: .05em }
.fp.flash::after { content: ''; position: absolute; inset: 0; background: #fff6e2; pointer-events: none; animation: fp-flash 1.1s cubic-bezier(.3,0,.4,1) both }
@keyframes fp-flash { from { opacity: 1 } to { opacity: 0 } }
.fp-clip { margin: 0 auto .8rem; width: min(100%, 22rem); padding: .5rem .5rem .35rem; background: #d7ceb9; color: #1c1915; box-shadow: 0 3px 10px #0008; transform: rotate(-.6deg) }
.fp-clip canvas { display: block; width: 100%; aspect-ratio: 8 / 5 }
.fp-clip figcaption { font: italic 400 .95rem/1.3 Baskerville, Georgia, serif; text-align: center; padding-top: .3rem }
`

const images = new Map()
function preload(key) {
  if (!dom || !(PAPERS[key] || key.startsWith('last-'))) return Promise.resolve(null)
  if (!images.has(key)) images.set(key, new Promise(resolve => {
    const image = new Image()
    image.onload = () => resolve(image)
    image.onerror = () => { images.delete(key); resolve(null) }
    image.src = picture(key)
  }))
  return images.get(key)
}

// A round dot screen at 45 degrees, as a newspaper's: ink grows from dots to a mesh of paper holes.
// A little of the plain picture is let through so that cables and chains are not lost between dots.
function screen(canvas, image) {
  const css = canvas.clientWidth
  if (!css || !image) return
  const dpr = Math.min(devicePixelRatio || 1, 2), w = Math.round(css * dpr), h = Math.round(w * image.height / image.width)
  canvas.width = w
  canvas.height = h
  const g = canvas.getContext('2d', { willReadFrequently: true })
  g.drawImage(image, 0, 0, w, h)
  const data = g.getImageData(0, 0, w, h), px = data.data
  const pitch = Math.max(3, css / 225) * dpr, turn = Math.PI * 2 / pitch * Math.SQRT1_2, edge = pitch / 2.2
  // cos(2pi u) for every u along both turned axes, looked up instead of computed per pixel
  const wave = new Float32Array(1024)
  for (let i = 0; i < 1024; i++) wave[i] = Math.cos(i / 1024 * Math.PI * 2)
  const step = turn * 1024 / (Math.PI * 2), shift = h * step
  for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i += 4) {
    const dark = 1 - px[i] / 255
    const spot = (2 - wave[((x + y) * step) & 1023] - wave[((y - x) * step + shift) & 1023]) / 4
    const dot = Math.max(0, Math.min(1, (dark - spot) * edge + .5))
    const ink = (dot * .8 + dark * .2) * .96
    px[i] = PAPER[0] + (INK[0] - PAPER[0]) * ink
    px[i + 1] = PAPER[1] + (INK[1] - PAPER[1]) * ink
    px[i + 2] = PAPER[2] + (INK[2] - PAPER[2]) * ink
  }
  g.putImageData(data, 0, 0)
}

const make = (tag, className = '', text = '') => {
  const el = document.createElement(tag)
  el.className = className
  el.textContent = text
  return el
}
function dress() {
  if (document.getElementById('fp-style')) return
  const style = make('style', '', STYLE)
  style.id = 'fp-style'
  document.head.append(style)
}

const seen = new Set()
let page = null

// Builds the page. `ready` settles once the photograph is on the paper (it must be in the document).
function build(key, note) {
  dress()
  const paper = PAPERS[key]
  const root = make('div', 'fp'), sheet = make('div', 'fp-sheet')
  root.setAttribute('role', 'img')
  root.setAttribute('aria-label', 'The Blackwater Herald. ' + paper.head + '. ' + [paper.one, paper.oneMore, paper.two, paper.twoMore, paper.order].join(' '))
  sheet.lang = 'en'
  const mast = make('div', 'fp-mast')
  mast.append(make('i', '', 'Strike\nedition'), make('b', '', 'The Blackwater Herald'), make('i', '', 'Price\nthree halfpence'))
  const date = make('div', 'fp-date')
  date.append(make('span', '', 'No. ' + (14211 + Math.max(0, Object.keys(PAPERS).indexOf(key) % 7))), make('span', '', paper.date), make('span', '', 'Blackwater & Cape Solis'))
  const photo = make('figure', 'fp-photo'), canvas = make('canvas')
  photo.append(canvas, make('figcaption', '', paper.caption))
  const body = make('div', 'fp-body')
  const column = (...words) => {
    const col = make('div', 'fp-col')
    col.append(...words.map(text => make('p', '', text)))
    return col
  }
  body.append(photo, column(paper.one, paper.oneMore), column(paper.two, paper.twoMore))
  const order = make('div', 'fp-order')
  order.append(make('b', '', 'Your orders tonight'), make('span', '', paper.order))
  body.append(order)
  const foot = make('div', 'fp-foot'), line = make('s'), fill = make('i')
  line.append(fill)
  const said = make('span', '', note)
  foot.append(make('span', '', 'The presses are running'), line, said)
  sheet.append(mast, date, make('h2', 'fp-head', paper.head), make('p', 'fp-deck', paper.deck), body, foot)
  root.append(sheet)
  let image = null
  const print = () => screen(canvas, image)
  addEventListener('resize', print)
  const ready = preload(key).then(loaded => {
    image = loaded
    print()
    return /** @type {Promise<void>} */ (new Promise(done => requestAnimationFrame(() => requestAnimationFrame(() => done()))))
  })
  return { root, sheet, fill, said, print, ready }
}

// Lays the page over everything.
function open(key, note) {
  drop()
  seen.add(key)
  page = build(key, note)
  document.body.append(page.root)
  return page
}

function drop() {
  if (!page) return
  removeEventListener('resize', page.print)
  page.root.remove()
  page = null
}

function fold() {
  if (!page) return
  const gone = page
  page = null
  removeEventListener('resize', gone.print)
  gone.root.classList.add('fold')
  setTimeout(() => gone.root.remove(), 650)
}

// Monday the 24th: the photograph, and the week down the side.
function buildLast(save) {
  dress()
  const paper = LAST[verdict(save)], lines = weekLines(save)
  const root = make('div', 'fp flash'), sheet = make('div', 'fp-sheet')
  root.setAttribute('role', 'img')
  root.setAttribute('aria-label', 'The Blackwater Herald, Monday 24 November. ' + paper.head + '. ' + lines.map(l => l.day + (l.held ? ', held. ' : ', lost. ') + l.text).join(' '))
  sheet.lang = 'en'
  const mast = make('div', 'fp-mast')
  mast.append(make('i', '', 'Strike\nedition'), make('b', '', 'The Blackwater Herald'), make('i', '', 'Price\nthree halfpence'))
  const date = make('div', 'fp-date')
  date.append(make('span', '', 'No. 14218'), make('span', '', 'Monday, 24 November 1947'), make('span', '', 'Blackwater & Cape Solis'))
  const photo = make('figure', 'fp-photo'), canvas = make('canvas')
  photo.append(canvas, make('figcaption', '', paper.caption))
  const week = make('ul', 'fp-week')
  for (const line of lines) {
    const row = make('li', line.held ? 'held' : 'lost')
    row.append(make('b', '', line.day + (line.held ? '  \u00b7  held' : '  \u00b7  lost')), document.createTextNode(line.text))
    week.append(row)
  }
  const body = make('div', 'fp-body')
  body.append(photo, week)
  const foot = make('div', 'fp-foot')
  foot.append(make('span', '', 'The week in Blackwater'), make('s'), make('span', '', 'Press any key'))
  sheet.append(mast, date, make('h2', 'fp-head', paper.head), make('p', 'fp-deck', paper.deck), body, foot)
  root.append(sheet)
  let image = null
  const print = () => screen(canvas, image)
  addEventListener('resize', print)
  preload(paper.photo).then(loaded => { image = loaded; print() })
  return { root, print }
}

// The paper for whatever the street is being set for: the night a tram ride was taken to, else this
// week's night if it is fought here, else a quick match on this map.
function tonight() {
  const errand = storage('sessionStorage').getItem('crosswind.campaign.open')
  const index = errand && errand !== 'tonight' ? Number(errand) : loadSave(storage()).match
  const match = MATCHES[index]
  return match && match.map === mapId ? match.day : 'quick-' + mapId
}

let booting = null

export const press = {
  preload,

  loading(on) {
    if (!dom) return Promise.resolve()
    if (!on) {
      if (booting && page === booting) {
        booting.fill.style.transform = 'scaleX(1)'
        fold()
      }
      booting = null
      return Promise.resolve()
    }
    booting = open(tonight(), '')
    // A photograph that is slow to come must never hold the street back.
    return Promise.race([booting.ready, new Promise(done => setTimeout(done, 1500))])
  },

  progress(share) {
    if (booting) booting.fill.style.transform = 'scaleX(' + Math.min(1, share).toFixed(3) + ')'
  },

  /** The sheet alone, for the getting-ready page: no keys, not counted as read. */
  sheet(key) {
    const { sheet, fill, said } = build(key, '')
    return { sheet, fill, said }
  },

  /** A night's page is shown once a visit. It stays a few seconds, or until a key or a click. */
  play(day) {
    const key = day ?? 'quick-' + mapId
    if (!dom || !PAPERS[key] || seen.has(key)) return Promise.resolve()
    const up = open(key, 'Press any key')
    // Inside the five seconds in which the browser still lets the click that brought us here take the mouse.
    const HOLD = 4200
    return /** @type {Promise<void>} */ (new Promise(resolve => {
      const done = () => {
        clearTimeout(timer)
        removeEventListener('keydown', key_, true)
        removeEventListener('mousedown', click, true)
        fold()
        resolve()
      }
      const key_ = e => {
        e.preventDefault()
        e.stopImmediatePropagation()
        if (!e.repeat && performance.now() - from > 350) done()
      }
      const click = e => {
        e.preventDefault()
        e.stopImmediatePropagation()
        if (performance.now() - from > 350) done()
      }
      const from = performance.now()
      addEventListener('keydown', key_, true)
      addEventListener('mousedown', click, true)
      const timer = setTimeout(done, HOLD)
      up.ready.then(() => {
        up.fill.style.transition = 'transform ' + HOLD + 'ms linear'
        up.fill.style.transform = 'scaleX(1)'
      })
    }))
  },

  /** The paper that ends the week: up out of the photographer's flash, and it stays until a key. */
  last(save) {
    if (!dom) return Promise.resolve()
    drop()
    page = buildLast(save)
    document.body.append(page.root)
    page.print()
    return /** @type {Promise<void>} */ (new Promise(resolve => {
      const from = performance.now()
      const turn = e => {
        e.preventDefault()
        e.stopImmediatePropagation()
        // Deaf at first, so the key that ended the morning does not throw the paper away unread.
        if (e.repeat || performance.now() - from < 1500) return
        removeEventListener('keydown', turn, true)
        removeEventListener('mousedown', turn, true)
        fold()
        resolve()
      }
      addEventListener('keydown', turn, true)
      addEventListener('mousedown', turn, true)
    }))
  },

  /** The night's photograph cut from the paper, or null where there is none. */
  clipping(day, caption) {
    if (!dom || !PAPERS[day]) return null
    dress()
    const figure = make('figure', 'fp-clip'), canvas = make('canvas')
    canvas.setAttribute('role', 'img')
    canvas.setAttribute('aria-label', PAPERS[day].caption)
    figure.append(canvas, make('figcaption', '', caption ?? PAPERS[day].caption))
    preload(day).then(image => requestAnimationFrame(() => screen(canvas, image)))
    return figure
  }
}
