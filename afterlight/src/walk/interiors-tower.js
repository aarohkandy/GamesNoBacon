import * as T from 'three';

const half = Math.PI / 2;

function vestibule({m,box,post,shade}) {
  // Carry the cabin boards and enamel walls behind the operator into the lift lobby.
  box(m.case,0,-.05,5.67,6.24,.1,3.44);
  box(m.paint,0,3.24,5.698,6.22,.16,3.396);
  box(m.paint,0,1.62,7.36,6.25,3.24,.154);
  box(m.brass,0,.002,3.95,6.04,.005,.024);
  for(const s of [-1,1]) {
    box(m.paint,s*3.07,1.62,5.687,.138,3.24,3.404);
    for(const y of [.091,1.024,3.061]) {
      box(m.case,s*2.956,y,2.896,.105,.152,8.713,.008);
      box(m.brass,s*2.901,y+.05,2.896,.009,.009,8.716);
    }
    for(let i=0;i<13;i++) {
      const z=-1.12+i*.676;
      box(m.case,s*2.972,.537,z,.064,.812,.65,.009);
      if(i%3===0) box(m.case,s*2.967,2.04,z,.076,1.968,.088,.009);
    }
    box(m.case,s*1.957,.543,7.24,2.01,1.086,.117);
    box(m.case,s*.874,1.366,7.18,.151,2.732,.211,.018);
    box(m.black,s*.403,1.28,7.242,.796,2.56,.122);
    box(m.case,s*.404,.611,7.168,.734,1.1,.049,.009);
    box(m.glow,s*.404,1.865,7.166,.62,.982,.022);
    for (const j of [-1,0,1]) box(m.brass,s*(.404+j*.155),1.865,7.143,.019,1.008,.032);
    for (const y of [1.603,2.108]) box(m.case,s*.404,y,7.141,.67,.049,.033);
    post(m.brass,.153*s,1.102,7.122,.041,.113,half);
  }
  box(m.case,0,2.667,7.156,1.867,.154,.192,.014);
  shade(-.446,2.675,3.92,3.17,6.98,5.33);
  shade(1.77,2.651,5.967,3.17,3.31,3.98);
}

function exchange({m,box,post,add,wire,finish,lit,print}) {
  const x=2.086, z=2.245;
  box(m.case,x,1.098,z,1.49,2.196,.51,.036);
  box(m.black,x,1.525,z+.246,1.408,1.217,.075,.018);
  box(m.paint,x,1.522,z+.279,1.338,1.159,.03,.013);
  box(m.case,x,.886,z+.298,1.557,.087,.366,.021);
  box(m.brass,x,.879,z+.48,1.489,.011,.004);
  for (const s of [-1,1]) {
    box(m.brass,x+s*.686,1.525,z+.289,.014,1.164,.015);
    box(m.paint,x+s*.348,.439,z+.249,.654,.717,.044,.007);
    post(m.brass,x+s*.092,.669,z+.279,.027,.046,half);
    for(let j=0;j<8;j++) box(m.black,x+s*.346,.179+.035*j,z+.274,.458,.015,.01);
  }
  const labels=print(768,82,c=>{
    c.fillStyle='#d8c69b';
    c.fillRect(0,0,768,82);
    c.fillStyle='#231d16';
    c.font='bold 36px serif';
    c.textAlign='center';
    ['CITY','CALLS','GATES'].forEach((label,i)=>c.fillText(label,128+i*256,54));
  });
  add(labels,new T.PlaneGeometry(1.284,.137),x,1.947,z+.306);
  const cords=[finish(0xba2717),finish(0x138d5a),finish(0x191617)];
  const pilots=[lit(0xff5025),lit(0x73ff91),m.glow];
  for (const [i,cord] of cords.entries()) {
    const a=x+(i-1)*.428;
    for (let j=0;j<3;j++) {
      const b=a+(j-1)*.116;
      post(m.brass,b,1.814,z+.302,.031,.021,half);
      post(j===1?pilots[i]:m.black,b,1.814,z+.316,.021,.025,half);
      for (let row=0;row<4;row++) {
        const y=1.684-.116*row;
        post(m.brass,b,y,z+.302,.038,.031,half);
        post(m.black,b,y,z+.319,.024,.009,half);
      }
    }
    const h=1.684-i*.116;
    post(m.steel,a-.116,h,z+.372,.024,.149,half);
    post(cord,a-.116,h,z+.388,.029,.083,half);
    post(m.steel,a+.116,1.336,z+.361,.027,.111,half);
    wire(cord,.016,[[a-.116,h,z+.425],[a-.119,h-.035,z+.5],
      [a-.083,1.093-i*.054,z+.527],[a+.047,1.056-i*.043,z+.509],
      [a+.117,1.267,z+.476],[a+.116,1.336,z+.407]]);
    for(let j=-1;j<=1;j++) post(j===0?cord:m.brass,a+.114*j,.97,z+.381,.026,.082);
  }
}

function recorder({m,box,post,ring,wire,bench,shade,finish}) {
  const x=-2.364, z=1.412;
  bench(x,z,1.063,.825,.943);
  box(m.paint,x,1.053,z,.993,.216,.719,.029);
  box(m.black,x,1.164,z,.967,.028,.691,.012);
  box(m.brass,x,1.05,z+.357,.918,.109,.014,.004);
  for(let j=0;j<7;j++) post(j===0?m.glow:m.black,x-.295+j*.099,1.05,z+.379,.029,.042,half);
  post(m.steel,x-.071,1.195,z,.308,.036);
  const wax=finish(0x34261c,.21,.265);
  post(wax,x-.071,1.222,z,.297,.025);
  for (const r of [.103,.116,.153,.224,.273,.285]) ring(m.black,x-.071,1.234,z,r,.0016,half);
  post(m.brass,x-.071,1.236,z,.091,.005);
  post(m.steel,x-.071,1.25,z,.009,.035);
  post(m.brass,x+.32,1.259,z-.17,.067,.166);
  wire(m.brass,.018,[[x+.32,1.336,z-.17],[x+.331,1.391,z-.129],
    [x+.282,1.396,z+.017],[x+.134,1.337,z+.186]]);
  post(m.steel,x+.134,1.313,z+.186,.044,.073);
  post(m.black,x+.134,1.261,z+.186,.003,.038,0,.009);
  shade(x,2.254,z,3.17,1.61,2.57);
}

function booth({m,add,box,post,ring,wire,bench,print,light}) {
  bench(0,-.619,1.779,1.094,.887);
  box(m.paint,0,.89,-.589,1.68,.012,.918,.006);
  // Match the reflection already painted into the rain shader on the panes.
  post(m.brass,.75,.917,-.33,.106,.046);
  wire(m.brass,.012,[[.75,.933,-.33],[.75,1.345,-.33],[.75,1.439,-.245],[.75,1.417,-.082]]);
  post(m.paint,.75,1.388,-.082,.131,.094,0,.043);
  post(m.glow,.75,1.335,-.082,.124,.014);
  ring(m.brass,.75,1.341,-.082,.13,.005,half);
  light(.681,1.269,-.074,1.03,2.272);

  // Suspended ribbon microphone, with a cloth lead back to the relay.
  post(m.black,-.326,.921,-.464,.138,.047);
  post(m.brass,-.326,1.059,-.464,.019,.232);
  ring(m.brass,-.326,1.32,-.464,.162,.013);
  box(m.black,-.326,1.32,-.464,.135,.218,.091,.041);
  for(let i=-4;i<=4;i++) box(m.steel,-.326,1.32+.019*i,-.417,.127,.008,.012,.004);
  for(const s of [-1,1]) for(const t of [-1,1]) wire(m.steel,.003,[
    [-.326+s*.057,1.32+t*.079,-.464],[-.326+s*.126,1.32+t*.103,-.464],
  ]);
  wire(m.black,.008,[[-.326,.962,-.464],[-.49,.907,-.387],[-.63,.907,-.584],[-.531,.947,-.856]]);
  box(m.case,-.234,.986,-.922,.968,.179,.298,.013);
  for(const x of [-.611,-.498,-.385,-.272,-.159,-.046,.067]) post(m.brass,x,.988,-.759,.031,.066,half);

  const order=print(480,640,c=>{
    c.fillStyle='#ede0bc';
    c.fillRect(0,0,480,640);
    c.fillStyle='#302c23';
    c.textAlign='center';
    c.font='bold 25px serif';
    c.fillText('OFFICE OF WORKS',240,68);
    c.fillRect(37,88,406,3);
    c.font='bold 49px serif';
    c.fillText('LOW BELL',240,172);
    c.font='27px serif';
    c.fillText('Flood order',240,225);
    c.fillStyle='#8f3424';
    c.strokeStyle='#8f3424';
    c.lineWidth=4;
    c.strokeRect(133,281,214,79);
    c.font='bold 32px serif';
    c.fillText('SEA GATE',240,332);
    c.textAlign='left';
    c.fillStyle='#342e25';
    c.font='22px serif';
    c.fillText('Director',35,472);
    c.fillText('Witness',35,564);
    c.fillRect(142,475,297,2);
    c.fillRect(142,565,297,2);
    c.font='italic 45px cursive';
    c.fillText('Ines',173,469);
  });
  add(order,new T.PlaneGeometry(.367,.49),.315,.899,-.417,-half,-.092);
  post(m.black,.549,.907,-.412,.009,.237,half);
  post(m.brass,.549,.907,-.279,.002,.038,half,.009);
  ring(m.brass,.549,.907,-.476,.01,.002);
}

export function dressTower(kit) {
  vestibule(kit);
  exchange(kit);
  recorder(kit);
  booth(kit);
}
