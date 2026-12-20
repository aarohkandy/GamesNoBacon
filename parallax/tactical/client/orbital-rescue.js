const chalk=0xfaf4db, champagne=0xf1c366, yellow=0xf99d23, teal=0x35979d, red=0xe9481e
const gunmetal=0x242e36, coal=0x0f1a21, chromium=0x9eacb3, amber=0xff782a, cyan=0xaaefff
const turn=Math.PI*2

// These occupy the final three spare strips in the pressure deck atlas.
export function rescueStencils(tile,ctx,box,label){
  tile('prints',()=>{
    function print(x,y,s,a){
      ctx.save()
      ctx.translate(x,y)
      ctx.rotate(a)
      ctx.scale(s,s)
      ctx.fillStyle='rgba(227,239,244,.73)'
      for(const [u,v,w,h,t] of [[0,14,48,26,-.08],[68,1,12,23,.56],[-43,-17,11,17,-.21],
        [-14,-26,12,27,-.068],[16,-29,11,27,.073],[43,-22,11,23,.13]]){
        ctx.beginPath();ctx.ellipse(u,v,w,h,t,0,turn);ctx.fill()
      }
      ctx.globalCompositeOperation='destination-out'
      for(let i=0;i<416;i++){
        const u=71*Math.cos(i*71),v=46*Math.sin(i*1.63)
        box(u,v,.54+(i%13)*.355,.33+(i%9)*.245,'#000')
      }
      ctx.restore()
    }
    print(312,43,.78,-.04)
    print(202,98,.51,.047)
  })
  tile('manifest',()=>{
    box(0,0,512,128,'#f2ead4')
    box(0,0,512,27,'#203542')
    label('PORT    /    09      FLIGHT CLEARANCE',11,14,20,'#faf1de',428,'left')
    label('01',487,14,20,'#ffc680',39)
    for(const i of [0,1]){
      const y=37+i*43
      box(13,y+35,479,1.6,'#82908e')
      label(i?'RESERVE':'PILOT',13,y+19,18,'#545e5a',90,'left')
      for(let j=0;j<15;j++)box(420+j*4.2,y+6,j%2===0?2:3,22,'#203b37')
      ctx.save()
      ctx.strokeStyle='#164470';ctx.lineWidth=2
      ctx.translate(129-i*7,y+6+i)
      ctx.beginPath()
      ctx.moveTo(1,27)
      for(let j=0;j<144;j++){
        const a=j*.313
        ctx.lineTo(j*1.3+15*Math.cos(a+i*.19),11+10*Math.sin(a)+5*Math.cos(a*1.92))
      }
      ctx.lineTo(106,22);ctx.lineTo(26,27);ctx.stroke()
      ctx.restore()
    }
  })
  tile('starMap',()=>{
    const points=[[92,74],[157,89],[220,63],[258,21],[286,94],[345,94],[409,57]]
    ctx.strokeStyle='#7dadbb';ctx.lineWidth=3.4;ctx.lineJoin='round'
    ctx.beginPath()
    for(const [x,y] of points)ctx.lineTo(x,y)
    ctx.lineTo(258,21);ctx.stroke()
    ctx.strokeStyle='#f8cc67';ctx.lineWidth=4.85
    for(const [x,y] of points){
      ctx.beginPath()
      for(let i=0;i<6;i++){
        const a=i*turn*2/5
        ctx.lineTo(x+13*Math.sin(a),y-16*Math.cos(a))
      }
      ctx.stroke()
    }
  })
}

function oxygen(f,low,u,tone){
  const y=.515,v=.232
  f.plate(u,y,.089,.869,.88,.067,.067,gunmetal)
  f.plate(u,y,.154,.781,.702,.026,.073,coal)
  f.beam([u,y,v-.063],[u,y,v+.129],.079,chromium,'trim',10,true)
  f.beam([u,y,v+.121],[u,y,v+.139],.054,gunmetal,'trim',10,true)
  f.decal('medic',u,y+.35,.202,.521,.112)
  const turns=3.27,n=low?39:75
  for(let i=0;i<n;i++){
    function point(t){
      const a=turn*turns*t,r=.213+.083*t
      return [u+Math.cos(a)*r,y+Math.sin(a)*r*.89,v+.103*t]
    }
    f.beam(point(i/n),point((i+1.043)/n),.029,i%14===0?gunmetal:tone,'hull',low?5:7)
  }
  // Brass compression coupling and short flexible tail.
  const end=[u+.34,.093,.49]
  const points=[[u-.038,.771,.334],[u+.194,.728,.362],[u+.309,.647,.39],
    [u+.343,.542,.409],[u+.358,.23,.434],end]
  for(let i=1;i<points.length;i++)f.beam(points[i-1],points[i],.028,tone,'hull')
  f.beam(end,[u+.251,.072,.605],.031,coal,'trim',8,true)
  f.beam([u+.274,.081,.574],[u+.176,.044,.705],.044,champagne,'trim',8,true)
  f.beam([u+.247,.067,.608],[u+.212,.055,.652],.052,gunmetal,'trim',8,true)
  f.glow(u+.354,y+.365,.171,.035,.027,tone===yellow?amber:cyan,3)
}

function reserves(f,low){
  for(let i=0;i<4;i++){
    const u=i*.478-.717,y=.83,v=i%2?.061:-.062
    const side=low?8:14
    f.beam([u,y,v],[u,y+.072,v],.191,gunmetal,'trim',side,true)
    f.beam([u,y+.07,v],[u,y+.811,v],.172,i===3?yellow:teal,'hull',side,true)
    f.beam([u,y+.81,v],[u,y+.86,v],.135,chromium,'trim',side,true)
    f.beam([u,y+.86,v],[u,y+.924,v],.108,gunmetal,'trim',side,true)
    f.beam([u,y+.92,v],[u,y+1.04,v],.048,champagne,'trim',side)
    f.beam([u,y+1.036,v],[u,y+1.061,v],.089,red,'hull',side,true)
    for(const h of [.18,.603,.68])f.beam([u,y+h,v],[u,y+h+.046,v],.178,
      h===.603?chalk:gunmetal,'hull',side,true)
    f.decal('medic',u,y+.418,v+.177,.244,.095,0xffffff,1.93)
    f.beam([u,y+.954,v],[u,y+.954,v+.093],.047,gunmetal,'trim',low?6:10,true)
    f.glow(u,y+.954,v+.102,.042,.017,red)
  }
  f.box(0,1.066,.284,2.14,.084,.057,gunmetal,'trim',true)
  for(const s of [-1,1])f.box(s*1.01,.951,.284,.064,.241,.066,chromium,'trim',true)
}

function viewport(f){
  const w=1.765
  f.box(0,4.416,0,w,.756,.042,0xffffff,'crystal',true)
  for(const s of [-1,1]){
    f.box(s*.871,4.438,0,.04,.807,.085,gunmetal,'trim',true)
    f.box(0,4.436+s*.374,0,w,.034,.061,chromium,'trim',true)
  }
  f.decal('prints',.054,4.48,.026,1.207,.438,0xbacdd2,1.08)
  f.decal('warning',-.552,4.156,.025,.473,.091)
}

function departure(f){
  f.plate(0,.918,.122,.791,.712,.073,.065,gunmetal)
  f.plate(0,.912,.191,.715,.653,.02,.071,chromium)
  f.plate(0,.916,.214,.646,.608,.019,.033,coal)
  f.decal('manifest',0,.943,.239,.512,.42,0xffffff,1.91)
  f.box(0,1.153,.255,.239,.047,.047,chromium,'trim',true)
  for(const s of [-1,1])f.box(s*.102,1.144,.274,.025,.076,.027,gunmetal,'trim',true)
  f.box(.277,.939,.245,.015,.262,.016,yellow,'trim',true)
  f.glow(0,.687,.239,.183,.012,cyan)
}

// Thin safety stitching bends around the hanging blanket's compression folds.
// The alternating rows form strips of retroreflective tape in the searchlight.
function blanket(f,low) {
  const n=low?14:32,rows=[0,.049,.163,.47,.82,.887,.92,.967,1,1.09,1.23,1.258,1.5,1.55]
  f.beam([-.703,2.141,.234],[.703,2.141,.234],.041,chromium,'trim',9,true)
  for(const s of [-1,1]){
    f.box(s*.661,2.156,.13,.073,.122,.235,gunmetal,'hull',true)
    f.box(s*.54,2.147,.278,.057,.16,.039,yellow,'trim',true)
  }
  function point(t,r){
    const t2=t*turn
    const x=(t-.5)*(1.17+.073*r)+.031*r*Math.sin(t2*3-.182)
    const crease=Math.sin(5*t2+.25*r)*.042+Math.cos(7*t2-.29*r)*.029+Math.sin(11*t2)*.014
    const y=2.204-r*(1-.047*Math.cos(t2*1.7))-.037*Math.sin(Math.PI*t)
    return [x,y,.294+crease*(.16+Math.min(1,r))+.048*Math.min(1,3*r)*Math.sin(t2*.72+r)]
  }
  for(let i=0;i<n;i++)for(let j=1;j<rows.length;j++){
    const t=i/n,s=(i+1)/n,high=rows[j-1],bottom=rows[j]
    const stripe=j===7||j===11,rail=i===0||i===n-1
    const color=rail||j===13?0x760e0c:stripe?0xffd695:j===8?0xff7022:0xea270d
    const vertices=[point(t,bottom),point(s,bottom),point(s,high),point(t,high)]
    f.surface(vertices,color,stripe?'trim':'hull',1.48)
    f.surface(vertices.reverse(),rail?gunmetal:0xb6270b,'hull',1.17)
  }
}

function cradle(f){
  f.box(0,1.202,0,1.163,.114,.63,gunmetal,'hull',true)
  f.box(0,1.267,0,1.054,.074,.55,0xe9c796,'hull',true)
  for(const s of [-1,1]){
    f.box(s*.53,1.366,0,.074,.327,.677,chromium,'trim',true)
    f.box(s*.53,1.403,.358,.098,.17,.052,yellow,'hull',true)
    f.box(0,1.319,s*.281,1.08,.13,.073,teal,'hull',true)
    for(let i=0;i<8;i++){
      const a=i*Math.PI/8,b=(i+1)*Math.PI/8
      const rim=t=>[s*.471,1.348+.292*Math.sin(t),.311*Math.cos(t)]
      f.beam(rim(a),rim(b),.024,gunmetal,'trim')
      const p=t=>[-.46,1.348+.291*Math.sin(t),.309*Math.cos(t)]
      const q=t=>[.46,1.348+.291*Math.sin(t),.309*Math.cos(t)]
      if(s>0)f.surface([p(a),q(a),q(b),p(b)],chalk,'crystal')
    }
  }
  f.box(.166,1.364,0,.422,.174,.293,0x9ea9a5,'hull',true)
  f.decal('thermal',0,1.295,.325,.483,.116)
}

function datalink(f){
  f.plate(0,1.49,.151,.688,1.057,.056,.067,chromium)
  f.plate(0,1.49,.195,.623,.96,.034,.071,gunmetal)
  f.decal('pulse0',0,1.787,.236,.522,.152)
  f.decal('pulse1',0,1.603,.236,.522,.152)
  f.plate(0,1.384,.233,.544,.19,.026,.023,coal)
  for(let j=0;j<3;j++){
    const u=[-.196,-.089,.182][j]
    f.beam([u,1.389,.26],[u,1.389,.295],.041,j===2?yellow:teal,'hull',8,true)
    f.glow(u,1.393,.297,.037,.017,j===2?amber:cyan,.36)
  }
  f.decal('chart1',0,1.169,.233,.479,.115)
}

export function rescueTrail(dock) {
  const {locate,frame,low}=dock
  locate(5.18,24.75)
  const desk=frame(5.18,24.75)
  desk.plate(0,.474,.133,1.03,.749,.056,.078,gunmetal)
  desk.plate(0,.474,.189,.894,.642,.017,.057,coal)
  desk.decal('flight',0,.683,.211,.724,.141)
  desk.decal('pulse0',0,.494,.211,.724,.168)
  desk.decal('pulse1',0,.306,.211,.724,.168)
  locate(5.74,36)
  const berth=frame(5.74,36,0,-1)
  oxygen(berth,low,-.474,yellow)
  oxygen(berth,low,.474,teal)
  locate(-35,20.4)
  reserves(frame(-35.02,20.435,1,0),low)
  locate(-35,10)
  viewport(frame(-35.856,10.22,1,0))
  locate(-25,-8)
  cradle(frame(-24.86,-8.62,0,-1))
  locate(4,-36)
  departure(frame(4.82,-36))
  locate(25,-26)
  datalink(frame(25.42,-25.65,0,-1))
  locate(23,-13)
  frame(23.213,-13.55).decal('starMap',0,1.513,.174,.963,.311,0xffffff,2.04)
  locate(1.5,7)
  blanket(frame(1.5,7,1,0),low)
}

// Vale's call and the answer follow the rhythm of the Datalink recording.
export function rescueSignal(scene,dock) {
  const buttons=[-.196,-.089,.182].map((u,i)=>{
    const node=dock.mechanism(scene,'Datalink lamp '+(i+1),f=>{
      const color=i===2?amber:cyan
      f.glow(0,0,0,.052,.031,color,2.8)
      f.halo(0,0,.018,.165,color,.68)
    })
    node.position.set(25.42-u,1.393,-25.95)
    node.rotation.y=Math.PI
    return node
  })
  return time=>{
    const t=time%4.7
    buttons[0].visible=t<.25
    buttons[1].visible=t>.47&&t<.72
    buttons[2].visible=t>2.08&&t<2.55
  }
}
