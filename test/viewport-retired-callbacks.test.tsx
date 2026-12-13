// @vitest-environment jsdom
import { act, useState } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
import { useCominsViewport, type CominsViewportRevision } from "../src";

Reflect.set(globalThis, "IS_REACT_ACT_ENVIRONMENT", true);

it("does not send a retired query's request to the current query's getRows", async () => {
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  const getRows = vi.fn(async () => []);
  let props!: ReturnType<typeof useCominsViewport<{ id: number }>>["tableProps"];
  let setQuery!: (query: CominsViewportRevision) => void;
  function Owner() {
    const [query, set] = useState<CominsViewportRevision>("A");
    setQuery = set;
    props = useCominsViewport<{ id: number }>({ queryKey: query, rowCount: 10, blockSize: 5, getRows }).tableProps;
    return null;
  }
  const request = (target: typeof props, revision: CominsViewportRevision) =>
    target.onViewportRequest({ requestId: `${revision}-request`, revision, range: { startIndex: 0, endIndex: 5 }, retainRange: { startIndex: 0, endIndex: 5 }, signal: new AbortController().signal });

  try {
    await act(async () => root.render(<Owner />));
    const retired = props;
    await act(async () => request(retired, "A"));
    expect(getRows).toHaveBeenCalledTimes(1);

    await act(async () => setQuery("B"));
    await act(async () => request(retired, "A"));
    expect(getRows).toHaveBeenCalledTimes(1);

    await act(async () => request(props, "B"));
    expect(getRows).toHaveBeenCalledTimes(2);
  } finally {
    await act(async () => root.unmount());
    host.remove();
  }
});
