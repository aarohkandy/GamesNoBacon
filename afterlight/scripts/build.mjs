import { constants } from 'node:fs';
import { cp, lstat, mkdtemp, rename, rm } from 'node:fs/promises';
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
