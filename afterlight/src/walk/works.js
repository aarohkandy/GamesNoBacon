import * as T from 'three';
import { workshop } from './works-kit.js';
import { serviceHall } from './works-room.js';
import { register, switchboard } from './works-instruments.js';
import { archive, directorDesk, vaultWindow } from './works-archive.js';

const stations = {
  landing:[
    ['phone','The telephone'],['tide','The tide gauge'],['valve','The valve'],'The returns tunnel',
  ],
  office:[
    ['register','The duty register'],['drawers','The account drawers'],['window','The vault window'],'Voss’s desk',
  ],
  distribution:[
    ['mains','The mains'],['phone','The telephone'],['cutout','The cutout'],'The switchboard',
  ],
};

function location(node) {
  if(['little','truth','silence'].includes(node.id))return 'landing';
  if(node.id==='switch')return 'distribution';
  if(node.id==='archive'||node.place==='Municipal vault')return 'vault';
  return 'office';
}

function threshold(k,kind,doors){
  const {m,box,at,sign,ring,rod,plane,amber,light,cylinder}=k;
  const name={landing:'RETURNS TUNNEL',office:'OFFICE OF WORKS',distribution:'WORKS'}[kind];
  const hands=[];
  at(0,0,-7.49,0,()=>{
    if(kind==='landing'){
      box(m.black,0,1.812,-.107,2.89,3.624,.129);
      plane(doors,0,1.79,0,2.72,3.58);
      for(const x of [-1.372,0,1.372]){
        box(m.lit,x,1.78,.007,.018,3.56,.018);
        plane(amber,x,1.79,.037,.43,4.92);
      }
      for(const s of [-1,1]){
        box(m.green,1.536*s,1.84,.014,.322,3.68,.451,.042);
        box(m.brass,1.539*s,1.819,.244,.09,3.6,.04);
        rod(m.brass,[.259*s,.91,.182],[.259*s,1.44,.182],.042,14);
        for(const y of [.947,1.407])cylinder(m.brass,.259*s,y,.095,.066,.19,Math.PI/2);
      }
      light(0,2.23,.81,4.27,3.87);
    }
    if(kind!=='distribution'){
      const h=kind==='office'?2.678:3.85;
      box(m.iron,0,h,-.04,3.971,.684,.47,.033);
      box(m.brass,0,h,.205,2.851,.534,.063,.027);
      sign(name,0,h,.242,2.783,.494);
      for(const x of [-1.574,1.574])box(m.lit,x,h,.205,.053,.317,.018);
    }
  });
  // Keep the clock visible beside the row of pendant lamps.
  at(kind==='distribution'?2.61:2.14,0,-7.49,0,()=>{
    const y=4.198;
    cylinder(m.iron,0,y,-.28,.493,.413,Math.PI/2,32);
    cylinder(m.black,0,y,0,.799,.31,Math.PI/2,48);
    cylinder(m.ivory,0,y,.162,.727,.036,Math.PI/2,48);
    ring(m.brass,0,y,.192,.735,.05,0,48);
    for(let i=0;i<60;i++){
      const a=i*Math.PI/30;
      const start=i%5?.645:.577;
      rod(m.black,[start*Math.sin(a),y+start*Math.cos(a),.193],[.676*Math.sin(a),y+.676*Math.cos(a),.193],i%5?.008:.021);
    }
    for(const [r,w,z] of [[.38,.048,.202],[.547,.033,.219]]){
      const g=new T.BoxGeometry(w,r,.014).translate(0,r*.5,0);
      hands.push(k.pivot(hands.length?'Works / Minute':'Works / Hour',g,m.black,0,y,z));
    }
    cylinder(m.brass,0,y,.22,.065,.057,Math.PI/2);
  });
  return ({time})=>{
    if(!/^\d{1,2}:\d{2}$/.test(time))return;
    const [hours,minutes]=time.split(':').map(Number);
    hands[0].rotation.z=-(hours+minutes/60)*Math.PI/6;
    hands[1].rotation.z=-minutes*Math.PI/30;
  };
}

function pipes(k,kind){
  const {m,box,rod,cylinder,curve,shadow,ring,at,sign}=k;
  for(const side of [-1,1]){
    at(side*5.313,0,0,-side*Math.PI/2,()=>{
      for(const z of [.07,.36]){
        const h=z>.1?.437:.735;
        rod(m.iron,[-7.71,h,z],[7.71,h,z],.118,14);
        for(let j=-6;j<=6;j+=2)rod(m.brass,[j-.061,h,z],[j+.061,h,z],.139,12);
      }
      for(const x of [-7.1,-3.48,.25,4.06,7.22]){
        rod(m.brass,[x,.073,.483],[x,1.133,.483],.042,12);
        cylinder(m.black,x,.089,.483,.094,.155);
        cylinder(m.brass,x,1.079,.483,.067,.094);
      }
      rod(m.brass,[-7.2,1.103,.483],[7.36,1.103,.483],.049,12);
      shadow(0,.308,16,2.16);
    });
    const x=4.137*side;
    // Manifold and risers into the two overhead mains.
    box(m.iron,4.407*side,4.32,-3.87,.864,.306,.322,.04);
    for(const dx of [4.24,4.72]){
      cylinder(m.iron,dx*side,4.59,-3.87,.107,.411);
      cylinder(m.brass,dx*side,4.49,-3.87,.139,.065);
    }
    for(let i=0;i<3;i++){
      const a=x+side*.267*i;
      curve(m.iron,[[a,.08,-7.374],[a,3.9,-7.374],[a,4.16,-7.33],[a,4.293,-7.139],[a,4.32,-6.8],[a,4.32,-3.87]],.101);
      for(const y of [.17,1.51,3.57])cylinder(m.brass,a,y,-7.374,.128,.117);
    }
    box(m.green,side*3.47,1.47,-7.413,.82,2.935,.583,.04);
    for(let i=0;i<12;i++)box(m.black,side*3.47,.329+.079*i,-7.109,.546,.036,.025);
    ring(m.brass,side*3.47,2.057,-7.098,.202,.031);
    for(let i=-1;i<=1;i++)box(m.brass,side*3.47+i*.112,2.057,-7.098,.024,.339,.02);
    sign(kind==='distribution'?'FEED':'SERVICE',side*3.47,1.601,-7.106,.668);
  }
}

export function build(scene,options) {
  const {quality,motion,node={},state={}}=options;
  const kind=options.room||location(node);
  if(kind==='vault')return archive(scene,options);
  const k=workshop(scene,quality==='high');
  const room=serviceHall(k,kind);
  const fog=scene.fog;
  scene.fog=new T.FogExp2(0x22383f,.031);
  const setClock=threshold(k,kind,room.doors);
  pipes(k,kind);
  const labels=stations[kind];
  const blocks=[
    [-3.27,-1.212,.56,2.345],[1.4,3.69,-1.951,.019],[-3.965,-1.352,-4.739,-2.477],
    [-4.84,-2.975,-7.91,-7.06],[2.975,4.84,-7.91,-7.06],
  ];
  const stops=[
    {x:-.94,z:2.95,label:labels[0][1],person:[-.2,1.32],look:[-2.076,1.329,1.749]},
    {x:1.22,z:.42,label:labels[1][1],person:[.48,-1.18],look:[2.361,1.369,-.799]},
    {x:-1.08,z:-2.05,label:labels[2][1],person:[-.34,-3.6],look:[-2.359,1.386,-3.299]},
    {x:.48,z:-3.86,label:labels[3],person:[1.32,-5.45],look:[0,1.485,-7.49]},
  ];
  const props=[[-2.31,1.29,.419],[2.61,-1.16,-.62],[-2.661,-3.79,.497]];
  props.forEach(([x,z,a],index)=>{
    const [role]=labels[index];
    k.at(x,0,z,a,()=>{
      if(role==='window')vaultWindow(k);
      else register(k,role,state.flags||{});
      if(index===0)k.light(0,2.27,1.033,1.49,2.628);
    });
  });
  let desk;
  if(kind==='distribution'){
    blocks.push([-2.55,2.55,-7.92,-5.832]);
    stops[3].look=[0,1.485,-6.62];
    k.at(0,0,-7.287,0,()=>switchboard(k));
  }else if(kind==='office'){
    blocks.push([-2.024,.709,-7.33,-5.079],[-2.53,1.226,-7.37,-6.75]);
    stops[3].look=[-.62,.87,-5.944];
    desk=directorDesk(k);
  }
  k.finish();
  let disposed=false;
  function setNode(next){
    if(disposed)return;
    setClock(next);
    desk?.setNode(next);
  }
  setNode(node);
  return {
    spawn:[-.94,6.1],bounds:[-4.69,4.69,-6.7,6.9],blocks,stops,
    setNode,
    update(time){
      if(disposed)return;
      const t=motion===false?0:time;
      k.update(t);room.update(t);
    },
    dispose(){
      if(disposed)return;
      disposed=true;desk?.dispose();k.dispose();scene.fog=fog;
    },
  };
}
