// The night, in your own flashes: real frames of the best bursts, laid out at the end.
// Pictures stay on this machine (localStorage, so they survive the page reload between maps).
const KEY = 'parallax.blackout.photos.v1'
const W = 480, H = 270, KEEP = 12
// A burst has not left the hand in the frame that fires it, so the shutter waits a moment.
const WAIT = 50, TRIES = 8, BLACK = 16

/** Is more than nine tenths of this RGBA picture black? */
export function mostlyBlack(data) {
  let black = 0
  for (let i = 0; i < data.length; i += 4) if (Math.max(data[i], data[i + 1], data[i + 2]) < BLACK) black++
  return black > data.length / 4 * .9
}

/** How much to brighten this RGBA picture for print: 1 when it is already light enough. */
export function exposure(data) {
  let sum = 0
  for (let i = 0; i < data.length; i += 4) sum += .2126 * data[i] + .7152 * data[i + 1] + .0722 * data[i + 2]
  return Math.min(2.4, Math.max(1, 55 / (sum / (data.length / 4) || 1)))
}

export function createPhotos(storage = globalThis.localStorage) {
  let list = []
  try { list = JSON.parse(storage?.getItem(KEY)) || [] }
  catch (err) { console.warn('Could not read the photographs.', err) }
  if (!Array.isArray(list)) list = []
  // One picture for each place: the weightiest.
  list = list.filter(p => !list.some(o => o.label === p.label && (o.p > p.p || o.p === p.p && o.n > p.n)))
  let order = list.reduce((n, p) => Math.max(n, p.n + 1), 0), canvas = null, probe = null

  function keep(photo) {
    const same = list.findIndex(p => p.label === photo.label)
    if (same >= 0) {
      if (list[same].p > photo.p) return
      list.splice(same, 1)
    }
    list.push(photo)
    // Full: drop the dullest, and among equals the oldest.
    if (list.length > KEEP) list.splice(list.indexOf(list.reduce((a, b) => b.p < a.p || b.p === a.p && b.n < a.n ? b : a)), 1)
    try { storage?.setItem(KEY, JSON.stringify(list)) }
    catch (err) { console.warn('Could not keep a photograph.', err) }
  }

  return {
    get list() { return [...list].sort((a, b) => a.n - b.n) },
    /** Is a shot of this weight still worth taking? A place has one picture, the weightiest. */
    wants(p, label) {
      const same = list.find(x => x.label === label)
      return same ? same.p <= p : list.length < KEEP || list.some(x => x.p <= p)
    },
    /** Photograph the light about to be drawn. A frame that is nearly all black is never kept. */
    take(label, p = 1) {
      const source = typeof document === 'undefined' ? null : /** @type {HTMLCanvasElement} */ (document.getElementById('game'))
      if (!source?.width || !this.wants(p, label)) return
      const n = order++, from = performance.now()
      let tries = 0
      // Runs after the game's own frame callback, while its picture is still in the canvas.
      const grab = () => {
        if (performance.now() - from < WAIT) return requestAnimationFrame(grab)
        canvas ||= Object.assign(document.createElement('canvas'), { width: W, height: H })
        probe ||= Object.assign(document.createElement('canvas'), { width: 48, height: 27 }).getContext('2d', { willReadFrequently: true })
        const scale = Math.max(W / source.width, H / source.height), w = W / scale, h = H / scale
        canvas.getContext('2d').drawImage(source, (source.width - w) / 2, (source.height - h) / 2, w, h, 0, 0, W, H)
        probe.drawImage(canvas, 0, 0, 48, 27)
        const data = probe.getImageData(0, 0, 48, 27).data
        if (!mostlyBlack(data)) {
          // The dark places print nearly black on the sheet: lift a dim picture, never a bright one.
          const lift = exposure(data)
          if (lift > 1) {
            const g = canvas.getContext('2d')
            g.filter = `brightness(${lift})`
            g.drawImage(canvas, 0, 0)
            g.filter = 'none'
          }
          return setTimeout(() => keep({ label, p, n, url: canvas.toDataURL('image/jpeg', .82) }), 0)
        }
        if (++tries < TRIES) requestAnimationFrame(grab)
      }
      requestAnimationFrame(grab)
    },
    clear() {
      list = []
      storage?.removeItem?.(KEY)
    },
    show: () => showSheet([...list].sort((a, b) => a.n - b.n))
  }
}

// Everything ATTRIBUTION.md names, on the last screen of the game. Keep the two in step.
export const CREDITS = `Textures and models: Poly Haven (CC0). Textures include hessian by colormass and Rico Cilliers, shutter by Amal Kumar.
Props by Jorge Camacho, James Ray Cock, Jurita Burger, Hank Kaamura, MP, Amal Kumar, Kirill Sannikov, Maximilian Schuster, Kuutti Siitonen.
Movement: The 100STYLE Dataset, Ian Mason (CC BY 4.0), cut and retargeted.
People: Microsoft Rocketbox avatar library and animations, copyright Microsoft Corporation (MIT). Some motion from mocap.cs.cmu.edu, created with funding from NSF EIA-0196217. Basis Universal transcoder, Binomial LLC (Apache 2.0), changed for this project.
Ambience and footsteps: USC Cinema / Sunset Editorial effects library (CC0, archive.org). Gutter by aldor (Wikimedia Commons, public domain).
Rain: Duane Null, Piotrek Zyla, maciej janasik (radio aporee, Public Domain Mark).
Music: original score on VSCO 2 CE and VCSL (CC0) and University of Iowa MIS samples.
Voices cut from VocalSet by Wilkins, Seetharaman, Wahl and Pardo (CC BY 4.0), edited.
Hand tracking: MediaPipe (Apache 2.0), runs on this computer.`

// The sheet as one canvas: what is shown is exactly what is saved.
async function compose(photos) {
  const cols = photos.length > 4 ? 3 : 2, pad = 28, cap = 34, head = 92
  const rows = Math.max(1, Math.ceil(photos.length / cols))
  const sheet = Object.assign(document.createElement('canvas'), { width: cols * (W + pad) + pad, height: head + rows * (H + cap + pad) })
  const g = sheet.getContext('2d')
  g.fillStyle = '#0b0b0c'
  g.fillRect(0, 0, sheet.width, sheet.height)
  g.fillStyle = '#e9e4d8'
  g.font = '600 30px Barlow, sans-serif'
  g.fillText('The night, in your own flashes', pad, 56)
  const images = await Promise.all(photos.map(p => new Promise(resolve => {
    const image = new Image()
    image.onload = () => resolve(image)
    image.onerror = () => resolve(null)
    image.src = p.url
  })))
  photos.forEach((p, i) => {
    const x = pad + (i % cols) * (W + pad), y = head + Math.floor(i / cols) * (H + cap + pad)
    g.fillStyle = '#d9d4c8'
    g.fillRect(x - 6, y - 6, W + 12, H + cap + 8)
    if (images[i]) g.drawImage(images[i], x, y, W, H)
    g.fillStyle = '#26221c'
    g.font = 'italic 19px Barlow, serif'
    g.fillText(p.label, x + 4, y + H + 24)
  })
  return sheet
}

async function showSheet(photos) {
  if (typeof document === 'undefined') return
  const sheet = await compose(photos)
  const panel = document.createElement('div')
  panel.id = 'night-photos'
  panel.style.cssText = 'position:fixed;inset:0;z-index:20;display:flex;flex-direction:column;align-items:center;gap:14px;padding:3vh 2vw;background:#060607;overflow:auto'
  sheet.style.cssText = 'max-width:min(96vw,1100px);max-height:56vh;object-fit:contain'
  sheet.setAttribute('role', 'img')
  sheet.setAttribute('aria-label', 'Photographs from your night: ' + photos.map(p => p.label).join(', '))
  const row = document.createElement('div')
  row.style.cssText = 'display:flex;gap:14px'
  const button = (text, fn) => {
    const b = document.createElement('button')
    b.type = 'button'
    b.textContent = text
    b.style.cssText = 'padding:12px 22px;font:600 1rem Barlow,sans-serif;color:#e9e4d8;background:#1b1a18;border:1px solid #6d6552;cursor:pointer'
    b.addEventListener('click', fn)
    row.append(b)
    return b
  }
  button('Save picture', () => sheet.toBlob(blob => {
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = 'blackout-my-night.jpg'
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 1000)
  }, 'image/jpeg', .92))
  let left = () => {}
  const closed = new Promise(resolve => { left = () => { panel.remove(); resolve(undefined) } })
  const close = button('Back to the title', left)
  const credits = document.createElement('p')
  credits.textContent = CREDITS
  credits.style.cssText = 'margin:0;white-space:pre-line;text-align:center;max-width:1100px;font:400 .8rem/1.45 Barlow,sans-serif;color:#9a9487'
  // A night with no picture kept (a full or blocked storage) ends on the credits, not on an empty frame.
  if (photos.length) panel.append(sheet)
  else row.firstElementChild?.remove()
  panel.append(row, credits)
  document.body.append(panel)
  close.focus({ preventScroll: true })
  return closed
}
