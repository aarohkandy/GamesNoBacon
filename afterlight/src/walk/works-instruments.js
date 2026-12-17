import * as T from 'three';

const half=Math.PI/2;
const sides=[-1,1];

// Local +Z faces the reader. The pointer swings between the printed scale
// and a curved cover, so glints move across it when the player steps past.
function gauge(k,x,y,z,r,unit,reading) {
  const {m,at,cylinder,ring,sign,add,pivot}=k;
  at(x,y,z,0,()=>{
    cylinder(m.black,0,0,.051,r*1.09,.135,half,36);
    cylinder(m.brass,0,0,.12,r*1.04,.068,half,40);
    ring(m.bright,0,0,.163,r,.024,0,44);
    sign(unit,0,0,.157,1.94*r,1.94*r,'dial');
    const pointer=new T.BoxGeometry(.013,.96*r,.009).translate(0,.322*r,0);
    pivot('Works / '+unit,pointer,m.red,0,0,.169,(hand,t)=>{
      hand.rotation.z=reading+.045*Math.sin(t*2.2+x)+.006*Math.cos(t*9+y);
    });
    cylinder(m.black,0,0,.183,.088*r,.026,half);
    cylinder(m.bright,0,0,.195,.039*r,.014,half);
    const lens=new T.SphereGeometry(r*.975,32,8,0,Math.PI*2,0,half);
    add(lens.scale(1,.061/r,1),m.glass,0,0,.174,half);
    // The top of the convex cover catches two bands of window light.
    for(const [inner,outer,start,arc] of [[.78,.873,1.53,1.03],[.706,.735,1.78,.75]]){
      const strip=new T.RingGeometry(inner*r,outer*r,24,1,start,arc);
      const p=strip.attributes.position;
      for(let i=0;i<p.count;i++) {
        const d=Math.hypot(p.getX(i),p.getY(i))/(r*.975);
        p.setZ(i,.061*Math.sqrt(1-d*d));
      }
      add(strip,m.reflection,0,0,.175);
    }
    for(let i=0;i<4;i++){
      const a=i*half+Math.PI/4;
      cylinder(m.bright,1.031*r*Math.cos(a),1.031*r*Math.sin(a),.16,.013,.018,half,8);
    }
  });
}

function frame(k,title,h=2.38) {
  const {m,box,cylinder,sign,plane,amber,shadow}=k;
  shadow(.05,.03,3.18,2.3);
  box(m.black,0,.109,0,1.62,.218,.75,.037);
  box(m.green,0,h/2,0,1.48,h,.658,.052);
  box(m.oak,0,h*.54,.331,1.296,h*.86,.044,.019);
  // The rear plate and its vents face Mara during reverse shots.
  box(m.iron,0,1.254,-.333,1.277,1.916,.035,.016);
  box(m.green,0,1.254,-.351,1.225,1.878,.024);
  rearPanel(k,title);
  for(const s of sides) {
    box(m.brass,s*.693,h/2,.342,.054,h-.073,.051,.013);
    for(const y of [.17,.49,1.85,2.19])cylinder(m.bright,s*.692,y,.374,.019,.016,half,8);
  }
  box(m.iron,0,h-.026,0,1.61,.113,.78,.032);
  box(m.brass,0,h+.024,0,1.633,.026,.79,.009);
  box(m.brass,0,h-.202,.37,1.147,.249,.052,.018);
  sign(title,0,h-.2,.399,1.113);
  box(m.iron,0,h+.136,.186,.737,.173,.694,.026);
  box(m.lit,0,h+.032,.452,.59,.036,.146);
  plane(amber,0,h-.106,.54,1.42,.55);
}

function rearPanel(k,title) {
  const {at,m,box,sign,cylinder}=k;
  at(0,0,-.364,Math.PI,()=>{
    sign(title,0,1.885,.004,.923);
    for(const s of sides){
      for(const y of [.411,1.244,2.08])cylinder(m.brass,.541*s,y,.011,.031,.028,half,6);
      for(let i=0;i<8;i++){
        const y=.65+i*.118;
        box(m.black,.238*s,y,.01,.418,.056,.029);
        box(m.brass,.238*s,y+.032,.013,.433,.023,.048);
      }
    }
  });
}

function operator(k) {
  const {m,at,box,cylinder,ring,ball,curve,rod,sign}=k;
  frame(k,'SOUTH SUMP');
  box(m.black,0,1.378,.405,.828,1.25,.193,.059);
  for(const s of sides) {
    cylinder(m.brass,.192*s,1.761,.512,.154,.062,half);
    ball(m.brass,.192*s,1.761,.523,.131);
    cylinder(m.bright,.192*s,1.761,.655,.021,.027,half,8);
  }
  ball(m.bright,0,1.813,.552,.036);
  rod(m.brass,[0,1.81,.55],[0,1.671,.515],.013);
  // A worn rotary dial below the twin bells.
  at(0,1.096,.52,0,()=>{
    cylinder(m.brass,0,0,0,.236,.074,half,36);
    ring(m.bright,0,0,.037,.23,.012);
    cylinder(m.black,0,0,.041,.198,.018,half,32);
    sign('17',0,0,.053,.392,.392,'rotary');
    ring(m.brass,0,0,.06,.097,.012);
    for(let i=0;i<10;i++){
      const a=.64+i*.52,x=.152*Math.cos(a),y=.152*Math.sin(a);
      ring(m.brass,x,y,.062,.032,.006,0,14);
    }
    rod(m.bright,[.213,-.069,.04],[.145,-.064,.085],.015);
  });
  // Receiver handle, flared ear cups, cradle and a cloth-wrapped cord.
  rod(m.brass,[-.32,1.347,.48],[-.546,1.347,.597],.037);
  rod(m.black,[-.476,1.14,.557],[-.476,1.624,.557],.045,16);
  for(const y of [1.137,1.617]){
    ball(m.black,-.476,y,.557,.073);
    cylinder(m.black,-.476,y,.607,.103,.162,half,18,.125);
    ring(m.brass,-.476,y,.687,.111,.011);
    cylinder(m.black,-.476,y,.694,.081,.025,half);
    cylinder(m.brass,-.476,y,.71,.069,.011,half);
    for(let j=0;j<=8;j++){
      const a=j*Math.PI/4,r=j===8?0:.042;
      cylinder(m.black,-.476+r*Math.cos(a),y+r*Math.sin(a),.716,.011,.008,half,8);
    }
  }
  curve(m.black,[[-.475,1.12,.52],[-.618,.873,.58],[-.676,.706,.563],[-.565,.457,.541],
    [-.226,.374,.51],[.166,.56,.412]],.016,30);
  cylinder(m.brass,.166,.56,.385,.047,.094,half);
  box(m.oak,.062,.706,.47,1.18,.061,.422,.022);
  box(m.brass,.062,.68,.67,1.19,.045,.03);
}

function handwheel(k,x,y,z,r,mat) {
  const {m,at,ring,cylinder,rod}=k;
  at(x,y,z,0,()=>{
    cylinder(m.brass,0,0,-.084,.081,.245,half);
    ring(mat,0,0,0,r,.031,0,36);
    for(let i=0;i<6;i++){
      const a=i*Math.PI/3+.18;
      rod(mat,[0,0,0],[r*Math.cos(a),r*Math.sin(a),0],.018);
    }
    cylinder(m.bright,0,0,.04,.056,.055,half,6);
  });
}

function pressure(k,electric) {
  const {m,box,rod,cylinder,ring,curve}=k;
  frame(k,electric?'MAINS':'TIDE HEIGHT');
  box(m.green,0,1.48,.379,1.048,1.09,.066,.048);
  gauge(k,0,1.512,.414,.367,electric?'VOLTS':'FEET',-.81);
  for(const s of sides){
    const x=.548*s;
    rod(m.brass,[x,.32,.391],[x,1.962,.391],.049,12);
    for(const y of [.36,1,1.91])cylinder(m.bright,x,y,.391,.066,.071);
    ring(m.brass,.282*s,.754,.412,.101,.021);
    cylinder(m.black,.282*s,.754,.415,.082,.073,half);
    cylinder(s<0?m.red:m.lit,.282*s,.754,.458,.041,.03,half);
    curve(m.black,[[.282*s,.754,.49],[.329*s,.488,.54],[.214*s,.344,.47],[0,.395,.425]],.017);
  }
}

function cutout(k,electric) {
  const {m,box,cylinder,rod,ring}=k;
  frame(k,electric?'CUTOUT':'SEA GATE');
  if(electric){
    box(m.iron,0,1.24,.385,1.11,1.425,.083,.023);
    for(let i=-1;i<=1;i++){
      const x=i*.349;
      for(const y of [.822,1.56]){
        cylinder(m.ivory,x,y,.48,.132,.102,half);
        for(let j=0;j<3;j++)cylinder(m.ivory,x,y,.548+.056*j,.079-.008*j,.037,half);
        cylinder(m.brass,x,y,.691,.065,.133,half);
      }
      rod(m.brass,[x,.83,.731],[x,1.442,.909],.036,6);
    }
    rod(m.black,[-.48,1.446,.91],[.48,1.446,.91],.063,14);
    for(const s of sides)rod(m.bright,[s*.43,1.446,.91],[s*.458,1.446,.91],.066,14);
  } else {
    cylinder(m.iron,0,.841,.472,.175,1.68);
    for(const y of [.284,.86,1.37])cylinder(m.brass,0,y,.472,.232,.08);
    cylinder(m.iron,0,1.108,.655,.276,.27,half);
    ring(m.brass,0,1.108,.792,.253,.037);
    handwheel(k,0,1.108,.94,.43,m.red);
    gauge(k,0,1.756,.383,.205,'LB / IN²',.43);
  }
}

function recordShelf(k,drawers,flags) {
  const {m,box,sign,ball,rod}=k;
  frame(k,drawers?'ACCOUNTS':'DUTY REGISTER');
  if(drawers){
    const entries=['A · B','C · D','E · G','H · J','K · L','M · O','P · R','S · U','V · W','X · Z','LEDGER','PETTY CASH'];
    for(const s of sides)for(let i=0;i<6;i++){
      const y=.425+.283*i;
      box(m.black,.311*s,y,.363,.615,.27,.038);
      box(m.oak,.311*s,y,.385,.585,.25,.046,.012);
      box(m.brass,.311*s,y+.05,.415,.283,.095,.019);
      sign(entries[(5-i)*2+(s>0?1:0)],.311*s,y+.05,.427,.252,.07);
      rod(m.brass,[.311*s-.073,y-.039,.469],[.311*s+.073,y-.039,.469],.018);
      for(const dx of [-.074,.074])rod(m.brass,[.311*s+dx,y-.039,.4],[.311*s+dx,y-.039,.469],.017);
    }
    return;
  }
  for(const y of [.331,.946])box(m.brass,0,y,.499,1.321,.067,.362);
  for(let i=0;i<8;i++) {
    const x=-.53+i*.151;
    const h=.392+(i%3)*.046;
    box([m.green,m.red,m.black,m.oak][i%4],x,.367+h/2,.498,.137,h,.267,.022);
    for(const offset of [.402,.47])box(m.brass,x,offset,.635,.134,.018,.009);
  }
  const label={rent:'NELL WARD',receipt:'ODA VENN',living:'TEO VENN'}[flags.archive] || 'NIGHT SHIFT';
  box(m.black,0,1.472,.389,1.116,.886,.06,.024);
  sign(label,0,1.462,.427,.942,.659,'paper');
  for(const x of [-.412,.412])ball(m.brass,x,1.744,.435,.023);
}

export function register(k,role,flags) {
  if(role==='phone')operator(k);
  else if(role==='mains'||role==='tide')pressure(k,role==='mains');
  else if(role==='valve'||role==='cutout')cutout(k,role==='cutout');
  else recordShelf(k,role==='drawers',flags);
}

export function switchboard(k) {
  const {m,box,cylinder,rod,ball,sign,curve,ring,plane,amber,shadow}=k;
  shadow(0,0,6,3.26);
  box(m.iron,0,1.76,0,4.84,3.52,1.17,.059);
  box(m.black,0,.155,.068,5,.31,1.398,.053);
  box(m.iron,0,5.437,-.284,4.682,.232,.894,.032);
  box(m.brass,0,5.428,.174,4.549,.066,.033);
  for(const h of [.32,2.473,3.393])box(m.brass,0,h,.599,4.85,.072,.083);
  sign('DISTRIBUTION',0,2.95,.613,2.61);
  for(let i=0;i<3;i++){
    const x=(i-1)*1.47;
    const name=['SOUTH SUMP','SIGNAL TOWER','FERRY BERTH'][i];
    box(m.green,x,1.357,.609,1.36,2.04,.074,.038);
    for(const sx of sides){
      box(m.brass,x+sx*.656,1.374,.645,.032,2.088,.033);
      for(const y of [.431,1.31,2.286])cylinder(m.bright,x+sx*.653,y,.669,.019,.034,half,8);
      rod(m.brass,[x+.284*sx,3.52,0],[x+.284*sx,5.4,0],.056,12);
      for(const y of [3.62,4.25,5.26])cylinder(m.ivory,x+.284*sx,y,0,.135,.095);
    }
    gauge(k,x,1.903,.658,.329,'VOLTS',(i-1)*.74);
    sign(name,x,1.35,.663,1.067);
    cylinder(m.black,x,.92,.72,.232,.149,half,32);
    ring(m.brass,x,.92,.806,.208,.041,0,36);
    ring(m.bright,x,.92,.834,.158,.016);
    cylinder(m.iron,x,.92,.833,.12,.027,half);
    cylinder(m.black,x,.92,.847,.093,.02,half);
    for(const dx of [-.489,.489]) {
      ball(m.ivory,x+dx,1.912,.678,.058);
      ball(m.red,x+dx,1.691,.678,.049);
    }
  }
  box(m.green,0,.409,.77,4.34,.122,.639,.017);
  // The cloth lead hangs from the live feed to its unconnected brass jack.
  cylinder(m.brass,-2.282,1.972,.623,.106,.093,half);
  cylinder(m.black,-2.282,1.972,.689,.079,.061,half);
  ball(m.black,-2.282,1.972,.735,.061);
  ring(m.bright,-2.282,1.972,.672,.092,.012);
  curve(m.black,[[-2.282,1.972,.735],[-2.281,1.921,.791],[-2.193,1.325,.945],[-2.045,.354,1.207],[-1.429,.15,1.293],
    [-.943,.424,1.219],[-.72,.535,.94],[-.404,.536,.914]],.047,42);
  rod(m.black,[-.404,.536,.914],[.08,.536,.914],.076,16);
  rod(m.brass,[.08,.536,.914],[.4,.536,.914],.039,16);
  for(const x of [-.342,.068,.339])rod(m.bright,[x,.536,.914],[x+.033,.536,.914],x>.3?.05:.08,16);
  for(const x of [-1.54,0,1.54]){
    box(m.green,x,2.49,.846,1.38,.153,.54,.032);
    box(m.lit,x,2.411,.961,.981,.012,.25);
    plane(amber,x,2.281,1.134,1.54,.715);
  }
  k.light(0,2.35,1.37,3.3,4);
}
