# Pagination

[문서 홈](../README.md) · [한글 가이드](README.md) · [English](../user/05-pagination.md) · [Playground](http://127.0.0.1:4002/performance/pagination)

Pagination은 `pagination` prop 또는 `setCominsPagination` core helper로 제어한다.

<!-- comins-doc-example: pagination -->
```tsx
<CominsTable
  columns={[{ field: "name", label: "Name" }]}
  data={Array.from({ length: 25 }, (_value, index) => ({
    id: `row-${index}`,
    name: `Row ${index}`,
  }))}
  getRowId={(row) => row.id}
  pagination={{ pageIndex: 0, pageSize: 10 }}
/>
```

테이블은 controlled pagination state에 따라 현재 페이지를 렌더링한다. 외부 버튼에서 같은 state를 갱신한 뒤 다음 `pagination` prop으로 전달할 수 있다. 서버에서 필요한 구간만 조회하려면 [Viewport Datasource](25-viewport-datasource.md)를 사용한다.
