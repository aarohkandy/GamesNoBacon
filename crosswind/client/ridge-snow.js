import { SCAN_METRES, scanMaps } from './materials.js'

// Bake wear into the unused channels of the ground AO map once, in metres.
// Filtering the field and the captured snow together keeps wear in the light.
export function markSnowPaths(g) {
  g.save()
  g.globalCompositeOperation = 'lighter'
  g.lineJoin = 'round'
  g.lineCap = 'round'
  function trail(points, width, color, offset=0) {
    g.beginPath()
    g.strokeStyle = color
    g.lineWidth = width
    for (const [i,[x,z]] of points.entries()) {
      const [nx,nz] = points[Math.min(points.length-1,i+1)]
      const [px,pz] = points[Math.max(0,i-1)]
      const length = Math.hypot(nx-px,nz-pz)
      const u = x + offset * (nz-pz)/length, v = z - offset * (nx-px)/length
      if (i) g.lineTo(u,v)
      else g.moveTo(u,v)
    }
    g.stroke()
  }
  const service = [
    [[-32,31],[-26,28],[-20,28],[-10,28],[-4,29],[8,27],[18,27],[21,24],[20,18],[20,10],[19,8],[16,6],[14,3],[12,0],[12,-16],[15,-20],[26,-20]],
    [[-23,28],[-22,23],[-23,18],[-23,14],[-20,11],[-19,7],[-19,1]],
    [[-23,-26],[-15,-29],[-8,-29],[2,-29],[11,-30],[20,-30],[26,-30],[29,-28],[29,-24],[27,-21]],
    [[-32,24],[-31,8],[-29,5],[-29,-8],[-29,-17],[-31,-21],[-31,-25]]
  ]
  for (const path of service) {
    for (let i=1;i<=8;i++) trail(path,1.9+i*.28,'#000b00')
    for (const wheel of [-.88,.88]) {
      for (let i=1;i<=7;i++) trail(path,.13+i*.041,'#00031b',wheel)
      trail(path,.105,'#00001f',wheel+.045)
    }
  }
  const approaches = [
    [[-3.6,30],[-3.2,27],[-2.85,24],[-2.4,22],[-2.8,18],[-3.2,8]],
    [[-10,28],[-7,26.5],[-3,23],[.5,21],[1.2,18],[4.4,10]],
    [[1.4,30],[-2.6,26],[-7.5,22.6],[-11,22.2]],
    [[3.8,-30],[6,-27.4],[9.3,-22.5]],[[1.5,-30],[-4.2,-21.5]],
    [[-20.2,-28],[-13.4,-19.7]],[[-30,-23.7],[-29,-5]],
    [[16,26.5],[20.4,10.3]],[[27,2.34],[20.2,1.5]],
    [[-24,23],[-22,12.25]],[[-19.5,14],[-19.3,-5.3]],[[32,17],[31,2],[31,-5]]
  ]
  for (const path of approaches) {
    for (let i=1;i<=10;i++) trail(path,.3+i*.24,'#001500')
  }
  g.restore()
}

// Both scans cover a two metre square. A second powder sample at longer
// wavelengths breaks up the repeated depressions in the packed layer without
// adding another geometry pass. Tangent normals follow the same wear mask.
export function finishSnow(mesh, ground) {
  const paint = mesh.material
  const powder = scanMaps('powder')
  const uv = mesh.geometry.getAttribute('uv')
  const scale = 4/SCAN_METRES.powder
  for (let i=0; i<uv.count; i++) uv.setXY(i, uv.getX(i)*scale, uv.getY(i)*scale)
  paint.map = powder.map
  paint.normalMap = powder.normalMap
  paint.roughnessMap = powder.roughnessMap
  paint.normalScale.setScalar(ground ? .64 : .48)
  paint.color.setRGB(1.93,1.96,2.02)
  paint.roughness = .96
  if (!ground) {
    softenDrifts(mesh.geometry)
    return
  }
  const packed = scanMaps('snow')
  paint.customProgramCacheKey = () => 'frostline-snow'
  paint.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, {
      packedColor: {value:packed.map},
      packedRelief: {value:packed.normalMap},
      packedSurface: {value:packed.roughnessMap}
    })
    // The two JPEG normals average 147/147 and 149/151 on a flat tile.
    // Recenter each before mixing so both face the same winter sun.
    shader.fragmentShader = `
      uniform sampler2D packedColor;
      uniform sampler2D packedRelief;
      uniform sampler2D packedSurface;
    ` + shader.fragmentShader
      .replace('#include <map_fragment>', `
        vec3 field = texture2D(aoMap, vAoMapUv).rgb;
        vec2 windUV = vMapUv * .347 + vec2(.319, .419);
        vec3 wind = texture2D(normalMap, windUV).xyz * 2. - vec3(1.152,1.154,1.);
        vec2 trafficUV = vMapUv + .23 * sin(vMapUv.yx * vec2(1.23, .85));
        vec3 fresh = texture2D(map, vMapUv).rgb;
        vec3 tread = texture2D(packedColor, trafficUV).rgb;
        vec2 compact = texture2D(packedSurface, trafficUV).rg;
        float broken = clamp(.56 + 1.42 * wind.x + 1.4 * (fresh.g - .47), .04, 1.);
        float rut = field.b * (.54 + .56 * broken);
        float wear = smoothstep(.04, .8, field.g + .33 * (broken - .5));
        float pressed = wear * (.43 + .57 * broken);
        vec3 loose = mix(clamp(fresh, vec3(.32), vec3(.65)), vec3(.475), .27);
        vec3 used = tread * mix(vec3(.68,.70,.73), vec3(.48,.415,.35), rut);
        diffuseColor.rgb *= mix(loose, used * (.38 + .62 * compact.r), pressed);
        diffuseColor.rgb *= 1. - .27 * rut;
      `)
      .replace('#include <roughnessmap_fragment>', `
        #include <roughnessmap_fragment>
        roughnessFactor = mix(roughnessFactor, compact.g * .89, pressed);
        roughnessFactor = max(.33,roughnessFactor - .22 * rut);
      `)
      .replace('#include <normal_fragment_maps>', `
        vec3 freshN = texture2D(normalMap, vNormalMapUv).xyz * 2. - vec3(1.152,1.154,1.);
        vec3 treadN = texture2D(packedRelief, trafficUV).xyz * 2. - vec3(1.165,1.185,1.);
        vec3 mapN = mix(freshN, treadN, pressed);
        mapN.xy = (mapN.xy + wind.xy * .48) * normalScale;
        normal = normalize(tbn * mapN);
      `)
  }
}


// The batched faces keep hard edges on the timber and metal. On drifted
// snow, weld only coincident normals. Separate UVs preserve the map seams.
function softenDrifts(geometry) {
  const {position,normal} = geometry.attributes
  const groups = new Map()
  for (let i=0;i<position.count;i++) {
    if (normal.getY(i)<-.1) continue
    const key = position.getX(i)+','+position.getY(i)+','+position.getZ(i)
    let group = groups.get(key)
    if (!group) {
      group = {x:0,y:0,z:0,vertices:[]}
      groups.set(key,group)
    }
    group.x += normal.getX(i)
    group.y += normal.getY(i)
    group.z += normal.getZ(i)
    group.vertices.push(i)
  }
  for (const {x,y,z,vertices} of groups.values()) {
    const scale = 1/Math.max(1e-6,Math.hypot(x,y,z))
    for (const i of vertices) {
      if (position.getY(i)<.012) normal.setXYZ(i,0,1,0)
      else normal.setXYZ(i,x*scale,y*scale,z*scale)
    }
  }
}
