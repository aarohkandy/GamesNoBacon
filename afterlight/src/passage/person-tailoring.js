// All the layers below are part of the actor's single indexed skin. Positions
// are in metres in the chest's bind pose. A row runs from the inside folded
// edge of a panel to the outside, with one brightness value for the row.
const sides=[-1,1];
const lining=0x302b28, brass=0xb8925c;

function button({rig:{chest},panel,low},x,y,z,r,metal=brass){
  function disc(scale,depth,color) {
    const rows=[];
    const n=low ? 4 : 6;
    for(let i=0;i<=n;i++){
      const a=i*Math.PI/n;
      const half=(i===n?0:Math.sin(a))*scale*r;
      const h=y-Math.cos(a)*scale*r;
      const d=z+depth-.0013*Math.cos(a);
      rows.push([x-half,h,d,x+half,h,d,.58+.79*i/n]);
    }
    panel(chest,color,rows);
  }
  disc(1.14,-.0007,lining);
  disc(1,.0009,metal);
  if(!low)disc(.52,.0013,0x816342);
}

// A canvas edge rolls back over itself. Keep the dark reveal visible under
// the roll and let the facing flatten out towards the shoulder seam.
function facing({rig:{chest},panel,low},rows,cloth,edge) {
  const sample=([x,y,z,a,b,c],t,rise)=>[x+(a-x)*t,y+(b-y)*t,z+(c-z)*t+rise];
  function strip(color,t0,t1,start,end,shade) {
    panel(chest,color,rows.map(row=>[
      ...sample(row,t0,start),...sample(row,t1,end),shade*row[6],
    ]));
  }
  strip(cloth,-.028,0,-.001,.001,.62);
  strip(edge,0,.032,.001,.0025,.96);
  strip(cloth,.032,.23,.0025,.004,1.09);
  // The thread lies in the return fold itself. Integrating it into the
  // surface keeps it continuous even on the foreshortened far shoulder.
  if(low)strip(cloth,.23,.962,.004,0,1);
  else {
    strip(cloth,.23,.864,.004,.001,1);
    strip(edge,.864,.886,.001,.001,.92);
    strip(cloth,.886,.962,.001,0,.96);
  }
  strip(cloth,.962,1,0,-.002,.84);
  strip(cloth,1,1.025,-.002,-.005,.59);
}

function wool({rig:{chest},profile,panel,low},look) {
  const color=look.older?0xa59a85:look.skipper?0x423e34:0x33373b;
  const n=low?14:22;
  // A turned welt follows the neck and dips below the chin.
  profile(chest,color,[[1.385,.073,.075,0,.023,.68],[1.424,.071,.071,0,.015,.89,.002],
    [1.445,.07,.071,0,.009,.84,.001],[1.454,.074,.076,0,.009,1.19,.001],
    [1.466,.07,.072,0,.009,.92,.001],[1.468,.062,.062,0,.009,.54]],n,.9,
    (p,a,b)=>{p[1]-=.021*Math.max(b,0)**2+.003*a;});
  const rows=[
    [1.208,.024,.154,.005,.62],
    [1.263,.051,.157,.009,.87],
    [1.316,.069,.157,.011,1.02],
    [1.36,.078,.146,.012,.84],
    [1.401,.072,.123,.014,1.04],
    [1.419,.065,.103,.013,.88],
    [1.433,.052,.084,.01,.72],
  ];
  // Knit columns disappear beneath the folded plackets. A single wave
  // across their front gives the wool a little slack at the base of the neck.
  const ribs=low?7:15;
  function point(t,row){
    const [y,w,z,bow]=row;
    return [t*w,y+bow*t*t,z-bow*t*t+.002*Math.sin(t*7+y*27)];
  }
  for(let i=0;i<ribs;i++){
    const t=2*i/ribs-1;
    panel(chest,color,rows.map(row=>[
      ...point(t,row),...point(t+2/ribs,row),row[4]*(i%2?.92:1.05),
    ]));
  }
}

export function stormCollar(form,look){
  const {rig:{chest},profile,low}=form;
  const {older,skipper,seam,coat,edge}=look;
  const n=low?14:22;
  const rise=skipper?.024:older?-.017:0;
  // Gather the hood at the back. The inside rim curls down towards the
  // nape, with a shallower stand collar on Ines's wool overcoat.
  profile(chest,coat,[
    [1.327,.105,.069,0,-.083,.6],[1.363,.149,.102,0,-.069,.88,.005],
    [1.408,.15,.113,0,-.055,1.06,.005],[1.426,.142,.119,0,-.048,.84,.006],
    [1.453+rise,.124,.115,0,-.037,1.13,.004,seam],
    [1.468+rise,.111,.113,0,-.029,.97,.004,seam],
    [1.468+rise,.099,.103,0,-.023,.52,.003],[1.416,.069,.081,0,-.021,.46],
  ],n,.94,(p,a,b,r)=>{
    p[1]-=Math.max(0,b)*.058*r/7+.005*a;
    p[2]-=.023*Math.max(0,b)**2;
    if(older)p[0]*=.82;
  });
  wool(form,look);
  for(const s of sides){
    const lean=skipper?.006*s:older?-.003*s:.003*s;
    // Offset the two sides of the zip. The windward flap sits on top.
    const front=[
      [.004*s,1.195,.152,.03*s,1.211,.151,.81],
      [.015*s,1.266,.164,.058*s,1.275,.162,.95],
      [.035*s,1.322,.162,.096*s,1.333,.149,1.05],
      [.052*s,1.362,.152,.127*s,1.378,.129,.98],
      [.066*s,1.392,.129,.112*s,1.388,.115,.66],
    ];
    facing(form,front,older?seam:coat,edge);
    const collar=[
      [.073*s,1.364+lean,.156,.084*s,1.366+lean,.155,.79],
      [.058*s,1.39+lean,.15,.129*s,1.399+lean,.128,1.03],
      [.058*s,1.412+lean,.137,.132*s,1.413,.116,1.11],
      [.059*s,1.427+lean,.122,.126*s,1.429,.101,1.14],
      [.059*s,1.445+lean,.108,.114*s,1.44,.079,1.09],
      [.058*s,1.456+lean,.097,.105*s,1.45,.058,1.04],
      [.061*s,1.464+rise,.048,.106*s,1.458,.021,.93],
      [.065*s,1.448+rise,-.061,.102*s,1.441,-.079,.83],
    ];
    if(older)for(const row of collar)row[0]*=.91;
    facing(form,collar,seam,older?seam:edge);
    button(form,s*.083,1.349+lean,.161,.0069);
  }
}

// Mara wears the mailbag on saddle leather with a brass slide.
// The edge stitching runs through the bend where the strap bears on the coat.
export function mailStrap(form){
  const {panel,rig:{chest},low}=form;
  const rows=[
    [.185,.908,.095,.232,.933,.044,.71],
    [.134,.982,.146,.189,1.017,.097,.86],
    [.055,1.089,.16,.095,1.121,.153,.93],
    [-.026,1.18,.178,.009,1.217,.174,1.03],
    [-.097,1.274,.168,-.061,1.301,.179,.95],
    [-.149,1.346,.121,-.109,1.367,.147,.86],
    [-.165,1.396,.079,-.13,1.418,.091,1.02],
    [-.161,1.413,.027,-.118,1.432,.03,1.08],
    [-.157,1.405,-.037,-.111,1.421,-.044,.86],
    [-.128,1.322,-.108,-.083,1.351,-.131,.72],
  ];
  facing(form,rows,0x563b2c,0x765142);
  if(low)return;
  function band(y0,y1,color,z) {
    panel(chest,color,[
      [-.123+y0,1.319-y0,.156+z,-.072+y0,1.347-y0,.181+z,.78],
      [-.123+y1,1.319-y1,.156+z,-.072+y1,1.347-y1,.181+z,1.21],
    ]);
  }
  band(.017,-.017,0xae8352,.002);
  band(.012,-.012,0x473228,.004);
  band(.002,-.003,0xbb975c,.006);
}

export function placket(form,look,hem){
  const {panel,rig:{chest},low}=form;
  // The placket follows the changing depth of the coat down to its hem.
  const path=[[hem+.013,.195,.66],[.909,.171,.93],[.958,.153,.69],[1.005,.151,.95],
    [1.067,.149,.9],[1.139,.151,1.07],[1.216,.162,.89]];
  const strip=(x,w,offset,color,shade)=>panel(chest,color,path.map(([y,z,f])=>
    [x,y,z+offset,x+w,y,z+offset,f*shade]));
  strip(-.017,.044,-.001,lining,.71);
  strip(-.016,.039,.001,look.coat,1);
  strip(.019,.003,.002,look.seam,1.07);
  if(!low)strip(-.012,.001,.002,look.edge,.86);
  for(const [y,z] of [[.923,.171],[1.014,.154],[1.105,.154],[1.197,.164]])button(form,.004,y,z,.007);
}
