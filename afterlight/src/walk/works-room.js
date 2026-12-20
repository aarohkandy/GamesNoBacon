import * as T from 'three';

const half=Math.PI/2;
const sides=[-1,1];

function flags(k,wet) {
  const {m,add,box,surface,random,plane,glow}=k;
  const paving=surface('Salt-stained pavers',0xa7b7b3,wet?.28:.53,.1,'vault-slate',.045);
  const joints=surface('Grout',0x172425);
  const pool=glow('Lamplight on slate',0xffa957,wet?.5:.39);
  const dusk=glow('Blue light on the landing',0x589cc0,.23);
  box(joints,0,-.088,0,12,.15,16);
  paving.vertexColors=true;
  for(let row=0;row<16;row++)for(let col=-5;col<=5;col++){
    const tile=new T.PlaneGeometry(1.188,.986,4,4), values=[];
    const {uv,position}=tile.attributes;
    const u=random(),v=random(),x=col*1.2+(row%2?.3:-.3);
    for(let i=0;i<uv.count;i++){
      const s=uv.getX(i),t=uv.getY(i);
      const edge=s===0||s===1||t===0||t===1;
      const tone=edge?.53+random()*.26:.93+random()*.13;
      const value=tone*(1-.42*(Math.abs(x)/6)**2);
      values.push(value,value,value);
      if(edge)position.setZ(i,-.003-.004*random());
      uv.setXY(i,u+s*.58,v+t*.49);
    }
    tile.setAttribute('color',new T.Float32BufferAttribute(values,3));
    tile.computeVertexNormals();
    add(tile,paving,x,0,row-7.5,-half);
  }
  for(const side of sides){
    const x=3.91*side;
    box(m.iron,x,.002,0,.24,.012,15.9);
    for(const dx of [-.119,.119])box(m.brass,x+dx,.011,0,.016,.01,15.9);
    for(let j=0;j<181;j++)box(m.black,x,.01,-7.83+j*.087,.202,.009,.046);
    for(const z of [-6.2,-2.2,1.8,5.8]){
      plane(dusk,side*3.68,.014,z,4.4,2.15,-half);
      if(wet)for(let i=0;i<22;i++)plane(dusk,side*(2.8+random()*1.5),.015,z+.9-random()*1.8,
        random()*2.9,.036+random()*.12,-half);
    }
  }
  for(const z of [4.5,0,-4.5]) {
    plane(pool,0,.016,z,4.34,5.89,-half);
    if(wet)for(let i=0;i<38;i++)plane(pool,(random()-.5)*.48,.017,z+(random()-.5)*3.4,
      .18+random()*.62,.028+random()*.085,-half);
  }
}

function glasshouse(k) {
  const {m,root,add,at,box,rod,plane,random,keep,glow,high}=k;
  const canvas=document.createElement('canvas');
  // A continuous shoreline crosses all four windows on each side.
  canvas.width=1536;canvas.height=768;
  const c=canvas.getContext('2d'), sky=c.createLinearGradient(0,0,0,768);
  sky.addColorStop(0,'#152e42');sky.addColorStop(.6,'#76a2af');sky.addColorStop(1,'#183546');
  c.fillStyle=sky;c.fillRect(0,0,canvas.width,768);
  for(let i=0;i<36;i++){
    const x=45*i-23,y=317+random()*226;
    c.fillStyle=i%2?'#142c39':'#2b4b5e';
    c.fillRect(x,y,64,768-y);
    c.fillRect(x+9,y-21,8,22);
    if(i%3===1){
      c.fillRect(x+8,y-35,29,36);
      c.fillRect(x+14,y-51,17,18);
      c.fillRect(x+21,y-97,2,48);
    }
    for(let j=0;j<18;j++){
      c.fillStyle=random()>.56?'#f2ba78':'#193848';
      c.fillRect(x+8+(j%3)*11,y+22+Math.floor(j/3)*24,5,10);
    }
  }
  for(let i=0;i<7300;i++){
    const x=random()*canvas.width,y=random()*768,len=1+random()**6*127;
    c.fillStyle='#cee7f846';c.fillRect(x,y,.72+random(),len);
    c.fillStyle='#0a223647';c.fillRect(x+1.6,y,.9,len);
  }
  const map=keep(new T.CanvasTexture(canvas));
  map.colorSpace=T.SRGBColorSpace;
  const glass=keep(new T.MeshBasicMaterial({map,name:'Rain on the upper windows',color:new T.Color(1.7,2.04,2.32)}));
  const mist=glow('Window light',0x95d2ff,.28);
  const rays=glow('Salt in the air',0x7dc4ed,.138);
  for(const s of sides){
    for(const z of [-6,-2,2,6]){
      at(s*5.82,0,z,-s*half,()=>{
        const window=new T.PlaneGeometry(2.91,3.68);
        const uv=window.attributes.uv;
        const bay=(s*z+6)/4;
        for(let i=0;i<uv.count;i++)uv.setX(i,(bay+uv.getX(i))/4);
        add(window,glass,0,3.61,0);
        for(const x of [-1.48,-.739,0,.739,1.48])box(m.iron,x,3.61,.063,x===0?.13:.069,3.75,.14);
        for(const h of [1.8,2.97,4.19,5.44])box(m.iron,0,h,.075,3.07,.073,.133);
        box(m.brass,0,1.73,.091,3.28,.081,.267);
        box(m.green,0,1.59,.065,3.04,.205,.211);
        for(const sign of sides)rod(m.brass,[sign*1.5,1.75,.12],[sign*1.5,5.56,.12],.029);
        plane(mist,0,3.51,.23,4.6,5.34);
        // Raking light softens to nothing just above the stone.
        for(const d of [-.52,.71]) {
          const pane=new T.PlaneGeometry(1,1);
          const p=pane.attributes.position;
          for(let i=0;i<p.count;i++){
            const upper=p.getY(i)>.0;
            p.setXYZ(i,d+p.getX(i)*(upper?1.5:3.4),upper?5.42:.02,upper?.31:4.12);
          }
          add(pane,rays);
        }
      });
    }
  }
  const n=high?240:90, points=[];
  for(let i=0;i<n;i++)points.push(9*(random()-.5),.2+random()*4.8,14*(random()-.5));
  const motes=keep(new T.BufferGeometry());
  motes.setAttribute('position',new T.Float32BufferAttribute(points,3));
  const dust=new T.Points(motes,keep(new T.PointsMaterial({map:mist.map,size:.044,
    transparent:true,opacity:.62,blending:T.AdditiveBlending,depthWrite:false,color:0xffe5ab})));
  dust.name='Works / airborne salt';
  root.add(dust);
  return t=>{dust.position.set(.24*Math.sin(t*.14),.13*Math.sin(t*.33),.16*Math.cos(t*.22));};
}

function vaulting(k) {
  const {m,box,rod,add,curve,at,plane,surface,shadow}=k;
  const ashlar=surface('Limestone piers',0xd1c7a8,.8,.03,'city-stone');
  const brick=surface('Brick infill',0x8b9285,.87,0,'city-brick');
  const arch=new T.CylinderGeometry(5.96,5.96,16.1,36,1,true,-half,Math.PI);
  arch.scale(1,1,.53);
  brick.side=T.DoubleSide;
  brick.map.repeat.set(5,5);
  add(arch,brick,0,5.35,0,-half);
  for(const s of sides){
    box(ashlar,s*6.01,2.86,0,.32,5.76,16);
    box(ashlar,0,4.27,s*8.04,12,8.62,.22);
    at(0,0,s*7.82,s>0?Math.PI:0,()=>{
      box(m.iron,0,5.21,0,12,.36,.32);
      for(const x of [-5.4,-3.1,3.1,5.4]){
        box(m.green,x,2.49,0,.37,5.34,.35);
        box(m.brass,x,2.48,.193,.068,5.3,.049);
      }
      for(const y of [.18,1.41,5.21])box(m.brass,0,y,.167,12,.064,.065);
    });
    for(const z of [-6,-2,2,6]){
      box(m.green,s*5.75,.814,z,.22,1.62,4);
      for(const y of [.21,.56,.91,1.26])box(m.iron,s*5.624,y,z,.032,.022,4);
      shadow(5.49*s,z,2.8,6);
    }
    for(const [x,h,r] of [[4.24,4.8,.207],[4.72,4.77,.134],[4.74,4.37,.084]]){
      rod(m.iron,[x*s,h,-7.96],[x*s,h,7.96],r,14);
      for(const z of [-6,-2,2,6])rod(m.brass,[x*s,h,z-.088],[x*s,h,z+.088],r+.035,16);
    }
  }
  for(let i=0;i<5;i++){
    const z=(i-2)*3.85;
    for(const s of sides){
      const x=s*5.39;
      box(ashlar,x,.38,z,.77,.76,.82,.046);
      box(m.iron,x,3,z,.39,4.96,.4,.044);
      for(const y of [.75,.93,4.21,5.13,5.38])box(m.brass,x,y,z,.5,.085,.52);
      rod(m.iron,[s*5.39,3.64,z],[s*3.12,5.49,z],.097);
      rod(m.brass,[s*5.39,3.93,z],[s*3.53,5.48,z],.037);
    }
    box(m.iron,0,5.46,z,11.1,.23,.29);
    for(const h of [5.34,5.59])box(m.brass,0,h,z,10.98,.038,.325);
    for(const r of [5.82,5.44]) {
      const points=Array.from({length:25},(_,j)=>{
        const a=j*Math.PI/24;
        return [r*Math.cos(a),5.43+r*.51*Math.sin(a),z];
      });
      curve(r>5.5?m.iron:m.brass,points,r>5.5?.126:.053,32);
    }
    for(let j=0;j<=12;j++){
      const a=j*Math.PI/12;
      rod(m.iron,[5.43*Math.cos(a),5.42+2.76*Math.sin(a),z],[5.83*Math.cos(a),5.43+2.98*Math.sin(a),z],.041);
    }
  }
  // The quay doors seen behind Mara in the reverse shot.
  const doors=surface('Service doors',0xffe8bc,.49,.15,'vault-doors');
  doors.emissiveMap=doors.map;
  doors.emissive.setRGB(.19,.114,.063);
  at(0,0,7.61,Math.PI,()=>{
    plane(doors,0,1.74,0,2.65,3.48);
    box(m.iron,0,3.542,-.074,3.268,.257,.443);
    box(m.black,0,1.722,.007,.019,3.444,.014);
    for(const s of sides){
      box(m.iron,s*1.464,1.722,-.074,.304,3.444,.443);
      box(m.brass,s*1.398,1.722,.155,.069,3.444,.037);
      box(m.black,s*.22,1.098,.017,.128,.643,.034);
      rod(m.brass,[s*.22,.851,.151],[s*.22,1.348,.151],.035,12);
      for(const y of [.862,1.339])rod(m.brass,[s*.22,y,.026],[s*.22,y,.151],.042,12);
    }
  });
  return doors;
}

function overhead(k) {
  const {root,m,box,rod,cylinder,ring,plane,amber,light}=k;
  const ambient=new T.HemisphereLight(0xb7d6f5,0xde9e6f,1.15);
  const moon=new T.DirectionalLight(0xadcce7,1.01);
  moon.position.set(6,8,3);
  root.add(ambient,moon);
  // Pulley-suspended green enamel shades and porcelain incandescent bulbs.
  const pools=[];
  for(const z of [-4.5,0,4.5]){
    const y=3.64;
    box(m.iron,0,7.97,z,.33,1.04,.25);
    rod(m.black,[0,y+.4,z],[0,8.31,z],.022);
    cylinder(m.brass,0,y+.37,z,.097,.292);
    cylinder(m.green,0,y+.148,z,.447,.296,0,32,.139);
    ring(m.brass,0,y,z,.442,.022,half,36);
    cylinder(m.ivory,0,y-.018,z,.42,.013);
    cylinder(m.lit,0,y-.055,z,.156,.083);
    plane(amber,0,y-.095,z+.21,1.95,1.31);
    plane(amber,0,y-.083,z,2.15,2.15,-half);
    pools.push(light(0,y-.188,z,14.3,6.78));
  }
  return time=>{pools[1].intensity=14.3+.31*Math.sin(time*1.72);};
}

export function serviceHall(k,kind) {
  flags(k,kind==='landing');
  const doors=vaulting(k);
  const drift=glasshouse(k);
  const bulbs=overhead(k);
  return {doors,update(t){drift(t);bulbs(t);}};
}
