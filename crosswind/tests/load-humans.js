// Feeds the shared people to the game under node, for the tests that pose them.
import { readFile } from 'node:fs/promises'
import { registerHooks } from 'node:module'
import { fileURLToPath } from 'node:url'
import { loadHumans } from '../client/avatars.js'

// The kit lives outside this game: its `three` is ours.
registerHooks({
  resolve(specifier, context, next) {
    const ours = specifier.startsWith('three') && context.parentURL?.includes('/kit/people/')
    return next(specifier, ours ? { ...context, parentURL: import.meta.url } : context)
  },
})

// Node has no fetch for files, and cannot decode the textures: serve the same models without them.
const web = globalThis.fetch
globalThis.ProgressEvent ??= class extends Event { constructor(type, init) { super(type); Object.assign(this, init) } }
function bare(bytes) {
  const length = bytes.readUInt32LE(12)
  const json = JSON.parse(bytes.subarray(20, 20 + length).toString())
  delete json.images
  delete json.textures
  for (const list of ['extensionsUsed', 'extensionsRequired']) {
    if (json[list]) json[list] = json[list].filter(name => name !== 'KHR_texture_basisu')
  }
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
  return Buffer.concat([head, chunk, rest])
}
globalThis.fetch = async (input, init) => {
  const url = String(input.url ?? input)
  if (!url.startsWith('file:')) return web(input, init)
  const bytes = await readFile(fileURLToPath(url))
  return new Response(url.endsWith('.glb') ? bare(bytes) : bytes)
}

await loadHumans({ renderer: { extensions: { has: () => false, get: () => null }, initTexture() {} } })
