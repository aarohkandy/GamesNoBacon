import * as T from 'three';
import { createHall } from '../vault/hall.js';
import { createDesk } from '../authority/desk.js';
import { createAuthorityKey } from '../authority/key.js';
import { createTag } from '../authority/tag.js';
import { workshop } from './works-kit.js';
import { loanOffice } from './works-loan.js';

const half=Math.PI/2;

function evidence(k,side,z,label,index) {
  const {m,at,box,sign,cylinder,ring,rod,curve,ball}=k;
  at(side*2.83,0,z,-side*half,()=>{
    if(index===0){
      // Teo's casing has a metal cage and clear, unlit glass.
      for(const [h,r] of [[.865,.213],[.935,.186],[1.506,.184],[1.565,.211],[1.628,.128]]){
        cylinder(m.brass,0,h,0,r,.081);
        ring(m.bright,0,h+.025,0,r,.009,half);
      }
      cylinder(m.glass,0,1.224,0,.163,.561);
      for(let i=0;i<6;i++){
        const a=i*Math.PI/3;
        const x=.175*Math.cos(a),v=.175*Math.sin(a);
        rod(m.iron,[x,.933,v],[x,1.507,v],.013);
      }
      curve(m.brass,[[-.18,1.603,0],[-.15,1.766,0],[0,1.836,0],[.15,1.766,0],[.18,1.603,0]],.015);
      curve(m.black,[[.087,1.663,0],[.188,1.53,.19],[.289,1.41,.208]],.007);
      sign(label,.253,1.301,.216,.469,.294,'paper');
      ball(m.red,.288,1.405,.224,.023);
    } else {
      const back=index===1?m.green:m.red;
      box(back,0,.871,.013,.969,.091,.482,.014);
      box(m.ivory,0,.907,.026,.936,.076,.478);
      box(back,0,.953,.015,.965,.027,.501);
      for(const s of [-1,1])rod(m.brass,[s*.283,.953,.119],[s*.283,1.44,-.17],.023);
      const page=new T.BoxGeometry(.929,.612,.045);
      k.add(page,back,0,1.244,-.013,-.239);
      sign(label,0,1.251,.011,.901,.589,'paper',-.239);
      for(const s of [-1,1])ball(m.bright,s*.408,1.491,-.042,.016);
    }
  });
}

// Reuse the long aisle's real exhibition openings without its navigation UI.
export function archive(scene,options) {
  const {motion,quality}=options;
  const hall=createHall(scene,options);
  const k=workshop(scene,quality==='high');
  const stops=[
    {x:-1.14,z:1,label:'Intake',person:[-.4,-.64],look:[-2.614,1.301,.747]},
    {x:1.14,z:-6,label:'Accounts',person:[.4,-7.6],look:[2.78,1.22,-6]},
    {x:-1.14,z:-13,label:'Returns',person:[-.4,-14.6],look:[-2.78,1.22,-13]},
    {x:0,z:-17.76,label:'The office door',person:[.74,-19.36],look:[0,1.78,-20.26]},
  ];
  const loan=options.node?.id?.startsWith('pump-')?loanOffice(k,stops,motion):null;
  if(loan)loan.setNode(options.node);
  else{
    evidence(k,-1,1,'TEO VENN',0);
    evidence(k,1,-6,'IVO WARD',1);
    evidence(k,-1,-13,'ODA VENN',2);
  }
  k.finish();
  return {
    spawn:[-1.14,4.35],bounds:[-2.36,2.36,-20.03,8.41],blocks:[],stops,
    setNode(node){loan?.setNode(node);},
    update(time){
      hall.update(motion===false?0:time);
      loan?.update(time);
    },
    dispose(){k.dispose();hall.dispose();},
  };
}

// Exhibition window on the office floor. The double rack is recessed, with
// the lamps on the back bank visible through the nearest brass uprights.
export function vaultWindow(k) {
  const {m,box,cylinder,ring,sign,shadow,plane,amber,random}=k;
  shadow(0,0,3.44,2.27);
  box(m.green,0,.435,0,2.136,.87,.897,.041);
  box(m.iron,0,1.63,-.42,2.096,1.66,.102);
  for(const x of [-1.043,1.043]) {
    box(m.oak,x,1.65,0,.112,1.611,.88);
    box(m.brass,x,1.65,.421,.078,1.63,.068);
  }
  for(let row=0;row<3;row++){
    const y=.883+row*.493;
    box(m.oak,0,y,0,2.09,.066,.878);
    box(m.brass,0,y,.441,2.09,.042,.016);
    for(let i=0;i<9;i++){
      const z=i%2?.163:-.153, x=(i-4)*.206;
      const lit=random()>.18;
      cylinder(m.brass,x,y+.078,z,.126,.083);
      cylinder(lit?m.lit:m.black,x,y+.217,z,.087,.223);
      cylinder(m.brass,x,y+.354,z,.122,.083,0,16,.061);
      ring(m.brass,x,y+.397,z,.051,.009);
      for(const s of [-1,1])cylinder(m.iron,x+s*.072,y+.214,z+.075,.009,.222,0,6);
      if(lit)plane(amber,x,y+.219,z+.112,.42,.571);
    }
  }
  box(m.iron,0,2.488,0,2.27,.281,.947,.024);
  sign('MUNICIPAL VAULT',0,2.49,.477,1.272);
  for(const x of [-.51,.51]) {
    plane(m.glass,x,1.658,.461,1,1.548);
    box(m.brass,x-.5,1.65,.466,.032,1.54,.042);
  }
  k.light(0,1.69,.546,1.23,2.86);
}

// The signing scene's detailed desk is authored in enlarged local units.
// Scale the lamp's decay and throw into metres along with its hardware.
export function directorDesk(k) {
  const {root,m,box,shadow,sign,plane,amber}=k;
  const scale=.222,x=-.64,z=-5.95;
  const stage=new T.Scene();
  const desk=createDesk(stage,{quality:'low',motion:false});
  const furniture=stage.children[0];
  furniture.position.set(x,.847,z);
  furniture.scale.setScalar(scale);
  root.add(furniture);
  for(const light of furniture.children){
    if(light instanceof T.PointLight || light instanceof T.SpotLight) {
      light.intensity*=Math.pow(scale,light.decay);
      light.distance*=scale;
    } else if(light instanceof T.Light)light.visible=false;
  }
  const papers=new T.Group();
  papers.name='Works / authority key and tag';
  furniture.add(papers);
  let key,tag;
  // The scaled inset has a window and high drawers. Give both a sill and
  // a back wall extending down to the same floor as the player.
  box(m.oak,x,.815,z-1.165,3.66,1.63,.209);
  box(m.black,x,.273,z-1.032,3.578,.546,.126);
  box(m.oak,x,1.936,z-.984,3.59,.167,.17,.026);
  for(const side of [-1,1]){
    box(m.oak,x+side*1.736,1.238,z-1.064,.182,1.39,.226);
    const dx=x+side*.946;
    box(m.oak,dx,.305,z,.577,.61,1.411,.021);
    box(m.black,dx,.055,z,.647,.11,1.452,.017);
    for(const y of [.226,.456]){
      box(m.black,dx,y,z+.713,.55,.206,.021);
      box(m.oak,dx,y,z+.729,.533,.19,.019);
      box(m.brass,dx,y,z+.767,.179,.03,.091,.012);
    }
  }
  box(m.green,x,.488,z+.607,1.398,.244,.108);
  box(m.brass,x,.671,z+.778,.489,.119,.018,.006);
  sign('I. VOSS',x,.671,z+.788,.467);
  shadow(x,z,4.31,3.59);
  plane(amber,x+.485,1.14,z-.396,.542,.41);
  return {
    setNode({id}){
      papers.visible=id==='authority'||id==='signature';
      if(!papers.visible)return;
      key??=createAuthorityKey(papers,{quality:'low'});
      tag??=createTag(papers);
      tag.write(id==='signature'?1:0);
    },
    dispose(){tag?.dispose();key?.dispose();desk.dispose();},
  };
}
