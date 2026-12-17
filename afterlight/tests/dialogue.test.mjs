import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dialogueId } from '../src/dialogue-id.js';
import { DialogueTrack, createReplay } from '../src/dialogue.js';

function recording(factory = (catalog,settings) => new DialogueTrack(catalog,settings)) {
  const events=[], failures=[], players=[];
  const catalog = {[dialogueId('Mara','Here.')]:3.8,[dialogueId('Sil','There.')]:2.1};
  const track = factory(catalog,{
    onActivity:value=>events.push(value),
    onError:error=>failures.push(error),
    create(url) {
      const clip = {
        url, currentTime:0, plays:0, paused:true,
        play() { this.paused=false; this.plays++; return new Promise((_,reject)=>{this.reject=reject;}); },
        pause() { this.paused=true; },
        removeAttribute(key) { assert.equal(key,'src');this.url=''; },
        load() { this.unloaded=true; },
      };
      players.push(clip);
      return clip;
    },
  });
  return {track,events,failures,players};
}

test('speech follows the exact line and releases old audio on a cut', async () => {
  const {track,events,failures,players}=recording();
  track.start('', 'No narrator.');
  track.start('Mara','Different line.');
  assert.equal(players.length,0);
  track.start('Mara','Here.');
  const previous=players[0], staleEnd=previous.onended;
  assert.match(previous.url,/^\.\/assets\/voices\/[a-f0-9]{16}\.m4a$/);
  previous.currentTime=1.8;
  assert.ok(Math.abs(track.remaining-2)<1e-6);
  track.start('Sil','There.');
  assert.equal(previous.unloaded,true);
  previous.reject(new Error('superseded'));
  staleEnd();
  await Promise.resolve();
  assert.equal(track.remaining,2.1);
  players[1].onended();
  assert.deepEqual(events,[true,false,true,false]);
  assert.deepEqual(failures,[]);
  assert.equal(track.remaining,0);
});

test('pausing, resuming, muting and a genuine audio failure release the music mix', async () => {
  const {track,events,players,failures}=recording();
  track.setPaused(true);
  track.start('Mara','Here.');
  const clip=players[0];
  assert.equal(clip.plays,0);
  track.setPaused(false);
  track.setPaused(true);
  clip.reject(new Error('interrupted'));
  await Promise.resolve();
  assert.deepEqual(failures,[]);
  track.setPaused(false);
  track.setVolume(0);
  assert.equal(clip.volume,0);
  assert.equal(track.speaking,false);
  track.setVolume(.5);
  assert.equal(clip.volume,.5);
  clip.reject(new Error('unavailable'));
  await Promise.resolve();
  assert.equal(failures.length,1);
  assert.equal(clip.unloaded,true);
  assert.deepEqual(events,[true,false,true,false,true,false]);
});

test('transmissions cover all three distress calls and both states of every tower channel', async () => {
  const { transmissions } = await import('../scripts/transmissions.mjs');
  const calls = transmissions();
  assert.equal(Object.keys(calls).length,9);
  for (const [id,{speaker,text,uses}] of Object.entries(calls)) {
    assert.equal(id,dialogueId(speaker,text));
    assert.ok(['ferry-landings','spire-entry'].includes(uses[0].scene));
  }
});

test('the release installer rejects incomplete, unknown and corrupt takes without replacing the catalog', async t => {
  const { installVoices } = await import('../scripts/install-voices.mjs');
  const { mkdir,mkdtemp,readFile,writeFile,rm } = await import('node:fs/promises');
  const { resolve } = await import('node:path');
  const root=await mkdtemp(resolve(import.meta.dirname,'../.runtime-test-dialogue-'));
  t.after(()=>rm(root,{recursive:true,force:true}));
  const catalog=resolve(root,'src/voice-catalog.js');
  await mkdir(resolve(root,'src'));
  await writeFile(catalog,'untouched');
  const a='f123456789abcdef', b='f123456789abcdee';
  const known = {[a]:{},[b]:{}};
  const save = data => writeFile(resolve(root,'durations.json'),JSON.stringify(data));
  await save({[a]:2});
  await writeFile(resolve(root,a+'.m4a'),new Uint8Array(600));
  await assert.rejects(installVoices(root,root,known),/Missing 1/);
  await save({[a]:2,[b]:0});
  await assert.rejects(installVoices(root,root,known),/Invalid recording/);
  await save({'../invalid':.5});
  await assert.rejects(installVoices(root,root,known),/Unknown recording/);
  assert.equal(await readFile(catalog,'utf8'),'untouched');
  await writeFile(resolve(root,b+'.m4a'),new Uint8Array(500));
  await save({[a]:2,[b]:3});
  assert.deepEqual(await installVoices(root,root,known),{recordings:2,missing:0,seconds:5});
  assert.match(await readFile(catalog,'utf8'),/voiceCatalog/);
});

test('the transcript replays exactly one audible line and clears the right button on finish or mute', () => {
  const {track,players,events} = recording(createReplay);
  const done = [];
  assert.equal(track.has('Mara','Here.'),true);
  assert.equal(track.has('Sil','Here.'),false);
  track.play('Mara','Here.',()=>done.push('Mara'));
  const stale = players[0].onended;
  track.play('Sil','There.',()=>done.push('Sil'));
  stale();
  assert.deepEqual(done,['Mara']);
  players[1].onended();
  track.play('Mara','Here.',()=>done.push('end'));
  track.setVolume(0);
  track.stop();
  assert.deepEqual(done,['Mara','Sil','end']);
  assert.deepEqual(events,[true,false,true,false,true,false]);
});
