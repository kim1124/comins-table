import assert from 'node:assert/strict';
// Kept outside Vitest's *.test.* collection and executed by Node's test runner.
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const checker = join(root, 'scripts', 'check-public-identities.mjs');
const failure = 'public-identity-check: failed\n';
const email = (local, domain) => [local, '@', domain].join('');
const safeName = 'comins-ci';
const safeEmail = email(safeName, 'users.noreply.github.com');
const unsafeName = ['Local', 'Author'].join(' ');
const unsafeEmail = email('local.author', 'private.test');

function read(relativePath) {
  return readFileSync(join(root, relativePath), 'utf8');
}

function git(cwd, ...args) {
  const result = spawnSync('git', args, { cwd, encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr);
  return result.stdout.trim();
}

function repository() {
  const cwd = mkdtempSync(join(tmpdir(), 'comins-table-identity-'));
  git(cwd, 'init', '--quiet');
  git(cwd, 'config', 'user.name', safeName);
  git(cwd, 'config', 'user.email', safeEmail);
  return cwd;
}

function commit(cwd, message) {
  writeFileSync(join(cwd, 'change.txt'), `${message}\n`, { flag: 'a' });
  git(cwd, 'add', 'change.txt');
  git(cwd, 'commit', '--quiet', '-m', message);
  return git(cwd, 'rev-parse', 'HEAD');
}

function runChecker(cwd, ...args) {
  return spawnSync(process.execPath, [checker, ...args], { cwd, encoding: 'utf8' });
}

function constantFailure(result) {
  assert.equal(result.status, 1);
  assert.equal(result.stdout, '');
  assert.equal(result.stderr, failure);
}

test('references the canonical Contract without copying common policy', () => {
  const agents = read('AGENTS.md');
  const security = read('SECURITY.md');

  assert.match(agents, /managed-start -->/);
  assert.doesNotMatch(agents, /Comins Contract v\\d/);
  assert.match(agents, /comins-governance\/blob\/main\/COMINS_CONTRACT\.md/);
  assert.match(agents, /Governance is the only\s+common-policy owner/i);
  assert.match(agents, /module owns their CI implementation/i);
  assert.doesNotMatch(agents, /`codex-<short-feature-name>`|same-commit evidence/i);
  assert.match(security, /credential\/PII incident/i);
  assert.match(security, /stop the affected release/i);
  assert.match(security, /without public disclosure/i);
});

test('keeps repository hygiene thin and table-specific', () => {
  const source = read('scripts/check-repository-hygiene.mjs');

  assert.ok(source.split('\n').length <= 220);
  assert.match(source, /--staged/);
  assert.match(source, /local-only-path/);
  assert.match(source, /benchmark-path/);
  assert.match(source, /benchmark-reference/);
  assert.doesNotMatch(
    source,
    /cat-file|rev-list|for-each-ref|scanReachable|provider-token|private-key|jwt-token|commit-metadata|tag-metadata|history-object/i,
  );
});

test('pins shared Gitleaks, hooks, scripts, and workflows', () => {
  const config = read('.gitleaks.toml');
  const preCommit = read('.githooks/pre-commit');
  const prePush = read('.githooks/pre-push');
  const verify = read('.github/workflows/verify.yml');
  const publish = read('.github/workflows/publish.yml');
  const consumerSmoke = read('scripts/consumer-smoke.mjs');
  const viteConfig = read('vite.config.ts');
  const packageJson = JSON.parse(read('package.json'));

  assert.match(config, /^minVersion = "v8\.30\.1"$/m);
  for (const id of [
    'comins-non-placeholder-email',
    'comins-local-account-path',
    'comins-korean-sensitive-number',
    'comins-sensitive-filename',
  ]) assert.match(config, new RegExp(`^id = "${id}"$`, 'm'));
  assert.doesNotMatch(config, /^\[\[allowlists\]\]$/m);
  assert.match(config, /Approved npm package version coordinates/);

  assert.match(preCommit, /npm run check:hygiene -- --staged/);
  assert.match(preCommit, /check-public-identities\.mjs/);
  assert.match(preCommit, /gitleaks git --pre-commit/);
  assert.match(preCommit, /--staged/);
  assert.match(preCommit, /mktemp/);
  assert.match(preCommit, /sensitive-data-check: failed/);
  assert.match(prePush, /check-public-identities\.mjs "\$base_sha" "\$local_sha"/);
  assert.match(prePush, /--log-opts="\$base_sha\.\.\$local_sha"/);

  // Require every action to be pinned to a full commit SHA without fixing the
  // SHA itself, so reviewed Dependabot updates can move the pin.
  for (const workflow of [verify, publish]) {
    const uses = [...workflow.matchAll(/^\s*(?:-\s+)?uses:\s*(\S+)/gm)].map((match) => match[1]);
    assert.ok(uses.some((action) => action.startsWith('actions/checkout@')));
    assert.ok(uses.some((action) => action.startsWith('actions/setup-node@')));
    for (const action of uses) assert.match(action, /^[\w.-]+\/[\w.\/-]+@[0-9a-f]{40}$/, action);
    assert.match(workflow, /persist-credentials: false/);
  }
  assert.match(verify, /fetch-depth: 0/);
  assert.match(verify, /--log-opts="\$BASE_SHA\.\.\$HEAD_SHA"/);
  assert.match(verify, /name: Change scope/);
  assert.match(verify, /name: Fast verification/);
  assert.match(verify, /name: Chromium E2E/);
  assert.match(verify, /needs: \[changes, fast\]/);
  assert.match(verify, /npm run verify\n/);
  assert.match(verify, /npm run verify:e2e/);
  assert.doesNotMatch(verify, /npm run verify:full/);
  assert.match(verify, /actions\/upload-artifact@[0-9a-f]{40}/);
  assert.match(verify, /needs: \[changes, security, fast, gif_metadata, browser\]/);
  assert.match(verify, /required-verification: failed/);
  assert.match(publish, /verify-package-artifact\.mjs/);
  assert.match(publish, /tar -xzf "\$package_file"/);
  assert.match(publish, /gitleaks dir/);
  assert.match(consumerSmoke, /process\.argv\[2\]/);
  assert.match(consumerSmoke, /await access\(tarballPath\)/);
  const packStep = publish.indexOf('name: Pack and scan the exact artifact');
  const consumerStep = publish.indexOf('name: Test consumer against exact artifact');
  const uploadStep = publish.indexOf('uses: actions/upload-artifact');
  assert.ok(packStep >= 0);
  assert.ok(consumerStep > packStep);
  assert.ok(uploadStep > consumerStep);
  assert.equal([...publish.matchAll(/npm run test:consumer/g)].length, 1);
  assert.match(
    publish,
    /npm run test:consumer -- "\$\{\{ steps\.pack\.outputs\.package-file \}\}"/,
  );
  assert.match(publish, /npm stage publish \.\/package-artifact\/\*\.tgz/);

  assert.match(packageJson.scripts['test:security'], /node --test/);
  assert.equal(packageJson.scripts['check:licenses'], 'node scripts/check-licenses.mjs');
  assert.equal(packageJson.scripts['test:licenses'], 'node --test test/license-gates.node.mjs');
  assert.equal(packageJson.scripts['verify:package-artifact'], 'node scripts/verify-package-artifact.mjs');
  assert.match(packageJson.scripts.verify, /test:security/);
  assert.match(packageJson.scripts.verify, /test:licenses/);
  assert.match(packageJson.scripts.verify, /check:licenses/);
  assert.match(viteConfig, /"\.worktrees\/\*\*"/);
});

test('accepts a matching public noreply identity', () => {
  const cwd = repository();
  const result = runChecker(cwd);

  assert.equal(result.status, 0);
  assert.equal(result.stdout, '');
  assert.equal(result.stderr, '');
});

test('accepts GitHub service committer on a Dependabot commit', () => {
  const cwd = repository();
  const base = commit(cwd, 'base');
  git(cwd, 'config', 'user.name', 'dependabot[bot]');
  git(cwd, 'config', 'user.email', email('49699333+dependabot[bot]', 'users.noreply.github.com'));
  writeFileSync(join(cwd, 'change.txt'), 'dependency update\n', { flag: 'a' });
  git(cwd, 'add', 'change.txt');
  const committed = spawnSync('git', ['commit', '--quiet', '-m', 'dependency update'], {
    cwd,
    encoding: 'utf8',
    env: {
      ...process.env,
      GIT_COMMITTER_NAME: 'GitHub',
      GIT_COMMITTER_EMAIL: email('noreply', 'github.com'),
    },
  });
  assert.equal(committed.status, 0, committed.stderr);
  const head = git(cwd, 'rev-parse', 'HEAD');

  const result = runChecker(cwd, base, head);

  assert.equal(result.status, 0);
  assert.equal(result.stdout, '');
  assert.equal(result.stderr, '');
});

test('rejects unsafe local and range identities without values', () => {
  const cwd = repository();
  const base = commit(cwd, 'safe');
  git(cwd, 'config', 'user.name', unsafeName);
  git(cwd, 'config', 'user.email', unsafeEmail);
  const head = commit(cwd, 'unsafe');

  constantFailure(runChecker(cwd));
  constantFailure(runChecker(cwd, base, head));
});

test('rejects an unsafe identity hidden by mailmap', () => {
  const cwd = repository();
  const base = commit(cwd, 'safe');
  git(cwd, 'config', 'user.name', unsafeName);
  git(cwd, 'config', 'user.email', unsafeEmail);
  commit(cwd, 'unsafe');
  git(cwd, 'config', 'user.name', safeName);
  git(cwd, 'config', 'user.email', safeEmail);
  writeFileSync(join(cwd, '.mailmap'), `${safeName} <${safeEmail}> ${unsafeName} <${unsafeEmail}>\n`);
  git(cwd, 'add', '.mailmap');
  const head = commit(cwd, 'mailmap');

  constantFailure(runChecker(cwd, base, head));
});
