import * as T from 'three'

const {PI,sin,cos}=Math
const half=PI/2

export function table(b,width,depth=1){
  const m=b.m
  b.pool(0,.001,0,width*1.7,depth*1.9)
  b.box(m.oak,0,.85,0,width,.1,depth,.025)
  b.box(m.wood,0,.832,depth*.5,width,.082,.04,.015)
  for(const side of [-1,1]){
    b.box(m.brass,side*(width*.5-.016),.875,0,.03,.061,depth,.008)
    b.box(m.sea,side*(width*.5-.134),.52,0,.113,.53,depth*.88,.024)
    for(const sign of [-1,1]){
      const x=side*(width*.5-.124),z=sign*(depth*.5-.09)
      b.box(m.wood,x,.414,z,.113,.827,.112,.013)
      b.box(m.black,x,.048,z,.136,.094,.138,.008)
      b.pool(x,.003,z,.43,.33)
    }
  }
  b.box(m.sea,0,.649,.031,width-.19,.289,depth-.13,.035)
  b.box(m.wood,0,.646,depth*.5-.022,width-.36,.233,.035,.013)
  b.tube(m.brass,[[-.109,.632,depth*.5],[-.094,.616,depth*.5+.052],[0,.61,depth*.5+.058],[.094,.617,depth*.5+.052],[.109,.632,depth*.5]],.011)
}

export function workLamp(b,x,y,z){
  const m=b.m
  b.post(m.black,x,y+.115,z,.071,.164)
  b.post(m.sea,x,y+.051,z,.227,.142,.067,26)
  b.hoop(m.brass,x,y-.018,z,.226,.008,half)
  b.oval(m.hot,x,y-.069,z,.082,.107,.082)
  for(let i=0;i<6;i++){
    const a=i*PI/3
    b.tube(m.brass,[[x+.126*sin(a),y,z+.126*cos(a)],[x+.108*sin(a),y-.134,z+.108*cos(a)],[x,y-.203,z]],.005)
  }
  b.light(x,y-.166,z,4.36,3.84)
}

function wireless(b) {
  const m=b.m
  const frequency=b.print('Shortwave dial',768,168,(c,w,h)=>{
    c.fillStyle='#e7c27d'
    c.fillRect(0,0,w,h)
    c.fillStyle='#302119'
    c.textAlign='center'
    for(let i=0;i<=80;i++){
      const x=35+i*8.74
      c.fillRect(x,23,2,i%5===0?48:28)
      if(i%10===0){
        c.font='bold 26px monospace'
        c.fillText(String(6100+i*8),x,102)
      }
    }
    c.fillStyle='#962a1b'
    c.fillRect(383,0,6,h)
    c.font='bold 22px monospace'
    c.fillText('MARINE   /   kHz',227,141)
  },.95)
  b.pool(0,0,0,1.29,.65)
  b.box(m.wood,0,.26,0,.956,.526,.41,.047)
  b.box(m.brass,0,.266,.203,.901,.468,.024,.012)
  b.box(m.sea,0,.266,.215,.881,.448,.021,.011)
  b.box(m.black,.175,.362,.23,.467,.139,.02,.01)
  b.paper(frequency,.175,.362,.242,.446,.111,false)
  for(let j=0;j<12;j++)b.box(m.black,-.248,.127+j*.026,.228,.255,.014,.014,.006)
  for(const x of [.032,.311]){
    b.line(m.brass,[x,.175,.222],[x,.175,.274],.084,.082,28)
    b.line(m.rubber,[x,.175,.271],[x,.175,.343],.074,.069,28)
    b.line(m.brass,[x,.175,.343],[x,.175,.348],.048,.048,24)
    b.box(m.ivory,x-.014,.219,.35,.006,.047,.003)
  }
  b.oval(m.hot,.174,.175,.239,.014,.014,.014)
  b.hoop(m.brass,.174,.175,.234,.022,.004)
  for(const x of [-.413,.413])for(const y of [.073,.462])b.oval(m.brass,x,y,.232,.013,.013,.008)
  // Bakelite handset and a cord that almost reaches the wheel.
  const hook=b.local(-.551,.266,.211,0,.08,-.105)
  hook.box(m.black,0,0,0,.119,.181,.093,.018)
  hook.tube(m.rubber,[[0,-.165,.103],[0,-.103,.061],[0,.107,.061],[0,.165,.103]],.037)
  for(const y of [-.159,.159]){
    hook.line(m.rubber,[0,y,.085],[0,y,.166],.058,.074,20)
    hook.hoop(m.black,0,y,.163,.064,.012)
  }
  const coil=[]
  for(let i=0;i<=104;i++){
    const t=i/104
    coil.push([-.564+.379*t+.017*cos(t*26*PI),.113-.407*sin(t*PI),.316+.31*sin(t*PI)+.016*sin(t*26*PI)])
  }
  b.tube(m.rubber,coil,.006,145)
}

function chartTable(b) {
  const m=b.m
  const chart=b.print('Soundings, South channel',768,490,(c,w,h)=>{
    c.fillStyle='#cab998'
    c.fillRect(0,0,w,h)
    for(let i=0;i<w;i+=48){
      c.fillStyle='#554c3742'
      c.fillRect(i,0,1,h)
      c.fillRect(0,i,w,1)
    }
    c.lineWidth=3
    for(let bank=0;bank<2;bank++){
      c.beginPath()
      c.moveTo(0,bank*h)
      for(let i=0;i<=w;i+=12)c.lineTo(i,99+bank*222+sin(i/139)*54+sin(i/51)*21)
      c.lineTo(w,bank*h)
      c.fillStyle='#71684399'
      c.fill()
      c.strokeStyle='#402f23'
      c.stroke()
    }
    c.strokeStyle='#972717'
    c.beginPath()
    c.moveTo(32,228)
    c.bezierCurveTo(234,378,411,100,732,193)
    c.stroke()
    for(let i=0;i<42;i++){
      c.fillStyle='#4c453d'
      c.font='14px Georgia'
      c.fillText(String(1+(i*7)%13),37*i%738,169+85*sin(.72*i)+72*sin(i*.083))
    }
    c.font='bold 25px Georgia'
    c.fillText('SOUTH  CHANNEL',359,435)
  },.075)
  b.paper(chart,0,.003,0,.875,.594)
  b.line(m.oxide,[-.128,.016,.237],[.15,.016,.197],.009,.009,6)
  b.line(m.paper,[.15,.016,.197],[.175,.016,.193],.009,.001)
  const cup=b.local(-.554,0,.191)
  cup.pool(0,0,0,.247,.216)
  cup.post(m.ivory,0,.07,0,.066,.14,.081,24)
  cup.post(m.wood,0,.137,0,.076,.009,.076,24)
  cup.hoop(m.brass,0,.141,0,.08,.005,half)
  cup.hoop(m.ivory,.083,.079,0,.042,.011)
}

function bells(b) {
  const m=b.m
  b.box(m.wood,0,.118,0,.883,.84,.083,.019)
  for(const x of [-.274,0,.274]){
    b.line(m.brass,[x,.329,0],[x,.329,.22],.017)
    b.post(m.brass,x,.217,.166,.122,.158,.063,23)
    b.hoop(m.brass,x,.137,.166,.116,.012,half)
    b.oval(m.black,x,.12,.166,.028,.03,.028)
    b.line(m.rope,[x,.12,.166],[x,-.057,.186],.006)
    b.box(m.brass,x,-.115,.186,.076,.117,.013,.006)
    b.hoop(m.black,x,-.071,.19,.009,.003)
  }
}

export function bridge(b,node) {
  const m=b.m
  // Open aft doors, roof camber and a low, clear view straight over the bow.
  b.box(m.sea,0,2.777,-2.943,4.63,.15,4.62,.066)
  b.box(m.ivory,0,2.705,-2.919,4.575,.074,4.49,.035)
  b.box(m.wood,0,2.585,-1.023,4.38,.242,.177,.016)
  for(const z of [-1.44,-2.41,-3.38,-4.35])b.box(m.wood,0,2.617,z,4.15,.145,.108,.013)
  for(const side of [-1,1]){
    const x=side*2.005
    b.box(m.sea,x,.515,-2.973,.139,1.03,4.047,.044)
    b.box(m.wood,x,1.051,-2.973,.19,.072,4.126,.029)
    for(const z of [-1.041,-2.338,-3.636,-4.933]){
      b.box(m.ivory,x,1.81,z,.143,1.776,.113,.02)
      b.box(m.wood,x-side*.075,1.837,z,.03,1.58,.074,.009)
    }
    b.box(m.glass,x,1.855,-2.982,.019,1.544,3.95)
    b.box(m.ivory,side*1.575,.504,-1.031,1.004,1.008,.133,.023)
    b.box(m.wood,side*1.575,1.036,-1.031,.986,.077,.168,.024)
    b.box(m.wood,side*1.099,1.245,-1.024,.119,2.49,.151,.016)
    b.box(m.glass,side*1.574,1.76,-1.031,.895,1.399,.018)
    b.box(m.ivory,side*1.85,.491,-4.905,.402,.986,.137,.028)
    b.line(m.brass,[side*1.11,.616,-.922],[side*1.11,1.304,-.922],.021)
    for(const y of [.623,1.304])b.line(m.brass,[side*1.11,y,-1.006],[side*1.11,y,-.912],.028)
    const back=b.local(side*1.579,0,-3.037,-side*half)
    table(back,3.316,.741)
  }
  b.box(m.glass,0,1.92,-5.044,3.934,1.485,.013)
  if(node?.id==='ferry-promise')b.tube(m.ink,[[-1.16,1.843,-5.031],[-.47,1.831,-5.031],[.21,1.844,-5.031],[1.08,1.841,-5.031]],.004)
  for(const side of [-1,1]){
    const a=b.local(side*1.624,1.704,-.933)
    a.hoop(m.black,0,0,0,.331,.084)
    a.hoop(m.oxide,0,0,.017,.334,.073)
    for(let i=0;i<4;i++)a.add(m.ivory,new T.TorusGeometry(.334,.076,8,6,.23),0,0,.018,0,0,.667+i*half)
    a.hoop(m.rope,0,0,.03,.433,.009)
    a.tube(m.rope,[[-.092,.428,.01],[0,.485,0],[.095,.428,.01]],.015)
  }
  chartTable(b.local(-1.561,.9,-3.45,half))
  wireless(b.local(1.626,.901,-2.205,-half))
  bells(b.local(1.921,1.347,-3.774,-half))
  workLamp(b,.096,2.426,-3.519)
  b.line(m.black,[.096,2.548,-3.519],[.096,2.708,-3.519],.031)
  workLamp(b,-.29,2.418,-.652)
  b.line(m.black,[-.29,2.561,-.652],[-.29,2.758,-.652],.024)
  // Mast stays, aerial and a little red riding light against the cloud.
  b.post(m.ivory,0,3.851,-3.611,.086,2.013,.054)
  b.post(m.oxide,0,4.822,-3.611,.087,.156)
  b.post(m.hot,0,4.943,-3.611,.074,.083)
  for(const side of [-1,1])b.line(m.black,[side*1.906,2.845,-1.12],[0,4.762,-3.611],.012)
}
