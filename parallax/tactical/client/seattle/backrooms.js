import { seeded } from '../bay-surfaces.js'

// Four shop interiors share the carriage texture. Their upper/lower UV
// quarters remain independent of the public transit signs in the main atlas.
export function backrooms(c,loc) {
  const rand=seeded(538974)
  const dark='#121f23',cream='#f2dbab',brass='#bb793b',sea='#2e595e'
  const rect=(x,y,w,h,col)=>{c.fillStyle=col;c.fillRect(x,y,w,h)}
  function disk(x,y,r,col){
    c.beginPath();c.arc(x,y,r,0,Math.PI*2)
    c.fillStyle=col;c.fill()
  }
  function line(str,x,y,size,w,tint=cream){
    c.fillStyle=tint
    c.font='bold '+size+'px "Arial", sans-serif'
    c.textAlign='center';c.textBaseline='middle'
    c.fillText(str,x,y,w)
  }
  function hangingLamp(x,h){
    rect(x-2,0,4,h,dark)
    disk(x,h+7,11,'#fff1b8')
    disk(x,h,21,'#b26731')
    rect(x-27,h,54,11,brass)
    rect(x-26,h+11,52,4,'#ffd090')
    const glow=c.createRadialGradient(x,h+11,1,x,h+11,92)
    glow.addColorStop(0,'#fff0c2')
    glow.addColorStop(.25,'rgba(253,185,62,.375)')
    glow.addColorStop(1,'rgba(254,122,51,0)')
    rect(x-92,h-81,184,184,glow)
  }
  function room(index,key,back,detail) {
    const x=1024+(index%2)*512,y=index>1?512:0
    const l=1.001+(index%2)*.25,b=index>1?.001:.251,r=l+.248,t=b+.248
    loc[key]=[l,b,r,b,r,t,l,t]
    c.save();c.translate(x,y)
    c.beginPath();c.rect(0,0,512,512);c.clip()
    const bg=c.createLinearGradient(0,16,0,481)
    bg.addColorStop(0,dark);bg.addColorStop(.278,back);bg.addColorStop(1,dark)
    rect(0,0,512,512,bg)
    for(let j=0;j<34;j++)rect(j*16,0,2,512,'rgba(20,11,20,.23)')
    rect(16,96,480,6,'#d1a973')
    for(let i=0;i<3;i++){
      const y=58+i*16
      rect(48+54*i,y,416-108*i,5,'#ffeec5')
    }
    detail()
    rect(0,386,512,19,dark);rect(0,386,512,4,'#eebf89')
    for(let i=0;i<27;i++)rect(2+i*19,404,17,108,i%3?'#352523':'#41261b')
    for(let i=0;i<170;i++)rect(32+rand()*452,46+rand()*327,rand()*9,rand()*2,'rgba(220,198,150,.14)')
    const shade=c.createLinearGradient(0,0,512,0)
    shade.addColorStop(0,'rgba(5,18,23,.81)');shade.addColorStop(.26,'rgba(5,18,23,.04)')
    shade.addColorStop(.703,'rgba(8,15,20,.04)');shade.addColorStop(1,'rgba(8,15,20,.72)')
    rect(0,0,512,512,shade)
    c.restore()
  }
  function flowers(x,y,s,tone) {
    c.save();c.translate(x,y);c.scale(s,s)
    for(let k=0;k<24;k++){
      const dx=rand()*57-27,height=26+rand()*31
      c.beginPath();c.moveTo(0,-12);c.quadraticCurveTo(dx*.69,-45,dx,-height)
      c.lineTo(dx*.15,-20)
      c.fillStyle=['#283321','#445b35','#74883b','#9e995b'][k%4];c.fill()
      if(k%3)disk(dx,-height,2.1+rand()*3.7,k%4?tone:cream)
    }
    rect(-16,-21,32,21,'#7a735d')
    rect(-18,-26,36,6,'#c0a17d')
    rect(-12,-19,5,17,'#a9937b')
    c.restore()
  }
  room(0,'bouquetRoom','#9f7142',()=>{
    rect(31,106,451,230,'#25352a')
    for(let i=0;i<2;i++){
      const y=210+i*91
      rect(34,y+2,442,9,'#86532c');rect(34,y+3,442,2,cream)
      for(let j=0;j<6;j++)flowers(67+j*73,y,.937+.388*rand(),['#f14140','#f1b94c','#e87f88','#d3aae8'][(i+j)%4])
    }
    rect(206,298,116,83,dark);rect(210,303,108,75,'#ece6cb')
    rect(214,307,100,67,sea)
    line('LOCAL',264,331,20,92)
    line('DAHLIAS',264,354,15,92)
    flowers(112,385,1.71,'#e33d45');flowers(403,385,1.56,'#e7b11a')
    hangingLamp(161,93)
  })
  room(1,'salmonRoom','#924a34',()=>{
    rect(31,110,450,153,cream);rect(36,115,440,143,'#222a2a')
    line('FRESH FROM THE SOUND',256,136,29,411)
    rect(61,154,390,2,cream)
    for(let j=0;j<3;j++){
      line(['KING SALMON','PACIFIC HALIBUT','DUNGENESS'][j],162,175+30*j,21,221)
      line(['WILD','LOCAL','COOKED'][j],372,174+30*j,18,141,'#d8af65')
    }
    rect(25,274,461,71,'#6a654f')
    for(let i=0;i<13;i++){
      const x=31+35*i
      rect(x,277,33,29,'#c2c1a9')
      rect(x,308,33,29,'#9a9d94')
    }
    for(let k=0;k<6;k++){
      const x=112+k*23
      rect(x,271,6,21,dark);rect(x,292,13,27+rand()*18,'#929894')
    }
    for(let i=0;i<3;i++){
      const x=49+i*147
      rect(x,339,132,42,'#313d46');rect(x,339,132,9,'#c89961')
      rect(x+8,352,116,27,'#93533c')
      for(let j=0;j<9;j++)rect(x+14+j*12,351,3,29,'#e0a187')
    }
    hangingLamp(417,89)
  })
  room(2,'ticketRoom','#81603d',()=>{
    rect(36,121,254,129,dark);rect(41,126,244,119,sea)
    line('PIER 57',163,159,38,212)
    line('GREAT WHEEL',164,197,25,213)
    line('LAST RIDE    11:17',165,227,16,205)
    disk(382,189,63,brass);disk(382,189,56,cream)
    for(let i=0;i<12;i++){
      const a=i*Math.PI/6
      disk(382+45*Math.sin(a),189-45*Math.cos(a),3,dark)
    }
    c.save();c.translate(382,189)
    c.rotate(-.377);rect(-3,-34,6,37,dark);c.rotate(2.156);rect(-2,-43,4,48,dark);c.restore()
    rect(38,257,436,13,'#462b18');rect(38,256,436,3,cream)
    for(let i=0;i<12;i++){
      const x=40+i*36
      rect(x,277,34,32,dark);rect(x+3,280,28,22,'#77634c')
      rect(x+8,286,16,6,cream)
    }
    rect(120,302,153,79,dark);rect(125,308,143,66,sea)
    line('17',191,342,47,115)
    for(let i=0;i<4;i++)rect(341,370-11*i,67,8,cream)
    hangingLamp(291,122)
  })
  room(3,'kitchenRoom','#84654c',()=>{
    for(let i=0;i<8;i++)for(let j=0;j<8;j++)rect(19+59*i,110+31*j,57,29,(i+j)%2?'#956040':'#825134')
    rect(84,117,345,93,dark)
    line('FISH  •  CHIPS',256,154,35,298)
    line('HOUSE CHOWDER',256,188,16,257,'#ecbd63')
    for(let i=0;i<9;i++) {
      const x=i*49+44
      rect(x,211,4,58,dark)
      disk(x,271,15,i%3?brass:dark)
    }
    rect(27,306,472,77,'#5b5851')
    for(let i=0;i<4;i++){
      const x=56+i*108
      rect(x,294,77,52,'#787d7c')
      rect(x+4,298,9,44,'#b7b2a0')
      rect(x-5,291,87,9,'#d5b578')
      disk(x+39,358,7,'#f8a339')
    }
    hangingLamp(83,123);hangingLamp(429,129)
  })
}
