import { createHash } from 'node:crypto';
import { access, mkdir, readFile, stat, writeFile } from 'node:fs/promises';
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
const recipe = 5;
const fps = 5;
const scenes = Object.freeze({
  blank: [0, 12],
  single: [12, 28],
  ability: [28, 40],
  pair: [40, 56],
  loss: [56, 68],
  reentry: [68, 84],
  handNeutral: [84, 100],
  handGesture: [100, 116],
  handRelease: [116, 128]
});

const hash = bytes => createHash('sha256').update(bytes).digest('hex');

async function acquireImage() {
  let bytes;
  try {
    bytes = await readFile(cachedImage);
  } catch {
    const response = await fetch(source, { redirect: 'error' });
    if (!response.ok) throw new Error(`fixture download failed: ${response.status} ${response.statusText}`);
    bytes = Buffer.from(await response.arrayBuffer());
  }
  if (hash(bytes) !== sha256) throw new Error('walking_pair.jpg checksum changed');
  await writeFile(image, bytes);

  const response = await fetch(handSource, { redirect: 'error' });
  if (!response.ok) throw new Error(`hand fixture download failed: ${response.status} ${response.statusText}`);
  const handBytes = Buffer.from(await response.arrayBuffer());
  if (hash(handBytes) !== handSha256) throw new Error('pose.jpg checksum changed');
  await writeFile(handVideo, handBytes);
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

await acquireImage();
const graph = [
  '[0:v]setsar=1,format=yuv420p[blank]',
  '[1:v]crop=185:334:185:0,scale=960:720:force_original_aspect_ratio=decrease,pad=960:720:(ow-iw)/2:(oh-ih)/2:color=black,setsar=1,format=yuv420p[single]',
  // Approach smoothly instead of cutting to a larger body. The final 25%
  // shoulder-span change clears torso input's run threshold while every
  // adjacent frame remains an easy identity match.
  "[2:v]crop=185:334:185:0,scale=960:720:force_original_aspect_ratio=decrease,pad=960:720:(ow-iw)/2:(oh-ih)/2:color=black,zoompan=z='1+0.25*min(on,59)/59':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=1:s=960x720:fps=5,setsar=1,format=yuv420p[ability]",
  // Preserve both full bodies and separate their touching hands with background.
  '[3:v]split=2[a][b]',
  '[a]crop=132:334:88:0,pad=188:334:0:0:color=black[left]',
  '[b]crop=132:334:220:0[right]',
  '[left][right]hstack,scale=960:720:force_original_aspect_ratio=decrease,pad=960:720:(ow-iw)/2:(oh-ih)/2:color=black,setsar=1,format=yuv420p[pair]',
  '[4:v]setsar=1,format=yuv420p[loss]',
  '[5:v]crop=185:334:185:0,scale=960:720:force_original_aspect_ratio=decrease,pad=960:720:(ow-iw)/2:(oh-ih)/2:color=black,setsar=1,format=yuv420p[reentry]',
  // TensorFlow's official squat video starts with the same subject standing
  // front-facing at rest, then raises both wrists naturally while moving. Hold
  // its first frame for calibration/release and slow the original to 16s.
  '[6:v]split=3[hn][hg][hr]',
  '[hn]trim=end=0.1,setpts=PTS-STARTPTS,tpad=stop_mode=clone:stop_duration=15.9,fps=5,scale=960:720:force_original_aspect_ratio=decrease,pad=960:720:(ow-iw)/2:(oh-ih)/2:color=black,setsar=1,format=yuv420p[handNeutral]',
  '[hg]setpts=1.23077*(PTS-STARTPTS),fps=5,scale=960:720:force_original_aspect_ratio=decrease,pad=960:720:(ow-iw)/2:(oh-ih)/2:color=black,setsar=1,format=yuv420p[handGesture]',
  '[hr]trim=end=0.1,setpts=PTS-STARTPTS,tpad=stop_mode=clone:stop_duration=11.9,fps=5,scale=960:720:force_original_aspect_ratio=decrease,pad=960:720:(ow-iw)/2:(oh-ih)/2:color=black,setsar=1,format=yuv420p[handRelease]',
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
