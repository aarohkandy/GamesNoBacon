// A pair of swept arcs keeps the parked blades connected to cleaner lanes.
// The side windows share their own continuous row of upholstered seats.
export const droplets=/* glsl */`
  uniform sampler2D cabCard;
  uniform float glassTime;
  float beadRandom(vec2 p) {
    vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));
    q+=dot(q,q.yzx+33.33);
    return fract((q.x+q.y)*q.z);
  }
  vec3 rain(vec2 pt) {
    vec2 cell=floor(pt);
    float a=beadRandom(cell);
    float b=beadRandom(cell+vec2(499.,103.));
    vec2 uv=fract(pt)-.5-.622*(vec2(a,b)-.5);
    uv.y*=.831;
    float size=.044+.16*a*a;
    float bead=(1.-smoothstep(size*.7,size*1.2+.04,length(uv)))*smoothstep(.21,.42,b);
    return vec3(uv*bead,bead);
  }
  float arc(vec2 p) {
    float distanceFromPivot=length(p);
    return smoothstep(.062,.105,distanceFromPivot)*(1.-smoothstep(.389,.393,distanceFromPivot))
             *(1.-smoothstep(.015,.047,p.x))*smoothstep(.019,.048,p.y);
  }
`

export const taxiGlass=/* glsl */`
  bool front=N.x<-.61;
  bool sideWindow=abs(N.z)>.7;
  vec2 st=local;
  vec2 uv=st*vec2(1.,sideWindow?.668:.423);
  float wipe=front?max(arc(uv-vec2(.483,-.019)),arc(uv-vec2(.945,-.018))):0.;
  float visible=1.-smoothstep(4.7,11.,length(eyeDir));
  vec3 beads=rain(uv*vec2(101.,94.));
  vec3 film=rain(uv*vec2(37.,36.)+vec2(0.,glassTime*.39));
  beads=(beads+film*.51)*(.84-.714*wipe)*visible;
  // Raked glass catches the elevated line, cool clouds and warm window rows.
  vec2 specuv=vec2(probe.x,.408+.411*reflected.y-.156*max(0.,N.y));
  specuv+=beads.xy*.212;
  vec3 sky=texture2D(streetStrip,specuv).rgb;
  // A second polar projection keeps the top of the sky continuous when
  // the reflection crosses the zenith of the curved windshield.
  vec2 topUV=vec2(.38,.867)+reflected.zx*vec2(.227,.217)+beads.xy*.14;
  vec3 clouds=textureLod(streetStrip,topUV,1.87).rgb*vec3(.591,.666,.789);
  sky=mix(sky,clouds,smoothstep(.818,.993,reflected.y));
  vec2 shift=dir*vec2(.187,.29);
  if(front)shift.y+=.137;
  vec2 upholstery=clamp(st+shift+beads.xy*.116,vec2(.015),vec2(.985));
  vec2 sampleCard=sideWindow?vec2(upholstery.x,.382+.23*upholstery.y)
                           :vec2(upholstery.x,.629+.366*upholstery.y);
  vec3 inside=texture2D(cabCard,sampleCard*vec2(.5,1.)).rgb;
  float reflection=.38+.31*pow(1.-angle,2.);
  float seal=smoothstep(.0,.042,min(local.y,1.-local.y));
  vec3 dash=inside*vec3(.44,.58,.62);
  vec3 lightInGlass=mix(dash,sky,reflection);
  lightInGlass*=mix(.871,1.07,st.y);
  lightInGlass+=vec3(.47,.73,.923)*(.024*(1.-wipe)+.123*beads.z+1.7*max(0.,beads.y));
  glazing=lightInGlass*(.366+.634*seal);
`
