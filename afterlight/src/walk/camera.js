import * as T from 'three';

// In conversation both eyelines come from the actual place Mara stopped.
// Looking around or taking a step hands the shot straight back to the player.
export function makeCast(scene, camera, makePerson, options) {
  const actors = new Map();
  const key = new T.PointLight(0xffd3a3,1.5,2.7,2);
  scene.add(key);
  const pixels=new Uint8Array(48*32*4);
  for (let i=0;i<48*32;i++) {
    const x=(i%48+.5)/24-1, z=(Math.floor(i/48)+.5)/16-1;
    const foot=Math.abs(x)-.23;
    pixels[4*i+3]=Math.min(232,111*Math.exp(-3*(x*x+z*z))+151*Math.exp(-19*foot*foot-6*z*z));
  }
  const matte=new T.DataTexture(pixels,48,32);
  matte.magFilter=T.LinearFilter;
  matte.needsUpdate=true;
  const contact=new T.Mesh(new T.PlaneGeometry(1.16,.87).rotateX(-Math.PI/2),
    new T.MeshBasicMaterial({map:matte,transparent:true,depthWrite:false}));
  scene.add(contact);
  const eye = new T.Vector3(), friend = new T.Vector3();
  const aim = new T.Vector3(), across = new T.Vector3();
  let companion, mara, current, stop, elapsed = 0;
  function actor(name) {
    if (!actors.has(name)) {
      const person = makePerson(name,options);
      actors.set(name,person);
      scene.add(person.group);
    }
    return actors.get(name);
  }
  function stage(snapshot,point) {
    current = snapshot;
    stop = point;
    elapsed = 0;
    for (const player of actors.values()) player.group.visible = false;
    companion = snapshot.route.actor ? actor(snapshot.route.actor) : null;
    if (companion) {
      const [x,z] = point.person || [point.x+.72,point.z-1.64];
      companion.group.position.set(x,0,z);
      friend.set(x,snapshot.route.actor==='Teo'?1.64:1.56,z);
    }
    mara = snapshot.speaker==='Mara' && companion ? actor('Mara') : null;
  }

  function position(actor,look,speaking,dt) {
    const {group} = actor;
    group.visible = true;
    group.rotation.y = Math.atan2(look.x-group.position.x,look.z-group.position.z);
    contact.visible=true;
    contact.position.copy(group.position);
    contact.position.y+=.023;
    contact.rotation.y=group.rotation.y;
    actor.update(dt,speaking && elapsed < current.duration,look);
  }
  function shoot(dt,p,cinema) {
    const {view,speaker,side} = current;
    contact.visible=false;
    const action = view!=='line' && view!=='choices';
    eye.set(p.x,1.57,p.z);
    const separation = companion ? friend.distanceTo(eye) : 0;
    const reverse = cinema && Boolean(mara) && separation>1.15 && !action;
    const talking = cinema && companion && !action && separation>1.15 &&
      (speaker || view==='choices' || !stop.look);
    elapsed += dt;
    const rise = options.motion ? .035*Math.min(1,elapsed/4) : 0;
    if (mara) mara.group.visible = false;
    if (companion) {
      companion.group.visible = false;
      if (!reverse && !action && separation>.48) position(companion,eye,speaker===current.route.actor,dt);
    }
    if (reverse) {
      mara.group.position.set(p.x,0,p.z);
      position(mara,friend,true,dt);
    }
    const subject = reverse ? eye : friend;
    const observer = reverse ? friend : eye;
    key.visible = Boolean(talking || (companion && !action));
    if (key.visible) {
      key.position.copy(observer).sub(subject).normalize().multiplyScalar(.88).add(subject);
      key.position.y += .44;
      key.position.x -= .38;
    }
    if (!cinema) return;
    const narrow = camera.aspect<1.12;
    if (talking) {
      across.subVectors(subject,observer).normalize().cross(camera.up);
      camera.position.copy(observer).addScaledVector(across,.18);
      camera.position.lerp(subject,Math.min(.45,Math.max(0,1-1.75/separation))+rise);
      const offset = view==='choices' ? (side==='right'?1:-1)*.62 : reverse?.20:-.22;
      aim.copy(subject).addScaledVector(across,narrow?0:offset);
      aim.y -= narrow ? view==='choices'?.59:.33 : .23;
      camera.fov=narrow?60:view==='choices'?47:39;
    } else {
      camera.position.copy(eye);
      const [x,y,z] = stop.look || [stop.x,1.1,stop.z-1.5];
      aim.set(x,y,z);
      camera.fov=narrow?70:action?48:55;
      if (view==='bell') {
        aim.set(-1.4,1.47,-3.55);
        camera.fov=narrow?75:62;
      }
    }
    camera.lookAt(aim);
  }
  return {
    stage,shoot,
    dispose() {
      key.removeFromParent();
      key.dispose();
      contact.removeFromParent();
      contact.geometry.dispose();
      contact.material.dispose();
      matte.dispose();
      for (const person of actors.values()) {
        person.group.removeFromParent();
        person.dispose();
      }
    },
  };
}

export function frameBag(camera,layout,screen,item) {
  const bag=layout.satchel;
  if (!bag) return;
  const portrait = camera.aspect<1.25;
  const target = bag.items[item];
  camera.position.fromArray(bag.eye);
  camera.lookAt(...(target || bag.look));
  camera.fov = target ? portrait?47:25 : Math.min(102,Math.max(42,2*Math.atan(.54/camera.aspect)*180/Math.PI));
  camera.updateProjectionMatrix();
  camera.setViewOffset(camera.aspect,1,target&&!portrait?-.18*camera.aspect:0,portrait?.14:.09,camera.aspect,1);
  camera.updateMatrixWorld();
  if (target) return;
  const frame=screen.querySelector('.bag-frame');
  if (!frame || frame.dataset.projected===String(camera.aspect)) return;
  frame.dataset.projected=String(camera.aspect);
  Object.assign(frame.style,{width:'100%',height:'100%',top:'0',left:'0',transform:'none'});
  for(const pin of frame.querySelectorAll('[data-object]')) {
    const spot=bag.items[pin.dataset.object];
    if (!spot) continue;
    const point=new T.Vector3().fromArray(spot).project(camera);
    pin.style.left=T.MathUtils.clamp((1+point.x)*50,11,89)+'%';
    pin.style.top=T.MathUtils.clamp((1-point.y)*50,17,portrait?54:64)+'%';
  }
}
