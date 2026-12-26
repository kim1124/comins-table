# Infinite Scroll

[Documentation](../README.md) · [English guides](README.md) · [한국어](../ko/15-infinite-scroll.md) · [Playground](http://127.0.0.1:4002/performance/infinite-scroll)

Enable controlled append loading with `infiniteScroll`.

The application’s `fetchNextBatch` function returns `{ rows, total }` and accepts an `AbortSignal`.

<!-- comins-doc-example: infinite-scroll -->
```tsx
import { useCallback, useEffect, useRef, useState } from "react";
import { CominsTable, type CominsTableColumn } from "comins-table";

type PersonRow = { id: string; name: string };
const columns: CominsTableColumn<PersonRow>[] = [{ field: "name", label: "Name" }];

function InfiniteUsersTable({ refreshKey = 0 }: { refreshKey?: number }) {
  const [rows, setRows] = useState<PersonRow[]>([]);
  const [total, setTotal] = useState(0);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState("");
  const pendingRequest = useRef<AbortController | null>(null);

  const loadBatch = useCallback(async (offset: number) => {
    if (pendingRequest.current) return;

    const controller = new AbortController();
    pendingRequest.current = controller;
    setLoadingMore(true);
    setError("");

    try {
      const result = await fetchNextBatch({ offset, limit: 40, signal: controller.signal });
      if (controller.signal.aborted) return;
      setRows((current) => offset === 0 ? result.rows : [...current, ...result.rows]);
      setTotal(result.total);
    } catch (error) {
      if (!controller.signal.aborted) setError(String(error));
    } finally {
      if (pendingRequest.current === controller) {
        pendingRequest.current = null;
        setLoadingMore(false);
      }
    }
  }, []);

  useEffect(() => {
    setRows([]);
    setTotal(0);
    void loadBatch(0);
    return () => {
      pendingRequest.current?.abort();
      pendingRequest.current = null;
    };
  }, [loadBatch, refreshKey]);

  return (
    <>
      {error && <p role="alert">{error}</p>}
      <CominsTable
        key={refreshKey}
        columns={columns}
        data={rows}
        getRowId={(row) => row.id}
        hasMoreRows={rows.length < total}
        infiniteScroll
        infiniteScrollThreshold={140}
        loadingMore={loadingMore}
        onLoadMore={() => { if (rows.length < total) void loadBatch(rows.length); }}
        pagination={{ pageIndex: 0, pageSize: Math.max(rows.length, 40) }}
        virtualized
      />
    </>
  );
}
```

When the body viewport gets close to the bottom, Comins Table calls `onLoadMore`. The application fetches more rows, appends them to `data`, updates `hasMoreRows`, and clears `loadingMore`.

`infiniteScrollThreshold` is measured in pixels from the bottom of the table body viewport.

After calling `onLoadMore`, the Table does not call it again until the Rows change. A new list of the same length, for example after a refresh or search, counts as a change when any Row object differs, so the next scroll near the bottom calls it again. It can be called once more when `data` changes during a request; use `loadingMore` and the guard below to prevent duplicate requests.

Set a synchronous request guard before starting the Promise. This prevents repeated scroll events from racing React state propagation before `loadingMore` is rendered. Change `refreshKey` to remount the Table and reload from offset 0. The effect aborts the active request on refresh or unmount.

Infinite Scroll and Lazy Load have different ownership:

- Controlled Infinite Scroll keeps `rows`, offsets, cancellation, `hasMoreRows`, and `loadingMore` in application state. Comins Table only emits `onLoadMore`.
- Lazy Load lets Comins Table request `{ offset, limit, reason, signal }` through `onLazyLoad`; the application updates controlled `data`, `hasMoreRows`, and loading state.

Network failure and retry policy remain application-owned in both modes.
