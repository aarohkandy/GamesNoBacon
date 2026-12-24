// The small things people hold: the lantern, a sheet of paper, a handset, a mug.
import * as T from 'three';
import { createLantern } from '../../lantern-model.js';

/** @type {[string, RegExp][]} */
const KINDS = [['lantern', /lantern/], ['paper', /paper|order|photo|letter|tag|notebook|page|ledger|chit|form|poster/],
  ['phone', /phone|handset|receiver|radio-handset/], ['mug', /mug|cup|tea/]];
/** What a staging verb puts in a hand, or null. Verbs that only look at or touch a thing hold nothing. */
export function heldKind(verb = '') {
  if (!/^(hold|carry|lift|take|offer|read|unfold|show|give|hand|clutch|keep|turn)/.test(verb)) return null;
  return KINDS.find(([, words]) => words.test(verb))?.[0] ?? null;
}

export function makeHeld(kind) {
  if (kind === 'lantern') {
    const lantern = createLantern({quality:'low'});
    const box = new T.Box3().setFromObject(lantern.group), size = box.getSize(new T.Vector3());
    const scale = .28 / size.y;
    const object = new T.Group(), body = lantern.group;
    body.scale.setScalar(scale);
    body.position.y = -box.max.y * scale; // hangs from its ring
    object.add(body);
    return {object, hand:'right', hangs:true, grip:{type:'small'}, dispose:() => lantern.dispose?.()};
  }
  const [geometry, material, grip] = kind === 'paper'
    ? [new T.BoxGeometry(.19, .002, .14), new T.MeshStandardMaterial({color:0xbdb198, roughness:.9}), {type:'flat'}]
    : kind === 'phone'
      ? [new T.CapsuleGeometry(.024, .13, 4, 10), new T.MeshStandardMaterial({color:0x14110f, roughness:.35}), {type:'small'}]
      : [new T.CylinderGeometry(.038, .034, .09, 20), new T.MeshStandardMaterial({color:0xb9b4a6, roughness:.3}), {type:'cup'}];
  const object = new T.Mesh(geometry, material);
  object.castShadow = object.receiveShadow = true;
  return {object, hand:'right', grip, dispose() { geometry.dispose(); material.dispose(); }};
}
