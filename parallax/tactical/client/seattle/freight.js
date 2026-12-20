import * as T from 'three'
import { seeded } from '../bay-surfaces.js'

// Use the latches and gutters already in the geometry to position streaks,
// old inspection seals and forklift scars on four pressed steel doors.
export function freightMaterial(loc,low){
  const canvas=document.createElement('canvas')
  const size=low?512:1024
  canvas.width=canvas.height=size
  const c=canvas.getContext('2d')
  c.scale(size/1024,size/1024)
  const rand=seeded(610703),tar='#241d1b',oxide='#9a6646',steel='#f6eedb'
  const rect=(x,y,w,h,tint)=>{c.fillStyle=tint;c.fillRect(x,y,w,h)}
  const label=(text,x,y,size,tint,w)=>{
    c.font='bold '+size+'px "Arial Narrow", Arial, sans-serif'
    c.fillStyle=tint
    c.textAlign='left'
    c.fillText(text,x,y,w)
  }
  function patch(x,y,w,h,col,max){
    const gradient=c.createLinearGradient(0,y,0,y+h)
    gradient.addColorStop(0,col)
    gradient.addColorStop(1,'rgba(51,33,17,0)')
    c.globalAlpha=max
    rect(x,y,w,h,gradient)
    c.globalAlpha=1
  }
  for(let j=0;j<4;j++) {
    const x=(j%2)*512,y=j>1?512:0
    const u=(x+2)/1024,v=1-(y+2)/1024,r=u+.496,b=v-.496
    loc['freight'+j]=[u,b,r,b,r,v,u,v]
    c.save()
    c.translate(x,y)
    c.beginPath();c.rect(0,0,512,512);c.clip()
    rect(0,0,512,512,'#ededeb')
    patch(0,0,512,59,'#171d20',.71)
    patch(0,512,512,-144,'#1e1d1d',.76)
    for(let i=0;i<73;i++){
      const offset=rand()*501
      patch(offset,0,1+rand()*17,70+206*rand(),i%3?oxide:tar,.024+rand()*.13)
    }
    for(const center of [61,447]){
      for(let i=0;i<9;i++) {
        const u=center+(rand()-.5)*31
        patch(u,132,2+rand()*8,31+rand()*183,i%3?oxide:tar,.076+rand()*.19)
      }
    }
    for(let i=0;i<4;i++){
      c.save()
      c.translate(256,256);c.rotate(i*Math.PI/2)
      c.translate(-256,-256)
      rect(16,8,480,4,tar);rect(14,13,485,3,steel)
      rect(31,24,446,1,'#c0b7ac')
      for(let k=0;k<64;k++) {
        const gap=rand()*492
        const deep=k%4?6:31
        c.globalAlpha=.13+rand()*.43
        rect(gap,rand()*deep,rand()*22,1+rand()*6,rand()>.64?tar:oxide)
      }
      c.restore()
    }
    // A sail, lift arrows or a snowflake distinguishes the cold chain from
    // the carts at the market. All markings sit clear of the diagonal strap.
    c.save()
    c.translate(51,161);c.rotate(rand()*.094-.056)
    rect(-2,-2,151,79,tar)
    rect(0,0,147,75,j%2?'#dfceaa':steel)
    rect(3,3,141,16,tar)
    label(['ALASKAN WAY','PIKE COLD STORE','MARKET CART','SOUND FREIGHT'][j],8,16,13,steel,132)
    label(['57','13','24','09'][j],6,57,39,tar,47)
    for(let i=0;i<25;i++)rect(55+i*3.4,26,rand()*2+.7,18,tar)
    label('SE • '+(1304+j*6331)+' / NW',56,61,12,tar,84)
    rect(6,66,130,2,oxide)
    c.restore()
    c.save()
    c.translate(403,201)
    rect(-43,-43,86,86,'#363234')
    if(j%2){
      for(let n=0;n<6;n++){
        c.rotate(Math.PI/3)
        rect(-2,-36,4,38,steel)
        c.save()
        c.translate(0,-18)
        c.rotate(-.74);rect(-2,-18,4,19,steel)
        c.rotate(1.48);rect(-2,-18,4,19,steel)
        c.restore()
      }
    } else {
      for(const s of [-1,1]){
        const u=s*17
        rect(u-3,-26,6,52,steel)
        c.beginPath()
        c.moveTo(u,-32);c.lineTo(u+13,-12);c.lineTo(u-13,-12);c.closePath()
        c.fillStyle=steel;c.fill()
      }
      rect(-32,26,64,5,steel)
    }
    c.restore()
    for(let i=0;i<550;i++) {
      const t=rand()
      const h=t>.87?rand()*13:2
      c.globalAlpha=.167+rand()*.56
      const x=rand()*505,y=t<.28?472-rand()*62:rand()*512
      rect(x,y,2+rand()*8,h,rand()>.45?oxide:tar)
      if(t>.57)rect(x,y+h,2+rand()*11,1.8,steel)
    }
    c.globalAlpha=1
    for(let i=0;i<7;i++) {
      c.save()
      c.translate(200+rand()*300,257+rand()*141)
      c.rotate(rand()*.11-.081)
      const w=rand()*86+32
      c.globalAlpha=.38
      rect(-w,0,w,2+rand()*2,tar)
      rect(-w,3,w,1.5,steel)
      c.restore()
    }
    c.restore()
  }
  const map=new T.CanvasTexture(canvas)
  map.colorSpace=T.SRGBColorSpace
  map.anisotropy=low?1:4
  map.name='Seattle / dock freight'
  return new T.MeshStandardMaterial({
    vertexColors:true,map,bumpMap:low?null:map,bumpScale:.009,metalness:.17,roughness:.626
  })
}
