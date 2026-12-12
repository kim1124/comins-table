import path from "node:path";
import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import { build } from "vite";

const root = fileURLToPath(new URL("../app", import.meta.url));
export const worktree = fileURLToPath(new URL("../..", import.meta.url));
export const cache = path.join(worktree, ".bench-cache");
export const modes = ["none", "leak-every-cycle", "leak-once", "leak-every-other-cycle", "store-growth"];

/** P0: 컬럼 그룹과 핵심 상호작용. 나머지는 문서와 공개 API에서 뽑은 전체 기능이다. */
export const extraFeatures = ["sort", "column-resize-move", "column-pinning", "header-components", "column-schema", "cell-components", "virtual-list", "cell-renderers", "cell-tooltip", "context-menu", "selection", "condition-filter", "value-filter", "row-grouping", "grouping-virtual", "row-expand", "tree-grid", "auto-row-height", "viewport-auto", "pagination", "summary", "loading-empty", "crud", "ref-api", "theme-size", "row-drag-scroll", "shared-transfer", "ssr-hydration", "persistent", "export-core", "xlsx"];
export const features = ["column-groups", "virtualization", "viewport", "lazy-load", "cell-edit", "clipboard", "drag", ...extraFeatures];

export async function buildVariant(feature, mode, registry, dist = "dist", source) {
  const outDir = path.join(cache, dist, `${feature}-${mode}${registry ? "-registry" : ""}`);
  await build({
    configFile: false, root, base: "/", logLevel: "warn", plugins: [react()],
    // 다른 브랜치의 src 사본(worktree 안의 폴더)을 같은 픽스처로 측정한다.
    resolve: source ? { alias: [{ find: /^\.\.\/\.\.\/styles\.css$/u, replacement: path.join(path.resolve(source), "../styles.css") }, { find: /^\.\.\/\.\.\/src(\/.*)?$/u, replacement: `${path.resolve(source)}$1` }] } : {},
    define: { __BENCH_REGISTRY__: JSON.stringify(registry), __BENCH_INJECT__: JSON.stringify(mode), __BENCH_FEATURE__: JSON.stringify(feature) },
    build: { chunkSizeWarningLimit: 4000, outDir, emptyOutDir: true, sourcemap: false },
  });
  return outDir;
}
