const leather=0x351f18, hinge=0xa37d50, brass=0xffc980
const felt=0x56152c, rose=0x8c384b, piping=0x754837, cream=0xf0d2a6
const outline=[[-.68,.039],[-.652,.136],[-.571,.192],[-.436,.213],[-.27,.21],
  [-.144,.166],[.007,.139],[.26,.117],[.536,.101],[.637,.088],[.66,.031]]

// The busker's case has a pegged end, broad lower bouts and a shallow neck.
// Repeat exactly the same outline behind the upper Concourse railing.
function shell(f,y,key,depth,surface,edge) {
  for(let i=1;i<outline.length;i++){
    const [a,r]=outline[i-1],[b,s]=outline[i]
    const p=(u,h,v)=>key(u,y+h,v)
    f.quad('trim',surface,p(a,depth,r),p(b,depth,s),p(b,depth,-s),p(a,depth,-r))
    for(const side of [-1,1]){
      const aa=side*r,bb=side*s
      const wall=[p(a,0,aa),p(b,0,bb),p(b,depth,bb),p(a,depth,aa)]
      if(side<0)wall.reverse()
      f.quad('trim',edge,...wall)
      const lip=[p(a,depth,aa),p(b,depth,bb),p(b,depth+.011,bb),p(a,depth+.011,aa)]
      if(side<0)lip.reverse()
      f.quad('trim',piping,...lip)
    }
    const rim=(t,u)=>key(t,y+depth+.013,u)
    for(const side of [-1,1]){
      const a1=r*side,b1=s*side
      const q=[rim(a,a1),rim(b,b1),rim(b,b1*.9),rim(a,a1*.9)]
      if(side<0)q.reverse()
      f.quad('trim',hinge,...q)
    }
  }
}

function clutch(f,y){
  f.box(-.076,y+.06,.246,.342,.042,.041,leather,'trim')
  for(const u of [-.238,.084]){
    f.box(u,y+.06,.187,.032,.041,.121,piping,'trim')
    f.box(u,y+.058,u<-.1?.192:.132,.041,.067,.03,hinge,'trim')
  }
  for(const u of [-.431,.45]){
    const v=u<0?.212:.106
    f.box(u,y+.085,v,.055,.083,.023,hinge,'trim')
    f.face(u,y+.104,v+.014,.031,.026,brass,'led')
  }
}

export function busker(kit,loc) {
  const f=kit.frame(73.154,-32.148)
  const y=5.554
  shell(f,y,f.p,.115,felt,leather)
  const lid=(u,dy,v)=>f.p(u,y+.324-v*.95,-.213+dy*.93+.23*v)
  shell(f,0,lid,.056,rose,leather)
  clutch(f,y)
  for(const u of [-.438,-.18,.296])f.box(u,y+.129,0,.055,.037,.157,rose,'trim')
  for(const u of [-.47,.285])f.box(u,y+.14,-.148,.074,.082,.033,hinge,'trim')
  f.box(-.284,y+.31,-.143,.343,.194,.023,piping)
  f.face(-.284,y+.31,-.128,.319,.174,cream,'silk',loc.late)
  f.box(.239,y+.303,-.147,.573,.022,.02,hinge,'trim')
  f.box(.429,y+.302,-.129,.146,.043,.021,piping,'trim')
  f.box(.222,y+.258,-.126,.539,.006,.008,cream,'led')
  f.pipe(.957,y+.107,.019,.097,.214,0x607170,'trim',12)
  f.pipe(.957,y+.215,.019,.109,.03,0xd6c9a2,'trim',12)
  f.pipe(.957,y+.222,.019,.083,.022,0x313239,'trim',12)
  f.face(.957,y+.101,.117,.153,.094,cream,'enamel',loc.ticket)
  for(let i=0;i<12;i++){
    const a=2.399*i,r=.021+.018*i
    f.pipe(-.397+r*Math.cos(a),y+.127,r*.51*Math.sin(a),.025,.014,brass,'trim',7)
  }
}

export function strappedCase(kit) {
  const f=kit.frame(27.37,-5.936)
  const y=3.603
  f.box(0,4.787,.625,1.27,.101,.269,leather)
  f.box(0,4.732,.625,1.147,.032,.188,brass,'led')
  f.face(0,4.729,.759,2.42,.878,brass,'haze',[0,0,1,0,1,1,0,1])
  f.box(0,y-.026,0,1.67,.074,.407,0x23212b)
  shell(f,y,f.p,.17,0x694331,leather)
  clutch(f,y)
  for(const u of [-.37,.396]){
    const d=u<0?.463:.272
    f.box(u,y+.094,0,.086,.208,d,0x252626,'trim')
    f.box(u,y+.192,0,.027,.022,d,0xef9247,'led')
    f.face(u,y+.058,d*.5+.01,.068,.071,brass,'trim')
  }
}
