# Lazy Load

[Documentation](../README.md) · [English guides](README.md) · [한국어](../ko/16-lazy-load.md) · [Playground](http://127.0.0.1:4002/performance/lazy-load)

Lazy Load delegates request timing to Comins Table while the application owns rows and remote state.

<!-- comins-doc-example: lazy-load -->
```tsx
import { useCallback, useState } from "react";
import { CominsTable, type CominsLazyLoadRequest } from "comins-table";

const [rows, setRows] = useState<PersonRow[]>([]);
const [total, setTotal] = useState(0);
const [loading, setLoading] = useState(false);
const [loadingMore, setLoadingMore] = useState(false);

const loadRows = useCallback(async ({ offset, limit, reason, signal }: CominsLazyLoadRequest) => {
  reason === "scroll" ? setLoadingMore(true) : setLoading(true);

  try {
    const response = await fetch(`/api/rows?offset=${offset}&limit=${limit}`, { signal });
    const result: { rows: PersonRow[]; total: number } = await response.json();
    setRows((current) => reason === "scroll" ? [...current, ...result.rows] : result.rows);
    setTotal(result.total);
  } finally {
    reason === "scroll" ? setLoadingMore(false) : setLoading(false);
  }
}, []);

<CominsTable
  columns={columns}
  data={rows}
  hasMoreRows={rows.length < total}
  lazyLoad
  lazyLoadBatchSize={30}
  lazyLoadMode="append"
  lazyLoadThreshold={140}
  loading={loading}
  loadingMore={loadingMore}
  onLazyLoad={loadRows}
  pagination={{ pageIndex: 0, pageSize: 90 }}
  skeletonRowCount={5}
  virtualized
/>;
```

`onLazyLoad` receives `offset`, `limit`, `reason`, and `AbortSignal` and returns `void | Promise<void>`. The callback fetches data and updates the controlled `data` array; Comins Table never stores callback results.

The first request uses `reason: "initial"`. Bottom-threshold requests use `reason: "scroll"` and `data.length` as the offset. A refresh control should clear the row array, set loading state, and call the same application loader with offset `0` and `reason: "refresh"`.

`hasMoreRows`, `loading`, and `loadingMore` are controlled. They stop exhausted or duplicate scroll requests and select skeleton, overlay, or bottom-loading presentation. The current `lazyLoadMode` is `"append"`.

Abort the active application fetch when its supplied signal aborts, on refresh, or on unmount. The application must prevent stale responses from replacing newer controlled rows and owns error, retry, and empty-result policy.

On unmount, Comins Table aborts the active request signal and releases its internal completion callback even if the consumer Promise remains pending. Late completion or rejection does not resume that cancelled request. The application remains responsible for cancelling its own work and preventing stale controlled-data updates.

## Playground dataset

The Playground simulates loading 1,000 deterministic Rows in batches of 100 with a 250ms delay, cancellation, refresh, and an end-of-data state. It does not require an external data service. These are example settings; the package default `lazyLoadBatchSize` remains 30. Lazy Load appends to the supplied array; use [Viewport Datasource](25-viewport-datasource.md) for arbitrary range loading with bounded caches.
