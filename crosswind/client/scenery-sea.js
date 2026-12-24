import * as THREE from 'three'
import { quayFootprints as capeIslandFootprints } from './scenery-harbour.js'
import { moorings, waves } from './scenery-moorings.js'

// Signed distance to the skerries, in metres, folded into one 64 KiB map.
// The water uses this for shelf colour, broken surf and rough sky occlusion.
function shorelineMap() {
  const size = 256, span = 448
  const data = new Uint8Array(size * size).fill(255)
  for (const [x, z, a, b, yaw] of capeIslandFootprints) {
    const c = Math.cos(yaw), s = Math.sin(yaw)
    const inner = Math.min(a, b)
    const extent = (Math.max(a, b) + 45) * size / span
    const cx = (.5 + x / span) * size, cz = (.5 + z / span) * size
    const minX = Math.max(0, Math.floor(cx - extent)), maxX = Math.min(size, Math.ceil(cx + extent))
    const minZ = Math.max(0, Math.floor(cz - extent)), maxZ = Math.min(size, Math.ceil(cz + extent))
    for (let j = minZ; j < maxZ; j++) {
      for (let i = minX; i < maxX; i++) {
        const dx = (i + .5 - cx) * span / size, dz = (j + .5 - cz) * span / size
        const u = (dx * c + dz * s) / a
        const w = (dz * c - dx * s) / b
        // Wharves are square cut.
        const edge = (Math.max(Math.abs(u), Math.abs(w)) - 1) * inner
        const index = j * size + i
        data[index] = Math.min(data[index], Math.max(0, Math.round(128 + edge * 4)))
      }
    }
  }
  const map = new THREE.DataTexture(data, size, size, THREE.RedFormat)
  map.name = 'Cape Solis / soundings'
  map.magFilter = map.minFilter = THREE.LinearFilter
  map.needsUpdate = true
  return map
}

const seaVertex = `
  uniform float time;
  uniform vec4 waves[${waves.length}];
  varying vec3 world;
  varying vec2 slope;
  void main() {
    world = (modelMatrix * vec4(position, 1.)).xyz;
    slope = vec2(0.);
    for (int i = 0; i < ${waves.length}; i++) {
      vec4 w = waves[i];
      float phase = dot(world.xz, w.xy) - time * w.z;
      world.y += w.w * sin(phase);
      slope += w.w * cos(phase) * w.xy;
    }
    gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.);
  }
`

const seaFragment = `
  uniform sampler2D weather;
  uniform sampler2D shoreline;
  uniform vec4 moorings[${moorings.length}];
  uniform float time;
  uniform vec3 mist;
  uniform vec3 horizon;
  uniform vec3 seaHigh;
  uniform float seaLight;
  uniform float glow;
  uniform vec3 lampAt[4];
  uniform vec3 lampTint[4];
  uniform vec3 sun;
  varying vec3 world;
  varying vec2 slope;

  float shoreAt(vec2 p) {
    return (texture2D(shoreline, p / 448. + .5).r * 255. - 128.) * .25;
  }
  float softEdge(float width, float distance, float feather) {
    return 1. - smoothstep(width - feather, width + feather, distance);
  }

  // Project the reflected view ray through the local broadside plane. Only
  // pixels inside each vessel's projected strip need the finer silhouette.
  void fleet(inout vec3 water, inout float foam, vec2 p, vec2 ray, float lift,
             vec2 noise, float turbulence) {
    vec2 across = vec2(-ray.y, ray.x);
    for (int i = 0; i < ${moorings.length}; i++) {
      vec4 boat = moorings[i];
      vec2 delta = boat.xy - p;
      float lateral = dot(delta, across);
      float along = dot(delta, ray);
      float loa = length(boat.zw);
      if (abs(lateral) > 1.2 * loa || along < -1.4 * loa) continue;
      vec2 axis = boat.zw / loa;
      vec2 local = vec2(dot(-delta, axis), dot(-delta, vec2(-axis.y, axis.x))) / loa;
      float wash = abs(local.y) + noise.x * .021;
      float stern = -local.x;
      float keel = length(local * vec2(1.6, 4.35));
      float shadow = 1. - smoothstep(.5, 1.34, keel);
      water *= 1. - .63 * shadow;
      float side = softEdge(.056, abs(keel - .77 - .09 * noise.y), .08);
      float feather = softEdge(.038, abs(wash - .148 - stern * .174), .066);
      feather *= smoothstep(.21, .52, stern) * (1. - smoothstep(.53, 1.35, stern));
      foam = max(foam, (.62 * side + .55 * feather) * turbulence);
      // A plane parallel to the keel, reduced in width when seen end-on.
      float span = max(.28, abs(dot(axis, across)));
      float h = along * lift / loa;
      if (h < -.09 || h > 1.68) continue;
      float height = h + noise.y * (.075 + .18 * h);
      float x = abs(lateral / loa + noise.x * (.068 + .29 * h));
      float hull = softEdge(.49 * span, x, .065) * softEdge(.086, abs(height - .062), .04);
      float sailWidth = max(.013, (.482 - height * .365) * span);
      float sail = softEdge(sailWidth, x, .063) * smoothstep(.08, .24, height)
                 * (1. - smoothstep(.86, 1.38, height));
      water = mix(water, vec3(.009, .037, .052), hull * .76);
      water = mix(water, vec3(.73, .79, .76), sail * (.15 + .45 * turbulence));
    }
  }
  void main() {
    vec3 eye = cameraPosition - world;
    float range = length(eye);
    eye /= range;
    vec2 p = world.xz;
    float run = max(.001, length(eye.xz));
    vec2 ray = -eye.xz / run;
    float lift = eye.y / run;
    // Two crossing ripples ride the low-frequency swell. The noise texture
    // packs height in red and periodic central differences in green/blue.
    vec2 wind = vec2(.013, -.005) * time;
    vec4 a = texture2D(weather, p * vec2(.027, .012) - wind);
    vec2 oblique = vec2(.81 * p.x + .587 * p.y, -.587 * p.x + .81 * p.y);
    vec4 b = texture2D(weather, oblique * vec2(.061, .026) + wind.yx + a.r * .042);
    vec2 n = (a.gb - .5) + mat2(.81, .587, -.587, .81) * (b.gb - .5) * .74;
    float chop = .59 * a.r + .41 * b.r;
    #ifndef SIMPLE_SEA
      vec4 c = texture2D(weather, p * vec2(.129, .046) - wind * 2.3 + n * .021);
      n += (c.gb - .5) * .423;
      chop = mix(chop, c.r, .16);
    #endif
    vec2 gradient = slope + vec2(.415, .286) * n;
    vec3 normal = normalize(vec3(-gradient.x, 1., -gradient.y));
    float facing = clamp(dot(normal, eye), .016, 1.);
    float fresnel = .035 + .81 * pow(1. - facing, 5.);
    vec3 reflected = reflect(-eye, normal);
    float sunDot = clamp(dot(reflected, sun), 0., 1.);
    float ripple = clamp(.5 + 1.35 * n.x - .78 * n.y, 0., 1.);
    float islands = shoreAt(p);
    vec2 beacon = vec2(-48., -26.5);
    float pier = length(p - beacon) - 8.41;
    float quay = length(max(abs(p) - vec2(36.), vec2(0.))) - 2.52;
    float shore = min(islands, min(pier, quay));
    float shelf = 1. - smoothstep(1., 17., shore + (a.r - .5) * 7.);
    float breakers = (chop - .49) * 5.5 + .58 * sin(2.56 * shore + time * 1.64);
    float front = abs(shore - 1.16 - breakers);
    float turbulence = smoothstep(.32, .685, chop + .19 * n.y);
    float foam = softEdge(.64, front, .79) * (.18 + .78 * turbulence);
    foam += .46 * (1. - smoothstep(.14, 1.61, abs(shore))) * ripple;
    // Distorted hillside silhouettes terminate the bright horizon reflection.
    vec2 displaced = p + n * 6. + ray * (chop - .5) * 9.;
    float coast = 1. - smoothstep(-2.2, 3., shoreAt(displaced + ray * 8.) + lift * 6.);
    coast = max(coast, .87 * (1. - smoothstep(-4., 2., shoreAt(displaced + ray * 23.) + lift * 18.)));
    #ifndef SIMPLE_SEA
      coast = max(coast, .71 * (1. - smoothstep(-6., 3., shoreAt(displaced + ray * 46.) + lift * 34.)));
    #endif
    vec3 sky = mix(horizon, seaHigh, smoothstep(.03, .63, reflected.y));
    sky = mix(sky, vec3(.063, .13, .132) * seaLight, coast * .91);
    vec3 deep = mix(vec3(.012, .022, .028), vec3(.035, .056, .064), smoothstep(.29, .71, a.r));
    vec3 sea = mix(deep, vec3(.05, .085, .078), shelf * .89);
    sea *= (.71 + .45 * ripple + .28 * (chop - .45)) * seaLight;
    sea = mix(sea, sky, fresnel * .72);
    vec2 toTower = beacon - p;
    float h = dot(toTower, ray) * lift + n.y * 2.9;
    float u = abs(dot(toTower, vec2(ray.y, -ray.x)) + n.x * (.9 + .33 * h));
    float wall = softEdge(7., u, 1.) * softEdge(3.2, abs(h - 3.2), 1.);
    float tower = softEdge(max(1.65, 3.3 - .068 * h), u, .72) * softEdge(8.9, abs(h - 15.7), 1.22);
    vec3 whitewash = mix(vec3(.3, .28, .25), vec3(.2, .045, .03), softEdge(1.38, abs(h - 14.4), .49));
    sea = mix(sea, vec3(.134, .135, .122), .43 * wall);
    sea = mix(sea, whitewash, .44 * tower * (.44 + .61 * ripple));
    fleet(sea, foam, p, ray, lift, n, turbulence);
    // Broad glare plus small white facets at the tops of the broken swells.
    float sparkle = smoothstep(.76, .94, .55 * a.g + .45 * b.b + .43 * (chop - .47));
    float glint = .76 * pow(sunDot, 36.) + 2.3 * pow(sunDot, 415.);
    float lace = smoothstep(.61, .748, chop) * smoothstep(.72, .99, ripple);
    sea += vec3(.75, .5, .34) * (glint + 1.26 * sparkle + .33 * lace) * glow;
    sea = mix(sea, vec3(.42, .46, .48) * seaLight, clamp(foam, 0., .93));
    // A lamp or a flare over the water lays a broken path towards the eye: tight across, long in depth.
    for (int i = 0; i < 4; i++) {
      vec3 to = normalize(lampAt[i] - world);
      vec2 aside = vec2(reflected.x, reflected.z) - to.xz * length(reflected.xz) / max(.001, length(to.xz));
      float across = dot(aside, vec2(-to.z, to.x)) / max(.001, length(to.xz));
      float deep = reflected.y - to.y;
      sea += lampTint[i] * exp(-across * across * 900. - deep * deep * 14.) * (.35 + ripple);
    }
    sea = mix(sea, mist, smoothstep(43., 218., range));
    gl_FragColor = vec4(sea, 1.);
    #include <colorspace_fragment>
  }
`

export function buildSea(scene, quality, level, weather) {
  const low = quality === 'low'
  const divisions = low ? 48 : quality === 'medium' ? 76 : 94
  const geometry = new THREE.PlaneGeometry(276, 276, divisions, divisions)
  // Stretch only the outermost ring to meet the sky beyond the island chain.
  const p = geometry.attributes.position
  for (let i = 0; i < p.count; i++) {
    if (Math.abs(p.getX(i)) >= 138) p.setX(i, 320 * Math.sign(p.getX(i)))
    if (Math.abs(p.getY(i)) >= 138) p.setY(i, 320 * Math.sign(p.getY(i)))
  }
  const uniforms = {
    ...weather,
    waves: { value: waves.map(w => new THREE.Vector4(w.x, w.z, w.speed, w.height)) },
    moorings: { value: moorings.map(({ x, z, length, yaw }) =>
      new THREE.Vector4(x, z, length * Math.sin(yaw), length * Math.cos(yaw))) },
    shoreline: { value: shorelineMap() }
  }
  const water = new THREE.Mesh(geometry, new THREE.ShaderMaterial({
    uniforms,
    defines: low ? { SIMPLE_SEA: 1 } : {},
    vertexShader: seaVertex,
    fragmentShader: seaFragment
  }))
  water.name = 'The strait'
  water.rotation.x = -Math.PI / 2
  water.position.y = level
  // Draw after the opaque town and islands so obscured water costs no shading.
  water.renderOrder = 12
  scene.add(water)
}
