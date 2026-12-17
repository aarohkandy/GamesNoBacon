import * as T from 'three';

// The hook is a casing screw on the intake gauge. Model the inside as
// well as the outside, since the same cup ends up empty on the bench.
export function teaMug({root,own,m,finish},hook) {
  const cup=new T.Group();
  cup.name='Teo’s mug';
  root.add(cup);
  const china=finish(0xf5e3c9,.1,.29);
  const liquid=finish(0x823507,.04,.17);
  const add=(shape,material,y=0)=>{
    const part=new T.Mesh(own(shape),material);
    part.position.y=y;
    cup.add(part);
    return part;
  };
  const outline=[[0,.001],[.069,0],[.079,.008],[.089,.164],[.084,.166],
    [.073,.016],[.07,.011],[0,.011]];
  add(new T.LatheGeometry(outline.map(([x,y])=>new T.Vector2(x,y)),32),china);
  const handle=[[-.08,.133],[-.121,.158],[-.157,.118],[-.134,.061],[-.079,.044]];
  const path=new T.CatmullRomCurve3(handle.map(([x,y])=>new T.Vector3(x,y,0)));
  add(new T.TubeGeometry(path,24,.012,8,false),china);
  add(new T.TorusGeometry(.086,.0058,7,36,6.12).rotateX(Math.PI/2),m.paint,.164);
  add(new T.TorusGeometry(.079,.003,7,32).rotateX(Math.PI/2),m.paint,.016);
  const tea=add(new T.CircleGeometry(.083,32).rotateX(-Math.PI/2),liquid,.159);
  const drop=new T.Mesh(own(new T.SphereGeometry(.008,8,6)),liquid);
  drop.scale.y=1.8;
  drop.position.set(hook.x+.145,1.25,hook.z+.091);
  root.add(drop);
  const foot=add(new T.CircleGeometry(.093,24).rotateX(-Math.PI/2),
    own(new T.MeshBasicMaterial({color:0x100907,transparent:true,opacity:.64,depthWrite:false})),.001);
  let hanging=true;
  function setBeat({node,line,state}) {
    const passed=state?.flags?.teoCarries===false;
    const sharing=node.id==='pump-strap' && line>=3;
    hanging=!sharing && !(passed && node.id!=='pump-strap');
    tea.visible=hanging || sharing;
    tea.position.y=hanging?.159:.053;
    tea.scale.setScalar(hanging?1:.9);
    foot.visible=!hanging;
    if(hanging) {
      cup.position.set(hook.x+.111,1.132,hook.z);
      cup.rotation.set(0,0,0);
    } else {
      cup.position.set(2.993,.918,2.697);
      cup.rotation.set(0,.96,0);
      drop.visible=false;
    }
  }
  function swing(phase) {
    if(!hanging)return;
    const a=-.075*Math.exp(-phase*7.6)*Math.sin(phase*29);
    const c=Math.cos(a),s=Math.sin(a);
    cup.rotation.z=a;
    cup.position.x=hook.x+.111*c+.134*s;
    cup.position.y=1.266+.111*s-.134*c;
    drop.visible=phase>.065 && phase<.395;
    drop.position.y=1.28-4.91*((phase-.065)/.68)**2;
  }
  return {setBeat,swing};
}
