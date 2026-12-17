import * as THREE from 'three'
import { waterfrontSky } from './waterfrontSky'

type Context = CanvasRenderingContext2D
type Pane = [x: number, y: number, z: number, w: number, h: number, yaw: number, tile: number]

function quad(ctx: Context, color: string, coords: number[]) {
  ctx.fillStyle = color
  ctx.beginPath()
  for (let i = 0; i < coords.length; i += 2) ctx.lineTo(coords[i], coords[i + 1])
  ctx.closePath()
  ctx.fill()
}

/** A set of little rooms behind the street glazing. The geometry carries
 * the exterior mullions; these paintings carry the recess and reflections. */
function windowAtlas() {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 1024
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('The waterfront window atlas requires Canvas 2D.')
  // Short horizontal bands keep the room paintings in the same printed style
  // as the signage, with transparent layers for the reflected sky.
  const gradient = (y0: number, y1: number, top: string, bottom: string) => {
    const channels = (hex: string) => [1, 3, 5, 7].map(i => parseInt(hex.slice(i, i + 2) || 'ff', 16))
    const a = channels(top)
    const b = channels(bottom)
    const n = 72
    for (let j = 0; j < n; j++) {
      const y = Math.round(y0 + (y1 - y0) * j / n)
      const next = Math.round(y0 + (y1 - y0) * (j + 1) / n)
      const [r, g, b0, alpha] = a.map((c, index) => Math.round(c + (b[index] - c) * j / (n - 1)))
      ctx.fillStyle = 'rgba(' + [r, g, b0, alpha / 255].join(',') + ')'
      ctx.fillRect(0, y, 256, next - y)
    }
  }
  for (let i = 0; i < 8; i++) {
    ctx.save()
    ctx.translate(i % 4 * 256, Math.floor(i / 4) * 512)
    ctx.beginPath()
    ctx.rect(0, 0, 256, 512)
    ctx.clip()
    const warm = [1, 3, 5].includes(i)
    const night = i === 0 || i === 6
    const frame = warm ? '#633f34' : '#163440'
    const accent = warm ? '#ffd18f' : '#92dbd7'
    const line = warm ? '#c9784f' : '#386c78'
    const depth = warm ? '#813f2e' : '#163a46'
    const back = warm ? '#ffbe76' : night ? '#316378' : '#598b92'
    gradient(0, 512, back, depth)
    // Perspective of the ceiling, reveals and recessed sill.
    quad(ctx, frame, [0, 0, 256, 0, 214, 82, 42, 82])
    quad(ctx, line, [0, 0, 42, 82, 42, 422, 0, 512])
    quad(ctx, depth, [256, 0, 214, 82, 214, 422, 256, 512])
    quad(ctx, frame, [42, 422, 214, 422, 256, 512, 0, 512])
    ctx.fillStyle = accent
    ctx.fillRect(52, 77, 151, 5)
    if (i === 1 || i === 6 || i === 3) {
      // Pendant shades with warm casings and a pool on the back wall.
      const cx = i === 3 ? 166 : 110
      ctx.fillStyle = warm ? '#fff2b50f' : '#c1f8ed0b'
      for (let r = 120; r > 0; r -= 5) {
        ctx.beginPath()
        ctx.arc(cx, 161, r, 0, Math.PI * 2)
        ctx.fill()
      }
      ctx.fillStyle = frame
      ctx.fillRect(cx - 2, 36, 4, 92)
      quad(ctx, frame, [cx - 16, 115, cx + 16, 115, cx + 42, 151, cx - 42, 151])
      ctx.fillStyle = '#fff7c8'
      ctx.fillRect(cx - 41, 151, 82, 10)
    }
    if ([2, 3, 5, 7].includes(i)) {
      const base = i === 3 ? 130 : 214
      for (let j = 0; j < 3; j++) {
        const y = base + j * 55
        ctx.fillStyle = frame
        ctx.fillRect(45, y, 166, 8)
        for (let col = 0; col < 13; col++) {
          const h = 18 + (j * 12 + col * 17 + i * 9) % 24
          ctx.fillStyle = [depth, line, frame, warm ? '#b85b33' : '#35505c'][col % 4]
          ctx.fillRect(51 + col * 12, y - h, 9, h)
        }
      }
    }
    if (i === 0 || i === 4 || i === 5 || i === 7) {
      for (let j = 0; j < (i === 4 ? 17 : 7); j++) {
        ctx.fillStyle = frame
        ctx.fillRect(10, 20 + j * 13, 236, 5)
        ctx.fillStyle = line
        ctx.fillRect(10, 25 + j * 13, 236, 3)
      }
    }
    ctx.fillStyle = frame
    ctx.fillRect(21, 363, 214, 16)
    ctx.fillRect(32, 376, 10, 74)
    ctx.fillRect(211, 376, 10, 74)
    if (i === 1 || i === 4 || i === 7) {
      const x = i === 1 ? 143 : 75
      quad(ctx, frame, [x - 20, 319, x + 20, 319, x + 14, 363, x - 14, 363])
      for (let j = 0; j < 5; j++) {
        const a = j * 0.56 - 1.12
        ctx.beginPath()
        ctx.ellipse(x + 24 * Math.sin(a), 320 - 28 * Math.cos(a), 8, 34, a, 0, 2 * Math.PI)
        ctx.fill()
      }
    } else {
      ctx.fillStyle = depth
      ctx.fillRect(114, 336, 67, 26)
      ctx.fillStyle = frame
      ctx.fillRect(121, 318, 55, 17)
      ctx.fillRect(56, 352, 45, 11)
    }
    // Fine mineral runs below the lintel and darker sediment on the sill.
    // The sky and the opposite arcade are projected at view time.
    gradient(0, 512, warm ? '#7acdd512' : '#84bcce24', '#08243127')
    gradient(410, 512, '#091e2800', '#04192391')
    for (let j = 0; j < 43; j++) {
      const x = 10 + (j * 37 + i * 83) % 235
      const run = 7 + (j * 73 + i * 21) % 89
      ctx.fillStyle = j % 3 === 0 ? '#e7f6ea0b' : '#0b263212'
      ctx.fillRect(x, 12, j % 5 === 0 ? 2 : 1, run)
      ctx.fillStyle = '#dfe8cc20'
      ctx.fillRect(x, 486 - (j * 13 + i * 3) % 17, 1 + j % 2, 1)
    }
    for (let j = 0; j < 4; j++) {
      ctx.fillStyle = '#16273524'
      ctx.fillRect(8 + j * 3, 9, 4, 494)
      ctx.fillRect(246 - j * 3, 9, 4, 494)
    }
    ctx.lineWidth = 16
    ctx.strokeStyle = '#112832'
    ctx.strokeRect(0, 0, 256, 512)
    ctx.lineWidth = 3
    ctx.strokeStyle = line
    ctx.strokeRect(12, 12, 232, 488)
    ctx.restore()
  }
  const map = new THREE.CanvasTexture(canvas)
  map.colorSpace = THREE.SRGBColorSpace
  map.anisotropy = 4
  return map
}

// The painted interiors stay behind the glass as the player moves. Each
// reflection is anchored to a virtual facing street, so neighbouring panes
// share a common skyline even when their interior atlas tiles differ.
const paneVaryings = /* glsl */ `
  varying vec3 vPaneWorld;
  varying vec3 vPaneNormal;
`
const glass = /* glsl */ `
  vec3 paneNormal = normalize(vPaneNormal);
  vec3 paneSide = vec3(paneNormal.z,0.,-paneNormal.x);
  vec3 paneView = normalize(cameraPosition-vPaneWorld);
  float face = clamp(dot(paneView,paneNormal),0.,1.);
  vec2 grid = vec2(4.,2.);
  vec2 paneTile = floor(vMapUv*grid);
  vec2 paneUV = fract(vMapUv*grid);
  vec2 edgeUV = min(paneUV,1.-paneUV)*vec2(1.,2.);
  float margin = min(edgeUV.x,edgeUV.y);
  float coating = smoothstep(.035,.059,margin);
  vec2 shift = vec2(dot(paneView,paneSide),paneView.y)*vec2(.078,.049);
  shift *= smoothstep(.041,.225,margin)/max(.62,face);
  vec2 roomUV = clamp(paneUV-shift,vec2(.011,.0055),vec2(.989,.9945));
  vec3 room = texture2D(map,(paneTile+roomUV)/grid).rgb;

  vec3 reflected = reflect(-paneView,paneNormal);
  vec3 sky = waterfrontSky(reflected);
  vec3 opposite = vPaneWorld + reflected*(14./max(.31,face));
  vec2 frontage = vec2(dot(opposite,paneSide),opposite.y);
  float block = floor(frontage.x/11.6);
  float variation = fract(.574*block+.132*block*block+.37);
  float roof = 6.55+variation*9.2;
  vec2 cell = abs(fract(frontage*vec2(.425,.288))-.5);
  float bays = 1.-smoothstep(.22,.355,max(cell.x,cell.y));
  float nearRoof = smoothstep(roof-.325,roof+.325,frontage.y);
  vec3 building = mix(vec3(.025,.062,.083),vec3(.143,.239,.286),bays);
  building += vec3(.095,.045,.016)*(1.-smoothstep(.05,.29,abs(frontage.y-roof+.48)));
  vec3 exterior = mix(building,sky,nearRoof);
  exterior = mix(vec3(.048,.069,.081),exterior,smoothstep(-.32,.1,frontage.y));
  float fresnel = .135+.51*pow(1.-face,3.);
  float gasket = 1.-smoothstep(.025,.092,margin);
  vec3 tinted = mix(room*vec3(.88,.944,.973),exterior,fresnel);
  tinted += vec3(.13,.173,.183)*gasket;
  diffuseColor.rgb *= mix(room,tinted,coating);
`

function windowMaterial() {
  const map = windowAtlas()
  const material = new THREE.MeshBasicMaterial({ map })
  material.onBeforeCompile = shader => {
    shader.vertexShader = paneVaryings + shader.vertexShader.replace('#include <begin_vertex>', `
      #include <begin_vertex>
      vPaneWorld = (modelMatrix*vec4(position,1.)).xyz;
      vPaneNormal = mat3(modelMatrix)*normal;
    `)
    shader.fragmentShader = paneVaryings + waterfrontSky + shader.fragmentShader.replace('#include <map_fragment>',glass)
  }
  material.addEventListener('dispose',()=>map.dispose())
  return material
}

export function districtLight() {
  const panes: Pane[] = []
  const points: number[] = []
  const pools: number[] = []
  const poolColor: number[] = []
  const poolIndices: number[] = []
  const tint = new THREE.Color()
  function pane(...window: Pane) { panes.push(window) }

  /** Soft baked radiance, rendered together without per-pixel light loops.
   * Horizontal patches kiss the ground. Vertical ones frame the neon signs. */
  function pool(x: number, y: number, z: number, rx: number, rz: number, color: number, power: number, vertical = false) {
    const start = pools.length / 3
    const sides = 20
    tint.setHex(color)
    pools.push(x, y, z)
    poolColor.push(tint.r, tint.g, tint.b, power)
    for (let r = 0; r < 5; r++) {
      const u = [0.21, 0.4, 0.6, 0.8, 1][r]
      const alpha = [0.85, 0.51, 0.21, 0.056, 0][r] * power
      for (let i = 0; i < sides; i++) {
        const t = i * 2 * Math.PI / sides
        const dz = rz * u * Math.sin(t)
        pools.push(x + rx * u * Math.cos(t), vertical ? y + dz : y, vertical ? z : z + dz)
        poolColor.push(tint.r, tint.g, tint.b, alpha)
        const a = start + 1 + r * sides + i
        const b = start + 1 + r * sides + (i + 1) % sides
        if (r === 0) poolIndices.push(start, b, a)
        else poolIndices.push(a - sides, b, a, a - sides, b - sides, b)
      }
    }
  }
  function bulb(x: number, y: number, z: number) {
    points.push(x, y, z)
  }
  function finish(scene: THREE.Scene) {
    const positions: number[] = []
    const uvs: number[] = []
    for (const [x, y, z, w, h, yaw, tile] of panes) {
      const dx = Math.cos(yaw) * w
      const dz = -Math.sin(yaw) * w
      for (const index of [0, 1, 2, 2, 1, 3]) {
        const u = index % 2
        const v = index >> 1
        positions.push(x + dx * (u - 0.5), y + h * (v - 0.5), z + dz * (u - 0.5))
        uvs.push((tile % 4 * 256 + 3 + u * 250) / 1024, 1 - (Math.floor(tile / 4) * 512 + 3 + (1 - v) * 506) / 1024)
      }
    }
    const glazing = new THREE.BufferGeometry()
    glazing.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
    glazing.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
    glazing.computeVertexNormals()
    const windows = new THREE.Mesh(glazing, windowMaterial())
    windows.name = 'Waterfront / window recesses'
    scene.add(windows)

    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pools, 3))
    geo.setAttribute('color', new THREE.Float32BufferAttribute(poolColor, 4))
    geo.setIndex(poolIndices)
    const glow = new THREE.MeshBasicMaterial({
      vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide, forceSinglePass: true,
    })
    const washes = new THREE.Mesh(geo, glow)
    washes.name = 'Waterfront / radiance'
    scene.add(washes)

    // Perspective-correct point sprites add a soft halo around the street globes.
    const n = 64
    const rgba = new Uint8Array(n * n * 4)
    for (let i = 0; i < n * n; i++) {
      const r = Math.hypot(i % n - 31.5, Math.floor(i / n) - 31.5) / 32
      rgba.set([255, 255, 255, Math.round(255 * Math.max(0, 1 - r) ** 2.8)], 4 * i)
    }
    const map = new THREE.DataTexture(rgba, n, n)
    map.magFilter = THREE.LinearFilter
    map.needsUpdate = true
    const clouds = new THREE.BufferGeometry()
    clouds.setAttribute('position', new THREE.Float32BufferAttribute(points, 3))
    const glints = new THREE.Points(clouds, new THREE.PointsMaterial({
      color: 0xffbd69, map, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      size: 4.25, opacity: 0.62, fog: false,
    }))
    glints.name = 'Waterfront / lantern halos'
    scene.add(glints)
  }
  return { finish, pool, pane, bulb }
}
