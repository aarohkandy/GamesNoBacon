// Run with node tests/interface.browser.mjs. No camera, server or WebGL required.
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'
import { chromium } from 'playwright'
import ts from 'typescript'

async function loadInterface(page) {
  const read = path => readFile(new URL('../' + path, import.meta.url))
  const raw = (await read('src/interface.ts')).toString().replace("import './style.css'", '')
  const source = ts.transpileModule(raw, {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2023 },
  }).outputText
  let css = (await read('src/style.css')).toString()
  for (const file of ['ibm-plex-mono-medium.woff2', 'space-grotesk-latin.woff2']) {
    const bytes = await read('public/fonts/' + file)
    css = css.replace('/fonts/' + file, 'data:font/woff2;base64,' + bytes.toString('base64'))
  }
  await page.setContent(`<!doctype html><style>
    body { margin:0; background: linear-gradient(160deg, #296079 5%, #ffa676 49%, #326575 63%, #16324b); }
    #view { width:100vw; height:100vh; }
    ${css}
    #px-ui * { animation:none !important; transition:none !important; }
    </style><div id="view"></div>`)
  await page.evaluate(async source => {
    const module = URL.createObjectURL(new Blob([source], { type: 'text/javascript' }))
    const { GameUI } = await import(module)
    URL.revokeObjectURL(module)
    const events = []
    const ui = new GameUI(new Proxy({}, {
      get: (_, name) => (...args) => events.push([name, ...args]),
    }))
    const base = {
      screen: 'title', mode: 'keyboard', muted: true, mirror: true,
      hasSave: false, torso: false, saveError: '', challenge: '',
      graphics: 'medium', error: 'Camera access was denied.', tracking: null,
      district: 'Port Meridian', chapter: 'Signal lost', objective: 'Meet the pilot on the promenade',
      marker: null, aimX: .5, aimY: .5, hit: false, target: false, prompt: '',
      toast: '', dialogue: null, shield: .75, secrets: 2, totalSecrets: 12, tagged: 3,
      ending: 'Your signal reached the harbor.', mouseHint: false,
    }
    window.fixture = { events, ui, show: state => ui.render({ ...base, ...state }) }
    window.fixture.show({})
    await document.fonts.ready
  }, source)
}

// Accept an existing tab so a suite can share one browser process.
export async function checkInterface(page) {
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  await page.setViewportSize({ width: 1280, height: 720 })
  await loadInterface(page)
  const click = action => page.locator(`[data-do="${action}"]`).click()
  const show = (screen, values = {}) => page.evaluate(state => window.fixture.show(state), { screen, ...values })
  const visible = id => page.locator('#px-' + id).isVisible()
  const label = id => page.locator('#px-' + id).textContent()
  const actions = () => page.evaluate(() => window.fixture.events.splice(0))
  const fits = () => page.evaluate(() => Array.from(document.querySelectorAll('#px-ui button')).every(button => {
    const bounds = button.getBoundingClientRect()
    return bounds.width === 0 || (bounds.left >= 0 && bounds.right <= innerWidth && bounds.top >= 0 && bounds.bottom <= innerHeight)
  }))
  assert.ok(await fits(), 'all title buttons must be visible')
  assert.equal(await page.evaluate(() => window.fixture.ui.video.srcObject), null)
  await click('controls')
  assert.match(await page.locator('.px-bindings').textContent(), /pinch/i)
  await click('torso')
  assert.deepEqual(await actions(), [['toggleTorso']])
  await show('title', { torso: true })
  assert.match(await page.locator('.px-bindings').textContent(), /Lean toward/)
  assert.equal(await page.locator('#px-torso').getAttribute('aria-pressed'), 'true')
  await click('keyboard-guide')
  assert.match(await page.locator('.px-bindings').textContent(), /W A S D/)
  await page.keyboard.press('Escape')
  await click('settings')
  assert.equal(await page.locator('#px-medium').getAttribute('aria-pressed'), 'true')
  await click('torso')
  assert.deepEqual(await actions(), [['toggleTorso']])
  await click('low')
  assert.equal(await page.locator('#px-sound').getAttribute('aria-pressed'), 'false')
  await click('sound')
  await click('mirror')
  await click('back')
  await click('camera')
  assert.deepEqual(await actions(), [['setGraphics', 'low'], ['toggleSound'], ['toggleMirror'], ['start', 'camera']])

  await show('title', { hasSave: true, saveError: 'Local storage is full' })
  assert.equal(await label('save-error'), 'Local storage is full')
  assert.match(await page.locator('[data-do=camera]').textContent(), /Resume/)
  assert.match(await page.locator('[data-do=keyboard]').textContent(), /Resume/)
  await click('camera')
  await click('keyboard')
  await click('replay')
  assert.deepEqual(await actions(), [['start', 'camera'], ['start', 'keyboard']])
  await page.keyboard.press('Escape')
  assert.equal(await page.locator('[role=alertdialog]').count(), 0)
  await click('replay')
  await click('back')
  assert.deepEqual(await actions(), [], 'cancel must preserve the save')
  await click('replay')
  await click('confirm-replay')
  assert.deepEqual(await actions(), [['replay']])
  await show('starting', { mode: 'camera' })
  await click('keyboard')
  await show('error')
  assert.match(await label('error'), /denied/)
  await click('retry')
  assert.deepEqual(await actions(), [['start', 'keyboard'], ['retry']])
  const tracking = { status: 'calibrating', progress: .5, hint: 'Hold still' }
  await show('calibration', { mode: 'camera', tracking })
  assert.equal(await label('setup-hint'), 'Hold still')
  assert.equal(await page.locator('#px-lens').evaluate(el => getComputedStyle(el).opacity), '1')
  assert.ok(await fits())
  await show('play', { mode: 'camera', tracking: { status: 'lost', hint: 'Out of view' } })
  assert.ok(await visible('recover'))
  assert.ok(!await visible('aim'), 'recovery must suppress the reticle')
  assert.ok(!await visible('tips'), 'recovery must suppress movement tips')
  await click('recalibrate')
  await click('keyboard')
  assert.deepEqual(await actions(), [['recalibrate'], ['start', 'keyboard']])
  await show('play', { mode: 'camera', tracking: { status: 'locked', hint: 'Pinch to tag' }, mirror: false })
  assert.ok(!await visible('recover'))
  assert.equal(await page.locator('#px-lens').evaluate(el => getComputedStyle(el).opacity), '0')
  assert.equal(await page.evaluate(() => window.fixture.ui.video === document.querySelector('video')), true)

  await show('play', { mode: 'camera', torso: true, challenge: 'Pier race · 00:41',
    tracking: { status: 'locked', hint: 'Lean in to move' }, mirror: false })
  assert.equal(await label('track-hint'), 'Lean in to move')
  assert.equal(await label('challenge'), 'Pier race · 00:41')
  assert.ok(await visible('aim'))
  assert.match(await label('tips'), /Dip|dip/)
  await show('play', {
    prompt: 'Speak to the pilot',
    marker: { x: .94, y: .94, offscreen: true, label: 'Observation deck', distance: 20.6 },
  })
  assert.ok(!await visible('challenge'))
  assert.equal(await label('distance'), '21 m')
  assert.equal(await label('prompt-label'), 'Speak to the pilot')
  assert.equal(await page.evaluate(() => document.elementFromPoint(innerWidth / 2, innerHeight / 2).id), 'view')
  assert.ok(await page.locator('.px-waypoint').evaluate(el => {
    const rect = el.getBoundingClientRect()
    return rect.right <= innerWidth && rect.bottom <= innerHeight
  }))
  await show('play', { marker: { x: .52, y: .46, offscreen: false, label: 'Pilot', distance: 24 } })
  assert.ok(await page.locator('.px-waypoint').evaluate(el => {
    const label = el.getBoundingClientRect()
    const reticle = document.querySelector('#px-aim').getBoundingClientRect()
    return label.bottom < reticle.top
  }), 'the nearby waypoint label must not cover the reticle')
  const dialogue = { speaker: 'Pilot', text: 'Are you ready?', choices: ['Yes', 'Wait'] }
  await show('dialogue', { mode: 'camera', dialogue })
  assert.match(await label('choice-hint'), /Pinch/)
  await click('choice-1')
  await show('dialogue', { mode: 'camera', dialogue: { ...dialogue, choices: ['Continue'] } })
  assert.doesNotMatch(await label('choice-hint'), /Pinch/)
  await click('choice-0')
  await show('pause', { mode: 'camera' })
  assert.ok(await fits())
  await click('torso')
  await click('controls')
  await page.keyboard.press('Escape')
  assert.equal(await page.locator('[data-do=resume]').count(), 1)
  await click('chart')
  await show('journal')
  assert.equal(await page.locator('#px-ui button').count(), 0)
  await show('chart')
  assert.equal(await page.locator('#px-ui button').count(), 0)
  await show('play')
  assert.ok(!await visible('tips'), 'first-run hints must stay dismissed after dialogue')
  await show('finish')
  assert.equal(await label('echoes'), '2/12 echoes')
  await click('resume')
  await click('replay')
  assert.deepEqual(await actions(), [['choose', 1], ['choose', 0], ['toggleTorso'], ['chart'], ['resume']])
  await click('confirm-replay')
  assert.deepEqual(await actions(), [['replay']])

  await page.setViewportSize({ width: 390, height: 844 })
  await show('title', { hasSave: true })
  assert.ok(await fits(), 'the mobile title must fit the viewport')
  await page.setViewportSize({ width: 1280, height: 720 })
  assert.deepEqual(errors, [])
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const browser = await chromium.launch({ headless: true, args: ['--mute-audio'], channel: process.env.PARALLAX_BROWSER_CHANNEL || 'chrome' })
  try {
    await checkInterface(await browser.newPage())
    console.log('Interface passed: 11 screens, save confirmation, camera and torso controls, HUD, choices, responsive fit.')
  } finally {
    await browser.close()
  }
}
