import { useCominsLayoutEffect } from "./react/layout-effect";
import { useCallback, useInsertionEffect, useMemo, useRef, useState } from "react";
import { runViewportRequest } from "./browser/viewport-requests";
import { resizeCominsViewportCache } from "./core/viewport/data";
import { createCominsViewportData, normalizeCominsViewportInteger, reduceCominsViewportData, type CominsViewportData, type CominsViewportDataEvent, type CominsViewportPatch, type CominsViewportRequest, type CominsViewportRevision } from "./viewport-data";

export type CominsViewportDatasource = {
  revision: CominsViewportRevision;
  maxConcurrentRequests?: number;
  heightCacheSize?: number;
};
export type CominsViewportOptions<T> = {
  rowCount: number;
  queryKey: CominsViewportRevision;
  getRows: (request: CominsViewportRequest) => readonly T[] | Promise<readonly T[]>;
  blockSize?: number;
  cacheSize?: number;
  maxConcurrentRequests?: number;
  heightCacheSize?: number;
  onEdit?: (changes: readonly CominsViewportPatch<T>[]) => void;
};

function createViewportGenerationEffect<T>(
  activeInitial: { current: CominsViewportData<T> | null },
  initial: CominsViewportData<T>,
) {
  return () => {
    activeInitial.current = initial;
    return () => { activeInitial.current = null; };
  };
}

function createViewportOptionsEffect<T>(
  latest: { current: CominsViewportOptions<T> },
  options: CominsViewportOptions<T>,
) {
  return () => { latest.current = options; };
}

/** State lives with the consumer. The Table receives a controlled snapshot and callbacks. */
export function useCominsViewport<T>(options: CominsViewportOptions<T>) {
  return CominsLifetime.useViewportController(options);
}

function useViewportController<T>(options: CominsViewportOptions<T>) {
  const { queryKey, rowCount, maxConcurrentRequests, heightCacheSize } = options;
  const blockSize = normalizeCominsViewportInteger(options.blockSize, 100);
  const cacheSize = normalizeCominsViewportInteger(options.cacheSize, 12);
  const initial = useMemo(() => createCominsViewportData<T>({ revision: queryKey, rowCount, blockSize }), [queryKey, rowCount, blockSize]);
  const [state, setState] = useState({ initial, data: initial });
  const data = resizeCominsViewportCache(state.initial === initial ? state.data : initial, cacheSize);
  if (state.initial !== initial || data !== state.data) {
    // An empty generation has no request or retain event to replace the old snapshot.
    setState({ initial, data });
  }
  const latest = useRef(options);
  const activeInitial = useRef<CominsViewportData<T> | null>(null);
  const mounted = useRef(false);
  // The committed generation owns requests while its layout effects are disconnected.
  // Publish its options before descendant layout work and retire it during deletion.
  useInsertionEffect(CominsLifetime.createViewportGenerationEffect(activeInitial, initial), [initial]);
  useInsertionEffect(CominsLifetime.createViewportOptionsEffect(latest, options));
  useCominsLayoutEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  const dispatch = useCallback((event: CominsViewportDataEvent<T>) => {
    if (activeInitial.current !== initial) return;
    if (!mounted.current && (event.type === "patch" || event.type === "retain")) return;
    setState(previous => {
      if (previous.initial !== initial) return previous;
      const current = previous.data;
      const next = reduceCominsViewportData(current, event);
      return next === current ? previous : { initial, data: next };
    });
  }, [initial]);
  const onViewportRequest = useCallback(async (request: CominsViewportRequest) => {
    if (request.signal.aborted || request.revision !== initial.revision || activeInitial.current !== initial) return;
    return runViewportRequest({ request, getRows: request => latest.current.getRows(request), dispatch });
  }, [initial, dispatch]);
  const onChangeData = useCallback((next: CominsViewportData<T>) => {
    if (activeInitial.current !== initial || next.revision !== initial.revision) return;
    if (next.changes.length) {
      // dispatch ignores edits while hidden, so do not report them either.
      if (!mounted.current) return;
      latest.current.onEdit?.(next.changes);
      dispatch({ type: "patch", changes: next.changes });
    } else {
      dispatch({ type: "retain", range: next.retainRange });
    }
  }, [initial, dispatch]);
  const viewportDatasource = useMemo<CominsViewportDatasource>(() => ({ revision: initial.revision, maxConcurrentRequests, heightCacheSize }), [initial, maxConcurrentRequests, heightCacheSize]);
  return { data, tableProps: { data, onChangeData, onViewportRequest, viewportDatasource, virtualized: true as const } };
}

// Minifiers inline single-use functions into render, so their closures would retain its data.
// Object.freeze keeps these calls opaque. See docs/maintenance/memory-validation-contract.md.
const CominsLifetime = Object.freeze({
  createViewportGenerationEffect,
  createViewportOptionsEffect,
  useViewportController,
});
