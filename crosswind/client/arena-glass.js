// Window glass for Cape Solis. Behind each pane the eye's ray is carried on into a room: a bonded floor
// stacked with sacks and iron columns, or somebody's kitchen with a curtain half drawn. Old glass, so
// every light of it throws the dawn sky back at its own slight angle.
import * as THREE from 'three'
import { night } from './nights.js'

// The share of rooms with a lamp burning, and how bright a sky the panes throw back: a few by day, most
// streets awake on the two nights the quay is fought over.
const hours = { day: [.07, 1], Thursday: [.55, .4], Friday: [.55, .55] }

/** panes: { corners: [bl, br, tr, tl], w, h, seed, kind, lamp } with kind 0 home, 1 store, 4 open; a room is lit when the hour's share passes its lamp. */
export function glazing(panes) {
  const position = [], normal = [], at = [], box = [], lamps = [], index = []
  const a = new THREE.Vector3(), u = new THREE.Vector3(), v = new THREE.Vector3()
  for (const pane of panes) {
    const n = position.length / 3
    const [bl, br, , tl] = pane.corners
    u.fromArray(br).sub(a.fromArray(bl))
    v.fromArray(tl).sub(a)
    u.cross(v).normalize()
    for (const [i, corner] of pane.corners.entries()) {
      position.push(...corner)
      normal.push(u.x, u.y, u.z)
      at.push(i === 1 || i === 2 ? 1 : 0, i > 1 ? 1 : 0)
      box.push(pane.w, pane.h, pane.seed, pane.kind)
      lamps.push(pane.lamp)
    }
    index.push(n, n + 1, n + 2, n, n + 2, n + 3)
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3))
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(at, 2))
  geometry.setAttribute('paneBox', new THREE.Float32BufferAttribute(box, 4))
  geometry.setAttribute('paneLamp', new THREE.Float32BufferAttribute(lamps, 1))
  geometry.setIndex(index)
  const uniforms = { paneLit: { value: hours.day[0] }, paneSky: { value: hours.day[1] } }
  const material = new THREE.MeshStandardMaterial({ color: 0x000000, roughness: 1 })
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, uniforms)
    shader.vertexShader = `
      attribute float paneLamp;
      varying float vLamp;
      attribute vec4 paneBox;
      varying vec3 paneWorld;
      varying vec3 paneAxis;
      varying vec2 paneAt;
      varying vec4 vPane;
    ` + shader.vertexShader.replace('#include <project_vertex>', `
      #include <project_vertex>
      paneWorld = (modelMatrix * vec4(transformed, 1.)).xyz;
      paneAxis = mat3(modelMatrix) * objectNormal;
      paneAt = uv;
      vPane = paneBox;
      vLamp = paneLamp;
    `)
    shader.fragmentShader = `
      varying vec3 paneWorld;
      varying vec3 paneAxis;
      varying vec2 paneAt;
      varying vec4 vPane;
      varying float vLamp;
      uniform float paneLit, paneSky;
      float paneRand(float n) { return fract(sin(n * 91.3458) * 47453.5453); }
    ` + shader.fragmentShader.replace('#include <emissivemap_fragment>', `
      #include <emissivemap_fragment>
      {
        vec3 N = normalize(paneAxis), V = normalize(cameraPosition - paneWorld);
        vec3 T = vec3(N.z, 0., -N.x);
        float W = vPane.x, H = vPane.y, seed = vPane.z * 97. + 1.;
        float kind = floor(vPane.w + .5);
        float store = step(.5, mod(kind, 2.)) * step(kind, 3.5), lit = step(vLamp, paneLit) * step(kind, 3.5);
        // No two lamps alike: paraffin, gas, a bare bulb.
        float burn = .4 + 1.25 * paneRand(seed + 20.);
        vec3 warm = mix(vec3(1., .5, .16), vec3(1., .72, .42), paneRand(seed + 21.));
        vec3 ray = vec3(dot(-V, T), -V.y, min(-.05, dot(-V, N)));
        vec3 p0 = vec3(paneAt * vec2(W, H), 0.);
        float side = store > .5 ? 2.6 : .5 + .9 * paneRand(seed + 1.);
        vec3 lo = vec3(-side, store > .5 ? -1.2 : -.85, store > .5 ? -5.5 : -1.5 - 1.6 * paneRand(seed + 2.));
        vec3 hi = vec3(W + side, H + .4, 0.);
        vec3 face = mix(lo, hi, step(0., ray));
        vec3 reach = vec3((face.x - p0.x) / (ray.x == 0. ? 1e-4 : ray.x), (face.y - p0.y) / (ray.y == 0. ? 1e-4 : ray.y), lo.z / ray.z);
        float t = min(reach.x, min(reach.y, reach.z));
        vec3 hit = p0 + ray * t;
        float tone = paneRand(seed + 3.);
        vec3 wall = store > .5 ? vec3(.34, .29, .24) : tone < .35 ? vec3(.36, .29, .17) : tone < .65 ? vec3(.2, .27, .24) : tone < .82 ? vec3(.32, .15, .11) : vec3(.46, .42, .33);
        vec3 room;
        if (t == reach.z) {
          if (store > .5) {
            // Whitewashed brick, and goods stacked against it under bond.
            float course = floor(hit.y * 13.), brick = floor(hit.x * 4.5 + mod(course, 2.) * .5);
            room = wall * (.75 + .25 * paneRand(course * 7. + brick)) * (fract(hit.y * 13.) < .12 ? .6 : 1.);
            float column = floor((hit.x + seed) / .62);
            float stack = lo.y + .5 + 1.5 * paneRand(column + seed);
            if (hit.y < stack) {
              vec2 cell = fract(vec2((hit.x + seed) / .62, (hit.y - lo.y) / .36)) - .5;
              float round = 1. - smoothstep(.15, .34, dot(cell * cell, vec2(1.1, 2.)));
              room = mix(vec3(.2, .15, .09), vec3(.3, .2, .1), paneRand(column * 3. + seed)) * (.25 + .9 * round);
            }
          } else {
            room = wall * (.9 + .1 * step(.5, fract(hit.x * 8.)));
            if (hit.y < lo.y + .95) room = vec3(.13, .08, .045);
            float fx = lo.x + .2 + paneRand(seed + 5.) * (hi.x - lo.x - 1.3);
            vec2 q = vec2(hit.x - fx, hit.y - lo.y);
            if (q.x > 0. && q.x < .9 && q.y < 1.35 + .6 * paneRand(seed + 6.)) room = vec3(.11, .065, .035) * (.7 + .8 * step(.86, fract(q.y * 2.9)));
            vec2 pic = abs(vec2(hit.x - lo.x - .5 - 1.3 * paneRand(seed + 7.), hit.y - H * .62));
            if (pic.x < .2 && pic.y < .15) room = (pic.x < .165 && pic.y < .115) ? vec3(.1, .11, .1) : vec3(.3, .22, .09);
          }
        } else if (t == reach.y) room = ray.y < 0. ? vec3(.16, .11, .07) * (.8 + .2 * step(.5, fract(hit.x * 6.))) : vec3(.3, .27, .22) * (store > .5 ? .55 + .45 * step(.2, fract(hit.z * 1.6)) : 1.);
        else room = wall * .75;
        // Corners gather shadow, and daylight dies a little way in.
        vec3 edge = min(hit - lo, hi - hit);
        edge = t == reach.z ? vec3(edge.x, edge.y, 9.) : t == reach.y ? vec3(edge.x, 9., edge.z) : vec3(9., edge.y, edge.z);
        float corner = .4 + .6 * smoothstep(0., .4, min(edge.x, min(edge.y, edge.z)));
        float day = .2 / (1. + .9 * hit.z * hit.z);
        vec3 bulb = vec3(W * (.2 + .6 * paneRand(seed + 8.)), H - .05, lo.z * (store > .5 ? .35 : .55));
        vec3 away = hit - bulb;
        vec3 inside = room * corner * (vec3(.72, .8, .92) * day + warm * lit * burn * (.55 + 3.2 / (1. + 1.7 * dot(away, away))));
        // An iron column, or a chair back and table edge, standing out in the room.
        float depth = (store > .5 ? .28 : .6) * lo.z / ray.z;
        if (depth < t) {
          vec3 m = p0 + ray * depth;
          float cx = W * (-.3 + 1.6 * paneRand(seed + 9.));
          bool solid = store > .5 ? abs(m.x - cx) < .07 : (abs(m.x - cx) < .2 && m.y < lo.y + 1.1) || (abs(m.x - cx) < .5 && abs(m.y - lo.y - .76) < .035);
          if (solid) inside = (store > .5 ? vec3(.02, .024, .026) : vec3(.022, .013, .008)) * (1. + 3. * lit * burn);
        }
        float s = dot(bulb - p0, ray);
        if (lit > .5 && s > 0. && s < t) {
          float gap = length(p0 + ray * s - bulb);
          inside += warm * burn * (3.5 * (1. - smoothstep(.03, .055, gap)) + .1 * exp(-gap * gap * 16.));
        }
        // What hangs just behind the glass catches the whole of the street's light.
        if (store < .5) {
          vec3 near = p0 + ray * (-.06 / ray.z);
          // A lamp is lit behind something: curtain, blind or lace.
          float style = paneRand(seed + 10.) * (1. - .45 * lit);
          vec3 cloth = paneRand(seed + 11.) < .45 ? vec3(.52, .47, .36) : paneRand(seed + 11.) < .7 ? vec3(.34, .13, .09) : paneRand(seed + 11.) < .86 ? vec3(.16, .25, .2) : vec3(.2, .24, .33);
          vec3 catchLight = vec3(.13, .145, .165) + warm * lit * burn * 1.5;
          float left = W * (.06 + .4 * paneRand(seed + 12.) * paneRand(seed + 13.)), right = W * (.06 + .4 * paneRand(seed + 14.) * paneRand(seed + 15.));
          if (style < .2) {
            float tie = 1. - .55 * exp(-pow((near.y / H - .34) * 5., 2.)) * step(.5, paneRand(seed + 16.));
            if (near.x < left * tie + .02 * sin(near.y * 7. + seed) || near.x > W - right * tie) {
              inside = cloth * catchLight * (.6 + .4 * sin(near.x * 41. + sin(near.y * 3.) * 1.3));
            }
          } else if (style < .38) {
            float drop = H * (.15 + .65 * paneRand(seed + 15.));
            if (near.y > H - drop) inside = vec3(.5, .42, .26) * catchLight * (near.y < H - drop + .03 ? .45 : .9 + .1 * step(.5, fract(near.y * 14.)));
          } else if (style < .55 && near.y < H * .52) {
            float lace = .5 + .5 * step(.35, fract(near.x * 38.)) * step(.35, fract(near.y * 38.));
            inside = mix(inside, vec3(.62, .6, .54) * catchLight * (.8 + .2 * sin(near.x * 70.)), .45 + .35 * lace);
          } else if (style < .78) {
            // Something standing on the sill: a jar, a pot with a stem, a lamp base; its black against the room.
            float sx = W * (.15 + .7 * paneRand(seed + 17.)), kindOf = paneRand(seed + 18.);
            float width = kindOf < .4 ? .07 : kindOf < .75 ? .11 : .05, tallness = kindOf < .4 ? .3 : kindOf < .75 ? .2 : .42;
            float body = step(abs(near.x - sx), width * (1. - .35 * smoothstep(.0, tallness, near.y))) * step(near.y, tallness);
            float stem = kindOf >= .4 && kindOf < .75 ? step(abs(near.x - sx - .03 * sin(near.y * 12.)), .012) * step(near.y, tallness + .38) : 0.;
            inside = mix(inside, vec3(.03, .035, .03) * (1. + lit * 2.), max(body, stem));
          }
        }
        // Each light of old glass sits a hair out of true.
        vec2 light = floor(paneAt * vec2(store > .5 ? 3. : 2.));
        float a = paneRand(dot(light, vec2(3.1, 7.7)) + seed) - .5, b = paneRand(dot(light, vec2(5.3, 1.9)) + seed * 2.) - .5;
        vec3 n = normalize(N + T * (a * .09 + .012 * sin(paneAt.y * 19. + seed)) + vec3(0., b * .09, 0.));
        vec3 R = reflect(-V, n);
        float around = atan(R.z, R.x);
        float roofs = .13 + .09 * sin(around * 5.) + .05 * sin(around * 13. + 2.) + .12 * step(.62, fract(around * 2.3));
        vec3 sky = mix(vec3(.56, .58, .6), vec3(.3, .38, .52), smoothstep(.05, .7, R.y));
        vec3 opposite = vec3(.052, .05, .05) * (1. + .5 * step(.6, fract(around * 9.)) * step(.5, fract(R.y * 11.)));
        vec3 seen = (R.y > roofs ? sky : opposite) * paneSky;
        float fresnel = .07 + .8 * pow(1. - clamp(dot(V, n), 0., 1.), 4.);
        float open = step(3.5, kind) * step(paneAt.y, .34);
        float grime = .8 + .2 * smoothstep(0., .25, min(paneAt.x, min(1. - paneAt.x, paneAt.y)));
        inside *= grime;
        totalEmissiveRadiance = mix(inside * (1. - fresnel) + seen * fresnel + vec3(.004, .005, .006), inside * .7, open);
      }
    `)
  }
  material.customProgramCacheKey = () => 'solis-glass'
  const mesh = new THREE.Mesh(geometry, material)
  mesh.name = 'Solis / glazing'
  mesh.onBeforeRender = () => {
    const [lit, sky] = hours[night.key] ?? hours.day
    uniforms.paneLit.value = lit
    uniforms.paneSky.value = sky
  }
  return mesh
}
