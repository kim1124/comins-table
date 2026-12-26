# Row

[Documentation](../README.md) · [English guides](README.md) · [한국어](../ko/07-row.md) · [Row](http://127.0.0.1:4002/examples/row) · [Context Menu](http://127.0.0.1:4002/examples/context-menu)

Rows support click, double click, keyboard payloads, context menus, selection, and drag movement.

<!-- comins-doc-example: row-events -->
```tsx
<CominsTable
  columns={[{ field: "name", label: "Name" }]}
  data={data}
  getRowId={(row) => row.id}
  onClickRow={({ row }) => console.log("click", row.id, row.index)}
  onContextMenuRow={({ event, row }) => {
    event.preventDefault();
    openMenu(row.id);
  }}
  onDoubleClickRow={({ row }) => console.log("double", row.id)}
  onKeyDownRow={({ event, row }) => console.log(event.key, row.id)}
  rowProps={{
    className: (row) => (row.role === "Owner" ? "row-owner" : undefined),
    disabled: (row) => row.locked === true,
    draggable: (row) => row.locked !== true,
    style: (row) => (row.active ? { background: "#2f0f5f" } : undefined),
  }}
/>
```

<!-- comins-doc-example: row-availability -->
```tsx
<CominsTable
  columns={columns}
  data={data}
  getRowId={(row) => row.id}
  rowProps={{
    disabled: (row) => row.status === "archived",
    draggable: (row) => row.status !== "locked",
  }}
/>
```

`rowProps.draggable` defaults to `false` as of 0.1.11. Set it to `true` (or return `true` per Row) to show a drag handle and enable movement. Disabled or unsupported Rows have no drag handle. Selection state is emitted through `onChangeSelection`.

## Row Drag lifecycle

`onBeforeRowDrag`, `onRowDrag`, and `onAfterDragRow` expose the handle gesture without taking model ownership away from `onChangeData` or the Cross-Table Coordinator.

- `onBeforeRowDrag(payload)` runs before pointer listeners are registered. Return `false` to cancel the gesture; a cancelled-before-start gesture does not call the later lifecycle callbacks.
- `onRowDrag(payload)` runs only when `CominsRowDragTarget` identity or validity changes. It is not a raw pointer-move stream. Moving from a Row to the Header or empty area of the same Table reports a target with `valid: false`, which `onAfterDragRow` also reports if the drag ends there.
- `onAfterDragRow(payload)` runs once for every started gesture with `CominsRowDragResult` (`moved`, `cancelled`, or `rejected`) and a `CominsRowDragReason` such as `drop`, `unchanged`, `invalid-target`, `duplicate-id`, `escape`, or `blur`.
- Replacing `data` does not stop a drag. If the dragged Row is no longer in `data`, the drag is cancelled immediately with `result: "cancelled"` and `reason: "stale-target"`. A Row that is only hidden by sorting, a collapsed Group, pagination, virtualization, or filtering keeps its drag.

`CominsBeforeRowDragPayload`, `CominsRowDragPayload`, and `CominsAfterDragRowPayload` keep the typed source Row, optional source Group/Table identity, pointer event, and target identity. Returning `false` from the before callback never mutates Rows. Same-Table, cross-Group, and Cross-Table Row gestures use the same lifecycle contract; Cross-Table model updates still belong to the Coordinator.

`onRowDrag` and `onAfterDragRow` always use the callbacks from the latest render, and their `row` is the current Row, not the one from the start of the drag. When the Row was removed, `row` holds its last value. `row.index` is the position across all pages. While a collapsed Group or filtering hides the dragged Row, it keeps the last position the Row was displayed at.

A drop can also end with `result: "rejected"` and `reason: "stale-target"` when it lands while the Table is still applying new `data`. Passing a new array on every render counts as new `data` even if its contents are the same, so keep the array reference stable while the Rows do not change.

Without `getRowId`, a Row's ID is its position in `data`, so the Table cannot tell that a Row in the middle was removed: the drag continues with the Row that took its position. Provide `getRowId` when `data` can change during a drag.

With the default `rowSelectionOnClick={true}`, opening a Row or Cell context menu preserves the current single or multiple Row selection when the target Row is already selected. Opening it on an unselected Row switches to that Row exclusively; Cell context menus apply the same Row policy before updating Cell focus.

The Playground context menu enables View and Create with zero selected Rows, enables every action with one selected Row, and disables only Update when multiple Rows are selected. Delete is enabled whenever at least one Row is selected.

## Playground context menu 0/1/N matrix

| Selected Rows | View | Create | Update | Delete |
| ---: | :---: | :---: | :---: | :---: |
| 0 | Enabled | Enabled | Disabled | Disabled |
| 1 | Enabled | Enabled | Enabled | Enabled |
| N | Enabled | Enabled | Disabled | Enabled |

Selecting a menu item shows its action in the Playground Alert. Create inserts a new Row; Delete removes selected Rows from the example data. View and Update report the selected action.

For ordinary array-backed Tables, `setSelectedRow`, `setSelectedRows`, and `setMoveTargetRow` use the visible row index after sorting and pagination. Viewport selection setters use absolute indexes and skip unloaded Rows; Row movement is unavailable. Set `rowSelectionOnClick={false}` to preserve Row selection during Cell interaction. Read Row data, Cell values, or the ID snapshot with `getSelectedRows`, `getSelectedCells`, or `getSelection`; see [Selection](10-selection.md).

## Move a Row by visible index

<!-- comins-doc-example: move-row -->
```tsx
function MovableTable({ rows }: { rows: PersonRow[] }) {
  const tableRef = useRef<CominsTableRef<PersonRow>>(null);
  const [data, setData] = useState(rows);

  return (
    <>
      <button type="button" onClick={() => tableRef.current?.setMoveTargetRow(2, 0)}>
        Move first row to third
      </button>
      <CominsTable
        ref={tableRef}
        columns={[{ field: "name", label: "Name" }]}
        data={data}
        getRowId={(row) => row.id}
        onChangeData={setData}
      />
    </>
  );
}
```

The live [`/api/ref`](http://127.0.0.1:4002/api/ref) example shows `setMoveTargetRow(2, 0)` clearing active sorting and committing the moved visible Row order through controlled `onChangeData`. In a paginated, non-virtual Table, both indexes start at 0 on the current page, and Rows on other pages keep their order. A virtualized Table uses positions in all sorted Rows. Nothing happens when either index is outside these Rows, or while the Table has received new `data` but has not applied it yet.

When `columnFiltering` is configured, Row Drag and `setMoveTargetRow` are disabled because movement through a potentially partial projection is ambiguous. Group Drag remains a separate Group-model operation in the supported Row Grouping combination.

Tree Row movement uses the separate `treeRowDrag` configuration and Tree lifecycle payload types; see [Tree Grid](17-tree-grid.md).

Dragging a Row or Group near the visible top or bottom edge automatically scrolls the local Table. The drop target is recalculated as Rows enter the viewport, including virtualized Rows. Releasing or cancelling the drag stops scrolling. Use stable data-derived Row IDs. `onChangeData` is optional for local reordering: option-only rerenders preserve the internal order. Connect it when application state must follow the new order; a new `data` array replaces the internal Rows. Viewport Datasource does not support Row Drag.
