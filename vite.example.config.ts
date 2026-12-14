import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import vue from "@vitejs/plugin-vue";
import { vueCompilerFileSystem } from "./scripts/vue-compiler-fs.mjs";

export default defineConfig({
  plugins: [react(), vue({ script: { fs: vueCompilerFileSystem } })],
  root: "example",
  server: {
    host: "127.0.0.1",
    port: 4002,
    strictPort: true,
  },
});
