# Cell

[Documentation](../README.md) · [English guides](README.md) · [한국어](../ko/08-cell.md) · [Cell](http://127.0.0.1:4002/examples/cell) · [Components](http://127.0.0.1:4002/examples/component)

Starting with 0.2.2, `.render` is the standard UI customization entry point. Legacy properties remain supported throughout 0.x, with removal targeted for 1.0.0. See the [migration rules](27-migration-0.2.2.md).

Cells support formatting, custom rendering, event callbacks, props, and component slots. For the DOM of default text Cells, see [Default Cell markup](04-styling.md#default-cell-markup).

<!-- comins-doc-example: fragment -->
```tsx
const columns: Array<CominsTableColumn<PersonRow>> = [
  {
    field: "name",
    label: "Name",
    cell: {
      format: ({ value }) => String(value).toUpperCase(),
      props: ({ row }) => ({ className: row.selected ? "selected" : "normal" }),
      render: ({ value }) => <strong>{String(value)}</strong>,
    },
  },
];
```

Use `onClickCell` for click payloads and `onContextMenuCell` for context menu workflows.

Clipboard guards are configured through column `props.copyable`, `props.pasteable`, and disabled state callbacks.

## Input commit timing

A built-in `input` edits a local draft while typing. A changed value calls `onChange`/`onValueChange` once on Enter or blur. Enter used to confirm IME composition does not commit the draft or blur the input. After composition ends, the next ordinary Enter or blur commits the changed value once.

## Selection composition

Extending a Cell range does not clear the owning Row selection. Row selection background remains visible on selected Rows while range Cells add their inset range outline, so both states are represented at the same time. Application-owned custom Row backgrounds keep their existing precedence.

## Virtual List row selection

- A plain Item click selects only its owning Row. `Ctrl`/`Cmd` toggles that Row, and `Shift` selects the visible Row range from the previous selection anchor.
- Item `Enter` and `Space` activation follows the same Row selection rules as a click.
- More is actionable before its Row is selected. Activating More first selects the owning Row exclusively and then expands the full virtualized list.
- Search remains single-selection-only and is available only while exactly one Row is selected.
- Item and More interactions are handled inside the component and do not invoke `onClickCell` or `onClickRow`.
