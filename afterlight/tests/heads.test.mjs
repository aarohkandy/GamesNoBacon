import test from 'node:test';
import assert from 'node:assert';
import { statSync } from 'node:fs';
import { heads } from '../src/film/acting/heads.js';

test('the installed heads are the compressed ones, not the 14 MB masters', () => {
  for (const name of heads) for (const file of [`head_${name}.glb`, `head_${name}_lite.glb`]) {
    const size = statSync(new URL('../assets/models/humans/' + file, import.meta.url)).size;
    assert.ok(size <= 5 * 1024 * 1024, `${file} is ${size} bytes: install with kit/humans/install.sh`);
  }
});
