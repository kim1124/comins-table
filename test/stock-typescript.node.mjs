import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { realpathSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import test from 'node:test';
import { stockTypeScriptCompiler } from '../scripts/stock-typescript.mjs';

test('uses the stock TypeScript 7 CLI even when the npm tsc shim is owned by the Vue companion', () => {
  const require = createRequire(import.meta.url);
  const packagePath = require.resolve('typescript/package.json');
  assert.equal(realpathSync(stockTypeScriptCompiler), realpathSync(resolve(dirname(packagePath), 'bin/tsc')));
  assert(!stockTypeScriptCompiler.includes('typescript-vue'));
  const result = spawnSync(process.execPath, [stockTypeScriptCompiler, '--version'], { encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stdout.trim(), 'Version 7.0.2');
});
