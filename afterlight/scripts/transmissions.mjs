import { pathToFileURL } from 'node:url';
import { landingSignals, broadcastLines } from '../src/story/channels.js';
import { dialogueId } from '../src/dialogue-id.js';

export function transmissions() {
  const clips = {};
  const add = (scene,speaker,text) => {
    const id = dialogueId(speaker,text);
    if (clips[id]) throw new Error('Duplicate call ' + id);
    clips[id] = {speaker,text,uses:[{scene,line:-1}]};
  };
  for (const {source,plea} of landingSignals) add('ferry-landings',source,plea);
  for (const {monitor,clear} of broadcastLines) {
    add('spire-entry',monitor[0],monitor[1]);
    add('spire-entry',clear[0],clear[1]);
  }
  return clips;
}
if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  console.log(JSON.stringify(transmissions(),null,2));
}
