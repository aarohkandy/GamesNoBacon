import * as T from 'three'
import { seeded } from '../bay-surfaces.js'

// Nine individual cedar decks, with all their soft shadows in local
// coordinates. The bottom strip carries a finer, lengthwise pattern for
// the animals. Unpainted hardware samples white at (896,512).
export function colonyAtlas(occupants,low){
  const rand=seeded(103854)
  const canvas=document.createElement('canvas')
  canvas.width=canvas.height=low?512:1024
  const c=canvas.getContext('2d')
  c.fillStyle='#fff'
  c.fillRect(0,0,1024,1024)
  if(low)c.scale(.5,.5)

  function shadow(x,y,width,height,strength,angle=0){
    c.save()
    c.translate(x,y)
    c.rotate(angle)
    c.scale(width,height)
    const grad=c.createRadialGradient(0,0,.17,0,0,1)
    grad.addColorStop(0,'rgba(13,18,29,'+strength+')')
    grad.addColorStop(.61,'rgba(33,32,38,'+strength*.64+')')
    grad.addColorStop(1,'rgba(74,67,69,0)')
    c.fillStyle=grad
    c.fillRect(-1,-1,2,2)
    c.restore()
  }

  function shade(spec){
    const [x,z,yaw,scale,,awake]=spec
    c.save()
    c.translate(x,z)
    c.scale(scale,scale)
    // Low light travels diagonally across the float. Long cast shadows
    // dissolve near their tips where the head and forequarters turn.
    for(let i=4;i>=1;i--){
      const k=i*.25
      c.save()
      c.translate(k*.97,k*1.18)
      c.rotate(-yaw)
      shadow(0,awake?.04:0,.66,awake?1:1.32,.41-k*.22)
      c.restore()
    }
    c.rotate(-yaw)
    shadow(0,-.18,.589,awake?1.26:1.5,.71)
    shadow(0,awake?-.21:.02,.393,awake?.96:1.41,.84)
    if(awake)shadow(0,.13,.57,.6,.73)
    else shadow(0,.84,.27,.52,.69)
    for(const s of [-1,1]){
      shadow(.139*s,-1.134,.163,.322,.89,-.37*s)
      shadow((awake?.52:.359)*s,-.023,.182,.387,.86,.67*s)
    }
    c.restore()
  }

  for(const [i,animals] of occupants.entries()){
    c.save()
    c.translate(i%3*256,Math.floor(i/3)*256)
    c.beginPath()
    c.rect(0,0,256,256)
    c.clip()
    c.fillStyle='#f2eee6'
    c.fillRect(0,0,256,256)
    for(let k=0;k<944;k++){
      c.fillStyle=rand()<.74?'#4a37231e':'#6e5c4330'
      c.fillRect(rand()*273-18,rand()*256,6+rand()*39,.32+rand()*.92)
    }
    for(let k=0;k<28;k++){
      const x=rand()*256,y=rand()*256
      shadow(x,y,4+rand()*14,1+rand()*3,.58)
      shadow(x,y,8,2,.36)
    }
    const rows=low?11:20
    for(let k=0;k<rows;k++)for(const x of [11,245]){
      const y=(k+.45)*248/rows+4
      shadow(x,y,3.09,2.08,.62)
      c.fillStyle='#4d4439'
      c.fillRect(x-1,y-.75,2,1.53)
    }
    for(const x of [0,256])shadow(x,128,14,317,.39)
    for(const y of [0,256])shadow(128,y,317,18,.32)
    c.translate(128,128)
    c.scale(248/4.66,248/5.01)
    for(const spec of animals)shade(spec)
    c.restore()
  }

  c.fillStyle='#edece9'
  c.fillRect(0,784,981,240)
  for(let i=0;i<7356;i++){
    const x=rand()*969,y=rand()*240+784
    c.fillStyle=rand()<.68?'#97746345':'#5841353b'
    c.fillRect(x,y,rand()*12+2,.32+rand()*.74)
  }
  for(let i=0;i<533;i++)shadow(rand()*956,rand()*220+790,rand()*14+4,rand()*5+1,.025+.058*rand())
  const atlas=new T.CanvasTexture(canvas)
  atlas.colorSpace=T.SRGBColorSpace
  atlas.anisotropy=low?2:4
  return atlas
}
