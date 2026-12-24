// The people: everyone on screen is the shared cast (kit/people). This file keeps the calls the film
// makes (preload, createActor) and turns a line's mood and voice into the kit's cues, face and mouth.
// Staging notes from the story reach the same people through acting/direct.js.
import * as T from 'three';
import { direct } from './acting/direct.js';
import { dress } from './acting/held.js';

export { direct };

// loaded on first use: the kit imports `three` by name, which only the page's import map resolves
let kit = null;
const people = () => kit ??= import('../../../kit/people/people.js');

// Mara's oilskin cap (kit/people/headwear.js): her head everywhere she is seen close or at play distance
let capData = null;
const cap = () => capData ??= import('../../../kit/people/headwear.js')
  .then(async made => ({made, data:await made.loadHeadwear(new URL('../../../kit/people/assets/headwear/', import.meta.url).href)}))
  .catch(error => { console.warn('Afterlight cap missing', error); return null; });

// how wet skin and cloth are, by place: out in the rain, or just come in from it. Every other place is dry,
// and so is the gate nine years ago.
const WET = {bay:.85, lane:.9, quay:.9, deck:.9, stairs:.85, market:.8, heights:.9, wheelhouse:.4, kitchen:.4, sump:.35};
export const rainOn = place => people().then(k => k.setWet(WET[place] ?? 0));
// the kit sends a person's textures to the card as they load, and need not open a context of its own to ask
// which formats there are (430 ms in one task on an M3 Pro). Call before the first createActor.
export const useRenderer = renderer => people().then(k => k.setRenderer(renderer)).catch(() => {});

// names the sets and film still ask for that are not in the cast
const ALIAS = {voss:'ines', mum:'oda', oldman:'old_man', spare:'company_2',
  // the people the story names by their work wear townsfolk and crew bodies
  porter:'townsfolk_3', clerk:'townsfolk_5', nurse:'townsfolk_6', watchman:'townsfolk_4', woman:'townsfolk_2', girl:'townsfolk_1',
  boy:'townsfolk_3', bride:'townsfolk_1', keeper:'striker_2', attendant:'townsfolk_6', trader:'townsfolk_2', courier:'striker_1',
  gatekeeper:'company_1', magistrate:'company_2', operator:'striker_3', mayor:'townsfolk_4'};
// people far off are townsfolk, never a second Mara on the stairs
const FAR = {spare:'townsfolk_3', sil:'townsfolk_1', ines:'townsfolk_2', teo:'townsfolk_4', mara:'townsfolk_6', oda:'townsfolk_5'};
const LEADS = new Set(['mara', 'sil', 'teo', 'ines', 'oda', 'old_man']);
function wanted(name, {silhouette = false, lite = false, far = false} = {}) {
  if (far) return {who:FAR[name] ?? name, lod:'far'};
  if (silhouette) return {who:FAR[name] ?? 'townsfolk_3', lod:'far'};
  const who = ALIAS[name] ?? name;
  return {who, lod:LEADS.has(who) && !lite ? 'hero' : 'near'};
}

/** Fetch a scene's people ahead of time (during a choice); createActor then has nothing to wait for. */
export const preload = async (names, lite = false) => {
  const {preload:load} = await people();
  return Promise.all(names.map(name => {
    const {who, lod} = wanted(name, {lite});
    if (who === 'mara') cap();
    return load([who], {lod}).catch(() => null);
  }));
};

// what a line's mood does to a face: [feeling, weight] and what someone not speaking does
const MOOD = {
  grief:{feel:['grief', .7], still:'listen-sad'}, hush:{feel:['worry', .45], still:'listen-sad'},
  warm:{feel:['warm', .55], still:'listen'}, dawn:{feel:['warm', .35], still:'wait'},
  tension:{feel:['worry', .65], still:'nervous'}, storm:{feel:['worry', .55], still:'listen'},
  fear:{feel:['fear', .7], still:'nervous'}, resolve:{feel:['neutral', 1], still:'think'},
  machine:{feel:['tired', .4], still:'think'}, rain:{feel:['tired', .3], still:'wait'},
};
const PLAIN = {feel:['neutral', 1], still:'wait'}; // no line: a sitting for a portrait
const TALK = {grief:'talk-sad', hush:'talk-sad', tension:'talk-firm', resolve:'talk-firm', storm:'talk-firm'};
let heardAt = -10, clock = 0; // when anyone last spoke, so the others turn listener

/** Far-off figures are posed once by the sets that place them. They keep themselves moving from their own
 *  drawing: a walk while something carries them along, a quiet idle while it does not. */
function alive(person) {
  const at = new T.Vector3(), was = new T.Vector3();
  let last = 0, walking = false;
  person.meshes[0].onBeforeRender = () => {
    const now = performance.now(), dt = (now - last) / 1000;
    if (dt < .012) return; // a mirror or a second pass in the same frame
    person.root.getWorldPosition(at);
    const speed = last && dt < .5 ? Math.hypot(at.x - was.x, at.z - was.z) / dt : 0;
    was.copy(at);
    last = now;
    if (speed > .08 !== walking) {
      walking = !walking;
      person.play(walking ? 'walk' : 'idle', {root:false, at:Math.random()});
    }
    person.update(Math.min(dt, .05));
  };
}

/** Both eyes catch the lamp: the strongest lamp's own light, mirrored in the cornea on the side that lamp
 *  is on, and only where the lids leave the eye open. The sets' lamps seldom sit where an eye can mirror them,
 *  so the mirror is drawn; how bright is the light that lands there, shadows and all, so black stays black.
 *  It reads the light uniforms the program already has: no lamp and no program is added. */
function eyeLight(root) {
  const each = (count, type, list, info) => `
    #if ${count} > 0
    for ( int i = 0; i < ${count}; i ++ ) {
      ${type} lamp = ${list}[ i ];
      ${info};
      float lum = dot( one.color, vec3( 0.2126, 0.7152, 0.0722 ) );
      bare += lum * saturate( dot( geometryNormal, one.direction ) );
      // a lamp behind the head has no mirror in an eye
      float weigh = lum * smoothstep( -0.35, 0.25, dot( one.direction, geometryViewDir ) );
      if ( weigh > best ) { best = weigh; from = one.direction; colour = one.color; }
    }
    #endif`;
  root.traverse(o => {
    const material = o.userData.eyeKit?.startsWith('eye') ? o.material : null;
    if (!material) return;
    const before = material.onBeforeCompile;
    material.onBeforeCompile = (shader, renderer) => {
      before.call(material, shader, renderer);
      if (!shader.fragmentShader.includes('eCornea') || !shader.fragmentShader.includes('eUnderUp')) return; // the kit changed
      shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', `{
        float best = 0.0, bare = 0.0;
        vec3 from = vec3( 0.0, 0.0, 1.0 ), colour = vec3( 0.0 );
        IncidentLight one;
        ${each('NUM_DIR_LIGHTS', 'DirectionalLight', 'directionalLights', 'getDirectionalLightInfo( lamp, one )')}
        ${each('NUM_SPOT_LIGHTS', 'SpotLight', 'spotLights', 'getSpotLightInfo( lamp, geometryPosition, one )')}
        ${each('NUM_POINT_LIGHTS', 'PointLight', 'pointLights', 'getPointLightInfo( lamp, geometryPosition, one )')}
        // how much of that really arrived: what the iris was lit by, against what it would be with nothing in the way
        float arrived = dot( reflectedLight.directDiffuse, vec3( 0.2126, 0.7152, 0.0722 ) ) * PI
          / max( dot( diffuseColor.rgb, vec3( 0.2126, 0.7152, 0.0722 ) ), 1e-5 );
        float lit = saturate( arrived / max( bare, 1e-4 ) );
        float lum = dot( colour, vec3( 0.2126, 0.7152, 0.0722 ) );
        // toward the lamp's side, and near enough the middle to stay on the cornea
        vec3 side = normalize( vec3( clamp( from.x * 0.45, -0.34, 0.34 ), clamp( from.y * 0.4 + 0.14, 0.04, 0.34 ), 0.89 ) );
        float glint = pow( max( dot( reflect( -normalize( vViewPosition ), normal ), side ), 0.0 ), 110.0 );
        outgoingLight += mix( vec3( 1.0 ), colour / max( lum, 1e-4 ), 0.6 ) * min( lum * 0.35, 0.6 )
          * lit * glint * eCornea * smoothstep( 0.1, 0.7, eUnderUp );
      }
      #include <opaque_fragment>`);
    };
    material.customProgramCacheKey = () => 'kit-eyeball-lit';
  });
}

/** Mara and Sil are told apart by her coat: the mustard of it gives off a little light of its own, so it reads
 *  clearly lighter than anyone beside her in the darkest places too. Only mustard cloth on her body answers
 *  (skin and the wool under the coat do not); no lamp is added. */
export const coatGlow = {value:.09};
function lightCoat(root) {
  root.traverse(o => {
    const material = o.isMesh && o.material?.name === 'body' ? o.material : null;
    // the kit's people share their materials: patched twice, the shader declares coatGlow twice and her coat is gone
    if (!material || material.userData.coatLit) return;
    material.userData.coatLit = true;
    const before = material.onBeforeCompile, key = material.customProgramCacheKey;
    material.onBeforeCompile = (shader, renderer) => {
      before.call(material, shader, renderer);
      shader.uniforms.coatGlow = coatGlow;
      shader.fragmentShader = 'uniform float coatGlow;\n' + shader.fragmentShader.replace('#include <opaque_fragment>', `{
        float red = max( diffuseColor.r, 1e-4 );
        float mustard = smoothstep( 0.22, 0.12, diffuseColor.b / red ) * smoothstep( 0.24, 0.32, diffuseColor.g / red );
        outgoingLight += mustard * ( outgoingLight * 0.25 + diffuseColor.rgb * coatGlow );
      }
      #include <opaque_fragment>`);
    };
    material.customProgramCacheKey = () => key.call(material) + '-coat';
  });
}

export async function createActor(name, options = {}) {
  const api = await people();
  const {who, lod} = wanted(name, options);
  await api.preload([who], {lod});
  const worn = who === 'mara' && !options.silhouette ? await cap() : null;
  const person = api.createPerson(who, {lod});
  const root = person.root, owned = [];
  root.name = name;
  let hat = null;
  try { hat = worn?.made.attachHeadwear(person, worn.data, {lod, wet:api.wetness}) ?? null; } catch (error) { console.warn('Afterlight cap', error); }
  for (const mesh of person.meshes) {
    mesh.castShadow = !options.silhouette;
    mesh.receiveShadow = !options.silhouette;
    mesh.frustumCulled = false;
    if (options.silhouette) { // far off in the rain: the same clothes, sunk into the dark
      const dim = m => { const c = m.clone(); c.color?.multiplyScalar(.4); c.onBeforeCompile = m.onBeforeCompile; c.customProgramCacheKey = m.customProgramCacheKey; owned.push(c); return c; };
      mesh.material = Array.isArray(mesh.material) ? mesh.material.map(dim) : dim(mesh.material);
    }
  }
  // the trader (spire-aprons only) has been in the water: her own copies of cloth and hair, darker; the cloth is dull
  // and only glints at its edges (the kit's rain already takes a third off its roughness; glossier still reads as varnish)
  if (name === 'trader' && !options.silhouette) for (const mesh of person.meshes) {
    const soak = m => {
      if (m.name !== 'body' && m.name !== 'hair') return m;
      const c = m.clone(); c.color.multiplyScalar(.6);
      if (m.name === 'body') { c.roughness = 2.4; c.specularIntensity = .22; } else c.roughness *= .68;
      c.onBeforeCompile = m.onBeforeCompile; c.customProgramCacheKey = m.customProgramCacheKey; owned.push(c); return c;
    };
    mesh.material = Array.isArray(mesh.material) ? mesh.material.map(soak) : soak(mesh.material);
  }
  if (!options.silhouette && !options.far) dress(root); // what they may hold, hidden, so it is compiled now
  const bone = key => person.bones['Bip01 ' + key];
  const head = bone('Head'), eyes = [bone('LEye'), bone('REye')].filter(Boolean), hand = bone('R Hand');
  const jaw = person.morphs.map(m => [m, Object.entries(m.morphTargetDictionary).find(([k]) => /(^|_)jawOpen$/i.test(k))?.[1]])
    .filter(([, i]) => i !== undefined);
  const eye = new T.Vector3(), ahead = new T.Vector3(), aim = new T.Vector3();
  const lids = person.morphs.flatMap(m => Object.entries(m.morphTargetDictionary).filter(([k]) => /eyeLookDown/i.test(k))
    .map(([, i]) => [m.morphTargetInfluences, i]));
  if (!options.silhouette && !options.far) eyeLight(root);
  if (who === 'mara' && !options.silhouette && !options.far) lightCoat(root);
  let clip = 'idle', cue = '', felt = '', track = null, said = 0, talking = 0, loud = 0;
  person.update(.05);
  if (options.silhouette || options.far) alive(person);

  const actor = {
    root, name, person,
    /** what the staging notes asked for; acting/direct.js fills it, a new line clears it */
    staged:/** @type {any} */ (null),
    /** [feeling, weight] while a choice is weighed; film.js sets it */
    reaction:/** @type {[string, number]|null} */ (null),
    play(next) {
      if (next === clip) return;
      clip = next;
      cue = '';
      person.stop?.(.3);
      person.play(next, {root:false, fade:.35});
    },
    // only the chain up from the bone: the whole skeleton, at every try of every shot, held a cut for 45 ms
    head(target) {
      if (eyes.length !== 2) return head.getWorldPosition(target);
      for (const bone of eyes) bone.updateWorldMatrix(true, false);
      return target.setFromMatrixPosition(eyes[0].matrixWorld).add(eye.setFromMatrixPosition(eyes[1].matrixWorld)).multiplyScalar(.5);
    },
    hand(target) { return hand.getWorldPosition(target); },
    /** who is attended to on this frame (film.js); acting/direct.js reads it */
    eyes:/** @type {any} */ (null),
    place(position, yaw) { root.position.copy(position); root.rotation.y = yaw; },
    lamp() {},
    update(dt, {look = null, mouth = 0, mood = '', still = false, speech = null} = {}) {
      clock += dt / 4; // several people share it; only the order of magnitude matters
      const speaking = Boolean(speech) || mouth > .02;
      if (speaking) { talking = .8; heardAt = clock; } else talking -= dt;
      const tone = MOOD[mood] ?? PLAIN, staged = actor.staged, eyes = actor.eyes;
      // weighing a choice (film.js) comes before the staging note, which comes before the line's mood
      let feel = actor.reaction ?? eyes?.feel ?? (staged?.feel && staged.feel !== 'neutral' ? [staged.feel, .75] : tone.feel);
      // a listener's face answers once the words have reached it, not before them
      if (!actor.reaction && eyes?.feel && !eyes.speaking && eyes.since < .7 && felt) feel = null;
      if (feel?.[0] === 'tired') feel = ['tired', Math.min(feel[1], .45)]; // more is a face asleep
      if (feel && felt !== feel.join()) {
        // a feeling comes in within a second and is let go slowly
        const easing = felt && +felt.split(',')[1] > feel[1];
        felt = feel.join();
        person.feel(feel[0], feel[1], still ? .05 : easing ? 2.6 : .9);
      }
      // walking, sitting or busy with something: the body keeps to it and only the face talks
      const want = talking > 0 ? TALK[mood] ?? 'talk' : staged?.cue ?? (clock - heardAt < 1.5 ? (tone.still.startsWith('listen') ? tone.still : 'listen') : tone.still);
      if (want !== cue && (clip === 'idle' || clip === 'sit') && !staged?.busy) { cue = want; person.act(want); }
      // no line and nothing to look at is a sitting: straight ahead, into the lens
      if (still && !mood) look = actor.head(ahead).add(eye.set(Math.sin(root.rotation.y), 0, Math.cos(root.rotation.y)));
      let point = eyes?.own ? look : staged?.look?.(actor) ?? look;
      // close in, a chin dropped past fifteen degrees hides the eyes behind the hairline; further off, work in the
      // hands may draw the head down, but not so far that the lids shut over it
      if (point && eyes) {
        const head = actor.head(ahead);
        point = aim.copy(point);
        point.y = Math.max(point.y, head.y - (eyes.level ? .27 : .45) * Math.hypot(point.x - head.x, point.z - head.z));
      }
      // the kit ignores a point behind the back and looks ahead: somebody at a wheel turns their head as far as it goes
      if (point && eyes) {
        const head = actor.head(ahead), dx = point.x - head.x, dz = point.z - head.z;
        const off = Math.atan2(Math.sin(Math.atan2(dx, dz) - root.rotation.y), Math.cos(Math.atan2(dx, dz) - root.rotation.y));
        if (Math.abs(off) > 1.7) {
          const yaw = root.rotation.y + Math.sign(off) * 1.7, away = Math.hypot(dx, dz);
          point = aim.set(head.x + Math.sin(yaw) * away, point.y, head.z + Math.cos(yaw) * away);
        }
      }
      person.look(point, 1);
      if (still && !mood) for (let i = 0; i < 20; i++) person.update(.05);
      if (speech?.track !== track) {
        track = speech?.track ?? null;
        person.say(track, () => said);
      }
      said = speech?.time ?? 0;
      person.update(still ? Math.min(dt, .001) : dt);
      // never shut in a picture: the kit's lids follow a downward look almost closed (blinks are left whole)
      if (!person.dead) for (const [influences, i] of lids) influences[i] = Math.min(influences[i], .55);
      staged?.after();
      // no voice take (voices off): the mouth still moves with the words
      loud = T.MathUtils.damp(loud, speech ? 0 : mouth, 25, dt);
      if (!speech && loud > .02) for (const [mesh, i] of jaw) mesh.morphTargetInfluences[i] = Math.max(mesh.morphTargetInfluences[i], loud * .3);
    },
    dispose() {
      actor.staged?.clear?.();
      hat?.dispose();
      person.dispose();
      owned.forEach(m => m.dispose());
    },
  };
  return actor;
}
