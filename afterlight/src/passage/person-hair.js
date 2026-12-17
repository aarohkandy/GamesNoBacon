const sides = [-1,1];
function silverCrop({profile,strand,low,rig:{head}}, {hair,shine}) {
  const rows = [
    [1.544,.074,.096,.084],[1.574,.087,.108,.059],[1.602,.09,.115,.041],
    [1.632,.092,.117,.02],[1.654,.089,.112,.007],[1.677,.078,.1,0],
    [1.697,.062,.081,0],[1.71,.038,.054,0],[1.715,.013,.018,0],
  ];
  const point = (level,angle,rise=0) => {
    const i = Math.min(7,Math.floor(level));
    const at = k => rows[i][k]+(rows[i+1][k]-rows[i][k])*(level-i);
    const a = Math.sin(angle), b = Math.cos(angle);
    const wave = .0028*Math.sin(8*angle+.92*level)+.0017*Math.cos(5*angle-level);
    const lift = (wave+rise)*level/8;
    return [a*(at(1)+wave+rise)-.006*level/8,
      at(0)+at(3)*Math.max(0,b)**1.83+lift,b*(at(2)+wave+rise)];
  };
  profile(head,hair,rows.map(([y,w,d])=>[y,w,d]),low?16:24,1,(p,a,b,r)=>{
    const angle = Math.atan2(a,b);
    const [x,y,z] = point(r,angle);
    p[0]=x; p[1]=y; p[2]=z;
    p[3]=.64+.069*r+.16*Math.cos(8*angle+.92*r);
  });
  const bands = low ? [10,10,8,6] : [14,14,13,11,8,5];
  let n=0;
  bands.forEach((count,k)=>{
    for (let i=0;i<count;i++,n++) {
      const angle = (i+.39*k+.14*Math.sin(n*2.2))*2*Math.PI/count;
      const h = 1.69+5.68*k/(bands.length-1)+.31*Math.cos(n*1.9);
      const spread = (.78+.25*Math.sin(n*1.6))*2*Math.PI/count;
      const lock = (u,v,lift,width,value) => [
        ...point(h+v,angle+u*spread,lift),width,width*.9,value];
      const tone = n%7===2 ? shine : n%3===0 ? hair : 0x928e87;
      strand(head,tone,[lock(-.23,-1.15,-.008,.003,.68),lock(-.41,-.61,.001,.007,.86),
        lock(-.2,-.17,.003,.009,.97),lock(.16,.1,.002,.007,1.11),
        lock(.48,.13,-.007,.002,.84)],low?4:5,false);
    }
  });
}

export function hair(form, look) {
  const {profile,strand,rig:{head},low} = form;
  const {skipper,older,fitter,bob,hair,shine} = look;
  if (older) return silverCrop(form,look);
  const count = low ? 12 : 18;
  // Raise the hairline over the forehead, keeping the nape behind the ears.
  profile(head,hair,[
    [1.544,.072,.092,0,-.005,.6],[1.581,.085,.109,0,-.004,.85],
    [1.624,.093,.117,0,-.001,1,.0015],[1.654,.089,.114,0,-.002,.97,.003],
    [1.682,.073,.094,0,-.002,1.13,.004],[1.699,.049,.064,-.003,-.007,1.18,.004],
    [1.709,.027,.038,-.006,-.007,1.08,.003],[1.715,.009,.016,-.007,-.007,1.06,.002],
  ],count,.94,(p,a,b,row)=>{
    const curve = Math.max(0,b)**1.9;
    p[1] += [1,.7,.25,.07,0,0,0,0][row]*(.089*curve+.007*a);
    p[0] -= (skipper ? .017 : .004)*row/7;
  });
  if (bob) {
    for (const s of sides) {
      for (let i=0;i<(low?6:10);i++) {
        const a = (i+.3)/(low?6:10), x=s*Math.sin(a*1.79), z=-Math.cos(a*1.79);
        strand(head,i%3?hair:shine,[[x*.066,1.669,z*.081,.016],
          [x*.087,1.613,z*.11,.024],[x*.094,1.532,z*.111,.024],
          [x*.089,1.473,z*.105+.026,.021],[x*.073,1.446+.009*Math.sin(i),z*.093+.04,.006]],5);
      }
      const hoop = Array.from({length:10},(_,i) => {
        const a = i*Math.PI*2/9;
        return [s*(.077+.005*Math.sin(a)),1.533+.012*Math.cos(a),.03+.009*Math.sin(a),.0014];
      });
      strand(head,0xd6a646,hoop,4);
    }
  }
  // Distinct, tapered locks. Sil has a copper sweep over a clipped right
  // temple. Teo's damp hair splits into two curtains over his brow.
  for (const s of sides) {
    for (let i=0;i<(low?4:7);i++) {
      const a=i*(low?.51:.28)-1.14, x=s*Math.cos(a), z=Math.sin(a);
      const l=skipper && s>0 ? .72 : 1;
      strand(head,i%4===0 ? shine:hair,[[x*.02,1.7,z*.035,.013],
        [x*.054,1.681+.006*Math.cos(i),z*.091,.016],
        [x*.076,1.649,z*.111,.016],[x*.086,1.62,z*.115,.011*l],
        [x*.082,1.595-.013*Math.cos(1.8*i),z*.113,.002]],5);
    }
  }
  const locks = low ? 11 : 19;
  for (let i=0; i<locks; i++) {
    const t = i/(locks-1), v = 2*t-1;
    const x = skipper ? -.081+.103*t : bob ? .078*v+.007 : .073*v;
    const s = skipper ? -1 : bob ? Math.sign(v+.2) : Math.sign(x);
    const y = 1.647+.006*Math.sin(1.9*i)-(skipper ? .035*(1-t) : .032*Math.abs(v));
    const z = .109-.046*v*v;
    const arch = Math.sqrt(1-v*v);
    const path = [
      [x*.48,1.662,-.068,.008],[x*.61-s*.018,1.683+.019*arch,.002,.012],
      [x*.83-s*.021,1.68+.023*arch+.005*Math.cos(i),.033,.012],
      [x*.97-s*.006,1.661+.026*arch+.011*Math.sin(i),.08-.027*v*v,.013],
      [x,1.65+.003*Math.cos(i),z,.008],[x+s*.012,y-.003,z+.005,.004],
      [x+s*.015,y-.019-.005*Math.sin(i),z-.008,.0009],
    ];
    strand(head,i%4===0 ? shine : hair,path,low?4:6);
    if (!low && i%2===0) {
      strand(head,shine,path.slice(3).map(([x,y,z],j)=>[x+.004,y+.006,z+.01,.0017-j*.0004]),4);
    }
  }
  if (skipper || bob) {
    for (const i of [-1,1]) {
      strand(head,shine,[[-.048,1.669,.083,.004],[-.059+i*.006,1.63,.092,.003],
        [-.072,1.598,.073+i*.006,.002],[-.062+i*.004,1.566,.087,.0015],
        [-.066,1.539+i*.016,.076,.0005]],4);
    }
  }
  if (fitter) for (const s of sides) {
    strand(head,hair,[[s*.002,1.545,.113,.002],[s*.013,1.542,.111,.0031],
      [s*.023,1.538,.106,.003],[s*.029,1.534,.101,.001]],5);
  }
}


export function hairDetail() {
  return ()=>{}
}
