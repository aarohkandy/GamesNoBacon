// Adds what our nets see to recorded landmarks, so replay.mjs can judge them together: `n` what the whole-picture
// net found (with the closer look at each find) and `k` the closer look at each MediaPipe hand.
//   node nets.mjs <light-net.js> <weights.bin> <crop-weights.bin|-> <lm dir> <out dir> VIDEO...
// The picture is read as the game's worker reads it: 480 wide at most, the small one fitted, not stretched.
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs'
import { spawn, execFileSync } from 'node:child_process'
import { resolve, basename, extname, join } from 'node:path'
import { pathToFileURL } from 'node:url'

const [code, weights, cropWeights, lm, out, ...videos] = process.argv.slice(2)
const { createLightNet, createCropNet, cropGrey, cropSize, AROUND, NET_W, NET_H } = await import(pathToFileURL(resolve(code)).href)
const load = file => { const b = readFileSync(file); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length) }
const net = createLightNet(load(weights))
const near = cropWeights === '-' ? null : createCropNet(load(cropWeights))
const round = v => Math.round(v * 1e3) / 1e3
mkdirSync(out, { recursive: true })

/** Area average of the whole picture into the fitted rectangle of a NET_W x NET_H one. */
function shrink(grey, W, H, small) {
  const scale = Math.min(NET_W / W, NET_H / H), w = W * scale, h = H * scale, x0 = (NET_W - w) / 2, y0 = (NET_H - h) / 2
  small.fill(119)
  for (let row = Math.round(y0); row < Math.round(y0 + h); row++) for (let col = Math.round(x0); col < Math.round(x0 + w); col++) {
    const ax = Math.max(0, Math.floor((col - x0) / scale)), bx = Math.min(W, Math.max(ax + 1, Math.round((col + 1 - x0) / scale)))
    const ay = Math.max(0, Math.floor((row - y0) / scale)), by = Math.min(H, Math.max(ay + 1, Math.round((row + 1 - y0) / scale)))
    let sum = 0
    for (let y = ay; y < by; y++) for (let x = ax; x < bx; x++) sum += grey[y * W + x]
    small[row * NET_W + col] = sum / ((bx - ax) * (by - ay))
  }
  return { scale, x0, y0, w, h }
}

for (const video of videos) {
  const name = basename(video, extname(video))
  if (!existsSync(join(lm, name + '.json')) || existsSync(join(out, name + '.json'))) continue
  const data = JSON.parse(readFileSync(join(lm, name + '.json')))
  const [w0, h0] = execFileSync('ffprobe', ['-v', 'error', '-select_streams', 'v', '-show_entries', 'stream=width,height', '-of', 'csv=p=0', video]).toString().trim().split(',').map(Number)
  const W = Math.min(480, w0), H = Math.round(h0 * W / w0 / 2) * 2
  const ff = spawn('ffmpeg', ['-v', 'error', '-i', video, '-vf', `scale=${W}:${H}:flags=bilinear`, '-f', 'rawvideo', '-pix_fmt', 'gray', '-'])
  const small = new Uint8Array(NET_W * NET_H)
  const closer = (grey, x, y, size) => near.look(cropGrey(grey, W, H, x, y, AROUND * size)).map(round)
  let held = Buffer.alloc(0), k = 0
  for await (const chunk of ff.stdout) {
    held = Buffer.concat([held, chunk])
    while (held.length >= W * H && k < data.frames.length) {
      const grey = new Uint8Array(held.subarray(0, W * H))
      const f = data.frames[k++]
      const fit = shrink(grey, W, H, small)
      f.n = net.detect(small).map(q => {
        const x = (q.x - fit.x0) / fit.w, y = (q.y - fit.y0) / fit.h, size = q.size / fit.h
        return { x: round(x), y: round(y), size: round(size), p: q.p.map(round), c: near ? closer(grey, x * W, y * H, size * H) : undefined }
      })
      if (near) f.k = f.h.map(h => { const s = cropSize(h.map(([x, y]) => ({ x, y })), W, H); return closer(grey, s.x, s.y, s.size) })
      held = held.subarray(W * H)
    }
  }
  writeFileSync(join(out, name + '.json'), JSON.stringify(data))
  console.log(name, k)
}
