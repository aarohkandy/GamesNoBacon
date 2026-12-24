// Bake a map's sky and bounce light (storm or cape) into public/light/<map>.bin:
//   python3 round2/leads/crosswind/gate.py run crosswind --box render-1 --timeout 900 -- node scripts/bake-gi.js storm cape
// The game itself is opened once in a browser to hand over its own triangles and lamps; the tracing
// (light-trace.js) is plain JavaScript on every core. RAYS and PASSES override the defaults.
import { build } from 'vite'
import { copyFile, mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { gzipSync } from 'node:zlib'
import { startHost } from '../server/host.js'
import { launch } from './chrome.js'
import { rgb9e5, traceLight } from './light-trace.js'

// Runs in the page: what stands in the scene and does not move, as world triangles and their albedo.
function take() {
  const { scene, map, rooms, lamps } = /** @type {any} */ (window).__lights
  const tris = [], paint = [], tones = new Map(), canvas = document.createElement('canvas')
  canvas.width = canvas.height = 8
  const brush = canvas.getContext('2d', { willReadFrequently: true })
  const linear = v => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4
  function tone(map) {
    if (!map?.image || map.image.data) return [1, 1, 1]
    let t = tones.get(map)
    if (!t) {
      try {
        brush.clearRect(0, 0, 8, 8)
        brush.drawImage(map.image, 0, 0, 8, 8)
        const d = brush.getImageData(0, 0, 8, 8).data, sum = [0, 0, 0]
        for (let i = 0; i < d.length; i += 4) for (let k = 0; k < 3; k++) sum[k] += linear(d[i + k] / 255)
        t = sum.map(v => v / 64)
      } catch {
        t = [.5, .5, .5]
      }
      tones.set(map, t)
    }
    return t
  }
  const moves = /Fire \/|rain|splash|drip|smoke|spark|ripple|halo|steam|Night \/|Change \/|Memory|leaflet|gull|flag/i
  const point = [0, 0, 0]
  function world(position, i, m) {
    const x = position.getX(i), y = position.getY(i), z = position.getZ(i)
    point[0] = m[0] * x + m[4] * y + m[8] * z + m[12]
    point[1] = m[1] * x + m[5] * y + m[9] * z + m[13]
    point[2] = m[2] * x + m[6] * y + m[10] * z + m[14]
    return point
  }
  const times = (a, b) => {
    const out = new Array(16)
    for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) {
      out[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3]
    }
    return out
  }
  function mesh(node) {
    const geometry = node.geometry, position = geometry.attributes.position
    if (!position || geometry.isInstancedBufferGeometry) return
    const materials = [node.material].flat()
    const index = geometry.index, total = index ? index.count : position.count
    const color = geometry.attributes.color
    const matrices = []
    if (node.isInstancedMesh) {
      const array = node.instanceMatrix.array
      for (let i = 0; i < node.count; i++) matrices.push(times(node.matrixWorld.elements, array.subarray(i * 16, i * 16 + 16)))
    } else matrices.push(node.matrixWorld.elements)
    const groups = Array.isArray(node.material) && geometry.groups.length ? geometry.groups : [{ start: 0, count: total, materialIndex: 0 }]
    for (const group of groups) {
      const material = materials[group.materialIndex]
      if (!material?.visible || material.isShaderMaterial || material.blending !== 1 || material.transparent && material.opacity < .6) continue
      // Glowing glass and signs stop light but give none here: their light is a lamp in the list.
      const glows = material.isMeshBasicMaterial, t = glows ? [0, 0, 0] : tone(material.map), c = material.color
      const base = glows ? [0, 0, 0] : [c.r * t[0], c.g * t[1], c.b * t[2]].map(v => v * (1 - .8 * (material.metalness ?? 0)))
      const end = Math.min(total, group.start + group.count)
      for (const m of matrices) {
        for (let i = group.start; i + 2 < end; i += 3) {
          const ids = [0, 1, 2].map(k => index ? index.getX(i + k) : i + k)
          const p = ids.map(id => world(position, id, m).slice())
          const ux = p[1][0] - p[0][0], uy = p[1][1] - p[0][1], uz = p[1][2] - p[0][2]
          const vx = p[2][0] - p[0][0], vy = p[2][1] - p[0][1], vz = p[2][2] - p[0][2]
          const area = Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx)
          // Slivers and pebbles cost rays and change nothing.
          if (area < 4e-4 || p.every(q => Math.abs(q[0]) > 70 || Math.abs(q[2]) > 70)) continue
          tris.push(...p[0], ...p[1], ...p[2])
          for (let k = 0; k < 3; k++) {
            const painted = color && material.vertexColors ? ids.reduce((sum, id) => sum + color.getComponent(id, k), 0) / 3 : 1
            paint.push(Math.min(.85, base[k] * painted))
          }
        }
      }
    }
  }
  scene.updateMatrixWorld(true)
  const walk = node => {
    if (!node.visible || moves.test(node.name)) return
    if (node.isMesh && !node.isSkinnedMesh) mesh(node)
    node.children.forEach(walk)
  }
  walk(scene)
  const head = new TextEncoder().encode(JSON.stringify({ map, rooms, lamps, triangles: tris.length / 9 }))
  return fetch('/__dump', { method: 'POST', body: new Blob([new Uint32Array([head.length]), head, new Uint8Array((4 - head.length % 4) % 4), new Float32Array(tris), new Float32Array(paint)]) }).then(r => r.status)
}

// The baker's files: a length, a JSON header, then 32-bit words, all gzipped.
async function store(path, head, words) {
  const json = Buffer.from(JSON.stringify(head))
  const header = Buffer.concat([json, Buffer.alloc((4 - json.length % 4) % 4, ' ')])
  const length = Buffer.alloc(4)
  length.writeUInt32LE(header.length)
  const file = gzipSync(Buffer.concat([length, header, Buffer.from(words.buffer)]), { level: 9 })
  await writeFile(path, file)
  return Math.round(file.length / 1024)
}

// Blackwater's reflections: the street as baked, seen from beside the tram line, softened as a rough
// surface would see it (.12 rad).
async function reflections(url, outDir) {
  await copyFile('public/light/storm.bin', join(outDir, 'light/storm.bin'))
  const page = await browser.newPage({ viewport: { width: 640, height: 360 } })
  page.on('pageerror', e => console.error(e.message))
  let body
  await page.route('**/__dump', route => {
    body = route.request().postDataBuffer()
    return route.fulfill({ status: 200 })
  })
  await page.goto(url)
  await page.waitForFunction(() => '__lights' in window, null, { timeout: 600000, polling: 500 })
  const size = await page.evaluate(async () => {
    const { width, height, pixels } = /** @type {any} */ (window).__lights.picture
    await fetch('/__dump', { method: 'POST', body: new Blob([pixels]) })
    return { width, height }
  })
  await page.close()
  const { width, height } = size
  let pixels = new Float32Array(body.buffer.slice(body.byteOffset, body.byteOffset + body.byteLength))
  const sigma = .12 * width / (2 * Math.PI), reach = Math.ceil(sigma * 2.5)
  const bell = Array.from({ length: reach * 2 + 1 }, (_, i) => Math.exp(-((i - reach) ** 2) / (2 * sigma * sigma)))
  const total = bell.reduce((a, b) => a + b, 0)
  for (const along of [true, false]) {
    const out = new Float32Array(pixels.length)
    for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) for (let c = 0; c < 3; c++) {
      let sum = 0
      for (let k = -reach; k <= reach; k++) {
        const u = along ? (x + k + width) % width : x, v = along ? y : Math.max(0, Math.min(height - 1, y + k))
        sum += pixels[(v * width + u) * 4 + c] * bell[k + reach]
      }
      out[(y * width + x) * 4 + c] = sum / total
    }
    pixels = out
  }
  const words = Uint32Array.from({ length: width * height }, (_, i) => rgb9e5(pixels[i * 4], pixels[i * 4 + 1], pixels[i * 4 + 2]))
  console.log(`public/light/storm-probe.bin ${await store('public/light/storm-probe.bin', size, words)} KB`)
}

const maps = process.argv.slice(2).length ? process.argv.slice(2) : ['storm']
const outDir = await mkdtemp(join(tmpdir(), 'bake-gi-'))
let browser, host
try {
  await build({ logLevel: 'error', build: { outDir } })
  host = await startHost({ port: 0, root: outDir })
  browser = await launch()
  await mkdir('public/light', { recursive: true })
  for (const map of maps) {
    const began = performance.now()
    const page = await browser.newPage({ viewport: { width: 640, height: 360 } })
    page.on('pageerror', e => console.error(e.message))
    let body
    await page.route('**/__dump', route => {
      body = route.request().postDataBuffer()
      return route.fulfill({ status: 200 })
    })
    await page.route('**/light/*.bin', route => route.fulfill({ status: 404 }))
    await page.addInitScript(() => localStorage.setItem('crosswind.preferences.v1', JSON.stringify({ quality: 'medium' })))
    await page.goto('http://127.0.0.1:' + host.port + '/?lights&arena=' + map)
    await page.waitForFunction(() => '__lights' in window, null, { timeout: 600000, polling: 500 })
    await page.evaluate(take)
    await page.close()
    const size = body.readUInt32LE(0), head = JSON.parse(body.subarray(4, 4 + size).toString())
    let at = 4 + size + (4 - size % 4) % 4
    const floats = n => {
      const out = new Float32Array(body.buffer.slice(body.byteOffset + at, body.byteOffset + at + n * 4))
      at += n * 4
      return out
    }
    const tris = floats(head.triangles * 9), paint = floats(head.triangles * 3)
    console.log(map, 'taken from the game in', ((performance.now() - began) / 1000).toFixed(0), 's')
    const baked = await traceLight({ ...head, tris, paint }, {
      ...(process.env.RAYS && { rays: +process.env.RAYS }), ...(process.env.PASSES && { passes: +process.env.PASSES })
    })
    const kb = await store(`public/light/${map}.bin`, baked.head, baked.data)
    console.log(`public/light/${map}.bin ${kb} KB, ${Math.round(baked.data.byteLength / 1024)} KB unpacked, ${baked.head.probes} probes (${baked.head.inside} in solids), ${((performance.now() - began) / 1000).toFixed(0)} s`)
    if (map === 'storm') await reflections('http://127.0.0.1:' + host.port + '/?lights&arena=storm', outDir)
  }
} finally {
  await browser?.close()
  await host?.close()
  await rm(outDir, { recursive: true, force: true })
}
