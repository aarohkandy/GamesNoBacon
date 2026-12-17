import * as T from 'three';
import { personForm } from './person-form.js';
import { hair, hairDetail } from './person-hair.js';
import { eyeDetail } from './person-eyes.js';
import { incisors, portrait } from './person-portrait.js';
import { oilskin } from './person-oilskin.js';

// Cloth, hair and complexion are keyed to the original Afterlight stills.
// Keep each person's identifying colours visible under warm ferry lamps.
const cast = {
  Sil: {
    skipper:true, height:1, width:.963, phase:.47, lean:.037, turn:.11,
    coat:0x59604a, seam:0x73735a, edge:0xa49675, pants:0x454645,
    skin:0xc48764, blush:0x9c5540, hair:0x643b2c, shine:0x995936, brow:0x522e22, iris:0x536550,
  },
  Teo: {
    fitter:true, height:1.04, width:1.02, phase:1.6, lean:.082, turn:-.08,
    coat:0x983f34, seam:0xa94e3d, edge:0xbb8061, pants:0x7c372f,
    skin:0xbd7e59, blush:0x85472d, hair:0x241e20, shine:0x493429, brow:0x342826, iris:0x533224,
  },
  Ines: {
    older:true, height:.973, width:1.023, phase:3.21, lean:.014, turn:.067,
    coat:0x303f57, seam:0x46576a, edge:0x86919a, pants:0x393b42,
    skin:0x92573b, blush:0x673d2e, hair:0x77736f, shine:0xb2ada5, brow:0x4c3b34, iris:0x493329,
  },
  Mara: {
    bob:true, height:.986, width:.933, phase:4.8, lean:.052, turn:-.103,
    coat:0xd68d29, seam:0xe0a84d, edge:0xffcf7a, pants:0x494447,
    skin:0xc78761, blush:0x98523d, hair:0x241c1b, shine:0x45362c, brow:0x392422, iris:0x55372b,
  },
};

const limit = T.MathUtils.clamp;
const damp = T.MathUtils.damp;

export function createPerson(name, {quality='high', motion=true}={}) {
  const first = String(name).trim().replace(/^director\s+/i,'').split(/\s+/)[0];
  const role = first.charAt(0).toUpperCase()+first.slice(1).toLowerCase();
  if (!Object.hasOwn(cast,role)) throw new RangeError('Unknown Afterlight cast member '+name);
  const look = cast[role];
  const form = personForm(quality==='low');
  oilskin(form,look);
  hair(form,look);
  incisors(form,role);
  const mesh = form.finish(role);
  mesh.scale.set(look.width,look.height,look.width);
  const group = new T.Group();
  group.name = role;
  group.add(mesh);
  const {rig,bones} = form;
  const chest=bones[rig.chest], head=bones[rig.head], jaw=bones[rig.jaw];
  const face = portrait(head,role,look,form.low);
  const eyePair = eyeDetail(head,look,form.low);
  const disposeHair = hairDetail(head,look,form.low);
  const eyes=bones[rig.eyes], gaze=bones[rig.gaze];
  const left=rig.arm[0], right=rig.arm[1];
  const target = new T.Vector3();
  let time=0, voice=0, yaw=0, pitch=0, elapsed=0, disposed=false;
  function update(dt=0,speaking=false,targetWorldPosition=null) {
    if (disposed) return;
    const step = motion && Number.isFinite(dt) ? limit(dt,0,.1) : 0;
    time += step;
    elapsed = speaking ? elapsed+step : 0;
    voice = damp(voice,speaking ? 1 : 0,speaking ? 11 : 6,step);
    const beat = time + look.phase;
    const breath = motion ? Math.sin(beat*1.72) : 0;
    const sway = motion ? Math.sin(beat*.83)*.012+Math.sin(beat*.39)*.009 : 0;
    const emphasis = voice * (.54+.28*Math.sin(elapsed*4.2)+.18*Math.sin(elapsed*2.65));
    // Hands stay at the end of the arm chain as a gesture moves from
    // shoulder to elbow. The two boots remain bound to the floor.
    chest.position.x = sway*.51;
    chest.position.y = .92+breath*.0035;
    chest.rotation.set(look.lean+.014*emphasis+breath*.004,look.turn+sway,.006+sway);
    const skipper=look.skipper, fitter=look.fitter, older=look.older;
    const rest = skipper ? -.09 : fitter ? .14 : older ? -.37 : -.862;
    bones[left.shoulder].rotation.set((skipper ? -.20 : older ? -.08 : fitter ? -.12 : -.136)-.047*emphasis,
      (fitter ? -.094 : .027)-.058*emphasis,.024*emphasis);
    bones[left.elbow].rotation.set(rest-(look.bob ? .052 : .38)*emphasis-.012*breath,
      (skipper ? .17 : older ? .025 : -.12)+.102*emphasis,(fitter ? -.19 : .04)+.16*emphasis);
    bones[left.wrist].rotation.set((skipper ? .35 : older ? -.14 : .04)-.21*emphasis,
      (older ? .17 : -.07)+.16*emphasis,(skipper ? .15 : fitter ? -.38 : older ? .03 : .85)+.32*emphasis+.016*breath);
    bones[right.shoulder].rotation.set(-.025*emphasis+.008*breath,.01,.016);
    bones[right.elbow].rotation.set((older ? -1.18 : fitter ? -.72 : skipper ? -.11 : -.45)-.072*emphasis,
      older ? -.55 : -.18,older ? -.11 : 0);
    bones[right.wrist].rotation.z = (older ? -.81 : -.12)-.052*emphasis;
    form.gesture(emphasis,breath);
    let horizontal=0, vertical=0;
    if (targetWorldPosition && Number.isFinite(targetWorldPosition.x+targetWorldPosition.y+targetWorldPosition.z)) {
      group.worldToLocal(target.copy(targetWorldPosition));
      const x = target.x/mesh.scale.x, z = target.z/mesh.scale.z-.09;
      horizontal=limit(Math.atan2(x,z),-.89,.89);
      vertical=limit(Math.atan2(1.585-target.y/mesh.scale.y,Math.max(.06,Math.hypot(x,z))),-.42,.45);
    }
    if (!motion || time===0) {
      yaw=horizontal;
      pitch=vertical;
    } else {
      yaw=damp(yaw,horizontal,7,step);
      pitch=damp(pitch,vertical,8,step);
    }
    const nod = voice*.032*Math.sin(elapsed*5.7)+breath*.005;
    head.rotation.set(pitch*.84-chest.rotation.x+nod,yaw*.85-chest.rotation.y,
      (look.skipper ? -.047 : .022)-sway*.75+emphasis*.014,'YXZ');
    gaze.position.x = .0042*limit(horizontal-yaw*.79,-.5,.5);
    gaze.position.y = -.004*limit(vertical-pitch*.75,-.45,.45);
    const blink = motion ? (time+look.phase) % (4.1+look.phase*.15) : 0;
    eyes.scale.y = 1-.93*Math.max(0,1-Math.abs(blink-2.15)/.088);
    const syllable = .51+.32*Math.sin(19.1*elapsed)+.17*Math.sin(31.4*elapsed);
    jaw.rotation.x = .066*voice*syllable;
    const lid = (1-eyes.scale.y)/.93;
    eyePair.update(lid,limit(horizontal-yaw*.85,-.3,.3),limit(pitch*.84-vertical+nod,-.3,.3));
    face.update(lid,voice*syllable);
  }
  function dispose() {
    if (disposed) return;
    disposed = true;
    group.removeFromParent();
    face.dispose();
    eyePair.dispose();
    disposeHair();
    mesh.skeleton.dispose();
    mesh.geometry.dispose();
    mesh.material.map.dispose();
    mesh.material.dispose();
  }
  update();
  return {group,update,dispose};
}
