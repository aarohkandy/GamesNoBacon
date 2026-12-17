import { mailStrap, placket, stormCollar } from './person-tailoring.js';

const sides = [-1,1];
const sole = 0x252528, leather = 0x493b31, brass = 0xcf9b56, knit = 0x34393b;

function bootsAndTrousers(form,look) {
  const {profile,rig:{root},low} = form;
  const steps = low ? 8 : 12;
  for (const s of sides) {
    const x = s*.104, z = -s*.037;
    profile(root,sole,[[0,.058,.136,x,z+.047,.62],[.012,.061,.14,x,z+.047,.8],
      [.026,.063,.141,x,z+.047,1],[.033,.061,.139,x,z+.047,.79,0,leather]],steps,.66);
    profile(root,0x393532,[[.029,.06,.139,x,z+.047],[.056,.06,.134,x,z+.045],
      [.077,.058,.126,x,z+.04],[.094,.056,.086,x,z+.015,.93],
      [.115,.053,.073,x,z],[.138,.058,.07,x,z,.81,.004],
      [.171,.063,.077,x,z,.98,.005],[.21,.069,.081,x,z,1,.002,leather]],steps,.78);
    const color = look.fitter ? look.coat : look.pants;
    profile(root,color,[
      [.178,.06,.068,x,z,.62],[.213,.074,.083,x,z,.8,.006],[.237,.069,.078,x,z,.64,.007],
      [.258,.076,.083,x,z,1.07,.008],[.298,.069,.076,x,z,.77,.005],
      [.364,.075,.084,x,z+.006,.99,.006],[.418,.073,.08,x,z+.017,.73,.006],
      [.455,.076,.089,x,z+.028,1.13,.008],[.502,.079,.099,x,z+.03,.83,.007],
      [.534,.081,.084,x,z+.016,1.04,.005],[.602,.079,.084,x,z+.011,.8,.004],
      [.716,.089,.096,s*.092,z*.46,.96,.006],[.837,.087,.104,s*.089,z*.22,1,.005],
      [.928,.091,.105,s*.088,0,.88],
    ],steps,.85);
  }
}

function sleeves(form,look) {
  const {rig,strand,profile,low} = form;
  const {coat,seam,fitter} = look;
  for (const arm of rig.arm) {
    const {shoulder,elbow,side:s} = arm;
    const n = low ? 10 : 15;
    const z = s<0?.028:-.01;
    // Horizontal sections let the crown of the sleeve follow the sloping
    // shoulder. The sleeve gathers diagonally on the inside of the elbow.
    const cut=[
      [1.068,.043,.049,s*.246,z,.59],
      [1.092,.061,.064,s*.247,z,.81,.003],
      [1.123,.068,.068,s*.246,z,.93,.003],
      [1.146,.064,.072,s*.245,z*.89,.69,.005],
      [1.163,.069,.074,s*.243,z*.77,1.08,.005],
      [1.187,.063,.071,s*.241,z*.66,.85,.003],
      [1.232,.065,.071,s*.236,z*.43,.97,.003],
      [1.297,.069,.081,s*.226,z*.21,.94,.003],
      [1.343,.072,.086,s*.214,.002,1.03,.002],
      [1.378,.072,.084,s*.207,.001,1.05,.001],
      [1.406,.061,.072,s*.195,-.002,1.01,.001],
      [1.427,.043,.051,s*.179,-.005,.96,.001],
      [1.436,.019,.027,s*.157,-.006,.79],
    ];
    if (fitter) {
      // The faded arm band shares vertices with both edges of the sleeve.
      // Follow the same bias at its hems to keep the stripe continuous.
      cut.splice(7,1,
        [1.269,.068,.077,s*.23,z*.28,.78],
        [1.274,.07,.079,s*.23,z*.28,.91,0,0x8c7352],
        [1.295,.071,.082,s*.226,z*.21,1.04,0,0xac9570],
        [1.299,.069,.081,s*.225,z*.21,.84]);
    }
    profile(shoulder,coat,cut,low?12:20,.93,(p,a,b,row)=>{
      const i=fitter && row>=7 ? Math.max(7,row-3) : row;
      const outside=s*a;
      if (i>7) p[1]-=(i-7)*.003*outside;
      else if (i>0) p[1]+=outside*(.011+.006*Math.sin(i*1.4))+.008*b*Math.cos(i*.83);
      p[3]*=.94+.17*outside;
      // A soft vertical crease follows the seam above the bent elbow.
      if (i>3 && i<9 && b>0) {
        const dip=Math.max(0,1-Math.abs(outside-.43+.045*i)*2.6);
        p[2]-=.007*dip;
        p[3]*=1-.19*dip;
      }
    });
    const fore = (t,r,d,shade=1,color=coat) => [
      .247*s+(s<0?.083:-.016)*t+s*.014*Math.sin(t*Math.PI),
      1.105-(s<0?.09:.244)*t, z+(s<0?.219:.083)*t,
      r,d,shade,color];
    if (fitter) {
      strand(elbow,look.skin,[fore(-.07,.046,.051,.73,look.skin),fore(.29,.048,.056,1,look.skin),
        fore(.65,.036,.04,1.06,look.skin),fore(1,.026,.03,1,look.skin)],n);
      strand(elbow,seam,[fore(-.15,.064,.069,.67,seam),fore(.02,.076,.078,1.12,seam),
        fore(.09,.068,.072,.72,coat),fore(.2,.076,.073,1.2,seam),fore(.27,.068,.07,.91,seam)],n);
    } else {
      strand(elbow,coat,[fore(-.193,.043,.052,.67),fore(.015,.068,.069,.87),
        fore(.169,.072,.072,1.02),fore(.257,.068,.064,.77),fore(.318,.069,.07,1.04),
        fore(.49,.063,.064,.91),fore(.67,.059,.063,.97),fore(.743,.057,.055,.72),
        fore(.767,.06,.059,1.02,seam),fore(.91,.056,.055,.88,seam),
        fore(.93,.046,.045,.61,knit),fore(1.02,.041,.042,.86,knit)],n);
    }
    form.hand(look,arm);
  }
}

function tools(form,look) {
  const {rig:{chest},strand,profile,oval,panel,low} = form;
  if (look.skipper) {
    // Short coil of tarred line clipped below the left hip.
    const steps = low?12:19;
    for (let j=0;j<(low?3:5);j++) {
      const coil = [];
      for (let i=0;i<=steps;i++) {
        const a = Math.PI*2*i/steps;
        coil.push([-.201+.046*Math.sin(a)-.005*j,.852+.102*Math.cos(a)-.005*j,
          .175+.013*Math.sin(2*a+j*.42)+.005*j,.006]);
      }
      strand(chest,j%2 ? 0x8f663f : 0xb38b5b,coil,low?4:6,false);
    }
    strand(chest,leather,[[-.208,.927,.187,.013],[-.212,.967,.204,.011],[-.163,.994,.134,.012],[-.143,.991,.105,.012]],6);
    oval(chest,brass,-.21,.957,.21,.007,.009,.004,6);
  } else if (look.fitter) {
    // Steel spanner with the jaws showing above the right pocket.
    strand(chest,0x81837d,[[.188,.797,.094,.017,.009],[.154,1.011,.128,.014,.009]],6);
    for (const s of sides) strand(chest,0x929189,[[.155,1,.128,.018],
      [.155+.019*s,1.023,.128,.012],[.151+.021*s,1.047,.128,.006]],6);
    profile(chest,leather,[[.767,.037,.015,.19,.088],[.793,.042,.033,.185,.096],
      [.921,.043,.037,.17,.116],[.94,.041,.032,.169,.113]],8,.5);
  } else if (look.older) {
    // Municipal brass collar pin on a folded navy ribbon.
    panel(chest,0x465467,[[.081,1.266,.171,.12,1.27,.164],[.082,1.312,.169,.12,1.315,.159]]);
    oval(chest,brass,.101,1.281,.168,.014,.014,.004,9);
    strand(chest,leather,[[.095,1.288,.173,.0016],[.101,1.275,.173,.002],[.108,1.288,.173,.0016]],4);
  } else {
    mailStrap(form);
    profile(chest,0x744732,[[.665,.042,.122,.213,.023],[.698,.066,.151,.215,.023],
      [.856,.071,.147,.216,.024],[.878,.064,.147,.214,.024,1.3,0,leather],
      [.934,.049,.117,.209,.025]],10,.55);
  }
}

// Teo wears a buttoned Henley under his boiler suit. The double
// folds of the collar lie against his chest, under the shoulder seam.
function workShirt({rig:{chest},strand,profile,panel,oval,low},look) {
  const {coat,seam} = look;
  profile(chest,knit,[[1.21,.022,.015,0,.141,.65],[1.265,.052,.021,0,.133,.92,.003],
    [1.314,.077,.027,0,.124,.8,.003],[1.353,.092,.031,0,.114,1.08,.003],
    [1.392,.097,.037,0,.094,.82,.003],[1.421,.088,.039,0,.075,1,.002],
    [1.434,.071,.036,0,.048,.83,.001]],low?10:14,.9);
  // One rolled neckband surrounds the entire throat. It overlaps the top
  // of the bib so only unbroken cloth is visible below the crew's chin.
  profile(chest,0x44423d,[[1.408,.087,.092,0,.02,.61],
    [1.436,.083,.09,0,.017,.87],[1.447,.082,.084,0,.014,1.14],
    [1.452,.079,.079,0,.012,.85],[1.453,.06,.063,0,.01,.53]],low?10:16,
    .94,(p,a,b)=>{p[1]-=.012*Math.max(b,0)**2;});
  panel(chest,0x4d4942,[[-.012,1.247,.16,.011,1.245,.16,.64],
    [-.014,1.311,.16,.009,1.31,.16,.86],[-.01,1.364,.151,.013,1.363,.151,1.06],
    [-.009,1.396,.133,.013,1.395,.133,.94],[-.011,1.427,.115,.012,1.426,.115,.85]]);
  for (const [x,y,z] of [[-.003,1.291,.161],[-.002,1.349,.158],[.001,1.398,.135]]) {
    oval(chest,0x92816c,x,y,z,.005,.005,.003,6);
  }
  for (const s of sides) {
    // The opening falls slightly off-centre under the spanner's weight.
    panel(chest,coat,[[s*.006,1.205,.157,s*.048,1.219,.159,.79],
      [s*.032,1.282,.162,s*.068,1.287,.162,1.15],
      [s*.046,1.339,.155,s*.082,1.337,.141,.88],
      [s*.067,1.405,.134,s*.107,1.391,.125,1.08],
      [s*.069,1.448,.09,s*.109,1.436,.069,.85]]);
    panel(chest,look.edge,[[s*.006,1.212,.16,s*.008,1.213,.16,.62],
      [s*.032,1.282,.165,s*.035,1.282,.165,.98],
      [s*.046,1.339,.158,s*.049,1.339,.158,.94],
      [s*.062,1.388,.144,s*.065,1.388,.144,.66]]);
    panel(chest,seam,[[s*.087,1.336+s*.008,.156,s*.094,1.34+s*.008,.155,.73],
      [s*.054,1.375,.156,s*.134,1.396,.124,1.04],
      [s*.057,1.418,.131,s*.114,1.43,.082,1.15],
      [s*.064,1.452,.099,s*.104,1.445,.047,.97],
      [s*.062,1.466,.048,s*.091,1.457,.024,.74],
      [s*.064,1.456,-.009,s*.084,1.444,-.033,.61]]);
    strand(chest,0x783829,[[s*.091,1.334+s*.008,.154,.0015],[s*.134,1.396,.124,.0025],
      [s*.114,1.43,.082,.0025],[s*.104,1.445,.047,.002]],4);
    // Bellows pocket, worn flap edge and a single dull snap.
    panel(chest,0x81362c,[[s*.064,1.169,.144,s*.142,1.174,.112,.7],
      [s*.053,1.19,.157,s*.159,1.194,.103,.93],
      [s*.057,1.258,.166,s*.162,1.271,.115,1.14],
      [s*.061,1.293,.159,s*.159,1.303,.11,.73]]);
    panel(chest,seam,[[s*.089,1.255,.158,s*.12,1.259,.143,.82],
      [s*.053,1.268,.173,s*.159,1.278,.118,.97],
      [s*.055,1.294,.166,s*.159,1.304,.113,1.17]]);
    oval(chest,0x9c7855,s*.103,1.268,.156,.006,.006,.003,6);
  }
}

export function oilskin(form,look) {
  form.skinColor = look.skin;
  const {rig:{chest},profile,panel,strand,low} = form;
  const {coat,seam,skin,fitter,older} = look;
  const n = low ? 14 : 24;
  bootsAndTrousers(form,look);
  const hem = fitter ? .841 : older ? .567 : look.skipper ? .704 : .734;
  profile(chest,coat,[
    [hem,.226,.173,0,.014,.71,.004,seam],[hem+.016,.228,.176,0,.012,.98,.007,seam],
    [hem+.046,.221,.171,0,.012,.82,.004],[.908,.207,.163,0,0,1.04,.009],
    [.955,.191,.15,0,-.007,.77,.007],[.979,.19,.15,0,-.006,1.01,.005],
    [1.009,.182,.142,0,-.005,.76,.007],[1.054,.178,.14,0,-.004,.99,.009],
    [1.11,.169,.135,0,-.006,.88,.007],[1.19,.177,.14,0,-.003,1.04,.006],
    [1.261,.191,.147,0,.002,1.09,.006],[1.298,.195,.14,0,0,.95,.005],
    [1.36,.2,.126,0,0,.9,.004],[1.401,.188,.113,0,-.004,1.01,.002],
    [1.424,.145,.097,0,-.008,.96,.001],[1.438,.072,.066,0,-.016,.79],
  ],n,.83,(p,a,b,r)=>{
    if (r<3) {
      p[1]+=.021*a+.009*Math.sin(9*a);
      p[2]-=.044*a;
      if (older) p[0]*=1.06;
    }
    if (b>0 && r>7) p[2]-=.022*Math.max(0,1-Math.abs(a)*2);
    if (r>=12) p[1]-=.026*a*a;
    if (r>=6 && r<=12) {
      const side=Math.abs(a);
      p[3]*=1-.23*side**3;
      if (b>0) {
        // Compression just below each armhole and tension at the placket.
        p[1]+=.022*a*Math.sin(r*1.1+side);
        p[2]+=.005*Math.sin(side*13+r*.91)*side;
      }
    }
  });
  // The neck flares toward the shoulders, curving behind the jaw. Follow
  // the tendons from either side of the throat up to the ear and shade
  // their inner edges where the chin cuts off light from the practicals.
  profile(chest,skin,[[1.393,.069,.071,0,-.004,.52],
    [1.432,.061,.066,0,.001,.64],[1.451,.056,.061,0,.004,.69],
    [1.466,.053,.058,0,.008,.72],[1.483,.052,.057,0,.011,.65],
    [1.502,.052,.057,0,.014,.51],[1.523,.054,.058,0,.016,.46],
    [1.55,.056,.061,0,.018,.43]],low?18:36,1,(p,a,b)=>{
    const t=(p[1]-1.435)/.108;
    const slope=Math.abs(a)-(.34+.73*t);
    const muscle=Math.exp(-39*slope*slope);
    const hollow=Math.exp(-38*(slope+.23)**2);
    const front=Math.max(0,b);
    const tendon=.0038*muscle-.0027*hollow;
    p[0]+=a*tendon*front;
    p[2]+=front*(tendon+.003*Math.exp(-44*a*a-26*(t-.42)**2));
    p[3]*=1+front*(.07*muscle-.14*hollow-.27*Math.max(0,t));
  });
  if (fitter) workShirt(form,look);
  else stormCollar(form,look);
  for (const s of sides) {
    if (!fitter) strand(chest,seam,[[.069*s,1.184,.144,.003],[.111*s,1.209,.128,.008],[.17*s,1.241,.087,.002]],5);
    panel(chest,coat,[[.079*s,.979,.155,.167*s,1.019,.117,.78],
      [.073*s,1.091,.137,.158*s,1.114,.102],[.077*s,1.123,.134,.155*s,1.136,.103,1.1]]);
    strand(chest,seam,[[.075*s,1.082,.149,.009],[.122*s,1.096,.134,.009],
      [.162*s,1.115,.105,.008]],5);
  }
  placket(form,look,hem);
  if (fitter || older) profile(chest,leather,[[.94,.204,.159],[.961,.206,.16],[.986,.201,.156]],n,.83,null,false);
  sleeves(form,look);
  tools(form,look);
}
