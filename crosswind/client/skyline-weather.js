import * as THREE from 'three'
import { night } from './nights.js'

// Keep the indirect light and any thunder on the same clock as the cloud deck. On the worst night
// (rain above 1) the strikes come every 8 to 14 seconds.
export function stormLightningTime(time) {
  if ((night.row.rain ?? 1) > 1) {
    const t = time % 47
    return t - (t >= 33 ? 33 : t >= 19.5 ? 19.5 : t >= 11 ? 11 : 0)
  }
  const t = time % 93.5
  return t - (t >= 83.4 ? 83.4 : t >= 59.2 ? 59.2 : t >= 32.6 ? 32.6 : t >= 9.8 ? 9.8 : -10.1)
}

export function stormFlash(time) {
  // No lightning out of a dry sky.
  if (night.row.rain === 0) return 0
  const t = stormLightningTime(time)
  if (t < 0 || t > 2) return 0
  const pulse = (age, speed) => age < 0 ? 0 : (1 - Math.exp(-age * 33)) * Math.exp(-age * speed)
  return Math.min(1, pulse(t, 5.5) * 1.45 + pulse(t - .32, 3.1) * .53)
}

// Branches are drawn into the spare channel of the noise map. Midpoint
// displacement produces connected forks, with thinner, dimmer outer filaments.
function etchStrike(rgba, size, random) {
  function trace(x0, y0, x1, y1, intensity, depth) {
    const span = Math.hypot(x1 - x0, y1 - y0)
    if (depth > 0 && span > 1.7) {
      const offset = (random() - .5) * .41
      const x = (x0 + x1)/2 + (y0 - y1)*offset
      const y = (y0 + y1)/2 + (x1 - x0)*offset
      trace(x0,y0,x,y,intensity,depth-1)
      trace(x,y,x1,y1,intensity*.987,depth-1)
      if (depth >= 3 && depth <= 7 && intensity > .43 && random() < .41) {
        const side = random() < .5 ? -1 : 1
        trace(x,y,x + span*side*(.24+.57*random()),y - span*(.4+.55*random()),intensity*.45,depth-1)
      }
      return
    }
    for (let j = 0; j < 4; ++j) {
      const x = x0 + (x1-x0)*j/4, y = y0 + (y1-y0)*j/4
      for (let i = Math.floor(y)-2; i <= Math.ceil(y)+2; ++i) {
        for (let k = Math.floor(x)-2; k <= Math.ceil(x)+2; ++k) {
          if (i < 1 || i >= size-1 || k < 1 || k >= size-1) continue
          const d = ((i-y)**2 + (k-x)**2) * 256 / size
          const v = 255 * intensity * (.82*Math.exp(-d*1.77) + .18*Math.exp(-d*.26))
          const index = (i*size + k)*4+3
          rgba[index] = Math.max(rgba[index], v)
        }
      }
    }
  }
  trace(size*.32,size*.92,size*.56,size*.12,1,9)
  trace(size*.32,size*.92,size*.71,size*.71,.35,7)
}

// A tiling density field with independent octave bands. The red and green
// channels advect at different speeds; blue holds the illuminated cloud fringe.
function cloudField(size) {
  let seed = 832719
  const random = () => (seed = (1664525 * seed + 1013904223) >>> 0) / 4294967296
  const field = new Float32Array(size * size * 4)
  const smooth = t => t * t * (3 - 2 * t)
  for (let n = 4, weight = .48; n <= size; n *= 2, weight *= .59) {
    const grid = Float32Array.from({ length: n * n * 3 }, () => random() - .5)
    const scale = n / size
    for (let y = 0; y < size; ++y) {
      const b = y * scale, sy = smooth(b % 1)
      const top = Math.floor(b) * n, bottom = (top + n) % (n * n)
      for (let x = 0; x < size; ++x) {
        const a = x * scale, sx = smooth(a % 1)
        const left = Math.floor(a), right = (left + 1) % n
        for (let k = 0; k < 3; ++k) {
          const lo = grid[(top + left) * 3 + k] * (1 - sx) + grid[(top + right) * 3 + k] * sx
          const hi = grid[(bottom + left) * 3 + k] * (1 - sx) + grid[(bottom + right) * 3 + k] * sx
          field[(y * size + x) * 4 + k] += (lo + (hi - lo) * sy) * weight
        }
      }
    }
  }
  const rgba = Uint8Array.from(field, (v, i) => i % 4 === 3 ? 0 : THREE.MathUtils.clamp((v + .5) * 255, 0, 255))
  etchStrike(rgba, size, random)
  const map = new THREE.DataTexture(rgba, size, size)
  map.wrapS = map.wrapT = THREE.RepeatWrapping
  map.minFilter = THREE.LinearMipmapLinearFilter
  map.magFilter = THREE.LinearFilter
  map.generateMipmaps = true
  map.needsUpdate = true
  return map
}

const vertexShader = /* glsl */ `
  varying vec3 direction;
  void main() {
    direction = position;
    vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.);
    gl_Position = p.xyww;
  }
`

const fragmentShader = /* glsl */ `
  varying vec3 direction;
  uniform sampler2D densityMap;
  uniform float time;
  uniform float flash;
  uniform vec3 haze;
  // The night's own sky: how much of it, its two colours, and how much cloud.
  uniform float own;
  uniform vec3 ownZenith;
  uniform vec3 ownHorizon;
  uniform float clouds;
  void main() {
    vec3 d = normalize(direction);
    float y = max(0.0, d.y);
    // Two decks of ragged clouds, at different apparent heights and velocities.
    vec2 wind = vec2(-.00165, .00057) * time;
    vec2 uv = .16 * d.xz / (.145 + y);
    vec3 curl = texture2D(densityMap, uv * .78 + wind * .42).rgb - .5;
    uv += curl.rg * .115;
    vec3 bank = texture2D(densityMap, uv + wind).rgb;
    vec3 low = texture2D(densityMap, uv * 2.82 + .185 + wind * 2.23).rgb;
    vec3 grain = texture2D(densityMap, uv * 9.2 + low.bg * .135 + wind * 5.7).rgb;
    float density = bank.r * .55 + bank.b * .18 + low.g * .24 + grain.g * .11 - .04;
    float wisps = low.r * .73 + grain.b * .27;

    // A distant break in the downpour behind the clock tower. Keeping the
    // opening low silhouettes the spires without turning the sky milky white.
    vec3 source = normalize(vec3(-.066, .278, -1.));
    float r = length((d - source) * vec3(.93, 1.29, .93));
    vec3 evening = normalize(vec3(.012, .317, 1.));
    float south = length((d - evening) * vec3(.98, 1.2, .98));
    float clearing = exp(-south * south * 7.43);
    float opening = exp(-r * r * 7.7) + .82 * clearing;
    float light = exp(-r * r * 2.8) + .73 * exp(-south * south * 3.);
    float cover = smoothstep(.268, .566, density + y * .16 - opening * .235);
    float rim = texture2D(densityMap, uv + wind - vec2(-.002, .012)).r - bank.r;
    // Night strike: the sky stays well under the lamps and fires, with just
    // enough of a break behind the clock tower to cut its silhouette.
    vec3 zenith = mix(vec3(.006, .010, .020), ownZenith, own);
    vec3 horizon = mix(mix(haze * 1.16, vec3(.060, .078, .115), .56), ownHorizon, own);
    vec3 sky = mix(horizon, zenith, smoothstep(.01, .72, y));
    sky += vec3(.72, .825, 1.) * (.13 * opening + .025 * light);
    vec3 thunder = mix(vec3(.040, .052, .080), vec3(.004, .007, .015),
                       smoothstep(.365, .667, density + y * .06));
    thunder *= clamp(1. + rim * 3.7, .38, 1.62);
    thunder += light * vec3(.018, .022, .030);
    cover *= clouds;
    sky = mix(sky, thunder, cover * .95);
    sky += vec3(.085, .095, .12) * light * cover * (1. - cover);
    float scud = smoothstep(.475, .672, wisps + (.47 - density) * .13) * smoothstep(.10, .6, y);
    sky = mix(sky, thunder * .67, scud * .67 * clouds);
    float flare = exp(-length(d - normalize(vec3(.34,.38,-1.))) * 3.4);
    sky += vec3(.67, .78, 1.) * flash * (.12 + flare * 1.48) * (.57 + bank.g);
    if (flash > .21 && d.z < -.2) {
      vec2 p = d.xy / -d.z;
      float side = mod(floor((time + 2.) * .042), 2.) * 2. - 1.;
      vec2 fork = vec2((p.x * side - .086) * 2.48, (p.y - .165) * 1.67);
      if (all(greaterThan(fork, vec2(.01))) && all(lessThan(fork, vec2(.99)))) {
        float filament = texture2D(densityMap, fork).a;
        float veil = smoothstep(.07,.21,fork.y) * (1.-smoothstep(.66,.94,fork.y));
        sky += vec3(.77,.83,1.) * filament * veil * (1. - .57 * cover) * pow(flash,3.) * 4.2;
      }
    }
    sky *= 1. + clearing * vec3(.068, .065, -.054);
    sky = mix(haze, sky, smoothstep(-.01, .129, d.y));
    gl_FragColor = vec4(sky, 1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`

export function buildStormSky(scene, quality) {
  const uniforms = {
    densityMap: { value: cloudField(quality === 'low' ? 128 : quality === 'medium' ? 256 : 512) },
    time: { value: 0 },
    flash: { value: 0 },
    haze: { value: scene.fog?.color ?? new THREE.Color(0x56647a) },
    own: { value: 0 }, ownZenith: { value: new THREE.Color() }, ownHorizon: { value: new THREE.Color() }, clouds: { value: 1 }
  }
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, vertexShader, fragmentShader, uniforms
  })
  const dome = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 16), material)
  dome.frustumCulled = false
  dome.renderOrder = 98
  dome.name = 'Blackwater / approaching storm'
  scene.add(dome)
  return time => {
    uniforms.time.value = time
    uniforms.flash.value = stormFlash(time)
    const { sky, rain } = night.row
    uniforms.own.value = sky ? 1 : 0
    if (sky) {
      uniforms.ownZenith.value.set(sky[0])
      uniforms.ownHorizon.value.set(sky[1])
    }
    // A dry night clears: a few torn banks are left.
    uniforms.clouds.value = rain === 0 ? .3 : 1
  }
}
