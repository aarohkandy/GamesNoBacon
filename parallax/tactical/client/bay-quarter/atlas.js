import * as T from 'three'
import { seeded } from '../bay-surfaces.js'

const signs=[
  ['MARCONI','C I G A R S    &    S U N D R I E S','#452921'],
  ['MERCHANTS  BANK','S A N   F R A N C I S C O   •   1 8 9 3','#2e3834'],
  ['EXCHANGE','W I R E    S E R V I C E','#34424c'],
  ['STOCKTON','B O O K S E L L E R S','#744032'],
  ['TEA   HOUSE','T E A    &    P O R C E L A I N','#433128'],
  ['NORTH  STAR','R A D I O    R E P A I R','#2b3d3d'],
  ['LOTUS','D I M    S U M','#81291e'],
  ['JADE  &  GOLD','D E P A R T M E N T   S T O R E','#224537'],
  ['PAPER  MOON','C I N E M A','#651d20'],
  ['MONTGOMERY','T R U S T    B U I L D I N G','#2e393e'],
  ['GRANT','P H O T O   S U P P L Y','#392826'],
  ['KEARNEY','A R C H I T E C T S','#222d33'],
  ['THE  VAULT','G A L L E R Y','#27262d'],
  ['SIGNAL  HOUSE','O V E R L O O K    •    1 9 2 6','#1e3a3b'],
  ['CALIFORNIA','M A R K E T    &    V A N   N E S S','#261f1c'],
  ['公 為 下 天','','#174433'],
  ['California St','','#1d453d'],
  ['Grant Ave','','#1f453b'],
  ['SIGNAL  STEPS','B A Y   O V E R L O O K','#542c23'],
  ['BATTERY   ST','PIERS    •    EMBARCADERO','#1f4147']
]
const fascia=['#a08b72','#b77f68','#d2bf9d','#c0c1b0','#777778','#837568',
  '#bb9a79','#ae6246','#b5b5a0','#537075','#c5bba5','#817664']

// Each panel covers a few floors. Painted room depth, shadows and rain
// streaks vary per window. The outer sill and piers use real masonry.
function elevation(ctx,n,r,rect) {
  const office=n===4||n===8||n===9
  const dark='#222326',stone=['#d8c59f','#5a4f40','#caad87','#d2c7ac'][n%4]
  rect(0,0,512,512,fascia[n])
  if(n===1||n===7||n===11)for(let y=0;y<512;y+=5) {
    rect(0,y,512,.69,'#39261974')
    for(let x=y%2?5:0;x<512;x+=11)rect(x,y,10,4,r()<.5?'#1d101324':'#fae5b813')
  }
  const cols=office?6:n%2?3:4,rows=office?3:2
  const w=512/cols,h=512/rows
  for(let j=0;j<rows;j++){
    const y=j*h
    for(let i=0;i<cols;i++){
      const inset=office?4:w*(.13+.017*(n%3))
      const x=w*i+inset, l=w-2*inset
      const t=y+h*(office?.071:.19)
      const d=h*(office?.845:.649)
      const lum=r(),lit=lum>.868
      const glass=ctx.createLinearGradient(0,t,0,t+d)
      glass.addColorStop(0,lit?'#b79161':'#263134')
      glass.addColorStop(.32,lit?'#ca9e71':office?'#587179':'#46575d')
      glass.addColorStop(.82,lit?'#72624c':office?'#364c57':'#273238')
      glass.addColorStop(1,'#1e2427')
      rect(x-5,t-5,l+10,d+14,'#38272173')
      rect(x-3,t-4,l+7,d+8,stone)
      rect(x,t,l,d,dark)
      rect(x+3,t+4,l-7,d-9,glass)
      if(lum<.46||lit){
        const bottom=d*(r()*.71+.12)
        rect(x+4,t+4,l-8,bottom,lit?'#d8bc8778':'#b2bda942')
        for(let p=0;p<bottom;p+=4)rect(x+4,t+p+4,l-8,1.35,'#1919148a')
        rect(x+4,t+bottom+4,l-8,2.2,'#aaa8889e')
      }
      for(let m=0;m<10;m++){
        const height=.23*r()*d
        rect(x+4+r()*(l-21),t+d-5-height,6+r()*9,height,'#171e2761')
      }
      rect(x+3,t+4,l-6,9,'#11151d7a')
      rect(x+2,t+d*.61,l-5,4,dark)
      if(!office)rect(x+l*.49,t,4,d,'#292721')
      if(!office&&n%3===1)for(const k of [.33,.66])rect(x+l*k,t,2,d,'#2a2822')
      if(office)rect(x-2,t,1.3,d,'#e1e9ce')
      else{
        rect(x-7,t+d+4,l+16,8,stone)
        rect(x-6,t+d+12,l+14,4,'#271e1991')
        for(let p=0;p<7;p++)rect(x+r()*l,t+d+16,1+r()*5,r()*19,'#271d1716')
      }
    }
    rect(0,y+h-11,512,9,stone)
    rect(0,y+h-2,512,2,'#402e27af')
    rect(0,y,512,13,'#261f1e55')
  }
  for(let i=0;i<2152;i++)rect(512*r(),512*r(),.8+r()*4,.7+r()*2,r()>.44?'#3c302027':'#dbcdac1a')
}

export function cityAtlas(uv,low) {
  const canvas=document.createElement('canvas'),r=seeded(43531)
  canvas.width=canvas.height=low?1024:2048
  const c=canvas.getContext('2d')
  if(low)c.scale(.5,.5)
  const rect=(x,y,w,h,tint)=>{c.fillStyle=tint;c.fillRect(x,y,w,h)}
  function tile(id,x,y,w,h,draw){
    const s=(x+2)/2048,t=1-(y+h-2)/2048,u=s+(w-4)/2048,v=t+(h-4)/2048
    uv[id]=[s,t,u,t,u,v,s,v]
    c.save();c.translate(x,y)
    c.beginPath();c.rect(0,0,w,h);c.clip()
    draw()
    c.restore()
  }
  for(let i=0;i<12;i++)tile('panel'+i,i%4*512,Math.floor(i/4)*512,512,512,
    ()=>elevation(c,i,r,rect))
  signs.forEach(([name,desc,base],i)=>{
    tile('downtown'+i,i%4*512,1536+Math.floor(i/4)*102,512,102,()=>{
      const ink=i===15?'#e1b954':'#f9edc8'
      rect(0,0,512,102,base)
      c.lineWidth=2;c.strokeStyle=ink
      c.strokeRect(7,7,498,88)
      c.textAlign='center';c.textBaseline='middle';c.fillStyle=ink
      c.font='bold '+(desc?46:69)+'px '+(i===15?'"Songti SC",serif':i<16?'Georgia':'Arial')
      c.fillText(name,256,desc?39:54,468)
      if(desc){ c.font='bold 15px Arial'; c.fillText(desc,256,76,425) }
      for(let k=0;k<273;k++)rect(r()*512,r()*102,1+r()*3,1+r()*2,'#eee2b334')
    })
  })
  const map=new T.CanvasTexture(canvas)
  map.colorSpace=T.SRGBColorSpace
  map.anisotropy=low?2:5
  const mat=new T.MeshStandardMaterial({map,vertexColors:true,roughness:.71,metalness:.1})
  mat.onBeforeCompile=shader=>{
    const header='varying vec3 blockEye; varying vec3 blockNormal;\n'
    shader.vertexShader=header+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      blockEye=cameraPosition-(modelMatrix*vec4(position,1.)).xyz;
      blockNormal=mat3(modelMatrix)*normal;
    `)
    // Blue-green panes catch the sky. Dry terra cotta and lettering
    // must stay matte, even where the view grazes the elevation.
    shader.fragmentShader=header+shader.fragmentShader.replace('#include <opaque_fragment>',`
      float pane=smoothstep(.01,.047,diffuseColor.b-diffuseColor.r);
      vec3 V=normalize(blockEye),N=normalize(blockNormal),R=reflect(-V,N);
      float fresnel=.25+.69*pow(1.-max(0.,dot(N,V)),3.);
      float band=.19*sin(8.*R.x+5.*R.z)+.05*sin(31.*R.z);
      float horizon=smoothstep(.029,.229,R.y+band);
      vec3 officeSky=mix(vec3(.29,.33,.37),vec3(.84,.66,.42),smoothstep(.28,.87,-R.x));
      outgoingLight+=pane*fresnel*mix(vec3(.017,.028,.041),officeSky,horizon);
      #include <opaque_fragment>
    `)
  }
  return mat
}
