// Art-directed sRGB sky colors. Output conversion is deferred to the final fragment.
export const domeVertex = /* glsl */`
  varying vec3 direction;
  void main() {
    direction = position;
    // Cancel translation and draw at the far plane. No visible dome seam on a long walk.
    vec4 clip = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0);
    gl_Position = clip.xyww;
  }
`

const common = /* glsl */`
  uniform sampler2D weather;
  uniform float clockTime;
  uniform vec3 sun;
  const vec3 orb = vec3(-0.166, 0.365, -0.916);
  const float radius = 0.213;
  vec2 noise2(vec2 p) {
    vec2 f = fract(p);
    return texture2D(weather, (floor(p) + f*f*(3.0-2.0*f) + 0.5)/256.0).rg;
  }
  float noise(vec2 p) { return noise2(p).r; }
  vec3 displayLinear(vec3 c) {
    c = max(c, vec3(0.0));
    return mix(c / 12.92, pow((c + 0.055) / 1.055, vec3(2.4)), step(0.04045, c));
  }
  vec3 daylight(vec3 d) {
    float h = max(d.y, 0.);
    float mu = clamp(dot(sun,d),0.,1.);
    float air = exp(-pow(4.5*h,1.17));
    vec3 horizon = mix(vec3(.745,.818,.886),vec3(1.,.812,.646),smoothstep(.06,.98,mu));
    vec3 sky = mix(vec3(.069,.177,.36),vec3(.305,.556,.776),exp(-1.89*h));
    vec3 c = mix(sky,horizon,air);
    // Broad forward scattering and a tighter aureole around the solar limb.
    c += vec3(.217,.141,.071)*pow(mu,8.) + vec3(.275,.199,.094)*pow(mu,51.);
    c += vec3(.448,.331,.153)*pow(mu,241.);
    return c;
  }
`

export const domeFragment = /* glsl */`
  varying vec3 direction;
  ${common}

  vec3 planet(vec3 background, vec3 d) {
    vec3 center = normalize(orb);
    float dist = dot(d, center);
    vec3 delta = d * dist - center;
    float edge = length(delta) / radius;
    if (dist < .8 || edge > 2.28) return background;
    // The ring lies in the equatorial plane of the gas giant. Its far arc is
    // hidden behind the sphere and its near arc crosses the illuminated face.
    vec3 east = normalize(cross(center, vec3(0.,1.,0.)));
    vec3 north = cross(east,center);
    vec3 axis = normalize(north - .30*east - .26*center);
    float rToPlane = dot(center, axis) / min(-.0001, dot(d, axis));
    vec3 ringPt = (rToPlane*d-center)/radius;
    float r = length(ringPt);
    float z = sqrt(max(1.-edge*edge,0.));
    float hit = dist - radius*z;
    vec3 c = background;
    float haze = .036 + .35*(1.-smoothstep(.025,.41,d.y));
    vec3 glow = vec3(.38,.51,.58) * exp(-max(edge-1.,0.)*16.);
    c += glow * .32;
    if (edge < 1.012) {
      vec3 n = normalize(delta/radius - d*z);
      float latitude = dot(n, axis);
      float u = dot(n,east);
      float drift = clockTime*.0013;
      vec2 p = vec2(u + drift, latitude);
      // Alternating wide gaseous currents and very fine cloud ribbons.
      vec2 curl = noise2(p*vec2(3.7,8.) + 11.2)-.5;
      // One persistent oval storm distorts the jet stream and pulls the
      // narrow ribbons into its wake. It stays in planetary coordinates.
      vec2 v = (p-vec2(-.45,.131))*vec2(4.52,9.25);
      float vortex = dot(v,v);
      float twist = 2.44*exp(-.94*vortex);
      vec2 coil = mat2(cos(twist),sin(twist),-sin(twist),cos(twist))*v;
      float band = latitude + curl.x*.044 + .01*sin(12.*u+latitude*9.) + (coil.y-v.y)*.111;
      vec2 cloud = noise2(vec2(u*7.+drift*3.,band*57.) + curl.yx*.8);
      band += .014*(cloud.g-.5);
      float eye = 1.-smoothstep(.09,.56,vortex);
      float wake = exp(-3.1*abs(vortex-.78));
      float ink = noise(vec2(5.,band*13.2+7.));
      float detail = noise(vec2(p.x*11.,band*181.));
      float ribbon = .5+.5*sin(36.*band + 1.6*ink);
      vec3 gas = mix(vec3(.283,.45,.59),vec3(.855,.726,.64),smoothstep(.2,.91,ink));
      gas = mix(gas,vec3(.67,.789,.81),ribbon*.37);
      gas += (cloud.r-.5)*.139 + (detail-.5)*.089;
      gas = mix(gas,vec3(.714,.423,.276)+.12*cloud.r,eye*.57);
      gas += vec3(.136,.154,.145)*wake;
      vec3 source = normalize(-east*.87 + north*.23 + center*.39);
      float lambert = max(0., dot(n,source));
      float terminator = smoothstep(-.25,.45,dot(n, source));
      vec3 shade = mix(vec3(.112,.19,.36),vec3(.247,.303,.504),.5+.5*n.y);
      vec3 surface = mix(shade + .17*gas,
        gas*(.72+.49*sqrt(lambert)) + vec3(.153,.07,.045), terminator);
      // Rings cast a soft shadow on the near hemisphere.
      float l = -latitude / dot(axis,source);
      float s = length(n + source*l);
      surface *= 1.-.21*smoothstep(1.25,1.38,s)*(1.-smoothstep(1.79,1.96,s))*step(0.,l);
      float rim = pow(1.-z,3.);
      surface += rim * mix(vec3(.34,.58,.79),vec3(1.,.85,.605),terminator);
      surface += vec3(.048,.114,.151) * pow(1.-z,1.2);
      surface = mix(surface,background,haze);
      c = mix(c,surface,1.-smoothstep(.996,1.005,edge));
    }
    if (r > 1.17 && r < 2.16 && (edge > .999 || rToPlane < hit)) {
      float inner = smoothstep(1.175,1.32,r) * (1.-smoothstep(1.64,1.69,r));
      float outer = smoothstep(1.708,1.724,r) * (1.-smoothstep(1.934,1.94,r));
      float strand = smoothstep(1.988,1.997,r)*(1.-smoothstep(2.008,2.018,r));
      float thin = smoothstep(2.084,2.091,r)*(1.-smoothstep(2.104,2.11,r));
      float dust = noise(vec2(r*137.,3.));
      float pattern = .71+.12*sin(r*75.)+.17*dust;
      float alpha = (.61*inner+.88*outer+.83*strand+.6*thin)*pattern;
      alpha *= 1.-.86*(1.-smoothstep(.002,.014,abs(r-1.543)));
      float shade = smoothstep(-.4,.37, -dot(ringPt,east));
      vec3 rock = mix(vec3(.81,.815,.902),vec3(1.13,.94,.77),shade);
      // The planet interrupts the sunlit arc on the far side.
      vec3 beam = normalize(-east*.87 + north*.23 + center*.39);
      float along = dot(ringPt,beam);
      float shadow = (1.-smoothstep(.9,1.05,length(ringPt-along*beam)))*step(along,0.);
      rock *= (.86+.26*dust)*(1.-.48*shadow);
      c = mix(c,rock,alpha*(1.-haze*.6));
    }
    return c;
  }

  void main() {
    vec3 d = normalize(direction);
    vec3 c = daylight(d);
    if (d.y > .18) {
      vec2 cell = 186.*d.xz/(1.+d.y);
      vec2 rand = texture2D(weather,(floor(cell)+.5)/256.).rg;
      float star = 1.-smoothstep(.006,.135,length(fract(cell)-.3-.4*rand));
      c += vec3(.86,.955,1.)*star*step(.959,rand.x)*smoothstep(.34,.79,d.y)*(.10+.41*rand.y);
    }
    c = planet(c,d);
    float sunDist = length(d - sun);
    float disc = 1.-smoothstep(.016,.0185,sunDist);
    c = mix(c, vec3(1.21,1.115,.924),disc);
    float h = max(d.y,0.);
    if (h > .012) {
      // Advect cloud masses and their higher wisps at separate wind speeds.
      vec2 plane = d.xz/(h+.079);
      vec2 wind = vec2(clockTime*.0054, clockTime*.0017);
      vec2 p = plane*vec2(1.57,2.66)+wind+vec2(7.03,29.);
      vec2 warp = noise2(p*.71)-.5;
      vec2 q = p + warp*.94;
      vec2 low = noise2(q);
      vec2 mid = noise2(q*2.18+wind*.62);
      vec2 fine = noise2(q*4.8 + mid*.81);
      vec2 grain = noise2(q*10.7 + fine*.94);
      vec2 fringe = noise2(q*23.1 + grain*.8);
      vec2 volume = .51*low+.245*mid+.14*fine+.073*grain+.032*fringe;
      float body = volume.x - .067*abs(fringe.y-.5);
      float fade = smoothstep(.018,.129,h)*(1.-smoothstep(.46,.88,h));
      float clear = smoothstep(.104,.317,length(d-orb));
      float back = pow(clamp(dot(d,sun),0.,1.),11.);
      // Sample toward the source to expose sunward rims and leave the
      // undersides in blue skylight. The two samples share the warp field.
      vec2 toward = normalize(sun.xz)*vec2(.126,.188);
      float upstream = .55*noise(q+toward)+.27*noise((q+toward)*2.18+wind*.62)+.09;
      float lit = smoothstep(-.112,.147,body-upstream);
      float edge = 1.-smoothstep(.524,.725,body);
      float density = smoothstep(.504,.68,body);
      vec3 cloud = mix(vec3(.408,.507,.637),vec3(.914,.868,.83),.64*lit+.36*edge);
      cloud += vec3(.154,.091,.047)*edge + vec3(.211,.133,.046)*back;
      cloud += (fine.y-.5)*.082 + (grain.x-.5)*.052;
      float cirrus = noise(p*vec2(.67,4.56)+warp*.73-wind*1.34);
      float veil = smoothstep(.43,.78,volume.y)*(.22+.18*cirrus);
      c = mix(c,vec3(.915,.897,.903),veil*fade*(.26+.74*clear));
      c = mix(c,cloud,fade*density*(.31+.58*clear));
    }
    float dither = fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.005838))))-.5;
    gl_FragColor = vec4(displayLinear(c + dither*.0039),1.);
    #include <colorspace_fragment>
  }
`

export const seaVertex = /* glsl */`
  varying vec3 world;
  uniform float clockTime;
  void main() {
    world = (modelMatrix * vec4(position, 1.)).xyz;
    world.y += .026*sin(.63*world.z-clockTime*1.14+.42*world.x)
             + .017*sin(.51*world.x + clockTime*.94);
    gl_Position = projectionMatrix * viewMatrix * vec4(world,1.);
  }
`

export const seaFragment = /* glsl */`
  varying vec3 world;
  ${common}

  // Intersect the reflected ray with the vertical plane of the west observation wheel.
  // This costs no secondary camera and stays in perspective as the player moves.
  vec3 wheelReflection(vec3 ray, float dist, vec2 ripple) {
    vec3 normal = vec3(.76,0.,.65);
    vec3 wheel = vec3(-70.,-20.1,-43.);
    float angle = dot(normal,ray);
    if (abs(angle)<.046) return vec3(0.);
    float t = dot(wheel-cameraPosition,normal)/angle;
    if (t<dist || t>208.) return vec3(0.);
    vec3 offset = cameraPosition + ray*t - wheel;
    vec2 uv = vec2(dot(offset,vec3(-.65,0.,.76)),offset.y);
    uv += (t-dist)*vec2(.35,1.29)*ripple;
    float r = length(uv);
    float rim = 1.-smoothstep(.25,2.12,abs(r-15.5));
    float lights = 1.-smoothstep(.28,1.75,abs(r-12.8));
    float hub = 1.-smoothstep(.92,6.,r);
    return (.54+.34*ripple.y)*(.53*rim*vec3(.18,.95,.98)+(.5*lights+hub)*vec3(.99,.574,.27));
  }

  void main() {
    vec3 v = world - cameraPosition;
    float dist = length(v);
    vec3 d = v/dist;
    float t = clockTime;
    vec2 p = world.xz;
    vec2 a = noise2(p*vec2(.62,.37) + vec2(-.2*t,.09*t))-.5;
    vec2 b = noise2(p*vec2(2.17,.92) + a*.32 + vec2(.43*t,-.23*t))-.5;
    vec2 wave = noise2(p*vec2(5.8,2.6)+vec2(-.83*t,.39*t)+b*.65)-.5;
    vec2 glints = noise2(p*vec2(17.,12.)+wave*.20+vec2(.63*t,-.41*t))-.5;
    vec2 slope = a*.162 + b*.116 + wave*.102 + glints*.061;
    vec3 n = normalize(vec3(slope.x,1.,slope.y));
    vec3 r = reflect(d,n);
    float glancing = 1.-clamp(-d.y,.0,1.);
    float fresnel = .11+.83*pow(glancing,4.);
    vec3 deep = mix(vec3(.016,.114,.175),vec3(.069,.317,.364),.58+a.y*.42+b.x*.19);
    vec3 reflected = daylight(r) * vec3(.82,.904,.975);
    vec3 mountains = mix(vec3(.108,.227,.353),vec3(.346,.375,.473),clamp(dist/320.,0.,1.));
    reflected = mix(mountains,reflected,smoothstep(-.056,.158,r.y+.018*sin(r.x*37.)));
    float gas = smoothstep(.968,.984,dot(r,orb));
    reflected = mix(reflected,vec3(.317,.433,.636)+.097*r.y,gas*.74);
    vec3 skyEast = normalize(cross(orb,vec3(0.,1.,0.)));
    vec3 skyNorth = normalize(cross(skyEast,orb));
    float rBand = length(vec2(dot(r,skyEast),3.65*dot(r,skyNorth-.30*skyEast)));
    float glimmer = smoothstep(.264,.304,rBand)*(1.-smoothstep(.413,.45,rBand));
    reflected += vec3(.176,.158,.127)*glimmer*smoothstep(.87,.925,dot(r,orb));
    vec3 c = mix(deep,reflected,fresnel);
    float disc = max(dot(r,sun),0.);
    float trail = max(dot(normalize(r.xz),normalize(sun.xz)),0.);
    c += vec3(.472,.29,.137) * (pow(disc,88.) + .31*pow(trail,59.));
    c += vec3(1.,.928,.687)*smoothstep(.9979,.99978,disc);
    float glitter = smoothstep(.225,.487,glints.x-.49*wave.y);
    c += vec3(.75,.574,.356)*pow(trail,121.)*glitter*glancing;
    c += vec3(.17,.24,.3)*smoothstep(.3,.57,glints.y+.31*wave.x)*glancing*glancing;
    if (dist<140.) c += wheelReflection(d,dist,slope*2.4);
    // Ghosts of the pier lights ripple vertically below the west quay.
    float quay = 1.-smoothstep(.0,44.,abs(p.x+44.));
    float lamp = pow(.5+.5*cos(.722*p.y+13.*slope.y+2.*a.y),14.);
    c += vec3(.97,.45,.185) * quay*lamp*max(.0,.39+wave.y+b.x*.63);
    c = mix(c,vec3(.666,.773,.852),smoothstep(128.,650.,dist)*.84);
    gl_FragColor = vec4(displayLinear(c),1.);
    #include <colorspace_fragment>
  }
`
