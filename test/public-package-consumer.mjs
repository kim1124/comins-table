// Integration test for a trusted local tarball, never an untrusted-package sandbox.
// Installs React peers in disposable consumers; does not change repository dependencies.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, renameSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

import { stockTypeScriptCompiler } from "../scripts/stock-typescript.mjs";

const repository = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const artifact = resolve(process.argv[2] ?? "");
assert.ok(process.argv[2]?.endsWith(".tgz"), "Usage: node test/public-package-consumer.mjs <trusted-local.tgz>");
const digest = () => createHash("sha256").update(readFileSync(artifact)).digest("hex");
const hash = digest();
const temporary = mkdtempSync(resolve(tmpdir(), "comins-public-consumers-"));
const evidence = resolve(repository, '.local/vue3-evidence/t5-react');
mkdirSync(evidence, { recursive: true });
const results = [];
let logIndex = 0;
let failure = false;
const sanitize = output => String(output).replaceAll(repository, '<repository>').replaceAll(temporary, '<consumer>');
const env = { ...process.env, npm_config_cache: resolve(temporary, "cache"), npm_config_logs_dir: resolve(temporary, "logs") };
delete env.NODE_PATH;
delete env.NODE_OPTIONS;
function run(command, args, cwd) {
  const result = spawnSync(command, args, { cwd, env, encoding: "utf8", timeout: 180_000, maxBuffer: 8 * 1024 * 1024 });
  writeFileSync(resolve(evidence, `command-${++logIndex}.log`), sanitize(`${result.stdout ?? ''}${result.stderr ?? ''}`));
  if (result.stdout) process.stdout.write(sanitize(result.stdout));
  if (result.stderr) process.stderr.write(sanitize(result.stderr));
  assert.equal(result.error, undefined, `${command} could not execute`);
  assert.equal(result.status, 0, `${command} ${args.join(" ")} failed`);
}

function expectMissingArtifactFailure(path, command, args, cwd, diagnostic) {
  const held = `${path}.negative-control`;
  renameSync(path, held);
  try {
    const result = spawnSync(command, args, { cwd, env, encoding: "utf8", timeout: 120_000, maxBuffer: 8 * 1024 * 1024 });
    assert.equal(result.error, undefined);
    assert.equal(result.signal, null);
    assert.ok(Number.isInteger(result.status) && result.status > 0, "Missing artifact must not pass");
    assert.match(`${result.stdout}\n${result.stderr}`, diagnostic, "Failure must identify the removed artifact");
    console.log(`Negative control passed: missing ${path.split("/").pop()} rejected`);
  } finally {
    renameSync(held, path);
  }
}

try {
  console.log(`Public consumer artifact SHA-256: ${hash}`);
  run(process.execPath, [resolve(repository, "scripts/check-core-boundary.mjs"), artifact, "--source-root", repository], repository);
  for (const [major, version, reactTypes, domTypes] of [[18, '18.3.1', '18.3.31', '18.3.7'], [19, '19.3.0', '19.3.0', '19.3.0']]) {
    const consumer = resolve(temporary, `react-${major}`);
    mkdirSync(consumer);
    writeFileSync(resolve(consumer, "package.json"), JSON.stringify({ private: true, type: "module" }));
    run("npm", ["install", "--ignore-scripts", "--no-audit", "--no-fund", artifact,
      `react@${version}`, `react-dom@${version}`], consumer);
    const packages = Object.entries(JSON.parse(readFileSync(resolve(consumer, 'package-lock.json'), 'utf8')).packages)
      .filter(([path]) => path.startsWith('node_modules/')).map(([path, entry]) => ({ path, version: entry.version }));
    writeFileSync(resolve(evidence, `react-${major}-initial-install.json`), JSON.stringify({ sha256: hash, version, packages }, null, 2));
    const require = createRequire(resolve(consumer, 'package.json'));
    for (const absent of ['vue', '@types/react', '@types/react-dom', 'typescript-vue']) {
      assert(!packages.some(({ path }) => path.endsWith(`node_modules/${absent}`)), `Unexpected initial React dependency: ${absent}`);
      assert.throws(() => require.resolve(`${absent}/package.json`), { code: 'MODULE_NOT_FOUND' });
    }
    assert.equal(JSON.parse(readFileSync(require.resolve('react/package.json'), 'utf8')).version, version);
    assert.equal(JSON.parse(readFileSync(require.resolve('react-dom/package.json'), 'utf8')).version, version);
    // Types are test tooling, installed only after the product-only inventory is captured.
    run('npm', ['install', '--ignore-scripts', '--no-audit', '--no-fund', '--save-dev', `@types/react@${reactTypes}`, `@types/react-dom@${domTypes}`], consumer);
    assert.equal(existsSync(resolve(consumer, "node_modules/vue")), false, "React consumer must not install Vue");
    cpSync(resolve(repository, "test/fixtures/react-public-consumer"), consumer, { recursive: true });
    // jsdom is only a test environment; consumer React and package resolve from the temp install.
    symlinkSync(resolve(repository, "node_modules/jsdom"), resolve(consumer, "node_modules/jsdom"), "dir");
    writeFileSync(resolve(consumer, "styles.d.ts"), 'declare module "*.css";\n');
    const manifest = JSON.parse(readFileSync(resolve(repository, "docs/feature-manifest.json"), "utf8"));
    for (const [specifier, entry] of Object.entries(manifest.publicApi.entrypoints)) {
      assert.ok(["react", "vue", "neutral"].includes(entry.framework), `Missing or invalid framework classification: ${specifier}`);
    }
    writeFileSync(resolve(consumer, "inventory.ts"), Object.entries(manifest.publicApi.entrypoints)
      .filter(([, entry]) => entry.framework === "react" || entry.framework === "neutral")
      .map(([specifier, entry], index) => `import type { ${entry.exports.map(name => `${name} as entry${index}_${name}`).join(", ")} } from ${JSON.stringify(specifier)};`).join("\n"));
    const examples = [];
    for (const language of ["user", "ko"]) {
      const guide = readFileSync(resolve(repository, `docs/${language}/26-migration-0.2.0.md`), "utf8");
      for (const [index, match] of [...guide.matchAll(/```tsx?\n([\s\S]*?)\n```/g)].entries()) {
        const name = `migration-${language}-${index}.tsx`;
        writeFileSync(resolve(consumer, name), match[1]);
        examples.push(name);
      }
    }
    assert.equal(examples.length, 4, "Compile both React and Core examples in both languages");
    writeFileSync(resolve(consumer, "tsconfig.json"), JSON.stringify({
      compilerOptions: { target: "ES2022", module: "ESNext", moduleResolution: "Bundler", jsx: "react-jsx",
        strict: true, noUncheckedIndexedAccess: true, skipLibCheck: false, types: ["react", "react-dom"],
        lib: ["ES2022", "DOM", "DOM.Iterable"], noEmit: true },
      files: ["consumer.tsx", "styles.d.ts", "inventory.ts", ...examples],
    }));
    run(process.execPath, [stockTypeScriptCompiler, "-p", "tsconfig.json"], consumer);
    run(process.execPath, ["smoke.mjs"], consumer);
    writeFileSync(resolve(consumer, "index.html"), '<div id="app"></div><script type="module" src="/consumer.tsx"></script>');
    writeFileSync(resolve(consumer, 'vite.config.mjs'), `export default { plugins: [{ name: 'module-inventory', generateBundle() { this.emitFile({type:'asset',fileName:'bundle-modules.json',source:JSON.stringify([...this.getModuleIds()].map(path=>path.replaceAll(${JSON.stringify(consumer)},'<consumer>').replaceAll(${JSON.stringify(repository)},'<repository>')).sort())}); } }] };\n`);
    run(resolve(repository, "node_modules/.bin/vite"), ["build"], consumer);
    const modules = JSON.parse(readFileSync(resolve(consumer, 'dist/bundle-modules.json'), 'utf8'));
    assert(!modules.some(path => /\/node_modules\/(?:vue|@vue\/[^/]+)(?:\/|$)/u.test(path)), 'Vue in React bundle');
    assert(!modules.some(path => path.includes('<repository>/src/')), 'Repository runtime alias in React bundle');
    writeFileSync(resolve(evidence, `react-${major}-bundle-modules.json`), JSON.stringify(modules, null, 2));
    assert.ok(readdirSync(resolve(consumer, "dist/assets")).some(name => name.endsWith(".css")), "CSS must survive the consumer bundle");
    const installed = resolve(consumer, "node_modules/comins-table");
    expectMissingArtifactFailure(resolve(installed, "dist/clipboard.d.ts"), process.execPath, [stockTypeScriptCompiler, "-p", "tsconfig.json"], consumer, /comins-table\/clipboard/);
    expectMissingArtifactFailure(resolve(installed, "styles.css"), resolve(repository, "node_modules/.bin/vite"), ["build"], consumer, /styles\.css/);
    // Restore the clean consumer before recording its final type/build result.
    run(process.execPath, [stockTypeScriptCompiler, "-p", "tsconfig.json"], consumer);
    run(resolve(repository, "node_modules/.bin/vite"), ["build"], consumer);
    assert.equal(digest(), hash, "Every consumer must use the unchanged artifact");
    results.push({ version, reactTypes, domTypes, sha256: hash, pass: true });
    console.log(`React ${major}: strict packed types, runtime, client mount, browser JS/CSS build passed`);
  }
} catch {
  failure = true; process.stderr.write('react-package-consumer-check: failed; see .local/vue3-evidence/t5-react/\n'); process.exitCode = 1;
} finally {
  writeFileSync(resolve(evidence, 'results.json'), JSON.stringify({ sha256: hash, pass: !failure, results }, null, 2));
  if (!failure) rmSync(temporary, { recursive: true, force: true });
}
