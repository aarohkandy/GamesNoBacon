import { relief } from './surface-relief.js'

// The spare alpha channel of the packed material map contains a second set
// of tiles for garment-specific operations. Values either side of neutral
// grey emboss or recess a thread, seam or rolled edge in that same draw.
export const denim = 1, boot = 2, web = 3, helmet = 4, strands = 5, gaiter = 6, pad = 7

export function weaveAtlas(data) {
  const ridge = x => Math.exp(-x*x)
  const seam = (distance, along) => {
    const gap = along%6 < 4.5
    return -.42*ridge(distance/2.8) + .15*ridge((distance-2)/1.2)
      + .48*ridge(distance/.86)*(gap ? 1 : .1)
  }
  for (let j = 0; j < 128; j++) for (let i = 0; i < 256; i++) {
    const u = i-128, v = j-64
    const du = Math.abs(u), dv = Math.abs(v)
    const grain = Math.sin(87.41*i+13.13*j)*Math.cos(21.72*j-9.3*i)
    function store(id,value) {
      const p = i + 256*(id%2) + 512*(j + 128*(id>>1))
      data[4*p+3] = Math.max(0, Math.min(255,128+value*127))
    }
    store(0,0)
    // A double-stitched seam down the outside and inside of each leg.
    const line = du - 60 + 1.4*Math.sin(v*.1)
    const dye = Math.sin(u*.26-v*.33) + .72*Math.cos(u*.35+v*.23) + .4*Math.cos(u*.71+v*.78)
    const mottle = .075*Math.tanh(5*dye) - .12*ridge((v+17*Math.sin(.047*u)-12)/4)
    store(denim, mottle + seam(line,j) + .82*seam(line-4,j) + .06*grain)
    // Reinforced heel, double topstitch and scuffed folding leather.
    const welt = dv-39 + 19*Math.cos(.05*u) + 7*Math.sin(v*.0625)
    const quarter = du-61+.42*v
    store(boot, seam(welt,i) + .65*seam(welt+5,i) + seam(quarter,j)
      + .21*Math.sign(quarter) + .12*grain - .18*ridge((dv-51)/6))
    // Individual horizontal loops on the pack carrier.
    const webbing = (j+6)%25
    const thread = (i+7)%29
    const loops = .31*ridge((webbing-7)/1.4) - .57*ridge((webbing-4)/2)
      - .36*ridge((webbing-20)/2) - .35*ridge((thread-14)/2.3)
    store(web, loops + .44*seam(webbing-16,i) + .5*seam(thread-14,j) + .07*grain)
    // Rolled crown of the helmet. Optical glass occupies a separate tile.
    const centre = Math.abs(u+7.5)
    const crown = Math.min(centre,120-centre)
    const groove = Math.abs(crown - 22 - .054*v)
    const socket = Math.hypot(groove-6,(j+4)%36-19)
    const lip = v+34+.15*crown
    store(helmet,-.68*ridge(groove/1.05) + .28*ridge((groove-2.1)/1.1)
      +.32*ridge((socket-2.1)/.68)-.6*ridge(socket/1.67)-.26*ridge(lip/2)+.13*grain)
    const curl = u + 1.5*Math.sin(.16*v+.087*u) + 5*Math.sin(.061*v+.046*u) + .87*Math.sin(.24*u+.124*v)
    const lock = .054*Math.sin(.44*curl)+.075*Math.cos(.79*curl+.016*v)
    store(strands,lock+.13*Math.sin(curl*2.23)+.075*Math.sin(curl*1.43+.037*v)+.136*grain+.07)
    const fold = v + 6.8*Math.sin(u*.077) - 2.2*Math.cos(u*.15+v*.057)
    store(gaiter, -.56*ridge(Math.sin(fold*.123)*2.35) + .29*Math.cos(fold*.124) + .08*grain)
    const contour = Math.hypot((du-116)*2,v)
    const rib = Math.abs((j+7)%22-11)
    store(pad, .31*ridge((contour-39)/2.8)-.52*ridge((contour-35)/2) +
      (contour < 30 ? -.5*ridge(rib/2.5)+.22*ridge((rib-4)/1.8) : .08*grain))
  }
}

export function weaveShader(shader) {
  const varying = 'varying vec2 vSeam; varying vec2 vDetail;\n'
  if (shader.vertexShader) shader.vertexShader = varying + 'attribute vec2 seam; attribute vec2 detail;\n' + shader.vertexShader
    .replace('#include <uv_vertex>', '#include <uv_vertex>\nvSeam = seam; vDetail = detail;')
  shader.fragmentShader = varying + shader.fragmentShader.replace('#include <map_fragment>', `
    float fiber = floor(vSeam.x*2.) + 2.*floor(vSeam.y*4.);
    vec3 baseMap = texture2D(map, vMapUv).rgb;
    if (fiber == ${strands}. || fiber == ${helmet}.) baseMap = mix(vec3(.91),baseMap,.21);
    diffuseColor.rgb *= baseMap;
    float grain = texture2D(map, vDetail).a * 2. - 1.;
    float depthCue = texture2D(roughnessMap, vSeam).a * 2. - 1.;
    diffuseColor.rgb *= exp2(depthCue*1.62 + grain*1.75);
    diffuseColor.rgb += vec3(.11,.102,.088)*max(0., grain-.08);
    diffuseColor.rgb += vec3(.044,.04,.037)*max(0.,depthCue);
  `)
  relief(shader, 'depthCue * .00068 + grain * .0013')
  // A narrow, directional reflection follows the grain of each lock.
  // Reuse the same view derivatives as the woven relief and no extra map.
  shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', `
    vec3 strandAxis = tx*dFdy(vSeam.x) - ty*dFdx(vSeam.x);
    if (fiber == ${strands}.) {
      strandAxis *= inversesqrt(max(dot(strandAxis,strandAxis),1.e-19));
      vec3 flow = vec3(0.,1.,0.) - normal * normal.y;
      strandAxis = normalize(flow + .14*sign(dot(flow,strandAxis))*strandAxis + vec3(0.,.0001,0.));
      vec3 halfWay = normalize(normalize(vViewPosition) + vec3(.38,.77,.49));
      float along = dot(halfWay,strandAxis)-.13;
      float catchLight = exp(-6.*along*along) * max(0.,dot(normal,halfWay));
      outgoingLight += (vColor.rgb*.63+vec3(.018,.016,.014)) * catchLight * (.83+depthCue);
    }
    #include <opaque_fragment>
  `)
}
