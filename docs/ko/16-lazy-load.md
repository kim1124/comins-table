# Lazy Load

[문서 홈](../README.md) · [한글 가이드](README.md) · [English](../user/16-lazy-load.md) · [Playground](http://127.0.0.1:4002/performance/lazy-load)

`lazyLoad`는 request 시점을 Comins Table에 위임하고, application이 Row 배열과 원격 상태를 소유하는 controlled API다.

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

## Props

| Prop | 의미 |
| --- | --- |
| `lazyLoad` | append-mode request trigger를 활성화한다. |
| `lazyLoadBatchSize` | 한 번에 요청할 Row 수다. 기본값은 `30`이다. |
| `lazyLoadMode` | 현재 지원 mode는 `"append"`다. |
| `lazyLoadThreshold` | body viewport 하단에서 몇 px 이내에 들어왔을 때 scroll 요청을 보낼지 지정한다. |
| `onLazyLoad` | `{ offset, limit, reason, signal }`을 받고 application state를 갱신하는 `void | Promise<void>` callback이다. |
| `data` | application이 소유하고 Table이 렌더링하는 controlled Row 배열이다. |
| `hasMoreRows` | `false`이면 추가 scroll 요청을 중단한다. |
| `loading` | Row가 없으면 skeleton, 기존 Row가 있으면 overlay를 표시한다. |
| `loadingMore` | 중복 scroll 요청을 막고 하단 loading Row를 표시한다. |

`reason`은 `"initial"`, `"scroll"`, `"refresh"` 중 하나다. Table의 자동 trigger는 initial과 scroll이며, scroll offset은 현재 `data.length`다. Refresh 버튼은 Row 배열을 먼저 비우고 application loader를 `offset: 0`, `reason: "refresh"`로 직접 호출한다.

Comins Table은 callback 반환값을 저장하지 않는다. Callback이 fetch 결과를 replace/append하고 `total` 기반 `hasMoreRows`, `loading`, `loadingMore`를 갱신해야 한다.

## Abort 및 오류 계약

전달된 `AbortSignal`, refresh, unmount 시 application fetch를 취소한다. 늦게 도착한 응답이 더 최신 controlled Row를 덮어쓰지 않도록 application이 stale request를 차단한다. 오류, retry와 빈 결과 UI도 application이 소유한다.

Unmount 시 Comins Table은 활성 요청의 signal을 취소하고, 소비자 Promise가 미완료 상태여도 내부 완료 callback을 해제한다. 늦은 완료나 거부로 취소된 요청을 재개하지 않는다. Application은 자신의 비동기 작업 취소와 오래된 controlled data 갱신 차단을 계속 담당한다.

## Playground 데이터

Playground는 1,000개 고정 예제 Row를 100개씩 불러오며 250ms 지연, 취소, 재조회, 마지막 데이터 상태를 시뮬레이션합니다. 외부 데이터 서비스 없이 실행할 수 있습니다. 이는 예제 설정이며 패키지의 `lazyLoadBatchSize` 기본값은 30을 유지합니다. Lazy Load는 전달된 배열에 데이터를 누적합니다. 캐시 한도를 두고 임의 구간을 조회하려면 [Viewport Datasource](25-viewport-datasource.md)를 사용합니다.
