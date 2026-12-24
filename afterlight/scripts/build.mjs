import { createHash } from 'node:crypto';
import { constants } from 'node:fs';
import { cp, lstat, mkdtemp, readFile, readdir, rename, rm, writeFile } from 'node:fs/promises';
import { basename, extname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const authoringFiles = new Set(['.py', '.pyc', '.psd', '.xcf', '.kra', '.blend', '.afdesign', '.aep']);

async function includeInBuild(source) {
  const name = basename(source);
  if (name.startsWith('.') || name === '__pycache__' || authoringFiles.has(extname(name).toLowerCase())) {
    return false;
  }
  const info = await lstat(source);
  if (!info.isFile() && !info.isDirectory()) {
    throw new Error('Build inputs must be regular files or directories: ' + source);
  }
  return true;
}

/** The cast and acting every game shares (../kit/people): code and assets go to dist/kit/people. */
async function copyPeople(from, to) {
  let names;
  try {
    names = await readdir(from);
  } catch (error) {
    if (error.code === 'ENOENT') return;
    throw error;
  }
  for (const name of names) {
    if (name !== 'assets' && !name.startsWith('LICENSE') && (extname(name) !== '.js' || name === 'vite.js')) continue;
    await cp(join(from, name), join(to, name), { recursive: true, mode: constants.COPYFILE_FICLONE, filter: includeInBuild });
  }
}

/** A name for this build, from its code: a first start of a new one prepares the graphics card once (src/prepare.js). */
async function stamp(dir) {
  const hash = createHash('sha1');
  const names = await readdir(dir, { recursive: true });
  for (const name of names.filter((name) => /\.(js|css)$/.test(name)).sort()) hash.update(name).update(await readFile(join(dir, name)));
  const page = join(dir, 'index.html');
  const html = await readFile(page, 'utf8');
  if (html.includes('<meta charset="utf-8">')) await writeFile(page, html.replace('<meta charset="utf-8">', `$&\n  <meta name="build" content="${hash.digest('hex').slice(0, 12)}">`));
}

/** Copy only game inputs, keeping the previous build intact if any source fails. */
export async function buildGame(root = resolve(import.meta.dirname, '..')) {
  const staging = await mkdtemp(join(root, '.dist-'));
  const output = join(root, 'dist');
  try {
    for (const name of ['index.html', 'src', 'assets']) {
      await cp(join(root, name), join(staging, name), {
        recursive: true,
        mode: constants.COPYFILE_FICLONE,
        filter: includeInBuild,
      });
    }
    await copyPeople(join(root, '..', 'kit', 'people'), join(staging, 'kit', 'people'));
    await stamp(staging);
    await rm(output, { recursive: true, force: true });
    await rename(staging, output);
  } finally {
    await rm(staging, { recursive: true, force: true });
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await buildGame();
  console.log('Built Afterlight in dist/');
}
