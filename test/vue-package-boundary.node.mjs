import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import test from 'node:test';
import { assertVueBundle, assertVueInstallation, extractVueExamples, vueVersions } from './vue-package-consumer.mjs';
import { inspectVueGraph } from '../scripts/check-vue-boundary.mjs';

test('pins the minimum and selected latest Vue consumer versions', () => {
  assert.deepEqual(vueVersions, ['3.5.0', '3.5.43']);
});
test('rejects installed React, its types, and the development compiler in Vue consumers', () => {
  const missing = { resolve() { const error = new Error('missing'); error.code = 'MODULE_NOT_FOUND'; throw error; } };
  assertVueInstallation([{ path: 'node_modules/vue', version: '3.5.0' }], missing);
  for (const name of ['react', 'react-dom', '@types/react', '@types/react-dom', 'typescript-vue']) {
    assert.throws(() => assertVueInstallation([{ path: `node_modules/${name}` }], missing));
  }
  assert.throws(() => assertVueInstallation([], { resolve() { return 'unexpected'; } }));
});
test('requires packed Vue and real SFC module inventory and rejects opposite framework/source aliases', () => {
  const modules = ['<consumer>/node_modules/comins-table/dist/vue.js', '<consumer>/App.vue'];
  assertVueBundle(modules);
  for (const path of ['<consumer>/node_modules/react/index.js', '<consumer>/node_modules/react-dom/index.js', '<repository>/src/vue.ts']) {
    assert.throws(() => assertVueBundle([...modules, path]));
  }
  assert.throws(() => assertVueBundle(['<consumer>/App.vue']));
});
test('detects an indirect React type through a packed-style declaration edge', () => {
  const root = mkdtempSync(resolve(tmpdir(), 'comins-vue-package-negative-'));
  try {
    writeFileSync(resolve(root, 'vue.d.ts'), "export type { Public } from './private';\n");
    writeFileSync(resolve(root, 'private.d.ts'), "export type Public = import('react').ReactNode;\n");
    const graph = inspectVueGraph({ root, entries: ['vue.d.ts'], mode: 'declaration' });
    assert.equal(graph.ok, false); assert(graph.violations.some(value => value.includes('react')));
  } finally { rmSync(root, { recursive: true, force: true }); }
});
test('extracts complete packed Vue examples without source aliases', () => {
  const code = "<script setup>import { CominsTable } from 'comins-table/vue';</script>";
  assert.deepEqual(extractVueExamples(`Example\n\n\`\`\`vue\n${code}\n\`\`\`\n`), [code]);
  assert.throws(() => extractVueExamples('no examples'));
  assert.throws(() => extractVueExamples("```vue\nimport '../src/vue';\n```"));
});
