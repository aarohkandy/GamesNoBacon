import * as T from 'three'
import { table, workLamp } from './quince-bridge.js'

const {PI,sin,cos}=Math
const half=PI/2

function bench(b){
  const m=b.m
  table(b.local(1.72,0,2.53,-half),2.04)
  const post=b.local(2.194,0,1.634)
  post.post(m.black,0,1.706,0,.032,1.641)
  post.post(m.brass,0,.937,0,.062,.077)
  post.tube(m.black,[[0,2.428,0],[0,2.562,0],[-.095,2.644,0],[-.678,2.644,.16],[-.762,2.536,.18],[-.762,2.422,.18]],.031)
  workLamp(b,1.432,2.288,1.814)
  const tag=b.local(1.65,.905,1.705,-1.78)
  const hand=b.print('Oda Venn / return slip',640,345,(c,w,h)=>{
    c.fillStyle='#c6ad79'
    c.fillRect(0,0,w,h)
    c.strokeStyle='#756246'
    c.lineWidth=3
    c.strokeRect(13,13,w-26,h-26)
    c.fillStyle='#472d1b'
    c.font='italic 82px Georgia, serif'
    c.fillText('Oda Venn',127,194)
    c.font='bold 26px monospace'
    c.fillText('1 AFTERLIGHT',129,74)
    c.fillText('RETURN POSTAGE',128,287)
    c.save()
    c.translate(480,277)
    c.rotate(-.21)
    c.strokeStyle='#8a301c'
    c.fillStyle='#8a301c'
    c.strokeRect(-101,-44,216,61)
    c.font='bold 34px monospace'
    c.fillText('RETURNED',-77,0)
    c.restore()
  },.13)
  tag.box(m.paper,0,0,0,.43,.009,.231,.004)
  tag.paper(hand,0,.005,0,.428,.229)
  tag.hoop(m.brass,-.175,.007,0,.013,.004,half)
  tag.tube(m.rope,[[-.175,.009,0],[-.192,.052,.018],[-.224,.04,.044],[-.238,.011,.088],[-.27,-.089,.111]],.004)
}

function rail(b,length,count){
  const m=b.m
  b.box(m.sea,0,.115,0,.097,.249,length,.024)
  b.box(m.oxide,0,.241,0,.112,.039,length)
  b.box(m.wood,0,1.026,0,.103,.072,length,.027)
  b.line(m.black,[0,.575,-length*.5],[0,.575,length*.5],.022)
  for(let i=0;i<=count;i++){
    const z=length*(i/count-.5)
    b.post(m.ivory,0,.591,z,.034,.848)
    b.post(m.brass,0,.263,z,.052,.064)
    b.post(m.brass,0,.965,z,.045,.051)
  }
}

export function deck(b){
  const m=b.m
  b.box(m.sea,0,-.778,1.353,4.85,1.482,12.8,.172)
  const deck=new T.BoxGeometry(4.94,.12,12.84)
  const uv=deck.getAttribute('uv')
  for(let i=0;i<uv.count;i++)uv.setXY(i,uv.getX(i)*3.1,uv.getY(i)*3.5)
  b.add(m.deck,deck,0,-.06,1.34)
  // The deck scan already contains the seams and nail heads. A second
  // set of fine lines on top breaks up at grazing angles.
  anchoredBoat(b.local(1.55,-1.28,56,.19),false)
  anchoredBoat(b.local(-17.5,-1.28,78,-.84),true)
  for(const side of [-1,1]){
    rail(b.local(2.405*side,0,3.341),8.669,7)
    // Join the foredeck guard rails to the taller return around the saloon.
    b.line(m.ivory,[side*2.422,.171,-1.45],[side*2.422,.699,-1.45],.032)
    b.line(m.wood,[side*2.422,.661,-1.45],[side*2.405,1.027,-.982],.039)
    b.line(m.black,[side*2.422,.192,-1.45],[side*2.405,.575,-.982],.022)
    b.box(m.sea,side*2.405,.119,-1.222,.092,.243,.506,.02)
    // Cradles for the orchard double as benches once the tubs come off.
    const seat=b.local(side*1.926,0,5.77)
    seat.pool(0,0,0,1.317,4.78)
    for(let i=-2;i<=2;i++)seat.box(m.oak,i*.166,.315,0,.16,.06,3.163,.014)
    for(const z of [-1.423,0,1.423]){
      seat.box(m.sea,0,.148,z,.733,.295,.096,.019)
      seat.pool(0,.001,z,1.116,.359)
    }
    for(const x of [-.4,.4])seat.box(m.brass,x,.309,0,.023,.062,3.189,.009)
    b.box(m.wood,2.438*side,-.24,1.366,.117,.167,12.781,.03)
    b.box(m.oxide,2.413*side,-.822,1.366,.056,.136,12.684)
    for(const z of [.11,3.77,6.01]){
      const f=b.local(side*2.542,0,z)
      f.tube(m.rope,[[-side*.138,1.009,.01],[0,.702,0],[0,.122,0]],.014)
      f.oval(m.ivory,0,-.27,0,.165,.455,.165)
      for(const y of [-.612,.075])f.post(m.sea,0,y,0,.106,.079)
    }
  }
  rail(b.local(0,0,7.681,half),4.815,4)
  bench(b)
  // The line at the port-side rail is still wet from coming alongside.
  const mooring=b.local(-2.332,0,.53)
  mooring.post(m.black,0,.322,0,.081,.328)
  mooring.post(m.brass,0,.489,0,.117,.054)
  for(let i=0;i<5;i++)mooring.hoop(m.rope,0,.272+.043*i,0,.107,.022,half)
  mooring.tube(m.rope,[[.11,.422,0],[.138,.743,-.165],[.032,1.109,-.294],[-.162,.866,-.331],[-.28,-.451,-.344]],.021)
}

// Two low working boats shelter off the stern. Only a few cabin windows
// are lit. The taut bow lines lead the eye down to the mooring barrels.
function anchoredBoat(b,far){
  const m=b.m, paint=far?m.oxide:m.sea
  const profile=new T.Shape()
  profile.moveTo(-6.1,1.04)
  profile.lineTo(-5.19,-.51)
  profile.lineTo(5.01,-.51)
  profile.lineTo(6.31,1.12)
  profile.lineTo(3.56,.858)
  profile.lineTo(-4.24,.858)
  profile.closePath()
  b.add(m.black,new T.ExtrudeGeometry(profile,{depth:2.43,bevelEnabled:false}),0,0,-1.215)
  b.box(paint,0,.821,0,11.93,.162,2.49)
  b.box(paint,-.47,1.536,0,8.777,1.344,2.129)
  b.box(m.black,-.47,2.233,0,9.035,.166,2.294)
  b.box(m.ivory,-.47,2.151,0,8.963,.072,2.257)
  for(const side of [-1,1]){
    for(let i=0;i<6;i++){
      const x=-3.832+i*1.351
      b.box(m.black,x,1.64,side*1.072,1.084,.748,.052)
      if(i===1||i===2||(!far&&i===5)){
        for(const offset of [-.236,.236]){
          b.box(i===5?m.hot:m.shade,x+offset,1.64,side*1.106,.419,.589,.022)
        }
      }
    }
    b.box(m.black,side*5.484,1.137,0,.113,.327,1.24)
    b.box(m.wood,side*5.484,1.34,0,.157,.091,1.31)
  }
  b.post(m.black,-3.82,2.814,0,.151,1.106)
  b.post(m.black,-3.82,3.387,0,.216,.104)
  b.post(m.wood,3.359,3.462,0,.062,2.721,.042,7)
  b.post(m.hot,3.359,4.931,0,.096,.183,.096,6)
  b.line(m.black,[3.359,4.69,0],[5.467,1.36,0],.023)
  b.line(m.black,[-4.822,2.314,0],[3.359,4.69,0],.021)
  b.line(m.rope,[5.5,1.273,-.568],[8.37,.209,-1.302],.026)
  b.post(m.oxide,8.37,.172,-1.302,.403,.529,.198,8)
  b.post(m.ivory,8.37,.463,-1.302,.172,.126,.186,8)
}

function sapling(b,seed,fruit){
  const m=b.m
  b.pool(0,0,0,.99,1.025)
  b.post(m.oak,0,.302,0,.262,.59,.344,14)
  b.post(m.rubber,0,.592,0,.325,.021,.325,14)
  for(const y of [.09,.491,.569])b.post(y===.569?m.brass:m.black,0,y,0,.271+.142*y,.036,.276+.142*y,14)
  for(let i=0;i<14;i++){
    const a=i*PI/7
    b.line(m.wood,[.266*cos(a),.041,.266*sin(a)],[.339*cos(a),.58,.339*sin(a)],.006,.006,5)
  }
  const sway=sin(seed*3.81)*.135
  const crown=1.405+.17*cos(seed*3.42)
  const trunk=new T.CatmullRomCurve3([[0,.592,0],[.036,.83,.042],[sway,1.23,-.006],[sway*.6,crown,.041]].map(p=>new T.Vector3(...p)))
  b.add(m.bark,new T.TubeGeometry(trunk,11,.026,7))
  b.post(m.rope,-.081,1.025,-.061,.013,.947,.009,7)
  b.line(m.ink,[-.088,1.04,-.069],trunk.getPointAt(.47).toArray(),.014)
  const leaves=[], shades=[]
  const rand=()=>.5+.5*sin(++seed*73.14)
  // Rolled edges, pale ridges and a darker root on each leaf. Vary their
  // folds and tilt toward the wind so the silhouette holds up at arm's length.
  function shoot(start,bearing){
    const length=.092+rand()*.068
    const yaw=bearing+rand()-.5
    const axis=new T.Vector3(cos(yaw)+.32,rand()-.59,sin(yaw)).normalize()
    const across=new T.Vector3(-axis.z,rand()-.5,axis.x).normalize()
    const tone=new T.Color().setHSL(.148+.132*rand(),.34+.32*rand(),.148+.173*rand())
    const width=(.159+.118*rand())*length
    let row
    function point(p,shade){
      leaves.push(p.x,p.y,p.z)
      shades.push(tone.r*shade,tone.g*shade,tone.b*shade)
    }
    for(let i=0;i<=4;i++){
      const t=i*.25,curve=sin(t*PI)
      const center=start.clone().addScaledVector(axis,length*t)
      center.y+=length*(.127*curve-.21*t*t)
      const next=[center.clone().addScaledVector(across,-width*curve),center,center.clone().addScaledVector(across,width*curve)]
      center.y+=.009*curve
      if(row){
        for(let j=0;j<2;j++){
          const intensity=.46+.49*t
          if(i!==1){
            point(row[j],intensity+.17*j)
            point(row[j+1],intensity+.17*(1-j))
            point(next[j],intensity+.17*j)
          }
          if(i!==4){
            point(next[j],intensity+.17*j)
            point(next[j+1],intensity+.17*(1-j))
            point(row[j+1],intensity+.17*(1-j))
          }
        }
      }
      row=next
    }
  }
  const turn=seed*1.7
  for(let j=0;j<8;j++){
    const a=turn+2.4*j
    const origin=trunk.getPointAt(.33+.091*j)
    const elbow=origin.clone().add(new T.Vector3(.158*cos(a),.027,.19*sin(a)))
    const tip=elbow.clone().add(new T.Vector3(.177*cos(a),.133+rand()*.132,.16*sin(a)))
    b.line(m.bark,origin.toArray(),elbow.toArray(),.014,.009,6)
    b.line(m.bark,elbow.toArray(),tip.toArray(),.009,.004,5)
    for(let k=0;k<4;k++){
      const angle=a+(k%2===0?1:-1)*1.129
      const start=elbow.clone().lerp(tip,k/3)
      const end=start.clone().add(new T.Vector3(.134*cos(angle),.053+rand()*.1,.135*sin(angle)))
      b.line(m.bark,start.toArray(),end.toArray(),.005,.002,4)
      for(let i=0;i<4;i++)shoot(start.clone().lerp(end,.25+i*.25),angle+1.573*i)
    }
    if(fruit&&j===2){
      const [x,y,z]=tip.toArray()
      b.line(m.bark,[x,y,z],[x,y-.076,z],.005)
      b.oval(m.pear,x,y-.133,z,.066,.073,.063)
      b.oval(m.pear,x,y-.088,z,.047,.049,.048)
    }
  }
  const foliage=new T.BufferGeometry()
  foliage.setAttribute('position',new T.Float32BufferAttribute(leaves,3))
  foliage.setAttribute('color',new T.Float32BufferAttribute(shades,3))
  foliage.computeVertexNormals()
  b.add(m.leaf,foliage)
}

export function orchard(b,raft){
  const m=b.m
  if(raft){
    for(let i=-4;i<=4;i++)b.line(m.oak,[i*.18,-.096,-1.67],[i*.18,-.096,1.67],.096)
    for(const z of [-1.371,1.371])b.box(m.wood,0,-.229,z,1.67,.122,.184,.034)
    for(const side of [-1,1])b.line(m.rope,[side*.683,.042,-1.6],[side*1.78,1.98,-3.436],.021)
  }
  for(const side of [-1,1])for(let i=0;i<4;i++){
    const x=(raft?.376:1.926)*side,z=(raft?-1.2:4.57)+.8*i
    sapling(b.local(x,raft?0:.345,z,side*.718*i),i+side*8,i===0&&side<0)
  }
}

export function southQuay(b){
  const m=b.m
  const pier=b.local(5.687,0,2.38)
  pier.box(m.oak,0,-.552,0,3.886,.346,27.01,.066)
  pier.box(m.black,-1.773,-.862,0,.442,.331,27.1)
  for(let i=-36;i<=36;i++)pier.box(m.wood,0,-.362,i*.37,3.887,.043,.358,.006)
  for(const side of [-1,1])for(let i=-4;i<=4;i++){
    const post=pier.local(side*1.814,0,i*3.286+.291)
    post.post(m.oak,0,-.954,0,.169,3.143,.152,10)
    post.post(m.black,0,.527,0,.159,.104,.159,10)
    for(let j=0;j<3;j++)post.hoop(m.rope,0,.269+j*.049,0,.175,.026,half)
    if(side<0)post.hoop(m.rubber,-.174,-.317,.336,.319,.103,0,half)
  }
  for(const z of [-10.16,-3.76,4.37,10.431]){
    const lamp=pier.local(1.471,0,z)
    lamp.post(m.black,0,1.484,0,.089,3.716,.052)
    lamp.post(m.black,0,.048,0,.143,.91,.105)
    lamp.post(m.hot,0,3.553,0,.126,.429,.164)
    lamp.post(m.black,0,3.834,0,.229,.162,.077)
    for(const x of [-.101,.101])for(const dz of [-.101,.101])lamp.post(m.black,x,3.566,dz,.012,.462)
    const box=pier.local(.814,-.341,z+.963,.189)
    box.box(m.oak,0,.419,0,1.02,.84,.881,.018)
    for(const y of [.073,.764])box.box(m.wood,0,y,0,1.07,.112,.932)
    for(const side of [-1,1])box.box(m.wood,-.521,.428,side*.323,.057,.823,.094)
  }
  b.tube(m.rope,[[2.426,1.054,-.87],[3.03,.501,-.641],[3.866,.324,-.614]],.024)
  b.tube(m.rope,[[2.409,1.024,7.657],[3.017,.382,6.927],[3.854,.322,5.98]],.024)
}
