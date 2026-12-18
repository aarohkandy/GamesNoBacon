import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Signature } from '../src/authority/hand.js';
import { nibPosition } from '../src/authority/tag.js';

test('a stroke stops when the player releases, pauses, or puts the pen down', () => {
  const hand=new Signature();
  hand.hold(true); hand.update(.6);
  assert.equal(hand.mode,'survey');
  hand.pickUp();
  hand.hold(true);
  hand.update(.5);
  const partial=hand.progress;
  assert.ok(partial>0 && partial<1);
  hand.pause(true);
  hand.update(2);
  hand.pause(false);
  hand.update(2);
  assert.equal(hand.progress,partial);
  hand.hold(true); hand.update(.12); hand.hold(false); hand.update(2);
  assert.ok(hand.progress>partial && hand.progress<1);
  hand.putBack();
  assert.equal(hand.progress,0);
  assert.equal(hand.mode,'survey');
});

test('pointer, assisted and held input can all complete the same decision without auto-accepting', () => {
  for(const input of ['drag','assist','hold']) {
    const hand=new Signature();
    hand.pickUp();
    if(input==='drag') {
      hand.drag(.64);
      hand.drag(.32);
      assert.equal(hand.progress,.64);
      hand.drag(2);
    } else {
      if(input==='hold') hand.hold(true);
      else hand.assist();
      for(let i=0;i<160;i++) hand.update(.025);
    }
    assert.equal(hand.progress,1);
    assert.equal(hand.mode,'signed');
    hand.putBack();
    assert.equal(hand.mode,'survey');
    assert.equal(hand.progress,0);
  }
});

test('the nib stays in the signature field and above the paper for the whole name',()=>{
  for(let i=0;i<=600;i++) {
    const p=nibPosition(i/600);
    assert.ok(p.x>.3 && p.x<2.55);
    assert.ok(p.z>.18 && p.z<.78);
    assert.equal(p.y,.045);
  }
});

test('the real signature starts at the top of the V, unlike the forged receipt', () => {
  const start = nibPosition(0);
  assert.ok(start.x < .4 && start.z < .3, 'Venn must come before Mara');
});
