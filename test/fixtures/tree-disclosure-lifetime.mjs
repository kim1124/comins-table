import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setImmediate } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import { JSDOM } from "jsdom";
import { createElement, createRef } from "react";
import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import { build } from "vite";

const source = name => fileURLToPath(new URL(`../../src/${name}`, import.meta.url));
const require = createRequire(import.meta.url);
const retain = Symbol.for("comins.test.treeDisclosure");
const boundary = "\0tree-disclosure-lifetime-boundary";
const bundle = await build({
  configFile: false,
  logLevel: "silent",
  plugins: [react(), {
    name: "observe-tree-disclosure",
    enforce: "pre",
    resolveId(specifier, importer) {
      if (specifier === "../table-icons" && importer === source("react/body-renderer.tsx")) return boundary;
    },
    load(id) {
      if (id !== boundary) return;
      const icons = JSON.stringify(source("table-icons.tsx"));
      return `
        import { createElement } from "react";
        import { CominsTableIconButton as Button } from ${icons};
        export * from ${icons};
        export function CominsTableIconButton(props) {
          if (props["data-testid"] === "tree-expander-parent") {
            globalThis[Symbol.for("comins.test.treeDisclosure")](props.onClick, props.onMouseDown, props.onPointerDown);
          }
          return createElement(Button, props);
        }
      `;
    },
  }],
  build: {
    lib: { entry: source("index.tsx"), formats: ["cjs"] },
    rollupOptions: { external: /^react(?:-dom)?(?:\/|$)/, output: { paths: id => require.resolve(id) } },
    minify: false,
    write: false,
  },
});
const chunks = bundle.flatMap(result => result.output.filter(output => output.type === "chunk"));
assert.equal(chunks.length, 1);
const [entry] = chunks;
assert(entry.isEntry);
assert.deepEqual(entry.dynamicImports, []);
const temporary = mkdtempSync(join(tmpdir(), "comins-tree-disclosure-lifetime-"));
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
const root = createRoot(document.querySelector("div"));
const getRowId = row => row.id;
const columns = [{ field: "name", label: "Name" }];
const tableRef = createRef();
const callback = generation => () => generation;

let retainHandlers = false;
let handlers;
globalThis[retain] = (...callbacks) => {
  if (retainHandlers) handlers ??= callbacks;
};

function render(generation) {
  const child = { id: `child-${generation}`, name: `child-${generation}` };
  const data = [{ item: { id: "parent", name: `parent-${generation}` }, expand: false, children: [{ item: child }] }];
  const onChangeData = callback(generation);
  flushSync(() => root.render(createElement(CominsTable, { ref: tableRef, tree: true, columns, data, getRowId, onChangeData })));
  return Object.entries({ data, child, onChangeData }).map(([name, value]) => [name, new WeakRef(value)]);
}

const reachable = witnesses => witnesses.filter(([, reference]) => reference.deref()).map(([name]) => name);
async function collect() {
  for (let index = 0; index < 8; index++) {
    await setImmediate();
    globalThis.gc();
  }
}

try {
  render(0);
  retainHandlers = true;
  const replaced = render(1);
  retainHandlers = false;
  const early = { ...tableRef.current };
  assert.deepEqual(handlers?.map(handler => typeof handler), ["function", "function", "function"]);
  let current;
  for (let generation = 2; generation <= 5; generation++) {
    await setImmediate();
    current = render(generation);
  }
  await collect();
  assert.deepEqual(reachable(replaced), [], "The original disclosure callbacks and copied ref methods retain the replaced Tree props");
  assert.deepEqual(reachable(current), current.map(([name]) => name));

  assert.deepEqual(early.getSelection(), tableRef.current.getSelection());
  assert.equal(early.getSortModel(), tableRef.current.getSortModel());

  const { expand, fold, expandGroups, foldGroups, setMoveTargetRow, setSelectedRow, setSelectedRows, copySelection } = tableRef.current;
  const copied = [expand, fold, expandGroups, foldGroups, () => setMoveTargetRow(0, 1), () => setSelectedRow(0), () => setSelectedRows([0])];
  flushSync(() => root.render(createElement("p", null, "Tree removed")));
  await setImmediate();
  flushSync(() => root.render(createElement("p", null, "Next view")));
  await collect();
  assert.equal(handlers.length, 3, "Keep the original disclosure callbacks alive through both collections");
  assert.deepEqual(reachable(current), [], "The retained disclosure callbacks and copied ref methods must release the unmounted Tree props");
  for (const method of copied) assert.equal(method(), undefined);
  assert.equal(await copySelection("rows"), null);
} finally {
  root.unmount();
  delete globalThis[retain];
  window.close();
}
