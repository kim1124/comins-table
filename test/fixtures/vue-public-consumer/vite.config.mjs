import { existsSync, readFileSync, realpathSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

// Build tooling resolves from its explicitly supplied root. Vue/package runtime
// imports keep ordinary resolution from this consumer; there are no runtime aliases.
const toolRequire = createRequire(process.env.COMINS_VUE_TOOL_ROOT
  ? resolve(process.env.COMINS_VUE_TOOL_ROOT, 'package.json') : import.meta.url);
const { default: vue } = await import(pathToFileURL(toolRequire.resolve('@vitejs/plugin-vue')).href);
const root = dirname(fileURLToPath(import.meta.url));

export default {
  root,
  plugins: [vue({ script: { fs: {
    fileExists: (path) => existsSync(path) && statSync(path).isFile(),
    readFile: (path) => existsSync(path) ? readFileSync(path, 'utf8') : undefined,
    realpath: (path) => realpathSync(path),
  } } }), {
    name: 'packed-consumer-module-inventory',
    generateBundle() {
      const modules = [...this.getModuleIds()].map(path => {
        const consumerPath = path.replaceAll(root, '<consumer>');
        return process.env.COMINS_VUE_TOOL_ROOT ? consumerPath.replaceAll(process.env.COMINS_VUE_TOOL_ROOT, '<repository>') : consumerPath;
      }).sort();
      this.emitFile({ type: 'asset', fileName: 'bundle-modules.json', source: JSON.stringify(modules) });
    },
  }],
  build: { outDir: 'dist', sourcemap: true },
};
