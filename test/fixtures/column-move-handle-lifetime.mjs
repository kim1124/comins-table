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
const require = createRequire(import.meta.url);
const retain = Symbol.for("comins.test.columnMoveHandle");
const observer = "comins-test-column-move-observer";
const runtime = `${observer}/jsx-runtime`;
const bundle = await build({
  configFile: false,
  logLevel: "silent",
  plugins: [react(), {
    name: observer,
    enforce: "pre",
    transform(code, id) {
      if (id === source("react/header-renderer.tsx")) return `/** @jsxImportSource ${observer} */\n${code}`;
    },
    resolveId(id) {
      if (id === observer) return { id: "react", external: true };
      if (id === runtime) return `\0${runtime}`;
    },
    load(id) {
      if (id !== `\0${runtime}`) return;
      return `
        import { jsx as render } from "react/jsx-runtime";
        export { Fragment, jsxs } from "react/jsx-runtime";
        export function jsx(type, props, key) {
          if (type === "span" && props["data-testid"] === "column-move-handle-name") {
            globalThis[Symbol.for("comins.test.columnMoveHandle")](props.onClick, props.onPointerDown);
          }
          return render(type, props, key);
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
const temporary = mkdtempSync(join(tmpdir(), "comins-column-move-lifetime-"));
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
const callback = generation => () => generation;

let retainHandlers = false;
let handlers;
globalThis[retain] = (click, pointerDown) => {
  if (retainHandlers) handlers ??= [click, pointerDown];
};

function render(generation) {
  const row = { id: "a", name: `row-${generation}` };
  const data = [row];
  const onClick = callback(generation);
  const columns = [{ field: "name", header: { props: { onClick } } }];
  const onChangeData = callback(generation);
  flushSync(() => root.render(createElement(CominsTable, { columns, data, getRowId, onChangeData })));
  const values = { data, row, columns, onClick, onChangeData };
  return Object.entries(values).map(([name, value]) => [name, new WeakRef(value)]);
}

const reachable = witnesses => witnesses.filter(([, reference]) => reference.deref()).map(([name]) => name);

try {
  render(0);
  retainHandlers = true;
  const replaced = render(1);
  retainHandlers = false;
  assert.deepEqual(handlers?.map(handler => typeof handler), ["function", "function"]);
  let current;
  for (let generation = 2; generation <= 5; generation++) {
    await setImmediate();
    current = render(generation);
  }
  for (let index = 0; index < 8; index++) {
    await setImmediate();
    globalThis.gc();
  }
  assert.equal(handlers.length, 2, "The first two observed handle callbacks remain reachable");
  assert.deepEqual(reachable(replaced), [], "The retained column move callbacks keep previous Table props");
  assert.deepEqual(reachable(current), current.map(([name]) => name));
} finally {
  root.unmount();
  delete globalThis[retain];
  window.close();
}
