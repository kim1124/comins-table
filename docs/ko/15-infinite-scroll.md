# Infinite Scroll

[문서 홈](../README.md) · [한글 가이드](README.md) · [English](../user/15-infinite-scroll.md) · [Playground](http://127.0.0.1:4002/performance/infinite-scroll)

Infinite Scroll은 body viewport가 하단 threshold에 가까워졌을 때 다음 row batch를 요청해 append하는 UX다.
Playground 예제는 소비자가 `rows`, 원격 요청, offset, 취소를 직접 소유하는 controlled 흐름을 사용한다.

애플리케이션의 `fetchNextBatch` 함수는 `{ rows, total }`을 반환하고 `AbortSignal`을 받습니다.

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

## Props

| Prop | 의미 |
| --- | --- |
| `infiniteScroll` | controlled 하단 threshold 감지를 활성화한다. |
| `infiniteScrollThreshold` | body viewport 하단에서 몇 px 이내에 들어왔을 때 다음 batch를 요청할지 지정한다. |
| `hasMoreRows` | `false`가 되면 추가 요청을 중단한다. |
| `loadingMore` | 중복 요청을 막고 body 하단 loading row를 표시한다. |
| `onLoadMore` | threshold에 도달했을 때 소비자의 append callback을 호출한다. |

`onLoadMore`를 호출한 뒤에는 Row가 바뀔 때까지 다시 호출하지 않는다. 새로고침이나 검색으로 Row 수가 같은 새 목록이 와도 Row 객체가 하나라도 다르면 다음 하단 스크롤에서 다시 호출한다. 요청 중에 `data`가 바뀌면 한 번 더 호출될 수 있으므로 `loadingMore`와 아래의 동기식 guard로 중복 요청을 막는다.

Promise를 시작하기 전에 동기식 ref guard를 설정해야 React가 `loadingMore`를 반영하기 전 반복 scroll event가 요청을 중복 생성하지 않는다. `refreshKey`를 바꾸면 Table을 다시 마운트하고 offset 0부터 로드한다. 갱신과 unmount 시에는 진행 중인 application 요청을 취소한다.

## Infinite Scroll과 Lazy Load

- Controlled Infinite Scroll은 application이 `rows`, offset, 취소, `hasMoreRows`, `loadingMore`를 소유하고 Table은 `onLoadMore`만 호출한다.
- Lazy Load는 Table이 `onLazyLoad`를 통해 `{ offset, limit, reason, signal }`을 전달하고 application이 controlled `data`, `hasMoreRows`, loading 상태를 갱신한다.

두 방식 모두 네트워크 실패와 retry 정책은 application data layer에서 처리한다.
