// Feeds the player models to the game under node, for the tests that pose them.
import { readFile } from 'node:fs/promises'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { addHuman, addMotion, files, motionNames } from '../client/avatar-humans.js'

// Node cannot decode the embedded textures, so load the same files without them.
for (const name of files) {
  const bytes = await readFile(new URL('../public/humans/' + name + '.glb', import.meta.url))
  const length = bytes.readUInt32LE(12)
  const json = JSON.parse(bytes.subarray(20, 20 + length).toString())
  delete json.images
  delete json.textures
  for (const material of json.materials) {
    for (const holder of [material, material.pbrMetallicRoughness ?? {}]) {
      for (const key of Object.keys(holder)) if (key.endsWith('Texture')) delete holder[key]
    }
    delete material.extensions
  }
  const text = Buffer.from(JSON.stringify(json))
  const chunk = Buffer.concat([text, Buffer.alloc((4 - text.length % 4) % 4, 32)])
  const rest = bytes.subarray(20 + length)
  const head = Buffer.from(bytes.subarray(0, 20))
  head.writeUInt32LE(20 + chunk.length + rest.length, 8)
  head.writeUInt32LE(chunk.length, 12)
  const file = Buffer.concat([head, chunk, rest])
  addHuman(name, await new GLTFLoader().parseAsync(file.buffer.slice(file.byteOffset, file.byteOffset + file.length), ''))
}

for (const name of motionNames) {
  const bytes = await readFile(new URL('../public/humans/motion/' + name + '.glb', import.meta.url))
  addMotion(name, await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length), ''))
}
