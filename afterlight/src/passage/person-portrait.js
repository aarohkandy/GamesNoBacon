import { hair } from './person-hair.js';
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
