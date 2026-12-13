// @vitest-environment jsdom
import { afterEach, expect, it } from "vitest";

import { createCominsDetailFocusRestorer } from "../src/browser/scroll";

afterEach(() => document.body.replaceChildren());

it.each([
  ["focuses the replacement disclosure", true, false],
  ["leaves focus on the document when the replacement disclosure is disconnected", false, false],
  ["leaves focus on the document when disclosure focus disposes the pending retry", true, true],
])("%s after the original disclosure is removed", async (_scenario, connectReplacement, disposeOnFocus) => {
  const restorer = createCominsDetailFocusRestorer();
  const detail = document.createElement("div");
  const action = detail.appendChild(document.createElement("button"));
  const original = document.createElement("button");
  const replacement = document.createElement("button");
  document.body.append(detail, original);
  if (disposeOnFocus) original.addEventListener("focus", () => restorer.dispose(), { once: true });
  let disclosure = original;

  action.focus();
  restorer.restore(detail, () => disclosure);
  expect(document.activeElement).toBe(original);

  disclosure = replacement;
  detail.remove();
  original.remove();
  if (connectReplacement) document.body.append(replacement);
  expect(document.activeElement).toBe(document.body);

  await new Promise((resolve) => window.requestAnimationFrame(resolve));

  expect(document.activeElement).toBe(connectReplacement && !disposeOnFocus ? replacement : document.body);
});
