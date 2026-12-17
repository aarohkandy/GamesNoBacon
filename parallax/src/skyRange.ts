import * as THREE from 'three'

const tau = 2 * Math.PI

// Periodic noise keeps the mountain chains continuous around the entire harbor.
function ridges(angle: number, count: number, seed: number) {
  const x = angle * count / tau
  const hash = (i: number) => {
    const n = Math.sin(((i % count + count) % count) * 68.329 + seed * 72.31) * 8247.357
    return n - Math.floor(n)
  }
  const t = x - Math.floor(x)
  return hash(Math.floor(x)) * (1 - t) + hash(Math.floor(x) + 1) * t
}

function peak(angle: number, azimuth: number, width: number) {
  const arc = Math.acos(THREE.MathUtils.clamp(Math.cos(angle - azimuth), -1, 1))
  return Math.max(0, 1 - arc / width) ** 1.35
}

function outline(angle: number, layer: number) {
  const shape = ridges(angle, 13, layer + 3) * .43 + ridges(angle, 31, layer + 8) * .29
    + ridges(angle, 79, layer + 14) * .15 + ridges(angle, 193, layer) * .083
    + ridges(angle, 467, layer + 7) * .047
  if (layer === 0) {
    return .035 + shape * .137
      + .161 * peak(angle, -1.51, .41) + .09 * peak(angle, -.39, .33)
      + .128 * peak(angle, 1.11, .52) + .18 * peak(angle, 2.87, .47)
  }
  if (layer === 1) return .012 + shape * .132 + .036 * peak(angle, -1.87, .5)
  return .005 + shape * .078
}

const rangeVertex = /* glsl */`
  varying float height;
  varying vec3 ridge;
  void main() {
    height = position.y / 540.;
    ridge = position;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
  }
`

const rangeFragment = /* glsl */`
  varying float height;
  varying vec3 ridge;
  uniform vec3 shade;
  uniform vec3 light;
  uniform vec3 haze;
  uniform float snowLine;
  uniform sampler2D weather;
  void main() {
    vec3 normal = normalize(cross(dFdx(ridge),dFdy(ridge)));
    if(normal.y < 0.) normal = -normal;
    // Vary side-light across each fold, even on the backlit face of the peak.
    vec3 tangent = normalize(vec3(-ridge.z,0.,ridge.x));
    float fold = dot(normal, tangent);
    float phi = atan(ridge.x,-ridge.z);
    float vein = texture2D(weather,vec2(phi*118.4 + .034*ridge.y, .027*ridge.y)/256.).g;
    float shine = smoothstep(-.15,.78,fold+.088*normal.y+.56*(vein-.5));
    vec2 p = ridge.xz*.31 + ridge.y*.19;
    float grain = texture2D(weather,p/256.).r;
    vec3 color = mix(shade,light,shine*(.78+.19*grain));
    float cap = smoothstep(snowLine-.008,snowLine+.008,
      height + .06*(normal.y-.63) + .034*(grain-.5) + .046*(vein-.5) + .009*sin(phi*27.));
    vec3 snow = mix(vec3(.294,.289,.442),vec3(1.,.759,.603),shine);
    color = mix(color,snow*(.91+.175*vein),.97*cap);
    color = mix(color,haze,.68*(1.-smoothstep(.0,.123,height)));
    gl_FragColor = vec4(color,1.);
    #include <colorspace_fragment>
  }
`

export function createRanges(weather: THREE.DataTexture) {
  const group = new THREE.Group()
  group.name = 'Chorus Range'
  const palette = [
    [0x8c7896, 0xe7a893, 0xffc29c],
    [0x615d80, 0xb47880, 0xef9e82],
    [0x374769, 0x705b78, 0x6c6681],
  ]
  for (let layer = 0; layer < 3; layer++) {
    const columns = [1024, 768, 768][layer]
    const rows = [9, 5, 2][layer]
    const positions: number[] = []
    const faces: number[] = []
    const distance = 540 - layer * 93
    for (let j = 0; j <= rows; j++) {
      const descent = (j / rows) ** 1.23
      for (let i = 0; i < columns; i++) {
        const angle = tau * i / columns
        const valley = ridges(angle, 96, 51 + layer) - .5
        const bend = (ridges(angle, 15, layer) - .5) * descent * .105
          + (ridges(angle, 33, layer + 19) - .5) * descent * .042
          + .067 * Math.sin(7.8 * (angle + 1.51)) * descent
        const depth = ridges(angle + bend * .36, 241, layer + 6) - .5
        const radial = distance * (1 - descent * .152 + valley * .036 + depth * .009)
        const summit = outline(angle, layer)
        const h = summit * (1 - descent) - descent * .02
          + Math.sin(Math.PI * descent) * (.034 * valley + .024 * depth)
        positions.push(Math.sin(angle + bend) * radial, h * distance, -Math.cos(angle + bend) * radial)
        if (j > 0) {
          const left = j * columns + i
          const right = j * columns + (i + 1) % columns
          faces.push(left - columns, left, right, left - columns, right, right - columns)
        }
      }
    }
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
    geometry.setIndex(faces)
    const [shade, light, haze] = palette[layer]
    const material = new THREE.ShaderMaterial({
      vertexShader: rangeVertex,
      fragmentShader: rangeFragment,
      uniforms: {
        shade: { value: new THREE.Color(shade) }, light: { value: new THREE.Color(light) },
        haze: { value: new THREE.Color(haze) }, snowLine: { value: layer === 0 ? .135 : .28 },
        weather: { value: weather },
      },
      side: THREE.DoubleSide,
    })
    const range = new THREE.Mesh(geometry, material)
    range.name = ['Glacier', 'Tidelands', 'Breakwater'][layer]
    range.renderOrder = 12 - layer
    group.add(range)
  }
  return group
}
