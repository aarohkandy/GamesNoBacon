import * as T from 'three';

const half=Math.PI/2;

// The same three recesses after the records have given way to the sump feed.
function intake(k) {
  const {m,box,sign,cylinder,rod}=k;
  box(m.green,0,1.39,-.129,1.344,1.14,.276,.032);
  sign('LOW BELL',0,1.798,.016,.864);
  for(let i=-2;i<=2;i++){
    const x=i*.247;
    box(m.iron,x,1.329,.031,.218,.641,.085);
    for(const y of [1.123,1.546]){
      cylinder(m.ivory,x,y,.118,.085,.116,half);
      cylinder(m.brass,x,y,.194,.046,.104,half);
    }
    rod(m.brass,[x,1.128,.219],[x,1.54,.219],.026);
    cylinder(m.lit,x,.952,.031,.033,.086,half);
  }
  rod(m.black,[-.594,1.34,.232],[.594,1.34,.232],.037,12);
}

function streetBoard(k) {
  const {m,box,sign,cylinder,ring,curve,rod,keep,random}=k;
  box(m.oak,0,1.386,-.143,1.361,1.132,.282,.032);
  box(m.black,0,1.408,-.005,1.277,1.04,.062);
  sign('STREET BOARD',0,1.78,.029,.886);
  const sockets=[];
  for(let row=0;row<5;row++){
    const y=1.034+row*.133;
    for(let col=0;col<8;col++){
      const x=-.344+col*.129;
      cylinder(m.brass,x,y,.05,.049,.052,half,12);
      cylinder(m.green,x,y,.079,.038,.014,half,12);
      // Most of the calls are from the docks, the bottom two rows.
      if(row<2||random()<.32)sockets.push([x,y,.085]);
    }
  }
  // Mrs Pike carries the seven hooks for the men from the salt boat.
  rod(m.brass,[-.523,1.605,.012],[-.523,1.605,.207],.017);
  ring(m.brass,-.523,1.54,.184,.074,.009);
  for(let i=-3;i<=3;i++){
    const x=i*.027-.523,y=1.229+Math.abs(i)*.03;
    curve(m.brass,[[-.523+i*.016,1.484,.184],[x,y,.192],[x,y-.044,.249],[x,y+.04,.279]],.008,12);
  }
  const bulbs=keep(new T.InstancedMesh(keep(new T.SphereGeometry(.035,10,6)),
    keep(new T.MeshBasicMaterial({name:'Calls from the docks',color:new T.Color(.33,4,1.2)})),sockets.length));
  bulbs.name='Works / volunteers';
  sockets.forEach(([x,y,z],i)=>bulbs.setMatrixAt(i,new T.Matrix4().makeTranslation(x,y,z)));
  bulbs.computeBoundingSphere();
  bulbs.count=0;
  return k.mount(bulbs);
}

function sorter(k) {
  const {m,box,add,sign,rod,ball,cylinder}=k;
  box(m.green,0,.926,-.014,1.231,.212,.588,.027);
  sign('SORTER',0,.926,.287,.669);
  for(const s of [-1,1]){
    const x=.392*s;
    box(m.iron,x,1.229,0,.057,.412,.137);
    rod(m.brass,[x-.059,1.421,0],[x+.059,1.421,0],.093,16);
    add(new T.TorusGeometry(.308,.022,6,36),m.brass,x*.842,1.421,0,0,half);
  }
  rod(m.brass,[-.478,1.421,0],[.522,1.421,0],.031);
  rod(m.brass,[.508,1.421,0],[.508,1.262,.195],.023);
  rod(m.black,[.508,1.262,.195],[.61,1.262,.195],.037,12);
  // A cylindrical wire cage with a horizontal spindle.
  for(let i=0;i<18;i++){
    const a=i*Math.PI/9,y=1.421+.308*Math.sin(a),z=.308*Math.cos(a);
    rod(m.brass,[-.333,y,z],[.333,y,z],.009);
    if(i%3===0)for(const x of [-.331,.331])rod(m.brass,[x,1.421,0],[x,y,z],.014);
  }
  for(let i=-3;i<=3;i++){
    ball(m.ivory,i*.089,1.173,.047,.044);
    ball(i%2?m.ivory:m.red,i*.089,1.212,-.091,.044);
  }
  for(let i=-1;i<=1;i++)cylinder(m.iron,-.47+i*.088,1.06,.205,.036,.071);
}

export function loanOffice(k,stops,motion) {
  k.at(-2.83,0,1,half,()=>intake(k));
  const bulbs=k.at(2.83,0,-6,-half,()=>streetBoard(k));
  k.at(-2.83,0,-13,half,()=>sorter(k));
  Object.assign(stops[0],{label:'The sump feed',look:[-2.61,1.34,1]});
  Object.assign(stops[2],{label:'The sorter',look:[-2.53,1.421,-13]});
  let active=false,start;
  const total=bulbs.instanceMatrix.count;
  return {
    setNode({id}){
      const hooks=id==='pump-hooks';
      stops[1].label=hooks?'The brass hooks':'The street board';
      stops[1].look=hooks?[2.64,1.397,-6.523]:[2.75,1.298,-5.961];
      active=id==='pump-names';
      bulbs.count=active&&!motion?total:0;
      start=undefined;
    },
    update(t){
      if(!motion||!active)return;
      start??=t;
      bulbs.count=Math.min(total,Math.floor((t-start)*4));
    },
  };
}
