import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, resolve } from 'node:path';
import test from 'node:test';
import { inspectVueGraph } from '../scripts/check-vue-boundary.mjs';
import { inspectBrowserGraph, inspectCoreGraph } from '../scripts/check-core-boundary.mjs';

function fixture(t, files) {
  const root = mkdtempSync(resolve(tmpdir(), 'comins-vue-boundary-test-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  for (const [name, content] of Object.entries(files)) { const path = resolve(root, name); mkdirSync(dirname(path), { recursive: true }); writeFileSync(path, content); }
  return root;
}
for (const [name, statement] of [
  ['script import', `import { createElement } from 'react';`],
  ['type import', `import type { ReactNode } from 'react';`],
  ['re-export', `export { createElement } from 'react';`],
  ['literal dynamic import', `const load = () => import('react/jsx-runtime');`],
]) {
  test(`rejects Vue SFC ${name} reaching React`, (t) => {
    const root = fixture(t, { 'src/view.vue': `<script lang="ts">${statement} export default {};</script><template><div /></template>` });
    const graph = inspectVueGraph({ root, entries: ['src/view.vue'], mode: 'source' });
    assert.equal(graph.ok, false); assert.match(graph.violations.join('\n'), /react/u); assert.deepEqual(graph.unresolved, []);
  });
}
test('accepts official SFC script/template dependency parsing and follows a local type', (t) => {
  const root = fixture(t, { 'src/view.vue': '<script setup lang="ts">import type { Row } from "./row"; defineProps<{ rows: Row[] }>();</script><template><div>{{ rows.length }}</div></template>', 'src/row.ts': 'export type Row = { id: string };' });
  assert.deepEqual(inspectVueGraph({ root, entries: ['src/view.vue'], mode: 'source' }), { ok: true, violations: [], unresolved: [] });
});
test('fails closed on invalid SFC and unresolved script or template asset dependencies', (t) => {
  for (const source of ['<script setup>import "./missing";</script><template><div /></template>', '<template><img src="./missing.png" /></template>', '<template><div></template>']) {
    const root = fixture(t, { 'src/view.vue': source });
    const graph = inspectVueGraph({ root, entries: ['src/view.vue'], mode: 'source' });
    assert.equal(graph.ok, false); assert(graph.unresolved.length > 0);
  }
});

for (const block of ['script', 'template']) {
  test(`fails closed on an unsupported external SFC ${block} block`, (t) => {
    const source = block === 'script'
      ? '<script lang="ts" src="./external.ts"></script><template><div /></template>'
      : '<script setup lang="ts">const value = 1;</script><template src="./external.html"></template>';
    const root = fixture(t, { 'src/view.vue': source, 'src/external.ts': 'import { createElement } from "react"; export default {};', 'src/external.html': '<div />' });
    const graph = inspectVueGraph({ root, entries: ['src/view.vue'], mode: 'source' });
    assert.equal(graph.ok, false);
    assert.match(graph.unresolved.join('\n'), /external/u);
  });
}

test('accepts imported generic public props through the official compiler filesystem option', (t) => {
  const root = fixture(t, {
    'src/view.vue': '<script setup lang="ts" generic="T extends object">import type { Props } from "./types"; defineProps<Props<T>>();</script><template><div>{{ rows.length }}</div></template>',
    'src/types.ts': 'export type Props<T extends object> = { rows: readonly T[] };',
  });
  const graph = inspectVueGraph({ root, entries: ['src/view.vue'], mode: 'source' });
  assert.deepEqual(graph, { ok: true, violations: [], unresolved: [] });
});
for (const mode of ['runtime', 'declaration']) {
  test(`accepts installed node_modules package root internal ${mode} chunks`, (t) => {
    const suffix = mode === 'runtime' ? 'js' : 'd.ts';
    const parent = fixture(t, {
      [`node_modules/comins-table/dist/vue.${suffix}`]: `export { value } from './chunk.${suffix}';`,
      [`node_modules/comins-table/dist/chunk.${suffix}`]: 'export const value = 1;',
    });
    const graph = inspectVueGraph({ root: resolve(parent, 'node_modules/comins-table'), entries: [`dist/vue.${suffix}`], mode });
    assert.deepEqual(graph, { ok: true, violations: [], unresolved: [] });
  });
  test(`rejects installed package ${mode} escapes and nested dependencies`, (t) => {
    const suffix = mode === 'runtime' ? 'js' : 'd.ts';
    for (const specifier of [`../../outside.${suffix}`, `../node_modules/nested/chunk.${suffix}`]) {
      const parent = fixture(t, {
        [`node_modules/comins-table/dist/vue.${suffix}`]: `export { value } from '${specifier}';`,
        [`node_modules/outside.${suffix}`]: 'export const value = 1;',
        [`node_modules/comins-table/node_modules/nested/chunk.${suffix}`]: 'export const value = 1;',
      });
      const graph = inspectVueGraph({ root: resolve(parent, 'node_modules/comins-table'), entries: [`dist/vue.${suffix}`], mode });
      assert.equal(graph.ok, false); assert(graph.unresolved.length > 0);
    }
  });
  test(`rejects an installed package ${mode} symlink escaping its root`, (t) => {
    const suffix = mode === 'runtime' ? 'js' : 'd.ts';
    const parent = fixture(t, {
      [`node_modules/comins-table/dist/vue.${suffix}`]: `export { value } from './linked.${suffix}';`,
      [`outside.${suffix}`]: 'export const value = 1;',
    });
    symlinkSync(resolve(parent, `outside.${suffix}`), resolve(parent, `node_modules/comins-table/dist/linked.${suffix}`));
    const graph = inspectVueGraph({ root: resolve(parent, 'node_modules/comins-table'), entries: [`dist/vue.${suffix}`], mode });
    assert.equal(graph.ok, false); assert(graph.unresolved.length > 0);
  });
}
for (const mode of ['runtime', 'declaration']) {
  test(`rejects transitive React ${mode} dependencies independently`, (t) => {
    const suffix = mode === 'runtime' ? 'js' : 'd.ts';
    const root = fixture(t, { [`dist/vue.${suffix}`]: `export * from './bridge.${suffix}';`, [`dist/bridge.${suffix}`]: `export { createElement } from 'react';` });
    const graph = inspectVueGraph({ root, entries: [`dist/vue.${suffix}`], mode });
    assert.equal(graph.ok, false); assert.match(graph.violations.join('\n'), /react/u);
  });
}
test('rejects Vue to a local React facade and computed import', (t) => {
  const root = fixture(t, { 'src/vue.ts': 'export * from "./react/bridge";', 'src/react/bridge.ts': 'export const value = 1;' });
  assert.equal(inspectVueGraph({ root, entries: ['src/vue.ts'], mode: 'source' }).ok, false);
  const computed = fixture(t, { 'src/vue.ts': 'export const load = (path: string) => import(path);' });
  assert.equal(inspectVueGraph({ root: computed, entries: ['src/vue.ts'], mode: 'source' }).unresolved.length, 1);
});

for (const specifier of ['vue', '@vue/runtime-dom', './vue', './vue/Table.vue']) {
  test(`rejects Browser to Vue edge ${specifier}`, (t) => {
    const root = fixture(t, { 'src/browser.ts': `import '${specifier}';`, 'src/vue.ts': 'export const value = 1;', 'src/vue/Table.vue': '<template><div /></template>' });
    const graph = inspectBrowserGraph({ root, entries: ['src/browser.ts'] });
    assert.equal(graph.ok, false); assert.match(graph.violations.join('\n'), /vue/u);
  });
}
for (const mode of ['runtime', 'declaration']) {
  test(`rejects Vue in neutral Core ${mode} closure`, (t) => {
    const file = mode === 'runtime' ? 'dist/core.js' : 'dist/core.d.ts';
    const root = fixture(t, { [file]: `export { value } from 'vue';` });
    const graph = inspectCoreGraph({ root, entries: [file], mode });
    assert.equal(graph.ok, false); assert.match(graph.violations.join('\n'), /vue/u);
  });
}

test('accepts neutral clipboard helpers but follows their dependencies to reject React', (t) => {
  for (const directory of ['core/editing', 'browser']) {
    const root = fixture(t, { 'src/vue.ts': `export { value } from './${directory}/clipboard';`, [`src/${directory}/clipboard.ts`]: 'export const value = 1;' });
    assert.deepEqual(inspectVueGraph({ root, entries: ['src/vue.ts'], mode: 'source' }), { ok: true, violations: [], unresolved: [] });
    writeFileSync(resolve(root, `src/${directory}/clipboard.ts`), 'export { createElement as value } from "react";');
    const graph = inspectVueGraph({ root, entries: ['src/vue.ts'], mode: 'source' });
    assert.equal(graph.ok, false); assert.match(graph.violations.join('\n'), /react/u);
  }
});
test('rejects root React clipboard and selection facades even without a direct React import', (t) => {
  for (const name of ['clipboard', 'selection']) {
    const root = fixture(t, { 'src/vue.ts': `export { value } from './${name}';`, [`src/${name}.ts`]: 'export const value = 1;' });
    assert.equal(inspectVueGraph({ root, entries: ['src/vue.ts'], mode: 'source' }).ok, false);
  }
});
