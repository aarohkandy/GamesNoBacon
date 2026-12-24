// Original miniature harbour paintings and enamel transit charts. The same
// design language links the station, the waterfront tavern and the gallery.
export function drawPrint(c, index, w, h, random) {
  const building = (x,y,width,height,colour,roof) => {
    c.fillStyle=colour
    c.fillRect(x,y-height,width,height)
    c.beginPath()
    c.moveTo(x-2,y-height)
    c.lineTo(x+width*.53,y-height-roof)
    c.lineTo(x+width+2,y-height)
    c.fill()
    for (let u=3;u<width-1;u+=5) {
      for (let v=4;v<height-3;v+=8) {
        c.fillStyle=random()<.48 ? '#ffe6ad85' : '#07111b46'
        c.fillRect(x+u,y-height+v,2,4)
      }
    }
  }
  const vessel = (x,y,r) => {
    c.fillStyle='#172732'
    c.beginPath()
    c.moveTo(x-r,y)
    c.lineTo(x+r*1.15,y-r*.04)
    c.lineTo(x+r*.61,y+r*.19)
    c.lineTo(x-r*.69,y+r*.17)
    c.fill()
    c.fillRect(x-1,y-r*1.35,1.5,r*1.45)
    for (const s of [-1,1]) {
      c.fillStyle=s<0?'#eedec4':'#eeb779'
      c.beginPath()
      c.moveTo(x+s*2,y-r*1.29)
      c.lineTo(x+s*r*.84,y-r*.14)
      c.lineTo(x+s*2,y-r*.23)
      c.fill()
    }
  }
  if (index>=32) {
    drawRoomDetail(c,index,w,h,random)
    return
  }
  if (index===26) {
    harbour(c,w,h,random)
    return
  }
  if (index===25 || index===26 || index===27) {
    c.save()
    landscape(c,index,w,h,random)
    c.restore()
    varnish(c,w,h,random)
    return
  }
  if (index===24) {
    const i=index-24
    const sky=c.createLinearGradient(0,0,0,h)
    const high=['#4e717f','#273c51','#567f8d','#463e4c'][i]
    const low=['#ffd89d','#e68850','#ede5c6','#dca68b'][i]
    sky.addColorStop(0,high); sky.addColorStop(.59,low)
    sky.addColorStop(.6,'#34535c'); sky.addColorStop(1,'#9f9176')
    c.fillStyle=sky
    c.fillRect(0,0,w,h)
    c.fillStyle='#ffeeceaa'
    c.beginPath(); c.arc(108+95*i,69,24,0,Math.PI*2); c.fill()
    for (let j=0;j<2;++j) {
      for (let n=0;n<w;n+=4) {
        const height=24+(Math.sin(n*.015+i*2+j)*11+Math.cos(n*.031-.7)*9+Math.sin(n*.072)*3)*(1-j*.25)+random()*7
        c.fillStyle=j ? '#24434c98' : '#53697580'
        c.fillRect(n,121-height-j*6,4.1,height+j*6)
      }
    }
    const reverse=i%2
    c.save()
    if (reverse) { c.translate(w,0); c.scale(-1,1) }
    for (let n=0;n<17;n++) {
      const x=n*12.4+random()*7
      building(x,124,10+random()*20,11+random()*40,'#263a40',3+random()*9)
    }
    building(84,120,18,68,'#20313d',32)
    building(68,119,57,29,'#293134',17)
    if (i!==3) vessel(321,137,56-i*6)
    vessel(410,127,23)
    c.restore()
    for (let n=0;n<970;++n) {
      const x=random()*w, y=random()*h
      const reflection=y>122
      c.fillStyle=reflection ? (random()<.5?'#ffe6b65b':'#142d3b5f') : (random()<.5?'#0e273013':'#ffe6b624')
      c.fillRect(x,y,3+random()*(reflection ? 27 : 8),.72+random()*1.6)
    }
    varnish(c,w,h,random)
    return
  }
  if (index===28 || index===29) {
    const invert=index===29
    c.fillStyle=invert?'#173236':'#d6c8a2'
    c.fillRect(0,0,w,h)
    const ink=invert?'#ead8a9':'#293c43'
    c.fillStyle=ink
    c.font='bold 25px Arial, sans-serif'
    c.textAlign='left'
    c.fillText(invert?'DEPARTURES  /  TRAMS':'TRAMWAY  SYSTEM',19,23,425)
    c.fillRect(18,42,475,1.8)
    if (invert) {
      c.font='bold 16px monospace'
      for (const [j,line] of ['08    NORTH QUAY          20.15     3','03    CENTRAL STATION     20.19     1',
        '12    MUSEUM STREET       20.22     2','05    MARKET PLACE        20.27     4','02    EAST DOCK           20.34     1'].entries()) {
        c.fillText(line,23,62+25*j,450)
      }
    } else {
      for (const [j,colour] of ['#ac4534','#327584','#464947'].entries()) {
        c.strokeStyle=colour
        c.lineJoin='round'
        c.lineWidth=5
        c.beginPath()
        for (let i=0;i<10;++i) {
          const x=31+i*48, y=65+j*36+(i>2?30:0)-(i>5?29:0)
          if (i) c.lineTo(x,y)
          else c.moveTo(x,y)
        }
        c.stroke()
        for (let i=0;i<10;++i) {
          const x=31+i*48, y=65+j*36+(i>2?30:0)-(i>5?29:0)
          c.fillStyle=colour
          c.beginPath(); c.arc(x,y,6,0,Math.PI*2); c.fill()
          c.fillStyle='#efe1bd'
          c.beginPath(); c.arc(x,y,3,0,Math.PI*2); c.fill()
        }
      }
    }
    return
  }
  c.fillStyle=index===30 ? '#27372e' : '#422123'
  c.fillRect(0,0,w,h)
  c.strokeStyle='#ddc399'; c.lineWidth=3
  c.strokeRect(10,10,w-20,h-20)
  c.fillStyle='#f8dcaa'
  c.font='italic bold 36px Georgia, serif'
  c.fillText(index===30 ? 'At the Counter' : 'The Snug',w/2,39,440)
  c.font='bold 18px Georgia, serif'
  const specials=index===30
    ? ['COCOA   ·   TEA   ·   COFFEE','TEACAKES   &   JAM','HOT PIES']
    : ['FRIDAY   •   9 O’CLOCK','PIANO AND BASS','NO CHARGE']
  for (let i=0;i<3;i++) c.fillText(specials[i],w/2,84+i*33,443)
}

// Sixty years of coal smoke: brown varnish, dragged brushwork and craquelure.
// The gallery's big picture: the harbour at evening with the ships in. Few large shapes and a hard
// contrast of dark hulls on a bright sky, so that it reads across the room.
function harbour(c,w,h,random) {
  const sea=h*.62, sun=w*.64
  const fill=(colour,points) => {
    c.fillStyle=colour
    c.beginPath()
    for (const [x,y] of points) c.lineTo(x,y)
    c.fill()
  }
  const sky=c.createLinearGradient(0,0,0,sea)
  sky.addColorStop(0,'#31466e'); sky.addColorStop(.45,'#a9718a'); sky.addColorStop(.75,'#f09a5a'); sky.addColorStop(1,'#ffdc8a')
  c.fillStyle=sky; c.fillRect(0,0,w,sea)
  for (let i=0;i<26;i++) {
    const x=random()*w, y=8+random()*sea*.6, l=30+random()*90
    fill(i%3 ? 'rgba(255,190,140,.4)' : 'rgba(60,52,100,.35)',[[x,y],[x+l*.4,y-3-random()*4],[x+l,y],[x+l*.55,y+3]])
  }
  c.fillStyle='#fff2c4'
  c.beginPath(); c.arc(sun,sea-15,13,0,Math.PI*2); c.fill()
  const water=c.createLinearGradient(0,sea,0,h)
  water.addColorStop(0,'#e0a468'); water.addColorStop(.3,'#5d6a7c'); water.addColorStop(1,'#152f42')
  c.fillStyle=water; c.fillRect(0,sea,w,h-sea)
  // Far headland with its lighthouse and the first lamps of the town.
  fill('#4b4766',[[0,sea],[0,sea-26],[40,sea-33],[92,sea-20],[150,sea-9],[205,sea]])
  fill('#efe0c0',[[34,sea-32],[36,sea-60],[43,sea-60],[45,sea-32]])
  c.fillStyle='#ffe9a0'; c.fillRect(35,sea-66,9,6)
  fill('#35324e',[[33,sea-66],[39.5,sea-74],[46,sea-66]])
  for (let i=0;i<34;i++) { c.fillStyle='#ffd98a'; c.fillRect(6+random()*150,sea-4-random()*13,2,2) }
  // The sun's road on the water.
  for (let i=0;i<190;i++) {
    const t=random(), y=sea+2+t*(h-sea-4), l=4+random()*(10+t*34)
    c.fillStyle=i%4 ? 'rgba(255,214,130,.8)' : 'rgba(255,242,200,.9)'
    c.fillRect(sun-l/2+(random()-.5)*(14+t*80),y,l,1+t*1.8)
  }
  // A three-masted ship lying at anchor, sails set to dry, and a steamer beyond her.
  const ship=(x,y,size) => {
    for (const [mx,tall] of [[-44,86],[0,104],[42,78]]) {
      const px=x+mx*size, top=y-tall*size
      c.fillStyle='#1b1a28'; c.fillRect(px-1.2*size,top,2.4*size,tall*size)
      for (let k=0;k<3;k++) {
        const yy=top+(8+k*22)*size, half=(12+k*5)*size
        fill('#f7d9a4',[[px-half,yy],[px+half,yy],[px+half*1.12,yy+16*size],[px,yy+12*size],[px-half*1.12,yy+16*size]])
        fill('#a4715f',[[px-half,yy],[px-half*.3,yy],[px-half*.42,yy+13*size],[px-half*1.12,yy+16*size]])
        c.fillStyle='#1b1a28'; c.fillRect(px-half-2,yy-1.6,half*2+4,1.8)
      }
    }
    fill('#1b1a28',[[x-72*size,y-13*size],[x+66*size,y-11*size],[x+98*size,y-27*size],[x+64*size,y+8*size],[x-58*size,y+8*size]])
    c.fillStyle='#e6b36c'; c.fillRect(x-62*size,y-5*size,122*size,1.6*size)
    for (let i=0;i<26;i++) { c.fillStyle='rgba(20,20,36,.6)'; c.fillRect(x+(random()-.6)*130*size,y+9*size+random()*26*size,10+random()*30*size,1.6) }
  }
  ship(w*.3,h*.77,1)
  fill('#2c2a42',[[w*.73,sea+3],[w*.85,sea+3],[w*.87,sea-6],[w*.72,sea-6]])
  c.fillStyle='#2c2a42'; c.fillRect(w*.77,sea-20,8,15); c.fillRect(w*.8,sea-17,8,12)
  for (let i=0;i<14;i++) { c.fillStyle='rgba(58,48,74,.3)'; c.beginPath(); c.arc(w*.775-i*7,sea-24-i*2.4,4+i*.9,0,Math.PI*2); c.fill() }
  // The quay and its crane close on the right.
  fill('#141420',[[w*.87,h],[w*.87,h*.74],[w,h*.7],[w,h]])
  c.strokeStyle='#141420'; c.lineWidth=4
  c.beginPath(); c.moveTo(w*.94,h*.73); c.lineTo(w*.94,h*.2); c.lineTo(w*.84,h*.34); c.moveTo(w*.94,h*.2); c.lineTo(w*.975,h*.36); c.stroke()
  c.lineWidth=1.4
  c.beginPath(); c.moveTo(w*.84,h*.34); c.lineTo(w*.84,h*.55); c.stroke()
  c.fillStyle='#141420'; c.fillRect(w*.828,h*.55,12,9)
  // A rowing boat crossing the light.
  fill('#141420',[[sun-24,h*.84],[sun+24,h*.84],[sun+16,h*.89],[sun-18,h*.89]])
  c.fillRect(sun-3,h*.76,5,h*.09)
  c.lineWidth=2; c.beginPath(); c.moveTo(sun+2,h*.81); c.lineTo(sun+30,h*.93); c.stroke()
}

function varnish(c,w,h,random) {
  c.save()
  c.globalCompositeOperation='multiply'
  // A yellowed glaze, not a brown one: multiplied by dark varnish every picture read as mud.
  c.fillStyle='#e6d3ac'
  c.fillRect(0,0,w,h)
  const shade=c.createRadialGradient(w/2,h*.3,h*.4,w/2,h*.3,w*.66)
  shade.addColorStop(0,'#ffffff'); shade.addColorStop(1,'#85705a')
  c.fillStyle=shade
  c.fillRect(0,0,w,h)
  c.globalCompositeOperation='source-over'
  for (let n=0;n<900;n++) {
    c.fillStyle=random()<.5?'rgba(20,14,8,.16)':'rgba(190,160,110,.09)'
    c.fillRect(random()*w,random()*h,4+random()*14,1+random()*2)
  }
  c.lineWidth=.8
  for (let n=0;n<330;n++) {
    let x=random()*w, y=random()*h
    c.strokeStyle=n%4?'rgba(12,8,4,.55)':'rgba(214,190,140,.3)'
    c.beginPath(); c.moveTo(x,y)
    for (let k=0;k<4;k++) {
      x+=(random()-.5)*17; y+=(random()-.5)*17
      c.lineTo(x,y)
    }
    c.stroke()
  }
  c.restore()
}

// Three works in the collection use different silhouettes and colour studies.
// Coordinates refer to a 512 x 192 tile in the common print atlas.
function landscape(c,index,w,h,random) {
  function wash(colour,points) {
    c.beginPath()
    for (const [x,y] of points) c.lineTo(x,y)
    c.fillStyle=colour
    c.fill()
  }
  const water=index===25, alpine=index===26
  const sky=c.createLinearGradient(0,0,0,h)
  sky.addColorStop(0,water?'#294e68':alpine?'#6997aa':'#533e52')
  sky.addColorStop(.8,water?'#c6dfcb':alpine?'#ddd5c7':'#eeb075')
  c.fillStyle=sky
  c.fillRect(0,0,w,h)
  c.fillStyle=water?'#ede6cb':'#ffc986'
  c.beginPath(); c.arc(water?141:347,65,26,0,Math.PI*2); c.fill()
  if (water) {
    // Pine hillside and winding river.
    wash('#759992',[[0,64],[109,99],[311,114],[422,75],[512,86],[512,192],[0,192]])
    wash('#446c65',[[0,86],[134,117],[251,124],[100,154],[0,150]])
    wash('#b8d3c9',[[198,116],[323,116],[249,124],[367,137],[220,160],[458,192],[8,192],[273,139]])
    for (let i=0;i<94;i++) {
      const x=random()**1.46*187, y=155-x*.12, r=4+random()*(1-x/192)*23
      wash(i%2?'#2f5346':'#253936',[[x-r*.42,y],[x,y-r*3.8],[x+r*.46,y]])
    }
    wash('#273e3b',[[0,118],[113,149],[199,138],[84,172],[0,183]])
    wash('#203437',[[425,115],[512,99],[512,192],[249,192]])
  } else if (alpine) {
    // Folded snowfields give way to the green valley.
    const peaks=[[0,73],[53,49],[101,92],[206,25],[251,73],[278,56],[313,87],[412,37],[512,73]]
    wash('#485e76',[...peaks,[512,192],[0,192]])
    for (const [x,y] of peaks) {
      wash('#e4dfd0',[[x-62,y+47],[x,y],[x+26,y+29],[x+3,y+15],[x-14,y+47],[x-18,y+29]])
    }
    wash('#697f64',[[0,90],[127,129],[309,115],[512,71],[512,192],[0,192]])
    wash('#a29c66',[[0,118],[241,163],[482,108],[512,111],[512,192],[0,192]])
    wash('#3a544c',[[0,132],[212,192],[0,192]])
    for (let i=0;i<44;i++) {
      const x=175+random()*241, y=155-Math.abs(x-204)*.153, r=2+random()*3
      wash('#324d49',[[x-r,y],[x,y-r*5],[x+r,y]])
    }
  } else {
    // A high viaduct with stone piers at evening.
    wash('#774b42',[[0,83],[78,128],[250,141],[441,96],[512,116],[512,192],[0,192]])
    c.fillStyle='#372f36'
    c.fillRect(0,72,w,13)
    for (let x=0;x<w;x+=82) {
      c.beginPath(); c.moveTo(x-44,83); c.lineTo(x+44,83)
      c.quadraticCurveTo(x+11,87,x+9,121)
      c.lineTo(x+14,192); c.lineTo(x-14,192); c.lineTo(x-9,121)
      c.quadraticCurveTo(x-11,87,x-44,83)
      c.fill()
    }
    for (let i=0;i<4;i++) {
      c.fillStyle='#2e2831'
      c.fillRect(170+i*49,57,44,16)
      c.fillStyle='#f8c478'
      for (let k=0;k<5;k++) c.fillRect(175+i*49+k*7,60,4,5)
    }
    wash('#292932',[[0,115],[156,168],[368,144],[512,173],[512,192],[0,192]])
  }
  for (let i=0;i<1800;i++) {
    c.fillStyle=i%2?'#fce5bc27':'#0e2a3b23'
    c.fillRect(random()*w,random()*h,1+random()*11,.65+random()*2.4)
  }
}

function drawRoomDetail(c,index,w,h,random) {
  if (index===32) {
    // Dial is UV-mapped to a circular brass bezel in the wall model.
    c.save()
    c.scale(w/h,1)
    c.translate(h/2,h/2)
    const paper=c.createRadialGradient(0,0,20,0,0,95)
    paper.addColorStop(0,'#ffefd1'); paper.addColorStop(1,'#b9af93')
    c.fillStyle=paper
    c.fillRect(-100,-100,200,200)
    c.fillStyle='#302825'
    c.font='bold 19px Georgia, serif'
    for (let i=0;i<60;i++) {
      const a=i*Math.PI/30
      c.save(); c.rotate(a)
      c.fillRect(-.9,-86,i%5?1.5:3,i%5?4:8)
      c.restore()
      if (i%5===0) c.fillText(String(i?i/5:12),Math.sin(a)*65,-Math.cos(a)*65)
    }
    c.font='10px Georgia, serif'
    c.fillText('ASTORIA',0,-28)
    c.restore()
  } else if (index===33) {
    c.fillStyle='#d3c6aa'
    c.fillRect(0,0,w,h)
    c.fillStyle='#25252b'
    c.font='bold 36px Georgia, serif'
    c.fillText('The Harbour Gazette',w/2,28)
    c.fillRect(13,51,w-26,3)
    for (let j=0;j<5;j++) for (let i=0;i<17;i++) {
      c.fillRect(j*99+14,i*7+62,69+random()*23,2)
    }
    c.fillStyle='#515961'
    c.fillRect(116,64,190,85)
    c.fillStyle='#28313a'
    for (let i=0;i<19;i++) c.fillRect(116+10*i,147,10,-7-random()*60)
  } else if (index===34) {
    c.fillStyle='#13333a'
    c.fillRect(0,0,w,h)
    c.lineWidth=5
    c.strokeStyle=c.fillStyle='#d7cfac'
    c.strokeRect(13,13,w-26,h-26)
    c.font='bold 71px Arial, sans-serif'
    c.fillText('WAY  OUT',w*.5,h*.53,430)
  } else {
    c.fillStyle='#2c3735'
    c.fillRect(0,0,w,h)
    c.fillStyle='#d6c8a5'
    c.font='bold 36px Georgia, serif'
    c.fillText('HARBOUR  MUSEUM',w*.5,47,458)
    c.fillRect(26,82,w-52,2)
    c.font='25px Georgia, serif'
    c.fillText('Oil on canvas   •   Collection 1894',w*.5,127,455)
  }
}

// Lithographed street posters use a small palette and deliberately imperfect
// colour registration. Names and silhouettes echo the districts on the map.
export function drawPoster(c,i,w,h) {
  const ink=['#203944','#592530','#192b3c','#283432'][i]
  const paper=['#d6b682','#d5ab80','#9ab5b0','#cfb480'][i]
  const accent=['#ad5038','#a94639','#b24e36','#a45437'][i]
  const yellow='#f0d9a1'
  const box=(x,y,width,height,colour)=>{
    c.fillStyle=colour
    c.fillRect(x,y,width,height)
  }
  const disk=(x,y,r,colour)=>{
    c.beginPath(); c.arc(x,y,r,0,Math.PI*2)
    c.fillStyle=colour; c.fill()
  }
  const cut=(colour,...points)=>{
    c.beginPath()
    for (const [x,y] of points) c.lineTo(x,y)
    c.fillStyle=colour
    c.fill()
  }
  box(0,0,w,h,paper)
  box(12,11,w-24,h-22,ink)
  box(17,16,w-34,h-32,paper)
  const a=['CENTRAL','NEW','NIGHT','THE'][i], b=['STATION','SEASON','TRAMS','PALACE'][i]
  const annotation=['WINTER  TIMETABLE','HARBOUR  OPERA','ROUTE  8','MIDNIGHT  ON  THE  QUAY'][i]
  c.fillStyle=ink
  c.font='bold 46px Georgia, serif'
  c.fillText(a,158,54,241)
  c.fillText(b,158,102,241)
  box(36,132,241,2,accent)
  c.font='bold 18px Arial, sans-serif'
  c.fillText(annotation,158,153,229)
  box(292,20,198,152,i===2?ink:accent)
  disk(391,91,66,i===2?paper:yellow)
  if (i===0) {
    for (const x of [304,439]) {
      box(x,79,36,88,ink)
      cut(ink,[x-3,79],[x+18,32],[x+39,79])
      for (let j=0;j<3;++j) box(x+7+j*9,88,5,22,yellow)
    }
    box(332,105,111,66,ink)
    cut(ink,[332,105],[388,69],[449,105])
    disk(389,98,12,paper)
    for (let j=0;j<6;j++) box(345+16*j,125,8,28,paper)
    box(292,160,198,12,ink)
  } else if (i===1) {
    // A red stage curtain encircles a single ivory mask.
    for (const x of [292,456]) {
      for (let j=0;j<4;j++) box(x+j*8,20,7,152,j%2?ink:accent)
    }
    cut(ink,[332,72],[388,86],[444,63],[426,126],[395,151],[350,131])
    cut(paper,[345,87],[378,98],[366,107],[350,102])
    cut(paper,[401,94],[432,78],[424,97],[410,102])
    cut(accent,[370,119],[412,112],[398,129],[382,130])
    disk(355,121,5,accent)
  } else if (i===2) {
    for (let j=0;j<9;j++) box(298+j*22,141,18,-13-58*Math.abs(Math.sin(j*7.3)),ink)
    cut(paper,[310,172],[376,127],[380,127],[331,172])
    cut(paper,[445,172],[403,127],[410,127],[466,172])
    box(346,64,91,75,accent)
    box(337,56,107,9,ink)
    for (let j=0;j<3;j++) box(351+j*29,72,23,29,j===1?yellow:ink)
    box(344,105,96,4,paper)
    for (const x of [361,419]) disk(x,122,8,yellow)
    cut(ink,[363,55],[388,27],[415,55],[406,55],[388,36],[372,55])
  } else {
    for (let j=0;j<24;j++) {
      const a=j*Math.PI/12
      cut(ink,[391,95],[391+82*Math.sin(a),95+72*Math.cos(a)],
        [391+82*Math.sin(a+.12),95+72*Math.cos(a+.12)])
    }
    disk(392,93,45,ink)
    disk(399,88,33,yellow)
    disk(415,81,32,ink)
    box(292,151,198,21,ink)
    for (let j=0;j<16;j++) box(292+j*12,153,11,-5-26*Math.sin(j*7.87)**2,ink)
  }
  for (let j=0;j<29;j++) box(20,20+j*5.4,470,.65,'#37261922')
}
