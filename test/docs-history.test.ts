// @vitest-environment jsdom
import { NavigationType } from "react-router";
import { afterEach, expect, it, vi } from "vitest";
import { createDocsHistory } from "../example/src/components/docs/docs-history";

afterEach(() => window.history.replaceState(null, "", "/"));

it("preserves query, hash, state and same-URL replacement", () => {
  window.history.replaceState({ key: "legacy", usr: { source: "old-router" } }, "", "/api/props?old=1#top");
  const docs = createDocsHistory(window);
  const notify = vi.fn();
  const dispose = docs.subscribe(notify);
  try {
    expect(docs.getSnapshot().location).toMatchObject({
      pathname: "/api/props", search: "?old=1", hash: "#top", key: "legacy", state: { source: "old-router" },
    });
    docs.navigateSearch("/api/props");
    expect(notify).not.toHaveBeenCalled();

    docs.navigator.push("/examples/column-groups?fixture=rich-header-label#example", { source: "test" });
    const first = docs.getSnapshot();
    const length = window.history.length;
    expect(first.action).toBe(NavigationType.Push);
    expect(first.location).toMatchObject({
      pathname: "/examples/column-groups", search: "?fixture=rich-header-label", hash: "#example", state: { source: "test" },
    });

    docs.navigate("/examples/column-groups?fixture=rich-header-label#example", { replace: true });
    const replaced = docs.getSnapshot();
    expect(replaced.action).toBe(NavigationType.Replace);
    expect(replaced.location.key).not.toBe(first.location.key);
    expect(window.history.length).toBe(length);
  } finally {
    dispose();
  }
});

it("publishes popstate and releases the subscription", () => {
  const docs = createDocsHistory(window);
  const notify = vi.fn();
  const dispose = docs.subscribe(notify);
  try {
    expect(notify).not.toHaveBeenCalled();
    window.history.replaceState({ key: "visited" }, "", "/api/props?keep=1#example");
    window.dispatchEvent(new PopStateEvent("popstate"));
    expect(docs.getSnapshot()).toMatchObject({
      action: NavigationType.Pop,
      location: { pathname: "/api/props", search: "?keep=1", hash: "#example", key: "visited" },
    });
    expect(notify).toHaveBeenCalledTimes(1);
  } finally {
    dispose();
  }
  window.dispatchEvent(new PopStateEvent("popstate"));
  expect(notify).toHaveBeenCalledTimes(1);
});
