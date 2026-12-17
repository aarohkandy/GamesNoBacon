import { writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { join } from 'node:path';

// Tee the game's Web Audio master when it connects to the speakers. This
// records only audio the new game tab generates. No microphone or tab sharing.
export function listenToMix() {
  const connect = AudioNode.prototype.connect;
  let stream;
  AudioNode.prototype.connect = function (...args) {
    const result = Reflect.apply(connect, this, args);
    if (args[0] === this.context.destination) {
      stream ??= /** @type {AudioContext} */ (this.context).createMediaStreamDestination();
      Reflect.apply(connect, this, [stream, args[1] ?? 0]);
    }
    return result;
  };
  let recorder, clips;
  window.beginGameMix = () => {
    if (!stream) throw new Error('No game mix available');
    recorder = new MediaRecorder(stream.stream, { mimeType: 'audio/webm;codecs=opus', audioBitsPerSecond: 160000 });
    clips = [];
    recorder.ondataavailable = e => clips.push(e.data);
    recorder.start();
    return Date.now() / 1000;
  };
  window.endGameMix = () => new Promise((resolve, reject) => {
    recorder.onerror = e => reject(e.error);
    recorder.onstop = () => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result).split(',')[1]);
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(new Blob(clips));
    };
    recorder.stop();
  });
}

export function timeline(times) {
  const lines = ['ffconcat version 1.0'];
  assert.ok(times.length >= 2, 'At least two video frames are required');
  for (const [i, t] of times.entries()) {
    assert.ok(Number.isFinite(t));
    lines.push('file ' + i + '.jpg', 'option framerate 1000');
    if (i + 1 < times.length) {
      const duration = times[i + 1] - t;
      assert.ok(duration > 0, 'Frames must be in chronological order');
      lines.push('duration ' + duration.toFixed(6));
    }
  }
  return lines.join('\n') + '\n';
}

export async function record(page, dir, play) {
  const cdp = await page.context().newCDPSession(page);
  const times = [];
  let error;
  cdp.on('Page.screencastFrame', ({ data, metadata: { timestamp }, sessionId }) => {
    cdp.send('Page.screencastFrameAck', { sessionId }).catch(e => { error ??= e; });
    if (error || !timestamp || timestamp - (times.at(-1) || 0) < 0.022) return;
    try {
      if (times.length >= 1400) throw new Error('Capture reached the 1400-frame limit');
      writeFileSync(join(dir, times.length + '.jpg'), Buffer.from(data, 'base64'));
      times.push(timestamp);
    } catch (e) { error = e; }
  });
  const mixStart = await page.evaluate(() => window.beginGameMix());
  await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 90, maxWidth: 1280, maxHeight: 720 });
  try {
    await play();
  } finally {
    await cdp.send('Page.stopScreencast');
  }
  const mix = await page.evaluate(() => window.endGameMix());
  if (error) throw error;
  writeFileSync(join(dir, 'mix.webm'), Buffer.from(mix, 'base64'));
  writeFileSync(join(dir, 'frames.ffconcat'), timeline(times));
  const duration = times.at(-1) - times[0];
  const gaps = times.slice(1).map((t, i) => t - times[i]).sort((a, b) => a - b);
  const report = { frames: times.length, duration, fps: (times.length - 1) / duration,
    p95Gap: gaps[Math.floor(gaps.length * 0.95)], maxGap: gaps.at(-1), audioTrim: times[0] - mixStart };
  console.log('Capture', report);
  writeFileSync(join(dir, 'capture.json'), JSON.stringify(report, null, 2));
}
