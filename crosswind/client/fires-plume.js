// Each volume sheds smoke parcels. They move through world space and share a
// continuous 3D turbulence field even though their light is integrated on cards.
export const smokeVertex = /* glsl */`
  attribute vec4 parcel;
  uniform float uTime, uSeed;
  varying vec2 vCoord;
  varying vec3 vPoint;
  varying float vAge;
  void main() {
    float age = fract(parcel.x + uTime * (.103 + parcel.y * .025));
    float h = .95 + age * (11.9 + parcel.y * 1.78);
    // Rising soot is sheltered by the wreck, then curls into the same
    // crosswind as the street rain once it clears the bodywork.
    vec2 drift = vec2(.172, -.045) * h * (1. + .116 * h);
    drift.x -= .21;
    drift += (parcel.zw - .5) * (.79 + age * 2.14);
    drift += vec2(sin(h * 1.36 - 1.7 * uTime + uSeed),sin(h * 1.67 - uTime)) * .36;
    vec3 center = vec3(drift.x, h, drift.y);
    float r = (.81 + 2.52 * sqrt(age)) * (.87 + .25 * parcel.y);
    vec3 right = normalize(vec3(viewMatrix[0][0], 0., viewMatrix[2][0]));
    vec2 p = position.xy * 2.;
    vec3 point = center + r * (p.x * right + vec3(0., p.y * 1.11, 0.));
    vPoint = point;
    vAge = age;
    vCoord = p;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(point, 1.);
  }
`

export const smokeFragment = /* glsl */`
  uniform highp sampler3D uFlow;
  uniform vec3 uCenter;
  uniform float uTime, uSeed, uFlicker, uOpacity;
  varying vec2 vCoord;
  varying vec3 vPoint;
  varying float vAge;
  void main() {
    float radial = dot(vCoord,vCoord);
    if (radial > 1.) discard;
    float age = vAge;
    float h = vPoint.y;
    vec3 advect = vec3(-.084, -.187, .019) * uTime;
    vec3 query = vPoint * vec3(.179, .157, .165) + advect + uSeed * .341;
    vec3 broad = texture(uFlow, query).rgb - .5;
    vec3 curl = texture(uFlow, query * 2.63 + broad * .38 + .18 * advect).rgb - .5;
    float fine = texture(uFlow, query * 6.75 + curl * .25).r - .5;
    float density = .635 - .89 * radial + broad.r * 1.20 + curl.b * .69 + fine * .28;
    float edge = smoothstep(-.077, .38, density) * (1. - smoothstep(.37, 1., radial));
    float shape = smoothstep(.004, .124, age) * (1. - smoothstep(.53, 1., age));
    float opacity = edge * shape * uOpacity * 1.27 * smoothstep(.68, 2.57, h);
    if (opacity < .008) discard;
    // Cool skylight catches the outside of each billow. An incandescent
    // underside picks up a decreasing contribution from the vehicle below.
    float sun = clamp(.21 + broad.g * .83 + curl.g * .52 +
      .41 * vCoord.y + .32 * vCoord.x - .51 * density, 0., 1.);
    vec3 shade = mix(vec3(.003,.0026,.0034), vec3(.093,.102,.121), sun);
    float farMist = smoothstep(16., 66., length(cameraPosition - uCenter));
    shade = mix(shade, vec3(.105,.146,.211), min(.69, age * age * .23 + .42 * farMist));
    float warm = exp(-max(0.,h-1.2) * 1.18) * uFlicker;
    // Intermittent hot eddies catch on pockets of fresh smoke. Do not
    // flood the entire plume with orange light above the flame front.
    float hotCell = smoothstep(.21, .51, .76 * broad.b + .51 * curl.g + .28 * fine);
    float hotLayer = smoothstep(1.6, 3.25, h) * (1. - smoothstep(3.6, 6.85, h));
    shade += vec3(.74,.085,.006) * warm * (.61 + .65 * curl.r + .53 * broad.b);
    shade += vec3(.81, .081, .003) * hotLayer * hotCell * uFlicker;
    gl_FragColor = vec4(shade, opacity);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`

export const hazeVertex = /* glsl */`
  varying vec2 vCoord;
  void main() {
    vCoord = position.xy * 2.;
    vec3 right = normalize(vec3(viewMatrix[0][0], 0., viewMatrix[2][0]));
    vec3 local = vec3(0., 1.55 + vCoord.y * 3.8, 0.) + vCoord.x * right * 3.4;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(local,1.);
  }
`

export const hazeFragment = /* glsl */`
  uniform float uFlicker, uSeed, uTime;
  uniform vec3 uCenter;
  varying vec2 vCoord;
  void main() {
    vec2 p = vCoord;
    p.x += .051 * sin(2.8 * uTime + uSeed) * p.y;
    float d = dot(p,p);
    float strength = max(0., exp(-4.3 * d) - .017);
    float range = length(cameraPosition - uCenter);
    float fog = (.123 + .033 * sin(uTime * 4.37)) * strength * smoothstep(.42, 2.8, range);
    gl_FragColor = vec4(vec3(1.51, .125, .004) * uFlicker, fog);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`

export const sparksVertex = /* glsl */`
  attribute vec4 parcel;
  uniform float uTime, uSeed;
  varying vec2 vCoord;
  varying float vAge, vHeat;
  vec3 drift(float t, vec4 seed) {
    float sway = (seed.z - .5) * 1.35;
    float phase = seed.y * 32. + uSeed;
    vec3 initial = vec3(sway, .34 + .86 * seed.w, (seed.y - .5) * 1.65);
    vec3 rise = vec3(1.75 * t + sway * 1.6, (3.85 + 3.73 * seed.w) * (1.37 - .33*t),
      (seed.x - .5) * 2.82 - .55);
    vec3 swirl = vec3(sin(t * 13.3 + phase), sin(t * 9.84 + phase), cos(t * 11.35 + phase));
    return initial + t * rise + (.055 + .14 * t) * swirl;
  }
  void main() {
    float t = fract(parcel.x + uTime * (.398 + .423 * parcel.z));
    vec4 pos = modelViewMatrix * vec4(drift(t, parcel), 1.);
    vec4 prev = modelViewMatrix * vec4(drift(t - .014, parcel), 1.);
    vec2 direction = normalize((pos.xy - prev.xy) + vec2(.0, .0001));
    vec2 perp = vec2(direction.y, -direction.x);
    vec2 p = position.xy * 2.;
    vCoord = p;
    vAge = t;
    vHeat = parcel.y;
    float width = (.0051 + parcel.w * .011) * (1. + .026 * max(0., -pos.z));
    pos.xy += perp * p.x * width + direction * p.y * (.013 + .053 * parcel.y);
    gl_Position = projectionMatrix * pos;
  }
`

export const sparksFragment = /* glsl */`
  varying vec2 vCoord;
  varying float vAge, vHeat;
  void main() {
    float t = vAge;
    float bright = smoothstep(.01, .12, t) * (1. - smoothstep(.51, .99, t));
    float alpha = (1. - smoothstep(.045, 1., dot(vCoord,vCoord))) * bright;
    vec3 ember = vec3(4.44, mix(.056, .92, vHeat * (1. - t)), .003);
    gl_FragColor = vec4(ember, alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`
