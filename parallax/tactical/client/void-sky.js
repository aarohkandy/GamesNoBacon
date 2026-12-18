import { aurora } from './aphelion/aurora.js'
import * as THREE from 'three'

/** A periodic weather field. R is elevation, G is a denser cloud octave stack,
 * B contains ridge detail and A retains independent seeds for stars and lights. */
export function bakeWeather(size = 512) {
  let seed = 726531
  const random = () => ((seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 4294967296)
  const samples = new Float32Array(size * size * 3)
  const data = new Uint8Array(size * size * 4)
  let weight = 1, total = 0, cloudTotal = 0
  for (let count = 4; count <= size; count *= 2) {
    const grid = new Float32Array(count * count)
    for (let i = 0; i < grid.length; i++) grid[i] = random()
    const cloud = count < 16 ? 0 : Math.sqrt(weight)
    const rate = count / size
    for (let y = 0; y < size; y++) {
      const fy = y * rate, iy = Math.floor(fy), v = fy - iy, sy = v * v * (3 - 2 * v)
      const a = iy * count, b = (iy + 1) % count * count
      for (let x = 0; x < size; x++) {
        const fx = x * rate, ix = Math.floor(fx), u = fx - ix, sx = u * u * (3 - 2 * u)
        const right = (ix + 1) % count
        const p = grid[a + ix] + sx * (grid[a + right] - grid[a + ix])
        const q = grid[b + ix] + sx * (grid[b + right] - grid[b + ix])
        const h = p + sy * (q - p), index = (y * size + x) * 3
        samples[index] += h * weight
        samples[index + 1] += h * cloud
        samples[index + 2] += Math.abs(h - .5) * 2 * cloud
      }
    }
    total += weight
    cloudTotal += cloud
    weight *= .595
  }
  for (let i = 0; i < size * size; i++) {
    data[i * 4] = Math.round(255 * samples[i * 3] / total)
    data[i * 4 + 1] = Math.round(255 * samples[i * 3 + 1] / cloudTotal)
    data[i * 4 + 2] = Math.round(255 * samples[i * 3 + 2] / cloudTotal)
    data[i * 4 + 3] = Math.floor(random() * 256)
  }
  const texture = new THREE.DataTexture(data, size, size)
  texture.name = 'Aphelion / elevation, cloud formations and city lights'
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping
  texture.minFilter = THREE.LinearMipmapLinearFilter
  texture.magFilter = THREE.LinearFilter
  texture.generateMipmaps = true
  texture.needsUpdate = true
  return texture
}

const vertex = /* glsl */`
  varying vec3 skyRay;
  void main() {
    skyRay = position;
    vec4 clip = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.);
    gl_Position = clip.xyww;
  }
`

const fragment = /* glsl */`
  uniform sampler2D uWeather;
  uniform sampler2D uClouds;
  uniform float uCloudReady;
  uniform float uTime;
  varying vec3 skyRay;
  const float pi = 3.141592653589793;
  const vec3 sun = vec3(-.5793, .4073, -.7061);
  const vec3 warm = vec3(1.2, .90, .56);

  // Seeded star centres use one face-independent azimuthal grid. Their
  // apparent radii are tied to the sampling footprint at different DPIs.
  vec3 stars(vec2 p, float density, float amount) {
    vec2 tile = p * density;
    vec2 id = floor(tile);
    float seed = texelFetch(uWeather, ivec2(mod(id, float(textureSize(uWeather,0).x))), 0).a;
    vec2 cell = fract(tile) - .5 - .60*(fract(vec2(seed*42.41,seed*71.63))-.5);
    float width = min(.19, .5*length(fwidth(tile)));
    float dw = max(.018,width);
    float star = exp(-dot(cell,cell)/(dw*dw)) * smoothstep(.923,1.,seed);
    float flare = exp(-6.8*length(cell)/max(.32,dw*6.)) * smoothstep(.989,1.,seed);
    return mix(vec3(.38,.55,1.),vec3(1.,.91,.72),fract(seed*21.)) * (star + flare) * amount;
  }

  vec3 deepSpace(vec3 d) {
    vec2 sphere = vec2(atan(d.z,d.x)/pi,asin(clamp(d.y,-1.,1.))/pi);
    vec2 uv = sphere + vec2(.04,-.13);
    vec3 coarse = texture2D(uWeather,uv*1.5).rgb;
    vec3 dust = texture2D(uWeather,uv*5. + coarse.rg*.13).rgb;
    float galactic = dot(d,normalize(vec3(.34,.9,.18)));
    float band = exp(-abs(galactic-.23+.13*coarse.r)*4.5);
    float nebula = band * smoothstep(.20,.69,.55*coarse.r+.38*dust.g+.26*dust.b);
    vec3 space = vec3(.0027,.0055,.0145) + mix(vec3(.014,.045,.093),vec3(.1,.063,.099),coarse.b) * nebula;
    space += vec3(.016,.041,.08)*pow(1.-abs(d.y),5.);
    space += stars(sphere,67.,1.35);
    #ifndef ECONOMY
      space += stars(sphere.yx + vec2(.254,.391),138.,.47) * (.25+band);
    #endif
    return space;
  }

  float storm(vec2 uv) {
    vec3 base = texture2D(uWeather,uv*.7).rgb;
    vec2 drift = vec2(base.r-.5,base.g-.5);
    vec2 warped = uv+drift*.19;
    vec3 curl = texture2D(uWeather,warped*1.7).rgb;
    vec3 wisps = texture2D(uWeather,warped*4. + .12*curl.bg).rgb;
    return base.r*.27 + curl.g*.41 + wisps.g*.23 + wisps.b*.13;
  }

  // Sample the satellite field around a tilted axis. Equirectangular
  // longitude is half the latitude scale. A second offset sample casts
  // cloud shadows onto the day side and gives the storm banks relief.
  vec2 fronts(vec3 n,vec3 variation,float dusk) {
    vec3 axis=vec3(.912*n.x+.410*n.y,.912*n.y-.410*n.x,n.z);
    vec2 chart=vec2(atan(axis.x,axis.z)*.5,asin(clamp(axis.y,-1.,1.)))/pi;
    chart+=vec2(.805+.000063*uTime,.5);
    chart+=(variation.bg-.47)*vec2(.0011,.0019);
    vec2 sunward=vec2(.0016,-.0021)*(.43+dusk);
    float mass=texture2D(uClouds,chart).r;
    float lee=texture2D(uClouds,chart+sunward).r;
    return vec2(mass,lee);
  }

  ${aurora}
  vec3 waterWorld(vec3 d, vec3 space) {
    vec3 centre = normalize(vec3(.108,.082,-.99));
    const float radius = .556;
    float proj = dot(d,centre);
    if (proj < .56) return space;
    vec3 v = d*proj-centre;
    float r = length(v) / radius;
    float edge = 1. - r;
    float aa = clamp(fwidth(r),.0003,.01);
    float litRim = smoothstep(-.27,.61,dot(v/radius,sun));
    vec3 skyBlue = mix(vec3(.024,.12,.37),vec3(.12,.54,1.3),litRim);
    vec3 halo = skyBlue*(.065*exp(-7.*abs(edge)) + .32*exp(-46.*abs(edge)) + 1.45*exp(-175.*abs(edge)));
    halo *= smoothstep(.56,.73,proj);
    if (edge < -aa) return space + halo;
    // Intersect the near shell of the sphere, then evaluate the spherical
    // surface. The weather and the seabed have distinct angular velocities.
    vec3 n = normalize(v/radius-d*sqrt(max(0.,1.-r*r)));
    float nl = dot(n,sun);
    float day = smoothstep(-.17,.23,nl);
    float diffuse = .047 + 1.18 * pow(max(0.,nl),.68);
    vec2 uv = vec2(atan(n.x,n.z),asin(clamp(n.y,-1.,1.)))/pi;
    uv.x += .000058*uTime + .173;
    vec2 dir = vec2(-.0013,.001);
    vec3 field = texture2D(uWeather, uv*1.5+.3).rgb;
    vec3 relief = texture2D(uWeather,uv*4.+field.rg*.17).rgb;
    float land = field.r + (relief.g-.5)*.425 + (relief.b-.38)*.105;
    float coast = smoothstep(.515,.524,land);
    float reef = exp(-abs(land-.519)*78.);
    vec3 ocean = vec3(.012,.094,.264) + vec3(.024,.151,.159)*reef;
    vec3 rock = mix(vec3(.058,.12,.083),vec3(.31,.254,.18),smoothstep(.47,.72,land+relief.b*.11));
    rock *= .3+1.6*relief.g;
    rock += .59*smoothstep(.72,.77,land+relief.g*.11);
    vec3 ground = mix(ocean,rock,coast)*diffuse;
    float glint = pow(max(0.,dot(reflect(d,n),sun)),32.);
    ground += vec3(.63,.85,1.) * glint * (1.-coast) * day;

    vec2 cloudUV = uv + vec2(.025*sin(uv.y*13.),.027*cos(uv.x*17.)) + vec2(.000072*uTime,.4);
    vec2 swirl = cloudUV - vec2(.29,.545);
    float cyclone = exp(-dot(swirl,swirl)*57.)*2.7;
    cloudUV += mat2(cos(cyclone)-1.,sin(cyclone),-sin(cyclone),cos(cyclone)-1.)*swirl;
    // Shear high-altitude wisps around the storm centre. Keep fine cloud
    // shadows in a shared texture so they survive camera movement.
    vec2 wind = vec2(.076*sin(61.*cloudUV.y),.021*cos(63.*cloudUV.x));
    vec3 cumulus = texture2D(uWeather,(cloudUV+wind*.08)*19.+relief.bg*.21).rgb;
    float clouds,shadow,billow;
    float shadowAngle=1.-smoothstep(.0,.58,nl);
    if(uCloudReady>.5){
      vec2 pressure=fronts(n,cumulus,shadowAngle);
      float cover=pressure.x*(.87+.29*cumulus.g);
      clouds=smoothstep(.031,.671,cover);
      shadow=smoothstep(.055,.83,pressure.y);
      billow=.39*cover+.48*(clouds-shadow)+.11*cumulus.g;
    }else{
      float vapor=storm(cloudUV)+.042*(cumulus.g-.48);
      clouds=smoothstep(.453,.58,vapor);
      #ifdef ECONOMY
        shadow=0.;
      #else
        shadow=smoothstep(.445,.58,storm(cloudUV-dir*3.));
      #endif
      billow=smoothstep(.48,.67,vapor)+.38*(clouds-shadow);
    }
    ground*=1.-.73*shadow;
    vec3 stormLight=mix(vec3(.078,.12,.21),vec3(.93,.963,.995),clamp(billow+.37,0.,1.));
    stormLight*=mix(.99,1.42,clouds)*diffuse;
    stormLight+=vec3(.009,.016,.038)*(1.-day);
    stormLight+=vec3(.185,.103,.043)*exp(-abs(nl-.026)*19.)*clouds;
    float phaseShade=1.-smoothstep(-.93,-.28,nl);
    stormLight*=1.-.48*phaseShade;
    float shelf = smoothstep(.495,.57,relief.g) * smoothstep(.43,.61,land);
    vec2 street = uv*11. + relief.rg*.023;
    vec4 metropolis = texture2D(uWeather,street);
    float lights = smoothstep(.63,.79,metropolis.g) + .16*smoothstep(.59,.72,metropolis.r);
    lights *= .47+.8*texture2D(uWeather,street*3.8).b;
    ground += vec3(2.43,1.16,.32)*(1.-day)*shelf*lights*(.35+metropolis.a);
    vec3 globe = mix(ground,stormLight,clouds);
    float airMass = pow(1.-max(0.,dot(-d,n)),2.7);
    globe += (.026+.24*day)*vec3(.06,.27,.61);
    globe = mix(globe,skyBlue,airMass*.71);
    #ifndef ECONOMY
      globe += magneticOval(n,d,day,max(.0,dot(n,-d)));
    #endif
    globe += vec3(.7,1.3,2.)*exp(-300.*abs(edge))*(.25+litRim);
    return mix(space,globe,smoothstep(-aa,aa,edge)) + halo;
  }

  void main() {
    vec3 d = normalize(skyRay);
    vec3 color = waterWorld(d,deepSpace(d));
    float angle = length(d - normalize(sun));
    vec2 axis = d.xy - sun.xy;
    float bloom = .023*exp(-angle*1.4)+.15*exp(-angle*8.)+2.55*exp(-angle*48.);
    float corona = 6.*(1.-smoothstep(.009,.015,angle));
    float spike = exp(-abs(axis.y)*560.)*exp(-abs(axis.x)*13.)*.73;
    color += warm*(bloom+corona+spike*smoothstep(.92,1.,dot(d,sun)));
    gl_FragColor = vec4(color,1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`

export function createFirmament(quality) {
  const low = quality === 'low'
  const ready={value:0}
  // The procedural weather remains available offline and during asset
  // loading. The compact graphics tier skips the extra texture entirely.
  const clouds=low||typeof Image==='undefined'?null:new THREE.TextureLoader()
    .load('/ship/2k_earth_clouds.jpg',()=>{ready.value=1})
  if(clouds){
    clouds.wrapS=THREE.RepeatWrapping
    clouds.anisotropy=4
    clouds.name='Aphelion / satellite weather'
  }
  const material = new THREE.ShaderMaterial({
    defines: low ? { ECONOMY: 1 } : {},
    uniforms: {
      uWeather: { value: bakeWeather(low ? 256 : 512) }, uTime: { value: 0 },
      uClouds: {value:clouds}, uCloudReady:ready
    },
    vertexShader: vertex,
    fragmentShader: fragment,
    depthWrite: false,
    side: THREE.BackSide
  })
  const dome = new THREE.Mesh(new THREE.BoxGeometry(2,2,2), material)
  dome.name = 'Aphelion / Lumen and the terminator'
  dome.frustumCulled = false
  dome.renderOrder = 104
  return dome
}
