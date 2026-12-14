// Normal-install boundary check for a trusted local tarball; not an untrusted-package sandbox.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { basename, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { stockTypeScriptCompiler } from '../scripts/stock-typescript.mjs';

const repository = resolve(dirname(fileURLToPath(import.meta.url)), '..');
assert(process.argv[2]?.endsWith('.tgz'), 'Usage: node test/package-install-boundary.mjs <trusted-local.tgz>');
const artifact = resolve(process.argv[2]);
const digest = () => createHash('sha256').update(readFileSync(artifact)).digest('hex');
const sha256 = digest();
const temporary = mkdtempSync(resolve(tmpdir(), 'comins-install-boundary-'));
const evidence = resolve(repository, '.local/vue3-evidence/t5-install');
mkdirSync(evidence, { recursive: true });
const env = { ...process.env, npm_config_cache: resolve(temporary, 'cache'), npm_config_logs_dir: resolve(temporary, 'logs') };
delete env.NODE_PATH;
delete env.NODE_OPTIONS;
const matrix = [
  { name: 'core', runtime: [], absent: ['react', 'react-dom', '@types/react', '@types/react-dom', 'vue'], entries: ['core'] },
  { name: 'react-18', runtime: ['react@18.3.1', 'react-dom@18.3.1'], absent: ['vue'], entries: ['', 'core', 'clipboard', 'selection'] },
  { name: 'react-19', runtime: ['react@19.3.0', 'react-dom@19.3.0'], absent: ['vue'], entries: ['', 'core', 'clipboard', 'selection'] },
  { name: 'vue-minimum', runtime: ['vue@3.5.0'], absent: ['react', 'react-dom', '@types/react', '@types/react-dom'], entries: ['vue', 'core'] },
  { name: 'vue-latest', runtime: ['vue@3.5.43'], absent: ['react', 'react-dom', '@types/react', '@types/react-dom'], entries: ['vue', 'core'] },
];
const results = [];
function sanitize(output) { return String(output).replaceAll(repository, '<repository>').replaceAll(temporary, '<temporary>'); }
function run(label, executable, args, cwd) {
  const result = spawnSync(executable, args, { cwd, env, encoding: 'utf8', timeout: 180_000, maxBuffer: 8 * 1024 * 1024 });
  writeFileSync(resolve(evidence, `${label}.log`), sanitize(`${result.stdout ?? ''}${result.stderr ?? ''}`));
  assert.equal(result.error, undefined, `${label} could not execute`);
  assert.equal(result.status, 0, `${label} failed; see .local/vue3-evidence/t5-install/${label}.log`);
}
try {
  for (const candidate of matrix) {
    const consumer = resolve(temporary, candidate.name);
    mkdirSync(consumer);
    writeFileSync(resolve(consumer, 'package.json'), JSON.stringify({ name: `comins-install-${candidate.name}`, private: true, type: 'module' }));
    run(`${candidate.name}-install`, 'npm', ['install', '--ignore-scripts', '--no-audit', '--no-fund', artifact, ...candidate.runtime], consumer);
    // Capture the product installation before any test/type/build tool is added.
    const lock = JSON.parse(readFileSync(resolve(consumer, 'package-lock.json'), 'utf8'));
    const packages = Object.entries(lock.packages).filter(([path]) => path.startsWith('node_modules/')).map(([path, entry]) => ({ path, version: entry.version }));
    writeFileSync(resolve(evidence, `${candidate.name}-initial-install.json`), JSON.stringify({ artifact: basename(artifact), sha256, runtime: candidate.runtime, packages }, null, 2));
    const require = createRequire(resolve(consumer, 'package.json'));
    for (const absent of [...candidate.absent, '@radix-ui/react-icons', 'typescript-vue']) {
      assert(!packages.some(({ path }) => path.endsWith(`node_modules/${absent}`)), `${candidate.name}: unexpected installed ${absent}`);
      assert.throws(() => require.resolve(`${absent}/package.json`), { code: 'MODULE_NOT_FOUND' }, `${candidate.name}: unexpected ${absent} resolution`);
    }
    const manifest = JSON.parse(readFileSync(resolve(consumer, 'node_modules/comins-table/package.json'), 'utf8'));
    for (const peer of ['react', 'react-dom', 'vue']) assert.equal(manifest.peerDependenciesMeta?.[peer]?.optional, true, `Missing optional ${peer} peer`);
    writeFileSync(resolve(consumer, 'runtime.mjs'), candidate.entries.map((entry, index) => `import * as entry${index} from ${JSON.stringify(`comins-table${entry ? `/${entry}` : ''}`)};\nif (Object.keys(entry${index}).length === 0) throw new Error('empty public entry');`).join('\n'));
    run(`${candidate.name}-runtime`, process.execPath, ['runtime.mjs'], consumer);
    if (candidate.name === 'core') {
      writeFileSync(resolve(consumer, 'core.ts'), "import type * as Core from 'comins-table/core';\ntype PublicNames = keyof typeof Core;\nexport type Inventory = PublicNames;\n");
      writeFileSync(resolve(consumer, 'tsconfig.json'), JSON.stringify({ compilerOptions: { strict: true, skipLibCheck: false, noEmit: true, module: 'ESNext', moduleResolution: 'Bundler', target: 'ES2022', types: [] }, files: ['core.ts'] }));
      run('core-strict-types', process.execPath, [stockTypeScriptCompiler, '-p', 'tsconfig.json'], consumer);
      for (const [entry, peer] of [['comins-table', 'react'], ['comins-table/vue', 'vue']]) {
        const missing = spawnSync(process.execPath, ['--input-type=module', '-e', `await import(${JSON.stringify(entry)})`], { cwd: consumer, env, encoding: 'utf8', timeout: 30_000 });
        assert(!missing.error && missing.status > 0 && /ERR_MODULE_NOT_FOUND/.test(missing.stderr) && missing.stderr.includes(`'${peer}'`), 'Missing UI peer must reject its target import');
        writeFileSync(resolve(evidence, `core-missing-${peer}.log`), sanitize(missing.stderr));
      }
    }
    assert.equal(digest(), sha256, 'Artifact changed between consumers');
    results.push({ consumer: candidate.name, runtime: candidate.runtime, pass: true, packages });
    console.log(`PASS ${candidate.name}: normal install and runtime boundary`);
  }
} catch {
  process.stderr.write('package-install-boundary-check: failed; see .local/vue3-evidence/t5-install/\n');
  process.exitCode = 1;
} finally {
  writeFileSync(resolve(evidence, 'results.json'), JSON.stringify({ artifact: basename(artifact), sha256, pass: results.length === matrix.length, results }, null, 2));
  // Preserve the disposable consumer on failure for diagnosis; no user artifacts are removed.
}
