// Maintainer task only. The game and its normal build use the checked-in files.
import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

const root = resolve(import.meta.dirname, '..');
const source = dirname(dirname(fileURLToPath(import.meta.resolve('three'))));
const output = join(root, 'assets', 'vendor', 'three');
const addons = join(source, 'examples', 'jsm');
const selected = [
  'environments/RoomEnvironment.js',
  'geometries/RoundedBoxGeometry.js',
  'lights/RectAreaLightUniformsLib.js',
  'objects/Lensflare.js',
  'objects/Reflector.js',
  'objects/Water.js',
  'postprocessing/EffectComposer.js',
  'postprocessing/OutputPass.js',
  'postprocessing/RenderPass.js',
  'postprocessing/ShaderPass.js',
  'postprocessing/UnrealBloomPass.js',
  'lighting/LightProbeGridWebGL.js',
  'libs/meshopt_decoder.module.js',
  'loaders/GLTFLoader.js',
  'loaders/KTX2Loader.js',
  'postprocessing/GTAOPass.js',
  'utils/SkeletonUtils.js',
  'utils/BufferGeometryUtils.js',
];

const closure = new Set();
function visit(file) {
  if (closure.has(file)) return;
  if (relative(addons, file).startsWith('..')) throw new Error('Unexpected dependency: ' + file);
  closure.add(file);
  const module = ts.createSourceFile(file, readFileSync(file, 'utf8'), ts.ScriptTarget.Latest);
  for (const statement of module.statements) {
    if (!ts.isImportDeclaration(statement) && !ts.isExportDeclaration(statement)) continue;
    const specifier = statement.moduleSpecifier;
    if (!specifier || !ts.isStringLiteral(specifier) || specifier.text === 'three') continue;
    if (!specifier.text.startsWith('.')) throw new Error('Unexpected external module: ' + specifier.text);
    visit(resolve(dirname(file), specifier.text));
  }
}

for (const name of selected) visit(join(addons, name));
const common = ['exec', '--yes', '--package=esbuild@0.28.2', '--', 'esbuild',
  '--minify', '--format=esm', '--target=es2022', '--legal-comments=inline'];
const minify = args => execFileSync('npm', [...common, ...args], { cwd: root, stdio: 'inherit' });
const staging = join(root, '.dist-three-' + process.pid);
mkdirSync(staging);
try {
  minify(['--outdir=' + staging, '--entry-names=[name].min', join(source, 'build/three.module.js'), join(source, 'build/three.core.js')]);
  const main = join(staging, 'three.module.min.js');
  const code = readFileSync(main, 'utf8');
  if (!code.includes('./three.core.js')) throw new Error('Review Three.js core import paths after upgrade');
  writeFileSync(main, code.replaceAll('./three.core.js', './three.core.min.js'));
  minify(['--outdir=' + join(staging, 'addons'), '--outbase=' + addons, ...closure]);
  copyFileSync(join(source, 'LICENSE'), join(staging, 'LICENSE.txt'));
  mkdirSync(dirname(output), { recursive: true });
  rmSync(output, { recursive: true, force: true });
  renameSync(staging, output);
} finally {
  rmSync(staging, { recursive: true, force: true });
}
console.log('Vendored Three.js core, WebGL renderer and ' + closure.size + ' add-on modules.');
