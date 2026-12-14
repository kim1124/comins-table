// All consumers receive this one caller-supplied trusted tarball; no runner repacks it.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { lstatSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const evidence = resolve(root, '.local/vue3-evidence/t5-framework');
mkdirSync(evidence, { recursive: true });
const results = [];
let sha256;
let failure = false;
try {
  assert(process.argv[2]?.endsWith('.tgz'), 'Caller must provide one trusted local .tgz');
  const artifact = resolve(process.argv[2]);
  assert(lstatSync(artifact).isFile(), 'Artifact must be a regular file');
  const digest = () => createHash('sha256').update(readFileSync(artifact)).digest('hex');
  sha256 = digest();
  const env = { ...process.env }; delete env.NODE_PATH; delete env.NODE_OPTIONS;
  for (const [label, script, extra] of [
    ['core-closure', 'scripts/check-core-boundary.mjs', ['--source-root', root]],
    ['normal-installs', 'test/package-install-boundary.mjs', []],
    ['vue-consumers', 'test/vue-package-consumer.mjs', []],
    ['react-consumers', 'test/public-package-consumer.mjs', []],
    ['consumer-smoke', 'scripts/consumer-smoke.mjs', []],
  ]) {
    assert.equal(digest(), sha256, 'Artifact changed before consumer');
    const result = spawnSync(process.execPath, [resolve(root, script), artifact, ...extra], { cwd: root, env, encoding: 'utf8', timeout: 1_200_000, maxBuffer: 16 * 1024 * 1024 });
    const output = `${result.stdout ?? ''}${result.stderr ?? ''}`.replaceAll(root, '<repository>');
    writeFileSync(resolve(evidence, `${label}.log`), output);
    const pass = !result.error && !result.signal && result.status === 0;
    results.push({ label, artifact: basename(artifact), sha256, exitCode: result.status, pass });
    assert.equal(digest(), sha256, 'Artifact changed after consumer');
    assert(pass, `${label} failed`);
    console.log(`PASS ${label}; SHA-256 ${sha256}`);
  }
  for (const [name, path] of [['install', 't5-install'], ['vue', 't5-vue'], ['react', 't5-react']]) {
    const result = JSON.parse(readFileSync(resolve(root, `.local/vue3-evidence/${path}/results.json`), 'utf8'));
    assert.equal(result.sha256, sha256, `${name} evidence has a different artifact`);
    assert.equal(result.pass, true, `${name} incomplete acceptance`);
  }
} catch { failure = true; process.stderr.write('framework-consumer-check: failed; see .local/vue3-evidence/t5-framework/\n'); process.exitCode = 1; }
finally { writeFileSync(resolve(evidence, 'results.json'), JSON.stringify({ sha256, pass: !failure, versions: { vue: ['3.5.0', '3.5.43'], react: ['18.3.1', '19.3.0'] }, results }, null, 2)); }
