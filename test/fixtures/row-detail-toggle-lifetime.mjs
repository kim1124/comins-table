import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setImmediate } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import { JSDOM } from "jsdom";
import { createElement } from "react";
import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import { build } from "vite";

const source = name => fileURLToPath(new URL(`../../src/${name}`, import.meta.url));
const boundary = "\0row-detail-lifetime-boundary";
const retain = Symbol.for("comins.test.rowDetailToggle");
const require = createRequire(import.meta.url);
const reactExternal = /^react(?:-dom)?(?:\/|$)/;
const bundle = await build({
  configFile: false,
  logLevel: "silent",
  plugins: [react(), {
    name: "observe-row-detail-toggle",
    enforce: "pre",

    resolveId(specifier, importer) {
      if (specifier === "../row-detail" && importer === source("react/body-renderer.tsx")) return boundary;
    },
    load(id) {
      if (id !== boundary) return;
      const actual = JSON.stringify(source("row-detail.tsx"));
      return `
        import { createElement } from "react";
        import { CominsRowDetailToggle as Toggle } from ${actual};
        export * from ${actual};
        export function CominsRowDetailToggle(props) {
          globalThis[Symbol.for("comins.test.rowDetailToggle")](props.onToggle);
          return createElement(Toggle, props);
        }
      `;
    },
  }],
  build: {
    lib: { entry: source("index.tsx"), formats: ["cjs"] },
    rollupOptions: {
      external: reactExternal,
      output: { paths: id => require.resolve(id) },
    },
    minify: false,
    write: false,
  },
});
const chunks = bundle.flatMap(result => result.output.filter(output => output.type === "chunk"));
assert.equal(chunks.length, 1, "The disclosure fixture requires a self-contained SDK bundle");
const [entry] = chunks;
assert(entry.isEntry);
assert.deepEqual(entry.dynamicImports, []);
const temporary = mkdtempSync(join(tmpdir(), "comins-row-detail-lifetime-"));
let CominsTable;
try {
  const compiled = join(temporary, "table.cjs");
  writeFileSync(compiled, entry.code);
  ({ CominsTable } = require(compiled));
} finally {
  rmSync(temporary, { recursive: true, force: true });
}

const { window } = new JSDOM("<div></div>", { pretendToBeVisual: true });
for (const key of ["document", "Element", "HTMLElement", "Node", "Event", "MouseEvent", "HTMLInputElement", "HTMLTextAreaElement", "HTMLSelectElement", "SVGElement", "getComputedStyle", "requestAnimationFrame", "cancelAnimationFrame"]) {
  globalThis[key] = window[key];
}
globalThis.window = window;
const root = createRoot(window.document.querySelector("div"));
const columns = [{ field: "name" }];
const getRowId = row => row.id;
const rowDetail = { render: ({ row }) => row.data.name };
const calls = [];
const onEdit = generation => () => generation;
const onExpand = generation => ids => calls.push([generation, ids]);

let firstHandler;
globalThis[retain] = handler => { firstHandler ??= handler; };

function render(generation) {
  const row = { id: "a", name: `row-${generation}` };
  const data = [row];
  const onChangeData = onEdit(generation);
  const onChangeExpandedRowIds = onExpand(generation);
  const witnesses = { data, row, onChangeData, onChangeExpandedRowIds };
  flushSync(() => root.render(createElement(CominsTable, {
    columns, data, getRowId, rowDetail, onChangeData, onChangeExpandedRowIds,
    expandedRowIds: generation === 5 ? ["a"] : [],
  })));
  return Object.fromEntries(Object.entries(witnesses).map(([name, value]) => [name, new WeakRef(value)]));
}

try {
  const retired = render(0);
  assert.equal(typeof firstHandler, "function", "The initial disclosure handler must be retained");
  let current;
  for (let generation = 1; generation <= 5; generation++) {
    await setImmediate();
    current = render(generation);
  }
  for (let index = 0; index < 8; index++) {
    await setImmediate();
    globalThis.gc();
  }
  const retained = Object.entries(retired).filter(([, reference]) => reference.deref() !== undefined).map(([name]) => name);
  assert.deepEqual(retained, [], `The retained Row Detail handler keeps previous values: ${retained.join(", ")}`);
  for (const [name, reference] of Object.entries(current)) {
    assert.notEqual(reference.deref(), undefined, `The mounted Table must own the current ${name}`);
  }

  firstHandler();
  assert.deepEqual(calls, [[5, []]]);
  flushSync(() => root.render(null));
  firstHandler();
  assert.deepEqual(calls, [[5, []]], "The retained handler must be inactive after Table removal");
} finally {
  root.unmount();
  delete globalThis[retain];
  window.close();
}
