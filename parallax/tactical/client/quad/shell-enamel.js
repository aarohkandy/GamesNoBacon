import * as T from 'three'
import { seeded } from '../bay-surfaces.js'

// Artwork stays in one monochrome sheet. Analytic boot stripes and rubbed
// varnish remain sharp when an entire shell spans only a few hundred pixels.
const names=['WASHINGTON','CASCADES','MONTLAKE','PORTAGE','RAINIER','NORTHWEST','PACIFIC','PUGET SOUND']
const sheets=new Map()
function marks(low){
  if(!sheets.has(low)){
    const c=document.createElement('canvas')
    c.width=low?1024:2048
    c.height=c.width/2
    const g=c.getContext('2d')
    g.scale(c.width/2048,c.width/2048)
    g.fillStyle='#000'
    g.fillRect(0,0,2048,1024)
    g.fillStyle='#f00'
    g.textBaseline='middle'
    g.textAlign='center'
    const label=(txt,x,y,width,font)=>{
      g.save()
      g.font=font
      g.translate(x,y)
      g.scale(width/g.measureText(txt).width,1)
      g.fillText(txt,0,4)
      g.restore()
    }
    for(const [i,name] of names.entries()){
      const y=64+i*128
      label(name,756,y,1488,'900 123px Arial, sans-serif')
      label(i===0?'W':name[0],1664,y,178,'bold 134px Georgia, serif')
      label(String(i+1),1920,y,108,'bold 132px Arial, sans-serif')
    }
    // A second channel holds salt flecks and longitudinal abrasion.
    const rng=seeded(8407)
    g.globalCompositeOperation='lighter'
    for(let i=0;i<6300;i++){
      g.fillStyle=i%5?'#00fa00a0':'#00e40045'
      g.fillRect(2048*rng(),1024*rng(),i%5?2*rng():13*rng(),.64+1.2*rng())
    }
    const map=new T.CanvasTexture(c)
    map.anisotropy=low?2:8
    sheets.set(low,{map,refs:0})
  }
  const sheet=sheets.get(low)
  sheet.refs++
  return sheet
}

const decals=/* glsl */`
  uniform sampler2D raceInk;
  varying vec2 raceUV;

  float ink(vec2 p,float team,float x,float w){
    vec2 uv=vec2(x+clamp(p.x,0.,1.)*w,1024.-(team+1.-clamp(p.y,0.,1.))*128.);
    float mark=texture2D(raceInk,uv/vec2(2048.,1024.)).r;
    return mark*(1.-step(.5,max(abs(p.x-.5),abs(p.y-.5))));
  }
  float stripe(float dist,float width,float aa){
    return 1.-smoothstep(max(0.,width-aa),width+aa,abs(dist));
  }
`

const paint=/* glsl */`
  float team=floor(raceUV.y*.5);
  float v=raceUV.y-2.*team;
  float u=fract(raceUV.x);
  float axis=(u-.5)*16.76;
  bool strake=raceUV.x>99.5 && raceUV.x<101.5;
  bool lid=raceUV.x>109.5 && raceUV.x<111.5;
  bool placard=raceUV.x>119.5 && raceUV.x<121.5;
  if(strake || lid){
    vec3 violet=vec3(.047,.019,.085), cream=vec3(.94,.823,.54);
    vec3 dark=team==1.?vec3(.013,.029,.05):violet;
    bool lightPaint=team==0. || team==3. || team==5. || team==7.;
    vec3 keyInk=lightPaint?dark:cream;
    vec3 trimInk=lightPaint?cream:dark;
    float end=abs(axis);
    float nick=texture2D(raceInk,vec2(fract(axis*.167),fract(v*.838))).g;
    if(strake){
      // Vertical distance below the coaming in metres. The double line
      // climbs toward the two stems and meets the bands on the canvas.
      float aa=min(.015,.56*fwidth(v)),edgeAA=clamp(.63*fwidth(axis),.002,.027);
      float rise=smoothstep(5.8,8.4,end);
      float mark=v+.024*rise;
      float label=ink(vec2(.5+axis/1.91,1.-(v-.007)/.15),team,0.,1512.);
      float flank=end-.65*v;
      float bands=max(stripe(flank-7.42,.119,edgeAA),stripe(flank-7.13,.047,edgeAA));
      float field=stripe(flank-6.52,.36,edgeAA);
      float badge=ink(vec2(.5+(axis-sign(axis)*6.58)/.268,1.-(v-.006)/.15),team,1536.,256.);
      float chine=max(stripe(mark-.155,.012,aa),stripe(mark-.18,.004,aa));
      float line=stripe(mark-.137,.004,aa)*(1.-field);
      diffuseColor.rgb=mix(diffuseColor.rgb,keyInk,max(max(chine,bands),max(field,label)));
      diffuseColor.rgb=mix(diffuseColor.rgb,trimInk,max(badge,line));
      // Broad shadow from each rigging shoe, with fine drag scuffs
      // along the rub line and sparse dings below the waterline.
      float bay=mod(axis,1.395)-.6975;
      float occlusion=(1.-smoothstep(.0,.17,abs(bay-.46)))*(1.-smoothstep(5.4,5.9,end));
      diffuseColor.rgb*=1.-occlusion*.27*(1.-smoothstep(.01,.14,v));
      diffuseColor.rgb*=1.-.24*nick-.44*smoothstep(.111,.25,v);
      diffuseColor.rgb*=.82+.18*smoothstep(.0,.024,v);
      diffuseColor.rgb+=vec3(.31,.24,.17)*nick*(.34+stripe(v-.024,.006,aa));
    }else{
      float sweep=end+.16*(.5-abs(v-.5));
      float sash=max(stripe(sweep-7.42,.119,.004),stripe(sweep-7.13,.045,.004));
      float line=stripe(v-.5,.021,.006);
      diffuseColor.rgb=mix(diffuseColor.rgb,keyInk,max(sash,line));
      float port=length(vec2(end-6.22,(v-.5)*.486));
      diffuseColor.rgb*=.27+.73*smoothstep(.10,.155,port);
      if(team<2.)diffuseColor.rgb*=.52+.48*smoothstep(.0,.048,abs(v-.5)+max(0.,abs(end-7.69)-.114));
      diffuseColor.rgb*=1.-.038*nick;
    }
  }
  if(placard){
    float lane=ink(vec2(u,v),team,1792.,256.);
    float screw=length(vec2(abs(u-.5)-.433,abs(v-.5)-.433));
    diffuseColor.rgb=mix(vec3(.94,.91,.80),vec3(.013,.012,.019),lane);
    diffuseColor.rgb*=.16+.84*smoothstep(.012,.029,screw);
  }
`

// Restore the curvature across each pair of lofted panels at the chine.
// Vertical slope is expressed in the same metres as the section.
const curve=/* glsl */`
  if(strake){
    vec3 faceN=normal*mat3(viewMatrix);
    float slope=.31*exp(-45.*v)-.042-.98*pow(v/.22,2.21);
    vec3 shellN=normalize(vec3(faceN.x,slope*length(faceN.xz),faceN.z));
    normal=mat3(viewMatrix)*shellN;
  }
  if(lid){
    vec3 faceN=normal*mat3(viewMatrix);
    normal=normalize(mat3(viewMatrix)*vec3(faceN.xz*abs(v-.5)*2.65,1.).xzy);
  }
`

// Water, dark trees, bright cloud shelf and a long feathered specular
// streak in the gelcoat. The same lobe also lights the metal fittings.
const gloss=/* glsl */`
  vec3 raceEye=normalize(vViewPosition);
  vec3 raceBounce=reflect(-raceEye,normal)*mat3(viewMatrix);
  float lakeAngle=raceBounce.y;
  float grazing=pow(1.-clamp(dot(raceEye,normal),0.,1.),4.);
  vec3 gel=vec3(.032,.130,.174);
  gel=mix(gel,vec3(.026,.052,.056),smoothstep(-.16,.015,lakeAngle));
  gel=mix(gel,vec3(.83,.92,1.),smoothstep(.05,.10,lakeAngle));
  gel=mix(gel,vec3(.157,.290,.5),smoothstep(.16,.86,lakeAngle));
  if(strake){
    float freeboard=(cameraPosition-vViewPosition*mat3(viewMatrix)).y+.49;
    float meniscus=1.-smoothstep(.0,.049,freeboard);
    outgoingLight*=1.-meniscus*.38;
    gel+=vec3(.81,.93,.97)*stripe(freeboard-.012,.002,.004);
    gel+=vec3(1.42,1.21,.83)*stripe(v-.014,.002,.005);
    outgoingLight+=vec3(.031,.043,.049)*meniscus;
    outgoingLight+=vec3(.021,.018,.01)*abs(sin(axis*1.36+sin(axis*4.2)))*stripe(v-.081,.058,.027);
  }
  outgoingLight=mix(outgoingLight,gel,.053+.37*grazing);
`

export function shellEnamel(low){
  const material=new T.MeshStandardMaterial({
    vertexColors:true,roughness:low?.315:.234,metalness:.135,side:T.DoubleSide
  })
  if(typeof document==='undefined')return material
  const sheet=marks(low)
  material.addEventListener('dispose',()=>{
    if(--sheet.refs===0){sheet.map.dispose();sheets.delete(low)}
  })
  material.onBeforeCompile=shader=>{
    shader.uniforms.raceInk={value:sheet.map}
    shader.vertexShader='varying vec2 raceUV;\n'+shader.vertexShader.replace(
      '#include <begin_vertex>','#include <begin_vertex>\n raceUV=uv;')
    shader.fragmentShader=decals+shader.fragmentShader
      .replace('#include <color_fragment>','#include <color_fragment>\n'+paint)
      .replace('#include <normal_fragment_maps>','#include <normal_fragment_maps>\n'+curve)
      .replace('#include <opaque_fragment>',gloss+'\n#include <opaque_fragment>')
  }
  return material
}
