import path from "node:path";
import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import { build } from "vite";

const root = fileURLToPath(new URL("../app", import.meta.url));
export const worktree = fileURLToPath(new URL("../..", import.meta.url));
export const cache = path.join(worktree, ".bench-cache");
export const modes = ["none", "leak-every-cycle", "leak-once", "leak-every-other-cycle", "store-growth"];

export const features = ["column-groups", "virtualization", "viewport", "lazy-load", "cell-edit", "clipboard", "drag"];

export async function buildVariant(feature, mode, registry, dist = "dist", source) {
  const outDir = path.join(cache, dist, `${feature}-${mode}${registry ? "-registry" : ""}`);
  await build({
    configFile: false, root, base: "/", logLevel: "warn", plugins: [react()],
    // 다른 브랜치의 src 사본(worktree 안의 폴더)을 같은 픽스처로 측정한다.
    resolve: source ? { alias: [{ find: /^\.\.\/\.\.\/src$/u, replacement: path.join(path.resolve(source), "index.tsx") }] } : {},
    define: { __BENCH_REGISTRY__: JSON.stringify(registry), __BENCH_INJECT__: JSON.stringify(mode), __BENCH_FEATURE__: JSON.stringify(feature) },
    build: { outDir, emptyOutDir: true, sourcemap: false },
  });
  return outDir;
}
