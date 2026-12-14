import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';

const require = createRequire(import.meta.url);
const manifestPath = require.resolve('typescript/package.json');
const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
assert.equal(manifest.name, 'typescript', 'Stock TypeScript package is required');
assert.equal(manifest.version, '7.0.2', 'Stock TypeScript 7.0.2 is the current validated baseline');
export const stockTypeScriptCompiler = resolve(dirname(manifestPath), manifest.bin.tsc);
