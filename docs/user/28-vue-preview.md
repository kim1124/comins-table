# Vue 3 development preview

This guide describes **unreleased work on the `codex-0.3.0-vue3` development branch**, not the published npm `comins-table@0.2.1` API. Published `0.2.1` does not include this Vue preview; installing that registry version does not provide `/vue`. The branch's trusted local tarball is the input for preview consumers; this is not a release announcement.

## Package and installation boundaries

### Start the repository Playground

With this development checkout's dependencies installed, run `npm run dev:vue` and
keep the terminal process running. It opens the regular Playground at
`http://127.0.0.1:4002/vue/docs/getting-started`, not a temporary packed-consumer app.
`npm run dev:react` opens `/docs/getting-started`; the existing `npm run dev` remains
unchanged. If port 4002 is occupied, append `-- --port 4003` and use that port.

The Framework tabs select the actual React or Vue Table runtime while sharing the
documentation host. Switching preserves the current page, query, hash and chosen
language. Use Left/Right or Home/End to move tab focus, then Enter/Space to activate.
The selected tab is visibly highlighted. The Vue incomplete-parity notice and
per-feature `partial` status remain visible: all 28 connected previews are partial,
not completed React-equivalent features. This does not change registry availability
or imply full Vue parity.

The preview uses the same `comins-table` package, not a separate Vue package. Install a trusted locally built `.tgz` with the runtime your application uses:

- Core-only: import `comins-table/core`; no React, React DOM or Vue runtime/types are required.
- React: import `comins-table` (and the React `/clipboard` or `/selection` entries when needed); provide React and React DOM 18 or 19.
- Vue: import `comins-table/vue`; provide Vue `>=3.5.0 <4`, without React, React DOM or React types.
- Both UI adapters use the exact side-effect import `comins-table/styles.css`.

All three framework peers are marked optional at the package boundary. This avoids installing unused frameworks; it does not make the selected UI runtime optional. There are no framework `optionalDependencies`. A Core-only application must not import a UI entry. The Table is client-only, not an SSR or server-rendering contract.

Development-tool caveat: the selected stock TypeScript 7.0.2 and vanilla `vue-tsc` 3.3.13 do not work together in this branch's declaration checks. Repository verification uses a separately pinned private bridge companion through the documented custom-compiler entry. That companion is a development verification tool, not a shipped dependency or a Vue application runtime requirement. Do not infer general stock TypeScript 7/vanilla vue-tsc compatibility from the preview results.

## Supported subset

The experimental development adapter supports client-side Flat tables and explicit Tree/Group inputs within the mode restrictions below. It includes optional virtual scrolling, fixed or measured automatic row heights, field-typed columns, application-owned replacement data, single/multiple sorting, selection, content slots, native wrapper attributes/events, column resize/move/hide/layout restoration and nineteen actual ref methods. The inventory's `minimal-table-preview` milestone is not a React feature-parity or release certification. The existing React shipped inventory remains unchanged.

| Mode | Pagination | Infinite/Lazy append | Leaf Row drag | Group drag | Transfer | Row Detail |
| --- | --- | --- | --- | --- | --- | --- |
| Flat | Yes | Yes | Yes | — | Optional | Yes |
| Flat with Transfer | Yes | No | Yes | — | Yes | Yes |
| Flat with Filter | Yes | No | No | — | No | Yes |
| Group | No | No | Yes | Yes | Yes | Yes |
| Group with Filter | No | No | No | Yes | No | Yes |
| Tree | No | No | Tree configuration | — | No | No |
| Viewport | No | No | No | — | No | No |

The public types exclude append flags, state, callbacks and tuning options in restricted Flat/Group/Tree branches, including explicit `false`. Filtered `rowProps.draggable` is also excluded even when false; omit it in typed configuration. JavaScript validation retains benign false values, including Vue's Boolean absence casting, and rejects enabled append flags, `hasMoreRows`/`loadingMore: true`, or a defined `onLoadMore`/`onLazyLoad` callback in restricted modes. Tuning numbers alone do not enable append; Viewport keeps its accepted threshold/batch-size options. Tree and Viewport reject Detail state and height/expandability configuration even without a renderer. Filtered Group retains Group movement, while `setMoveTargetRow` does not move filtered leaves or Viewport rows.

Flat Transfer accepts nonvirtual pagination on both tables. IDs must remain stable independently of page positions. The coordinator receives one result containing both complete source/target datasets, and target insertion uses the original `row.dataIndex`; it does not transfer a page slice. Virtualized array-backed tables continue to window the full dataset rather than the pagination slice.

Replace the `data`, `columns` or `getRowId` reference to deliver changes. Do not depend on deep mutations being watched, or on automatic proxy-to-raw conversion. Keep stable row IDs: numeric `1` and string `"1"` are distinct. `row.index`/event `index` are visible indexes after sorting; `row.dataIndex` is the original source index. Selected-row getters return copies in original data order; `setSelectedRow(s)` consumes visible indexes. Successive ref commands consume the latest calculated state, while replacement props reconcile application changes, including delayed or rejected data updates.

## Flat column layout

`getColumnLayout()` returns a detached snapshot; `setColumnLayout(layout)` restores Core order, widths and visibility and emits `change-column-layout`. Column definitions accept `hidden` and `lockPosition`. Drag headers horizontally by 6px or use their move handles; touch headers activate after a one-second hold without movement. `showColumnMoveHandle` defaults to `true`. Resize handles use shared minimum/maximum-width constraints. Escape, pointer cancellation, blur, replacement columns and unmount release gesture listeners. `lockPosition` prevents pointer moves; imperative layout restoration retains Core normalization semantics.

`columnGroups` supports two-level headers with Vue labels, standalone row spans, parent block movement/resizing, child movement within its group and child resizing at fixed group width. Group visibility is restored through `layout.groups`. Replacement group declarations reconcile through Core. Columns and groups accept `pinned: 'left' | 'right'`. Group pinning overrides child intent. Shared viewport budgets demote whole blocks without changing the saved layout; direct pinned-block resize preserves 48px of center space. Declared pinned blocks cannot be moved, even while demoted. Header, body and Summary use matching sticky offsets and boundary attributes. Summary colSpan cells split at effective pin boundaries; only the first fragment renders content. A keyboard-focusable horizontal scrollbar sits below Summary and synchronizes Header, body and Summary, including horizontal and Shift-wheel input. Group rows remain full-width while their inner controls stay at the viewport start. In a height-constrained flex container, the body shrinks to keep Summary and the bottom scrollbar inside the Table. This stage does not claim React ghost/placeholder/animation parity.

## Nested field values

Columns accept typed object paths such as `field: 'profile.score'`. The field's
value type is retained by custom sort/filter callbacks, `cell.format`, `render`,
`tooltip`, props resolvers and clipboard parsers. Display, selection, copy/paste
and Fill use the shared Core path semantics: dots traverse objects rather than
selecting a literal property containing dots. Missing or null intermediate objects
produce `undefined`; default display and copy render an empty string. Clipboard
parsers return the actual field value type, while `validateFill.value` remains
`unknown` because it validates an incoming value. Paste and Fill clone changed
object branches and emit new rows through the existing application-owned flow.

Type inference supports at most five path segments, including recursive objects.
Optional/nullable parents and paths present in only some union variants add
`undefined` to the inferred value. Arrays, dates, maps, sets, promises, regular
expressions and functions are terminal values; their indices and methods are not
typed nested paths. Existing top-level fields retain their original value types.
This preview change does not establish full React feature parity.

## Complete SFC example

This complete `.vue` example is extracted into the packed preview consumer and checked against its emitted declarations. `CominsTableProps<Row>`, field-specific column values, native events and the template ref retain their types.

```vue
<script setup lang="ts">
import { computed, h, ref, shallowRef } from 'vue';
import {
  CominsTable, type CominsTableColumn, type CominsTableProps,
  type CominsTableRef, type CominsCellEventPayload, type CominsRowEventPayload,
} from 'comins-table/vue';
import 'comins-table/styles.css';

type Row = { id: string | number; name: string; score: number };
const data = shallowRef<Row[]>([
  { id: 1, name: 'Alpha', score: 3 },
  { id: '1', name: 'Beta', score: 1 },
]);
const columns = shallowRef<CominsTableColumn<Row>[]>([
  { field: 'name', label: 'Name', sort: true },
  { field: 'score', label: 'Score', sort: (left, right) => left - right,
    cell: { format: ({ row, value }) => h('span', `${row.data.name}: ${value.toFixed(1)}`),
      render: () => undefined } },
]);
const props = computed<CominsTableProps<Row>>(() => ({
  data: data.value, columns: columns.value, getRowId: row => row.id,
  virtualized: false, multiSort: true, rowSelectionOnClick: true, clipboard: true, clipboardPaste: true,
  theme: { density: 'compact' }, id: 'preview-table', title: 'Preview results',
}));
const table = ref<CominsTableRef<Row>>();
function restoreLayout() { const layout = table.value?.getColumnLayout(); if (layout) table.value?.setColumnLayout(layout); }
const status = ref('Ready');
const loading = ref(false);
function sortNames() { table.value?.setSortModel([{ columnId: 'name', direction: 'asc' }]); }
function sortScores() { table.value?.setSortState({ columnId: 'score', direction: 'desc' }); }
function clearSort() { table.value?.clearSort(); }
function selectFirst() { table.value?.setSelectedRow(0); }
function selectBoth() { table.value?.setSelectedRows([0, 1]); }
async function copySelection() { try { status.value = await table.value?.copySelection('cells') ?? ''; } catch { status.value = 'Clipboard unavailable'; } }
function inspect() {
  status.value = JSON.stringify({ sort: table.value?.getSortState(),
    sortModel: table.value?.getSortModel(), selection: table.value?.getSelection(),
    selectedCells: table.value?.getSelectedCells(), selectedRows: table.value?.getSelectedRows() });
}
function replaceData() { data.value = data.value.map(row => ({ ...row, score: row.score + 1 })); }
function cellClick(payload: CominsCellEventPayload<Row>) {
  const event: MouseEvent = payload.event;
  status.value = `${event.type}: ${payload.row.data.name}, source=${payload.row.dataIndex}`;
}
function rowClick(payload: CominsRowEventPayload<Row>) { status.value = payload.row.data.name; }
function nativeClick(event: MouseEvent) { if (event.defaultPrevented) status.value = 'Prevented'; }
</script>
<template>
  <button type="button" @click="restoreLayout">Restore layout</button>
  <button type="button" @click="sortNames">Sort names</button>
  <button type="button" @click="sortScores">Sort scores</button>
  <button type="button" @click="clearSort">Clear sort</button>
  <button type="button" @click="selectFirst">Select first visible row</button>
  <button type="button" @click="selectBoth">Select both</button>
  <button type="button" @click="copySelection">Copy selected cells</button>
  <button type="button" @click="inspect">Inspect state</button>
  <button type="button" @click="replaceData">Replace data</button>
  <button type="button" @click="loading = !loading">Toggle loading</button>
  <CominsTable ref="table" v-bind="props" :loading="loading"
    @change-data="data = $event" @clipboard-error="status = $event.message" @click="nativeClick" @click-cell="cellClick" @click-row="rowClick">
    <template #cell="{ row, value, DefaultContent }">
      <span :title="`${row.data.name}: ${String(value)}`"><component :is="DefaultContent" /></span>
    </template>
    <template #header="{ sort, DefaultContent }">
      <component :is="DefaultContent" /><small>{{ sort.direction ?? '' }}</small>
    </template>
    <template #loading="{ DefaultContent }"><component :is="DefaultContent" /> Loading</template>
    <template #empty="{ DefaultContent }"><component :is="DefaultContent" /></template>
  </CominsTable>
  <output>{{ status }}</output>
</template>
```

The four general content slots are optional; each selected slot receives required `defaultContent: VNodeChild` and `DefaultContent: FunctionalComponent` members. A shared cell slot must narrow its `value` (or use `String(value)`), rather than assume every column has one value type. `cell.format` receives the component payload including `row.data`, `column`, `selection` and `value`, not a raw Core row. Tree decoration uses the three additional slots described below.

For cell/header/loading/empty, precedence is configured `render` → named slot → default. A selected render returning `undefined` goes directly to default, without calling the slot. `null`, `false`, empty strings/arrays and empty/comment-only slots intentionally hide content; `0` remains visible. `DefaultContent` renders the base path without re-entering render/slot, with stable helper identity and current payload. Render callbacks return VNodes (for example `h(MyComponent, props)`), not a component-registration shortcut. Custom content stays inside Table-owned wrappers.

In the example, score's `render: () => undefined` deliberately bypasses the cell slot and uses its formatter. A registered `click-cell` listener owns that interaction and prevents a second `click-row` callback for the same click; remove it when row-only notifications are desired. Native `@click` observes the wrapper event separately. Internal inputs/buttons/labels keep their own interactions. Supported native global attributes and explicit DOM listeners are forwarded; destructive `innerHTML`/`textContent` and unknown options are not accepted.

## Deferred features and validation boundary

SSR, Nuxt and React/Vue cross-framework transfer are outside this preview.

The preview connects pagination, Tree/Group, Summary, controlled details, filtering, Fill, drag/transfer, loading, sparse Viewport and Core import/export examples. Full React option, sample/control and mode-combination acceptance remains incomplete. Unsupported props and named slots are excluded from types and rejected at runtime, including after updates; no no-op parity stubs are exposed. Accepted slots are `cell`, `header`, `loading`, `empty`, `tree-leading`, `tree-content` and `tree-trailing`.

The implemented ref surface is exactly `copySelection`, `clearSort`, `getSortModel`, `getSortState`, `setSortModel`, `setSortState`, `getSelectedRows`, `getSelectedCells`, `getSelection`, `setSelectedRow` and `setSelectedRows`, `getColumnLayout`, `setColumnLayout`, `fillSelection`, `setMoveTargetRow`, `expand`, `fold`, `expandGroups` and `foldGroups`. Normal installation and real-browser consumer acceptance are separate from source/unit/build checks. Development evidence does not certify a published release or full framework parity.


## Flat virtualization and official Playground

The development Playground uses the same documentation shell, sidebar, search,
article/API/code/example structure and page paths as React, prefixed with `/vue`.
For example, `/examples/header` corresponds to `/vue/examples/header` and
`/performance/virtualization` to `/vue/performance/virtualization`. Framework
navigation keeps the selected page; the earlier five hash links redirect to the
matching shared route. The documentation host uses React while the Vue Table
subtree uses the native Vue adapter; standalone Vue consumers still need no React.

Shared actions stay in the main toolbars. Vue-specific Reset and Show right tables
actions remain available under localized “Additional example controls” groups;
Context combinations retains its mode selector and Select two Rows action.
In the Header example, Restore layout is enabled before saving and after Reset,
and does nothing without a saved layout. The Pinning example keeps its separate
disabled-before-save behavior. These controls use existing example state and APIs.

Behavioral parity remains incomplete: all 28 feature pages have connected Vue examples with partial acceptance; none remains a pending page. Partial examples do not reproduce every
React sample/control yet. Pending pages display their state without rendering a
React Table as a Vue substitute. Shared route availability is not full acceptance.
Completion requires matching every React sample and control, and verifying each
real Vue state change, event, error path and reset; no pending pages may remain.

Set `virtualized: true` and `body: { height: 360 }` for a bounded body viewport.
The default remains nonvirtual. `rowHeight` defaults to 36 and `bufferSize` to 10.
`getRowHeight: ({ row }) => 'auto'` measures rendered rows, while a positive number
sets that row's height; `estimatedRowHeight` supplies unmeasured automatic heights.
`row.data`, `row.id`, `row.index` and `row.dataIndex` retain the sorting coordinates.
Heights must be finite positive numbers and the buffer must be a nonnegative integer.
The viewport height is pixels; arbitrary body options are rejected.

The Core height tree and scroll scaling keep the physical spacer at most 1,500,000px.
Visible rows plus the buffer are mounted. A retained row key anchors scrolling through
replacement, sorting and measurement; removed keys use the shared neighbor fallback.
Automatic measurements are invalidated by row identity, column reference, viewport
width or font changes, with at most 2,048 cached row measurements. The Flat height
tree remains proportional to the data size. Observers and scheduled frames are
released on unmount. Virtual rows outside the render window unmount: keep durable
editor state in application data. This preview does not add editing or scroll ref APIs.


Cell selection defaults to enabled. Click selects one cell; Ctrl/Cmd toggles discrete cells; Shift extends from the active cell; mouse/pen pointer drag selects a rectangle. Ranges use sorted visible rows and visible columns. `rowSelectionOnClick` remains independent. Native controls retain their events. Tab uses native focus order; Enter/Space selects the focused cell. Arrow navigation is not implemented. `getSelectedCells()` returns copied addresses with raw values, enumerating a range only on request. Input/Select components are described below; Fill is opt-in with `fillHandle`; callbacks keep data application-owned.


Opt in with `clipboard` for native plain-text copy and `clipboardPaste` for native paste. Paste also requires cell selection, a `change-data` listener and a non-loading table. Internal native editors keep their own clipboard events. `copySelection('auto' | 'cells' | 'rows')` returns copied text or null; OS clipboard rejection emits `clipboard-error` and rejects the promise. Native errors emit `clipboard-error`. Auto copy prefers multiple cells, then selected rows, then one cell. Holes, quoted TSV and string formula neutralization follow the shared Core policy. `cell.props.copyable` and `cell.props.pasteable` accept booleans or Vue cell payload callbacks; `cell.parseClipboard` converts text to the field value type. Guards and parsers receive original data indexes and sorted visible row indexes. A thrown parser cancels the entire paste. Clipboard text is bounded by the shared parser (1,000,000 characters / 100,000 cells).


Vue emits `context-menu-cell` and `context-menu-row` with native `MouseEvent`, raw value and typed row/column coordinates. A cell listener owns propagation; without it the row event follows without another selection update. Right-clicking selected rows, discrete cells or a range preserves selection; a target outside it becomes selected. `rowSelectionOnClick` and `cellSelection` remain independent. Native controls and default-prevented events are left alone. With a context listener registered, Shift+F10 or the ContextMenu key requests a menu for the focused cell through a synthetic MouseEvent at its center. The application calls `event.preventDefault()` and renders its own menu. Disabled rows/cells suppress Table context callbacks and the browser context menu. The Vue Playground demonstrates the Context Menu card and copy targets, keyboard navigation, focus restoration, viewport clamping and cleanup, plus focused Tree/Group/disabled-row cases. These focused cases do not certify all mode combinations.


## Row events, movement and sizing

`double-click-cell`/`double-click-row` carry native `MouseEvent` payloads;
`key-down-cell`/`key-down-row` carry native `KeyboardEvent` payloads. A registered
cell listener owns the matching interaction rather than also notifying the row.
Internal controls retain their events; disabled rows/cells suppress Table
callbacks. Indexes describe visible order; `row.dataIndex` identifies source data.
Replacing `rowProps` updates these guards without remounting.

`onBeforeRowDrag` can veto with false or `event.preventDefault()`. `row-drag`
reports target changes; `after-drag-row` reports `moved`, `cancelled` or `rejected`
with a reason. Rejected transfers are not successful moves. Cancellation, Escape,
blur, stale inputs and unmount release gesture resources.
These data-row lifecycle payloads include optional `sourceGroupId` and
`sourceTableId` when available. Group lookup uses the original `row.dataIndex`,
not the visible index; numeric `0`, string `"0"` and `""` remain distinct IDs.
Group handles retain their existing behavior without emitting these data-row
lifecycle callbacks. For cross-table results, `after-drag-row.reason` is
`duplicate-id` only when Core's resolver actually rejects a duplicate conflict.
A mode mismatch or another failure before that check is `invalid-target`, even
if the target happens to contain the same ID.
`setMoveTargetRow(targetIndex, sourceIndex)` uses visible indexes. Flat sorted
moves use displayed order and clear sorting; paginated moves preserve other
pages. Filtered Flat and Viewport Ref moves remain guarded.

The Row Playground has basic, disabled, styling and event cards. Ref API exercises
multi-row selection, multi-sort, layout save/change/restore and movement. Sizing
compares a fixed 300px body with a Table filling a 500px parent; horizontal overflow
stays inside the Table. These focused examples are not full parity acceptance.

## Header movement feedback

Header moves show a source placeholder, drag preview and valid/invalid target
feedback without replacing custom content. Group-depth and pin constraints use
Core policy. Accepted moves animate keyed header/body cells, respect reduced
motion and clean up on cancellation/unmount. Focused sortable headers accept
Enter/Space; native controls retain their keys. Header examples have separate
basic, visibility, layout and multi-sort cards.

## Standard Header and Cell components

`header.components` and `cell.components` accept button, input, checkbox, radio, select, toggle and progress variants. Use `CominsHeaderComponent`, `CominsCellComponent`, `CominsTableComponentOption` and `CominsInputCommitEvent` from `/vue`. Components accept placement `id`, `align` and `direction`, plus a finite native `props` object or payload resolver. Use Vue names such as `class` and `onKeydown`. Arbitrary attributes, destructive HTML properties and unknown variants are rejected. Radio/Select require `options` (an array or payload resolver); labels accept VNodes.

Built-in radio groups remain independent across tables, cells, headers and duplicated default content. Generated native group names are internal identifiers and may be reused after the previous inputs are removed or renamed; do not use them as persistent row identifiers. Values and callbacks remain application-owned.

Native props are specific to each control. Input supports browser constraints such
as `required`, `min`, `max`, `step` and `pattern`; Button/Menu, Select,
Checkbox/Toggle, Radio, Progress and Virtual List retain their own finite props.
The 23 declared Vue native listeners are delivered once per event to their actual
recipient with its native `currentTarget`. Dynamic `aria-*`, `data-*` and listener
replacement/removal are supported. Internal value/draft/checked/type/role and ARIA
state retain control ownership. DOM overwrite properties, `key`, `ref` and Vue
lifecycle hooks remain rejected. This is not an unrestricted HTML attribute or
all-events React parity contract.

Cell Input/Select appear only on the single selected row. Header controls remain visible. Input keeps a local draft and commits on Enter or blur, once per changed value; composing Enter does not commit. `onValueChange` receives a string value; `onChange` also receives a native FocusEvent or KeyboardEvent. Checkbox/Toggle use `onCheckedChange`; Radio/Select use `onValueChange`; Button uses `onClick` with MouseEvent. Callbacks carry the current row/column payload. The application replaces its data; these callbacks do not mutate rows. External value replacement reconciles the control. Interactive controls isolate Table selection/sort gestures.

Configured render/slots retain precedence; `DefaultContent` includes built-ins, while an explicit null renderer hides them. The Component Playground matches React's twelve card IDs/titles/order and runs the seven standard variants plus custom Vue rendering. Header Menu and all three Virtual List cards are connected. Complete React parity remains unverified.


## Header Menu

A Header component with `type: 'menu'` accepts `items` as an array or current Header payload resolver. `CominsTableMenuItem` supports selectable `{ label, value, disabled? }` entries, `{ type: 'label', label }` and `{ type: 'divider' }`; labels accept VNodes and selectable values retain string/number/boolean types. Menu is rejected in Cell components at both type and runtime boundaries.

`onBeforeChange({ ...payload, event, open })` returning false cancels opening or closing. `onOpenChange` runs after an accepted transition. `onSelect` receives a native MouseEvent, the item and its primitive value; like React, selection still notifies if the close transition is vetoed. Native trigger callbacks use Vue names and may prevent the trigger action. Setting the trigger disabled externally closes an open menu and emits `onOpenChange` without a native event, bypassing the veto so an inactive trigger cannot retain a popup. Column removal/unmount destroys the menu without firing state-change callbacks.

Trigger click/Enter/Space and ArrowUp/Down open the menu. Arrow keys, Home/End skip disabled items; Escape and selection restore trigger focus. Outside pointer closes it. The popup follows its trigger on resize/scroll, stays within the viewport and cleans up document/window listeners when closed or unmounted. These interactions do not sort/move the Header or select cells. Full React parity remains unverified.


## Tree decoration and movement

Vue Tree still uses empty Flat `data`, `tree: { nodes, defaultExpandAll?, rowDrag? }`
and the application-owned `change-tree-data` event. It does not accept a second
`treeSlots` prop or React's boolean Tree/data overload.

`tree-leading`, `tree-content` and `tree-trailing` receive
`CominsTreeSlotPayload<Row>`: `item`, `rowId`, `path`, `depth`, `hasChildren`,
`expanded`, plus `defaultContent` and `DefaultContent`. Disclosure and indentation
remain Table-owned. The cell renderer/slot/default resolves first; Tree decoration
then receives that result as its default content. A cell renderer does not disable
the Tree content slot. The default helper can be reused without mounting the same
VNode twice. Controls inside decoration retain native selection/clipboard events;
plain text retains Table interactions.

A selected Tree slot with empty output hides that decoration area. Vue normalizes
a raw slot return of `undefined` to empty content: it is not the renderer callback's
`undefined` fallback contract. Renderer precedence remains unchanged.

`tree.rowDrag` enables the move handle without a separate `rowProps.draggable:
true`. Explicit false/disabled rows, sorting or a missing `change-tree-data`
listener prevent movement. Space starts a keyboard move; Up/Down choose before/
after, Right chooses inside and Left outdents when `allowReparent` permits it.
Enter commits; Escape cancels. `canDrop` is checked again before committing.
Drag callbacks carry native PointerEvent/KeyboardEvent (or null at cleanup), with
neutral destination metadata under `target.tree`. Stale inputs and unmount cancel
the gesture. Actual virtual scrolling/focus and complete Playground acceptance
are separate from the type and unit checks.

Tree Summary aggregates all leaf items, including collapsed descendants, rather
than visible branch rows. Expand/fold target branches only; an empty/unknown/leaf
target or an already matching effective state is a no-op. Targeted expansion
requires expanded ancestors unless those ancestors are requested together. Real
internal expansion changes cancel an active move; no-op commands preserve it.

The first declared Tree column is position-locked; other eligible columns remain
movable. A changed visible Tree row sequence clears incompatible selection, as in
React. Re-expanding does not restore cleared selection. Select the row again to
activate its selection-dependent controls.

## Fill feedback and cancellation

An active Fill gesture displays its current target preview and supports edge
scrolling. Escape, stale inputs, disabling Fill or cell selection, and unmount
cancel without committing. The direction menu disables ineligible actions,
focuses an eligible action, and returns focus to its trigger on Escape. Outside
interaction, scrolling and blur dismiss it. The popup stays owned by the same
Table root so virtual-cell clipping does not displace its hit target or theme.
Application data is replaced only after a successful atomic Fill.

## Batch-connected data features

New filter drafts start with text `contains`, number/date `equals`, or Boolean
`equals` with true. Non-`between` rules omit `valueTo`; the application still owns
the model through `columnFiltering.onChangeModel` and must apply emitted replacements.

`columnFiltering.openColumnId` independently controls the single open Filter popup.
Omitting it or passing `undefined` keeps Table-owned visibility; `null` means
controlled closed, and a column ID selects the controlled popup. The latest
`columnFiltering.onChangeOpenColumnId(idOrNull)` receives user requests. In controlled mode, the
popup waits for the parent to apply that value; parent-driven open/switch/close
does not notify the callback. Returning to `undefined` continues from the last
effective ID, including `null`, without reviving an earlier uncontrolled popup.

Hiding/removing the column or disabling its filter removes the actual popup
without rewriting or notifying its controlled ID. Restoring an eligible column
can reopen it under that unchanged ID. Replacing the relevant model rule or
filter kind resets the open draft. Apply/Clear still request an application-owned
model replacement and then request closing; editing a draft alone does not apply
it. Cancel/Escape request closing, with focus returning to the owning trigger;
outside pointer input excludes that trigger and its popup.

The popup uses a body Teleport and locally inherits its Table's `--comins-*`
tokens, font, direction and density. It follows the measured trigger during
scrolling, resizing and frame-based layout changes, clamps to the viewport and
opens above when needed. Closing or removing its owner releases its listeners and
animation frame, including pending placement work after unmount.

`pagination` is controlled `{ pageIndex, pageSize }`; Core filters/sorts source coordinates before projecting the clamped nonvirtual page. With `virtualized: true`, the complete projected row set is windowed without that page slice, matching React. The virtual window is not a client-side page. `column.filter` uses Core text/number/date/boolean rules; `columnFiltering: { model, onChangeModel }` owns the applied filter model. Summary uses `summary: { columns, label }`, built-in count/sum/avg/min/max, custom aggregators/formatters and spans/styles. Row and cell props include disabled guards and Vue class/style; tooltip accepts text or a Vue renderer.

`cell.props` accepts a props object or a field-typed cell-payload resolver returning
one. Within it, `class` accepts a string or payload callback returning a string or
`undefined`; `style` accepts a Vue style object or payload callback returning that
object or `undefined`. Current field values and visible/source coordinates survive
sorting, data replacement and callback replacement. Returning `undefined` removes
the configured class/style. `colSpan` remains a positive integer.

`disabled`, `copyable` and `pasteable` accept booleans or payload callbacks.
Rendering, selection events, clipboard and Fill share props resolution and runtime
validation, including dynamic results. Row disabled state takes precedence over a
Cell's `disabled: false`. Fill preserves Core's policy of skipping denied targets;
a denied copy source does not produce a Fill pattern. Clipboard guard evaluation
does not evaluate class/style callbacks. Resolvers and nested callbacks must be
pure and synchronous: rendering may evaluate them repeatedly, with no exactly-once
invocation guarantee. DOM overwrite keys and arbitrary Cell event props are rejected.

`header.props` accepts a static finite native props object on the actual `th`,
including Vue `class`, style objects, `aria-*`, `data-*` and declared DOM listeners.
Replacement removes omitted decorations/listeners. The Table retains spans, scope,
tab index, sort ARIA, internal data attributes, width constraints and effective
pinned geometry. Consumer click/keydown handlers run before sorting and may cancel
it with `preventDefault()`. Click callbacks receive `MouseEvent`, including pointer
click subtypes. Active placeholders do not invoke consumer callbacks; pointerdown
remains owned by the Table. A derived click after resize/move may notify the
consumer but does not sort. Destructive DOM properties and lifecycle hooks are rejected.

`expandedRowIds`, `renderRowDetail`, `isRowExpandable` and `rowDetailHeight` control detail rows; `change-expanded-row-ids` requests state replacement. A finite positive pixel height is fixed. Omitted values, invalid numeric values, and callbacks returning `auto` use automatic measurement without an inline fixed height. Before a matching-layout measurement, `estimatedRowDetailHeight` supplies a finite positive estimate; otherwise the global `rowHeight` (default 36) is used, independently of a per-row `getRowHeight` result. Closed or inactive Details do not evaluate the height callback. Virtual details contribute their height to the owner slot through the existing shared observer and anchor correction.

Each disclosure has a stable Table-scoped ID. While open, its `aria-controls`
points to the Detail's `role="region"`; the region's `aria-labelledby` points
back to the disclosure. The existing accessible name `Toggle row detail` is
retained. Numeric and string owner IDs stay distinct, including across separate
Vue applications. Closing a focused Detail restores its surviving disclosure;
paged-out or deleted owners leave no mounted region relationship. Unmount
cancels pending focus restoration and measurements. Tree and sparse Viewport
modes do not accept Detail options, including `estimatedRowDetailHeight`.

`rowProps.draggable`, `onBeforeRowDrag` and `setMoveTargetRow` connect row moves; cancellation and unmount release pointer listeners. `fillHandle` and `fillSelection('down'|'right')` reuse atomic Core Fill and typed `validateFill`, guards and clipboard errors.

Vue Tree input is explicitly `tree: { nodes, defaultExpandAll?, rowDrag? }` plus empty Flat `data`; `change-tree-data` replaces application-owned nodes. It does not use React's boolean tree/data overload. Core retains subtree movement, disclosure and typed IDs. `rowGrouping` uses explicit groups, IDs, aggregations, controlled expansion/group order, membership setters and Vue group rendering. `expand/fold` and `expandGroups/foldGroups` expose the corresponding imperative operations.

`persistHeaderWhenEmpty` defaults to true. Set it to false to hide an empty,
non-loading Header without hiding the loading Header. `skeletonRowCount` accepts
a finite number, rounded down and clamped to at least one. When omitted it uses
the current page size, clamped to one through five, not a constant five. Controlled
`pagination.pageSize` participates in that default. Loading with retained rows
does not replace them with skeleton rows.

`infiniteScroll/onLoadMore` requests application appends using controlled `loadingMore` and `hasMoreRows` (false by default). The default bottom threshold is 160px. `lazyLoad/onLazyLoad` receives offset/limit/reason/AbortSignal, coalesces pending requests and offers Retry after failure. Lazy's initial request starts at offset zero; `lazyLoadBatchSize` defaults to 30. Its scroll threshold uses `lazyLoadThreshold`, falling back to `infiniteScrollThreshold`. Callbacks must honor cancellation before appending late results.

Vue's `lazyLoad/onLazyLoad` corresponds to append-only loading requests; there is
no Vue `lazyLoadMode` prop or replace loading mode. This does not prevent the
application from replacing its owned data array for initial loading or refresh.

`useCominsViewport(() => options)` owns the consumer's sparse snapshot. Options include queryKey, rowCount, getRows, getRowId, block/cache sizes and onEdit. Bind `viewport.tableProps.value` to the Table. Vue's `viewportDatasource` carries the sparse snapshot, loaded absolute indexes and request/change callbacks; it is not React's snapshot-as-data overload. The shared scheduler/executor handles cancellation, stale revisions, errors/retry and cache retention. Sparse placeholders are limited to the visible window; unsupported Tree/Group/filter/page/detail/transfer combinations fail explicitly.

`createCominsTableTransferCoordinator({ onTransfer, onTransferRejected? })` and `tableTransfer: { coordinator, scope, tableId, canTransfer?, resolveConflict? }` connect Vue-to-Vue row/group transfer. The application applies both result snapshots. Vue does not accept React coordinators. Import/export demonstrations call `comins-table/core` CSV/JSON and structured metadata helpers; file selection/download stays in the application.

The Export Playground has separate helper, CSV file and structured Tree/Group
cards. Its CSV file policy is application-specific: at most 1,000,000 bytes before
reading, fatal UTF-8 decoding, exact `id,name,score` headers, nonempty IDs and
names, unique IDs, and finite numeric scores. A failed read or validation preserves the
previous rows. Downloads neutralize formula-leading strings; reimport keeps the
added apostrophe as data. Files stay in the browser rather than being uploaded.
Structured exports include collapsed descendants and explicit group order.
These sample policies do not narrow the generic Core importer contract.

`rowGrouping.getGroupRowProps` returns only Vue `class` and `style`, or
`undefined`. It shares `aggregateValues`, `expanded`, `group`, `groupId`,
`groupIndex`, `isEmpty` and `rowCount` with `renderGroupContent`. Without a custom
content function, the group displays its label, count and non-null aggregates.
With that function selected, its output replaces the default content, including
when empty; numeric zero remains visible. Disclosure remains Table-owned.

Use `CominsTableProps<Row, Group>` to retain a concrete Group model. For example,
with `type Group = { id: string; label: string }`, a grouping configuration typed
as `NonNullable<CominsTableProps<Row, Group>['rowGrouping']>` infers `group.label`
in its label/content/style callbacks and `Group[]` in `onChangeGroups`. Use
`createCominsTableTransferCoordinator<Row, Group>` for the same model in transfer
intents, result groups, conflicts, feedback and nested rejection payloads.
SFC bindings can infer Group from typed groups/configuration, including inline
grouping objects; render functions can use `h(CominsTable<Row, Group>, props)`.
Existing cell/header/tree slot contracts retain Row typing; no Group slot is added.

The second generic defaults to `unknown`, so existing `<Row>` declarations remain
available. Group callbacks now check their parameter types strictly: code that
previously supplied a narrower Group callback where `unknown` was expected must
declare `<Row, Group>` or narrow the unknown value itself. Declaring Group also
rejects missing Group fields, Row/Group substitutions and mismatched coordinators.

Dragging a data row onto a Group header, including an empty Group, uses
`setRowGroupId` and emits replacement data. The application applies that data;
the explicit Group list is preserved.

`tableTransfer.rejectionFeedback` is read from the target Table. False disables
its visual duplicate-ID feedback without changing transfer rejection. Otherwise,
the default duration is 1,800ms; finite values are clamped to 500–10,000ms and
non-finite values use the default. `renderTooltip` receives the neutral Core
duplicate rejection, including the typed row/group conflict, and returns Vue
content. Null or undefined uses the default tooltip. A new feedback replaces the
previous timer/target marker; source unmount clears them.

`onTransferRejected` retains `reason: 'rejected'`, `sourceTableId` and
`targetTableId`, and adds operation `kind: 'row' | 'group'`. A duplicate rejection
also carries optional `rejection`: the same frozen Core rejection object passed
to the feedback renderer, with `reason: 'duplicate-id'`, typed source/target
conflict entries and original row data indexes. Group object values use the
declared `Group` model, defaulting to `unknown` when omitted. Its `kind` is correlated with the
callback's operation kind. A Group operation can still contain
`rejection.conflict.kind: 'row'` when a member row conflicts; this describes the
conflict rather than the operation. A general Core null result retains the
legacy callback without fabricating duplicate details. `canTransfer` veto and
cancellation do not call it. Target conflict resolution still falls back to the
source policy when the target returns `undefined`.

Virtual List items accept label/value/disabled plus data/searchText. Selection activates its bounded window and optional search; More requests exclusive row selection. Search and deselection reset scroll/query; callbacks retain source item indexes and typed values. Lists release viewport observation on unmount.
