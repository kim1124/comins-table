import { existsSync, readFileSync, realpathSync, statSync } from 'node:fs';

// compiler-sfc's documented fs option avoids its classic ts.sys default under stock TS7.
export const vueCompilerFileSystem = {
  fileExists: (path) => existsSync(path) && statSync(path).isFile(),
  readFile: (path) => existsSync(path) ? readFileSync(path, 'utf8') : undefined,
  realpath: (path) => realpathSync(path),
};
