// Offline packed declaration/build probe; normal installation and UI acceptance belong to later consumers.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { basename, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { unpackTrustedArtifact } from './check-core-boundary.mjs';
import { inspectVueGraph } from './check-vue-boundary.mjs';

const repository = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const temporary = mkdtempSync(resolve(tmpdir(), 'comins-vue-package-'));
const evidence = resolve(repository, '.local/vue3-evidence/t2-vue-package');
mkdirSync(evidence, { recursive: true });
const env = { ...process.env, npm_config_cache: resolve(temporary, 'cache'), npm_config_logs_dir: resolve(temporary, 'logs') };
delete env.NODE_PATH; delete env.NODE_OPTIONS;
const results = [];
function run(label, executable, args, cwd, negative) {
  const result = spawnSync(executable, args, { cwd, env, encoding: 'utf8', timeout: 180_000, maxBuffer: 8 * 1024 * 1024 });
  const output = `${result.stdout ?? ''}${result.stderr ?? ''}`.replaceAll(repository, '<repository>').replaceAll(temporary, '<consumer>');
  writeFileSync(resolve(evidence, `${label}.log`), output);
  const pass = !result.error && !result.signal && (negative ? result.status !== 0 && negative.test(output) : result.status === 0);
  results.push({ label, exitCode: result.status, pass });
  assert(pass, `${label} failed`);
  return result.stdout;
}
let failure;
try {
  const provided = process.argv[2];
  const artifact = provided ? resolve(provided) : resolve(temporary, JSON.parse(run('pack', 'npm', ['pack', '--offline', '--ignore-scripts', '--json', '--pack-destination', temporary], repository))[0].filename);
  const sha256 = createHash('sha256').update(readFileSync(artifact)).digest('hex');
  const packageRoot = unpackTrustedArtifact(artifact, resolve(temporary, 'artifact'));
  const graphs = {
    runtime: inspectVueGraph({ root: packageRoot, entries: ['dist/vue.js'], mode: 'runtime' }),
    declaration: inspectVueGraph({ root: packageRoot, entries: ['dist/vue.d.ts'], mode: 'declaration' }),
  };
  assert(Object.values(graphs).every((graph) => graph.ok), 'Packed Vue framework graph failed');
  const consumer = resolve(temporary, 'consumer');
  cpSync(resolve(repository, 'test/fixtures/vue-public-consumer'), consumer, { recursive: true });
  cpSync(packageRoot, resolve(consumer, 'node_modules/comins-table'), { recursive: true });
  const copied = new Set();
  function copyFramework(name) {
    if (copied.has(name)) return;
    copied.add(name);
    const root = resolve(repository, 'node_modules', name);
    const manifest = JSON.parse(readFileSync(resolve(root, 'package.json'), 'utf8'));
    assert(!/^(?:react|react-dom|@types\/react)/u.test(name), 'Unexpected framework dependency');
    cpSync(root, resolve(consumer, 'node_modules', name), { recursive: true });
    for (const dependency of Object.keys(manifest.dependencies ?? {})) copyFramework(dependency);
  }
  copyFramework('vue');
  writeFileSync(resolve(consumer, 'package.json'), JSON.stringify({ private: true, type: 'module' }));
  const require = createRequire(resolve(consumer, 'package.json'));
  for (const name of ['react', 'react-dom', '@types/react', '@types/react-dom', 'typescript-vue']) assert.throws(() => require.resolve(`${name}/package.json`), { code: 'MODULE_NOT_FOUND' });
  const checker = resolve(repository, 'scripts/vue-typecheck.cjs');
  const css = resolve(consumer, 'node_modules/comins-table/styles.css');
  assert(existsSync(css) && readFileSync(css).length > 0, 'Packed stylesheet missing');
  const typesConfig = JSON.parse(readFileSync(resolve(consumer, 'tsconfig.json'), 'utf8'));
  typesConfig.include = [...new Set([...typesConfig.include, 'ModeFixture.vue', 'NestedFieldFixture.vue', 'DetailFixture.vue', 'NativePropsFixture.vue', 'ComponentNativeFixture.vue', 'FilterPopupFixture.vue', 'TransferPayloadFixture.vue', 'GroupGenericsFixture.vue'])];
  writeFileSync(resolve(consumer, 'tsconfig.json'), JSON.stringify(typesConfig));
  run('strict-types', process.execPath, [checker, '-p', 'tsconfig.json'], consumer);
  const config = resolve(temporary, 'vite.config.mjs');
  writeFileSync(config, `import vue from ${JSON.stringify(fileURLToPath(new URL('../node_modules/@vitejs/plugin-vue/dist/index.mjs', import.meta.url)))};\nimport { vueCompilerFileSystem } from ${JSON.stringify(resolve(repository, 'scripts/vue-compiler-fs.mjs'))};\nexport default { root: ${JSON.stringify(consumer)}, plugins: [vue({ script: { fs: vueCompilerFileSystem } })] };\n`);
  run('production-build', process.execPath, [resolve(repository, 'node_modules/vite/bin/vite.js'), 'build', '--config', config], consumer);
  const heldCss = `${css}.negative-control`;
  renameSync(css, heldCss);
  try {
    run('negative-missing-css', process.execPath, [resolve(repository, 'node_modules/vite/bin/vite.js'), 'build', '--config', config], consumer, /styles\.css/u);
  } finally { renameSync(heldCss, css); }
  for (const [file, diagnostic] of [
    ['BadField.vue', /BadField\.vue.*error TS2339[\s\S]*missing/u],
    ['BadColumn.vue', /BadColumn\.vue.*error TS2322[\s\S]*missing/u],
    ['BadTreeItem.vue', /BadTreeItem\.vue.*error TS2339[\s\S]*missing/u],
    ['BadTreeSlot.vue', /BadTreeSlot\.vue.*error TS(?:2339|2353)[\s\S]*tree-footer/u],
    ['BadTreeProp.vue', /BadTreeProp\.vue.*error TS2353[\s\S]*(?:treeSlots|tree-slots)/u],
    ['BadLoadingHeader.vue', /BadLoadingHeader\.vue.*error TS2322[\s\S]*boolean/u],
    ['BadSkeletonCount.vue', /BadSkeletonCount\.vue.*error TS2322[\s\S]*number/u],
    ['BadCellClassValue.vue', /BadCellClassValue\.vue.*error TS2339[\s\S]*toUpperCase/u],
    ['BadCellClassRow.vue', /BadCellClassRow\.vue.*error TS2339[\s\S]*missing/u],
    ['BadNestedField.vue', /BadNestedField\.vue.*error TS2322[\s\S]*profile\.missing/u],
    ['BadNestedValue.vue', /BadNestedValue\.vue.*error TS2339[\s\S]*toUpperCase/u],
    ['BadModeTreeAppend.vue', /BadModeTreeAppend\.vue.*error TS(?:2322|2345|2353)/u],
    ['BadModeGroupedAppend.vue', /BadModeGroupedAppend\.vue.*error TS(?:2322|2345|2353)/u],
    ['BadModeFilteredDrag.vue', /BadModeFilteredDrag\.vue.*error TS(?:2322|2345|2353)/u],
    ['BadModeTransferAppend.vue', /BadModeTransferAppend\.vue.*error TS(?:2322|2345|2353)/u],
    ['BadModeViewportPagination.vue', /BadModeViewportPagination\.vue.*error TS(?:2322|2345|2353)/u],
    ['BadModeTreeDetail.vue', /BadModeTreeDetail\.vue.*error TS(?:2322|2345|2353)/u],
    ['BadDetailEstimate.vue', /BadDetailEstimate\.vue.*error TS2322[\s\S]*number/u],
    ['BadDetailTreeEstimate.vue', /BadDetailTreeEstimate\.vue.*error TS(?:2322|2345)/u],
    ['BadDetailViewportEstimate.vue', /BadDetailViewportEstimate\.vue.*error TS(?:2322|2345)/u],
    ['BadDetailRowValue.vue', /BadDetailRowValue\.vue.*error TS2339[\s\S]*missing/u],
    ['BadCellPropsValue.vue', /BadCellPropsValue\.vue.*error TS2339[\s\S]*toUpperCase/u],
    ['BadCellPropsGuard.vue', /BadCellPropsGuard\.vue.*error TS2322[\s\S]*disabled/u],
    ['BadCellStyleValue.vue', /BadCellStyleValue\.vue.*error TS(?:2339|2551): Property 'toFixed' does not exist on type 'string'/u],
    ['BadHeaderNativeOverwrite.vue', /BadHeaderNativeOverwrite\.vue.*error TS(?:2322|2353)[\s\S]*innerHTML/u],
    ['BadHeaderNativeEvent.vue', /BadHeaderNativeEvent\.vue.*error TS2322[\s\S]*(?:onClick|string)/u],
    ['BadHeaderNativeStyle.vue', /BadHeaderNativeStyle\.vue.*error TS(?:2322|2559)/u],
    ['BadComponentNativeControl.vue', /BadComponentNativeControl\.vue.*error TS(?:2322|2353)[\s\S]*checked/u],
    ['BadComponentNativeEvent.vue', /BadComponentNativeEvent\.vue.*error TS2322[\s\S]*(?:onFocus|string)/u],
    ['BadComponentNativeOverwrite.vue', /BadComponentNativeOverwrite\.vue.*error TS(?:2322|2353)[\s\S]*innerHTML/u],
    ['BadComponentNativeValue.vue', /BadComponentNativeValue\.vue.*error TS(?:2339|2551): Property 'toFixed' does not exist on type 'string'/u],
    ['BadFilterPopupId.vue', /BadFilterPopupId\.vue.*error TS2322[\s\S]*number/u],
    ['BadFilterPopupCallback.vue', /BadFilterPopupCallback\.vue.*error TS2322[\s\S]*number/u],
    ['BadTransferPayloadKind.vue', /BadTransferPayloadKind\.vue.*error TS2322[\s\S]*row[\s\S]*group/u],
    ['BadTransferPayloadRow.vue', /BadTransferPayloadRow\.vue.*error TS2339[\s\S]*missing/u],
    ['BadGroupProperty.vue', /BadGroupProperty\.vue.*error TS2339[\s\S]*missing/u],
    ['BadGroupNarrowCallback.vue', /BadGroupNarrowCallback\.vue.*error TS2322[\s\S]*secret/u],
    ['BadGroupRows.vue', /BadGroupRows\.vue.*error TS2322: Type 'Row\[\]' is not assignable to type 'readonly Group\[\]'\./u],
    ['BadGroupMembership.vue', /BadGroupMembership\.vue.*error TS2322:\s*Type '\(group:\s*Group\)\s*=>\s*string' is not assignable to type '\(row:\s*Row,\s*index:\s*number\)\s*=>\s*CominsRowId'\./u],
    ['BadGroupCoordinator.vue', /BadGroupCoordinator\.vue.*error TS2322[\s\S]*(?:OtherGroup|unrelated|groupTitle|budget)/u],
  ]) {
    const config = `tsconfig.${file}.json`;
    writeFileSync(resolve(consumer, config), JSON.stringify({ extends: './tsconfig.json', include: [file] }));
    run(`negative-${file}`, process.execPath, [checker, '-p', config], consumer, diagnostic);
  }
  writeFileSync(resolve(evidence, 'artifact.json'), JSON.stringify({ artifact: basename(artifact), sha256, mode: 'offline-framework-copy', vue: JSON.parse(readFileSync(resolve(consumer, 'node_modules/vue/package.json'), 'utf8')).version, copied: [...copied], graphs }, null, 2));
} catch { failure = true; process.stderr.write('vue-package-check: failed; see .local/vue3-evidence/t2-vue-package/\n'); process.exitCode = 1; }
finally { writeFileSync(resolve(evidence, 'results.json'), JSON.stringify({ pass: !failure, results }, null, 2)); }
