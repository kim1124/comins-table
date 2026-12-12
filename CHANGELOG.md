# Comins Table

## Unreleased

### Added

- Add explicit `CominsTableRef.releaseFocus()` for consumers to release focus inside the Table before navigation or removal, preserving native blur callbacks and ordinary selection events. This is not automatic unmount cleanup.

- Opt-in Excel Table UI theme through `theme.className: "comins-table-theme--excel"`, with a Playground preview.
- React 18/19 initial server HTML and hydration support; preserve browser layout effects while avoiding server layout-effect warnings. Initial props must match; Next.js/RSC and streaming integrations remain unvalidated.

### Fixed

- Keep Column and Column Group drags bound to the pointer that started them.
- Keep native copy events within the Table that contains the event target, including nested Tables.
- Preserve focus moved by the application after a Row Detail collapses.
- Apply `setMoveTargetRow` to the current page's visible row indexes and preserve the row order outside that page.
- Preserve custom row identities during row paste and skip changes that would introduce duplicate IDs.
- Keep generated pasted IDs numeric for numeric row keys and support row insertion with index-based keys.
- Shrink a dragged cell range to one cell when the pointer returns to the starting cell.
- Prevent idle viewport growth and unnecessary scrolling when non-virtual table rows render taller than their configured height.
- Reduce retention of previous Tree data and callbacks when collapsed parent rows are replaced in React 18.
- Reduce references that column move handles retain to previous data and callbacks when columns are replaced in React 18.
- Keep Row Detail buttons from retaining previous data arrays and callbacks as rows are replaced in React 18. Preserve the current expansion state and unsaved cell input.
- Release edited rows from the Viewport change list when a smaller cache evicts their blocks. Keep edits for retained rows and preserve the original `onEdit` notification.
- Prevent unchanged filter popover positions and horizontal-only virtual scrolling from queuing redundant React updates. Keep the popover aligned during layout changes and preserve vertical scrolling when virtualization resumes.
- Close the previous cell's tooltip when the pointer or keyboard focus returns to a cell whose tooltip was dismissed with Escape. Allow the first interaction with a replacement cell to show its tooltip even when it reuses the original row and column IDs.
- Release the serialized row and column IDs for an Escape-dismissed tooltip when its former cell element is collected in environments with `WeakRef`. Preserve tooltip reopening when a virtualized cell moves between slots.
- Release replaced `useCominsViewport` options and callbacks. Preserve request results, errors, and cancellations when React temporarily hides the provider so visible rows can load again.
- Use the latest committed selection, sort, sort model, and column layout callbacks for Table ref commands. Release replaced callbacks and exclude deleted rows from selection requests made during data changes.
- Release a retired cross-table drop target during row and group drags. Cancel stale scrolling and focus, and reject transfers when conflict resolution removes or replaces a participating table.
- Recheck whether a cell can be selected or a row can be dragged after a synchronous drag callback disables or removes the target.
- Prevent pointer gestures from reattaching listeners or starting fill animations after a drag callback removes the Table or starts another gesture.
- Restore automatic Row Detail height measurement when React StrictMode reconnects a virtualized detail after scrolling.
- Scope native radio groups in the large virtualized Playground example to its mounted form so their names are released on navigation.
- Cancel Tree drag previews and drops when a consumer callback disconnects or supersedes the active gesture.
- Restore Tree drag handle focus at the committed source row after a rejected click, so keyboard dragging can start on the next input.
- Stop stale cell-range gestures when the starting cell loses selection eligibility, and use reconciled Viewport rows when extending a range.
- Skip cell-range drag registration when focus handlers remove the cell or retire the table.
- Release retired cross-table drag targets when transfer validation removes a table or ends the active gesture.
- Release replaced row data while cross-table rejection feedback is visible, and keep one feedback timer when a renderer triggers another rejection.
- Discard cross-table rejection feedback when its custom renderer synchronously removes either table.
- Release the first Tree Grid row projection after controlled data changes by keeping drag cleanup independent of the mounting render.
- Release retired virtual rows in the Tree Grid Playground by keeping only the displayed drag result in state.
- Prevent a Tree Grid drag from starting when its `onBeforeRowDrag` callback synchronously removes the table or disables dragging.
- Build visible Tree Grid rows in one traversal while validating IDs in collapsed branches.
- Collect Tree Grid leaf rows for aggregates only when a summary is configured.
- Keep the CRUD example table stable while editing its JSON draft.
- Avoid rebuilding the Ref API example table inputs when its controls update selection, sorting, or saved layout.
- Render Tree and row detail controls outside the common Table cell renderer.
- Build virtual row slots directly from the prepared row indexes and groups.
- Reuse Playground row-group callbacks so expanding and collapsing groups keeps the existing group models.
- Materialize only the rendered items for a dense cell virtual list with an empty search query.
- Scope the Playground radio example to its own form so its browser radio-group metadata is released on navigation.
- Use one Worker to inspect and import single-sheet workbooks in the Playground.
- Avoid rerendering the XLSX Playground sample contents when resetting an already empty sheet list.
- Position cell tooltips during the opening commit without a second React render.
- Allocate cell tooltip interaction state on first use.
- Restore focused cell tooltips and clear retired hover tooltips when React reconnects effects.
- Build fixed-height Tree Grid slots for the rendered window and keep keyboard drag navigation across virtual rows.
- Parse Playground CSV imports in a Worker that terminates on completion or navigation. Keep the local file-reader fallback when Workers cannot start.
- Release focused article editors and Column Filter inputs before changing Playground routes.

- Release replaced same-ID rows held by React development render stacks while preserving Header and body callback order.
- Discard native editing history when a Playground documentation search is completed. Undo remains available while editing the current query.
- Inline the Playground favicon so same-document navigation does not re-request the SVG.
- Release CSV and XLSX download URLs and cancel pending cleanup timers when leaving their Playground examples.
- Reuse CSV and XLSX previews while their rows stay the same during file operations.
- Keep a non-virtual viewport at its existing end when the separate horizontal scrollbar appears and reduces the body height.

- Prepare visible Column field paths once per body render and read flat fields directly, preserving nested cell values.

- Publish Cross-Table Drag snapshots only after React commits and clear retired registrations when their Table unmounts.

- Create Viewport request sessions only for remote tables and reduce repeated column pinning, Header, and Summary rendering work.
- Skip Viewport request owner setup until a remote data model is active.

- Skip no-op virtual scroll and Viewport anchor updates that can retain an unmounted React root and its row data.

- Release retired table data when consumers keep a copy of a Table ref or one of its methods.

- Block header input during Column and Header Group moves on React 18, with the same behavior on React 19.

- Reduce repeated Table cell and Playground navigation work while preserving selection, popup focus, and route teardown.

- Remove a redundant internal Table ref wrapper and reduce Playground route rendering work while keeping the public Table ref and route lifecycle.

- Reuse each Header cell's sort lookup and build custom Header data only when a renderer or component array needs it.

- Allocate Header renderer caches only for custom renderers, keep sort indicator DOM stable across sorting changes, and reuse fixed Playground translations across navigation.

- Discard automatic Row height measurements when their layout or content generation expires or automatic height is disabled.

- Release Row Drag resources when an application callback removes the Table, and release previous Viewport rows and callbacks without interrupting valid requests during cache policy changes.
- Keep disabled cells read-only, preserve transferred Group membership and stable IDs, and apply selection and internal clipboard operations in displayed Row order.
- Keep Column Groups inside their owning Table during Drag and preserve valid Group boundaries, Column widths, and literal Column IDs when saving and restoring Layout.
- Bound fixed-height virtual slot construction to the rendered window, handle large Summary and Group transfer operations, and reuse Tree drag indexes until drop. Reduce repeated selection, edit, sort, and filter work.
- Correct Playground loading, input, filter, export, and mobile interactions. Preserve completed memory evidence across unrelated browser runs and validate comparable checkpoints before applying the existing thresholds.

- Keep header input-boundary registration on its DOM owner so retired headers leave no module-wide WeakSet capacity history.

- Cancel queued virtual scroll frames during layout cleanup so SPA exits release retired Table models.

- Suppress retired Viewport settlement updates while preserving completion planning across Suspense reconnection.

- End active Table pointer gestures during layout cleanup so replacement-page layout events cannot queue state for an unmounted Table.

- Reduce React element construction for static Playground API reference text while preserving localized DOM and server markup.

- Avoid scroll-only React updates in non-virtual Tables while preserving loading overlay positions and virtual-mode transitions.

- Cancel pending automatic Row Detail growth when leaving the Playground example, preventing state updates after unmount.

- Release active cell-tooltip ownership during SPA unmount and prevent late callbacks from queuing state for a retired Table, while preserving initial child autoFocus.

- Keep pending `copySelection()` clipboard completion isolated from a retired Table while preserving the copied text and late success or rejection.

- Release cancelled Lazy Load and direct Viewport request completion callbacks when a consumer Promise stays pending after unmount, while preserving controlled data ownership and ignoring late completion or rejection.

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
