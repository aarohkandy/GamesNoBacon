import { execFileSync, spawnSync } from 'node:child_process';
import assert from 'node:assert/strict';
import { resolve } from 'node:path';

// Decode all frames. Downsampling is limited to this diagnostic pass.
export function verify(path, expectedDuration) {
  const { streams } = JSON.parse(execFileSync('ffprobe', ['-loglevel', 'error', '-show_streams', '-of', 'json', path],
    { encoding: 'utf8' }));
  assert.deepEqual(streams.map(s => s.codec_name), ['h264', 'aac']);
  const [video] = streams;
  assert.equal(video.width, 1280);
  assert.equal(video.height, 720);
  assert.equal(video.avg_frame_rate, '30/1');
  const seconds = expectedDuration ?? Number(video.duration);
  assert.ok(seconds >= 5, 'Capture ended too soon');
  assert.ok(streams.every(s => Math.abs(Number(s.duration) - seconds) < 0.25), 'Audio and video durations disagree');
  const probe = spawnSync('ffmpeg', ['-nostdin', '-xerror', '-nostats', '-hide_banner', '-threads', '2', '-filter_threads', '1',
    '-i', path, '-vf', 'fps=10,scale=160:90,freezedetect=n=-47dB:d=0.9', '-af', 'volumedetect', '-f', 'null', '-'],
  { encoding: 'utf8' });
  if (probe.error) throw probe.error;
  assert.equal(probe.status, 0, probe.stderr);
  const peak = Number(probe.stderr.match(/max_volume: ([-.0-9]+) dB/)?.[1]);
  const average = Number(probe.stderr.match(/mean_volume: ([-.0-9]+) dB/)?.[1]);
  assert.ok(peak > -60, 'No game audio detected');
  assert.doesNotMatch(probe.stderr, /freeze_start:/, 'Capture froze for 0.9 seconds or longer');
  console.log('Decoded', { frames: Number(video.nb_frames), seconds, peak, average });
}
if (process.argv[1] && resolve(process.argv[1]) === import.meta.filename) {
  assert.ok(process.argv[2], 'Supply at least one video to verify');
  for (const file of process.argv.slice(2)) verify(file);
}
