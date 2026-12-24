// Rooms behind the shop glass (interior mapping): a shallow dark shop with shelves,
// stock, hung coats or stacked crates, lit by whatever lamp burns outside and by the
// player's burst. One quad per window, one material, no extra lights.
import * as T from 'three'
import { bakeUniforms, bakedLight } from './blackout-light.js'
import { textured } from './blackout-textures.js'
import { retro } from './flash.js'

// room = (window width, window height, sill height above the floor, seed)
export function roomPane(width, height, sill, seed) {
  const g = new T.PlaneGeometry(width, height)
  g.setAttribute('room', new T.Float32BufferAttribute(Array.from({ length: 4 }, () => [width, height, sill, seed]).flat(), 4))
  g.setAttribute('color', new T.Float32BufferAttribute(new Float32Array(12).fill(1), 3))
  return g.toNonIndexed()
}

const FRAGMENT = /* glsl */`
  float rh(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }
  float rn(vec2 p) {
    vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
    return mix(mix(rh(i), rh(i+vec2(1,0)), f.x), mix(rh(i+vec2(0,1)), rh(i+vec2(1,1)), f.x), f.y);
  }
  float box2(vec2 p, vec2 half_, float r) { vec2 q = abs(p)-half_+r; return length(max(q, 0.)) + min(max(q.x, q.y), 0.) - r; }
  vec3 scan(sampler2D map, vec2 uv, vec2 dx, vec2 dy) { return textureGrad(map, uv, dx, dy).rgb; }

  // Coat on a hanger: shoulders, sleeves and a heavy hem, in metres around its hanger.
  float coat(vec2 p, float s) {
    float body = box2(p - vec2(0., -.55), vec2(.17 + .05*clamp(-p.y-.2, 0., 1.), .42), .07);
    float shoulders = box2(p - vec2(0., -.2), vec2(.24, .08), .08);
    float sleeves = min(box2(p - vec2(-.21, -.52), vec2(.055, .34), .05), box2(p - vec2(.21, -.5), vec2(.055, .34), .05));
    return min(min(body, shoulders), sleeves) + (rn(p*14. + s) - .5)*.03;
  }

  // What the eye sees past the pane: albedo, the surface normal and the hit point (room metres).
  struct Hit { vec3 albedo; vec3 n; vec3 p; float ao; float cloth; };
  Hit room(vec3 o, vec3 d, vec4 r, vec2 dx, vec2 dy) {
    float w = r.x, h = r.y, sill = r.z, seed = r.w;
    float kind = floor(rh(vec2(abs(seed), 3.1))*4.);          // 0 chandler, 1 draper, 2 stores, 3 emptied
    float D = 2.3, lo = -sill, hi = h + .45, x0 = -.45, x1 = w + .45;
    vec3 inv = 1./d;
    float tx = ((d.x > 0. ? x1 : x0) - o.x) * inv.x;
    float ty = ((d.y > 0. ? hi : lo) - o.y) * inv.y;
    float tz = (D - o.z) * inv.z;
    float t = min(min(tx, ty), tz);
    Hit hit; hit.p = o + d*t; hit.ao = 1.; hit.cloth = 0.;
    vec3 p = hit.p;
    vec3 wall = scan(roomPlaster, vec2(p.x + p.z, p.y)*.45 + seed, dx, dy);
    float tintPick = rh(vec2(seed, 7.7));
    vec3 paint = tintPick < .33 ? vec3(.55,.62,.55) : tintPick < .66 ? vec3(.72,.6,.45) : vec3(.62,.6,.58);
    if (t == tz) {
      hit.n = vec3(0,0,-1); hit.albedo = wall * paint * mix(.7, 1., smoothstep(0., .5, p.y - lo));
      // A back door left ajar.
      float door = box2(p.xy - vec2(x0 + .55 + (w-.2)*rh(vec2(seed, 1.)), lo + 1.05), vec2(.42, 1.05), .02);
      if (door < 0.) hit.albedo = door > -.06 ? vec3(.09,.07,.05) : vec3(.012);
    } else if (t == tx) {
      hit.n = vec3(d.x > 0. ? -1. : 1., 0, 0); hit.albedo = wall * paint * .8;
    } else if (d.y < 0.) {
      hit.n = vec3(0,1,0); hit.albedo = scan(roomPlanks, p.xz*.6, dx, dy) * .7;
    } else { hit.n = vec3(0,-1,0); hit.albedo = wall * .35; }
    // Corners gather dirt and lose light.
    vec3 edge = min(p - vec3(x0, lo, -9.), vec3(x1, hi, D) - p);
    hit.ao = mix(.35, 1., smoothstep(0., .45, min(edge.y, t == tx ? edge.z : min(edge.x, t == tz ? 9. : edge.z))));

    // Back wall fittings: shelving with what is left of the stock, at z = D - .32.
    float zs = D - .32, ts = (zs - o.z) * inv.z;
    if (ts < t && ts > 0. && kind != 1.) {
      vec3 s = o + d*ts;
      float fy = s.y - lo, level = floor((fy - .28)/.46), in_ = fy - .28 - level*.46;
      bool span = s.x > x0 + .12 && s.x < x1 - .12 && fy > .25 && fy < 2.15;
      if (span && in_ < .035) { hit.albedo = scan(roomPlanks, s.xy*1.3, dx, dy)*.75; hit.n = vec3(0,0,-1); hit.p = s; hit.ao = 1.; t = ts; }
      else if (span && (abs(fract(s.x/.92 + seed) - .5) > .475)) { hit.albedo = vec3(.05,.035,.025); hit.n = vec3(0,0,-1); hit.p = s; hit.ao = 1.; t = ts; }
      else if (span) {
        float slot = floor(s.x/.15), cx = (slot+.5)*.15, pick = rh(vec2(slot, level*7. + seed));
        float left = kind == 3. ? .86 : kind == 0. ? .28 : .42;
        if (pick > left) {
          float tall = .09 + .2*rh(vec2(slot*3., level + seed)), wide = .028 + .034*rh(vec2(slot, level*11.));
          vec2 q = vec2(s.x - cx - (rh(vec2(level, slot)) - .5)*.04, in_ - .035);
          float shape; vec3 c; float round_ = 0.;
          float m = fract(pick*13.7);
          if (m < .34) { // bottle
            shape = min(box2(q - vec2(0., tall*.42), vec2(wide, tall*.42), .02), box2(q - vec2(0., tall*.98), vec2(wide*.35, tall*.2), .008));
            c = m < .17 ? vec3(.035,.09,.05) : vec3(.14,.07,.02); round_ = 1.;
          } else if (m < .66) { // tin or jar
            shape = box2(q - vec2(0., tall*.33), vec2(wide*1.25, tall*.33), .012);
            c = m < .5 ? vec3(.2,.2,.19) : vec3(.22,.08,.05); round_ = 1.;
            if (abs(q.y - tall*.34) < tall*.13) c = vec3(.34,.3,.22);
          } else { // carton
            shape = box2(q - vec2(0., tall*.36), vec2(wide*1.6, tall*.36), .004);
            c = mix(vec3(.2,.14,.08), vec3(.3,.26,.18), rh(vec2(slot, seed)));
          }
          if (shape < 0.) {
            float u = clamp(q.x/(wide*1.6), -1., 1.);
            hit.albedo = c * (.85 + .3*rn(q*90.)); hit.p = s; t = ts;
            hit.n = normalize(vec3(u*round_*1.3, 0., -1.));
            hit.ao = mix(.45, 1., smoothstep(0., .06, q.y));
          }
        }
      }
    }
    // Draper: coats on a rail. Others: a counter or a crate stack part way in.
    float zc = 1.05, tc = (zc - o.z) * inv.z;
    if (tc > 0. && tc < t) {
      vec3 c = o + d*tc; float fy = c.y - lo;
      if (kind == 1.) {
        if (abs(fy - 1.9) < .016) { hit.albedo = vec3(.08); hit.n = vec3(0,0,-1); hit.p = c; hit.ao = 1.; t = tc; }
        float slot = floor(c.x/.43 + .5), pick = rh(vec2(slot, seed));
        float sh = coat(vec2(c.x - slot*.43 - (pick-.5)*.08, fy - 1.86), slot);
        if (sh < 0. && pick > .18 && c.x > x0+.15 && c.x < x1-.15) {
          vec3 wool = pick < .4 ? vec3(.07,.06,.05) : pick < .6 ? vec3(.11,.08,.05) : pick < .8 ? vec3(.05,.07,.09) : vec3(.13,.04,.03);
          float fold = sin((c.x - slot*.43)*38. + rn(c.xy*4.)*4.);
          hit.albedo = wool * (.8 + .4*rn(c.xy*45.)); hit.p = c; t = tc;
          hit.n = normalize(vec3(fold*.6, .15, -1.));
          hit.ao = mix(.5, 1., smoothstep(0., .05, -sh));
        }
      } else {
        float shift = (rh(vec2(seed, 5.)) - .5)*w*.7;
        float cx = c.x - w*.5 - shift;
        float counter = kind == 2.
          ? min(box2(vec2(cx, fy - .24), vec2(.34, .24), .02), box2(vec2(cx - .08, fy - .66), vec2(.24, .18), .02))
          : box2(vec2(cx, fy - .47), vec2(.56, .47), .015);
        // On the counter: a till and a stopped lamp.
        float till = kind == 0. ? min(box2(vec2(cx - .22, fy - 1.04), vec2(.14, .1), .03), box2(vec2(cx + .3, fy - 1.06), vec2(.035, .12), .03)) : 1.;
        if (min(counter, till) < 0.) {
          hit.p = c; t = tc; hit.n = vec3(0,0,-1); hit.ao = mix(.4, 1., smoothstep(0., .5, fy));
          vec3 wood = scan(roomPlanks, c.xy*.9 + .3, dx, dy);
          hit.albedo = till < 0. ? vec3(.09,.07,.04) : wood * (kind == 2. ? vec3(.95,.8,.55) : vec3(.55,.36,.25));
          float seam = kind == 2. ? abs(fract(fy/.12) - .5) : abs(fract(cx/.28) - .5);
          if (till >= 0. && seam > .465) hit.albedo *= .3;
          if (till >= 0. && counter > -.02) hit.albedo *= 1.8;
        }
      }
    }
    // Just behind the glass: a curtain tied back to one side, sometimes a blind left part way down.
    // These, seen at an angle against what is behind, are what make a window a room.
    float t0 = (.07 - o.z) * inv.z;
    if (roomReal > .5 && t0 > 0.) {
      vec3 c = o + d*t0; float fy = c.y/h;
      float u = rh(vec2(seed, 17.)) > .5 ? c.x/w : 1. - c.x/w;
      float hang = (.14 + .3*rh(vec2(seed, 13.))) * (.6 + 1.1*abs(fy - .38)) + .02*sin(fy*11. + seed);
      float fold = sin((c.x + .035*sin(c.y*6. + seed))*58. + rn(c.xy*4.)*5.);
      bool curtain = rh(vec2(seed, 23.)) > .24 && u > 1. - hang;
      bool blind = rh(vec2(seed, 19.)) > .68 && fy > .8 - .34*rh(vec2(seed, 29.));
      if (curtain || blind) {
        float pick = rh(vec2(seed, 41.));
        vec3 cloth = pick < .25 ? vec3(.24,.07,.05) : pick < .5 ? vec3(.3,.2,.08) : pick < .75 ? vec3(.34,.31,.25) : vec3(.09,.12,.15);
        if (!curtain) { cloth = vec3(.27,.22,.15); fold = .25*sin(c.y*90.); }
        hit.albedo = cloth * (.72 + .28*fold) * (.85 + .3*rn(c.xy*60.));
        hit.n = normalize(vec3(curtain ? fold*.8 : 0., curtain ? 0. : fold, -1.));
        hit.p = c; hit.ao = 1.; hit.cloth = 1.;
      }
    }
    return hit;
  }
`

export function interiorMaterial() {
  bakedLight()
  const material = new T.MeshStandardMaterial({ color: 0x000000, roughness: .07, metalness: 0, envMapIntensity: .8 })
  const uniforms = { roomPlaster: { value: textured('plaster').map }, roomPlanks: { value: textured('planks').map }, candleTime: { value: 0 }, roomReal: { value: 1 } }
  material.userData.time = uniforms.candleTime
  material.userData.real = uniforms.roomReal
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, uniforms, bakeUniforms, retro)
    shader.vertexShader = 'attribute vec4 room;\nvarying vec4 vRoom;\nvarying vec2 vPane;\nvarying vec3 vRoomPos, vRoomN;\n' +
      shader.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
        vRoom = room; vPane = uv;
        vRoomPos = (modelMatrix * vec4(transformed, 1.)).xyz;
        vRoomN = normal;`)
    shader.fragmentShader = `
      precision highp sampler3D;
      varying vec4 vRoom; varying vec2 vPane; varying vec3 vRoomPos, vRoomN;
      uniform sampler2D roomPlaster, roomPlanks;
      uniform sampler3D bakeColor;
      uniform vec3 bakeOrigin, bakeSize, retroPos, retroDir;
      uniform float retroPower, candleTime, roomReal;
      uniform vec3 placeFill;
    ` + FRAGMENT + shader.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      {
        vec3 N = normalize(vRoomN), R = vec3(N.z, 0., -N.x), V = normalize(vRoomPos - cameraPosition);
        vec3 o = vec3(vPane*vRoom.xy, 0.), dir = vec3(dot(V, R), V.y, max(-dot(V, N), .02));
        // Never exactly parallel to a face.
        dir += step(abs(dir), vec3(1e-4))*2e-4;
        vec2 dx = dFdx(vPane)*vRoom.x*.6, dy = dFdy(vPane)*vRoom.y*.6;
        Hit hit = room(o, dir, vRoom, dx, dy);
        vec3 P = vRoomPos + R*(hit.p.x - o.x) + vec3(0., hit.p.y - o.y, 0.) - N*hit.p.z;
        vec3 n = R*hit.n.x + vec3(0., hit.n.y, 0.) - N*hit.n.z;
        // Street lamp spilling in through this pane.
        vec3 street = texture(bakeColor, (vRoomPos + N*.6 - bakeOrigin)/bakeSize).rgb;
        street *= street * 2.4 * exp(-hit.p.z*.7) * (.35 + .65*max(dot(n, normalize(N + vec3(0.,.6,0.))), 0.));
        // The burst, with the counter and coats throwing a shadow further back.
        vec3 L = retroPos - P; float d = length(L); L /= max(d, .001);
        float cone = smoothstep(.35, .8, dot(-L, retroDir));
        float shade = 1.;
        vec3 Lr = vec3(dot(L, R), L.y, -dot(L, N));
        if (hit.p.z > 1.1 && Lr.z < 0.) {
          vec3 q = hit.p + Lr*((1.05 - hit.p.z)/Lr.z);
          float shift = (rh(vec2(vRoom.w, 5.)) - .5)*vRoom.x*.7;
          if (abs(q.x - vRoom.x*.5 - shift) < .5 && q.y + vRoom.z < .95) shade = .18;
        }
        float flash = retroPower * cone * shade * (.2 + .8*max(dot(n, L), 0.)) * .75 / (1. + d*d*.025);
        vec3 seen = hit.albedo * hit.ao * (street + flash*vec3(.93,.95,1.) + vec3(.0035,.0042,.0055));
        // Dirt and run-off on the glass catch the lamp and dull the room behind.
        vec2 g = vec2((vRoomPos.x + vRoomPos.z)*5., vRoomPos.y);
        float run = smoothstep(.55, .85, rn(vec2(g.x*2.6, g.y*.9))) * smoothstep(.2, .9, rn(g*.7));
        float fog_ = smoothstep(.55, 0., vPane.y*vRoom.y - .05*rn(g*3.));
        float dirt = clamp(run*.5 + fog_*.6, 0., .8);
        vec3 lit = texture(bakeColor, (vRoomPos + N*.8 - bakeOrigin)/bakeSize).rgb;
        totalEmissiveRadiance += seen*(1. - dirt*.7) + lit*lit*dirt*.09;
        if (vRoom.w < -500.) {
          // Somebody is up: a paraffin lantern on the counter fills the room.
          // Off to one side, burning low or high: no two windows alike.
          float off = roomReal > .5 ? (rh(vec2(vRoom.w, 31.)) > .5 ? .8 : .2) : .56;
          vec3 wick = vec3(vRoom.x*off, min(1.25 - vRoom.z, vRoom.y*.55), .85);
          vec3 F = wick - hit.p; float fd = length(F);
          float burn = .95 + .05*sin(candleTime*7.3 + vRoom.w)*sin(candleTime*17.1);
          float keep = mix(1., .3 + .9*rh(vec2(vRoom.w, 37.)), roomReal);
          totalEmissiveRadiance += hit.albedo*hit.ao*vec3(1.,.6,.28)*(.3 + .7*max(dot(hit.n, F/fd), 0.))*burn*keep*mix(3.2, 4.4, roomReal)/(1. + fd*fd*mix(1.1, 4.5, roomReal));
          // Cloth lets some of the lamp through.
          vec2 near = (hit.p.xy - wick.xy)*vec2(2.4, 1.5);
          totalEmissiveRadiance += hit.cloth*hit.albedo*vec3(1.,.55,.24)*burn*keep*(.03 + .75*exp(-dot(near, near)));
          vec3 to = wick - o; float along = max(dot(to, dir)/dot(dir, dir), 0.);
          float miss = length((to - dir*along)*vec3(1.8, 1., 1.));
          totalEmissiveRadiance += (vec3(4., 2.4, 1.)*smoothstep(.07, .03, miss) + vec3(.09, .045, .015)*exp(-miss*miss*14.))*burn;
        } else if (vRoom.w < 0.) {
          // Candlelight inside, behind a half drawn curtain.
          vec3 flame = vec3(vRoom.x*.62, .02, .8);
          vec3 F = flame - hit.p; float fd = length(F);
          float flicker = .9 + .1*sin(candleTime*9.7 + vRoom.w) * sin(candleTime*23.3);
          totalEmissiveRadiance += hit.albedo*hit.ao*vec3(1.,.55,.22)*(.2 + .8*max(dot(hit.n, F/fd), 0.))*flicker*.9/(1. + fd*fd*2.5);
          vec3 to = flame - o; float along = max(dot(to, dir)/dot(dir, dir), 0.);
          float miss = length((to - dir*along)*vec3(2.2, 1., 1.));
          totalEmissiveRadiance += vec3(3., 1.7, .6)*smoothstep(.045, .012, miss)*flicker;
        }
        // Dark glass still shows the sky over the street, bent by the old pane: a window is never a hole.
        if (roomReal > .5) {
          float graze = pow(1. - clamp(dot(-V, N), 0., 1.), 3.);
          vec3 r = reflect(V, normalize(N + R*(rn(vPane*vRoom.xy*2.7 + vRoom.w) - .5)*.11 + vec3(0., (rn(vPane*vRoom.xy*1.9 - vRoom.w) - .5)*.11, 0.)));
          float skyline = smoothstep(.02, .2, r.y + .09*(rn(vec2((r.x + r.z)*14., 3.)) - .5));
          // Seen aslant the pane gives back the street more than the room: the lamps across the way, then the sky.
          vec3 across = texture(bakeColor, (vRoomPos + r*2.5 - bakeOrigin)/bakeSize).rgb;
          float shine = clamp(.05 + 1.1*graze, 0., .8);
          totalEmissiveRadiance = totalEmissiveRadiance*(1. - shine*.75)
            + across*across*shine*.1*smoothstep(.25, .85, rn(vec2(r.x*7. + r.z*5., r.y*9.))) + placeFill*(.022 + .2*graze)*mix(.18, 1., skyline)*(1. - dirt*.5);
        }
        // Old tape across some panes, stuck there against the storms.
        if (rh(vec2(vRoom.w, 9.)) > .62 && vRoom.y > 1.3 && vRoom.w > 0.) {
          vec2 m = (vPane - .5)*vRoom.xy;
          float k = vRoom.y/vRoom.x;
          float tape = min(abs(m.y - m.x*k), abs(m.y + m.x*k));
          if (tape < .022 + .004*rn(g*30.)) totalEmissiveRadiance = lit*lit*.35 + vec3(.16,.14,.09)*flash*.8 + .001;
        }
      }`)
  }
  material.customProgramCacheKey = () => 'blackout-interior-3'
  return material
}
