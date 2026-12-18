// A stopped all-weather transit shuttle occupies the full south service bay.
// The profile and wheel positions are normalized to the server's freight box.
export function courier(kit,b,loc,low) {
  const {x,z,w,h,d}=b
  const mid=kit.frame(x,z)
  const bronze=0xa65b24,amber=0xe19634,orange=0xff6836,white=0xc3dde4
  const rubber=0x09131b,base=0x15222b,light=0x8cdbed,rim=0x536978
  const u=w*.5,v=d*.5
  const cabin=[
    [-u,.49],[-u,1.19],[-u+.14,1.32],[-u+.52,h-.12],[-u+.79,h-.03],
    [u-.17,h-.03],[u-.019,h-.194],[u-.019,.545],[u-.119,.385],[-u+.075,.385],
  ]
  const pt=(i,s)=>mid.p(cabin[i][0],cabin[i][1],s*(v-(i>2&&i<6?.137:.08)))
  // The shell faces outward. Quads around the waist compress into the roof.
  for(let i=0;i<cabin.length;i++){
    const j=(i+1)%cabin.length
    const tint=([base,bronze,0x2a4a5b,rim,bronze,amber,bronze,base,rubber,rubber])[i]
    mid.quad('steel',tint,pt(i,-1),pt(i,1),pt(j,1),pt(j,-1))
  }
  mid.box(0,.42,0,w-.48,.384,d-.39,base)
  mid.box(.04,.863,0,w-.19,.783,d-.25,bronze)
  // A negative U tags vehicle glazing in the shared window batch. Keep the
  // dash inside the sill, behind the raked windscreen and rubber seals.
  const smoked=loc.w6.map((v,i)=>i%2?v:-v)
  const windshield=(x1,t1,x2,t2,thick,off,tint,surface='trim',uv=null)=>{
    const p=(x,t)=>mid.p(-u+.14+.38*t-off,1.32+(h-1.44)*t,x*(v-.08-.057*t))
    mid.quad(surface,tint,p(x1,t1),p(x2,t2),p(x2,t2+thick),p(x1,t1+thick),uv)
  }
  windshield(-1,0,1,0,1,.003,rubber)
  windshield(-.956,.067,.956,.067,.873,.009,0x8da5ba,'glass',smoked)
  windshield(-1,.94,1,.94,.026,.014,rim)
  windshield(-1,.018,1,.018,.038,.017,rim)
  for(const offset of [-.87,.01]){
    windshield(offset,.167,offset+.73,.109,.033,.023,rubber)
    windshield(offset+.34,.141,offset+.71,.031,.046,.024,rubber)
  }
  mid.box(.34,h-.047,0,w-.93,.093,d-.217,base)
  mid.box(.41,h-.031,0,w-.968,.064,d-.31,rim,'steel')
  mid.box(.783,h-.015,0,1.46,.033,d-.86,0x313f49)
  for(let i=-4;i<=4;i++)mid.box(.783+i*.135,h+.008,0,.064,.023,d-1,base)
  for(const sign of [-1,1]){
    const f=kit.frame(x,z+(v-.076)*sign,0,sign)
    const rx=t=>t*sign
    const face=(a,y,offset,width,height,tint,type='steel',uv=null)=>f.face(rx(a),y,offset,width,height,tint,type,uv)
    const box=(a,y,offset,width,height,depth,tint,type='steel')=>f.box(rx(a),y,offset,width,height,depth,tint,type)
    const bar=(a,y,c,y2,offset,width,depth,tint,type='steel')=>f.beam(rx(a),y,rx(c),y2,offset,width,depth,tint,type)
    const sides=(m,n,p,q,tint,material='steel')=>{
      const pts=[m,n,p,q].map(([a,y,o])=>f.p(rx(a),y,o))
      if(sign<0)pts.reverse()
      f.quad(material,tint,...pts)
    }
    sides([-u,.57,.01],[u-.019,.53,.01],[u-.019,1.27,.01],[-u,1.24,.01],bronze)
    sides([-u,1.23,.008],[u-.019,1.26,.008],[u-.17,h-.037,-.06],[-u+.56,h-.037,-.06],amber)
    sides([-u+.1,1.31,.018],[u-.08,1.33,.018],[u-.25,h-.12,-.018],[-u+.59,h-.12,-.018],base)
    sides([-u+.168,1.365,.03],[-.757,1.365,.03],[-.757,h-.165,.007],[-u+.645,h-.165,.007],0x244052)
    sides([-u+.21,1.457,.031],[-.756,1.574,.031],[-.756,1.829,.009],[-u+.605,1.9,.009],0x40647a)
    for(let k=0;k<3;k++){
      const px=-.243+k*.929
      face(px,1.644,.029,.827,.563,0x7290a5,'glass',smoked)
      face(px,1.913,.032,.835,.018,rim)
      face(px,1.374,.031,.84,.032,base)
      face(px,1.818,.036,.771,.019,0x93b1b5)
    }
    box(-.708,1.596,.041,.061,.783,.061,base,'trim')
    box(-u+.485,1.456,.114,.104,.057,.211,base,'trim')
    box(-u+.461,1.547,.21,.094,.233,.168,rubber,'trim')
    box(-u+.448,1.613,.207,.093,.079,.171,amber,'trim')
    face(-u+.457,1.53,.298,.067,.103,rim,'trim')
    box(-u+.533,1.334,.057,.917,.037,.026,base,'trim')
    for(let k=0;k<8;k++)bar(-u+.285+k*.065,.622,-u+.33+k*.065,.757,.039,.025,.017,base,'trim')
    box(.205,1.218,.039,.055,1.508,.029,base,'trim')
    box(-.257,1.134,.046,.212,.048,.026,base,'trim')
    box(.494,1.137,.046,.254,.054,.026,base,'trim')
    face(.23,1.265,.027,w-.659,.047,rubber)
    face(.23,1.231,.035,w-.662,.016,white)
    face(-.258,.961,.045,.896,.256,0xf0b678,'sign',loc.s6)
    for(let k=0;k<5;k++){
      bar(.53+k*.097,.858,.625+k*.097,1.037,.037,.033,.024,base,'trim')
    }
    box(.007,.455,.031,w-.137,.154,.081,rubber)
    box(-.01,.566,.041,1.752,.074,.083,rim)
    bar(-u+.037,1.29,-u+.558,h-.097,.04,.054,.07,base,'trim')
    bar(u-.077,1.118,u-.077,1.83,.018,.115,.096,rim)
    bar(u-.103,1.144,u-.127,1.797,.075,.029,.053,orange,'led')
    box(-u+.11,.988,.054,.212,.168,.068,light,'led')
    box(u-.123,1.067,.057,.217,.185,.062,orange,'led')
    for(const p of [-1.38,1.397]){
      const mx=rx(p), my=.474, steps=low?12:24
      const point=(r,i,a)=>f.p(mx+r*Math.cos(i/steps*2*Math.PI),my+r*Math.sin(i/steps*2*Math.PI),a)
      const ring=(r0,r1,a,z,color,surface,limit=steps)=>{
        for(let i=0;i<limit;i++)f.quad(surface,color,point(r0,i,a),point(r1,i,z),point(r1,i+1,z),point(r0,i+1,a))
      }
      ring(.475,.475,-.33,.064,rubber,'steel')
      ring(.367,.475,.078,.064,0x182630,'steel')
      ring(.29,.367,.078,.078,rubber,'steel')
      ring(.27,.29,.088,.078,0xa1b1b7,'trim')
      ring(.162,.27,.055,.088,base,'trim')
      ring(.005,.162,.067,.055,rim,'steel')
      ring(.045,.116,.076,.081,base,'steel')
      ring(.013,.045,.077,.075,amber,'trim')
      ring(.46,.571,.092,.057,base,'steel',steps/2)
      ring(.562,.578,.066,.068,rim,'trim',steps/2)
      for(let i=0;i<7;i++){
        const angle=i*Math.PI*2/7
        const ax=Math.cos(angle),ay=Math.sin(angle)
        f.beam(mx+.125*ax,my+.125*ay,mx+.253*ax,my+.253*ay,.083,.029,.031,0x657881,'trim')
      }
    }
  }
  const nose=kit.frame(x-u,z,-1,0)
  nose.box(0,.589,.013,d-.084,.264,.125,base)
  nose.face(0,.69,.081,d-.18,.03,rim)
  nose.face(0,.554,.087,.429,.148,0xebe5de,'enamel',loc.plate)
  nose.face(0,1.057,.028,d-.223,.168,rubber)
  nose.face(0,1.071,.039,d-.347,.032,light,'led')
  nose.face(0,.811,.03,1.05,.183,base)
  for(let i=-9;i<=9;i++)nose.face(i*.053,.82,.038,.023,.164,0x425361)
  for(const sign of [-1,1]){
    nose.box(sign*.903,1.042,.032,.375,.136,.046,white)
    nose.face(sign*.903,1.045,.059,.347,.094,light,'led')
    nose.face(sign*.903,1.061,.074,1.15,.59,light,'haze',[0,0,1,0,1,1,0,1])
    nose.box(sign*.903,.534,.084,.212,.062,.018,amber)
    nose.beam(sign*1.115,1.258,sign*1.087,1.97,-.33,.076,.071,base)
  }
  const back=kit.frame(x+u,z,1,0)
  back.box(0,.616,.038,d-.151,.267,.139,base)
  back.face(0,.598,.113,.429,.148,0xebe5de,'enamel',loc.plate)
  back.face(0,1.399,.02,d-.343,.892,rim)
  back.face(0,1.402,.026,d-.454,.795,base)
  back.face(0,1.433,.029,1.503,.453,0xffffff,'sign',loc.s6)
  back.face(0,.893,.042,d-.363,.063,orange,'led')
}
