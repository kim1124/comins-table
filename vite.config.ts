import { configDefaults, defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import vue from "@vitejs/plugin-vue";
import { vueCompilerFileSystem } from './scripts/vue-compiler-fs.mjs';

export default defineConfig({
  plugins: [react(), vue({ script: { fs: vueCompilerFileSystem } })],
  build: {
    lib: {
      entry: {
        clipboard: "src/clipboard.ts",
        core: "src/core.ts",
        index: "src/index.tsx",
        selection: "src/selection.ts",
        vue: "src/vue.ts",
      },
      fileName: (_format, entryName) => `${entryName}.js`,
      formats: ["es"],
      name: "KmsfDataTable",
    },
    rollupOptions: {
      external: (id) => /^(?:react|react-dom|vue|@vue\/[^/]+)(?:\/|$)/u.test(id),
    },
    sourcemap: true,
  },
  test: {
    exclude: [...configDefaults.exclude, ".local/**", ".worktrees/**", "test/playwright/**"],
  },
});
