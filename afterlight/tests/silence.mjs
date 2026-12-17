import assert from 'node:assert/strict';

// Count attempts inside the page, independently of Chromium's output mute.
export async function observeAudio(page) {
  await page.addInitScript(() => {
    window.testContexts = [];
    window.AudioContext = class extends AudioContext {
      constructor(...args) {
        super(...args);
        window.testContexts.push(this);
      }
    };
    window.testVoices = [];
    const play = HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play = function() {
      window.testVoices.push(this);
      return play.call(this);
    };
  });
}

export async function assertSilent(page) {
  const activity = await page.evaluate(() => ({
    contexts: window.testContexts.length,
    plays: window.testVoices.length,
    files: performance.getEntriesByType('resource').filter(r => r.name.endsWith('.m4a')).length,
  }));
  assert.deepEqual(activity, {contexts:0, plays:0, files:0}, 'sound started without permission');
}
