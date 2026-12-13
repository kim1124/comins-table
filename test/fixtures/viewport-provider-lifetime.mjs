import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { setImmediate } from "node:timers/promises";
import { JSDOM } from "jsdom";
import { createElement } from "react";
import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";

const source = new URL("../../src/use-viewport.ts", import.meta.url).href;
const sourceDirectory = new URL(".", source).href;
// Match the library bundler's extensionless TypeScript imports inside src.
registerHooks({
  resolve(specifier, context, next) {
    if (context.parentURL?.startsWith(sourceDirectory) && specifier.startsWith(".") && !specifier.endsWith(".ts")) {
      return next(specifier + ".ts", context);
    }
    return next(specifier, context);
  },
});
const { window } = new JSDOM("<div></div>");
globalThis.window = window;
globalThis.document = window.document;
const { useCominsViewport } = await import(source);
const root = createRoot(document.querySelector("div"));
const witnesses = [];

function makeOptions(index) {
  const marker = { index };
  const options = {
    queryKey: Math.floor(index / 10),
    rowCount: 1,
    blockSize: 1,
    getRows: () => [{ id: marker.index }],
    onEdit: () => marker.index,
  };
  witnesses.push({ options: new WeakRef(options), marker: new WeakRef(marker) });
  return options;
}
function Owner({ options }) {
  const { data } = useCominsViewport(options);
  return createElement("span", null, data.revision);
}
for (let index = 0; index < 30; index++) {
  flushSync(() => root.render(createElement(Owner, { options: makeOptions(index) })));
}
for (let index = 0; index < 5; index++) {
  await setImmediate();
  globalThis.gc();
}

const live = witnesses.flatMap(({ options, marker }, index) =>
  options.deref() === undefined && marker.deref() === undefined ? [] : [index]
);
assert.equal(document.querySelector("span").textContent, "2");
assert.ok(live.includes(29), "current options must remain owned");
assert.ok(live.every(index => index >= 28), "discarded options retained: " + live.join(", "));
root.unmount();
window.close();
