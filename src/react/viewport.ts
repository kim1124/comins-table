import { useEffect, useRef, useState, type Dispatch, type SetStateAction } from "react";
import { reduceCominsViewportData, type CominsViewportData, type CominsViewportRange } from "../core/viewport/data";
import { planViewportRequests, type CoreActiveViewportRequest } from "../core/viewport/requests";
import { createViewportRequestExecutor, type CominsViewportRequest } from "../browser/viewport-requests";
import { useCominsLayoutEffect } from "./layout-effect";

type ActiveViewportRequest = CoreActiveViewportRequest & {
  onRequest?: (request: CominsViewportRequest) => void | Promise<void>;
};

type ViewportRequestOwner = {
  connected: boolean;
  refreshPending: boolean;
  session: {
    active: Map<number, ActiveViewportRequest>;
    executor: ReturnType<typeof createViewportRequestExecutor>;
  } | null;
  retryBlocks: Set<number> | null;
};

function createViewportRequestConnectionEffect(
  owner: ViewportRequestOwner,
  setVersion: Dispatch<SetStateAction<number>>,
) {
  return () => {
    owner.connected = true;
    if (owner.refreshPending) {
      owner.refreshPending = false;
      setVersion(value => value + 1);
    }
    return () => { owner.connected = false; };
  };
}

// Abort reasons can retain stack closures while the consumer keeps the signal.
function createViewportRequestExecutorCleanup(owner: ViewportRequestOwner) {
  return () => {
    owner.session?.executor.dispose();
    owner.session?.active.clear();
    owner.session = null;
    owner.retryBlocks = null;
  };
}

function createViewportRequestExecutorEffect(
  owner: ViewportRequestOwner,
  setVersion: Dispatch<SetStateAction<number>>,
) {
  return () => {
    const active = new Map<number, ActiveViewportRequest>();
    const executor = createViewportRequestExecutor({
      onRequest(request) {
        const entry = active.get(request.startIndex);
        if (entry?.request.requestId === request.requestId) {
          const onRequest = entry.onRequest;
          entry.onRequest = undefined;
          return onRequest?.(request);
        }
      },
      onSettled(requestId) {
        const entry = [...active.values()].find(candidate => candidate.request.requestId === requestId);
        if (!entry) return;
        entry.done = true;
        if (owner.connected) setVersion(value => value + 1);
        else owner.refreshPending = true;
      },
    });
    owner.session = { active, executor };
    return CominsLifetime.createViewportRequestExecutorCleanup(owner);
  };
}

let nextRequestId = 0;
const skipViewportWork = () => {};

export function useCominsViewportRequests<T>(input: {
  data?: CominsViewportData<T>;
  range: CominsViewportRange;
  maxConcurrentRequests?: number;
  onRequest?: (request: CominsViewportRequest) => void | Promise<void>;
  onChangeData?: (data: CominsViewportData<T>) => void;
}) {
  const ownerRef = useRef<ViewportRequestOwner | null>(null);
  const { data, onRequest, onChangeData } = input;
  const owner = data === undefined ? null : (ownerRef.current ??= {
    connected: false, refreshPending: false, session: null, retryBlocks: null,
  });
  const [version, setVersion] = useState(0);
  useCominsLayoutEffect(owner ? CominsLifetime.createViewportRequestConnectionEffect(owner, setVersion) : skipViewportWork, [owner]);
  const start = input.range.startIndex, end = input.range.endIndex;
  useEffect(owner ? CominsLifetime.createViewportRequestExecutorEffect(owner, setVersion) : skipViewportWork, [owner, data?.revision, data?.rowCount, data?.blockSize]);
  useEffect(() => {
    const session = owner?.session;
    if (!owner || !data || !onRequest || !session) return;
    const { active, executor } = session;
    // 아직 시작하지 않은 요청은 최신 콜백으로 보낸다.
    for (const entry of active.values()) if (entry.onRequest) entry.onRequest = onRequest;
    const range = { startIndex: start, endIndex: end };
    const retained = reduceCominsViewportData(data, { type: "retain", range });
    if (retained !== data) onChangeData?.(retained);
    const plan = planViewportRequests({ data, range, active: [...active.values()], retryStarts: owner.retryBlocks ? [...owner.retryBlocks] : [], maxConcurrent: input.maxConcurrentRequests });
    for (const [index, entry] of active) {
      const id = entry.request.requestId;
      if (plan.cancelRequestIds.includes(id)) { executor.cancel(id); active.delete(index); }
      else if (plan.releaseRequestIds.includes(id)) { executor.release(id); active.delete(index); }
    }
    for (const index of plan.consumedRetryStarts) owner.retryBlocks?.delete(index);
    for (const nextRange of plan.startRanges) {
      const request = { ...nextRange, revision: data.revision, requestId: `comins-viewport-${++nextRequestId}`, retainRange: range };
      active.set(request.startIndex, { request, done: false, onRequest });
      executor.start(request);
    }
  }, [data, onRequest, onChangeData, start, end, input.maxConcurrentRequests, owner, version]);
  if (!owner || !data) return skipViewportWork;
  return (index: number) => {
    (owner.retryBlocks ??= new Set()).add(Math.floor(index / data.blockSize) * data.blockSize);
    setVersion(value => value + 1);
  };
}

// Minifiers inline single-use functions into render, so their closures would retain its data.
// Object.freeze keeps these calls opaque. See docs/maintenance/memory-validation-contract.md.
const CominsLifetime = Object.freeze({
  createViewportRequestConnectionEffect,
  createViewportRequestExecutorCleanup,
  createViewportRequestExecutorEffect,
});
