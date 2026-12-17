import { pathToFileURL } from 'node:url';
import { dialogueId } from '../src/dialogue-id.js';
import { nodes } from '../src/story/index.js';
import { exploreStory } from '../tests/paths.mjs';

export function voiceManifest(story = nodes) {
  const { statesByNode } = exploreStory(story);
  const clips = {};
  for (const scene of story) {
    const states = statesByNode.get(scene.id);
    if (!states) continue;
    for (const [line, [speaker, script]] of scene.lines.entries()) {
      if (!speaker) continue;
      const variants = new Map();
      if (typeof script === 'function') {
        // Keep one concrete witness per variant. Other states may also deliver it.
        for (const state of states) {
          const text = script(state);
          if (!variants.has(text)) variants.set(text, state);
        }
      } else {
        variants.set(script, undefined);
      }
      for (const [text, exampleState] of variants) {
        if (typeof text !== 'string' || !text.trim()) throw new Error('Missing dialogue at ' + scene.id + '/' + line);
        const id = dialogueId(speaker, text);
        const clip = clips[id] ??= { speaker, text, uses: [] };
        if (clip.speaker !== speaker || clip.text !== text) throw new Error('Dialogue ID collision at ' + id);
        clip.uses.push({ scene: scene.id, line, ...(exampleState && { exampleState }) });
      }
    }
  }
  return clips;
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  console.log(JSON.stringify(voiceManifest(), null, 2));
}
