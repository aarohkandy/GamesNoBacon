const sides = [-1,1];
const ink = 0x251c1d;
const shadow = 0x4a2827;

function eye(form,look,s) {
  const {panel,strand,rig:{head,eyes,gaze}} = form;
  // The tinted white follows the curve of the cheek into the temple.
  const lens = x => .1072-5.55*x*x;
  const lift = look.older ? .0004 : .0014;
  const edges = [[.017,-.001,.0],[.024,-.003,.003],[.033,-.0037,.0042],
    [.041,-.0023,.0031],[.047,lift-.001,lift]];
  panel(eyes,0xb2a08e,edges.map(([x,l,h]) =>
    [s*x,1.585+h,lens(x),s*x,1.585+l,lens(x),.96]));
  const iris = (color,width,offset) => {
    const xs = [-1,-.64,0,.64,1];
    panel(gaze,color,xs.map(k => {
      const u = .032+k*width;
      const y = Math.sqrt(1-k*k)*.0039;
      return [s*u,1.585+y,lens(u)+offset,s*u,1.585-y,lens(u)+offset,1-.21*k];
    }));
  };
  iris(look.iris,.0051,.001);
  iris(0x211b1a,.0025,.0019);
  if (!form.low) strand(gaze,0xe5d6bd,[[s*.03,1.586,.1045,.00085],[s*.0316,1.587,.1042,.00065]],4);
  strand(eyes,ink,edges.map(([x,,y],i)=>[s*x,1.585+y,lens(x)+.0014,i===0 ? .0005 : .0011]),4);
  strand(eyes,look.blush,edges.map(([x,y])=>[s*x,1.584+y,lens(x)+.0008,.0013]),4);
  strand(head,look.skin,[[s*.015,1.588,.104,.002],[s*.028,1.593,.103,.0037],
    [s*.045,1.592,.095,.0027],[s*.052,1.588,.089,.001]],5);
  const arch = look.fitter ? .001 : look.older ? .003 : .005;
  const angle = s>0 && look.skipper ? .003 : s<0 && look.bob ? .002 : 0;
  strand(head,look.brow,[[s*.013,1.599+arch,.109,.0016],[s*.022,1.6+arch+angle,.108,.0032],
    [s*.037,1.604+lift+angle,.103,.0031],[s*.048,1.603+angle,.095,.0022],[s*.059,1.598,.082,.0006]],6);
  if (!form.low && (look.older || look.fitter)) {
    strand(head,look.blush,[[s*.017,1.576,.103,.0006],[s*.029,1.573,.101,.00055],
      [s*.043,1.573,.095,.0008],[s*.05,1.579,.09,.0003]],4);
    if (look.older) {
      for (const y of [1.578,1.585]) strand(head,look.blush,[[s*.047,y,.095,.0008],
        [s*.059,y-.004,.084,.0005],[s*.065,y-.008,.076,.00025]],4);
    }
  }
}

function hair(form, look) {
  const {profile,strand,rig:{head},low} = form;
  const {skipper,older,fitter,bob,hair,shine} = look;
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
  if (older) {
    for (let i=0; i<(low?26:54); i++) {
      const a=i*2.39996, lift=(i+.5)/(low?26:54), radius=Math.sqrt(1-lift*lift);
      const x=Math.sin(a)*radius*.089, z=Math.cos(a)*radius*.111;
      const y=1.609+.099*lift+.023*Math.max(0,Math.cos(a))*(1-lift);
      const curl = Array.from({length:7},(_,j) => {
        const t=j*1.08;
        return [x+.016*Math.sin(t),y+.012*Math.cos(t),z+.014*Math.cos(t+.61),.0068+.003*Math.sin(t*.55)];
      });
      strand(head,i%5 ? hair : shine,curl,4);
    }
    return;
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

export function portrait(form,look) {
  const {profile,strand,oval,panel,rig:{head,jaw},low} = form;
  const {skin,blush,older,fitter,skipper} = look;
  const width = fitter ? 1.045 : older ? 1.065 : look.bob ? .958 : 1;
  const cheek = low ? 16 : 24;
  // Recess the sockets under the brow. The cheekbones, jaw angle and
  // central chin have separate sections rather than an ellipsoid head.
  profile(head,skin,[
    [1.478,.023,.028,0,.058,.65],[1.486,.037,.047,0,.05,.91],
    [1.499,.051,.065,0,.032,1.07],[1.516,.061,.077,0,.021,.84],
    [1.533,.065,.083,0,.019,.96],[1.551,.069,.088,0,.016,1.02],
    [1.566,.076,.09,0,.014,1.13],[1.577,.077,.089,0,.012,.9],
    [1.587,.076,.09,0,.012,.74],[1.602,.076,.095,0,.012,1.07],
    [1.62,.077,.099,0,.009,1.12],[1.649,.073,.097,0,.006,1.05],
    [1.674,.055,.079,0,.004],[1.69,.025,.051,0,.001],
  ],cheek,.9,(p,a,b,r)=>{
    p[0]*=width;
    if (r<6) {
      p[0]*=(fitter ? 1.12 : older ? 1.095 : look.bob ? 1.025 : 1);
      p[1]+=(older ? -.004 : look.bob ? .006 : fitter ? -.006 : 0)*(6-r)/6;
    }
    if (r===6 && older) p[2]+=.002;
    if (r>=11) { p[0]*=.94; p[2]*=.9; }
    if (r<4) p[1] += .014*a*a*(4-r)/4;
    if (r===6) p[2]+=.004*Math.abs(a)*Math.max(0,b);
    p[3]*=.8+.2*Math.max(0,b);
  });
  const flare = older ? .021 : .017;
  profile(head,skin,[
    [1.548,.007,.009,0,.105,.63],[1.551,flare,.013,0,.111,.86],
    [1.557,.012,.015,0,.113,1.14],[1.564,.009,.014,0,.111,1.17],
    [1.586,.0075,.009,0,.104,1.08],[1.605,.008,.004,0,.099,1],
  ],low?8:10,.96);
  for (const s of sides) {
    eye(form,look,s);
    oval(head,shadow,s*.009,1.551,.122,.0037,.0016,.002,6,.6);
    oval(head,skin,s*.075*width,1.562,.015,.013,.028,.016,low?6:8);
    strand(head,blush,[[s*.08,1.551,.026,.001],[s*.084,1.566,.028,.003],
      [s*.08,1.581,.023,.002],[s*.075,1.577,.019,.001]],5);
    if (!low && skipper) for (let i=0; i<16; i++) {
      const u=.014+.038*((i*.618+s*.121+1)%1);
      const v=1.557+.014*((i*.411+.14)%1);
      const z=.1055-.084*(1-Math.sqrt(1-(u/.076)**2));
      strand(head,0x794a32,[[s*u,v,z,.0008],[s*u+.001,v+.0007,z,.0007]],3);
    }
  }
  const lip = older ? 0x80483f : fitter ? 0x97564a : 0xae6255;
  const mouth = [-1,-.66,-.25,0,.25,.66,1];
  const point = u => [
    u*(fitter?.024:older?.022:.025),
    1.53+(skipper?.0016:older?-.002:look.bob?-.0004:-.0012)*u*u+(skipper?.0012:-.0005)*u,
    .1075-.007*u*u];
  panel(head,0x452625,mouth.map(u=>{
    const [x,y,z]=point(u);
    return [x,y+.001,z,x,y-.005*(1-u*u),z-.001];
  }));
  strand(head,lip,mouth.map(u=>{
    const [x,y,z]=point(u);
    return [x,y+.0018+.0011*Math.sin(Math.abs(u)*Math.PI),z+.0007,.001+.0014*(1-u*u)];
  }),5);
  strand(jaw,lip,mouth.map(u=>{
    const [x,y,z]=point(u);
    return [x,y-.0027,z+.001,.0008+.0028*(1-u*u)];
  }),5);
  if (look.bob) strand(head,0x934f43,[[.047,1.558,.091,.0005],[.058,1.566,.082,.0014],[.064,1.57,.072,.0004]],4);
  hair(form,look);
}
