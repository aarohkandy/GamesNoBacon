import { seeded } from '../bay-surfaces.js'

// Castings share fine cracks, raised ribs and the occasional shoulder of
// exposed bronze. The texture scale is kept constant at pavement distance.
export function castings({c,tile,rect,frame,disc,print}){
  const rand=seeded(243798),ink='#232527',rust='#60483d',shine='#b5a38a'
  const tau=2*Math.PI
  function bolt(x,y,r=6){
    disc(x,y,r*1.32,ink)
    disc(x,y-1,r,'#928a7f')
    disc(x,y,r*.79,'#554f48')
    rect(x-r*.74,y-1,r*1.48,2,ink)
  }
  function grit(w,h,n){
    for(let j=0;j<n;j++){
      c.fillStyle=rand()>.54?'#120e0930':'#fff2e438'
      c.fillRect(rand()*w,rand()*h,rand()*1.67,rand()*3.3)
    }
  }
  function arc(text,r,a,da,size,tint,reverse=false){
    for(let k=0;k<text.length;k++){
      c.save()
      c.translate(128,128)
      c.rotate(a+(k-(text.length-1)*.5)*da)
      c.translate(0,-r)
      if(reverse)c.rotate(Math.PI)
      print(text[k],0,0,size,size,tint)
      c.restore()
    }
  }
  function raised(x,y,w,h){
    frame(x,y,w,h,ink,5)
    frame(x,y-1,w,h,'#716c60',3)
    rect(x+2,y,w-4,1,shine)
  }
  tile('waterLid',0,2048,256,256,()=>{
    disc(128,128,125,'#211b17')
    disc(128,128,122,'#49433d')
    for(const r of [84,89,111,117]){
      disc(128,129,r,ink,5)
      disc(128,127,r,'#807c70',3)
    }
    c.save()
    c.beginPath();c.arc(128,128,81,0,tau);c.clip()
    for(let j=0;j<2;j++){
      c.save();c.translate(128,128);c.rotate(j?-.64:.64)
      for(let k=-8;k<=8;k++){
        rect(k*14-3,-114,7,224,ink)
        rect(k*14-1,-114,4,224,'#646057')
        rect(k*14,-114,1,224,shine)
      }
      c.restore()
    }
    c.restore()
    arc('SAN FRANCISCO',99,0,.16,17,shine)
    arc('WATER',99,Math.PI,-.189,18,shine,true)
    for(const s of [-1,1]){
      bolt(128+s*99,128,7)
      disc(128+s*63,128,10,ink)
      disc(128+s*63,128,5,'#0a0c0d')
    }
    rect(79,109,98,38,'#514a44')
    raised(79,109,98,38)
    print('1922',128,128,27,81,shine)
    c.save();c.beginPath();c.arc(128,128,121,0,tau);c.clip();grit(256,256,3029);c.restore()
  })
  tile('slotCover',256,2048,256,256,()=>{
    rect(0,0,256,256,ink)
    rect(13,9,230,238,'#484641')
    raised(2,2,252,252)
    raised(19,12,218,232)
    for(let j=0;j<13;j++){
      const y=17+j*17
      rect(29,y,198,9,'#302e28')
      rect(31,y+1,194,1.4,'#968c7d')
      for(const x of [37,89,141,193]){
        rect(x,y-2,18,13,'#77716a')
        rect(x,y-3,18,2,'#b3a391')
      }
    }
    rect(31,96,195,62,'#484743')
    raised(31,95,195,63)
    print('CABLE',128,118,31,175,'#c4baaa')
    print('S.  F.   •   4 3',128,141,17,167,'#9d9485')
    for(const x of [35,221])for(const y of [25,230])bolt(x,y,9)
    grit(256,256,4108)
  })
  tile('inlet',512,2048,256,256,()=>{
    rect(0,0,256,256,rust)
    rect(6,6,244,244,'#3f403e')
    raised(4,4,248,248)
    for(const y of [21,142]){
      for(let i=0;i<11;i++){
        const x=19+20*i
        rect(x,y,15,94,'#191a1c')
        rect(x+1,y+5,12,88,'#0a0e13')
        rect(x-1,y+1,1.7,93,'#878075')
        rect(x+1,y+94,14,2,'#ab9888')
      }
    }
    raised(15,119,226,17)
    print('DRAINS   TO   BAY',128,128,14,194,'#c3b8a0')
    for(const x of [13,242])for(const y of [14,242])bolt(x,y,5)
    grit(256,256,3471)
  })
  tile('wheelMark',768,2048,256,256,()=>{
    disc(128,128,124,'#1f1d1a')
    disc(128,128,119,'#977240')
    for(const r of [86,91,111,116]){
      disc(128,129,r,'#5e4229',5)
      disc(128,127,r,'#e2bc75',3)
    }
    arc('POWELL',101,0,.245,18,'#352c24')
    arc('HYDE',101,Math.PI,-.252,18,'#352c24',true)
    for(const s of [-1,1])bolt(128+101*s,128,7)
    for(let i=0;i<16;i++){
      const x=128+74*Math.sin(i*tau/16),y=128-74*Math.cos(i*tau/16)
      disc(x,y,2.64,'#4d3428')
    }
    disc(128,128,65,'#382e24')
    disc(128,128,59,'#957243',1.5)
    print('S. F.',128,111,38,94,'#d7b377')
    print('MUNI',128,147,24,91,'#d9b070')
    c.save();c.beginPath();c.arc(128,128,119,0,tau);c.clip();grit(256,256,2505);c.restore()
  })
  const setts=['#81766b','#7f7871','#696760','#746c66','#685a51','#887b6f','#766858']
  for(let t=0;t<2;t++)tile('setts'+t,t*512,2304,512,256,()=>{
    rect(0,0,512,256,'#413c36')
    for(let j=0;j<7;j++){
      for(let k=-1;k<7;k++){
        const x=(k+(j%2)*.5)*85.33+1,y=j*36.57+1
        const color=setts[Math.floor(rand()*setts.length)]
        rect(x,y,82,34,'#302e2b')
        rect(x,y,81,33,color)
        rect(x+2,y,77,1.65,'#e8dfc653')
        rect(x,y,1.6,30,'#ebe0ce47')
        for(let q=0;q<184;q++){
          rect(x+rand()*79,y+rand()*32,.87+rand()*2.5,1+rand()*1.6,rand()>.42?'#2417122a':'#d9c6b938')
        }
        if(rand()<.38)rect(x+73,y,9,rand()*3.8,'#41372d')
      }
    }
  })
  tile('grip',0,2560,256,512,()=>{
    rect(0,0,256,512,'#918e87')
    for(let j=0;j<1291;j++){
      const y=rand()*512
      rect(rand()*256,y,3+rand()*43,.57+rand()*1.15,rand()>.55?'#20160d15':'#f5ecd61c')
    }
    for(let i=0;i<408;i++){
      const x=rand()*256,y=rand()*512
      disc(x,y,rand()*2.45+.32,rand()>.51?'#47322744':'#433a324c')
    }
    for(let i=0;i<19;i++){
      const a=i<9?i:18-i
      rect(i*13.47,0,14,512,'rgba(42,33,23,'+(.57*Math.exp(-a*.35))+')')
    }
    rect(0,0,256,3,'#363632')
    rect(1,4,254,2,'#bdb8a8')
    grit(256,512,6190)
  })
  tile('shine',256,2560,128,512,()=>{
    rect(0,0,128,512,'#79756f')
    for(let i=0;i<128;i++){
      const v=Math.round(54+rand()*23+119*Math.sin(Math.PI*i/128))
      rect(i,0,1.2,512,'rgb('+v+','+(v+2)+','+(v-3)+')')
    }
    grit(128,512,1275)
  })
  tile('warning',384,2560,128,512,()=>{
    rect(0,0,128,512,'#995527')
    for(let i=0;i<17;i++){
      rect(5,i*30,119,28,'#c78233')
      for(let j=0;j<4;j++){
        const x=j*29.6+20,y=i*30+14
        disc(x,y+2,7,'#75391d')
        disc(x,y-2,7,'#f1c457')
        disc(x,y,6,'#e4a546')
      }
    }
  })
}
