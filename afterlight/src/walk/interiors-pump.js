import * as T from 'three';
import { vennScratches } from '../venn-scratches.js';

const half = Math.PI / 2;
function landing({m,box,post,ring,shade}) {
  // Complete the return wall and landing behind the original camera.
  box(m.wall,0,5.6,9.22,28,19.4,.5);
  box(m.wall,0,15,8.4,30,.65,1.8);
  box(m.black,0,1.48,8.86,2.61,3.06,.24,.06);
  box(m.stripe,0,.009,8.53,2.62,.022,.12);
  for (const side of [-1,1]) {
    const x=side*3.63, door=side*.595;
    box(m.wall,side*13.7,6,8.6,.72,20,1.2);
    box(m.paint,door,1.442,8.733,1.161,2.88,.126,.052);
    post(m.black,door,1.764,8.65,.312,.089,half);
    post(m.glow,door,1.764,8.603,.256,.008,half);
    ring(m.brass,door,1.764,8.609,.277,.031);
    for (let j=-1;j<=1;j++) box(m.case,door+j*.132,1.764,8.589,.017,.519,.023);
    for (const y of [.23,1.234,2.436]) box(m.case,door,y,8.658,1.09,.083,.05,.01);
    post(m.brass,side*.143,.967,8.598,.027,.318);
    for (const y of [.837,1.097]) post(m.brass,side*.143,y,8.639,.026,.105,half);
    box(m.stripe,x,.056,7.124,.08,.112,3.65);
    for (const z of [6.53,7.74,8.93]) {
      post(m.case,x,.57,z,.042,1.14);
      post(m.steel,x,.11,z,.076,.22);
    }
    for (const y of [.54,1.15]) post(m.brass,x,y,7.15,.043,3.62,half);
    for (const d of [2.15,4.9,8.33,11.76]) {
      const a=d*side;
      box(m.case,a,5.6,8.72,.33,19.3,.53);
      post(m.paint,a+side*.372,5.6,8.63,.162,19.3);
      for (const y of [.62,2.9,6,9.1,12.2]) post(m.brass,a+side*.372,y,8.63,.209,.092);
    }
  }
  for (const y of [3.65,8.17,13.14]) box(m.case,0,y,8.8,27.4,.23,.398);
  shade(-1.82,2.91,4.32,14.69,9.2,5.55);
  shade(2.14,2.73,2.83,14.69,6.6,4.8);
  shade(0,3.44,7.68,14.69,8.8,5.6);
}

function teaGauge({root,m,box,post,ring,wire,add,own,finish,print}) {
  const x=-2.633, z=3.603;
  box(m.case,x,.075,z,.57,.15,.558,.025);
  post(m.paint,x,.617,z,.097,1.12);
  for (const y of [.178,.884,1.078]) post(m.brass,x,y,z,.143,.062);
  wire(m.brass,.035,[[x,.63,z],[x-.26,.64,z],[x-.418,.472,z],[x-.418,-.28,z]]);
  post(m.black,x,1.421,z,.326,.25,half);
  ring(m.brass,x,1.421,z+.125,.305,.031);
  const scale=print(384,384,c=>{
    c.fillStyle='#efe1bb';
    c.fillRect(0,0,384,384);
    c.translate(192,192);
    c.fillStyle='#30271c';
    c.textAlign='center';
    for(let i=-25;i<=25;i++) {
      const a=i*.091, big=i%5===0;
      c.save();
      c.rotate(a);
      c.fillStyle=i>16?'#9d3624':'#30271c';
      c.fillRect(-1.5,-174,big?4:2,big?19:10);
      if(big) {
        c.font='bold 25px serif';
        c.fillText(String(50+2*i),0,-126);
      }
      c.restore();
    }
    c.font='bold 18px serif';
    c.fillText('SOUTH SUMP',0,78);
    c.font='17px serif';
    c.fillText('lb / in²',0,105);
  });
  add(scale,new T.CircleGeometry(.289,40),x,1.421,z+.13);
  const needle=new T.Mesh(own(new T.BoxGeometry(.012,.304,.007).translate(0,.091,0)),m.black);
  needle.name='Intake pressure';
  needle.position.set(x,1.421,z+.144);
  root.add(needle);
  post(m.brass,x,1.421,z+.151,.024,.026,half);

  // The enamel mug hangs from the gauge's lower right casing screw.
  const enamel=finish(0xf5e3c9,.1,.25), tea=finish(0x883410,.06,.18);
  const mx=x+.346, mz=z+.176;
  post(m.brass,x+.235,1.266,mz-.105,.017,.28,half);
  post(m.steel,x+.235,1.266,mz+.035,.026,.017,half);
  wire(enamel,.013,[[mx-.064,1.263,mz],[mx-.123,1.292,mz],[mx-.161,1.246,mz],
    [mx-.141,1.194,mz],[mx-.066,1.173,mz]]);
  post(enamel,mx,1.214,mz,.079,.165,0,.09);
  ring(m.paint,mx,1.296,mz,.087,.006,half);
  ring(m.paint,mx,1.147,mz,.08,.004,half);
  post(tea,mx,1.298,mz,.081,.003);
  const drop=new T.Mesh(own(new T.SphereGeometry(.008,8,6)),tea);
  drop.scale.y=1.8;
  drop.position.set(mx+.035,1.25,mz+.093);
  root.add(drop);
  return time=>{
    const phase=(time*.68)%1;
    needle.rotation.z=-.48+.23*Math.exp(-phase*8)*Math.cos(phase*35)+.019*Math.sin(27*time);
    drop.visible=phase>.065 && phase<.395;
    drop.position.y=1.28-4.91*((phase-.065)/.68)**2;
  };
}

function lampBench({m,root,own,box,bench,post,ring,wire,finish,light}) {
  const x=2.634, z=2.418;
  bench(2.862,2.473,1.195,.872,.918);
  box(m.black,x,.925,z,.447,.014,.441,.005);
  post(m.brass,x,.999,z,.156,.132,0,.17);
  ring(m.steel,x,1.066,z,.168,.008,half);
  post(finish(0xffd7a6,.12,.23),x,1.197,z,.099,.257,0,.128);
  post(m.brass,x,1.358,z,.161,.075,0,.086);
  post(m.black,x,1.414,z,.069,.054);
  for (const dx of [-1,1]) {
    post(m.brass,x+dx*.137,1.197,z,.012,.27);
    wire(m.brass,.009,[[x+dx*.137,1.324,z],[x+dx*.167,1.556,z],[x,1.685,z]]);
  }
  const marks=vennScratches((a,b,c)=>{
    const r=.165+b*.106+c;
    return [x+r*Math.sin(a/.165-.49),1.01+b,z+r*Math.cos(a/.165-.49)];
  });
  own(marks.geometry);
  own(marks.material);
  root.add(marks);
  light(x-.13,1.199,z+.08,.28,1.16,0xffaa48);
  for(const dz of [-.193,.035,.263]) {
    ring(m.brass,3.136,.933,z+dz,.081,.014,half);
    post(m.steel,3.144,.937,z+dz,.031,.035);
  }
  box(m.paint,2.823,.401,2.465,.865,.318,.519,.029);
  box(m.case,2.823,.544,2.465,.904,.046,.53,.009);
  for(const a of [2.515,3.121]) box(m.brass,a,.506,2.737,.05,.121,.014);
}

export function dressPump(kit,bank) {
  landing(kit);
  lampBench(kit);
  const pulse=teaGauge(kit);
  return time=>{
    pulse(time);
    for (const [i,line] of bank.stations.entries()) {
      line.needle.rotation.z=.93-i*.78+.038*Math.sin(3.18*time+i);
      line.lamp.material.emissiveIntensity=.37+.042*Math.cos(4.97*time+i);
    }
  };
}
