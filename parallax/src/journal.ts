import { echoes, type Destination, type Story } from './story'

type Entry = { name: string; marker: Destination; note: string; status: string; done: boolean; art: string; action?: string }
type Track = (goal: Destination | null) => void
const at = (label: string, x: number, y: number, z: number): Destination => ({ label, x, y, z })

// Order follows the stable echo IDs used in save files. Keep the recovered
// recording out of the markup until its crystal has actually been collected.
const notes = [
  ['Public Market', 'Check the last stall in the southeast corner of the market.'],
  ['The Archive', 'Search the alcove just east of the south doors.'],
  ['South waterfront', 'Follow the seawall south, past the turn for West Light.'],
  ['Freight lane', 'Walk behind the Archive, along its north wall.'],
  ['Blue Arcade', 'Slip into the small court across the avenue from the Archive.'],
  ['West Light', 'Take the southern pier to the keeper’s platform above the sea.'],
  ['Octant Wheel', 'From the market pier, take the narrow walkway toward the wheel.'],
  ['M/V Morrow', 'Board the ferry and enter the cabin at the north end of the deck.'],
  ['Sky lookout', 'Take the inner ramp on the west side of Sky Garden to the high balcony.'],
  ['Tram station', 'Search the transit office on the east side of Sky Garden.'],
] as const

const iconPaths = {
  track: '<path d="m12 2 10 10-10 10L2 12Z"/><path d="m12 8 4 4-4 4-4-4Z" fill="currentColor"/>',
  close: '<path d="M5 5l14 14M19 5 5 19"/>',
  echo: '<path d="M12 1c1.6 8.1 2.9 9.4 11 11-8.1 1.6-9.4 2.9-11 11C10.4 14.9 9.1 13.6 1 12 9.1 10.4 10.4 9.1 12 1Z" fill="currentColor" stroke="none"/>',
  book: '<path d="M4 4h16v16H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2ZM7 4v16m3-10h7m-7 4h5"/>',
}
const icon = (name: keyof typeof iconPaths) =>
  `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round">${iconPaths[name]}</svg>`

// The etched illustrations share registration marks and a horizon line.
const plates = {
  tide: `<path d="M17 66q11-4 22 0t22 0 22 0m-58 6q11-4 22 0t22 0"/>
    <path d="M31 55c13-11 0-29 17-32m5 0c17 3 4 21 17 32Zm4 0v3H27v-3h48Zm-30 4a6 6 0 0 0 11 0"/>
    <circle cx="50.5" cy="20.5" r="3"/><path d="M27 30q-5 6-4 14m-1-20q-9 9-8 21m59-15q5 6 4 14m1-20q9 9 8 21"/> `,
  vault: `<path d="M17 42q6-17 29-13l20 7q6-7 19-9l-7 13 5 8-13-2-9-5-8 8-1 9-9-5-14-1-12-10Z"/>
    <path d="m17 42 23 3 21-4M29 52l11-7 6-16m-17 4 11 12 3 8m10-4-13-4M24 20h9m-4.5-4v8m28-7h6m-3-3v6M65 60h12m-6-6v12"/>
    <g fill="currentColor"><circle cx="25" cy="39" r="1.1"/><circle cx="40" cy="45" r="1.2"/><circle cx="61" cy="41" r="1.2"/><circle cx="46" cy="29" r="1.2"/></g>`,
  race: `<path d="m12 42 40-22 34 9-20 31-32 4Zm0 0 35 6 39-19M34 64l13-16 19 12M30 26 9 33m15 24L8 62m17 2-10 5"/>
    <path d="M76 14h9m-4.5-4.5v9M78 56h12m-6-6v12M53 66h4"/> `,
}
function plate(art: string) {
  return `<svg aria-hidden="true" class="pj-plate" viewBox="0 0 100 86" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round">
    <g opacity=".29" stroke-width=".8"><circle cx="50" cy="43" r="37"/><circle cx="50" cy="43" r="33" stroke-dasharray="1.5 4"/>
    <path d="M3 43h94M50 1v84M6 9h5M6 9v5M94 72v5h-5"/></g>${art}</svg>`
}

const styles = `
#px-journal{--pale:#fff9e8;--mint:#9ff6dc;--muted:#a8c3c4;--rule:#36535c;--amber:#ffbf75;--mono:"IBM Plex Mono",monospace;
  position:fixed;inset:0;z-index:6;background:linear-gradient(122deg,#061720f7,#0b2430f7);color:var(--pale);
  display:grid;grid-template-rows:auto auto minmax(0,1fr) auto;padding:clamp(15px,3.7vh,50px) clamp(20px,4.5vw,110px) clamp(12px,2.7vh,32px);
  font:500 clamp(14px,1.07vw,17px)/1.38 "Space Grotesk",sans-serif;cursor:default;text-align:left;-webkit-font-smoothing:antialiased}
#px-journal[hidden]{display:none}
#px-journal *{box-sizing:border-box}
#px-journal :is(h1,h2,h3,p,ol){margin:0;padding:0}
#px-journal :is(header,footer,.pj-row,.pj-main,.pj-name,.pj-heading,.pj-title){display:flex;align-items:center;gap:13px}
#px-journal :is(header,footer,.pj-heading,.pj-main){justify-content:space-between}
#px-journal h1{font:600 clamp(28px,4.2vh,50px)/1.1 "Space Grotesk",sans-serif;letter-spacing:-.035em}
#px-journal h2{font-size:1.29em;letter-spacing:-.025em}
#px-journal h3{font-size:1.18em;font-weight:600;letter-spacing:-.01em;line-height:1.25}
#px-journal :is(small,.pj-code,footer,button){font:500 clamp(10px,.81vw,13px)/1.4 var(--mono);letter-spacing:.055em;text-transform:uppercase}
#px-journal :is(small,.pj-code,footer){color:var(--muted)}
#px-journal :is(.pj-title,.pj-found,.pj-chip){color:var(--mint)}
#px-journal .pj-title h1{color:var(--pale)}
#px-journal .pj-title>small{border-left:1px solid var(--rule);padding-left:18px;margin-left:5px}
#px-journal button{display:inline-flex;flex:none;align-items:center;justify-content:center;gap:8px;color:var(--amber);border:1px solid #9b805b;
  background:#ffbf7508;padding:8px 12px;min-height:36px;cursor:pointer;border-radius:3px;white-space:nowrap;transition:background .15s,color .15s}
#px-journal button:hover{background:var(--amber);color:#102530}
#px-journal :is(button,.pj-scroll):focus-visible{outline:2px solid var(--pale);outline-offset:2px}
#px-journal .pj-close{color:var(--pale);background:#122e38;border-color:#52757a}
#px-journal .pj-close:hover{background:#28525c}
#px-journal svg{width:17px;height:17px;flex:none;display:block}
#px-journal .pj-title>svg{width:1.8em;height:1.8em}
#px-journal .pj-main{margin:clamp(16px,2.9vh,38px) 0 0;padding:clamp(13px,2.05vh,29px) clamp(14px,1.7vw,29px);border-left:2px solid var(--amber);
  background:linear-gradient(104deg,#284448b0,#14323d85),repeating-linear-gradient(125deg,#153441 0 1px,transparent 1px 8px)}
#px-journal .pj-main small{color:var(--amber)}
#px-journal .pj-main h2{margin-top:4px;line-height:1.2;font-size:clamp(17px,1.55vw,26px)}
#px-journal .pj-body{min-height:0;display:grid;grid-template-columns:1fr 1.06fr;gap:clamp(22px,3.7vw,70px);padding-top:clamp(17px,3vh,44px)}
#px-journal .pj-section{min-height:0;min-width:0;display:flex;flex-direction:column}
#px-journal .pj-heading{padding:0 0 clamp(9px,1.5vh,16px);border-bottom:1px solid #51727a;flex:none}
#px-journal .pj-scroll{min-height:0;overflow:auto;overscroll-behavior:contain;scrollbar-color:#60838a #18333c;scrollbar-width:thin;padding-right:8px;list-style:none}
#px-journal .pj-entry{display:grid;align-items:center;gap:clamp(12px,1.25vw,22px);grid-template-columns:clamp(64px,7.6vw,130px) minmax(0,1fr);padding:clamp(12px,2vh,26px) 4px}
#px-journal .pj-scroll>:not(:last-child){border-bottom:1px solid var(--rule)}
#px-journal .pj-plate{width:100%;height:auto;color:var(--mint)}
#px-journal .pj-name{flex-wrap:wrap;column-gap:12px;row-gap:3px;justify-content:space-between}
#px-journal :is(.pj-entry,.pj-echo) p{color:#c1d4d3;margin-top:5px;font-size:.96em}
#px-journal .pj-entry button{margin-top:10px;min-height:32px;padding:5px 11px}
#px-journal .pj-echo{display:grid;grid-template-columns:25px minmax(0,1fr) auto;align-items:center;gap:14px;padding:clamp(12px,1.85vh,22px) 5px}
#px-journal .pj-echo .pj-code{text-align:center}
#px-journal .pj-echo h3{font-size:1.04em}
#px-journal .pj-echo.pj-found p{color:#e7ebe3}
#px-journal .pj-echo button{color:var(--mint);border-color:#41666b;background:none}
#px-journal .pj-echo button:hover{color:#0d2730;background:var(--mint)}
#px-journal .pj-pips{display:inline-flex;align-items:center;gap:4px}
#px-journal .pj-pips i{width:5px;height:11px;display:block;background:var(--rule);transform:skew(-18deg)}
#px-journal .pj-pips i.active{background:var(--mint)}
#px-journal footer{border-top:1px solid #51727a;padding-top:clamp(11px,2vh,24px);margin-top:12px}
@media(max-height:750px){#px-journal .pj-entry{padding:11px 4px}#px-journal .pj-entry button{margin-top:7px}#px-journal .pj-main{margin-top:16px;padding-block:12px}}
@media(max-width:980px){#px-journal{padding-inline:22px}#px-journal .pj-body{gap:23px}#px-journal .pj-entry{grid-template-columns:54px 1fr}#px-journal .pj-echo{gap:8px}#px-journal .pj-echo button span{display:none}}
@media(max-width:760px),(max-height:480px){
  #px-journal{display:flex;flex-direction:column;overflow:auto;gap:16px;padding:16px}
  #px-journal :is(header,.pj-main,.pj-body,footer){flex:none}
  #px-journal header{position:sticky;top:-16px;z-index:1;background:#091e29;padding:13px 0;margin-top:-13px}
  #px-journal .pj-main{margin:0;align-items:start;flex-direction:column}
  #px-journal .pj-body{display:flex;flex-direction:column;gap:22px;padding:0}
  #px-journal .pj-scroll{overflow:visible;padding:0}#px-journal .pj-plate{max-width:80px}
  #px-journal .pj-entry{grid-template-columns:clamp(54px,15vw,80px) minmax(0,1fr)}
  #px-journal .pj-title>small,#px-journal footer span:last-child{display:none}
  #px-journal .pj-echo button span{display:inline}
}
@media(max-width:480px){#px-journal .pj-title>svg,#px-journal .pj-pips,#px-journal .pj-echo button span{display:none}#px-journal .pj-entry{grid-template-columns:1fr}#px-journal .pj-plate{display:none}}
`

function localStories(extras: Record<string, number>): Entry[] {
  const tide = Math.min(3, Math.max(0, Math.floor(extras.tide || 0)))
  const vault = Math.min(4, Math.max(0, Math.floor(extras.vault || 0)))
  const race = extras.race || 0
  const bells = [
    at('Tide bell · Plaza', -6.18, 0, 20.4),
    at('Tide bell · Market pier', -40.5, 0, -16.5),
    at('Tide bell · West Light', -92, 3, 18.5),
  ]
  return [
    {
      name: 'Tide Bells', marker: bells[Math.min(tide, 2)], art: plates.tide,
      done: tide === 3, status: tide === 3 ? 'Complete' : `${tide} / 3 bells`,
      note: [
        'Keepers rang three bells to call the sky rays home. Try the bronze bell by the orange tree in Arrival Plaza.',
        'A second bell answers from the entrance to the market pier. Follow the quay north.',
        'Climb to West Light. Ring the last bell, then ring again when its halo flashes gold.',
        'The sky rays have returned. Look northwest over the sea from West Light to see them soar.',
      ][tide],
    },
    {
      name: 'The Midnight Atlas', art: plates.vault, done: vault === 4,
      marker: vault ? at('Atlas · Chart room', 49, 0, 19.5) : at('Atlas · Hidden door', 42, 0, 19.5),
      status: ['Sealed', 'Door open', '1 / 3 lenses', '2 / 3 lenses', 'Complete'][vault],
      note: [
        'A star chart is missing from the Archive. Find Captain Vale’s chart room east of Tide Tower.',
        'Step through the door. Tag the three floating lenses in order, starting with the fewest rings.',
        'One lens is lit. Count the rings around the two dark lenses and tag the smaller number.',
        'One lens remains. Tag it to finish projecting the chart onto the sky.',
        'The chart is whole. A star whale swims above the harbor.',
      ][vault],
    },
    {
      name: 'Sky Courier', art: plates.race, marker: at('Sky Courier · Lantern Run', 69, 8, -38.5),
      status: race > 0 ? `Best  ${(race / 100).toFixed(2)} s` : '65 s course', done: race > 0,
      action: race > 0 ? 'Track rematch' : 'Track start',
      note: race > 0
        ? 'The night mail is flying again. Lanterns float over Sky Garden. Return to the post to improve your time.'
        : 'Find the winged post inside the observatory’s south entrance. Carry the night mail through 13 glowing arches to relight the garden.',
    },
  ]
}

export class Journal {
  private readonly root = document.createElement('section')
  private readonly close: () => void
  private signature = ''
  private track?: Track

  constructor(onClose: () => void) {
    this.close = onClose
    this.root.id = 'px-journal'
    this.root.hidden = true
    this.root.setAttribute('role', 'dialog')
    this.root.setAttribute('aria-modal', 'true')
    this.root.setAttribute('aria-labelledby', 'pj-title')
    this.root.addEventListener('keydown', event => {
      if (event.key !== 'Tab') return
      const focusable = this.root.querySelectorAll<HTMLElement>('button,[tabindex="0"]')
      if (event.shiftKey && document.activeElement === focusable[0]) {
        focusable[focusable.length - 1].focus()
        event.preventDefault()
      } else if (!event.shiftKey && document.activeElement === focusable[focusable.length - 1]) {
        focusable[0].focus()
        event.preventDefault()
      }
    })
    document.body.append(this.root)
  }

  show(story: Story, extras: Record<string, number>, onTrack: Track) {
    this.track = onTrack
    const id = [story.stage, story.objective, ...story.found, '/', extras.tide, extras.vault, extras.race].join(':')
    if (!this.root.hidden && id === this.signature) return
    this.signature = id
    const quests = localStories(extras)
    const count = story.found.size
    const main = story.complete ? 'Clear waypoint' : 'Track main'
    const trackButton = (label: string, key: string, title: string) =>
      `<button type="button" data-goal="${key}" aria-label="${title}">${icon('track')}<span>${label}</span></button>`

    this.root.innerHTML = `
      <style>${styles}</style>
      <header>
        <div class="pj-title">${icon('book')}<h1 id="pj-title">Field journal</h1><small>Port Meridian</small></div>
        <button type="button" class="pj-close" aria-label="Close journal">Close ${icon('close')}</button>
      </header>
      <section class="pj-main">
        <div><small>${story.complete ? 'Assignment complete' : 'Assignment'} &nbsp; / &nbsp; ${story.scene.chapter}</small>
        <h2>${story.objective}</h2></div>
        ${trackButton(main, 'main', main)}
      </section>
      <div class="pj-body">
        <section class="pj-section" aria-labelledby="pj-stories">
          <div class="pj-heading"><h2 id="pj-stories">Local stories</h2><small>${quests.filter(q => q.done).length} / 3 complete</small></div>
          <ol class="pj-scroll" tabindex="0" aria-labelledby="pj-stories">
            ${quests.map((q, i) => `
              <li class="pj-entry">
                ${plate(q.art)}
                <div>
                  <div class="pj-name"><h3>${q.name}</h3><small class="${q.done ? 'pj-chip' : ''}">${q.status}</small></div>
                  <p>${q.note}</p>
                  ${q.done && !q.action ? '' : trackButton(q.action || 'Track', 'quest-' + i, 'Track ' + q.name)}
                </div>
              </li>`).join('')}
          </ol>
        </section>
        <section class="pj-section" aria-labelledby="pj-echoes">
          <div class="pj-heading">
            <h2 id="pj-echoes">Echoes</h2>
            <div class="pj-row"><span class="pj-pips" aria-hidden="true">${echoes.map((_, i) =>
              `<i class="${story.found.has(i) ? 'active' : ''}"></i>`).join('')}</span>
            <small>${count} / ${echoes.length} found</small></div>
          </div>
          <ol class="pj-scroll" tabindex="0" aria-labelledby="pj-echoes">
            ${echoes.map(([p, text], i) => {
              const found = story.found.has(i)
              const [location, hint] = notes[i]
              return `<li class="pj-echo${found ? ' pj-found' : ''}">
                <div class="pj-code">${String(i + 1).padStart(2, '0')}</div>
                <div>
                  <div class="pj-name"><h3>${found ? p.label : location}</h3>${found ? `<small>${location}</small>` : ''}</div>
                  <p>${found ? text : hint}</p>
                </div>
                ${found ? icon('echo') : trackButton('Track', 'echo-' + i, 'Track echo at ' + location)}
              </li>`
            }).join('')}
          </ol>
        </section>
      </div>
      <footer><span>Walk up to a crystal to collect its echo.</span><span>J &nbsp;/&nbsp; Esc &nbsp; Return</span></footer>
    `
    const close = this.root.querySelector<HTMLButtonElement>('.pj-close')!
    close.addEventListener('click', this.close)
    for (const button of this.root.querySelectorAll<HTMLButtonElement>('[data-goal]')) {
      const [kind, raw] = button.dataset.goal!.split('-')
      const index = Number(raw)
      const point = kind === 'main' ? null : kind === 'quest' ? quests[index].marker : echoes[index][0]
      button.addEventListener('click', () => this.track?.(point))
    }
    this.root.hidden = false
    this.root.scrollTop = 0
    close.focus({ preventScroll: true })
  }

  hide() {
    this.root.hidden = true
    this.track = undefined
  }
}
