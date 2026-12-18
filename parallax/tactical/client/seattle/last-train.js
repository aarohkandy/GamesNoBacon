import * as T from 'three'

const navy=0x17222a,steel=0x667177,brass=0xce985d,salt=0xe2d5bb,iron=0x262a2c,wood=0xb97946
const red=0x93271f,teal=0x145049,phone=0xd2a970,ivory=0xffdfaf
const violet=0x914160,leather=0x632f22,marina=0x45677a
const glow=new T.Color(0xff9522).multiplyScalar(2.7)
const uv=[0,0,1,0,1,1,0,1]

function permit(f,u,y,v,loc,angle=0){
  const c=Math.cos(angle),s=Math.sin(angle)
  const p=(x,z)=>f.p(u+x*c-z*s,y,v+z*c+x*s)
  f.quad('enamel',ivory,p(-.114,.047),p(.114,.047),p(.114,-.047),p(-.114,-.047),loc.ticket)
}

function machine(kit,loc,low){
  const f=kit.frame(-6.461,6.69,0,-1)
  f.box(0,1.396,.073,2.326,2.732,.142,navy)
  f.box(0,2.873,.114,2.373,.332,.227,steel)
  f.face(0,2.893,.231,2.284,.274,0xffffff,'enamel',loc.gate)
  f.face(0,2.731,.235,2.27,.036,glow,'led')
  f.face(0,2.68,.247,3.42,1.11,ivory,'haze',uv)
  for(let j=0;j<3;j++){
    const u=(j-1)*.753
    f.box(u,.581,.119,.711,1.152,.163,j===2?teal:steel)
    f.box(u,1.686,.144,.708,1.06,.104,steel)
    f.face(u,1.812,.201,.571,.438,iron)
    f.face(u,1.814,.209,.511,.34,0x122d3f,'led')
    f.face(u,1.902,.212,.467,.097,j===2?0xffc782:0xebeff4,'enamel',j===2?loc.closed:loc.gate)
    f.face(u,1.31,.211,.387,.14,iron)
    f.box(u,1.322,.231,.423,.029,.081,navy)
    f.face(u,1.35,.269,.354,.016,j===2?red:0x50ddab,'led')
    for(let i=0;i<3;i++){
      f.face(u-.138,1.71+i*.041,.211,.124+i*.069,.013,0x66c4c4,'led')
      f.face(u+.181,1.71+i*.041,.211,.064,.014,salt,'led')
    }
    f.box(u,.427,.222,.612,.449,.056,iron)
    for(let i=0;i<5;i++)f.face(u,.298+.064*i,.256,.588,.033,steel)
    f.box(u,.124,.197,.726,.192,.148,navy)
    f.box(u,1.077,.215,.707,.052,.169,iron)
    if(j===1){
      f.face(u,1.276,.275,.247,.088,salt,'enamel',loc.ticket)
      permit(f,u+.013,1.106,.251,loc,-.17)
    }
    if(!low){
      for(let i=0;i<12;i++)f.face(u-.231+i%3*.057,1.471+Math.floor(i/3)*.043,.214,.046,.032,ivory,'trim')
    }
    f.face(u,.849,.21,.33,.116,ivory,'poster',loc.ticket)
  }
  f.face(-.38,2.441,.15,1.384,.316,ivory,'enamel',loc.closed)
  f.face(.77,2.431,.15,.415,.419,salt,'poster',loc.stop)
}

function radiator(kit,loc){
  const f=kit.frame(-24.175,-8.43,0,-1)
  f.box(0,1.167,-.467,1.547,.188,.781,navy)
  for(const s of [-1,1]){
    const u=.368*s
    f.box(u,1.274,-.51,.678,.126,.653,leather,'planks')
    f.box(u,1.331,-.512,.625,.053,.589,0x82422c,'planks')
    for(let i=0;i<7;i++){
      f.box(u+(i-3)*.077,1.353,-.509,.016,.016,.552,leather)
      f.face(u+(i-3)*.081,1.177,-.069,.047,.081,s<0?glow:steel,s<0?'led':'trim')
    }
    f.box(.731*s,1.358,-.5,.077,.412,.598,iron)
    f.box(.731*s,1.598,-.496,.113,.087,.646,wood,'planks')
    f.face(.731*s,1.479,-.193,.044,.037,s<0?glow:salt,'led')
  }
  f.face(-.368,1.177,-.033,.933,.412,0xff6327,'haze',uv)
  permit(f,-.308,1.367,-.542,loc,.78)
}

function lostDesk(kit,loc,low){
  const f=kit.frame(5.633,-24.05,0,-1)
  f.box(0,1.243,-.337,3.188,.088,.961,wood,'planks')
  f.box(0,1.219,.125,3.207,.063,.07,brass,'trim')
  f.box(.938,1.467,-.611,.964,.343,.353,marina)
  f.face(.938,1.474,-.43,.861,.222,0xdab669,'enamel',loc.ticket)
  for(let j=0;j<5;j++){
    f.box(.917+(j-2)*.174,1.652,-.58,.163,.189+Math.sin(j)*.093,.226,j%2?salt:paper(j))
  }
  for(let j=0;j<3;j++)permit(f,.676+j*.263,1.291,-.046-j*.092,loc,-.22+j*.31)
  // A rotary phone and coiled lead hanging over the edge of the desk.
  f.box(-.421,1.387,-.327,.472,.205,.43,phone,'trim')
  f.box(-.421,1.498,-.336,.417,.047,.373,phone,'trim')
  f.pipe(-.421,1.521,-.281,.157,.026,iron,'trim',16)
  f.pipe(-.421,1.538,-.281,.083,.011,salt,'trim',13)
  if(!low)for(let j=0;j<10;j++){
    const a=j*.587
    f.pipe(-.421+.116*Math.sin(a),1.543,-.281+.116*Math.cos(a),.016,.012,brass,'trim',5)
  }
  f.box(-.444,1.567,-.492,.465,.081,.086,navy)
  for(const s of [-1,1]) {
    const u=-.44+.251*s
    f.box(u,1.544,-.492,.115,.123,.137,iron)
    f.pipe(u,1.485,-.484,.076,.063,navy,'trim',9)
  }
  const steps=low?14:38
  let x=-.678,y=1.444
  for(let i=1;i<=steps;i++){
    const t=i/steps
    const a=-.683-.42*t+.011*Math.sin(t*91),b=1.392-.63*4*t*(1-t)+.017*Math.cos(t*91)
    f.beam(x,y,a,b,.209,.014,.014,iron,'trim')
    x=a;y=b
  }
  f.box(-.679,1.448,-.122,.016,.02,.666,iron)
  f.box(-1.102,1.398,-.037,.016,.02,.491,iron)
  f.box(-1.118,1.376,-.184,.259,.174,.329,steel)
  f.face(-1.118,1.378,-.014,.15,.04,glow,'led')
  for(const s of [-1,1])f.box(.113+s*1.313,1.876,-.782,.051,1.186,.047,brass)
  f.box(.113,2.261,-.761,2.751,.453,.086,iron)
  f.face(.113,2.266,-.711,2.649,.384,0xffd7ab,'enamel',loc.lost)
}

function paper(n){return [0xc78a58,0x824129,0x705448,0xe1b787,0xd19873][n]}

function cleaner(kit,loc){
  const f=kit.frame(22.722,-7.967,0,-1)
  f.pipe(.192,1.238,-.373,.175,.39,marina,'trim',12)
  f.pipe(.192,1.432,-.373,.188,.031,steel,'trim',12)
  f.pipe(.192,1.451,-.373,.163,.016,navy,'trim',12)
  f.beam(.13,1.45,.349,2.218,-.36,.036,.036,wood,'planks')
  f.beam(.347,2.218,.377,2.356,-.36,.041,.046,marina)
  for(let j=0;j<6;j++){
    const x=.092+j*.052
    f.beam(x,1.464,x+.034*Math.cos(j),1.283,-.211,.043,.044,j%2?salt:0xb5b2a4,'trim')
  }
  f.pipe(-.143,1.198,-.433,.069,.281,teal,'trim',9)
  f.pipe(-.143,1.37,-.433,.029,.095,ivory,'trim',8)
  f.box(-.127,1.441,-.433,.136,.061,.052,violet)
  f.face(-.131,1.189,-.36,.089,.143,salt,'poster',loc.catch)
  f.box(-.336,1.089,-.209,.159,.071,.292,navy)
  f.box(-.319,1.123,-.209,.127,.047,.236,marina)
  f.face(-.336,1.085,-.061,.086,.027,0x55ebd6,'led')
  permit(f,.061,1.061,-.134,loc,.184)
}

export function lastTrain(kit,loc,low){
  const f=kit.frame(-4.84,8.343)
  f.box(0,5.389,0,.411,.174,.017,ivory,'trim')
  f.face(0,5.391,.016,.412,.171,0xffffff,'enamel',loc.ticket)
  f.beam(-.19,5.467,-.154,5.417,.025,.027,.032,red,'trim')
  machine(kit,loc,low)
  radiator(kit,loc)
  lostDesk(kit,loc,low)
  cleaner(kit,loc)
}
