import { createHash } from 'node:crypto';
import { access, mkdir, open, readFile, stat, writeFile } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const qaRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const output = path.join(qaRoot, 'tmp');
const image = path.join(output, 'walking_pair.jpg');
const handVideo = path.join(output, 'pose_squats.mp4');
const cachedImage = path.resolve(qaRoot, '../../parallax/.cache/fixtures/walking_pair.jpg');
const video = path.join(output, 'tactical-camera-extended.y4m');
const metadataPath = path.join(output, 'TACTICAL_FIXTURE.json');
const source = 'https://raw.githubusercontent.com/google-ai-edge/mediapipe-samples/main/examples/pose_landmarker/ios/PoseLandmarker/images/walking_pair.jpg';
const sha256 = '662f032dd4a4a1b936c4dc807f76279e9c574ed03a95e6771be9ea17d0374abb';
const handSource = 'https://raw.githubusercontent.com/tensorflow/tfjs-models/master/pose-detection/test_data/pose_squats.mp4';
const handSha256 = 'ea9151e447b301985d5d65666551ef863b369a2e0f3a71ddd58abef2e722f96a';
const recipe = 9;
// A 200 ms source interval left little room for inference before the game's
// 285 ms input expiry. Duplicate exposures at 10 Hz, with no interpolated poses.
const fps = 10;
const scenes = Object.freeze({
  blank: [0, 12],
  single: [12, 28],
  ability: [28, 40],
  pair: [40, 56],
  loss: [56, 68],
  reentry: [68, 84],
  handNeutral: [84, 112],
  handGesture: [112, 116],
  handRelease: [116, 128]
});

const hash = bytes => createHash('sha256').update(bytes).digest('hex');

async function acquire(target, url, expected, cached) {
  for (const candidate of [target, cached].filter(Boolean)) {
    try {
      const bytes = await readFile(candidate);
      if (hash(bytes) !== expected) throw new Error(`${path.basename(candidate)} checksum changed`);
      if (candidate !== target) await writeFile(target, bytes);
      return;
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
    }
  }
  const response = await fetch(url, { redirect: 'error' });
  if (!response.ok) throw new Error(`fixture download failed: ${response.status} ${response.statusText}`);
  const bytes = Buffer.from(await response.arrayBuffer());
  if (hash(bytes) !== expected) throw new Error(`${path.basename(target)} checksum changed`);
  await writeFile(target, bytes);
}

function run(command, args) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { stdio: ['ignore', 'inherit', 'inherit'] });
    child.once('error', reject);
    child.once('exit', code => code === 0 ? resolve() : reject(new Error(`${command} exited ${code}`)));
  });
}

async function current() {
  try {
    const metadata = JSON.parse(await readFile(metadataPath, 'utf8'));
    await access(video);
    const bytes = (await stat(video)).size;
    return metadata.recipe === recipe && metadata.sha256 === sha256 &&
      metadata.handSha256 === handSha256 && metadata.fps === fps &&
      JSON.stringify(metadata.scenes) === JSON.stringify(scenes) && bytes === metadata.bytes;
  } catch {
    return false;
  }
}

await mkdir(output, { recursive: true });
if (await current()) {
  console.log(`Tactical fixture already current at ${video}`);
  process.exit(0);
}

await acquire(image, source, sha256, cachedImage);
await acquire(handVideo, handSource, handSha256);
// Match the scene clock exactly, including the last VFR frame at each cut.
const duration = ([start, end]) => {
  const frames = (end - start) * fps;
  return `fps=${fps},tpad=stop_mode=clone:stop=${frames},trim=end_frame=${frames},setpts=PTS-STARTPTS`;
};
const graph = [
  '[0:v]setsar=1,format=yuv420p[blank]',
  '[1:v]crop=185:334:185:0,scale=960:720:force_original_aspect_ratio=decrease,pad=960:720:(ow-iw)/2:(oh-ih)/2:color=black,setsar=1,format=yuv420p[single]',
  // Approach briefly by 11% after buy, then return to neutral. A larger
  // crop lost identity near the peak and ran the player into spawn cover.
  `[2:v]crop=185:334:185:0,scale=960:720:force_original_aspect_ratio=decrease,pad=960:720:(ow-iw)/2:(oh-ih)/2:color=black,zoompan=z='1+0.055*(1-cos(2*PI*clip((on/${fps}-3)/1.6,0,1)))':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=1:s=960x720:fps=${fps},setsar=1,format=yuv420p[ability]`,
  // Preserve both full bodies and separate their touching hands with background.
  '[3:v]split=2[a][b]',
  '[a]crop=132:334:88:0,pad=188:334:0:0:color=black[left]',
  '[b]crop=132:334:220:0[right]',
  '[left][right]hstack,scale=960:720:force_original_aspect_ratio=decrease,pad=960:720:(ow-iw)/2:(oh-ih)/2:color=black,setsar=1,format=yuv420p[pair]',
  '[4:v]setsar=1,format=yuv420p[loss]',
  '[5:v]crop=185:334:185:0,scale=960:720:force_original_aspect_ratio=decrease,pad=960:720:(ow-iw)/2:(oh-ih)/2:color=black,setsar=1,format=yuv420p[reentry]',
  // On the third lift the left wrist reaches the shoulder without a held
  // pinch. Follow the subject with a fixed-size upper-body crop. Replay the
  // original exposures in reverse for release before the deep bend.
  "[6:v]trim=start_frame=52:end_frame=58,setpts=PTS-STARTPTS,crop=720:620:0:'n*25',scale=960:720:force_original_aspect_ratio=decrease,pad=960:720:(ow-iw)/2:(oh-ih)/2:color=black,setsar=1,format=yuv420p,split=3[rest][raise][reverse]",
  '[rest]trim=end_frame=1,setpts=PTS-STARTPTS,split=2[hn][hr]',
  '[reverse]reverse[lower]',
  '[raise][lower]concat=n=2:v=1:a=0[hg]',
  `[hn]${duration(scenes.handNeutral)}[handNeutral]`,
  `[hg]${duration(scenes.handGesture)}[handGesture]`,
  `[hr]${duration(scenes.handRelease)}[handRelease]`,
  '[blank][single][ability][pair][loss][reentry][handNeutral][handGesture][handRelease]concat=n=9:v=1:a=0[out]'
].join(';');

await run('ffmpeg', [
  '-hide_banner', '-loglevel', 'error', '-y', '-filter_complex_threads', '1',
  '-f', 'lavfi', '-i', `color=c=0x101820:size=960x720:rate=${fps}:d=12`,
  '-threads', '1', '-loop', '1', '-framerate', String(fps), '-t', '16', '-i', image,
  '-threads', '1', '-loop', '1', '-framerate', String(fps), '-t', '12', '-i', image,
  '-threads', '1', '-loop', '1', '-framerate', String(fps), '-t', '16', '-i', image,
  '-f', 'lavfi', '-i', `color=c=0x101820:size=960x720:rate=${fps}:d=12`,
  '-threads', '1', '-loop', '1', '-framerate', String(fps), '-t', '16', '-i', image,
  '-threads', '1', '-i', handVideo,
  '-filter_complex', graph, '-map', '[out]', '-threads', '1', '-r', String(fps),
  '-pix_fmt', 'yuv420p', '-f', 'yuv4mpegpipe', video
]);

const bytes = (await stat(video)).size;
const handle = await open(video, 'r');
try {
  const prefix = Buffer.alloc(128);
  await handle.read(prefix, 0, prefix.length, 0);
  const count = (bytes - prefix.indexOf(10) - 1) / (960 * 720 * 1.5 + 6);
  if (count !== scenes.handRelease[1] * fps) throw new Error(`Unexpected fixture length: ${count} frames`);
} finally {
  await handle.close();
}
await writeFile(metadataPath, `${JSON.stringify({
  source,
  project: 'Google MediaPipe',
  purpose: 'Private extended fake-camera QA fixture; never shipped with the game',
  sha256,
  handSource,
  handSha256,
  recipe,
  fps,
  width: 960,
  height: 720,
  scenes,
  bytes
}, null, 2)}\n`);
console.log(`Prepared ${video} (${(bytes / 1024 / 1024).toFixed(1)} MiB, ${fps} fps)`);
