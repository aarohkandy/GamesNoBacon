// Small shared pieces for the Port Meridian set: hewn stone, seeded noise, merged batches.
import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { textured } from './blackout-textures.js'

export const rand = seed => () => (seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 4294967296

export const NOISE = `
float mHash(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
float mNoise(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(mHash(i),mHash(i+vec2(1,0)),f.x), mix(mHash(i+vec2(0,1)),mHash(i+vec2(1,1)),f.x), f.y); }
float mFbm(vec2 p){ return mNoise(p)*.55 + mNoise(p*2.7)*.3 + mNoise(p*7.3)*.15; }
`

// Collects placed, tinted geometries and returns one mesh: one draw call per material.
export function batch() {
  const parts = []
  return {
    /** @param {THREE.BufferGeometry} geometry @param {THREE.Matrix4} matrix @param {THREE.ColorRepresentation} [tint] */
    add(geometry, matrix, tint = 0xffffff) {
      let g = geometry.index ? geometry.toNonIndexed() : geometry.clone()
      g.applyMatrix4(matrix)
      const count = g.attributes.position.count, colour = new THREE.Color(tint)
      const colours = new Float32Array(count * 3)
      for (let i = 0; i < count; i++) colours.set([colour.r, colour.g, colour.b], i * 3)
      g.setAttribute('color', new THREE.BufferAttribute(colours, 3))
      // Scan UVs in metres, projected along the dominant axis of each face.
      const p = g.attributes.position, n = g.attributes.normal, uv = new Float32Array(count * 2)
      for (let i = 0; i < count; i++) {
        const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i))
        const u = ay > ax && ay > az ? p.getX(i) : ax > az ? p.getZ(i) : p.getX(i)
        const v = ay > ax && ay > az ? p.getZ(i) : p.getY(i)
        uv.set([u / 1.7, v / 1.7], i * 2)
      }
      g.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
      parts.push(g)
    },
    mesh(material, name) {
      const merged = mergeGeometries(parts, false)
      for (const part of parts) part.dispose()
      parts.length = 0
      const mesh = new THREE.Mesh(merged, material)
      mesh.name = name
      return mesh
    }
  }
}

export function at(x, y, z, ry = 0, rx = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
  return new THREE.Matrix4().compose(new THREE.Vector3(x, y, z),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(sx, sy, sz))
}

// A dressed stone block with worn, uneven arrises: never a perfect box.
export function block(w, h, d, random, wear = .018) {
  const g = new RoundedBoxGeometry(w, h, d, 1, Math.min(.03, h / 4))
  const p = g.attributes.position, seed = random() * 100
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i)
    const k = Math.sin(x * 13.1 + seed) * Math.sin(y * 17.3 + seed * 2) * Math.sin(z * 11.7 + seed * 3)
    p.setXYZ(i, x + k * wear, y + k * wear * .7, z + k * wear)
  }
  g.computeVertexNormals()
  return g
}

// Wet granite: concrete scan for relief, mica grain, rain film, algae at the tide line.
export function stoneMaterial({ tide = -1.15, wet = 1 } = {}) {
  const { map, normalMap, roughnessMap } = textured('concrete')
  const material = new THREE.MeshStandardMaterial({ map, normalMap, roughnessMap, vertexColors: true, roughness: 1, metalness: 0 })
  material.normalScale.set(1.5, 1.5)
  material.onBeforeCompile = shader => {
    shader.vertexShader = 'varying vec3 vStone;\n' + shader.vertexShader.replace('#include <project_vertex>',
      '#include <project_vertex>\nvStone = (modelMatrix * vec4(transformed,1.)).xyz;')
    shader.fragmentShader = 'varying vec3 vStone;\n' + NOISE + shader.fragmentShader
      .replace('#include <map_fragment>', `#include <map_fragment>
        vec2 sp = vStone.xz + vStone.y*.71;
        float scanGrey = dot(diffuseColor.rgb, vec3(.333));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(scanGrey), .65);
        float grain = mNoise(sp*55.);
        diffuseColor.rgb *= .72 + .56*grain + .5*smoothstep(.83,.97,mNoise(sp*31.+7.));
        diffuseColor.rgb *= .6 + .8*mFbm(sp*.9);
        float algae = smoothstep(${(tide + .35).toFixed(2)}, ${(tide - .1).toFixed(2)}, vStone.y + (mFbm(sp*3.)-.5)*.5);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.012,.019,.008), algae*.92);
        float film = smoothstep(.42,.68,mFbm(vStone.xz*.55+3.))*${wet.toFixed(2)};
        diffuseColor.rgb *= 1. - film*.35;`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        roughnessFactor = clamp(mix(roughnessFactor*.95, .12, film) - algae*.2, .1, 1.);`)
  }
  material.customProgramCacheKey = () => 'meridian-stone' + tide + '/' + wet
  return material
}

// Iron, brass, paint: one scanned-iron material per finish, with its own tarnish.
export function metalMaterial(colour, { metalness = .75, roughness = .55, tarnish = 0x2a1308, amount = .55 } = {}) {
  const { normalMap, roughnessMap } = textured('iron')
  const material = new THREE.MeshStandardMaterial({ color: colour, normalMap, roughnessMap, metalness, roughness, vertexColors: true })
  const stain = new THREE.Color(tarnish)
  material.onBeforeCompile = shader => {
    shader.uniforms.stain = { value: stain }
    shader.vertexShader = 'varying vec3 vMetal;\n' + shader.vertexShader.replace('#include <project_vertex>',
      '#include <project_vertex>\nvMetal = (modelMatrix * vec4(transformed,1.)).xyz;')
    shader.fragmentShader = 'uniform vec3 stain;\nvarying vec3 vMetal;\n' + NOISE + shader.fragmentShader
      .replace('#include <map_fragment>', `#include <map_fragment>
        vec2 mp = vec2(vMetal.x+vMetal.z, vMetal.y);
        float patch_ = smoothstep(.48,.7,mFbm(mp*3.1));
        float run = smoothstep(.62,.85,mNoise(vec2(mp.x*16., mp.y*1.1)))*smoothstep(.3,.6,mNoise(mp*2.));
        float spoil = clamp(patch_+run*.7,0.,1.)*${amount.toFixed(2)};
        diffuseColor.rgb = mix(diffuseColor.rgb*(.8+.4*mNoise(mp*24.)), stain, spoil);`)
      .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>
        metalnessFactor *= 1. - spoil*.8;
        roughnessFactor = clamp(roughnessFactor + spoil*.35, .08, 1.);`)
  }
  material.customProgramCacheKey = () => 'meridian-metal' + amount
  return material
}
