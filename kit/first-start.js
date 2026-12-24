// The "getting ready" page: once, at the first start of a build, every place is loaded exactly as play
// loads it, so the machine builds and keeps its shaders before anyone is waiting to play.
//
// Each load is the game's own page in a hidden full-size frame with ?prepare=<place ids>, one after
// another; removing the frame disposes of everything. The game's boot does:
//   const ready = await firstStart({ name, build: import.meta.url, loads, ... })   // shows the page
//   renderer = await createRenderer(..., ready.progress(showProgress))
//   if (await ready.done(async id => { /* switch to place id, draw it */ })) return   // true in a frame
//   ... and in boot's catch: ready?.fail(err)
// The key is <name>.ready = build and browser version. A later load over 12 s removes it (cache gone).
// Automated browsers (navigator.webdriver) never see the page unless the address has ?ready, so that
// captures and speed scripts start as before. ?ready also leaves window.__ready, the times per load.

const LIMIT = 60000, SLOW = 12000

async function version() {
  const full = await /** @type {any} */ (navigator).userAgentData?.getHighEntropyValues(['fullVersionList']).catch(() => null)
  return full?.fullVersionList?.map(/** @param {any} b */ b => b.brand + ' ' + b.version).sort().join() || navigator.userAgent
}

// A frame nobody is looking at gets no animation frames; the timer keeps it going.
const nextFrame = () => new Promise(resolve => { setTimeout(resolve, 100); requestAnimationFrame(() => resolve(undefined)) })

/**
 * Behind the words is either `picture`, one still, or `card`: an element per place (a poster, a front
 * page), shown one after another as the work goes on, the words and the bar below it.
 * @param {{ name: string, build: string, title: string, kicker: string, line: string, picture?: string,
 *   card?: (place: any) => { element: HTMLElement, progress?: (share: number) => void },
 *   loads: { url: string, seconds: number, places: { id: string, name: string, sub: string }[] }[],
 *   extraStyle?: string, tick?: () => void }} game
 */
export async function firstStart(game) {
  const params = new URLSearchParams(location.search)
  return params.has('prepare') && window.parent !== window ? inFrame(params) : inPage(params, game)
}

// ---- in a preparation frame -----------------------------------------------------------------------
function inFrame(params) {
  const post = message => window.parent.postMessage({ firstStart: message }, location.origin)
  return {
    progress: show => (done, doing) => { show?.(done, doing); post({ part: .9 * done, doing }) },
    async done(visit) {
      const ids = params.get('prepare').split(',')
      for (const [i, id] of ids.entries()) {
        post({ at: id })
        try {
          await visit?.(id, nextFrame)
          post({ did: id, part: .9 + .1 * (i + 1) / ids.length })
        } catch (err) {
          console.error(err)
          post({ missed: id, why: String(err) })
        }
      }
      post({ done: true })
      return true
    },
    fail: err => post({ error: String(err) })
  }
}

// ---- in the page the player opened ----------------------------------------------------------------
async function inPage(params, game) {
  const key = game.name + '.ready'
  const stamp = game.build + '|' + await version() + '|'
  let kept = null, usable = true
  // With no storage the page would come at every start: better never.
  try { kept = localStorage.getItem(key); localStorage.setItem(key, kept ?? '') } catch { usable = false }
  const wanted = usable && !kept?.startsWith(stamp) && (!navigator.webdriver || params.has('ready')) && params.get('ready') !== '0'
  const log = wanted ? await show(game, params.has('ready')) : null
  if (log) {
    localStorage.setItem(key, stamp + (log.skipped ? 'skipped' : 'done'))
    if (params.has('ready')) /** @type {any} */ (window).__ready = log
  }
  let began = 0, hidden = false
  const watch = () => { hidden ||= document.hidden }
  return {
    progress(showProgress) {
      began = performance.now()
      hidden = document.hidden
      document.addEventListener('visibilitychange', watch)
      return showProgress
    },
    async done() {
      document.removeEventListener('visibilitychange', watch)
      // Prepared, yet slow: something (a system update) threw the shaders away. Come again next start.
      if (!hidden && performance.now() - began > SLOW && localStorage.getItem(key) === stamp + 'done') localStorage.removeItem(key)
      return false
    },
    fail() {}
  }
}

const STYLE = `
#first-start { position: fixed; inset: 0; z-index: 2147483001; overflow: hidden; background: #0b0d12; color: #ede1c4; font-family: system-ui, sans-serif; user-select: none }
#first-start .fs-picture { position: absolute; inset: -3%; background: center / cover no-repeat; animation: fs-drift 40s ease-in-out infinite alternate }
#first-start .fs-shade { position: absolute; inset: 0; background: linear-gradient(90deg, #07080cf2 0, #07080cd0 34%, #07080c40 70%, #07080c80), linear-gradient(0deg, #07080ce0, #07080c00 45%) }
#first-start .fs-words { position: absolute; left: clamp(24px, 6vw, 120px); bottom: clamp(24px, 7vh, 90px); width: min(560px, calc(100vw - 48px)) }
#first-start .fs-kicker { font-size: 13px; font-weight: 700; letter-spacing: .28em; text-transform: uppercase; opacity: .75 }
#first-start h1 { margin: .1em 0 .15em; font-size: clamp(48px, 8vw, 112px); line-height: .92; text-transform: uppercase; letter-spacing: .04em }
#first-start .fs-line { margin: 0 0 22px; font-size: 17px; line-height: 1.45; opacity: .88; max-width: 32em }
#first-start .fs-bar { height: 4px; background: #ede1c42e; overflow: hidden }
#first-start .fs-bar i { display: block; height: 100%; background: var(--fs-accent, #d5ac62); transform-origin: left; transform: scaleX(0); transition: transform .25s linear }
#first-start .fs-count { display: flex; justify-content: space-between; margin: 9px 0 3px; font-size: 14px; font-variant-numeric: tabular-nums }
#first-start .fs-doing { min-height: 1.4em; font-size: 13px; opacity: .65 }
#first-start ol { display: grid; grid-template-columns: 1fr 1fr; grid-auto-flow: column; gap: 3px 22px; margin: 18px 0 22px; padding: 0; list-style: none; font-size: 13px }
#first-start li { display: flex; gap: 9px; align-items: baseline; opacity: .38; transition: opacity .4s }
#first-start li::before { content: '○'; width: 1em }
#first-start li small { margin-left: auto; font-size: 11px; opacity: .7; white-space: nowrap }
#first-start li[data-state=now] { opacity: 1; color: var(--fs-accent, #d5ac62) }
#first-start li[data-state=now]::before { content: '◐' }
#first-start li[data-state=did] { opacity: .92 }
#first-start li[data-state=did]::before { content: '●'; color: var(--fs-accent, #d5ac62) }
#first-start li[data-state=missed]::before { content: '–' }
#first-start .fs-foot { display: flex; gap: 20px; align-items: center; font-size: 13px }
#first-start button { font: inherit; font-weight: 700; letter-spacing: .14em; text-transform: uppercase; color: inherit; background: #0006; border: 1px solid #ede1c470; padding: .65em 1.4em; cursor: pointer }
#first-start button:hover, #first-start button:focus-visible { border-color: var(--fs-accent, #d5ac62); color: var(--fs-accent, #d5ac62) }
#first-start .fs-sound { opacity: .65 }
/* The card is about 2:3 and the words below it take about 250 px: a low window gets a smaller card, so nothing is cut. */
#first-start.fs-cards { --fs-card-w: min(94vw, 110vh, (100vh - 250px) * 1.5); display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 2.2vh; background: radial-gradient(ellipse at 50% 35%, #241a12, #080605 75%) }
#first-start.fs-cards .fs-card { width: var(--fs-card-w); display: flex; justify-content: center; animation: fs-card .7s ease-out }
#first-start.fs-cards .fs-words { position: static; width: max(var(--fs-card-w), min(94vw, 660px)) }
#first-start.fs-cards h1 { display: none }
#first-start.fs-cards .fs-line { margin: 4px 0 10px; font-size: 14px }
#first-start.fs-cards ol { grid-template-columns: repeat(5, 1fr); grid-auto-flow: row; margin: 8px 0 12px; font-size: 12px }
#first-start.fs-cards li small { display: none }
@keyframes fs-card { from { opacity: 0; transform: translateY(14px) } }
@keyframes fs-drift { from { transform: scale(1) } to { transform: scale(1.05) translate(-1%, -1%) } }
@media (prefers-reduced-motion: reduce) { #first-start .fs-picture { animation: none } }
@media (max-height: 620px) { #first-start ol { display: none } }
iframe[data-first-start] { position: fixed; inset: 0; width: 100%; height: 100%; border: 0; z-index: 2147483000; pointer-events: none }
`

async function show(game, measured) {
  const el = (tag, cls, text) => Object.assign(document.createElement(tag), { className: cls, textContent: text ?? '' })
  const root = el('div', ''), style = el('style', '', STYLE + (game.extraStyle ?? ''))
  root.id = 'first-start'
  root.setAttribute('role', 'dialog')
  root.setAttribute('aria-label', 'Getting ready')
  const words = el('div', 'fs-words'), bar = el('div', 'fs-bar'), fill = el('i', '')
  bar.setAttribute('role', 'progressbar')
  bar.append(fill)
  const count = el('div', 'fs-count'), percent = el('span', '', '0 %'), left = el('span', '', '')
  count.append(percent, left)
  const doing = el('div', 'fs-doing'), list = el('ol', '')
  const rows = new Map()
  for (const load of game.loads) for (const place of load.places) {
    const row = el('li', '', place.name)
    row.append(el('small', '', place.sub))
    rows.set(place.id + '@' + load.url, row)
    list.append(row)
  }
  if (!game.card) list.style.gridTemplateRows = `repeat(${Math.ceil(rows.size / 2)}, auto)`
  const foot = el('div', 'fs-foot'), skip = el('button', '', 'Skip'), sound = el('span', 'fs-sound', 'Click anywhere for sound')
  skip.type = 'button'
  foot.append(skip, sound)
  words.append(el('div', 'fs-kicker', game.kicker), el('h1', '', game.title), el('p', 'fs-line', game.line), bar, count, doing, list, foot)
  const places = game.loads.flatMap(load => load.places)
  let holder = null, card = null, page = -1, turned = 0
  // Pages follow the work one at a time, and none is snatched away before it has been seen.
  const turn = (share, now) => {
    if (!holder || page >= places.length - 1 || page >= Math.floor(share * places.length) || page >= 0 && now - turned < 3000) return
    turned = now
    try {
      card = game.card(places[++page])
      const next = el('div', 'fs-card')
      next.append(card.element)
      holder.replaceWith(next)
      holder = next
    } catch (err) { console.warn('No card for this place.', err) }
  }
  if (game.card) {
    root.className = 'fs-cards'
    holder = el('div', 'fs-card')
    root.append(holder, words)
  } else {
    const picture = el('div', 'fs-picture')
    picture.style.backgroundImage = `url("${game.picture}")`
    root.append(picture, el('div', 'fs-shade'), words)
  }
  document.head.append(style)
  document.body.append(root)
  turn(0, performance.now())
  const heard = () => { sound.textContent = 'Sound on' }
  addEventListener('pointerdown', heard, { capture: true, once: true })

  const total = game.loads.reduce((sum, load) => sum + load.seconds, 0)
  const log = { skipped: false, seconds: 0, loads: [] }
  const started = performance.now()
  let done = 0, part = 0, current = 0, visible = 0, shown = 0, eta = 0, last = started, stop = null
  const clock = setInterval(() => {
    const now = performance.now()
    // Hidden time is not the machine's work: it counts for neither the guess nor the limit.
    if (!document.hidden) visible += Math.min(1000, now - last)
    last = now
    const work = done + current * part
    shown = Math.max(shown, work / total)
    fill.style.transform = `scaleX(${shown.toFixed(4)})`
    percent.textContent = Math.floor(shown * 100) + ' %'
    bar.setAttribute('aria-valuenow', String(Math.floor(shown * 100)))
    // How fast this machine has gone so far, leaning on the expected times until there is something to go by.
    const rate = (visible / 1000 + 10) / (work + 10)
    const guess = (total - work) * rate
    eta = eta ? eta + (guess - eta) * .2 : guess
    turn(shown, now)
    card?.progress?.(shown)
    left.textContent = eta < 8 ? 'a few seconds left' : eta < 100 ? `about ${Math.ceil(eta / 5) * 5} seconds left` : `about ${Math.round(eta / 60)} minutes left`
    game.tick?.()
  }, 200)

  const skipped = new Promise(resolve => skip.addEventListener('click', () => {
    log.skipped = true
    stop?.()
    resolve(undefined)
  }, { once: true }))

  for (const load of game.loads) {
    if (log.skipped) break
    current = load.seconds
    part = 0
    const entry = { url: load.url, seconds: 0, ok: false, why: '', missed: [] }
    const began = performance.now()
    const rowOf = id => rows.get(id + '@' + load.url)
    rowOf(load.places[0].id)?.setAttribute('data-state', 'now')
    const frame = Object.assign(document.createElement('iframe'), { src: load.url, title: 'Preparing', tabIndex: -1 })
    frame.dataset.firstStart = ''
    frame.setAttribute('aria-hidden', 'true')
    let hear, limit
    await Promise.race([skipped, new Promise(resolve => {
      stop = () => resolve(undefined)
      const from = visible
      limit = setInterval(() => { if (visible - from > LIMIT) { entry.why = 'over 60 s'; stop() } }, 500)
      hear = event => {
        const message = event.source === frame.contentWindow && event.data?.firstStart
        if (!message) return
        if (message.part !== undefined) part = Math.max(part, message.part)
        if (message.doing) doing.textContent = load.places[0].sub + ' · ' + message.doing
        if (message.at && rowOf(message.at)) {
          rowOf(message.at).setAttribute('data-state', 'now')
          doing.textContent = rowOf(message.at).firstChild.textContent + ' · a look round'
        }
        if (message.did) rowOf(message.did)?.setAttribute('data-state', 'did')
        if (message.missed) entry.missed.push(message.missed), rowOf(message.missed)?.setAttribute('data-state', 'missed')
        if (message.error) entry.why = message.error, stop()
        if (message.done) entry.ok = true, stop()
      }
      addEventListener('message', hear)
      document.body.append(frame)
    })])
    clearInterval(limit)
    removeEventListener('message', hear)
    // Give the card its memory back now, not when the browser gets round to it.
    try {
      const canvas = /** @type {HTMLCanvasElement | null | undefined} */ (frame.contentDocument?.querySelector('canvas#game'))
      canvas?.getContext('webgl2')?.getExtension('WEBGL_lose_context')?.loseContext()
    } catch { /* a page that never became ours */ }
    frame.remove()
    entry.seconds = (performance.now() - began) / 1000
    log.loads.push(entry)
    if (!entry.ok && !log.skipped) {
      console.warn('Not prepared, it will load when played:', load.url, entry.why)
      for (const place of load.places) if (rowOf(place.id)?.dataset.state !== 'did') rowOf(place.id)?.setAttribute('data-state', 'missed')
    }
    done += load.seconds
    current = part = 0
  }
  clearInterval(clock)
  removeEventListener('pointerdown', heard, { capture: true })
  log.seconds = (performance.now() - started) / 1000
  if (!log.skipped) {
    fill.style.transform = 'scaleX(1)'
    percent.textContent = '100 %'
    left.textContent = doing.textContent = ''
  }
  if (measured) console.info('first start', JSON.stringify(log))
  // Stays over the game's own loading screen until that has had a moment to draw.
  setTimeout(() => { root.remove(); style.remove() }, log.skipped ? 0 : 350)
  return log
}
