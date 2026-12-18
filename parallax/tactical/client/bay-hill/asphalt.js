import * as T from 'three'
import { hill, hillBase, hillTop, south } from '../../shared/bay-hill.js'
import { scan, seeded } from '../bay-surfaces.js'

// At driving scale the scanned road repeat needs a second scale of
// information. Paint lines, expansion joints and shadows in metres.
function roadSheet(low){
  const n=low?768:1536
  const sheet=document.createElement('canvas')
  sheet.width=sheet.height=n
  const c=sheet.getContext('2d'),r=seeded(995531)
  c.scale(n/104,n/(south-52))
  c.translate(52,-52)
  const rect=(x,z,w,d,shade)=>{c.fillStyle=shade;c.fillRect(x,z,w,d)}
  function line(x,z,u,v,tint,w){
    c.beginPath();c.moveTo(x,z);c.lineTo(u,v)
    c.strokeStyle=tint;c.lineWidth=w;c.stroke()
  }
  function ring(x,z,r,tint,w){
    c.beginPath();c.arc(x,z,r,0,Math.PI*2)
    c.strokeStyle=tint;c.lineWidth=w;c.stroke()
  }
  const white='#ded7bdca', amber='#efb644b7',dark='#14151367'
  rect(-52,164,104,22,'#bbae938f')
  rect(-52,52,104,4.36,'#bbab9690')
  for(let x=-52;x<52;x+=2.44){
    line(x,164,x,south,dark,.032)
    line(x,52,x,56.36,dark,.037)
    rect(x,164.09,2.41,21.8,r()>.6?'#fff6d712':'#46281910')
  }
  for(let z=164;z<south;z+=2.44)line(-52,z,52,z,dark,.031)
  for(const s of [-1,1]){
    const x=s*36
    rect(s*20.71,63.22,s*10.83,96.21,'#c2b0999f')
    rect(s*40.44,63.22,s*11.56,96.21,'#b4ac9b96')
    rect(s*31.42,63.22,s*.18,96.12,'#a49686a5')
    rect(s*40.44,63.22,s*.19,96.12,'#cead76bb')
    for(let j=0;j<32;j++){
      const z=63.27+j*3
      for(const a of [20.71,40.51]){
        rect(s*a,z,s*11.41,.032,dark)
        rect(s*a,z+1.54,s*11.41,.029,dark)
      }
      for(const dx of [-1,1]){
        rect(x+dx*.107,z,.084,3,amber)
        if(j%2===0)rect(x+dx*3.11,z,.106,2.371,white)
        for(let i=0;i<5;i++) {
          rect(x+dx*.779+.12*i,z,.316,3,'#211a1517')
        }
      }
      if(j%9===0)rect(s*31.44,z,s*.209,4.47,'#b44135cf')
      if(j%7===0)rect(s*40.45,z,s*.184,3,'#eeb94bd2')
      if(j%11===0){
        // Grates at the bottom of the storm gutter.
        const a=s*31.849
        rect(a-.261,z,.521,1.123,'#161412b0')
        for(let k=1;k<11;k++)rect(a-.231,z+.097*k,.462,.041,'#a6947a96')
      }
    }
    for(const z of [hillBase-3.79,hillTop+.74]){
      for(let k=0;k<9;k++)rect(x-3.231+k*.764,z,.414,1.624,white)
    }
    for(const z of [71,98.62,138.21,156.6]){
      ring(x+1.63*s,z,.428,'#504f48bc',.114)
      ring(x+1.63*s,z,.32,'#c2b6a289',.038)
      for(let i=-2;i<=2;i++){
        const w=Math.sqrt(.083-.012*i*i)
        line(x+1.63*s-w,z+i*.107,x+1.63*s+w,z+i*.107,dark,.062)
      }
    }
  }
  for(let x=-50;x<51;x+=3.69)rect(x,57.41,1.94,.136,white)
  for(const z of [53.67,61.32,162.1]){
    for(let k=0;k<11;k++)rect(-4+k*.741,z,.342,1.69,white)
  }
  for(const z of [56.27,159.43]){
    for(const s of [-1,1]){
      const x=s*36
      rect(x-4.24,z,8.48,.149,white)
      if(z===56.27)continue
      c.save()
      c.translate(x+.05,z-1.17)
      c.scale(.047,.073)
      c.textAlign='center';c.textBaseline='middle'
      c.fillStyle=white;c.font='bold 24px Arial'
      c.fillText('STOP',0,0,96)
      c.restore()
    }
  }
  for(let i=0;i<221;i++){
    let x=r()*104-52,z=r()*(south-52)+52
    rect(x,z,r()*2.66+.62,r()*3.91+.54,r()<.46?'#2626151f':'#e9d3b212')
    for(let j=0;j<6;j++){
      const u=x+r()-.61,v=z+r()*.7
      line(x,z,u,v,'#33292074',.043)
      x=u;z=v
    }
  }
  c.globalCompositeOperation='destination-out'
  for(let i=0;i<27000;i++)rect(r()*104-52,r()*(south-52)+52,.013+r()*.116,.014+r()*.077,'#0007')
  c.globalCompositeOperation='source-over'
  for(const b of hill){
    if(['pad','stair','garden','gallery'].includes(b.role))continue
    const {x,z,w,d}=b
    for(let k=0;k<8;k++){
      const p=.015*k*k
      rect(x-w*.5-p,z-d*.5-p,w+2*p,d+2*p,'rgba(19,17,14,'+(.183-k*.023)+')')
    }
  }
  const map=new T.CanvasTexture(sheet)
  map.colorSpace=T.SRGBColorSpace
  map.anisotropy=low?2:5
  return map
}

export function hillSurface(low){
  const topcoat=roadSheet(low)
  const mat=new T.MeshStandardMaterial({
    ...scan('asphalt_01',.417,low,.79),
    vertexColors:true,roughness:.78
  })
  mat.onBeforeCompile=program=>{
    program.uniforms.hillSurface={value:topcoat}
    program.vertexShader='varying vec2 hillUV;\n'+program.vertexShader.replace(
      '#include <begin_vertex>', `
      #include <begin_vertex>
      hillUV=(position.xz-vec2(-52.,${south}.))/vec2(104.,-${south-52}.);`
    )
    program.fragmentShader='uniform sampler2D hillSurface; varying vec2 hillUV;\n'+program.fragmentShader.replace(
      '#include <map_fragment>', `
      #include <map_fragment>
      vec4 paint=texture2D(hillSurface,hillUV);
      float relief=clamp(diffuseColor.g*3.5+.31,.49,1.09);
      diffuseColor.rgb=mix(diffuseColor.rgb*1.19,paint.rgb*relief,paint.a);`
    )
  }
  mat.addEventListener('dispose',()=>topcoat.dispose())
  return mat
}
