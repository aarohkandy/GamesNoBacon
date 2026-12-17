const { PI, sin, cos } = Math
const half=PI/2
// Facing starboard. The inspection view and the four hot spots use the
// same bag-local coordinates as the objects on the sorting bench.
const origin=[1.72,.9,2.53]
const world=(x,y,z)=>[origin[0]-z,origin[1]+y,origin[2]+x]
const pencil=[-.366,.146,.235], key=[.367,.126,.208]
const letters=[-.363,.177,-.226], lamp=[.39,.263,-.18]
export const lampOnBag=world(lamp[0],.105,lamp[2])
export const satchel={
  eye:world(0,1.53,1.20),look:world(0,.145,0),
  items:{pencil:world(...pencil),key:world(...key),lamp:world(...lamp),letters:world(...letters)},
}

function notices(b){
  const m=b.m
  const envelope=b.print('Low Bell rent notice',768,426,(c,w,h)=>{
    c.fillStyle='#dbca9f'
    c.fillRect(0,0,w,h)
    let seed=9425
    const rand=()=>((seed=(1664525*seed+1013904223)>>>0)/4294967296)
    for(let i=0;i<21600;i++){
      c.fillStyle=i%2?'#38170513':'#fff4d72d'
      c.fillRect(rand()*w,rand()*h,rand()*5,rand()*3)
    }
    c.fillStyle='#453426'
    c.font='italic 43px Georgia, serif'
    c.fillText('Venn, Mara',143,217)
    c.fillText('8 Sluice Lane',175,271)
    c.fillText('Low Bell',216,326)
    c.fillStyle='#85422d'
    c.fillRect(636,24,106,128)
    c.strokeStyle='#eed594'
    c.lineWidth=3
    c.strokeRect(643,31,92,114)
    c.fillStyle='#f9d9a1'
    c.font='bold 44px Georgia, serif'
    c.fillText('2d',663,104)
    c.save()
    c.translate(570,114)
    c.rotate(-.18)
    c.strokeStyle='#2d2924c5'
    c.lineWidth=4
    for(const r of [59,71]){
      c.beginPath()
      c.arc(0,0,r,0,PI*2)
      c.stroke()
    }
    c.font='bold 19px monospace'
    c.fillStyle='#37332f'
    c.fillText('S. QUAY',-43,-8)
    c.fillText('14 OCT',-38,20)
    for(let i=0;i<5;i++){
      c.beginPath()
      c.moveTo(68,-14+i*13)
      c.bezierCurveTo(116,30+i*12,153,-38+i*12,219,4+i*12)
      c.stroke()
    }
    c.restore()
    c.save()
    c.translate(37,79)
    c.rotate(-.082)
    c.strokeStyle='#922d1c'
    c.strokeRect(0,-41,214,56)
    c.fillStyle='#922d1c'
    c.font='bold 34px monospace'
    c.fillText('RENT DUE',23,0)
    c.restore()
  },.13)
  const stack=b.local(...letters,.15)
  stack.pool(.018,-.071,.011,.68,.438)
  stack.box(m.paper,0,-.058,0,.41,.026,.23,.006)
  for(let i=0;i<8;i++){
    const item=stack.local(.014*sin(i*6.4),-.044+i*.006,0,i===7?0:.13*sin(i*3.83))
    item.box(i===3||i===6?m.canvas:m.paper,0,0,0,.419,.005,.24,.002)
  }
  stack.paper(envelope,0,.0015,0,.416,.236)
  for(const x of [-.162,-.156])stack.box(m.ink,x,.005,0,.004,.004,.248,.001)
  stack.tube(m.ink,[[-.16,.01,.08],[-.127,.02,.062],[-.112,.01,.087],[-.145,.013,.097],[-.164,.011,.08],[-.197,.01,.054]],.003)
}

function secrets(b){
  const m=b.m
  const book=b.local(-.336,.118,.219,-.099)
  book.pool(.013,-.014,.009,.63,.329)
  book.box(m.sea,0,0,0,.391,.026,.196,.009)
  book.box(m.paper,0,0,.016,.376,.017,.174,.004)
  book.box(m.ink,-.116,.013,.009,.017,.006,.196,.002)
  const lead=b.local(...pencil,-.175)
  lead.pool(0,-.015,0,.547,.077)
  lead.box(m.oxide,-.014,0,0,.328,.028,.037,.009)
  lead.line(m.paper,[.147,0,0],[.192,0,0],.016,.005,7)
  lead.line(m.black,[.191,0,0],[.204,0,0],.005,.0009,7)
  lead.box(m.brass,-.156,0,0,.027,.029,.038,.006)
  for(let i=0;i<3;i++)lead.box(m.brass,.016+i*.009,.014,0,.003,.0015,.018)
  // The postwoman's ward key has a pierced bow, file marks and a split
  // leather fob. It has worn a dark mark into the lining.
  const k=b.local(...key,.215)
  k.pool(.006,-.02,.009,.49,.163)
  k.hoop(m.brass,-.112,0,0,.057,.012,half)
  k.hoop(m.brass,-.112,0,0,.041,.005,half)
  k.line(m.brass,[-.077,0,0],[.159,0,0],.013,.01,14)
  for(const x of [-.053,-.04,.075,.088])k.line(m.brass,[x,0,0],[x+.008,0,0],.018,.018,16)
  for(let i=0;i<4;i++)k.box(m.brass,.104+i*.015,0,.012+i%2*.007,.016,.014,.045+i%2*.016,.002)
  k.hoop(m.ink,-.173,.002,-.035,.029,.006,half,.13)
  const tag=k.print('Night bag key',144,96,(c,w,h)=>{
    c.fillStyle='#ad7940'
    c.fillRect(0,0,w,h)
    c.strokeStyle='#4e3221'
    c.lineWidth=4
    c.strokeRect(6,6,w-12,h-12)
    c.fillStyle='#352414'
    c.font='bold 69px Georgia,serif'
    c.fillText('14',33,72)
  },.11)
  const fob=k.local(-.139,-.006,-.1,-.32)
  fob.box(m.leather,0,0,0,.104,.014,.069,.006)
  fob.paper(tag,0,.0075,0,.098,.065)
}

export function mailbag(kit){
  const b=kit.local(...origin,-half), m=b.m
  b.pool(0,.001,0,1.83,1.14)
  b.box(m.leather,0,.053,0,1.272,.103,.789,.047)
  b.box(m.canvas,0,.1,0,1.195,.011,.715,.005)
  // Rolled leather gussets and an open flap, puckered at the corners.
  for(const side of [-1,1]){
    for(const end of [-1,1]){
      const corner=b.local(side*.602,.13,end*.363)
      corner.oval(m.leather,0,0,0,.061,.084,.056)
      corner.oval(m.brass,side*.021,.013,end*.051,.014,.013,.006)
    }
    const lip=[]
    for(let i=0;i<=16;i++){
      const u=i/16
      const x=.615*(u*2-1),y=.15+.014*cos(10*u)+.021*Math.abs(2*u-1)
      lip.push([x,y,side*(.366+.009*sin(u*11))])
    }
    b.tube(m.leather,lip,.039,34)
    b.tube(m.wood,lip.map(([x,y,z])=>[x,y+.033,z+.014]),.006,34)
    b.tube(m.leather,[[side*.604,.148,-.35],[side*.606,.171,-.15],[side*.62,.144,.13],[side*.607,.183,.356]],.037)
    const buckle=b.local(side*.437,.126,.384)
    buckle.box(m.leather,0,-.018,0,.107,.163,.051,.024)
    buckle.box(m.brass,0,0,.028,.105,.07,.013,.006)
    buckle.box(m.ink,0,.004,.035,.069,.046,.008,.003)
    buckle.box(m.brass,0,.01,.042,.012,.045,.012,.003)
    for(const x of [-.035,.035])buckle.oval(m.brass,x,.055,.015,.01,.011,.009)
    for(let j=0;j<29;j++){
      const t=j/28
      b.box(m.rope,-.566+t*1.13,.162+.014*cos(10*t)+.021*Math.abs(2*t-1),side*.404,.019,.003,.003)
    }
  }
  const flap=b.local(0,.262,-.441,0,1.15)
  flap.box(m.leather,0,0,0,1.21,.041,.32,.02)
  flap.box(m.canvas,0,.022,0,1.108,.012,.267,.006)
  for(const side of [-1,1])flap.box(m.wood,side*.435,.028,0,.078,.014,.313,.007)
  b.tube(m.leather,[[-.275,.064,.387],[-.233,.048,.452],[0,.055,.492],[.233,.042,.469],[.27,.069,.387]],.024)
  b.pool(lamp[0],.106,lamp[2],.358,.352)
  // Feather the shadow where the lining rolls into the leather beading.
  for(const side of [-1,1]){
    b.pool(side*.565,.106,0,.151,1.066)
    b.pool(0,.106,side*.33,1.587,.123)
  }
  notices(b)
  secrets(b)
}
