import path from "node:path";
import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import { build } from "vite";

const root = fileURLToPath(new URL("../app", import.meta.url));
export const worktree = fileURLToPath(new URL("../..", import.meta.url));
export const cache = path.join(worktree, ".bench-cache");
export const modes = ["none", "leak-every-cycle", "leak-once", "leak-every-other-cycle", "store-growth"];

export async function buildVariant(mode, registry) {
  const outDir = path.join(cache, "dist", `${mode}${registry ? "-registry" : ""}`);
  await build({
    configFile: false, root, base: "/", logLevel: "warn", plugins: [react()],
    define: { __BENCH_REGISTRY__: JSON.stringify(registry), __BENCH_INJECT__: JSON.stringify(mode) },
    build: { outDir, emptyOutDir: true, sourcemap: false },
  });
  return outDir;
}
