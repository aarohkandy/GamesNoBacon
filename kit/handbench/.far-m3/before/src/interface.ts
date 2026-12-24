import type { UIActions, UIState } from './ui-types'
import './style.css'

const icons = {
  camera: '<rect x="2" y="5" width="14" height="14" rx="3"/><path d="m16 10 6-4v12l-6-4z"/><circle cx="9" cy="12" r="3"/>',
  keyboard: '<rect x="1.5" y="5" width="21" height="14" rx="2.5"/><path d="M5 9h.5m3 0H9m3 0h.5m3 0h.5m3 0h.2M5 12h.5m3 0H9m3 0h.5m3 0h.5m3 0h.2M8.5 15h7"/>',
  arrow: '<path d="M4 12h16m-6-6 6 6-6 6"/>',
  close: '<path d="m6 6 12 12M18 6 6 18"/>',
  sliders: '<path d="M3 6h6m4 0h8M3 12h11m4 0h3M3 18h3m4 0h11"/><circle cx="11" cy="6" r="2"/><circle cx="16" cy="12" r="2"/><circle cx="8" cy="18" r="2"/>',
  controls: '<path d="M12 7q-4-4-10-2v13q6-2 10 2 4-4 10-2V5q-6-2-10 2zm0 0v13"/>',
  resume: '<path d="M7 4v16l13-8z"/>',
  lock: '<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 1 1 8 0v3m-4 4v3"/>',
  target: '<path d="M9 4H4v5m11-5h5v5M9 20H4v-5m11 5h5v-5"/><circle cx="12" cy="12" r="3"/>',
  mark: '<path d="M4 12 12 4l8 8-8 8z"/><path d="m8 12 4-4 4 4-4 4z" fill="currentColor"/>',
} as const

function icon(name: keyof typeof icons) {
  return `<svg class="px-icon" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round">${icons[name]}</svg>`
}

// Original cut-letter title, kept as paths so the lockup scales as a single mark.
const letterA = '<path d="M0 64 29 0h13l29 64H58L35.5 13 13 64ZM25 50l4.5-10H54l4 10Z"/>'
const letterL = '<path d="M0 0h12v53h43l-5 11H0Z"/>'
const wordmark = `<svg class="px-wordmark" viewBox="0 0 559 64" fill="currentColor" aria-hidden="true">
  <path fill-rule="evenodd" d="M0 64V0h42q19 0 19 18v7q0 18-19 18H12v21ZM12 11v21h29q8 0 8-8v-5q0-8-8-8Z"/>
  <g transform="translate(59)">${letterA}</g>
  <path transform="translate(139)" fill-rule="evenodd" d="M0 64V0h43q19 0 19 18v5q0 16-16 18l19 23H50L32 42H12v22ZM12 11v20h30q8 0 8-8v-4q0-8-8-8Z"/>
  <g transform="translate(210)">${letterA}</g>
  <g transform="translate(290)">${letterL}</g>
  <g transform="translate(354)">${letterL}</g>
  <g transform="translate(411)">${letterA}</g>
  <path transform="translate(486)" d="M0 0h16l20 23L56 0h16L44 32l28 32H56L36 41 16 64H0l28-32Z"/>
</svg>`

const insignia = `<svg class="px-sigil" aria-hidden="true" viewBox="0 0 44 44" fill="none" stroke="currentColor">
  <circle cx="22" cy="22" r="15.5" stroke-width="1.7"/>
  <ellipse cx="22" cy="22" rx="23" ry="6.5" transform="rotate(-31 22 22)" stroke-width="1.7"/>
  <path d="M12.5 33 23 11h3L16 33Zm7 0 10.5-22h3L23 33Z" fill="currentColor" stroke="none"/>
  <circle cx="34" cy="10" r="2.4" fill="currentColor"/>
</svg>`

type Icon = keyof typeof icons
type Panel = 'controls' | 'settings' | 'restart' | null
type Mode = UIState['mode']

function action(id: string, label: string, symbol: Icon, style = 'text') {
  return `<button type="button" class="px-btn ${style}" data-do="${id}">${icon(symbol)}<span>${label}</span>${style === 'primary' || style === 'secondary' ? icon('arrow') : ''}</button>`
}

const cameraButton = action('camera', 'Start with camera', 'camera', 'primary')
const keyboardButton = action('keyboard', 'Play with keyboard', 'keyboard', 'secondary')
const privacy = `<p class="px-privacy">${icon('lock')}Camera images stay on this device. Nothing is recorded.</p>`
const utilities = `<nav class="px-tools" aria-label="Game options">${action('controls', 'Controls', 'controls')}${action('settings', 'Settings', 'sliders')}</nav>`
const saveNotice = '<p id="px-save-error" role="status"></p>'
const torsoSwitch = '<button class="px-switch" aria-label="Torso navigation" data-do="torso" id="px-torso"></button>'
const torsoRow = `<div class="px-torso-row"><span><kbd>T</kbd> Torso navigation</span>${torsoSwitch}</div>`

function title(hasSave: boolean) {
  return `<section class="px-menu px-home">
  <div class="px-intro">
    <div class="px-place">${insignia}Port Meridian</div>
    <h1 aria-label="Parallax">${wordmark}</h1>
    <p class="px-hook">A lost signal is calling from beneath the tide.</p>
    <div class="px-stack">${hasSave ?
      action('camera', 'Resume with camera', 'camera', 'primary') + action('keyboard', 'Resume with keyboard', 'keyboard', 'secondary') :
      cameraButton + keyboardButton}</div>
    ${utilities}
    ${hasSave ? action('replay', 'Start over', 'target') : ''}
    <a href="/" class="px-btn text px-tactical">${icon('arrow')}<span>Return to Tactical 5v5</span></a>
    ${saveNotice}
  </div>
  ${privacy}
</section>`
}

function pause(mode: Mode) {
  return `<section class="px-menu"><div class="px-intro">
    <div class="px-place">${insignia}<span id="px-district"></span></div>
    <h2>Paused</h2>
    <p class="px-hook" id="px-objective"></p>
    <div class="px-stack">${action('resume', 'Resume', 'resume', 'primary')}
    ${action('chart', 'Open chart', 'mark', 'secondary')}
    ${mode === 'camera' ? action('recalibrate', 'Recalibrate', 'target', 'secondary') + keyboardButton : action('camera', 'Switch to camera', 'camera', 'secondary')}</div>
    ${torsoRow}
    ${utilities}
    ${action('title', 'Return to title', 'close')}
    ${saveNotice}
  </div></section>`
}

const bindingSets: Record<Mode, [string, string][]> = {
  keyboard: [
    ['Move', 'W A S D'],
    ['Look around', 'Mouse or arrow keys'],
    ['Sprint', 'Hold Shift'],
    ['Jump', 'Space'],
    ['Tag a drone', 'Click or press F'],
    ['Interact', 'E'],
    ['Choose a response', 'Number keys or click'],
  ],
  camera: [
    ['Walk', 'Raise your left hand to shoulder height or march in place.'],
    ['Run / stop', 'Lift it above your eyes to run. Lower it to stop.'],
    ['Move sideways', 'Lean left or right.'],
    ['Aim / turn', 'Move your right hand. Reach toward an edge to turn.'],
    ['Tag a drone', 'Open your right hand, then pinch thumb and index finger.'],
    ['Interact', 'Touch your right shoulder with your left hand.'],
    ['Choose a response', 'Left hand to right shoulder for the first choice. Pinch for the second.'],
  ],
}

const torsoBindings: [string, string][] = [
  ['Walk / run', 'Lean toward the camera. Lean farther in to run.'],
  ['Stop / reverse', 'Return to center to stop. Lean back to reverse.'],
  ['Turn', 'Shift your shoulders left or right.'],
  ['Jump', 'Dip, then straighten.'],
  ['Aim / tag', 'Move your right hand to aim. Pinch thumb and index finger to tag.'],
  ['Interact', 'Touch your right shoulder with your left hand.'],
  ['Choose a response', 'Left hand to right shoulder for the first choice. Pinch for the second.'],
]

function bindings(mode: Mode, torso: boolean) {
  const entries = mode === 'camera' && torso ? torsoBindings : bindingSets[mode]
  return `<dl class="px-bindings">${entries.map(([name, value]) => `<div><dt>${name}</dt><dd>${value}</dd></div>`).join('')}</dl>
    <div class="px-shortcuts">
      <span><kbd>Esc</kbd> Pause</span><span><kbd>M</kbd> Chart</span><span><kbd>J</kbd> Journal</span>
      ${mode === 'camera' ? '<span><kbd>C</kbd> Recalibrate</span><span><kbd>V</kbd> Mirror</span>' : ''}
    </div>`
}

function panel(kind: NonNullable<Panel>, mode: Mode, s: UIState) {
  if (kind === 'restart') {
    return `<section class="px-overlay"><div class="px-sheet px-reset" role="alertdialog" aria-modal="true" aria-labelledby="px-heading" aria-describedby="px-reset-text">
      <h2 id="px-heading">Start over?</h2>
      <p id="px-reset-text">A new game replaces your story progress and collected echoes.${s.screen === 'title' ? ' You’ll start with the keyboard.' : ''}</p>
      <div class="px-stack">${action('back', 'Keep progress', 'resume', 'primary')}
      ${action('confirm-replay', 'Start over', 'target', 'secondary')}</div>
    </div></section>`
  }
  const controls = kind === 'controls'
  return `<section class="px-overlay"><div class="px-sheet" role="dialog" aria-modal="true" aria-labelledby="px-heading">
    <div class="px-topline"><h2 id="px-heading">${controls ? 'Controls' : 'Settings'}</h2>${action('back', 'Back', 'close')}</div>
    ${controls ? `<div class="px-toggle">
      <button data-do="camera-guide" aria-pressed="${mode === 'camera'}">${icon('camera')}Camera</button>
      <button data-do="keyboard-guide" aria-pressed="${mode === 'keyboard'}">${icon('keyboard')}Keyboard</button>
    </div>${mode === 'camera' ? torsoRow : ''}${bindings(mode, s.torso)}
    <p class="px-note">${mode === 'camera' ? (s.torso ? 'Sit or stand naturally with your shoulders in view. After calibration, you can navigate with your arms at rest.' : 'Face the camera with relaxed arms and your head and shoulders in view. Hold still for one second. Movement stops if tracking is lost.') : 'Click the game to capture the mouse. You can also play entirely with the keyboard.'}</p>` :
    `<div class="px-option"><div><h3>Graphics</h3><p>Lower the detail level for smoother motion.</p></div>
      <div class="px-toggle">${(['low', 'medium', 'high'] as const).map(level => `<button data-do="${level}" id="px-${level}">${level}</button>`).join('')}</div>
    </div>
    <div class="px-option"><div><h3>Sound</h3><p>Game audio and feedback.</p></div><button class="px-switch" aria-label="Sound" data-do="sound" id="px-sound"></button></div>
    <div class="px-option"><div><h3>Torso navigation</h3><p>Use your upper body to move in camera mode. Press T to switch.</p></div>${torsoSwitch}</div>
    <div class="px-option"><div><h3>Camera mirror</h3><p>Show a mirrored preview while you play.</p></div><button class="px-switch" aria-label="Camera mirror" data-do="mirror" id="px-mirror"></button></div>${privacy}`}
  </div></section>`
}

function connection(failed: boolean) {
  return `<section class="px-menu"><div class="px-intro">
    <div class="px-place">${icon('camera')}Camera setup</div>
    <h2>${failed ? 'Camera unavailable' : 'Connecting'}</h2>
    ${failed ? '<p id="px-error" class="px-hook" role="alert"></p>' : '<p class="px-hook" role="status">Allow camera access when prompted. Then face the camera with your head and shoulders in view.</p><div class="px-loading"></div>'}
    <div class="px-stack">${failed ? action('retry', 'Try again', 'camera', 'primary') : ''}${keyboardButton}</div>
    ${action('title', 'Back to title', 'close')}${privacy}
  </div></section>`
}

function calibration(torso: boolean) {
  return `<section class="px-menu px-calibrate"><div class="px-intro">
  <div class="px-place">${icon('target')}Camera setup</div>
  <h2>Find your center</h2>
  <p class="px-hook">Face the camera. Keep your head and shoulders in view, relax your arms and hold still for one second.</p>
  <div class="px-meter"><span id="px-progress"></span></div>
  <p id="px-setup-hint" role="status"></p>
  <div class="px-instructions">${torso ?
    '<b>Torso</b><span>Lean in to walk. Center to stop.</span><b>Shoulders</b><span>Shift left or right to turn.</span>' :
    '<b>Left hand</b><span>Raise to walk. Lower to stop.</span><b>Right hand</b><span>Aim and pinch to tag.</span>'}</div>
  <div class="px-tools">${action('keyboard', 'Use keyboard', 'keyboard')}${action('title', 'Cancel', 'close')}</div>
</div></section>`
}

const sight = `<svg class="px-reticle" viewBox="0 0 48 48" fill="none" stroke="currentColor">
  <circle cx="24" cy="24" r="2.6" fill="currentColor" stroke="none"/>
  <path d="M13 24h5m12 0h5M24 13v5m0 12v5" stroke-width="1.5"/>
  <circle class="px-scope" cx="24" cy="24" r="14" stroke-width="1.5" stroke-dasharray="13 9" transform="rotate(-27 24 24)"/>
  <path class="px-hit" d="m8 8 8 8m16 16 8 8M8 40l8-8m16-16 8-8" stroke-width="3"/>
</svg>`

function play(mode: Mode, torso: boolean) {
  const cam = mode === 'camera'
  return `<section class="px-hud">
    <div class="px-mission">
      <div class="px-kicker">${icon('mark')}<span id="px-chapter"></span></div>
      <div id="px-objective"></div>
      <div class="px-zone" id="px-district"></div>
      <div id="px-challenge"></div>
    </div>
    <div class="px-stats"><div class="px-vital"><span>Shield</span><span class="px-meter"><span id="px-shield"></span></span></div>
      <div class="px-counts"><span id="px-echoes"></span><span id="px-tags"></span></div>
    </div>
    <div id="px-aim">${sight}</div>
    <div id="px-nav"><div class="px-beacon">${icon('mark')}</div><div class="px-bearing">▲</div><div class="px-waypoint"><span id="px-destination"></span><b id="px-distance"></b></div></div>
    <div class="px-cues">
      <div id="px-toast" role="status"></div>
      <div id="px-prompt"><kbd>${cam ? 'Left hand to right shoulder' : 'E'}</kbd><span id="px-prompt-label"></span></div>
      <span id="px-mouse">Click to look around, or use the arrow keys</span>
    </div>
    <div class="px-keybar"><span class="px-journal-key"><kbd>J</kbd> Journal</span><span><kbd>M</kbd> Chart</span><span><kbd>Esc</kbd> Pause</span></div>
    <div class="px-tips" id="px-tips">${cam && torso ?
      '<span>Lean in to walk, back to reverse</span><span>Shift shoulders to turn, dip and rise to jump</span><span>Right hand aims, pinch to tag</span>' : cam ?
      '<span>Raise left hand to walk, lower to stop</span><span>Right hand aims, pinch to tag</span><span>Lean to strafe, reach to the edge to turn</span>' :
      '<span>WASD move · Shift sprint · Space jump</span><span>E interact · Click or F to tag</span>'}</div>
    ${cam ? `<div id="px-tracking" class="${torso ? 'px-body' : ''}"><span class="px-dot"></span><span id="px-track-hint"></span><span><kbd>T</kbd> ${torso ? 'Torso on' : 'Torso'}</span><span><kbd>V</kbd> Mirror</span></div>
    <div id="px-recover" role="status">
      <h3 id="px-recover-label"></h3><p id="px-recover-hint"></p>
      <div class="px-tools">${action('recalibrate', 'Recalibrate (C)', 'target')}${action('keyboard', 'Use keyboard', 'keyboard')}</div>
    </div>` : ''}
  </section>`
}

const dialogue = `<section class="px-conversation"><div class="px-speech" role="dialog" aria-labelledby="px-speaker">
  <div class="px-kicker">${icon('mark')}<span id="px-speaker"></span></div>
  <p id="px-line"></p><div id="px-choices"></div><p id="px-choice-hint" class="px-note"></p>
</div></section>`

const finish = `<section class="px-menu"><div class="px-intro">
  <div class="px-place">${insignia}Port Meridian</div>
  <h2>Signal restored</h2>
  <p class="px-hook" id="px-ending"></p>
  <div class="px-results"><span id="px-echoes"></span><span id="px-tags"></span></div>
  <div class="px-stack">${action('resume', 'Keep exploring', 'resume', 'primary')}${action('replay', 'Play again', 'target', 'secondary')}</div>
  ${action('title', 'Return to title', 'close')}
  ${saveNotice}
</div></section>`

const lens = `<div id="px-lens" aria-hidden="true">
  <video autoplay muted playsinline></video>
  <svg viewBox="0 0 320 210" fill="none">
    <path d="M13 35V13h22m250 0h22v22m0 140v22h-22M35 197H13v-22" stroke="currentColor" stroke-width="2"/>
    <path d="M71 196v-11c0-55 58-34 67-60 0-8-16-18-16-48a38 43 0 0176 0c0 30-16 40-16 48 9 26 67 5 67 60v11" stroke="white" stroke-width="1.5" stroke-dasharray="5 5" opacity=".8"/>
  </svg>
</div>`

function switchState(el: HTMLElement, active: boolean) {
  const value = String(active)
  if (el.getAttribute('aria-pressed') === value) return
  el.setAttribute('aria-pressed', value)
  if (el.classList.contains('px-switch')) el.textContent = active ? 'On' : 'Off'
}

function content(s: UIState) {
  switch (s.screen) {
    case 'title': return title(s.hasSave)
    case 'pause': return pause(s.mode)
    case 'starting': return connection(false)
    case 'error': return connection(true)
    case 'calibration': return calibration(s.torso)
    case 'play': return play(s.mode, s.torso)
    case 'dialogue': return dialogue
    case 'finish': return finish
    case 'journal':
    case 'chart': return ''
  }
}

function position(el: HTMLElement, x: number, y: number) {
  el.style.left = (x * 100).toFixed(2) + '%'
  el.style.top = (y * 100).toFixed(2) + '%'
}

/**
 * Only replace the menu tree on a screen transition. The camera video lives
 * outside that tree so playback survives pausing and opening the chart.
 */
export class GameUI {
  readonly video: HTMLVideoElement
  private readonly root = document.createElement('div')
  private readonly screen = document.createElement('div')
  private readonly preview: HTMLElement
  private readonly nodes = new Map<string, HTMLElement>()
  private state?: UIState
  private screenKey = ''
  private activePanel: Panel = null
  private guideMode: Mode = 'camera'
  private choicesKey = ''
  private guidePlayedFor?: Mode | 'torso'

  constructor(private readonly actions: UIActions) {
    this.root.id = 'px-ui'
    this.root.innerHTML = lens
    this.preview = this.root.querySelector('#px-lens')!
    this.video = this.preview.querySelector('video')!
    this.root.append(this.screen)
    this.root.addEventListener('click', event => {
      const trigger = event.target instanceof Element ? event.target.closest<HTMLElement>('[data-do]') : null
      if (trigger?.dataset.do) {
        event.stopPropagation()
        this.activate(trigger.dataset.do)
      }
    })
    window.addEventListener('keydown', event => {
      if (!this.activePanel || event.key !== 'Escape') return
      event.preventDefault()
      event.stopImmediatePropagation()
      this.activate('back')
    }, true)
    document.body.append(this.root)
  }

  private activate(id: string) {
    const s = this.state
    if (!s) return
    const a = this.actions
    switch (id) {
      case 'camera':
      case 'keyboard': return a.start(id)
      case 'resume': return a.resume()
      case 'title': return a.title()
      case 'retry': return a.retry()
      case 'replay': this.activePanel = 'restart'; break
      case 'confirm-replay':
        if (this.activePanel !== 'restart') return
        this.activePanel = null
        return a.replay()
      case 'torso': return a.toggleTorso()
      case 'recalibrate': return a.recalibrate()
      case 'mirror': return a.toggleMirror()
      case 'sound': return a.toggleSound()
      case 'chart': return a.chart()
      case 'low':
      case 'medium':
      case 'high': return a.setGraphics(id)
      case 'controls':
      case 'settings':
        this.activePanel = id
        this.guideMode = s.screen === 'title' ? 'camera' : s.mode
        break
      case 'back': this.activePanel = null; break
      case 'camera-guide': this.guideMode = 'camera'; break
      case 'keyboard-guide': this.guideMode = 'keyboard'; break
      default:
        if (id.startsWith('choice-')) a.choose(Number(id.slice(7)))
        return
    }
    this.render(s)
  }

  private node(id: string): HTMLElement {
    let el = this.nodes.get(id)
    if (!el) {
      el = this.screen.querySelector<HTMLElement>('#px-' + id) ?? undefined
      if (!el) throw new Error('Missing interface element px-' + id)
      this.nodes.set(id, el)
    }
    return el
  }

  private text(id: string, value: string) {
    const node = this.node(id)
    if (node.textContent !== value) node.textContent = value
  }

  render(s: UIState): void {
    if (this.root.dataset.screen !== s.screen) this.activePanel = null
    this.state = s
    const key = [s.screen, s.mode, this.activePanel, this.guideMode, s.screen === 'title' && s.hasSave, s.torso].join('/')
    if (key !== this.screenKey) {
      this.screenKey = key
      this.root.dataset.screen = s.screen
      this.root.dataset.mode = s.mode
      this.root.classList.remove('px-lost')
      this.nodes.clear()
      this.choicesKey = ''
      this.screen.innerHTML = this.activePanel ? panel(this.activePanel, this.guideMode, s) : content(s)
      if (s.screen === 'title') this.guidePlayedFor = undefined
      if (s.screen === 'play') {
        const guide = s.mode === 'camera' && s.torso ? 'torso' : s.mode
        this.node('tips').hidden = this.guidePlayedFor === guide
        this.guidePlayedFor = guide
      }
    }
    const visible = s.mode === 'camera' && (s.screen === 'calibration' || (s.screen === 'play' && s.mirror))
    this.preview.classList.toggle('px-visible', visible)
    if (this.activePanel === 'settings' || (this.activePanel === 'controls' && this.guideMode === 'camera') ||
        (!this.activePanel && s.screen === 'pause')) switchState(this.node('torso'), s.torso)
    if (this.activePanel === 'settings') {
      for (const level of ['low', 'medium', 'high']) switchState(this.node(level), s.graphics === level)
      switchState(this.node('sound'), !s.muted)
      switchState(this.node('mirror'), s.mirror)
    }
    if (this.activePanel) return

    if (s.screen === 'title' || s.screen === 'pause' || s.screen === 'finish') this.text('save-error', s.saveError)
    if (s.screen === 'error') this.text('error', s.error)
    if (s.screen === 'calibration') {
      this.node('progress').style.transform = `scaleX(${s.tracking?.progress ?? 0})`
      this.text('setup-hint', s.tracking?.hint || 'Looking for a player in the center…')
    }
    if (s.screen === 'play' || s.screen === 'pause') {
      this.text('district', s.district)
      this.text('objective', s.objective)
    }
    if (s.screen === 'play' || s.screen === 'finish') {
      this.text('echoes', `${s.secrets}/${s.totalSecrets} echoes`)
      this.text('tags', `${s.tagged} tagged`)
    }
    if (s.screen === 'finish') this.text('ending', s.ending)
    if (s.screen === 'dialogue' && s.dialogue) {
      const { speaker, text, choices } = s.dialogue
      this.text('speaker', speaker)
      this.text('line', text)
      this.node('choice-hint').hidden = s.mode !== 'camera'
      if (s.mode === 'camera') {
        this.text('choice-hint', 'Touch left hand to right shoulder for the first choice.' +
          (choices.length > 1 ? ' Pinch for the second.' : ''))
      }
      const current = choices.join('\n')
      if (current !== this.choicesKey) {
        this.choicesKey = current
        this.node('choices').replaceChildren(...choices.map((choice, index) => {
          const button = document.createElement('button')
          button.dataset.do = 'choice-' + index
          const number = document.createElement('kbd')
          number.textContent = String(index + 1)
          button.append(number, choice)
          return button
        }))
      }
    }
    if (s.screen === 'play') this.updateHUD(s)
  }

  private updateHUD(s: UIState) {
    this.text('chapter', s.chapter)
    this.text('challenge', s.challenge)
    const shield = this.node('shield')
    shield.style.transform = `scaleX(${s.shield.toFixed(3)})`
    shield.classList.toggle('px-low', s.shield < 0.3)
    const aim = this.node('aim')
    aim.classList.toggle('px-target', s.target)
    aim.classList.toggle('px-contact', s.hit)
    position(aim, s.aimX, s.aimY)
    const marker = this.node('nav')
    marker.hidden = !s.marker
    if (s.marker) {
      const { x, y, distance, label, offscreen } = s.marker
      position(marker, x, y)
      marker.classList.toggle('px-out', offscreen)
      // Keep objective text and direction diamonds clear of the live reticle.
      const dx = Math.abs(x - s.aimX) * window.innerWidth
      const dy = (y - s.aimY) * window.innerHeight
      const close = !offscreen && dx < 28 && Math.abs(dy) < 28
      marker.classList.toggle('px-close', close)
      marker.classList.toggle('px-up', y > 0.85 || (y > 0.14 && dx < 140 && dy <= 0 && dy > -82))
      marker.classList.toggle('px-left', x < 0.15)
      marker.classList.toggle('px-right', x > 0.85)
      if (offscreen) {
        const direction = Math.atan2(x - 0.5, 0.5 - y)
        marker.style.setProperty('--bearing', direction.toFixed(2) + 'rad')
      }
      this.text('destination', label)
      this.text('distance', Math.round(distance) + ' m')
    }
    this.text('prompt-label', s.prompt)
    this.node('prompt').hidden = !s.prompt
    this.text('toast', s.toast || s.saveError)
    this.node('mouse').hidden = !s.mouseHint || !!s.prompt || !!s.toast || s.mode !== 'keyboard'
    if (s.mode === 'camera') {
      const t = s.tracking
      const lost = !t || t.status !== 'locked'
      this.node('recover').hidden = !lost
      this.root.classList.toggle('px-lost', lost)
      this.node('tracking').classList.toggle('px-warning', lost)
      this.text('track-hint', lost ? 'Movement paused' : t.hint || (s.torso ? 'Lean in to move' : 'Tracking'))
      if (lost) {
        this.text('recover-label', t?.status === 'ambiguous' ? 'Multiple players in view' : 'Tracking paused')
        this.text('recover-hint', t?.hint || 'Face the camera and return to the center to resume.')
      }
    }
  }
}
