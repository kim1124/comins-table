// @vitest-environment jsdom
import { StrictMode, act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
import { createCominsViewportData, type CominsViewportRequest } from "../src";
import * as browser from "../src/browser/viewport-requests";
import { useCominsViewportRequests } from "../src/react/viewport";

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

it("only allocates a Viewport executor while the remote data model is enabled", async () => {
  const create = vi.spyOn(browser, "createViewportRequestExecutor");
  const root = createRoot(document.createElement("div"));
  const data = createCominsViewportData<{ id: string }>({ revision: "test", rowCount: 8, blockSize: 2 });
  const requests: CominsViewportRequest[] = [];
  const range = { startIndex: 0, endIndex: 2 };
  const onRequest = (request: CominsViewportRequest) => { requests.push(request); return new Promise<void>(() => {}); };
  function Probe({ enabled }: { enabled: boolean }) {
    useCominsViewportRequests({ data: enabled ? data : undefined, range, onRequest });
    return null;
  }

  try {
    await act(async () => root.render(<StrictMode><Probe enabled={false} /></StrictMode>));
    expect(create).toHaveBeenCalledTimes(0);
    await act(async () => root.render(<StrictMode><Probe enabled /></StrictMode>));
    expect(create).toHaveBeenCalledTimes(1);
    expect(requests).toHaveLength(1);
    expect(requests[0]!.signal.aborted).toBe(false);
    await act(async () => root.render(<StrictMode><Probe enabled={false} /></StrictMode>));
    expect(create).toHaveBeenCalledTimes(1);
    expect(requests[0]!.signal.aborted).toBe(true);
    await act(async () => root.render(<StrictMode><Probe enabled /></StrictMode>));
    expect(create).toHaveBeenCalledTimes(2);
    expect(requests).toHaveLength(2);
    expect(requests[1]!.requestId).not.toEqual(requests[0]!.requestId);
    expect(requests[1]!.signal.aborted).toBe(false);
  } finally {
    await act(async () => root.unmount());
    create.mockRestore();
  }
});
