import * as THREE from 'three'
import { ridgeSun } from './alpine-weather.js'

// The last four cells of the station's existing sign sheet are broad interior
// views. The pane exposes only the middle portion head-on, leaving the edges
// for the view revealed when walking past a window.
export function paintLodgeRooms(g, tile, block, polygon) {
  // Drawn in the tile's own 496 x 240 space.
  let seed=781736
  const random=()=>(seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296
  for (let n=0;n<4;n++) tile('room'+n,()=>{
    const lit=n<2, study=n%2===0
    const wall=lit?'#b27642':'#455161', rafters=lit?'#5c341f':'#202c38'
    const floor=lit?'#503227':'#16232b', shadow=lit?'#34221a':'#131c25'
    const trim=lit?'#e3a163':'#708696'
    block(0,0,496,240,wall)
    // Perspective walls, ceiling boards, wainscot and dark rafters.
    polygon([[0,0],[496,0],[409,54],[79,54]],lit?'#926342':'#545f68')
    polygon([[0,0],[79,54],[79,202],[0,240]],lit?'#814821':'#313e4b')
    polygon([[496,0],[409,54],[409,202],[496,240]],lit?'#885735':'#252f3c')
    for (let i=0;i<24;i++) {
      block(79+i*14,54,1,141,'#2f1a1531')
      polygon([[i*21,0],[i*21+1,0],[80+i*14,54],[79+i*14,54]],'#321f1360')
    }
    for (let i=0;i<5;i++) {
      polygon([[i*124,0],[i*124+14,0],[85+i*82,55],[77+i*82,55]],rafters)
    }
    block(74,49,340,8,rafters)
    block(74,55,340,2,trim)
    block(73,160,343,41,rafters)
    block(73,157,343,4,trim)
    polygon([[0,240],[79,195],[409,195],[496,240]],floor)
    if (study) {
      // Framed pass map above a writing table.
      block(111,79,96,58,shadow)
      block(115,83,88,50,lit?'#d1af77':'#80929a')
      for (let i=0;i<8;i++) {
        g.beginPath()
        for (let x=118;x<=200;x+=4) g.lineTo(x,89+i*5+Math.sin(x*.132+i*.58)*4)
        g.strokeStyle='#50372965'
        g.lineWidth=1
        g.stroke()
      }
      block(103,170,129,9,shadow)
      block(112,177,8,46,shadow)
      block(211,177,8,46,shadow)
      for (let i=0;i<4;i++) block(131+random()*11,166-i*3,23+random()*11,3,i%2?wall:floor)
    } else {
      // A backlit blind and a deeper recess into the next room.
      block(263,70,105,126,shadow)
      block(269,75,91,121,lit?'#b0612f':'#132a41')
      block(249,70,7,128,rafters)
      for (let x=281;x<360;x+=17) block(x,75,2,123,'#170e0b46')
      block(269,86,91,19,'#0d151f57')
    }
    const shelf=study?309:103
    block(shelf,73,84,128,shadow)
    for (let j=0;j<4;j++) {
      const y=104+j*30
      for (let x=shelf+5;x<shelf+75;) {
        const h=9+random()*17, w=3+random()*7
        const color=[trim,wall,rafters,lit?'#96613a':'#516986'][Math.floor(random()*4)]
        block(x,y-h,w,h,color)
        block(x,y-h+3,w,1,'#ece4d25a')
        x+=w+1
      }
      block(shelf,y,84,4,rafters)
      block(shelf,y,84,1,trim)
    }
    if (lit) {
      const x=study?263:196, y=study?90:75
      const light=g.createRadialGradient(x,y,4,x,y,139)
      light.addColorStop(0,'#fffbe2fb')
      light.addColorStop(.12,'#ffc25ac7')
      light.addColorStop(.45,'#ffa93954')
      light.addColorStop(1,'#ff9f3300')
      block(0,0,496,240,light)
      block(x-1,0,2,y,shadow)
      polygon([[x-26,y],[x-8,y-18],[x+8,y-18],[x+26,y]],rafters)
      block(x-23,y,46,3,'#ffebbd')
      block(x-6,y+3,12,4,'#ffffee')
    } else {
      for (let i=0;i<(study?5:11);i++) {
        block(0,i*8,496,4,'#17273794')
        block(0,i*8+4,496,1,'#d0e2f375')
      }
    }
    for (const side of [-1,1]) {
      for (let j=0;j<17;j++) {
        const dir=side===1?496:0
        const x=dir-side*j*6
        polygon([[x,0],[x-side*6,0],[x-side*(6-j*.54),151],[x-side*6,240],[x,240],[x+side*j*.54,151]],
          [shadow,rafters,wall,rafters][j%4])
      }
    }
    for (let j=0;j<2200;j++) {
      block(random()*496,random()*240,random()*1.5+.3,.3+random()*1.7,j%2?'#0d0c102a':'#fafafa1f')
    }
  })
}

// One opaque pass for the whole district. The reflected evening is analytic
// so the windows need neither a secondary scene render nor a cube map.
export function lodgeGlass(atlas) {
  return new THREE.ShaderMaterial({
    name:'Frostline / double glazing',
    uniforms: {
      ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog),
      sheet:{value:atlas},
      sunPosition:{value:ridgeSun}
    },
    fog:true,
    vertexShader:`
      #include <fog_pars_vertex>
      attribute vec3 color;
      varying vec3 odds;
      varying vec2 pane;
      varying vec3 surface;
      varying vec3 toEye;
      void main(){
        vec4 mvPosition = modelViewMatrix * vec4(position,1.);
        pane = uv;
        odds = color;
        surface = mat3(modelMatrix) * normal;
        toEye = cameraPosition - (modelMatrix * vec4(position,1.)).xyz;
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }
    `,
    fragmentShader:`
      #include <fog_pars_fragment>
      varying vec2 pane;
      varying vec3 surface;
      varying vec3 toEye;
      varying vec3 odds;
      float frostHash(vec2 q) { return fract(sin(dot(q, vec2(41.3, 289.1))) * 4371.7); }
      float frostGrain(vec2 q) {
        vec2 i = floor(q), f = fract(q);
        f = f * f * (3. - 2. * f);
        return mix(mix(frostHash(i), frostHash(i + vec2(1, 0)), f.x), mix(frostHash(i + vec2(0, 1)), frostHash(i + 1.), f.x), f.y);
      }
      uniform sampler2D sheet;
      uniform vec3 sunPosition;
      void main(){
        vec3 n=normalize(surface), eye=normalize(toEye);
        vec3 axisX = vec3(n.z, 0., -n.x);
        float facing = max(0., dot(n,eye));
        vec2 cell = vec2(.25,.125);
        vec2 margin = vec2(8./2048.);
        vec2 origin = floor(pane/cell)*cell+margin;
        vec2 span = cell-2.*margin;
        vec2 local = (pane-origin)/span;
        vec2 offset = vec2(dot(eye,axisX),eye.y)/max(.33,facing);
        vec2 p = .5+(local-.5)*vec2(.55,.74)-clamp(offset*vec2(.17,.21),vec2(-.218,-.12),vec2(.218,.12));
        vec3 interior = texture2D(sheet,origin+span*p).rgb;
        vec3 ray=reflect(-eye,n);
        // The glass gives back the evening as a soft band and no shapes: nothing painted.
        float outline = ray.y - .11;
        vec3 ambient = mix(vec3(.045,.07,.12),vec3(.34,.42,.6),smoothstep(-.2,.07,outline));
        ambient = mix(ambient,vec3(.06,.15,.3),smoothstep(.02,.71,outline));
        ambient = mix(vec3(.22,.29,.4),ambient,smoothstep(-.31,-.08,ray.y));
        float gleam=pow(max(0.,dot(ray,normalize(sunPosition))),235.);
        float fresnel=.1+.62*pow(1.-facing,3.);
        // Colours arrive linear and crowd towards dark: spread them out again.
        vec3 lot = pow(odds, vec3(.45));
        // A window looking out from inside the hall has no curtain across the dusk.
        bool outlook = pane.x < .25 && pane.y > .125 && pane.y < .25;
        // Nobody home: a black room behind glass that gives back the sky.
        bool dark = pane.y < .125 && pane.x > .5;
        if (!outlook && !dark) {
          // Some rooms burn low; some have only a lamp at one side.
          interior *= mix(.28, 1.12, smoothstep(.1, .85, lot.g)) * mix(1., .45 + .55 * smoothstep(1., .1, abs(local.x - lot.b)), step(.5, lot.r));
          vec3 cloth = lot.b < .33 ? vec3(.2,.05,.035) : lot.b < .66 ? vec3(.09,.11,.06) : vec3(.34,.27,.17);
          float fold = .72 + .28 * sin(local.x * 95. + sin(local.y * 6.) * 1.5);
          float left = step(local.x, max(0., lot.r - .42) * .75 * (.75 + .25 * local.y));
          float right = step(1. - local.x, max(0., lot.g - .5) * .8 * (.75 + .25 * local.y));
          interior = mix(interior, cloth * fold * (.35 + interior.r), max(left, right));
          // A linen blind pulled part of the way down.
          float blind = step(1. - max(0., lot.b - .55) * 1.6, local.y);
          interior = mix(interior, interior * vec3(.55,.42,.27) + vec3(.02), blind);
        }
        vec2 edge=min(local,1.-local);
        if (!outlook && !dark) {
          // A warm room behind a cold pane steams it: the light comes through, the room
          // barely does, except where a hand or the heat has cleared a patch.
          vec3 soft = texture2D(sheet, origin+span*p, 5.).rgb;
          float clear = smoothstep(.5,.72, frostGrain(local*vec2(2.3,3.1)+lot.xy*23.) + (local.y-.45)*.35);
          float runs = smoothstep(.72,.92, frostGrain(vec2(local.x*38.+lot.z*11., local.y*2.2))) * (1.-local.y);
          vec3 steamed = soft*(1.12 + .5*(1.-local.y)) + soft.r*vec3(.1,.07,.045);
          interior = mix(steamed, interior, max(clear*.75, runs*.6));
        }
        float rim = smoothstep(0.,.074,min(edge.x,edge.y));
        vec3 light=mix(interior*1.3,ambient,fresnel)+vec3(1.,.69,.41)*gleam;
        if (dark) {
          // Old glass is never flat, so the sky in it bends from pane to pane.
          float wave = frostGrain(local * vec2(3.2, 4.1) + lot.xy * 17.) - .5;
          float high = ray.y + wave * .45 + (local.y - .5) * .5;
          vec3 mirrored = mix(vec3(.012,.018,.028), mix(vec3(.11,.16,.26), vec3(.035,.07,.15), smoothstep(.2,.8,high)), smoothstep(-.08,.14,high));
          light = interior * .07 + mirrored * (.55 + 1.3 * pow(1. - facing, 2.)) + vec3(1.,.69,.41) * gleam;
        }
        // Frost climbs from the sill and the corners, and the rest is not quite clean.
        float grain = frostGrain(local * 34. + lot.xy * 31.) * .55 + frostGrain(local * 110.) * .45;
        float creep = (1. - smoothstep(0., .2, min(edge.x, edge.y * 1.4) + local.y * .22 - .04)) + (grain - .5) * 1.1;
        // Only the coldest rooms frost over.
        light = mix(light, vec3(.16,.21,.3) + interior * .25, smoothstep(.45, 1.1, creep) * .55 * step(.7, frostHash(floor(lot.xy * 97.))));
        light *= .86 + .22 * frostGrain(local * vec2(3., 1.2) + lot.yz * 17.);
        gl_FragColor=vec4(light*(.65+.35*rim),1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }
    `
  })
}
