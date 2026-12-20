import * as T from 'three';

// The warm side follows the nearest practical lamp. The opposite side
// picks up the cooler light from water, glass and painted metal.
export function practicals(scene,high) {
  const key=new T.SpotLight(0xffdbc1,0,2.5,.9,.62,2);
  key.castShadow=high;
  key.shadow.mapSize.set(512,512);
  key.shadow.camera.near=.08;
  key.shadow.camera.far=2.5;
  key.shadow.bias=-.00022;
  key.shadow.normalBias=.0014;
  key.shadow.radius=2.4;
  scene.add(key.target);
  const rim=new T.PointLight(0x8dc2ff,0,1.62,2);
  const fill=new T.PointLight(0xabcde8,0,1.8,2);
  const sources=high?[key,rim,fill]:[key,rim];
  scene.add(...sources);
  const front=new T.Vector3(), lateral=new T.Vector3();
  const up=new T.Vector3(0,1,0);
  function update(subject,observer,current,visible,close) {
    const deck=current.route.area==='quince';
    const room=current.route.room;
    const side=room==='pump'||room==='tower'||current.route.actor==='Ines'?1:-1;
    const brightness=visible ? close?1:.52 : 0;
    // Keep the same light count on cuts so playback doesn't recompile
    // every material when the camera returns to the actor.
    key.shadow.autoUpdate=Boolean(visible);
    key.intensity=(deck?.94:.87)*brightness;
    rim.intensity=(deck?1.85:1.47)*brightness;
    fill.intensity=.20*brightness;
    if(!visible)return;
    front.subVectors(observer,subject);
    front.y=0;
    front.normalize();
    lateral.crossVectors(up,front).multiplyScalar(side);
    key.position.copy(subject).addScaledVector(front,.39).addScaledVector(lateral,.62);
    key.position.y+=.42;
    key.target.position.copy(subject);
    key.target.position.y-=.105;
    rim.position.copy(subject).addScaledVector(front,-.44).addScaledVector(lateral,-.49);
    rim.position.y+=.39;
    fill.position.copy(subject).addScaledVector(front,.76).addScaledVector(lateral,-.26);
    fill.position.y+=.025;
  }
  return {
    update,
    dispose(){
      key.target.removeFromParent();
      for(const light of sources){light.removeFromParent();light.dispose();}
    },
  };
}
