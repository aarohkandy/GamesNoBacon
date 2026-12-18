// Trace a magnetic oval at several heights above the spherical weather layer.
// Green emission peaks below the broader red and blue upper atmosphere. A
// change of viewing angle compresses the same curtain into a bright edge.
export const aurora=/* glsl */`
  vec3 magneticOval(vec3 n, vec3 d, float day, float incidence) {
    const vec3 axis = vec3(-.174,.823,.5405);
    const vec3 meridian = vec3(.9801,.1983,.013);
    const vec3 east = vec3(-.0984,.5319,-.841);
    float latitude = dot(n,axis);
    if(latitude<.548 || latitude>.95 || day>.9999) return vec3(0.);
    float phase = uTime*.127;
    float a = atan(dot(n,meridian),-dot(n,east));
    vec2 cloud = texture2D(uWeather,vec2(a*.118+.313,phase*.011+.26)).rg;
    float sweep = a+.117*sin(a*4.16-phase*.34)+.054*(cloud.r-.47);
    float bend = .036*sin(sweep*5.17+phase+.25)+.013*sin(a*13.7-.66*phase);
    bend += .169*(cloud.g-.491)+.006*sin(a*31.+phase*2.);
    float delta = latitude-(.742+bend);
    float envelope = (.48+.52*smoothstep(.18,.56,cloud.r))*(1.-.916*day);
    if(abs(delta)>.16)return vec3(0.);
    // Linearizing the shell intersection at the base gives the projected
    // altitude vector; tangent rays need a finite upper bound at the limb.
    vec3 up = -d/max(incidence,.19)-n;
    float slope = dot(up,axis);
    float flux = .55+.45*cos(a*7.-phase*.77);
    float stream = .28+.69*smoothstep(.32,.65,texture2D(uWeather,vec2(a*.312+.51,phase*.013+.352)).r);
    float grains = texture2D(uWeather,vec2(1.551*a+.02*phase,phase*.016+.711)).g;
    // The thin curtains fold back on themselves. Irregular spacing and
    // screen-space attenuation keep the rays from forming a picket fence.
    float fold = a+.00096*sin(74.*a+.77*phase)+.0041*(grains-.5);
    float fingers = texture2D(uWeather,vec2(8.2*fold-.041*phase,.081+delta*.028)).a;
    float thread = .94+.51*(fingers-.5);
    float band = delta+.024*(grains-.5)+.004*sin(46.*fold+.81*phase);
    float shimmer = (.34+.69*grains+.31*flux)*thread*stream;
    float green = exp2(-abs(band+.023*slope)*133.)+.43*exp2(-abs(band+.041*slope)*81.);
    float red = exp2(-abs(band+.074*slope)*58.);
    float second = exp2(-abs(band+.043+.012*sin(a*23.-phase))*90.);
    float ambient = exp2(-abs(band)*24.);
    vec3 glow = vec3(.024,.535,.351)*green + vec3(.183,.061,.197)*red;
    glow += vec3(.014,.171,.139)*second+vec3(.012,.067,.087)*ambient;
    return glow*envelope*shimmer;
  }
`
