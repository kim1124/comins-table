# Core State

[Documentation](../README.md) · [English guides](README.md) · [한국어](../ko/03-core-state.md) · [Props](http://127.0.0.1:4002/api/props) · [Ref API](http://127.0.0.1:4002/api/ref)

The core helpers are framework-independent functions for row, sort, layout, pagination, selection, clipboard, and export work.

<!-- comins-doc-example: core-state -->
```ts
import {
  applyCominsColumnLayout,
  createCominsTableState,
  queryCominsRows,
  serializeCominsColumnLayout,
  setCominsPagination,
  setCominsSortModel,
  setCominsSortState,
} from "comins-table/core";

type Row = { id: string; name: string; age: number };

const state = createCominsTableState<Row>({
  columns: [
    { field: "name", label: "Name", sort: true },
    { field: "age", label: "Age", sort: true },
  ],
  getRowId: (row) => row.id,
  rows: [{ age: 31, id: "a", name: "Alpha" }],
});

const paged = setCominsPagination(state, { pageIndex: 0, pageSize: 25 });
const sorted = setCominsSortState(paged, { columnId: "age", direction: "asc" });
const multiSorted = setCominsSortModel(sorted, [
  { columnId: "name", direction: "asc" },
  { columnId: "age", direction: "desc" },
]);
const layout = serializeCominsColumnLayout(multiSorted);
const restored = applyCominsColumnLayout(multiSorted, layout);
const nextRows = queryCominsRows(restored);
```

`createCominsTableState` creates a normalized state object from rows and columns. `queryCominsRows` reads the current row order after state transitions.

`setCominsPagination` updates page state. `setCominsSortState` replaces sorting with one rule, while `setCominsSortModel` applies an ordered `CominsSortModel` for lexicographic multi-column sorting. Invalid, duplicate, missing, and non-sortable Column rules are normalized away. `serializeCominsColumnLayout` and `applyCominsColumnLayout` are the persistence pair for Column order and the supported Column/Group runtime state: visibility, Column width, and `pinned` placement.

Core helpers do not own React state. They return the next state, and the application decides where to store it.

## React Ref API

The following methods belong to `CominsTableRef`, not the neutral Core state helpers.

For ordinary array-backed Tables, `setSelectedRow`, `setSelectedRows`, and `setMoveTargetRow` use the visible Row index after current sorting and pagination. Viewport selection setters use absolute dataset indexes and skip unloaded Rows; movement is unavailable. `getColumnLayout`, `setColumnLayout`, `getSortState`, `setSortState`, `getSortModel`, `setSortModel`, and `clearSort` read and update the current Header view state. `expand(nodeIds?)` and `fold(nodeIds?)` accept readonly Tree Grid node-id arrays; flat tables ignore them.

`getSelectedRows()` returns loaded selected business data in data order. `getSelectedCells()` returns `{ rowId, columnId, value }` for available selected Cells; ranges use projected display order. `getSelection()` copies the selection IDs and addresses, including Row IDs retained after Viewport cache eviction. Row objects and Cell values remain application-owned references.


`releaseFocus(): boolean` explicitly calls native `blur()` on the active HTMLElement contained by this Table's DOM root. Call it before a consumer-driven route change or conditional removal, while the Table is still mounted. It returns whether focus left that element after blur callbacks, and returns `false` when focus is outside the Table or the root has unmounted. It does not navigate, unmount, or automatically run during cleanup. Native blur callbacks still run and may commit an editor value or redirect focus; the Table does not change the value itself. Content portaled outside the Table root is outside this method's scope.

<!-- comins-doc-example: release-focus -->
```ts
// In the consumer, after transition approval and before removing the Table:
tableRef.current?.releaseFocus();
navigate(nextPath);
```

The application must coordinate cancelled or reentrant transitions. The return value reports focus change, not permission to navigate or a memory measurement. This method preserves ordinary input, focus, and text-selection events until explicitly called.

`releaseFocus` is a required member of `CominsTableRef` since 0.2.4. Add it to code that implements or mocks the type.

A Ref object or method kept after the Table unmounts no longer reaches the Table. Commands do nothing, `copySelection()` resolves to `null`, `fillSelection()` and `releaseFocus()` return `false`, and read methods return an empty result. Save the layout or sort model before unmounting if you need it later. While the Table is mounted, `setSelectedRow`, `setSelectedRows`, `setMoveTargetRow` and `copySelection` taken from `ref.current` earlier use the rows, page, grouping, filtering and columns at the time of the call. `getColumnLayout`, `getSortModel`, `getSortState` and `getSelectedCells` also return the latest values, no matter when they were taken. Reading them in the event or callback that changed the sort or layout returns the changed values before the Table renders again. In a Tree, `getSelectedCells` still returns the range from before the sort in that event; a sort that changes the Row order then clears the selection.

See [Selection](10-selection.md), [Clipboard](09-clipboard.md), and [Tree Grid](17-tree-grid.md) for selection, copy, Fill, and expansion controls.

## 0.2.0 migration

See the [complete migration guide](26-migration-0.2.0.md) for entry-point selection, React and neutral examples, installation boundaries, and the consumer verification checklist.

`comins-table/core` now exposes framework-neutral runtime and types. Column and Group labels are strings; Core state has no theme or renderer metadata. Core cell policies use `cell.disabled`, `cell.copyable`, and `cell.pasteable` directly, alongside `cell.parseClipboard` and `cell.validateFill`.

<!-- comins-doc-example: core-paste -->
```ts
import { createCominsTableState, pasteCominsText } from "comins-table/core";

const state = createCominsTableState({
  rows: [{ id: "a", age: 31 }],
  getRowId: row => row.id,
  columns: [{ field: "age", label: "Age", cell: {
    pasteable: ({ row }) => row.data.age >= 0,
    parseClipboard: ({ text }) => Number(text),
  } }],
});
const edited = pasteCominsText(state, { rowId: "a", columnId: "age" }, "42");
```

For existing React state, import helpers and types from `comins-table` instead of `/core`. This retains JSX labels, `cell.props` guards, renderer callbacks, and themes. React-only exports such as `CominsTableCellConfig`, `CominsTableTheme`, `formatCominsCellValue`, `getCominsCellClassName`, `getCominsCellStyle`, and `setCominsTableTheme` are available only from the root.

`comins-table/clipboard` and `comins-table/selection` retain their React-state contracts. Use the corresponding `/core` helpers with neutral state; do not mix the two state contracts. The package still declares React peer dependencies. Core separation alone does not establish framework support; React Table SSR HTML and hydration are described in [Quick Start](01-quick-start.md). Vue support is outside this contract.
