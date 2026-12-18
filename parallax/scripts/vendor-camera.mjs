// Refresh the checked-in worker runtime after a deliberate dependency upgrade.
// The game never runs this script. The .task files are pinned separately.
import { createHash } from 'node:crypto'
import { copyFile, mkdir, readFile } from 'node:fs/promises'

const project = new URL('../', import.meta.url)
const mediaPipe = new URL('node_modules/@mediapipe/tasks-vision/', project)
const vision = new URL('public/vision/', project)
const notice = await readFile(new URL('NOTICE.txt', vision), 'utf8')
for (const model of ['pose_landmarker_lite.task', 'hand_landmarker.task', 'face_landmarker.task']) {
  const hash = createHash('sha256').update(await readFile(new URL(model, vision))).digest('hex')
  if (!notice.includes('SHA-256 ' + hash)) throw new Error('Unexpected model checksum for ' + model)
}
await mkdir(new URL('wasm/', vision), { recursive: true })
for (const [source, destination] of [
  ['NOTICE', 'RUNTIME-NOTICE.txt'],
  ['LICENSE', 'LICENSE.txt'],
  ...['js', 'wasm'].map(ext => {
    const file = 'wasm/vision_wasm_module_internal.' + ext
    return [file, file]
  }),
]) {
  await copyFile(new URL(source, mediaPipe), new URL(destination, vision))
}
