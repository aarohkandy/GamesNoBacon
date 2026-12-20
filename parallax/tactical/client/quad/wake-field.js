// The lake and both moving shells share one scene-local set of uniforms.
// There is no translucent overlay: crests bend the same projected image
// of the rowers and the sky as the rest of the water.
const fields=new WeakMap()
export function wakeUniforms(scene){
  if(!fields.has(scene))fields.set(scene,{
    wakeCourse:{value:new Float32Array(2*4)},
    wakeRun:{value:new Float32Array(2*4)},
    wakeBlades:{value:new Float32Array(2*4*8*4)},
    wakeDrops:{value:new Float32Array(2*8*4)}
  })
  return fields.get(scene)
}

export const wakeGLSL=/* glsl */`
  uniform vec4 wakeCourse[2]; // shell centre in world XZ, forward vector
  uniform vec4 wakeRun[2];    // seconds, metres, instantaneous speed, visibility
  uniform vec4 wakeBlades[64];
  uniform vec4 wakeDrops[16];
  float wakeFroth=0.;
  float wakeShadow=0.;

  // Foam has a different spatial spectrum from the broad, periodic
  // swell. Rotate the fine octave to keep the two scales independent.
  float frothHash(vec2 uv) {
    vec3 k=fract(uv.xyx*vec3(.1103,.1277,.0987));
    k+=dot(k,k.zxy+21.51);
    return fract((k.x+k.y)*k.z);
  }
  float whiteWater(vec2 st){
    vec2 p=floor(st),q=fract(st);
    q=q*q*(3.-2.*q);
    return mix(mix(frothHash(p),frothHash(p+vec2(1.,0.)),q.x),
               mix(frothHash(p+vec2(0.,1.)),frothHash(p+1.),q.x),q.y)-.5;
  }

  float shellBeam(float z){
    float t=min(1.,abs(z)/8.38);
    float a=t*t,b=a*a;
    // Intersect the rolled bilge with the lake. The ends ride higher,
    // leaving a finer footprint in the water than the upper deck.
    float stem=b*b;
    float girth=.842-.413*stem-.254*smoothstep(.71,1.,stem);
    return .343*girth*(1.-.27*a-.704*stem);
  }

  void mooredOcclusion(vec2 xz){
    if(xz.y< -128.||xz.y> -82.||abs(xz.x)>27.4)return;
    float x=abs(xz.x);
    vec2 nearBoats=vec2(min(abs(x-15.),abs(x-9.)),abs(xz.y+119.));
    vec2 farBoats=vec2(min(abs(xz.x-20.),abs(xz.x-26.)),abs(xz.y+91.));
    vec2 st=nearBoats.y<farBoats.y?nearBoats:farBoats;
    if(st.x>1.28||st.y>8.65)return;
    float gap=max(0.,st.x-shellBeam(st.y));
    wakeShadow=.62*exp(-gap*5.4)*(1.-smoothstep(7.7,8.58,st.y));
  }

  vec2 bladeWater(vec2 uv,int first,vec2 textureNoise){
    // Each side has four spoons, separated by two sliding seats.
    int side=uv.x<0.?0:1;
    int base=first+side;
    vec2 delta=vec2(0.);
    for(int j=0;j<4;j++){
      int row=base+j*8;
      int seat=int(clamp(floor((uv.y-wakeBlades[row].y)/2.79+.5),0.,3.));
      vec4 strike=wakeBlades[row+seat*2];
      vec2 r=uv-strike.xy;
      if(dot(r,r)>1.69)continue;
      vec2 axis=vec2(sin(strike.w),cos(strike.w));
      vec2 normal=vec2(axis.y,-axis.x);
      float along=dot(r,axis),across=dot(r,normal);
      float chop=textureNoise.x+.54*textureNoise.y;
      if(j==0){
        float wet=strike.z;
        if(wet<.001)continue;
        // Pressure ridge ahead of the blade and a thin broken seam of
        // aerated water. Both disappear when the feather clears the lake.
        float d=length(vec2(max(abs(along)-.213,0.),across));
        float seam=1.-smoothstep(.012,.173,d);
        wakeShadow=max(wakeShadow,wet*seam*.56);
        float line=abs(d-.068+.108*chop);
        float fringe=1.-smoothstep(.012,.084,line);
        wakeFroth=max(wakeFroth,fringe*wet*clamp(.35+1.76*chop,.04,.87));
        delta+=normal*(sign(across)*wet*.162*fringe);
      }else{
        // Each pull leaves three decaying footprints. Rings move out
        // across the reflected image while the core spins down in place.
        float age=strike.z;
        float gain=j==1?.73:j==2?.52:1.;
        float strength=gain*(1.-smoothstep(.11,1.81,age))*smoothstep(0.,.042,age);
        if(strength<.004)continue;
        vec2 q=axis*(along*.816)+normal*across;
        float d=length(q);
        vec2 radial=q/max(d,.022);
        vec2 swirl=vec2(radial.y,-radial.x);
        float seed=dot(strike.xy,vec2(.71,.17));
        float width=.131+.048*age;
        float ring=d-(.122+.411*age)+chop*.071+.031*sin(seed+7.*d-5.*age);
        float envelope=exp(-ring*ring/(width*width));
        float crest=sin(35.*ring+.42*chop);
        float core=exp(-d*d*9.8);
        float arm=7.31*age+16.72*d+1.75*chop;
        float curls=dot(radial,vec2(cos(arm),sin(arm)));
        float secondary=sin(40.*ring-4.16)*exp(-15.*(ring+.12)*(ring+.12));
        delta+=strength*(radial*(crest*envelope*.171+core*.097*curls+secondary*.042)
                          +swirl*(sign(uv.x)*.209*core*curls));
        float beads=clamp(.064+1.87*chop+.21*curls,0.,.86);
        float hardCrest=max(0.,crest-.13);
        float flecks=beads*(.71*envelope*hardCrest+.39*core)*(1.-smoothstep(.14,1.28,age));
        wakeShadow=max(wakeShadow,strength*(.31*core+.19*envelope*max(0.,-crest)));
        wakeFroth=max(wakeFroth,strength*flecks);
      }
    }
    // A falling drip outruns the original release footprint. Secondary
    // ripples travel independently, at the point where that drop landed.
    int splash=first/4+side;
    int index=int(clamp(floor((uv.y-wakeDrops[splash].y)/2.79+.5),0.,3.));
    vec4 drip=wakeDrops[splash+2*index];
    vec2 dist=uv-drip.xy;
    if(drip.z>0.&&drip.z<.649&&dot(dist,dist)<.39){
      float age=drip.z;
      float d=length(dist);
      float impact=d-.067-age*.59+.017*textureNoise.y;
      float wave=exp(-121.*impact*impact)*sin(78.*impact);
      float energy=drip.w*(1.-smoothstep(.0,.64,age));
      delta+=dist*(energy*wave*.124/max(d,.03));
      wakeFroth=max(wakeFroth,.191*energy*max(0.,wave));
    }
    return delta;
  }

  vec2 racingWater(vec2 p,vec4 run,int first,vec2 world){
    float x=abs(p.x),front=8.38-p.y;
    float seconds=run.x;
    // Parallax-correct surface detail: short chop drifts with the lake,
    // independently of the pressure field attached to the hull.
    vec2 jitter=world+seconds*vec2(.192,-.107);
    float lace=whiteWater(jitter*11.81);
    float froth=whiteWater(mat2(26.,21.,-21.,26.)*world+seconds*vec2(.46,.91)+lace*.88);
    vec2 chop=vec2(lace,froth);
    float grains=chop.x+.46*chop.y;
    float energy=clamp(run.z*.206,.46,1.09);
    float wet=1.-smoothstep(8.18,8.53,abs(p.y));
    float gap=max(0.,x-shellBeam(p.y));
    float seam=exp(-gap*12.)*wet;
    wakeShadow=max(wakeShadow,.69*seam);
    float spark=smoothstep(-.04,.42,grains);
    float height=exp(-abs(gap-.048+.054*grains)*19.)*wet;
    float hairs=height*spark*(.167+.52*smoothstep(4.7,8.39,p.y));
    vec2 g=vec2(sign(p.x),.12)*height*.134;
    float bow=max(front,0.);
    float fade=(1.-smoothstep(9.,33.,bow))*smoothstep(-.22,.4,front);
    fade*=1.-smoothstep(6.1,8.57,x);
    float spread=.214*sqrt(bow)+.268*bow;
    // Water piles up on the curved stem, then sheds away on each side.
    float t=min(bow,2.3);
    float drift=.022+.062*t+.045*t*t;
    float edge=gap-drift+.022*grains;
    float climb=smoothstep(-.02,.22,front)*(1.-smoothstep(.67,2.19,front));
    float ridge=exp(-abs(edge)*19.)*climb;
    g+=vec2(sign(p.x),.184)*sign(edge)*ridge*.232;
    wakeShadow=max(wakeShadow,.49*climb*exp(-abs(edge-.07)*18.));
    hairs=max(hairs,ridge*(.103+.68*spark));
    float wind=sin(run.x*1.64+.319*p.y+p.x*.41);
    float k=x-spread+.086*grains+.019*min(5.,bow)*wind;
    float lip=exp(-abs(k)*(6.36-.155*min(32.,bow)));
    float train=6.19*sqrt(max(0.,bow+.62))+.136*run.y;
    float peak=sin(17.2*k+.534*grains+.19*bow+sin(train));
    lip*=.77+.23*cos(3.1*k+train);
    float pressure=cos(11.8*k+front*.504);
    vec2 slopeDir=vec2(sign(p.x),.318);
    g+=slopeDir*(peak*.19+pressure*.126)*lip*fade;
    float glint=max(0.,peak*.61+.39)*lip*fade*spark;
    float bowSpray=glint*(.104+.67*(1.-smoothstep(.48,4.76,bow)));
    wakeShadow=max(wakeShadow,lip*fade*max(0.,-peak)*.24);
    // A second, narrower wave rolls away from the stern. No repeated
    // white lines or bubbles attached to the oar shafts during recovery.
    float aft=-p.y-7.91;
    float trail=smoothstep(-.76,.67,aft)*(1.-smoothstep(4.,17.,aft));
    float v=x-.139-.197*aft+.057*grains+.073*wind;
    float lengthwise=sin(9.2*aft+2.07*run.y+grains);
    float crest=exp(-abs(v)*6.1);
    float disturbed=exp(-x*3.57);
    g+=vec2(sign(p.x),.226)*trail*(.116*crest*sin(19.*v)+.089*grains*disturbed);
    g.y+=.073*lengthwise*trail*exp(-x*1.24);
    float curl=sin(7.28*aft+run.y*2.53+grains*8.);
    float bubbles=.094*crest+.218*disturbed;
    float foam=trail*spark*bubbles*(.65+.35*curl)*(1.-smoothstep(1.2,12.,aft));
    wakeFroth=max(wakeFroth,energy*max(hairs,max(foam,bowSpray)));
    if(x>1.01&&x<4.79&&p.y> -17.8&&p.y<8.37)g+=bladeWater(p,first,chop);
    return g*energy;
  }

  vec2 wakeSlope(vec2 xz){
    mooredOcclusion(xz);
    if(xz.y> -136.)return vec2(0.);
    vec2 g=vec2(0.);
    for(int i=0;i<2;i++){
      vec4 run=wakeRun[i];
      if(run.w<.5)continue;
      vec4 course=wakeCourse[i];
      vec2 forward=course.zw;
      vec2 right=vec2(forward.y,-forward.x);
      vec2 d=xz-course.xy;
      vec2 p=vec2(dot(d,right),dot(d,forward));
      if(abs(p.x)>8.6||p.y< -25.||p.y>8.78)continue;
      vec2 bump=racingWater(p,run,i*32,xz);
      g+=right*bump.x+forward*bump.y;
    }
    return g;
  }
`
