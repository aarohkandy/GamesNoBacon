// Longitudinal profiles from tail to nose in metres. The shoulders lift the
// front of the body clear of the deck. Sleeping animals rest the lower jaw
// on the boards and tuck their foreflippers back over their flanks.
const upright=[
  [-1.048,.139,.039,.051,0],[-.923,.171,.161,.109,0],
  [-.772,.199,.209,.174,0],[-.545,.239,.26,.235,0],
  [-.245,.311,.31,.315,0],[-.038,.34,.325,.343,0],
  [.132,.403,.341,.377,.04],[.246,.57,.32,.32,.15],
  [.318,.74,.257,.264,.36],[.357,.91,.205,.202,.64],
  [.384,1.012,.18,.182,.87],[.431,1.101,.175,.192,1],
  [.481,1.131,.169,.189,1],[.538,1.144,.163,.178,1],
  [.589,1.126,.151,.156,1],[.623,1.111,.138,.122,1],
  [.648,1.095,.125,.111,1],[.736,1.071,.099,.084,1],
  [.767,1.076,.072,.049,1],[.781,1.081,.024,.018,1]
]
const resting=[
  [-1.03,.116,.043,.025,0],[-.931,.139,.14,.091,0],
  [-.751,.18,.189,.162,0],[-.532,.234,.258,.231,0],
  [-.267,.272,.288,.268,0],[.034,.286,.318,.28,0],
  [.26,.312,.322,.301,.02],[.462,.294,.283,.289,.19],
  [.61,.251,.237,.245,.45],[.764,.221,.206,.201,.81],
  [.883,.196,.17,.171,1],[.971,.178,.166,.165,1],
  [1.067,.13,.131,.119,1],[1.152,.103,.104,.091,1],
  [1.184,.094,.069,.053,1],[1.195,.096,.032,.024,1]
]

function body(mesh,profile,tint,n){
  let prior=null
  for(let i=0;i<profile.length;i++){
    const [z,y,rx,ry,weight]=profile[i],ring=[]
    const [z0,y0]=profile[Math.max(0,i-1)]
    const [z1,y1]=profile[Math.min(profile.length-1,i+1)]
    const slope=Math.atan2(y1-y0,z1-z0)
    const rise=Math.sin(slope),run=Math.cos(slope)
    for(let j=0;j<n;j++){
      const a=2*Math.PI*j/n,h=Math.sin(a),r=Math.cos(a)
      const level=Math.max(.016,y+ry*h*run)
      const tone=.94+.15*h+.09*Math.sin(2.4*i+.43*j)
      const contact=.52+.48*Math.min(1,level*5.3)
      const u=.023+.886*i/(profile.length-1)
      ring.push(mesh.vertex(rx*r,level,z-ry*h*rise,tint,tone*contact,weight,u,.119+h*.094))
    }
    if(prior)mesh.skin(prior,ring)
    prior=ring
  }
}

// Sweep each paired flipper through its own flattened cross-sections.
// The first two broad shoulders support the animal. The hind feet splay.
function fins(mesh,tint,s,awake,n){
  const fore=awake?[
    [.205,.48,.173,.125,.16],[.351,.274,.179,.085,.129],
    [.433,.148,.135,.059,.12],[.508,.073,.085,.04,.123],[.549,.052,.015,.032,.128],
    [.63,.049,-.106,.026,.087],[.684,.038,-.225,.018,.02]
  ]:[
    [.176,.313,.19,.073,.192],[.289,.166,.116,.067,.132],
    [.36,.085,-.02,.05,.14],[.42,.039,-.19,.027,.12],
    [.482,.034,-.41,.021,.024]
  ]
  let last=null
  for(let i=0;i<fore.length;i++){
    const [x,y,z,w,d]=fore[i],ring=[]
    const [x0,y0]=fore[Math.max(0,i-1)]
    const [x1,y1]=fore[Math.min(fore.length-1,i+1)]
    const a=Math.atan2(y1-y0,x1-x0)
    for(let j=0;j<n;j++){
      const k=s*Math.PI*2*j/n,r=w*Math.cos(k)
      ring.push(mesh.vertex((x-r*Math.sin(a))*s,y+r*Math.cos(a),z+d*Math.sin(k),tint,.69-.04*i))
    }
    if(last)mesh.skin(last,ring)
    last=ring
  }
  last=null
  for(const [x,y,z,w,h] of [[.05,.141,-.928,.093,.074],[.105,.082,-1.048,.079,.047],
    [.149,.046,-1.178,.103,.037],[.21,.041,-1.307,.117,.021],[.258,.031,-1.406,.039,.015]]){
    const ring=[]
    for(let j=0;j<n;j++){
      const a=s*Math.PI*2*j/n
      ring.push(mesh.vertex(s*(x+w*Math.cos(a)),y-h*Math.sin(a),z,tint,.58-.11*Math.sin(a)))
    }
    if(last)mesh.skin(last,ring)
    last=ring
  }
}

function face(mesh,awake,tint,rich,low){
  const [y,z]=awake?[1.076,.794]:[.094,1.219]
  const nose=0x231d1a,muzzle=rich?0x8f7154:0xb79a6f
  const {oval,vertex,quad}=mesh
  oval(0,y-.019,z-.041,.106,.066,.072,muzzle,1,low?7:12)
  oval(0,y+.029,z+.009,.059,.032,.041,nose,1,low?6:10)
  if(!low)oval(0,y-.073,z-.06,.089,.014,.043,0x3b2921,1,7)
  for(const s of [-1,1]){
    const eyeY=y+(awake?.093:.094),eyeZ=z-.158
    const x=awake?.112:.13
    oval(s*x,eyeY,eyeZ,.027,awake?.025:.009,.025,0x1b1614,1,low?5:8)
    if(low)continue
    oval(s*.068,y-.027,z-.062,.051,.051,.066,muzzle,1,7)
    if(awake)oval(s*(x+.014),eyeY+.008,eyeZ+.018,.006,.006,.006,0xfdf7de,1,4)
    oval(s*(x+.061),y+.05,z-.345,.021,.039,.022,tint,1,6)
    for(let j=0;j<7;j++){
      const height=y-.038+.007*j
      const a=vertex(s*.105,height,z-.043,0xd7c8ad,.92,1)
      const b=vertex(s*.107,height+.003,z-.045,0xe6d8be,.91,1)
      const c=vertex(s*(.181+.008*j+.011*Math.sin(j*2.66)),height-.038+.008*j,z-.104+.016*j,0xb9a382,1,1)
      quad(a,b,c,c)
    }
  }
}

export function seaLion(mesh,awake,tint,low,rich){
  body(mesh,awake?upright:resting,tint,low?8:15)
  for(const s of [-1,1])fins(mesh,tint,s,awake,low?4:7)
  face(mesh,awake,tint,rich,low)
}
