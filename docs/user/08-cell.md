# Cell

[Documentation](../README.md) · [English guides](README.md) · [한국어](../ko/08-cell.md) · [Cell](http://127.0.0.1:4002/examples/cell) · [Components](http://127.0.0.1:4002/examples/component)

Starting with 0.2.2, `.render` is the standard UI customization entry point. Legacy properties remain supported throughout 0.x, with removal targeted for 1.0.0. See the [migration rules](27-migration-0.2.2.md).

Cells support formatting, custom rendering, event callbacks, props, and component slots. For the DOM of default text Cells, see [Default Cell markup](04-styling.md#default-cell-markup).

<!-- comins-doc-example: cell-events -->
```tsx
<CominsTable
  cellSelection={false}
  columns={[
    { field: "name", label: "Name" },
    {
      field: "profile.age",
      label: "Age",
      cell: {
        format: ({ value }) => <strong>{String(value)} years</strong>,
        tooltip: ({ row, value }) => `${row.id}: ${String(value)}`,
        props: {
          className: ({ value }) => (Number(value) > 40 ? "cell-age-format" : "cell-role-muted"),
          disabled: ({ row }) => row.data.locked === true,
        },
      },
    },
  ]}
  data={data}
  getRowId={(row) => row.id}
  onClickCell={({ column, row, value }) => console.log(row.index, column.id, value)}
  onContextMenuCell={({ event, row, column }) => {
    event.preventDefault();
    openCellMenu(row.id, column.id);
  }}
  onKeyDownCell={({ event, row, column }) => console.log(event.key, row.id, column.id)}
/>
```

Use `onClickCell` for click payloads and `onContextMenuCell` for context menu workflows.

Clipboard guards are configured through column `props.copyable`, `props.pasteable`, and disabled state callbacks.

## Custom Cell rendering

<!-- comins-doc-example: cell-render -->
```tsx
{
  field: "name",
  label: "Name",
  cell: {
    render: ({ row, column, value }) => (
      <MyCell row={row} column={column} value={value} />
    ),
  },
}
```

## Cell checkbox

<!-- comins-doc-example: cell-checkbox -->
```tsx
{
  field: "enabled",
  label: "Enabled",
  cell: {
    components: [
      {
        type: "checkbox",
        direction: "left",
        props: ({ value }) => ({ checked: Boolean(value) }),
        onCheckedChange: ({ row, checked }) => {
          setData((prev) =>
            prev.map((item) =>
              item.id === row.id ? { ...item, enabled: checked } : item
            )
          );
        },
      },
    ],
  },
}
```

A `checkbox` or `toggle` shows the changed state as soon as it is pressed. When `props.checked` is set, it follows `checked` again the next time the Table renders `data` in which any Row object changed, so a change the application did not apply is undone at that point. Sorting or selecting alone keeps the pressed state. Header `checkbox` and `toggle` components behave the same way. If other `data` can arrive while a save is pending, pass the pending value as `checked`.

## Input commit timing

A built-in `input` edits a local draft while typing. A changed value calls `onChange`/`onValueChange` once on Enter or blur. Enter used to confirm IME composition does not commit the draft or blur the input. After composition ends, the next ordinary Enter or blur commits the changed value once. If new `data` with changed rows has arrived but the Table has not applied it yet, the commit does not change rows and the new `data` is kept. `onChange`/`onValueChange` is still called with the entered value. The input then shows the Row's value again.

## Selection composition

Extending a Cell range does not clear the owning Row selection. Row selection background remains visible on selected Rows while range Cells add their inset range outline, so both states are represented at the same time. Application-owned custom Row backgrounds keep their existing precedence.

## Virtual List configuration

<!-- comins-doc-example: cell-virtual-list -->
```tsx
{
  field: "items",
  label: "Items",
  cell: {
    components: [
      {
        type: "virtual-list",
        items: ({ row }) => row.data.items,
        props: {
          limit: 5,
          itemHeight: 28,
          more: true,
          searchable: true,
        },
        searchFilter: ({ item, itemIndex, value }) =>
          itemIndex === 0 || String(item.label).includes(value),
        onClickItem: ({ item, itemIndex, value }) => {
          console.log(itemIndex, item.value, value);
        },
        onContextMenuItem: ({ event, item }) => {
          event.preventDefault();
          console.log(item.value);
        },
      },
    ],
  },
}
```

## Virtual List row selection

- A plain Item click selects only its owning Row. `Ctrl`/`Cmd` toggles that Row, and `Shift` selects the visible Row range from the previous selection anchor.
- Item `Enter` and `Space` activation follows the same Row selection rules as a click.
- More is actionable before its Row is selected. Activating More first selects the owning Row exclusively and then expands the full virtualized list.
- Search remains single-selection-only and is available only while exactly one Row is selected.
- Item and More interactions are handled inside the component and do not invoke `onClickCell` or `onClickRow`.
