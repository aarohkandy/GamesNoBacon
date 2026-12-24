// A single material across all three shores. Haze is computed in world space
// so it doesn't thicken and thin when a tower crosses the edge of the frame.
export const skylineVertex = /* glsl */`
  attribute vec2 facing;
  attribute vec3 tint;
  varying vec3 wall;
  varying vec3 toEye;
  varying vec3 paint;
  varying vec2 bay;
  varying vec2 finish;
  varying vec4 air;
  void main(){
    vec3 p = (modelMatrix * vec4(position,1.)).xyz;
    wall = normal;
    toEye = cameraPosition-p;
    bay = uv;
    paint = tint;
    finish = facing;
    float hill = max(0.,p.y+2.8*sin(p.x*.087+p.z*.053));
    float height = smoothstep(4.,112.,hill);
    vec3 vapor = mix(vec3(.75,.37,.272),vec3(.23,.24,.355),height);
    float depth = max(0.,length(toEye.xz)-53.);
    float mist = min(.79, .032+.00161*depth+.317*exp(-hill*.043));
    air = vec4(vapor,mist);
    gl_Position = projectionMatrix * viewMatrix * vec4(p,1.);
  }
`

export const skylineFragment = /* glsl */`
  varying vec3 wall;
  varying vec3 toEye;
  varying vec3 paint;
  varying vec2 bay;
  varying vec2 finish;
  varying vec4 air;
  uniform float clockTime;

  float noise21(vec2 key) {
    vec3 p = fract(key.xyx * vec3(.1031,.103,.0973));
    p += dot(p,p.yzx+33.33);
    return fract((p.x+p.y)*p.z);
  }

  void main(){
    vec3 n = normalize(wall);
    vec3 eye = normalize(toEye);
    float day = max(0.,dot(n,vec3(-.635,.371,-.677)));
    float sky = .5+.5*n.y;
    vec3 c = paint*(.34+.47*sky + day*vec3(1.65,.89,.63));
    float mode = finish.x;
    float seed = floor(finish.y+.5);
    vec2 spread = max(vec2(.001),fwidth(bay)*.54);
    float glow = 0.;
    if(mode>.5 && mode<1.5){
      vec2 tile = floor(bay);
      vec2 pane = fract(bay);
      // Warm offices share illumination in two- and three-window groups.
      float office = noise21(vec2(floor(tile.x*.4),tile.y)+seed);
      float shade = noise21(tile+seed*1.17);
      vec2 glassMask = 1.-smoothstep(vec2(.449,.351)-spread,vec2(.449,.351)+spread,abs(pane-.5));
      float detail = 1.-smoothstep(.21,.53,max(spread.x,spread.y));
      float glass = mix(.61,glassMask.x*glassMask.y,detail);
      vec3 ray = reflect(-eye,n);
      float horizon = smoothstep(.04,.44,ray.y+.035*(shade-.5));
      vec3 reflection = mix(vec3(.91,.425,.252),vec3(.125,.281,.472),horizon);
      float glint = pow(max(0.,dot(ray,vec3(.479,.253,.84))),65.);
      float fresnel = pow(1.-clamp(dot(n,eye),0.,1.),3.);
      vec3 glazing = paint*(.48+.39*shade)+reflection*(.14+.36*fresnel);
      glazing += vec3(.87,.491,.263)*glint*(.26+.39*shade);
      float lit = smoothstep(.75,.82,office)*smoothstep(.08,.26,shade);
      vec3 room = mix(vec3(.385,.729,.88),vec3(1.,.556,.247),step(.265,shade));
      float blinds = mix(.64,1.,smoothstep(.14,.42,pane.y));
      glazing = mix(glazing,room*(.58+.51*office)*blinds,lit*detail);
      c = mix(c*.47,glazing,glass);
      glow = .31*lit*glass*detail;
    } else if(mode>1.5 && mode<2.5) {
      c = paint;
      glow = .63;
    } else if(mode>2.5 && mode<3.5) {
      float flash = smoothstep(.71,.96,sin(2.93*clockTime+seed));
      c = paint*(.21+1.35*flash);
      glow = flash*.84;
    } else if(mode>3.5) {
      // Lift carriages behind narrow glazed tracks, with a dim trailing lamp.
      float travel = .51+.432*sin(clockTime*.32+seed);
      float cab = 1.-smoothstep(.012,.027,abs(bay.y-travel));
      c = paint*.29+vec3(1.,.72,.382)*cab;
      glow = .76*cab;
    }
    gl_FragColor = vec4(mix(c,air.rgb,air.a*(1.-glow)),1.);
    #include <colorspace_fragment>
  }
`
