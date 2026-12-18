import * as T from 'three'

// Eight 128 x 80 race tops and four 128 x 96 material swatches. The
// texture is local to a shell and never changes as the crew moves.
export const skin=8, hair=9, knit=10, glass=11

export function swatch(uv,tile,u,v) {
  const top=tile<8
  const x=128*(tile&3),y=top?80*(tile>>2):160
  uv.push((x+3.5+121*u)/512,(y+3.5+(top?73:89)*v)/256)
}

const numbers=[
  ['010','110','010','010','111'],['111','001','111','100','111'],
  ['111','001','011','001','111'],['101','101','111','001','001'],
  ['111','100','111','001','111'],['111','100','111','101','111'],
  ['111','001','010','010','010'],['111','101','111','101','111'],
]

function texture(data){
  const t=new T.DataTexture(data,512,256)
  t.generateMipmaps=true
  t.minFilter=T.LinearMipmapLinearFilter
  t.magFilter=T.LinearFilter
  t.anisotropy=2
  t.needsUpdate=true
  return t
}

export function raceFinish(palette) {
  const paint=new Uint8Array(512*256*4), relief=new Uint8Array(paint.length)
  const top=new T.Color(palette.top), trim=new T.Color(palette.trim)
  const deep=top.clone().multiplyScalar(.43)
  const bright=trim.clone().lerp(new T.Color(0xfff8ea),.46)
  const label=top.g>.41?deep:bright
  const white=new T.Color(0xffffff)
  const pixel=new T.Color()
  let seed=4439
  for(let j=0;j<256;j++) for(let i=0;i<512;i++){
    const k=4*(i+512*j)
    const tile=(i>>7)+4*(j<80?0:j<160?1:2)
    const x=i%128, y=j<160?j%80:j-160
    seed=(Math.imul(seed,1664525)+1013904223)>>>0
    const grit=seed/4294967296-.5
    const weave=.051*Math.cos(1.86*x+2.7*y)
    let color=white,gain=.91+weave+.12*grit,bump=.51+weave+.16*grit
    let rough=.79,metal=.015
    if(tile<8){
      // Piped raglan seams and reflective flank panels. Keep the racing
      // number on the back where the shoreline camera can read it.
      const flank=Math.abs((x+30)%61-30)
      const slash=flank-Math.max(.5,6-.09*Math.abs(y-53))
      const stitch=Math.abs(slash-4)<.57 && (y%4)<2
      const fold=.21*Math.pow(.5+.5*Math.cos(.33*y+.043*x+.64*Math.sin(.17*x)),5)
      color=slash<0?trim:slash<1.6||y<7?deep:slash<2.7||stitch?bright:top
      if(stitch)bump=.79
      gain*=1.02-fold*(y<30?1:.28)
      const dx=Math.abs(x-94), dy=Math.abs(y-48)
      if(dx<14&&dy<15){
        color=dx>12||dy>13?deep:top
        const column=Math.floor((100-x)/4),row=Math.floor((58-y)/4)
        if(numbers[tile][row]?.[column]==='1')color=trim
      }
      const wing=Math.abs(x-34)
      if(wing<15&&y>=43&&y<54&&((y+wing*.58)%5)<2.3)color=label
      if(x>39&&x<48&&y>56&&y<62){
        const mark=Math.abs(x-43.5)
        if(Math.abs(y-57-mark*.66)<1.03 || Math.abs(y-60-mark*.43)<.71)color=bright
      }
      if(y>68&&y<72)color=trim
    }else if(tile===skin){
      gain=.972+grit*.074
      rough=.608+.09*grit
      bump=.51+.042*grit
    }else if(tile===hair){
      const lock=x+2.7*Math.sin(.16*x+.08*y)+1.4*Math.sin(.19*y-.04*x)
      gain=.73+.13*Math.sin(.65*lock)+.17*Math.cos(1.77*lock)+.23*grit
      bump=.52+.17*Math.cos(1.77*lock)+grit*.17
      rough=.57
    }else if(tile===knit){
      const seam=Math.abs((x+3)%31-15)
      gain+=seam<1.5?-.2:seam<2.5&&y%4<2?.16:.04
      if(seam<1.5)bump=.26
    }else{
      // A cool sky band through the mirrored performance lenses.
      const sky=T.MathUtils.smoothstep(y,39,52)
      const glint=Math.max(0,1-Math.abs(y-48-.07*(x-64))/3)
      color=pixel.setRGB(.09+.39*sky+.36*glint,.061+.31*sky+.42*glint,.073+.48*sky+.42*glint)
      metal=.59
      rough=.16
      bump=.5
    }
    paint[k]=Math.min(255,255*color.r*gain)
    paint[k+1]=Math.min(255,255*color.g*gain)
    paint[k+2]=Math.min(255,255*color.b*gain)
    paint[k+3]=255
    relief[k]=255*bump
    relief[k+1]=255*rough
    relief[k+2]=255*metal
    relief[k+3]=255
  }
  const packed=texture(relief)
  return new T.MeshStandardMaterial({
    name:'Regatta / knit, skin and optics',vertexColors:true,map:texture(paint),roughness:1,metalness:1,
    roughnessMap:packed,metalnessMap:packed,bumpMap:packed,bumpScale:.00021,
  })
}
