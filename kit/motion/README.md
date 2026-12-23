# kit/motion: captured body movement on the kit/humans skeleton

Copy `motion.js` and the `clips/` you need into your game. Needs three.js + GLTFLoader, nothing else.
Clips are small GLBs (skeleton + one animation, 30 fps); `motion.js` fits them to any humans body at load.

## Clips
| | loops | one-shots (LoopOnce, clampWhenFinished) |
|---|---|---|
| standing | idle (weight shifts, breathing), idle_heavy, idle_look, look_wary, search | |
| walking | walk, walk_slow, walk_sad, careful_walk, carry_walk | |
| sitting, kneeling | sit, sit_think (chin in hands), bowed (grief), kneel (hand on a shoulder) | sit_down, stand_up, kneel_down, kneel_up |
| hands | hold (heavy, both arms), rail (right hand gripping) | reach, lift |
| combat | run, run_back, walk_back, strafe_l/r, run_l/r, crouch_idle, crouch_walk | stop, fall (backwards, ends lying), duck (covers head) |
| dark | dark_idle, dark_walk, grope_walk (hands out) | |

Sit and kneel clips share one origin (where the person stood): do not move the actor between them.
`stop` (run to a halt) plays in place: move the actor forward by `clip.userData.travel[round(time*30)]` metres.
Seats under a 1.68 m body: sit 0.45 m, sit_think 0.42 m, bowed 0.55 m.

## Option A: keep your own AnimationMixer (Afterlight cast.js)
```js
import { loadMotion, motionClips } from './kit/motion.js';
const lib = await loadMotion(new URL('./kit/clips/', import.meta.url), ['idle', 'walk']);   // once
for (const clip of motionClips(model, lib)) actions[clip.name] = mixer.clipAction(clip);    // per actor, replaces the built-in clips of the same name
// clip.userData.speed = m/s this body walks at; move the actor at that speed (or set timeScale = yours / it)
```

## Option B: let Motion run the body (working example: example.html)
```js
const m = new Motion(model, await loadMotion(base, ['idle', 'walk', 'run']));
m.play('idle');                       // crossfade .35 s; play(name,{layer:'upper'}) = arms/torso only, over the legs
m.once('kneel').then(() => ...);      // one-shot, holds its last frame
m.move(vx, vz, {crouch, dark});       // velocity in the character's frame: blends idle/walk/run/strafe, no sliding
m.lookAt(point);                      // spine, neck and head turn to it (null to let go)
m.reach('r', point);                  // IK hand on a world point
m.hold(gun, {type:'rifle', grip, fore, forward, aim}); m.recoil();   // both hands on the weapon by IK
m.shield(1); m.flinch(lightPos); m.hit(bulletDir);
m.update(dt);                         // every frame, then render
```

Try it: `node test.mjs out.png 'body=mara&clip=walk'` (headless, muted).
Check every clip (loads, no NaN, feet on the floor): `node test.mjs out.png 'body=mara' "$(cat check.js)"`.

## Sources and licences
- 100STYLE, Ian Mason (https://www.ianxmason.com/100style/), CC BY 4.0. Credit required: "The 100STYLE Dataset - Ian Mason". Retargeted, trimmed, looped.
- CMU Graphics Lab Motion Capture Database: "The motion capture data may be copied, modified, or redistributed without permission." Quotes, credit lines and how it was fetched: LICENCES.md.

Rebuild: `clips.py` (what is cut from what), `retarget.py` (headless Blender), `proof.py` (contact sheets).
