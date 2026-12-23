// The first-person models for headless tests: the real files, without their pictures.
import { readFileSync } from 'node:fs'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { loadWeaponAssets } from '../client/weapon-assets.js'

function parse(url) {
  const file = readFileSync(new URL('../public' + url, import.meta.url))
  const size = file.readUInt32LE(12)
  const json = JSON.parse(file.subarray(20, 20 + size).toString())
  delete json.images
  delete json.textures
  delete json.samplers
  for (const material of json.materials ?? []) {
    for (const key of ['normalTexture', 'occlusionTexture', 'emissiveTexture']) delete material[key]
    delete material.pbrMetallicRoughness?.baseColorTexture
    delete material.pbrMetallicRoughness?.metallicRoughnessTexture
    delete material.extensions
  }
  let text = JSON.stringify(json)
  text += ' '.repeat((4 - (Buffer.byteLength(text) % 4)) % 4)
  const head = Buffer.alloc(20)
  file.copy(head, 0, 0, 12)
  head.writeUInt32LE(Buffer.byteLength(text), 12)
  file.copy(head, 16, 16, 20)
  const glb = Buffer.concat([head, Buffer.from(text), file.subarray(20 + size)])
  glb.writeUInt32LE(glb.length, 8)
  return new GLTFLoader().parseAsync(glb.buffer.slice(glb.byteOffset, glb.byteOffset + glb.length), '')
}

export const firstPerson = () => loadWeaponAssets(parse)
