// The first start of a new build. A graphics driver compiles each shader once and keeps it, so the first time through
// the city every place stood under its card for many seconds. Here that is done once, before Begin, behind a page that
// says so; later starts of the same build skip it. localStorage 'afterlight.prepared' = 'skip' turns it off (tests).

// OFF (04:36): on the M3 it warned 'useProgram: program not valid' at the title and held Begin past a driver's 20 s click.
const ON = false
const KEY = 'afterlight.prepared', MOST = 80000, LAST_START = 65000
const FACE = new URL('../assets/art/mara-opening.jpg', import.meta.url).href

let up = false
// registered as the module loads, ahead of the game's own listeners: nothing under the page can be pressed
if (typeof window !== 'undefined') for (const type of ['keydown', 'pointerdown', 'click'])
  window.addEventListener(type, event => { if (up && !event.metaKey && !event.ctrlKey) { event.preventDefault(); event.stopImmediatePropagation() } }, true)

export async function firstStart(into, film, nodes, first) {
  const build = document.querySelector('meta[name=build]')?.content
  if (!ON || !build || !film.ok || film.software || !film.rehearse) return
  try { if ([build, 'skip'].includes(localStorage.getItem(KEY))) return } catch { return }
  const page = document.createElement('div')
  page.className = 'first-start'
  page.setAttribute('role', 'status')
  page.innerHTML = `<img src="${FACE}" alt=""><div><h2>Preparing Bellweather</h2>
    <p>This is the first start of this version. Your computer is learning to draw the city, once. It takes about a minute, and next time it is skipped.</p>
    <span class="fs-bar"><i></i><b></b></span><small></small></div>`
  into.append(page)
  up = true
  // the menu's buttons wait too: a press on them, a player's or a script's, waits for them to come on
  const held = [...into.querySelectorAll('#screen button:not(:disabled)')]
  for (const button of held) button.disabled = true
  const fill = page.querySelector('i'), count = page.querySelector('small')
  const step = (done, all) => {
    fill.style.transform = `scaleX(${done / all})`
    count.textContent = `${done} of ${all} places`
  }
  let timer
  try {
    await Promise.race([
      film.rehearse(nodes, first, step, performance.now() + LAST_START),
      new Promise(done => timer = setTimeout(done, MOST)) // never longer: what is left is met under its card
    ])
    localStorage.setItem(KEY, build)
  } catch (error) {
    console.warn('Afterlight first start', error)
  } finally {
    clearTimeout(timer)
    up = false
    for (const button of held) button.disabled = false
    page.classList.add('fs-out')
    setTimeout(() => page.remove(), 600)
    into.querySelector('#screen button')?.focus({preventScroll:true})
  }
}
