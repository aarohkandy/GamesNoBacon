// The story's words, painted once at the title, all but invisible. Chrome builds its own drawing programs for a soft
// shadow or a glow the first time it paints one; on the M3 that stopped the picture for 200 ms when the first
// instruction came up in play (not one of our shaders: its GPU process). A copy of the story layer pays for it here.
// The copy comes after the real one in the page, so every look-up by id still finds the real one.
import { picture } from './hand-help.js'

export function warmPaint(story) {
  if (!story?.cloneNode || !document.body) return
  const copy = /** @type {HTMLElement} */ (story.cloneNode(true))
  const $ = id => /** @type {HTMLElement} */ (copy.querySelector('#' + id))
  const show = (id, html) => { const node = $(id); if (!node) return; node.hidden = false; if (html !== undefined) node.innerHTML = html }
  copy.hidden = false
  copy.inert = true
  copy.setAttribute('aria-hidden', 'true')
  Object.assign(copy.style, { opacity: '.01', zIndex: '99' })
  $('story-pause')?.remove()
  show('story-card', 'Carry it home')
  show('subtitle', '<b>Iri</b><span>Carry it home.</span>')
  show('mouse-hint', 'Hold E: open slowly')
  show('goal', picture('raise', false) + picture('raise', true) + '<span>Show your open hand.</span>')
  $('goal')?.classList.add('act')
  show('score-note', 'Carry it home')
  show('mark')
  show('reticle')
  show('choice', '<header><p>Which lamp?</p></header><div class="on"><b>Give</b><span>Carry it home.</span></div>')
  document.body.append(copy)
  setTimeout(() => copy.remove(), 1500)
}
