# Pagination

[Documentation](../README.md) · [English guides](README.md) · [한국어](../ko/05-pagination.md) · [Playground](http://127.0.0.1:4002/performance/pagination)

Pass `pagination` to control page index and page size.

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

The table renders the visible page from the controlled pagination state. External buttons can update the same state and then pass the next `pagination` prop. To load only the needed ranges from a server, use [Viewport Datasource](25-viewport-datasource.md).

The core helper `setCominsPagination` is available when pagination is managed through `createCominsTableState`.
