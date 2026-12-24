import assert from 'node:assert/strict'
import { GEAR } from '../shared/gear.js'

const SHELVES = Object.keys(GEAR).length + 1 // every gun plus the waistcoat

async function checkFit(page, selector) {
  const within = await page.locator(selector).evaluate(node => {
    const rect = node.getBoundingClientRect()
    return rect.left >= 0 && rect.top >= 0 && rect.right <= window.innerWidth + 1 &&
      rect.bottom <= window.innerHeight + 1 && node.scrollHeight <= node.clientHeight + 1
  })
  assert.ok(within, selector + ' should fit in 1280 × 720')
}

// Exercise the actual launcher before the main playtest enters a match. The
// caller owns the browser, server and page. Leave it in Solo on the requested arena.
export async function checkUI(page) {
  const el = selector => page.locator(selector)
  const click = selector => el(selector).click()
  const visible = async selector => assert.ok(await el(selector).isVisible(), 'Expected visible ' + selector)
  const pressed = async selector => assert.equal(await el(selector).getAttribute('aria-pressed'), 'true', selector)
  await el('#level-bars i').first().waitFor({ state: 'attached' })
  await el('#loading').waitFor({ state: 'hidden', timeout: 30000 })
  await visible('#menu')
  await visible('#play')
  await el('#options').evaluate(node => { node.open = true })
  await visible('#map-next')
  const maps = ['Blackwater', 'Cape Solis', 'Frostline']
  const current = new URL(page.url()).searchParams.get('arena') || 'storm'
  const index = ['storm', 'cape', 'ridge'].indexOf(current)
  assert.equal(await el('#map-name').textContent(), maps[index])
  assert.equal(await el('#map-number').textContent(), '0' + (index + 1) + ' / 03')
  assert.equal(await el('#map-next').getAttribute('title'), maps[(index + 1) % 3])
  assert.equal(await el('#map-prev').getAttribute('title'), maps[(index + 2) % 3])
  assert.equal(await el('#hud').isVisible(), false)
  assert.equal(await el('#shop .gear-stats').count(), SHELVES)
  for (const id of Object.keys(GEAR)) {
    const stats = await el('[data-buy=' + id + '] .gear-stats').textContent()
    assert.match(stats, /[0-9]+ damage.*[0-9]+ rounds.*(Auto|Single)/)
  }
  const initialURL = page.url()
  const viewport = page.viewportSize()
  const fits = selector => checkFit(page, selector)
  await page.setViewportSize({ width: 1280, height: 720 })
  await click('#mode-solo')
  await fits('#menu')
  await fits('#play')
  await fits('.place')
  await checkShop(page, true)
  await pressed('#mode-solo')
  await click('#guide-button')
  await visible('#guide')
  await visible('#guide-fast')
  await visible('#guide-ready')
  await fits('#guide')
  assert.match(await el('#guide').innerText(), /cut it/i)
  assert.match(await el('#guide').textContent(), /Q quick buy/)
  assert.equal(await el('#tram-guide').isVisible(), current === 'storm')
  if (current === 'storm') {
    assert.match(await el('#tram-guide').textContent(), /brass switch marks.*rail switch.*Tram 17 east/)
    assert.match(await el('#use-label').textContent(), /Rail switch/)
  }
  assert.match(await el('#guide .controls').textContent(), /Tell your squad/)
  assert.deepEqual(await el('#site-keys kbd').allTextContents(), ['Z', 'X'])
  await page.keyboard.press('Escape')
  assert.equal(await el('#guide').isVisible(), false)
  await click('#settings-button')
  await visible('#settings')
  await fits('#settings')
  await page.keyboard.press('Tab')
  assert.equal(await el('#quality input:checked').evaluate(node => document.activeElement === node), true)
  assert.equal(await el('#quality input').count(), 3)
  for (const field of ['sensitivity', 'volume']) {
    const range = el('#' + field)
    const previous = await range.inputValue()
    const direction = Number(previous) > .5 ? 'ArrowLeft' : 'ArrowRight'
    await range.press(direction)
    assert.notEqual(await range.inputValue(), previous)
    await range.press(direction === 'ArrowLeft' ? 'ArrowRight' : 'ArrowLeft')
    assert.equal(await range.inputValue(), previous)
  }
  await click('#settings .close')
  assert.equal(await el('#settings').isVisible(), false)
  await click('#mode-lan')
  await pressed('#mode-lan')
  assert.equal(await el('#guide-fast').evaluate(node => node.hidden), true)
  assert.equal(await el('#guide-ready').evaluate(node => node.hidden), true)
  await visible('#lan-guide')
  if (await el('#lan-guide .address').count() <= 2) await fits('#menu')
  const guide = await el('#lan-guide').textContent()
  assert.match(guide, /Wi-Fi|active match/)
  if (guide.includes('npm run lan')) assert.equal(await el('#play').isDisabled(), true)
  else if (await el('#lan-guide .room-info').count() === 0) assert.equal(await el('#play-label').textContent(), 'Host match')
  await click('#mode-solo')
  assert.equal(await el('#lan-guide').isVisible(), false)
  assert.equal(await el('#play').isEnabled(), true)
  for (const team of ['a', 'b', 'auto']) {
    await click('[data-team=' + team + ']')
    await pressed('[data-team=' + team + ']')
    assert.equal(await el('#team-role').textContent(), { a: 'Attack', b: 'Defend', auto: 'Either side' }[team])
  }
  const level = el('#level')
  const initialLevel = Number(await level.inputValue())
  await level.press('Home')
  for (let i = 1; i <= 10; i++) {
    assert.equal(await level.inputValue(), String(i))
    assert.equal(await el('#level-bars i.active').count(), i)
    assert.match(await el('#level-text').textContent(), new RegExp(' ' + i + ' of 10$'))
    if (i === 10) assert.match(await level.getAttribute('aria-valuetext'), /Tempest · Extreme/)
    else await level.press('ArrowRight')
  }
  await level.press('Home')
  for (let i = 1; i < initialLevel; i++) await level.press('ArrowRight')
  assert.equal(await level.inputValue(), String(initialLevel))
  await el('#level').blur()
  await pressed('#mode-solo')
  assert.equal(await el('#play-label').textContent(), 'Quick match')
  assert.equal(page.url(), initialURL)
  if (viewport) await page.setViewportSize(viewport)
}

// Measure an invisible copy of the layout at 720p before the round. In the
// active match read the actual populated shop without resizing the WebGL scene.
export async function checkShop(page, layoutOnly = false) {
  const metrics = await page.locator('#buy').evaluate((source, preview) => {
    const overlay = preview ? source.cloneNode(true) : source
    if (preview) {
      overlay.hidden = false
      overlay.inert = true
      overlay.style.visibility = 'hidden'
      source.after(overlay)
    }
    try {
      const panel = overlay.querySelector('.buy-panel')
      const bounds = panel.getBoundingClientRect()
      const rows = [...panel.querySelectorAll('.shop-row')].map(row => ({
        id: row.dataset.buy,
        disabled: row.disabled,
        price: row.querySelector('.price').textContent,
        contained: row.scrollHeight <= row.clientHeight + 1 && row.scrollWidth <= row.clientWidth + 1,
        stats: row.querySelector('.gear-stats').getBoundingClientRect().height
      }))
      return {
        fits: bounds.height > 0 && bounds.top >= 0 && bounds.bottom <= window.innerHeight + 1 &&
          panel.scrollHeight <= panel.clientHeight + 1 && panel.scrollWidth <= panel.clientWidth + 1,
        rows
      }
    } finally {
      if (preview) overlay.remove()
    }
  }, layoutOnly)
  assert.ok(metrics.fits, 'The full shop should fit in the viewport')
  const { rows } = metrics
  assert.equal(rows.length, SHELVES)
  assert.ok(rows.every(row => row.contained), 'All equipment details should fit on each row')
  if (layoutOnly) return
  assert.ok(rows.every(row => row.stats > 0))
  assert.ok(rows.find(row => row.id === 'pulse').disabled)
  assert.ok(!rows.find(row => row.id === 'vector').disabled)
  assert.match(rows.find(row => row.id === 'armor').price, /^£[0-9,]+$/)
}
