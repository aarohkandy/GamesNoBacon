// Four linked keepsakes. The girl, the oilskin and the return slip appear
// again in the testimony at the visitor centre and the counter on the hill.
export function nightRun(c,tile,rect,line,disc,word,wear,r){
  const sea='#36636b',dusk='#233c49',sand='#cf965b',linen='#ecd8ad'
  const hull='#223638',red='#ad5335',warm='#eeb76b',ochre='#927449'
  const poly=(color,...points)=>{
    c.fillStyle=color;c.beginPath()
    c.moveTo(points[0],points[1])
    for(let i=2;i<points.length;i+=2)c.lineTo(points[i],points[i+1])
    c.closePath();c.fill()
  }
  function figure(x,y,s,coat,skirt,hat){
    c.save();c.translate(x,y);c.scale(s,s)
    for(const u of [-1,1]){
      line(7*u,1,4*u,-44,hull,9)
      line(10*u-6,-2,9*u+4,-2,hull,4)
    }
    if(skirt)poly(coat,-12,-63,12,-63,23,-28,-22,-27)
    poly(coat,-16,-86,16,-86,12,-41,-14,-39)
    for(const u of [-1,1])line(u*15,-85,u*19,-49,coat,6)
    disc(0,-98,11,sand)
    poly(dusk,5,-92,12,-98,6,-112,-13,-104,-11,-83)
    if(hat){
      rect(-17,-106,33,5,hat)
      rect(-11,-115,21,11,hat)
    }
    c.restore()
  }
  tile('nightRun',1024,1024,1024,512,()=>{
    const sky=c.createLinearGradient(0,0,0,273)
    sky.addColorStop(0,dusk);sky.addColorStop(.59,sea);sky.addColorStop(1,'#d69459')
    rect(0,0,1024,512,sky)
    disc(738,121,96,'#ad905a')
    disc(738,121,93,linen)
    for(let k=0;k<72;k++)disc(r()*1024,11+r()*156,r()*1.67,'#eac989')
    for(let k=0;k<32;k++){
      const x=r()*1024,y=86+r()*99
      poly('#e8c78369',x,y,x+122,y-1,x+76,y+4,x-36,y+3)
    }
    for(let x=0;x<1024;x+=2){
      const h=191+Math.sin(x*.0197)*32+Math.cos(x*.043)*21
      rect(x,h,2.1,277-h,'#658277')
      const t=234+Math.sin(x*.0127)*26+Math.cos(x*.059)*8
      rect(x,t,2.1,277-t,'#37555b')
    }
    // Two iron towers and their catenary cables.
    const drape=x=>68+128*(1-Math.pow((x-294)/168,2))
    for(const x of [126,462]){
      for(const s of [-1,1])line(x+s*6,65,x+s*10,272,red,7)
      for(let k=0;k<5;k++)rect(x-9,72+k*33,18,7,red)
      rect(x-18,251,36,21,dusk)
    }
    for(let x=0;x<=590;x+=7){
      const y=x<126?68+(126-x)*.91:x>462?68+(x-462)*.91:drape(x)
      line(x,y,x,209,red,1.36)
      disc(x,y,2.1,red)
    }
    rect(0,205,602,14,red);rect(0,219,602,3,'#523735')
    for(let i=0;i<7;i++){
      const x=202+r()*270,y=68+r()*41
      line(x-7,y,x,y+3,hull,2.8);line(x,y+3,x+7,y-1,hull,2.8)
    }
    rect(0,269,1024,242,sea)
    for(let k=0;k<823;k++){
      const x=r()*1024,y=269+r()*229
      const hue=Math.abs(738-x)<r()*124?warm:r()<.52?'#598483':'#213d49'
      line(x,y,x+44*r(),y-r(),hue,1+r()*3.46)
    }
    for(let j=0;j<19;j++){
      const x=j*27+31
      const h=r()*50+45
      rect(x,303-h,21,h,j%2?sand:dusk)
      rect(x+5,309-h,11,9,linen)
    }
    // A double-ended steamer with a pair of funnels and illuminated saloon.
    for(let n=0;n<3;n++){
      poly('#c2c6b567',632-n*68,119+n*16,824,188+n*8,638,168+n*8,498,112+n*19)
    }
    for(const x of [681,783]){
      rect(x,168,33,94,red);rect(x-2,159,38,23,hull);rect(x,196,33,12,linen)
    }
    line(587,142,587,268,dusk,5)
    line(587,143,466,297,dusk,2)
    line(587,143,889,283,dusk,2)
    poly(warm,583,148,531,131,529,155,583,162)
    rect(561,216,87,36,linen)
    rect(554,213,101,9,hull)
    for(let j=0;j<5;j++)rect(565+j*16,226,9,13,dusk)
    for(let j=0;j<2;j++){
      const x=j?469:501,y=248+j*38
      rect(x,y,2*(715-x),41,linen)
      rect(x-7,y-2,2*(715-x)+14,7,dusk)
      for(let u=x+8;u<1430-x-13;u+=20){
        rect(u,y+10,13,19,hull)
        rect(u+2,y+12,9,15,r()<.54?warm:ochre)
      }
    }
    poly(hull,423,311,548,322,911,322,998,311,943,360,478,360)
    rect(481,355,462,9,red)
    word('L U N A',714,339,22,linen,121,'Georgia')
    for(let k=0;k<7;k++)line(464-r()*42,361+k*3,966+41*r(),360+k*3,k%2?sea:linen,2.5)
    poly(ochre,0,368,445,368,574,485,0,485)
    for(let y=372;y<482;y+=19)line(0,y,445+(y-368)*1.069,y,dusk,3)
    for(const x of [44,104,187,266,356,417])rect(x,338,16,51,hull)
    line(0,345,430,345,hull,6)
    figure(76,433,1.38,red,true,hull)
    figure(141,421,1.14,dusk,false,linen)
    figure(218,451,1.56,warm,false,hull)
    figure(285,449,1.32,hull,true,red)
    figure(341,458,.938,red,true,null)
    line(307,385,326,397,sand,4)
    poly(linen,371,416,408,428,455,419,437,439,384,437)
    poly('#d6b677',392,423,412,402,425,423)
    rect(0,467,1024,46,hull)
    word('T H E   N I G H T   R U N     •     S . S .   L U N A',512,489,21,linen,866,'Georgia')
    wear(1024,512,31882)
    for(const a of [7,12]){
      c.strokeStyle=sand;c.lineWidth=2;c.strokeRect(a,a,1024-2*a,512-2*a)
    }
  })
  tile('fareBoard',1024,1536,512,512,()=>{
    rect(0,0,512,512,brassTint)
    rect(8,8,496,496,hull)
    word('NIGHT FARES',256,66,52,linen,443,'Georgia')
    word('L O M B A R D    T O    P I E R   4 3',256,116,18,warm,413,'Arial')
    line(31,151,481,151,sand,3)
    for(const [i,label] of ['Single ride','Return ticket','Suitcases','Paper boats'].entries()){
      const y=204+i*58
      c.textAlign='left';c.textBaseline='middle';c.font='bold 34px Georgia'
      c.fillStyle=linen;c.fillText(label,37,y,283)
      word(['5¢','9¢','2¢','FREE'][i],412,y,32,warm,113,'Georgia')
    }
    line(31,421,481,421,sand,3)
    word('P A Y   W I T H   C O I N S',256,460,20,linen,431,'Arial')
    wear(512,512,3790)
  })
  tile('nightTimes',1536,1536,512,512,()=>{
    rect(0,0,512,512,linen);rect(0,0,512,87,red)
    word('TELEGRAPH  LINE',256,46,42,linen,454,'Georgia')
    word('S A T U R D A Y     •     1 9 2 6',256,122,22,dusk,412,'Arial')
    for(const [i,label] of ['Lombard St.','Hyde Steps','Powell St.','The Wharf','Pier 43'].entries()){
      const y=188+i*51
      if(i%2===0)rect(15,y-24,482,46,'#57351826')
      c.textAlign='left';c.textBaseline='middle';c.font='bold 32px Georgia'
      c.fillStyle=dusk;c.fillText(label,37,y,262)
      word(['9:40','9:44','9:47','9:51','9:55'][i],391,y,30,dusk,145,'Georgia')
    }
    word('Last ferry at ten',256,463,36,red,435,'Georgia')
    wear(512,512,4262)
  })
}

const brassTint='#c69753'
