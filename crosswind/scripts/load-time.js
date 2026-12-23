// Load time on the Mac, first start and second start, split into where it goes.
//   python3 kit/slot.py perf node GamesNoBacon/crosswind/scripts/load-time.js [storm|cape|ridge]
// macOS keeps compiled shaders system-wide, so a new browser profile alone is not cold. Every run
// therefore gives its shaders a fresh unused uniform name: the first start misses every cache,
// the second, on the same profile, hits them.
import { build } from 'vite'
import { mkdtempSync, rmSync } from 'node:fs'
import { cpus, loadavg, tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'
import { startHost } from '../server/host.js'

const arena = process.argv.find(a => ['storm', 'cape', 'ridge'].includes(a)) ?? 'storm'
const root = fileURLToPath(new URL('..', import.meta.url))
const dist = mkdtempSync(join(tmpdir(), 'crosswind-dist-')), profile = mkdtempSync(join(tmpdir(), 'crosswind-profile-'))
const salt = 'uCold' + Date.now()

function probe(salt) {
  const log = window.__load = { compile: 0, upload: 0, draw: 0, programs: 0, stall: 0, done: 0 }
  const proto = WebGL2RenderingContext.prototype
  const source = proto.shaderSource
  proto.shaderSource = function (shader, code) {
    return source.call(this, shader, code.replace(/void\s+main\s*\(\s*(void)?\s*\)\s*\{/,
      'uniform float ' + salt + ';\nvoid main() {\nif (' + salt + ' > 1e9) return;\n'))
  }
  const time = (bucket, names) => {
    for (const name of names) {
      const real = proto[name]
      proto[name] = function (...args) {
        const start = performance.now()
        const out = real.apply(this, args)
        if (!log.done) log[bucket] += performance.now() - start
        return out
      }
    }
  }
  const link = proto.linkProgram
  proto.linkProgram = function (program) { if (!log.done) log.programs++; return link.call(this, program) }
  time('compile', ['compileShader', 'linkProgram', 'getProgramParameter', 'getShaderParameter', 'getProgramInfoLog',
    'getShaderInfoLog', 'getActiveUniform', 'getActiveAttrib', 'getUniformLocation', 'getAttribLocation'])
  time('upload', ['texImage2D', 'texImage3D', 'texSubImage2D', 'texSubImage3D', 'texStorage2D', 'texStorage3D',
    'compressedTexImage2D', 'generateMipmap', 'bufferData'])
  time('draw', ['drawArrays', 'drawElements', 'drawArraysInstanced', 'drawElementsInstanced', 'getError', 'readPixels',
    'checkFramebufferStatus', 'getParameter', 'finish', 'flush'])
  let last = performance.now(), frames = 0
  requestAnimationFrame(function tick() {
    const now = performance.now(), screen = document.getElementById('loading')
    // The longest the page could not repaint while the loading screen was up.
    if (!log.done) log.stall = Math.max(log.stall, now - last)
    last = now
    if (screen && !screen.hidden) log.shown ||= now
    else if (log.shown) log.done ||= now
    if (log.done && ++frames === 4) log.played = now - log.done
    requestAnimationFrame(tick)
  })
}

async function start(label, port) {
  const chrome = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
  const context = await chromium.launchPersistentContext(profile, {
    executablePath: process.platform === 'darwin' ? chrome : undefined, headless: process.platform !== 'darwin',
    viewport: { width: 1440, height: 810 },
    args: ['--mute-audio', ...(process.platform === 'darwin' ? ['--enable-gpu', '--use-angle=metal'] : ['--enable-unsafe-swiftshader'])],
  })
  try {
    const page = await context.newPage()
    page.on('pageerror', err => console.log('page error', err.message))
    await page.addInitScript(() => localStorage.setItem('crosswind.preferences.v1', JSON.stringify({ quality: 'medium' })))
    await page.addInitScript(probe, salt)
    await page.goto('http://127.0.0.1:' + port + '/?arena=' + arena, { timeout: 120000, waitUntil: 'commit' })
    await page.waitForFunction(() => window.__load?.played != null, null, { timeout: 120000, polling: 100 })
    const r = await page.evaluate(() => {
      const files = performance.getEntriesByType('resource')
      return { ...window.__load, script: files.find(e => /index-.*\.js$/.test(e.name))?.responseEnd ?? 0,
        files: Math.max(...files.filter(e => e.responseEnd < window.__load.done).map(e => e.responseEnd)) }
    })
    const s = x => (x / 1000).toFixed(1) + ' s'
    console.log(arena, label.padEnd(5), 'total', s(r.done), '| code', s(r.script), '| last file at', s(r.files),
      '| shaders', s(r.compile), 'for', r.programs, 'programs | uploads', s(r.upload), '| draw calls', s(r.draw),
      '| first 4 frames', s(r.played), '| longest freeze', s(r.stall))
  } finally {
    await context.close()
  }
}

let host
try {
  await build({ root, logLevel: 'error', build: { outDir: dist, emptyOutDir: true } })
  host = await startHost({ port: 0, root: dist })
  await start('cold', host.port)
  await start('warm', host.port)
  console.log('load average', loadavg()[0].toFixed(1), 'on', cpus().length, 'cores')
} finally {
  await host?.close()
  rmSync(dist, { recursive: true, force: true })
  rmSync(profile, { recursive: true, force: true })
}
