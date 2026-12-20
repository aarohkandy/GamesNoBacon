// Folded sheets are stitched into the same skin as the body. Dimensions
// are in metres with -Z toward the front. The bright edges are worn fabric.
const rubber = 0x202933, ink = 0x111b27, canvas = 0x38434b, stitching = 0x998f7d;

export function chestRig({torso, root}, {kit, rescue, loft, patch, tape}) {
  // The vest panel curves into the armpits. Both straps run across the
  // shoulder, flatten against the buckle, then spread under the carrier.
  patch(torso, ink, [
    [[-.16,.302,-.143,.64],[0,.302,-.179,.86],[.16,.302,-.143,.63]],
    [[-.166,.383,-.138],[0,.396,-.181],[.166,.379,-.138]],
    [[-.134,.46,-.134,.66],[0,.476,-.159,.78],[.134,.46,-.134,.68]]
  ]);
  for (const s of [-1,1]) {
    const row = (x,y,z,w,bulge,dye=1) => [-1,0,1].map(k=>[
      s*x + k*w/2, y - s*k*.003, z + s*k*.008 - (1-k*k)*bulge, dye * (1-.14*k*k)
    ]);
    patch(torso, kit.webbing, [
      row(.124,.305,-.163,.062,.008,.52), row(.142,.389,-.158,.065,.007),
      row(.133,.442,-.157,.056,.005,.81), row(.126,.475,-.148,.059,.004,1.14),
      row(.12,.513,-.117,.061,.007), row(.121,.541,-.071,.065,.005,1.08),
      row(.124,.548,.002,.068,.004), row(.123,.523,.101,.06,.004,.72)
    ]);
    if (!rescue) {
      tape(torso,stitching,[[s*.148,.439,-.158],[s*.144,.48,-.142],[s*.141,.51,-.117]],.003,true);
      tape(torso,rubber,[[s*.103,.453,-.164],[s*.124,.451,-.167],[s*.158,.448,-.154]],.022,true);
      tape(torso,0xaaa48c,[[s*.103,.457,-.166],[s*.124,.455,-.169],[s*.158,.452,-.156]],.006,true);
    }
    // A loaded bellows pocket. The pointed bottom sags toward the belt.
    // Its lid sits over the gathered neck and projects above the turnout.
    const x=s*.124;
    const gusset = (y,depth,w,rise,light) => [-1,-.77,0,.77,1].map(k=>[
      x+k*w, y+.005*k*k+s*k*rise,
      depth + .044*k**8 + .007*k*k + .006*s*k, light*(1-.32*k*k)
    ]);
    patch(torso,kit.panel,[
      gusset(.17,-.126,.036,.005,.53),gusset(.18,-.177,.044,.005,1.1),
      gusset(.212,-.186,.049,-.002,.98),gusset(.228,-.179,.047,-.005,.7),
      gusset(.26,-.187,.048,-.002,.98),gusset(.306,-.177,.044,.002,.83)
    ]);
    patch(torso,kit.webbing,[
      gusset(.251,-.194,.049,.001,.69),gusset(.26,-.199,.049,.001,1.13),
      gusset(.303,-.191,.048,.003,.93),gusset(.323,-.15,.044,.004,1.08)
    ]);
    tape(torso,rubber,[[x,.218,-.187],[x,.239,-.201],[x,.266,-.204],[x,.295,-.196]],.025,true);
    tape(torso,0x887961,[[x-.015,.239,-.203],[x+.015,.239,-.203]],.009,true);

    // Round the hip holster against the belt, with a compressed opening
    // and a folded pull tab. The bottom hooks back in towards the body.
    loft(root,kit.panel,[
      [-.044,.039,.092,s*.174,.031,0,.63],[-.032,.066,.112,s*.179,.039],
      [.038,.071,.121,s*.18,.042,.003],[.046,.066,.113,s*.178,.04,0,.62],
      [.063,.076,.122,s*.177,.04,0,1,0,kit.webbing],[.086,.05,.11,s*.17,.04]
    ],6,.52);
    patch(root,kit.highlight,[
      [[s*.214,.052,.04-s*.034],[s*.214,.052,.04+s*.034]],
      [[s*.211,.063,.04-s*.034],[s*.211,.063,.04+s*.034]]
    ]);
  }
}

// Inward thumb meets the grip above four curved knuckles. The index sits
// higher on the firing hand. The support thumb extends along the fore-end.
export function glove(hand, s, {patch,loft}) {
  const glove = 0x333839, leather = 0x474a47, grip = 0x222526;
  loft(hand,grip,[
    [-.05,.068,.068,0,.006,0,.61],[-.034,.082,.085,0,.006],
    [.014,.092,.096,0,.006],[.036,.086,.09,0,.004],[.047,.064,.07,0,.001]
  ],8,.8);
  // Pinched fingertips wrap back towards the grip. Skin the visible
  // curved front only. The palm closes the underside between the fingers.
  for (let digit=0;digit<4;digit++) {
    const index=digit===0;
    const centre=.033-digit*.021;
    const width=[.043,.045,.042,.036][digit];
    const tip=s>0 && index ? .012 : 0;
    const offsets=[-.98,-.58,.06,.73,1];
    const finger=(h,curve,shade)=>offsets.map(k=>{
      const reach=(1-k*k);
      return [s*k*width,centre+h+.003*k+.19*tip*reach,
        -.025-(.019+.003*reach+tip)*reach-.012*k-curve,shade*(.84+.19*reach)];
    });
    const rows=[finger(-.01,.002,.52),finger(-.005,.011,.95),
      finger(.004,.012,1.17),finger(.01,.003,.74)];
    if (s<0) for(const r of rows) r.reverse();
    patch(hand,index?leather:glove,rows);
  }
  loft(hand,leather,[
    [.003,.021,.041,-s*.027,.018], [.019,.034,.066,-s*.037,.008],
    [.033,.031,.074,-s*.036,-.011],[.044,.017,.049,-s*.028,-.024]
  ],6,.83);
  const pad=(y,x,w,shade)=>[-1,0,1].map(k=>[s*(x-.008*k*k),y-.004*k*k,
    .003+s*k*w,shade*(1-.28*k*k)]);
  patch(hand,leather,[pad(-.032,.044,.03,.6),pad(-.024,.051,.04,.96),
    pad(.015,.052,.043,1.12),pad(.029,.045,.031,.68)]);
  patch(hand,grip,[pad(-.016,.053,.031,.87),pad(.008,.054,.033,1.05)]);
}

// A bias-cut cuff sits over the wrist. Its seam and pull face away from
// the forearm so the two layers can be read when the hands are together.
export function gauntlet(lower,s,{loft,patch,kit}) {
  loft(lower,rubber,[
    [-.294,.091,.092,0,0,0,.74],[-.279,.105,.108,0,0,.002,1.28],
    [-.254,.114,.118,0,0,.003,.86,-s*.004],[-.229,.129,.135,0,0,.002,1.1,s*.006],
    [-.208,.128,.13,0,0,.002,.67,s*.007,kit.webbing]
  ],8,.85,true);
  const band = (y,x,w,shade=1) => [-1,-.58,0,.58,1].map(k=>[
    s*(x-.026*k*k), y + s*k*.009, .004+s*k*w,shade*(1-.24*k*k)
  ]);
  patch(lower,canvas,[band(-.265,.059,.045,.73),band(-.25,.067,.056,1.11),
    band(-.222,.071,.059,1),band(-.214,.065,.051,.74)]);
  patch(lower,kit.shade,[band(-.253,.069,.034),band(-.232,.071,.04)]);
}

// The rubber welt and tread use the same outline. Keep a straight heel,
// broaden the ball and roll the toe inward. Laces follow the tongue.
export function boot(foot,s,{kit,loft,tape}) {
  const last=(p,side,front)=>{
    p.x += .007*s*(.6-front*front);
    p.x *= 1+.09*front;
    p.y += .008*Math.max(0,front)**8;
  };
  loft(foot,ink,[
    [-.091,.129,.276,0,-.054],[-.078,.141,.298,0,-.059,0,.84],
    [-.064,.149,.304,0,-.061,0,1,0,0x5c554b],[-.047,.146,.296,0,-.06]
  ],10,.62,false,last);
  loft(foot,rubber,[
    [-.05,.15,.298,0,-.057],[-.008,.145,.284,0,-.059,0,1.24],
    [.013,.143,.223,0,-.034,0,.88],[.039,.134,.175,0,-.009],
    [.081,.136,.158,0,.001,0,.79],[.105,.14,.15,0,.002,0,1.09,0,kit.shade]
  ],10,.7,true,last);
  for (let i=0;i<3;i++) {
    const y=.014+i*.014;
    const z=[-.145,-.12,-.101,-.094];
    for (const k of [-1,1]) {
      tape(foot,k===1 ? 0x736c5f : 0x54514c,[
        [-k*.038,y,z[i]+.008],[0,y+.007,(z[i]+z[i+1])/2-.005-k*.001],[k*.038,y+.014,z[i+1]+.009]
      ],.005,true);
    }
  }
  tape(foot,kit.webbing,[[-.041,-.019,.079],[0,-.024,.086],[.041,-.02,.079]],.009);
}
