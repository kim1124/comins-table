# Comins Table

Before 1.0, breaking changes bump the minor version (0.Y.0) and other changes bump the patch version. 0.2.4 is an exception: it contains breaking changes listed under Changed. See the [version policy](https://github.com/kim1124/comins-table/blob/main/docs/maintenance/releasing.md) (Korean).

## 0.2.7 - 2026-12-27

### Fixed

- A cell range drag, a column or column-group move, and a column or column-group resize that are still in progress no longer keep the data from the render that started them after the `data` prop is replaced. Previously those rows stayed in memory until the pointer was released or the gesture was canceled.
- A row drag or row-group drag that is still in progress no longer keeps the `data` and `groups` from the render that started it.
- **Row drag during a data change:** if the dragged row is removed from `data`, the drag is canceled immediately and `onAfterDragRow` receives `cancelled` with `stale-target`. `onRowDrag` and `onAfterDragRow` now receive the current row instead of the one from the start of the drag, and callbacks replaced during the drag are used. A drop within the Table that lands before the Table has taken in new `data` is rejected with `stale-target`, with or without row grouping. It is also rejected before the new rows are displayed if the dragged row is gone or another row took the drop position. Previously it could move the row to the wrong place or call `onChangeData` with the previous rows. For Tables without row grouping, a drop on another Table is also rejected until both Tables have displayed their new rows. Previously it could transfer a deleted row or lose rows added by the new `data`.
- **Fill, paste, and `setMoveTargetRow` during a data change:** in a Table without row grouping, a call made after new `data` arrives but before the Table applies it no longer changes rows, and `fillSelection` returns `false`. Previously `onChangeData` received the previous rows and the new `data` could be lost. A paste after the new `data` is applied but before it is displayed now targets the row shown on screen, and changes nothing if that row was deleted.
- **Cell `input` during a data change:** a value committed with Enter or blur after new `data` arrives but before the Table applies it no longer changes rows, so the new `data` is kept. `onChange` and `onValueChange` are still called with the entered value. Previously a Table without row grouping called `onChangeData` with the previous rows.
- **Tree and Viewport during a data change:** a Tree row drop, by pointer or keyboard, that lands before the Table takes in a new tree ends as `cancelled` with `stale-target`. Previously it could call `onChangeData` with the previous tree. A cell edit made while a new tree or Viewport snapshot arrives with the same visible rows is now applied to the new one. Previously it could restore old rows under a folded parent or drop a request that had just started.
- **Copied expansion methods:** `expand`, `fold`, `expandGroups`, and `foldGroups` taken from `ref.current` and called later now use the latest tree, groups, expanded IDs, and callbacks. Previously they sent back the tree or expanded IDs from when they were taken, so newer changes could be lost. Calls are still ignored while the Table is unmounted or hidden by React `Activity`, but methods taken before hiding now work again once the Table is shown.
- **Copied row methods:** `setSelectedRow`, `setSelectedRows`, `setMoveTargetRow`, and `copySelection` taken from `ref.current` and called later now use the latest rows, page, sorting, grouping, filtering, virtualization, and columns. Previously they could select another row, move rows while row grouping or filtering was on, or leave newly added rows out of a copy. Calls are still ignored while the Table is unmounted or hidden by React `Activity`, but methods taken before hiding now work again once the Table is shown.
- **Row-group drag during a change:** a drop reorders the latest `groups` and calls the latest `onChangeGroups`. Previously the drop could bring back a group deleted during the drag. If the dragged group is removed, the drag ends without calling `onChangeGroups`.
- Tables with row grouping draw replaced `data` and `rowGrouping.groups` together from the first frame. Previously moving a group to another table, or replacing both props at once, showed the new groups without their rows for one frame. During that first commit, before the new rows are applied, fill, paste, and row drops within the table do not change rows: `fillSelection` returns `false`, and a drop ends as `rejected` with `stale-target`. A selection made from a cell cleanup in that commit is cleared, so `onChangeSelection` can be called twice.
- Dropping a row group on another Table that rejects it no longer reorders the source `groups` when both Tables have a group with the same ID.
- A Table hidden by React `Activity` during a row or row-group drag no longer shows the drop indicator when it is displayed again. Hiding it during a column resize or while the transfer rejection Tooltip is open no longer leaves that state on screen. Starting another drag during a column resize or row-group drag clears its mark too.
- **Cell selection:** the first Shift+click, or the first click on a control inside a Cell, after dragging a cell range is no longer ignored. Shift+click selects the clicked Cell when the anchor's Row or Column was removed or hidden. Turning `cellSelection` off clears the Cell selection and calls `onChangeSelection` once, even when filters change at the same time. Shift+click in a filtered or grouped Table no longer selects a Row deleted in between. Changing filters and Row values together keeps the Cell selection of a Row that stays visible. A click or context menu on a Row that was just deleted no longer selects it.
- **Infinite Scroll:** `onLoadMore` is called again after a list of the same length replaces the Rows, for example after a refresh or search. Previously loading more stopped until the Row count changed. If `data` changes during a request, `onLoadMore` can be called once more, so keep using `loadingMore`.
- **`ref` reads:** `getSortModel`, `getSortState`, `getColumnLayout`, and `getSelectedCells` return the latest values in the event or callback that changed them, and when the method was taken from `ref.current` earlier. Previously they returned the values of the last render, and changing two Column widths in one event could lose the first. `copySelection` uses the same Row order.
- **Cell and Header `checkbox` and `toggle`:** when `checked` is set and the application does not apply a change, the control returns to `checked` the next time the Table renders `data` with a changed Row object. Previously it stayed changed. Folding, expanding, or moving Tree Rows does not reset it.
- **Loading during a data change:** Lazy Load uses the length of the new `data` as its offset and sends it to the new `onLazyLoad`. Viewport requests that have not started use the latest callback, Retry on a block that is already loading does not send it again, and edits from a closed `useCominsViewport` query, or made while the component is hidden by React `Activity`, are ignored without calling `onEdit`.
- **`ref` methods during a change:** `copySelection` uses the latest `rowProps.disabled`, `setSelectedRow` and `setSelectedRows` no longer select another Row while a Viewport Table takes in a new block, and every method taken from `ref.current` before React `Activity` hides the Table works again once it is shown. Methods taken earlier use the latest render and no longer keep replaced Rows in memory. Copying a Viewport Table passes the correct Row index to `rowProps.disabled` and `copyable` while blocks change, pasting never skips over Rows that are not loaded, and paste and fill pass the displayed index while new Rows are being applied. `fillSelection` called from a layout effect uses the `fillHandle`, `loading`, and `validateFill` of that render, and a fill or paste made before the Table takes in `columns` that remove a displayed Column changes nothing. Removing the `ref` prop while keeping its handle no longer keeps replaced Rows in memory.
- **Row grouping and transfer:** when Rows are added or removed before a Group collapses, another Group no longer takes the focus of a visible Row or of a Table nested in a Row Detail, and a hidden Row passes its focus to its own Group. A Row or Group dropped on another Table before either Table displays rows it just changed is not transferred, and neither is one when either Table has already rendered different Rows or Groups by the time its `resolveConflict` callback returns. A drop uses the Groups and callbacks, including `resolveConflict`, left by the last `onRowDrag` or `canTransfer` call, and checks `canTransfer` once more, so a policy changed by those calls can still refuse it. If that check replaces the Rows or Groups of either Table, the drop ends without calling `resolveConflict` or reporting a duplicate.
- **Edits whose callback changes the Table:** if `setRowGroupId`, `parseClipboard`, `validateFill`, or another callback used by a drop, paste, or fill replaces `data`, changes the Table, or removes it before the edit finishes, the edit is discarded instead of overwriting the newer Rows. `fillSelection` returns `false`, and a drop ends as `rejected` with `stale-target`. The same applies when `setRowGroupId` removes the destination Group, or when `setRowGroupId`, `canTransfer`, or `resolveConflict` changes which Rows belong to a Group.
- **Row and Tree drag:** moving a dragged Row to the Header or empty area of its own Table now calls `onRowDrag` with `valid: false`, and `onAfterDragRow` reports that target instead of the last Row. A Tree Row removed during a keyboard drag no longer takes focus when it returns. Tree drag callbacks replaced without changing the tree are used from that commit. `sourceGroupId` follows the dragged Row when new `data` moves it to another Group, and a Row whose ID is `NaN` is not treated as removed during a drag.
- **Columns, callbacks, and props:** a Column removed during a resize is not reported to `onChangeColumnLayout`. Edits and Column changes made from a Cell's layout cleanup call the callbacks of the new render. If a change callback changes the sort or selection again, the older value is not reported last. Value filter actions kept from an earlier render no longer restore filters the application cleared, and do nothing after the column switches to a condition filter or while the Table is removed or hidden by React `Activity`. Calling a kept `setQuery` while the panel is closed no longer leaves that search text for the next time it opens. A removed `theme` prop is no longer applied, and a Cell `input` value the Table did not accept is replaced with the Row's value.
- For a row whose ID is `NaN`, an automatic-height row or automatic-height row detail stops being measured when it is removed, replaced, collapsed (details), or switched to a fixed height. Previously the old element stayed registered and observed until the table unmounted.
- In React 18 development with `StrictMode`, automatic-height rows are measured from the first render. Previously they were not observed until the Table rendered again.
- Corrected the feature manifest to record initial server HTML and hydration with matching initial data and props in React 18 and 19. React Server Components and Next.js App Router are outside the supported SSR contract. Streaming SSR integrations have not been validated.
- Value-list and condition filters, tree and group sorting, group aggregates, and summary rows read a `field` path segment `__proto__` that is not an own property as empty, as copying does. Previously a text value list showed an `[object Object]` option, `isEmpty` skipped those rows, and sort comparators and summary aggregates received the object prototype or one of its inherited members.

### Performance

- Mounting many rows with automatic height or automatic-height row details registers each element without scanning the elements already registered.
- Value-list filter options, summary rows, and tree and group sorting parse a column's `field` path once instead of for every row or comparison.

### Changed

- `canTransfer` is called once more when a Row or Group is dropped on another Table, so do not count on the number of calls.
- A fill or paste is discarded when an application callback it calls replaces the Rows in `data`. A drop is discarded when such a callback replaces those Rows, removes the destination Group, or changes which Rows belong to a Group. A drop on another Table is also discarded when the callback changes the `groups` of either Table. See Fixed for the results that are reported.
- `onLoadMore` can be called again after the Rows in `data` change, even when the Row count stays the same. A new array with the same Row objects in the same order does not cause another call. Use `loadingMore` together with a synchronous guard to prevent duplicate requests, as shown in the Infinite Scroll guide.

## 0.2.6 - 2026-12-19

### Performance

- Sorting and filtering parse row keys less often. Fill looks up rows once for building and applying its pattern, and pasting text copies the row list only when a row changes.
- Fixed-height virtual lists avoid building a string key for every row. Automatic height updates look up only measured rows.

### Fixed

- Table data is released after replacement or unmounting even when a minifier inlines single-use functions, as Vite 8.4.4 (Rolldown 1.5.1) does. Previously the initially mounted `data` array and its rows could stay in memory. Applications that bundle 0.2.5 with such a minifier are affected; the fix is in the Table, so no bundler setting is needed.
- An expanded row detail with automatic height, an open column filter popover, and a pending `onLazyLoad` request no longer keep the data from the render that started them after the `data` prop is replaced. Previously those rows stayed in memory until the detail or popover closed, the request settled, or the table unmounted, with any bundler.
- Unmounting the table right after a keyboard event on a column filter button, or on a row with automatic height, releases its data immediately. Previously the rows stayed in memory until the next React event on the page, with any bundler.
- Cell editing, paste, and Fill preserve `__proto__` path segments as own data properties instead of changing the returned row’s prototype or dropping the value. Copying a missing own `__proto__` field returns an empty value.

### Changed

- The npm package includes the English and Korean guides. The demo GIFs in the guides load from a pinned repository revision.
- Update the XLSX ZIP dependency `@zip.js/zip.js` from 2.23.0 to 2.27.0. `comins-table/xlsx` uses only its reader, and XLSX import behavior is unchanged.

## 0.2.5 - 2026-12-13

### Fixed

- **npm 12 installation:** `npm install comins-table` failed with `EALLOWREMOTE` because the `xlsx` dependency was a tarball URL. Every dependency now comes from the npm registry, so no `--allow-remote` option is needed.
- XLSX import: workbooks whose number format uses an unescaped dot, such as `dd.mm.yyyy`, are imported instead of failing with `UNSUPPORTED_VALUE`.
- XLSX import: times that round up to midnight keep the correct AM/PM, and the correct year in workbooks with the 1904 date system.
- XLSX import: numeric character references such as `&#x1F600;`, text that contains an escaped entity such as `&amp;lt;`, and empty shared strings are read as stored.

### Changed

- `comins-table/xlsx` reads cell values, shared strings, and date formats with its own code and no longer installs SheetJS (`xlsx`). The public API and error codes are unchanged. If your application imports `xlsx` directly, add it to your own dependencies.
- XLSX import: built-in locale date formats (IDs 27–36, 50–58, 71–81) without a format code now produce date text for every cell. Previously the first cell that used such an ID returned a number.
- XLSX import: a date format that mixes date and number placeholders in one section, splits one number over several placeholders or uses fraction or exponent placeholders in a section of a date format, or selects the Hijri calendar (`B2`) fails with `UNSUPPORTED_VALUE`. Format codes over 255 characters, the spreadsheet limit, also fail. Ordinary number formats are not affected.
- XLSX import: a worksheet whose rows or cells are wrapped in `mc:AlternateContent` fails with `INVALID_WORKBOOK`.

## 0.2.4 - 2026-12-13

### Added

- `CominsTableRef.releaseFocus()` releases focus inside the Table before navigation or removal. Native blur callbacks and selection events still run. Call it explicitly; unmounting does not call it for you.
- Opt-in Excel theme through `theme.className: "comins-table-theme--excel"`.
- Initial server HTML and hydration with React 18/19. Server and client must receive identical initial props. Next.js App Router, React Server Components, and streaming SSR are not validated.

### Changed

- **Row paste and custom IDs:** pasted rows keep the identity rules of `getRowId`. Numeric keys receive an unused number, index-based keys follow the inserted position, and a paste that would create duplicate IDs is skipped. In 0.2.3 such a paste could create duplicate IDs.
- **Plain text cells:** a cell whose column has no `cell` options can render its text directly in the `td` (`comins-table__td--plain-text`) without the inner `comins-table__cell-value` element. Other default text cells keep the inner element, and custom `cell.render` output is unchanged. Update custom CSS or tests that expect it in every cell; see [Styling](https://github.com/kim1124/comins-table/blob/main/docs/user/04-styling.md#default-cell-markup).
- **`setMoveTargetRow`:** in a non-virtual Table, indexes start at the first row of the current page, and rows on other pages keep their order. A virtualized Table still uses positions in all sorted rows. Indexes outside these rows are ignored. 0.2.3 always used positions in all sorted rows and moved a target past the end to the last position.
- **Value list filter:** the built-in panel shows up to 50 matching options per page. Search and Select all still cover every matching option.
- **Column order:** when `columns` changes, a mounted Table remembers the positions of the 128 most recently removed column IDs. 0.2.3 kept them without a limit.
- **TypeScript:** `CominsTableRef` has the new required member `releaseFocus`. Code that implements or mocks the interface must add it.

### Performance

Main-thread CPU time compared with 0.2.3 in production builds (Chromium, React 19, one Mac, 12 paired runs per task). These are scenario totals, not perceived latency or frame rate, and they depend on data, columns, and hardware.

| Task | Change |
| --- | --- |
| Create data, mount, and unmount: 500 rows / 100,000 virtualized rows | about 45% / 65% less |
| Sort, 10,000 / 100,000 rows | about 30% / 50% less |
| Text filter, 10,000 / 100,000 rows | about 25% / 65% less |
| Range fill through `fillSelection` | about 35% less |
| Column drag, Lazy Load, Viewport loading | about 5-12% less |
| Cell edit, paste | slightly less |
| Scrolling 100,000 rows | no clear difference detected |

- Build virtual row and Tree Grid slots only for the rendered window, and traverse visible Tree rows once.
- Render plain cells, headers, and tooltips with fewer elements and fewer React updates. Scrolling a non-virtual Table no longer queues React updates.
- Reduce repeated column pinning, layout, selection, edit, summary, and field-path work.

### Fixed

#### Memory and lifecycle

- Release rows, callbacks, and Table models after unmount when a Lazy Load or Viewport Promise stays pending, or when the application keeps an old Table ref or one of its methods.
- Cancel pending scroll frames, drag listeners, focus requests, feedback timers, and tooltip callbacks when the Table unmounts or an application callback removes it.
- Release replaced rows and callbacks from `useCominsViewport`, Tree Grid, Row Detail, column move handles, header controls, row font handling, and cross-table drag.
- Release edited rows from the Viewport change list when their cached blocks are evicted, without changing the `onEdit` notification.
- Keep loaded Viewport rows when only `cacheSize` changes. A smaller limit removes excess blocks but keeps the ones in use.
- Stop a retired Viewport query from calling the current query's `getRows`.

#### Drag and selection

- Keep Column and Column Group drags bound to the pointer that started them. After Escape, a click from another pointer no longer sorts the column.
- End a column drag cleanly when `onChangeColumnLayout` throws.
- A column resize that ends over its own header, for example past the minimum width, no longer sorts the column.
- End row, group, Tree, cell-range, and Fill gestures when a callback removes the Table, disables the target, or starts another gesture.
- Reject a cross-table transfer when conflict resolution removes or replaces a participating Table.
- Keep Column Groups inside their own Table, and preserve group boundaries, widths, and column IDs when restoring a layout.
- Shrink a dragged cell range to one cell when the pointer returns to the starting cell.
- Keep keyboard dragging across virtual Tree rows and restore handle focus after a rejected click.
- Use the latest callbacks for Table ref commands and exclude deleted rows from selection requests.

#### Clipboard, editing, and focus

- Copy from the innermost Table that contains the event target when Tables are nested.
- Keep focus where the application moved it after a Row Detail collapses.
- Keep disabled cells read-only, and apply copy and selection in the displayed row order.

#### Rows, components, and data

- Keep built-in radio groups independent when several Tables on a page use the same row and column IDs.
- Render rows correctly in a non-virtual Table when a numeric ID and a string ID have the same text, such as `1` and `"1"`.
- Calculate `min` and `max` summaries for very large columns without exceeding the JavaScript argument limit.
- Import ISO dates before 1904 from XLSX workbooks that use the 1904 date system.

#### Layout, filters, and tooltips

- Prevent a non-virtual Table from growing while idle when its rows render taller than the configured height, and keep the scroll end when a horizontal scrollbar appears.
- Discard automatic row heights measured for replaced content, and restore Row Detail measurement under React StrictMode.
- Keep the filter popover aligned during layout changes.
- Treat years 0001-0099 as written in date filters instead of as 1901-1999.
- Close and reopen cell tooltips correctly after Escape, virtual scrolling, and cell replacement.

#### Playground

- Run CSV and single-sheet XLSX imports in one Worker that ends with the example. Release download URLs, timers, editors, and radio groups when leaving a page.
- Reduce rerenders in the Ref API, CRUD, XLSX, Tree Grid, row grouping, and API reference examples.

### Maintenance

- Judge memory tests by retained objects, DOM and listener counts, and bytes per repetition in production builds with the V8 optimizing compiler disabled. The previous 2% heap limit also counted code that V8 generates, so it remains as a recorded signal and no longer decides pass or fail. Earlier failures stay recorded.

### Known issues

- With React 18, a mounted Table can keep references to some earlier rows and callbacks after its data is replaced, because React 18 retains previous props on DOM nodes that stay in place. They are released on unmount, and investigation did not find them accumulating without limit. React 19 released them in the same scenarios.

## 0.2.3 - 2026-11-04

### Fixed

- Release cancelled Viewport request callbacks without waiting for a consumer Promise that ignores AbortSignal, while continuing to ignore late results.

- Keep production Playground XLSX compression inside its existing Worker to avoid nested Worker teardown retention, while preserving workbook contents and the main-thread export path.

- Preserve default grouped column order without running requested-order lock and segment reconciliation when no order is supplied, while keeping explicit reorder behavior unchanged.

- Reuse the normalized column ID projection within each column-order calculation, avoiding two temporary arrays while preserving pinned, locked, and grouped ordering.

- Reapply the Viewport height-cache budget after ResizeObserver measurement batches, retaining the current required blocks without waiting for another scroll or data request.

- Avoid rebuilding the Playground value-filter toolbar when only filter model or popup state changes, while preserving locale updates and controlled inputs.

- Limit row-detail disclosure refs to their DOM registry and row ID so a retired native event Fiber does not retain row data and application callbacks.

- Limit grouped-row disclosure refs to their DOM registry and group ID so a retired event Fiber does not retain grouping callbacks and table rows.

- Keep native value-filter checkbox ref installers limited to the indeterminate flag so the last event Fiber cannot retain retired table rows through filter callbacks.

- Preserve newer horizontal scroll requests and native keyboard scrolling by ignoring synchronization echoes, and align newly mounted headers and summaries with the current body position.

- Release focused search inputs in the Playground-owned custom value-filter panels before sidebar navigation, while preserving the library custom-panel getter contract.

- Limit value-filter search ref callbacks to their ref object so a retired input does not retain its table through filter render closures.

- Release focused built-in filter inputs and their popups before Playground sidebar route unmounts, while preserving custom input blur contracts and cancelled or modified navigation.

- Prevent stale Viewport row-height anchors from overriding a newer scroll before its scroll event is delivered.

- Preserve a newer scroll request when an earlier automatic-height anchor correction commits before its scroll event, while retaining normal browser bottom clamping.

- Pin development and Playground React tooling to 19.3.0 to use upstream Performance Tracks cleanup and avoid large-props diagnostic failures; keep the published React peer support range unchanged.

- Release focused built-in Virtual List search subtrees before Playground sidebar route changes, while preserving cancelled, modified, same-route, and application-owned input blur behavior.
- Reapply the Viewport cache budget when cancelled requests or superseded responses stop protecting old blocks, while preserving visible blocks, active requests, and newer retained edits.
- Use the latest committed Header Menu callbacks and payload for outside/Escape dismissal, and keep native listeners and cleanup closures from retaining replaced menu configuration while open.
- Blur focused filter inputs before outside-pointer dismissal removes their popup, releasing React selection tracking without stealing the clicked destination focus.
- Preserve reconciled React table inputs when controlled columns and imperative layout restoration update in one commit, avoiding stale state overwrites that can leave restored columns missing.
- Keep Playground column-selector Portal listeners on a popover-owned body child and remove that host on close or unmount, avoiding persistent body delegation after use.
- Keep scroll-anchor fallback linear when every row key changes, avoiding synchronous renderer stalls during large data replacement while preserving predecessor and duplicate-key selection.
- Avoid coercing hidden raw cell values to strings when a custom renderer or visible built-in component supplies the content, while preserving explicit formatter callbacks and input/select fallback text.
- Keep default cell heights aligned with the row model without a global CSS reset, preventing intrinsic viewport/filler resize feedback.
- Avoid React state projection for empty selected-cell ranges.

- Stop viewport observations before DOM removal, ignore retired resize deliveries, and avoid state dispatches from column interaction unmount cleanup while resetting interrupted interactions on effect reconnection.

- Avoid Chromium paged-media query cache accumulation for table header/footer groups on scrolling screens while preserving print fragmentation.

- Release replaced initial React table data retained by mount-lifetime measurement and cleanup closures, including disabled cell fill.

## 0.2.2 - 2026-10-13

- Playground: display complete remote-loading responses and CSV/XLSX datasets, start file examples with 1000 rows, and reset article scrolling on page navigation.

- Add framework-neutral Excel Export styles: a default Comins theme, plain mode and header/body/column overrides for fonts, colors, borders, alignment, widths and number formats.
- Replace the XML parser and Export engine while preserving typed Import, literal text and byte-only package boundaries.

- Add `comins-table/xlsx` byte APIs for typed ordinary-row import/export, cached formula results and formatted dates.
- Validate actual inflated ZIP bytes/CRC, visible sheet selection and atomic mapping; add Worker-based Playground with cancellation and full virtualized datasets.

### Value list filtering

- Add framework-neutral value-list filtering, search-scoped selection, other-column facet counts and JSON-compatible controlled models.
- Add React filter trigger/option/panel render and class/style customization with native/custom control bindings.
- Preserve condition filtering, explicit empty selections and selected values missing from refreshed data; provide bilingual guides and Playground examples.

### Rendering customization

### Added

- Standard `render` paths for cell/header content, row details, group labels/content, Tree slots, transfer rejection tooltips, loading and empty content. Legacy APIs retain their 0.x behavior; removal targets 1.0.0.
- Summary `render` after aggregation and formatting, with original `value` and `formattedValue` payloads.
- Informational custom cell tooltips via `cell.tooltip.render`, including hover/focus, Escape and virtualization cleanup. Existing native string tooltips remain compatible.

### Changed

- Playground examples use standard rendering paths. English and Korean 0.2.2 migration guides document precedence, return values and content boundaries.

### Fixed

- The Playground Context Menu opener keeps its menu inside the viewport when the button is near the bottom edge.

## 0.2.1 - 2026-10-04

### Fixed

- Tree slot controls now isolate copy and paste events, preserving control clipboard content and preventing unintended edits to table cells.
- React selection callbacks now report selection cleared by input changes, including Tree collapse and external row replacement. Already empty selections retain their identity to avoid duplicate notifications.

### Added

- Tree/Group Export preparation helpers and opt-in `__rowId`, `__parentId`, `__depth`, `__groupId` management columns for CSV/JSON. Original rows remain unchanged; colliding export headers are rejected. Tree exports include collapsed descendants, and grouped exports follow explicit group order.
- A Tree/Group Export Playground sample with source tables, CSV/JSON previews, and CSV downloads containing the management columns.
- Framework-neutral `importCominsRowsFromCsv` with application-owned row mapping, quoted fields, optional headers, BOM handling, and configurable input limits. Malformed CSV is rejected before row mapping; values remain strings until the application converts them.
- React Tree Grid `treeSlots.leading`, `content`, and `trailing` callbacks with typed node context and `defaultContent`. Slots preserve disclosure and indentation; interactive controls keep their events separate from Table selection and callbacks.

### Changed

- A concise README with explicit Korean and English guides, the public website, and the representative GIF. Detailed state and Ref API contracts live in the language guides.

## 0.2.0 - 2026-10-02

### Changed

- **Migration:** `comins-table/core` now exports neutral state, Column/Group and payload contracts. Labels are strings, cell data guards live directly on `cell`, and React renderer/theme/DOM contracts are excluded. Move React state helpers and React-only types previously imported from `/core` to `comins-table`.
- The root, `/clipboard`, and `/selection` preserve their existing React-state APIs, JSX labels, props guards, callbacks and theme behavior. Use `/core` helpers with neutral state. Package exports and React peer dependencies are unchanged; this is not an SSR or Vue support declaration.
- Local verification now checks a freshly built and packed Core artifact with no React installation and ES2022-only declarations, plus source and runtime dependency graphs.
- Release verification checks the exact publication artifact with the neutral Core consumer and React 18/19 consumers, including strict types, helper execution, client mounting, and browser JS/CSS builds.

### Fixed

- Pending Row Detail focus retries are cancelled when their owning Table unmounts, while disclosure-collapse focus restoration is preserved.
- Fill gestures explicitly release pointer capture on cancellation and cleanup, and stopped pointer animation loops cannot schedule another frame during cleanup.
- Repeated cleanup of an old cross-table transfer registration no longer removes a replacement registered under the same scope and Table ID.
- Playground TSV inputs display multiline samples with full-width styling. Pinned-column boundary and cross-table duplicate-ID policy explanations now describe the existing behavior explicitly.

## 0.1.11 - 2026-09-22

### Added

- Opt-in external plain-text TSV paste through `clipboardPaste`, typed `cell.parseClipboard`, `onClipboardError`, and `parseCominsClipboardText` / `pasteCominsText` Core helpers. Parsing is bounded and batch errors are atomic; native editors keep their clipboard behavior.
- Opt-in `fillHandle` with typed value/pattern repetition, preview, edge scrolling, cancellation, and click/Ref `fillSelection` alternatives. Both editing options require Cell selection and a controlled data callback.
- Optional `cell.validateFill` validates typed destination values before a Fill commits. Returning `false` or throwing rejects the entire operation without changing data; React reports the error through `onClipboardError`.
- A 1,000-Row Playground editing example with automatic height, pinned Columns, numeric conversion and protected Rows/Cells, plus matching English/Korean guides.
- A Clipboard/Fill README animation and refreshed 0.1.11 overview and feature GIFs captured from live demos.

### Changed

- **Migration:** Row Drag is now disabled by default. Set `rowProps={{ draggable: true }}` to retain handle-based movement. `onChangeData` remains optional for local Row reordering; a new `data` array replaces internal Rows, while option-only rerenders preserve local order. Tree and cross-Group/transfer ownership contracts remain unchanged.
- Header Sort uses the same Chevron family and 24px icon-button primitive as Row Group disclosure, retaining sorting, keyboard activation, multi-sort and resize/drag isolation.
- Header and Row Group drag feedback uses accent/danger tokens, neutral source placeholders and a readable light/dark drag preview. Filled ranges, focus, disabled controls and reduced motion follow `DESIGN.md`.

### Fixed

- Completed Playground option toggle styling, including automatic-height content length, width, renderer expansion, Tree policies, Group visibility, and Viewport request options. Pressed states are visible and support native Enter/Space activation.
- Excluded ignored local diagnostic files from Vitest discovery so the normal verification command does not execute Playwright-only diagnostics.
- Removed duplicated perimeter borders at the final Body/Header/Summary Cell and unified Row, Tree and Group drop feedback with the Header target tokens.
- Enabled local Row/Group edge auto-scroll with refreshed virtual drop targets and viewport-clipped bounds. Tree pointer drops preserve the scrolled viewport instead of following a moved anchor Row.
- Connected CRUD reordering to controlled data and replaced position-based IDs and labels in both Virtualization examples with stable Row identities. Clarified the Viewport Datasource Row Drag exclusion.
- Kept the top border stationary when Headers are hidden, and removed Row drag placeholder layout shifts. Local virtual Row drops preserve the viewport position; fixed-height virtual rendering uses the same logical/physical offset convention as variable-height rendering.
- Made Component example labels follow stable Row data, aligned example text/numeric/control values, clarified empty filtered Groups and disabled Rows, and connected Context Create/Delete to actual example data changes.
- Added a two-value TSV sample and explained trailing empty fields without changing intentional empty-cell paste behavior.
- Separated the CRUD Playground's internal Row identity from editable `column4`, so all six displayed fields can be updated while selection and deletion keep targeting the same Row.
- Clamped logical scroll anchors to the final viewport after sorting variable-height Rows, preventing blank space below the last Row.
- Preserved keyboard focus when clearing Header sort and opening the first or closing the last virtual Row Detail.
- Kept incomplete filter drafts independent from applied conditions and repositioned filter popovers after layout changes, above sibling Headers while inheriting Table theme tokens.
- Connected controlled expansion in the 10,000-node Tree Playground and rejected non-numeric Fill values in its numeric editing example.

### Compatibility notes

- `clipboard`, `clipboardPaste` and `fillHandle` remain independent opt-in features. Existing internal paste remains the default. OS paste imports strings unless a Column parser converts them, and intentional empty TSV Cells overwrite editable destinations.
- Fill repeats existing values; automatic series and source clearing on shrink are not included. Viewport edits require contiguous loaded data and do not fetch or persist it.

## 0.1.10 - 2026-09-11

### Added

- Controlled Tree Row drag at every depth through `treeRowDrag`, with opt-in `allowReparent`, immutable `moveCominsTreeNode` subtree moves, drop validation, drag lifecycle callbacks, and pointer/keyboard navigation through virtualized Rows.
- Numeric per-Row and automatic business Row heights through `getRowHeight` and `estimatedRowHeight`, shared mounted-row measurement, variable-height virtualization, and scroll-anchor preservation. Flat, Grouped business, and Tree Rows are supported; expanded Row Details are measured independently.
- Known-count Viewport Datasource loading through `useCominsViewport`, with controlled snapshot/reducer APIs, bounded data and height caches, cancellable range requests, stale-response protection, explicit retry, absolute-index callbacks, and loaded Cell editing. Automatic heights, distant scrolling, and cache eviction/remeasurement are supported; server queries and edit persistence remain application-owned.
- Independent Row/Cell selection through `rowSelectionOnClick={false}`, plus `getSelectedRows()`, `getSelectedCells()`, and `getSelection()` Ref APIs. Reads return available data without requesting unloaded Viewport Rows.
- Opt-in OS keyboard copy through `clipboard` and explicit `copySelection("auto" | "cells" | "rows")`. Automatic copy prioritizes multiple Cells, selected Rows, then a single Cell. Discontiguous selection produces a TSV rectangle with empty unselected positions; internal paste skips those positions.
- Matching English/Korean guides and Playground routes for automatic height and Viewport loading, with public type checks, browser geometry coverage, and focused performance budgets.

### Changed

- Aligned Playground Column labels with data keys. CRUD uses `column1` through `column6` and preserves its `column4` Row ID when editing.
- Expanded the Lazy Load example to 1,000 deterministic Rows in batches of 100, with simulated asynchronous delay and cancellation.
- Equalized initial sibling Header Group widths, enabled movement in the Column Pinning Group example, moved movement restrictions into Row Grouping controls, and aligned Summary label/value spans with visible Columns and pin boundaries.
- Enabled parent changes and automatic height by default in the Tree drag Playground example. Package defaults remain opt-in: `treeRowDrag` is omitted, `allowReparent` is false, automatic height requires `getRowHeight`, `rowSelectionOnClick` is true, and `clipboard` is false.

### Fixed

- Kept populated-table loading overlays visible when reloading after scrolling.
- Restored Tree drag focus after controlled data and virtual-window updates, and Header Menu Escape handling from menu items. Connected Playground Group disclosure state and added Context Menu keyboard navigation and focus recovery.
- Corrected Boolean Cell formatting and kept fixed-height Viewport Renderer content within its chosen height.
- Fixed Cell pointer and Shift-range focus so keyboard copy uses selected values instead of page text, while preserving native interaction with Renderer controls. Keyboard copy refreshes the internal paste buffer for the latest selection.

### Compatibility notes

- Existing fixed-height rendering, Row-click selection, and internal clipboard behavior remain the defaults. OS clipboard import/paste is not included; Ctrl/Cmd+V continues to use the Table's internal buffer.
- Viewport requires a known count, stable globally unique Row IDs, and arbitrary index-range access. It does not combine with Tree, Row Grouping, Row Detail, Row Drag, append loading, pagination, built-in sorting/filtering, or automatic Summary aggregation.
- Tree parent changes remain explicit, active sorting disables manual Tree movement, and cross-table Tree movement and Tree Row copy/paste remain unsupported.

## 0.1.9 - 2026-08-31

- Added the packaged `DESIGN.md`, componentization guidance, a canonical Feature Manifest, full public-export and CSS-token classification, structured feature restrictions, and annotated/typechecked documentation examples.
- Added Ctrl/Cmd discontiguous Cell selection while preserving the active Cell and rectangular range contracts, plus Row Drag lifecycle callbacks for before-start cancellation, semantic target changes, and final moved/cancelled/rejected results.
- Preserved the last known Column order when dynamic Header Group Columns are hidden and restored, kept Row Group content visible during horizontally pinned scrolling, and connected Header Group and Rows Playground drag examples to controlled data and lifecycle feedback.
- Standardized Playground toggle contrast, added deterministic collapse-all-Details coverage, and retained the existing Summary Row visible-column `colSpan` contract and example.
- Added localized event and method reference tables above related Playground examples.
- Clarified the browser compatibility contract versus Chromium-only automated evidence and expanded documentation/package gates so unclassified exports, tokens, examples, restrictions, or missing packaged design guidance fail closed.

## 0.1.8 - 2026-08-28

- Added responsive left/right Column Pinning for leaf Columns and atomic Header Groups, including persisted pin intent, position locking, resize-aware sticky offsets, wider-side inner-block demotion with a 48px center budget, opaque Header/Body/Skeleton/Summary surfaces, and Summary `colSpan` zone splitting while keeping full-width structural Rows non-sticky.
- Added application-created Cross-Table Drag Coordinators for flat and grouped Rows and complete Group bundles, target-owned permission and reject/overwrite conflict callbacks, persistent empty Groups, immutable atomic source/target results, destination focus recovery, duplicate registration fail-closed behavior, and target-only vertical edge auto-scroll.
- Added matching Korean/English Playground routes and public guides for Column Pinning and Cross-Table Row/Group Drag, including model ownership, supported combinations, destructive overwrite semantics, layout persistence, and responsive behavior.
- Added non-blocking pointer-adjacent `Duplicate ID` rejection feedback with a reusable internal Tooltip Surface, restrained target outline, viewport collision handling, accessible live status, renderer/duration/disable controls, CSS theme tokens, and structured `onTransferRejected` notifications.
- Corrected the Column Pinning Playground to guarantee observable horizontal overflow, and capped direct resize of effective pinned Columns and Header Groups at the 48px center budget so the active pinned surface no longer demotes beneath scrolling content.
- Moved the single native horizontal scrollbar to the bottom of the complete Table, after Summary when configured, while preserving Body wheel input, vertical virtualization, synchronized Header/Body/Summary scrolling, and a visible final Row boundary when native scrollbar chrome auto-hides.
- Corrected the bottom scrollbar range to use the Body's actual horizontal viewport width across native scrollbar layouts, so direct rail input reaches the final horizontal content without desynchronizing Header, Body, or Summary.

## 0.1.7 - 2026-08-27

- Added controlled client-side Column Filtering with text, number, UTC calendar-day date, and boolean operators; application-owned Filter/open-popover state; semantic Header controls; filtered sorting, pagination, virtualization, Summary, and Row Grouping projection; explicit Group preservation; Row Drag and remote/Tree exclusions; and matching Korean/English Playground documentation.
- Added controlled client-side single-depth Row Grouping with application-owned ordered Groups and persistent empty Groups, Group CRUD ownership, Group/Row Drag including cross-Group Row moves, full-width custom-renderable Group Rows, typed per-Group Row `className`/`style`, neutral-gray theme tokens, expand/fold Ref methods, per-Group Row sorting, built-in aggregation, fixed/mixed virtualization, leaf-only selection and Clipboard semantics, grouped Row Detail, runtime/type exclusions, and matching Korean/English Playground documentation.
- Corrected the Row Grouping Playground layout so every Table fills its example container without clipping or unused fixed-height space, and demonstrated custom Group content and Group Row styling together.
- Added a fail-closed, value-free npm maintainer identity gate immediately before trusted staged publishing.

## 0.1.6 - 2026-08-14

- Updated automatic Row Detail measurement to apply each accepted Detail delta through the virtual height index in O(log N), preserving coalesced scroll-anchor correction; observer reads now use one atomically committed `{ projection, contentWidth, viewportHeight }` snapshot, including concurrent Suspense and StrictMode coverage.
- Added a capped-height concurrent Row Detail regression with 50,000 Rows, a 1,800,300px logical projection, a 1,500,000px physical cap, and a viewport-only suspended candidate that preserves the committed 749,950px physical anchor.
- Completed deterministic Korean/English Playground localization with explicit pairs for 21 Features, 85 Feature options, 46 Option Guide descriptions, and 4 group titles; canonical `FeatureId`, AST/runtime completeness, duplicate/generic/allowlist gates, Tree Grid copy, and the live `/api/props` route share the same contract.
- Corrected the README and Playground Row Expand auto/fixed-height guidance and directly test the exported option-guide contract. Column Move now derives stable plain label/id fallbacks for rich ReactNode labels, makes active source content inert with ARIA and event barriers, and verifies actual content-target pointer lifecycle and drops.
- Normalized active Column Move source `<th>` labeling through `aria-label`/`aria-labelledby` while preserving side-effect-free plain string/id fallbacks, inertness, event barriers, and pointer cleanup without relying on visually hidden placeholder copy.
- Made unspecified, invalid, and `"auto"` Row Detail heights auto-measured while preserving finite fixed heights; placed full-size disclosure controls before Row drag, replaced Header sort triangles with directional arrows, kept Column Move source labels visible, and documented Column Filter as deferred guidance without a public API.
- Standardized Core and Playground interaction icons on the exact external `@radix-ui/react-icons` version `1.3.2` runtime dependency, with private semantic wrappers, preserved accessibility behavior, and fail-closed provenance, notice, import-inventory, and package-artifact gates.
- Added the Contract v1.4 lean license gate for lockfile metadata, scoped maintainer approvals, repository-only Spoqa asset evidence, and exact npm artifact verification.
- Updated Playwright, React type definitions, and the Vite React plugin while retaining Vite `8.1.5` and Lightning CSS `1.32.0` under the existing exact scoped license approval.
- Updated Undici to `7.29.0`, PostCSS to `8.5.26`, and Nano ID to `3.3.18` to clear the current npm audit findings without changing the distributed runtime boundary.

## 0.1.5 - 2026-07-29

- Added controlled Infinite Scroll, Selection & Clipboard, and live Ref API Playground examples with matching React consumer documentation and browser acceptance.
- Fixed Infinite Scroll refresh state, active pointer-listener cleanup, and post-drag compatibility events while preserving the existing public API and application-owned data flow.
- Removed Lucide from the library, Playground, generated bundles, package dependency tree, and component scaffold while preserving the public sorting and accessibility contracts with module-owned CSS and text glyphs.
- Added package-artifact regression gates and retained the Lucide/Feather notices required for immutable `0.1.0` through `0.1.4` artifacts.
- Regenerated the README product demo for the dependency-free UI and upgraded the Playground's React Router development dependency to the security-fixed `8.3.0` line.

## 0.1.4 - 2026-07-23

- Added opt-in priority-based multi-column sorting for flat and Tree Grid data, including Shift-assisted Header input, sort-model callbacks and Ref methods, accessibility metadata, documentation, and a runnable Playground example.

## 0.1.3 - 2026-07-22

- Added 6-pixel mouse Header reorder activation with source placeholder, ghost, target marker, vertical-intent cancellation, and preserved non-mouse long-press compatibility.
- Connected Virtual List Item and More activation to owning Row selection, preserved More keyboard focus, and suppressed invalid column-layout callback emissions.
- Added a consumer-first README and real-product animated preview covering sorting, column reorder, Virtual List selection, Summary Row, and Tree Grid interaction.
- Expanded focused browser and documentation regression coverage for the shipped interaction and README contracts.

## 0.1.2 - 2026-07-22

- Extended Summary Row with descriptor-based `colSpan`, aggregate output `format`, and row or cell `className` and `style`.
- Added Tree Grid `defaultExpandAll` and array-based `CominsTableRef.expand(nodeIds?)` / `fold(nodeIds?)` controls.
- Added dedicated Summary Row and expanded Tree Grid Playground examples, including component and renderer cells plus exactly 10000 virtualized nodes.

## 0.1.1

- Prepared a privacy-safe metadata release candidate pending npm account email verification.
- Hardened GitHub verification and staged-publishing workflows and added Dependabot update checks.
- No runtime or public API changes.

## 0.1.0

- Initial public release of Comins Table.
