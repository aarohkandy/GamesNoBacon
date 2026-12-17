import { createHash } from 'node:crypto';
import { access, mkdir, readFile, writeFile } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const output = path.join(root, 'tmp');
const image = path.join(output, 'male_full_height_hands.jpg');
const source = 'https://storage.googleapis.com/mediapipe-assets/male_full_height_hands.jpg';
const expectedChecksum = '8a7fe5be8b90d6078b09913ca28f7e5d342f8d3cde856ab4e3327d2970b887f8';
const recipe = 4;
const products = [
  'single-person.y4m',
  'center-with-bystander.y4m',
  'person-then-loss.y4m',
  'primary-leaves-bystander.y4m',
  'person-shifts.y4m'
];

await mkdir(output, { recursive: true });

let imageBytes;
try {
  imageBytes = await readFile(image);
} catch {
  const response = await fetch(source);
  if (!response.ok) throw new Error(`fixture download failed: ${response.status} ${response.statusText}`);
  imageBytes = Buffer.from(await response.arrayBuffer());
  await writeFile(image, imageBytes);
}

const checksum = createHash('sha256').update(imageBytes).digest('hex');
if (checksum !== expectedChecksum) {
  throw new Error(`official fixture checksum changed: expected ${expectedChecksum}, got ${checksum}`);
}
let current = false;
try {
  const metadata = JSON.parse(await readFile(path.join(output, 'SOURCE.json'), 'utf8'));
  await Promise.all(products.map(product => access(path.join(output, product))));
  current = metadata.recipe === recipe && metadata.sha256 === checksum;
} catch {}
if (current) {
  console.log(`Camera fixtures already current in ${output}`);
  process.exit(0);
}
await writeFile(path.join(output, 'SOURCE.json'), `${JSON.stringify({
  source,
  project: 'Google MediaPipe',
  purpose: 'Temporary automated pose-inference fixture; never shipped with the game',
  sha256: checksum,
  recipe
}, null, 2)}\n`);

function ffmpeg(name, args) {
  return new Promise((resolve, reject) => {
    const child = spawn('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', ...args], {
      stdio: ['ignore', 'inherit', 'inherit']
    });
    child.once('error', reject);
    child.once('exit', code => code === 0 ? resolve() : reject(new Error(`${name}: ffmpeg exited ${code}`)));
  });
}

const commonOutput = ['-r', '15', '-pix_fmt', 'yuv420p', '-f', 'yuv4mpegpipe'];

await ffmpeg('single-person fixture', [
  '-f', 'lavfi', '-i', 'color=c=0x12202b:s=1280x720:r=15:d=4',
  '-loop', '1', '-i', image,
  '-filter_complex', '[1:v]scale=-1:900[person];[0:v][person]overlay=(W-w)/2:-90:shortest=1[out]',
  '-map', '[out]', '-t', '4', ...commonOutput, path.join(output, 'single-person.y4m')
]);

await ffmpeg('bystander fixture', [
  '-f', 'lavfi', '-i', 'color=c=0x12202b:s=1280x720:r=15:d=4',
  '-loop', '1', '-i', image,
  '-loop', '1', '-i', image,
  '-filter_complex', '[1:v]scale=-1:900[main];[2:v]scale=-1:560,hflip[small];[0:v][small]overlay=0:80:shortest=1[withsmall];[withsmall][main]overlay=(W-w)/2:-90:shortest=1[out]',
  '-map', '[out]', '-t', '4', ...commonOutput, path.join(output, 'center-with-bystander.y4m')
]);

await ffmpeg('tracking-loss fixture', [
  '-f', 'lavfi', '-i', 'color=c=0x12202b:s=1280x720:r=15:d=5',
  '-loop', '1', '-i', image,
  '-filter_complex', "[1:v]scale=-1:900[person];[0:v][person]overlay=(W-w)/2:-90:shortest=1:enable='lt(t,2)'[out]",
  '-map', '[out]', '-t', '5', ...commonOutput, path.join(output, 'person-then-loss.y4m')
]);

await ffmpeg('primary-leaves-bystander fixture', [
  '-f', 'lavfi', '-i', 'color=c=0x12202b:s=1280x720:r=15:d=7',
  '-loop', '1', '-i', image,
  '-loop', '1', '-i', image,
  '-filter_complex', "[1:v]scale=-1:900[main];[2:v]scale=-1:560,hflip[small];[0:v][main]overlay=(W-w)/2:-90:shortest=1:enable='lt(t,3.2)'[withmain];[withmain][small]overlay=0:80:shortest=1:enable='gte(t,1.2)'[out]",
  '-map', '[out]', '-t', '7', ...commonOutput, path.join(output, 'primary-leaves-bystander.y4m')
]);

await ffmpeg('person-shifts fixture', [
  '-f', 'lavfi', '-i', 'color=c=0x12202b:s=1280x720:r=15:d=6',
  '-loop', '1', '-i', image,
  '-filter_complex', "[1:v]scale=-1:900[person];[0:v][person]overlay='if(lt(t,2.4),(W-w)/2,(W-w)/2+105)':-90:shortest=1[out]",
  '-map', '[out]', '-t', '6', ...commonOutput, path.join(output, 'person-shifts.y4m')
]);

console.log(`Prepared temporary camera fixtures in ${output}`);
console.log(`Source SHA-256 ${checksum}`);

