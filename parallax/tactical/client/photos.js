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

// The game's picture, shrunk on the graphics card and handed over some frames later, top row first. Reading the
// canvas back at once made the page wait for every frame still queued there: 120 ms, in the moment of the throw.
const STEPS = [[W * 2, H * 2], [W, H]]
let small = null

function shrink(gl, width, height) {
  small ||= STEPS.map(size => {
    const target = gl.createFramebuffer(), store = gl.createRenderbuffer()
    gl.bindRenderbuffer(gl.RENDERBUFFER, store)
    gl.renderbufferStorage(gl.RENDERBUFFER, gl.RGBA8, size[0], size[1])
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, target)
    gl.framebufferRenderbuffer(gl.DRAW_FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, store)
    return target
  })
  const scale = Math.max(W / width, H / height), w = Math.round(W / scale), h = Math.round(H / scale)
  const x = width - w >> 1, y = height - h >> 1, [mid, last] = STEPS
  gl.bindFramebuffer(gl.READ_FRAMEBUFFER, null)
  gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, small[0])
  gl.blitFramebuffer(x, y, x + w, y + h, 0, 0, mid[0], mid[1], gl.COLOR_BUFFER_BIT, gl.LINEAR)
  gl.bindFramebuffer(gl.READ_FRAMEBUFFER, small[0])
  gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, small[1])
  gl.blitFramebuffer(0, 0, mid[0], mid[1], 0, last[1], last[0], 0, gl.COLOR_BUFFER_BIT, gl.LINEAR)
  gl.bindFramebuffer(gl.READ_FRAMEBUFFER, small[1])
}

/** @param {(data: Uint8ClampedArray<ArrayBuffer>) => void} done */
function capture(gl, width, height, done) {
  // three.js remembers what it bound last, so everything goes back as it was. A blit obeys the scissor.
  const read = gl.getParameter(gl.READ_FRAMEBUFFER_BINDING), draw = gl.getParameter(gl.DRAW_FRAMEBUFFER_BINDING)
  const cut = gl.isEnabled(gl.SCISSOR_TEST), bytes = gl.createBuffer()
  if (cut) gl.disable(gl.SCISSOR_TEST)
  shrink(gl, width, height)
  gl.bindBuffer(gl.PIXEL_PACK_BUFFER, bytes)
  gl.bufferData(gl.PIXEL_PACK_BUFFER, W * H * 4, gl.STREAM_READ)
  gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, 0)
  gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null)
  gl.bindFramebuffer(gl.READ_FRAMEBUFFER, read)
  gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, draw)
  if (cut) gl.enable(gl.SCISSOR_TEST)
  const ready = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0)
  gl.flush()
  const collect = () => {
    if (!ready || gl.isContextLost()) return
    const state = gl.clientWaitSync(ready, 0, 0)
    if (state === gl.TIMEOUT_EXPIRED) return void requestAnimationFrame(collect)
    gl.deleteSync(ready)
    const data = new Uint8ClampedArray(W * H * 4)
    if (state !== gl.WAIT_FAILED) {
      gl.bindBuffer(gl.PIXEL_PACK_BUFFER, bytes)
      gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, data)
      gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null)
    }
    gl.deleteBuffer(bytes)
    done(data)
  }
  requestAnimationFrame(collect)
}

export function createPhotos(storage = globalThis.localStorage) {
  let list = []
  try { list = JSON.parse(storage?.getItem(KEY)) || [] }
  catch (err) { console.warn('Could not read the photographs.', err) }
  if (!Array.isArray(list)) list = []
  // One picture for each place: the weightiest.
  list = list.filter(p => !list.some(o => o.label === p.label && (o.p > p.p || o.p === p.p && o.n > p.n)))
  let order = list.reduce((n, p) => Math.max(n, p.n + 1), 0), canvas = null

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
      const gl = source.getContext('webgl2')
      if (!gl) return
      const n = order++, from = performance.now()
      let tries = 0
      // Runs after the game's own frame callback, while its picture is still in the canvas.
      const grab = () => {
        if (performance.now() - from < WAIT) return requestAnimationFrame(grab)
        capture(gl, source.width, source.height, data => {
          // On a 120 Hz screen every other frame draws nothing and reads as black, so the retries must
          // not all land the same number of frames apart.
          if (mostlyBlack(data)) return ++tries < TRIES ? void requestAnimationFrame(tries % 2 ? () => requestAnimationFrame(grab) : grab) : undefined
          // The dark places print nearly black on the sheet: lift a dim picture, never a bright one.
          const lift = exposure(data)
          for (let i = 0; i < data.length; i += 4) {
            for (let c = 0; c < 3; c++) data[i + c] *= lift
            data[i + 3] = 255
          }
          setTimeout(() => {
            canvas ||= Object.assign(document.createElement('canvas'), { width: W, height: H })
            canvas.getContext('2d', { willReadFrequently: true }).putImageData(new ImageData(data, W, H), 0, 0)
            keep({ label, p, n, url: canvas.toDataURL('image/jpeg', .82) })
          }, 0)
        })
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
People: Microsoft Rocketbox avatar library and animations, copyright Microsoft Corporation (MIT). Some motion from mocap.cs.cmu.edu (database created with funding from NSF EIA-0196217; BVH conversion by B. Hahne, via github.com/una-dinosauria/cmu-mocap). Basis Universal transcoder, Binomial LLC (Apache 2.0), changed for this project.
Ambience and footsteps: USC Cinema / Sunset Editorial effects library (CC0, archive.org). Gutter by aldor (Wikimedia Commons, public domain).
Rain: Duane Null, Piotrek Zyla, maciej janasik (radio aporee, Public Domain Mark).
Music: original score on VSCO 2 CE and VCSL (CC0) and University of Iowa MIS samples.
Sung notes: voices cut from VocalSet by Wilkins, Seetharaman, Wahl and Pardo (CC BY 4.0), edited.
Spoken voices: synthetic and invented, no real person recorded or imitated. Made with Qwen3-TTS 1.7B VoiceDesign and Base (huggingface.co/Qwen, Apache 2.0).
Hand tracking: MediaPipe (Apache 2.0), runs on this computer. Throws and open hands: trained on the IPN Hand dataset by Benitez-Garcia, Olivares-Mercado, Sanchez-Perez and Yanai (CC BY 4.0), and on our own rendered hands.`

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
  sheet.style.cssText = 'max-width:min(96vw,1100px);max-height:52vh;object-fit:contain'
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
    a.download = 'carry-it-home.jpg'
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
