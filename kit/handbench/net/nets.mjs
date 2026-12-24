// Adds what the light net sees to recorded landmarks, so replay.mjs can judge the two together.
//   node nets.mjs <light-net.js> <weights.bin> <lm dir> <out dir> VIDEO...
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs'
import { spawn } from 'node:child_process'
import { resolve, basename, extname, join } from 'node:path'
import { pathToFileURL } from 'node:url'

const [code, weights, lm, out, ...videos] = process.argv.slice(2)
const { createLightNet, NET_W, NET_H } = await import(pathToFileURL(resolve(code)).href)
const bytes = readFileSync(weights)
const net = createLightNet(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length))
mkdirSync(out, { recursive: true })
for (const video of videos) {
  const name = basename(video, extname(video))
  if (!existsSync(join(lm, name + '.json'))) continue
  const data = JSON.parse(readFileSync(join(lm, name + '.json')))
  const ff = spawn('ffmpeg', ['-v', 'error', '-i', video, '-vf', `scale=${NET_W}:${NET_H}:flags=area`, '-f', 'rawvideo', '-pix_fmt', 'gray', '-'])
  let held = Buffer.alloc(0), k = 0
  for await (const chunk of ff.stdout) {
    held = Buffer.concat([held, chunk])
    while (held.length >= NET_W * NET_H && k < data.frames.length) {
      data.frames[k++].n = net.detect(new Uint8Array(held.subarray(0, NET_W * NET_H)))
        .map(q => [q.x / NET_W, q.y / NET_H, q.size / NET_H, ...q.p].map(v => Math.round(v * 1e3) / 1e3))
      held = held.subarray(NET_W * NET_H)
    }
  }
  writeFileSync(join(out, name + '.json'), JSON.stringify(data))
  console.log(name, k)
}
