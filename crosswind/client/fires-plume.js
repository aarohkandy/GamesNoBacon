// Soot, cinders and the burning bed under each wreck. Smoke puffs are few and
// eroded by the shared 3D field; their undersides take the light of the fire.
export const smokeVertex = /* glsl */`
  attribute vec4 parcel;
  uniform float uTime, uSeed, uSize;
  uniform vec2 uDrift;
  varying vec2 vCoord;
  varying vec3 vPoint;
  varying float vAge, vSeed, vFade;
  void main() {
    float age = fract(parcel.x + uTime * (.085 + parcel.y * .012));
    float h = 1.7 + age * (8.4 + parcel.y * 1.6) * mix(1., uSize, .5);
    // Sheltered by the wreck at first, then bent into the street crosswind.
    vec2 drift = uDrift * h * (.25 + .13 * h) - vec2(.1, 0.);
    drift += (parcel.zw - .5) * (.6 + age * 1.6);
    drift += vec2(sin(h * 1.3 - 1.6 * uTime + uSeed), sin(h * 1.6 - uTime)) * .25 * age;
    vec3 world = (modelMatrix * vec4(0., h, 0., 1.)).xyz + vec3(drift.x, 0., drift.y);
    float radius = (.5 + 1.9 * sqrt(age)) * (.8 + .4 * parcel.y) * mix(1., uSize, .6);
    vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
    vec3 up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
    vec2 p = position.xy * 2.;
    world += radius * (p.x * right + p.y * up);
    vCoord = p;
    vPoint = world;
    vAge = age;
    vSeed = parcel.w * 7.;
    vFade = smoothstep(.6, 3.2, distance(cameraPosition, world - radius * (p.x * right + p.y * up)));
    gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.);
  }
`

export const smokeFragment = /* glsl */`
  uniform highp sampler3D uFlow;
  uniform vec3 uCenter;
  uniform float uTime, uFlicker, uOpacity, uThin;
  varying vec2 vCoord;
  varying vec3 vPoint;
  varying float vAge, vSeed, vFade;
  void main() {
    float radial = dot(vCoord, vCoord);
    float shape = smoothstep(.0, .14, vAge) * (1. - smoothstep(.5, 1., vAge)) * vFade;
    if (radial > 1. || shape < .01) discard;
    vec3 q = vPoint * .21 + vSeed * .13;
    q.y -= uTime * .19;
    vec3 a = texture(uFlow, q).rgb - .5;
    vec3 b = texture(uFlow, q * 2.7 + a * .4 + vec3(0., -uTime * .11, 0.)).rgb - .5;
    float density = .78 - radial * .9 + a.r * 1.7 + b.r * .8;
    float alpha = smoothstep(.0, .5, density) * (1. - smoothstep(.6, 1., radial)) * shape * uOpacity * uThin;
    if (alpha < .008) discard;
    float lit = clamp(.45 + vCoord.y * .35 + a.g * 1.4 + b.g, 0., 1.);
    vec3 color = mix(vec3(.002, .0018, .002), vec3(.022, .027, .04), lit);
    // Firelight from below falls off quickly and catches the lumpy underside.
    float height = max(0., vPoint.y - uCenter.y - .9);
    float under = clamp(.55 - vCoord.y * .7 + b.b * 1.8 + a.b, 0., 1.);
    color += vec3(.5, .09, .008) * exp(-height * 1.6) * under * under * uFlicker;
    gl_FragColor = vec4(color, alpha);
  }
`

// Charred bed with glowing seams: cabin floor, engine bay and spilled fuel.
export const bedVertex = /* glsl */`
  attribute vec4 spot;
  attribute vec3 form;
  varying vec2 vCoord, vPlace;
  varying float vDark;
  void main() {
    vec3 local = spot.xyz + vec3(position.x * form.x, 0., -position.y * form.y);
    vCoord = position.xy * 2.;
    vPlace = local.xz;
    vDark = form.z;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(local, 1.);
  }
`

export const bedFragment = /* glsl */`
  uniform highp sampler3D uFlow;
  uniform float uTime, uFlicker, uSeed;
  varying vec2 vCoord, vPlace;
  varying float vDark;
  void main() {
    vec3 a = texture(uFlow, vec3(vPlace * .42 + uSeed * .2, uTime * .045)).rgb - .5;
    vec3 b = texture(uFlow, vec3(vPlace * 1.35, uTime * .11 + uSeed)).rgb - .5;
    float mask = 1. - smoothstep(.35, 1., length(vCoord) + a.r * 1.3 + b.r * .5);
    if (mask <= 0.) discard;
    float seam = smoothstep(.025, .0, abs(b.g + a.g * .5)) * smoothstep(-.02, .14, a.b);
    float pool = smoothstep(.16, .34, a.b + b.b * .7);
    float heat = mask * mask * (seam * .7 + pool) * (.7 + .3 * sin(uTime * 3.1 + a.g * 40.)) * uFlicker;
    vec3 glow = mix(vec3(.35, .016, .001), vec3(2.6, .5, .02), smoothstep(.35, 1.1, heat)) * heat;
    gl_FragColor = vec4(glow, mask * vDark);
  }
`

export const sparksVertex = /* glsl */`
  attribute vec4 parcel;
  uniform float uTime, uSeed;
  varying vec2 vCoord;
  varying float vAge, vHeat;
  vec3 drift(float t, vec4 seed) {
    float phase = seed.y * 32. + uSeed;
    vec3 initial = vec3((seed.z - .5) * 1.5, .85 + .7 * seed.w, (fract(seed.y * 7.31) - .5) * 2.8 + .1);
    vec3 rise = vec3(1.9 * t + (seed.z - .5) * 1.4, (2.6 + 4.6 * seed.w * seed.w) * (1.3 - .35 * t),
      (seed.x - .5) * 1.8 - .4);
    vec3 swirl = vec3(sin(t * 13.3 + phase), sin(t * 9.84 + phase), cos(t * 11.35 + phase));
    return initial + t * rise + (.04 + .22 * t) * swirl;
  }
  void main() {
    float t = fract(parcel.x + uTime * (.33 + .36 * parcel.z));
    vec4 pos = viewMatrix * vec4(modelMatrix[3].xyz + drift(t, parcel), 1.);
    vec4 prev = viewMatrix * vec4(modelMatrix[3].xyz + drift(t - .012, parcel), 1.);
    vec2 direction = normalize((pos.xy - prev.xy) + vec2(.0, .0001));
    vec2 perp = vec2(direction.y, -direction.x);
    vec2 p = position.xy * 2.;
    vCoord = p;
    vAge = t;
    vHeat = parcel.y * (.6 + .4 * sin(uTime * 17. + parcel.w * 60.));
    float width = (.004 + parcel.w * parcel.w * .009) * (1. + .05 * max(0., -pos.z));
    pos.xy += perp * p.x * width + direction * p.y * (.012 + .045 * parcel.y);
    gl_Position = projectionMatrix * pos;
  }
`

export const sparksFragment = /* glsl */`
  varying vec2 vCoord;
  varying float vAge, vHeat;
  void main() {
    float t = vAge;
    float bright = smoothstep(.01, .09, t) * (1. - smoothstep(.5, .98, t));
    float alpha = (1. - smoothstep(.1, 1., dot(vCoord, vCoord))) * bright;
    vec3 ember = mix(vec3(1.6, .09, .004), vec3(8., 3.2, .5), clamp(vHeat * (1. - t), 0., 1.));
    gl_FragColor = vec4(ember, alpha);
  }
`
