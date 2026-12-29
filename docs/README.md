# Comins Table Documentation

## Version 0.2.7

These guides cover **0.2.7**. The [0.2.0 Core migration](user/26-migration-0.2.0.md) remains the entry-point and state-contract migration reference; see the [changelog](../CHANGELOG.md) for version history.

Version 0.2.7 fixes edits, drops, and `ref` methods that could use previous rows or callbacks while `data` was being replaced, and releases table data held by drags and saved `ref` methods. It adds no new API.

The 0.2.7 guides cover CSV import, structured export, Tree slots, typed external TSV paste, atomic Fill Handle editing, Tree and cross-table drag, automatic heights, bounded Viewport loading, and separate Row/Cell selection.

## User guides

Comins Table documentation is organized by feature and language. Every guide links a runnable local Playground route and the matching guide in the other language.

| Topic | English | 한국어 | Playground |
| --- | --- | --- | --- |
| CSV import and structured export | [Export](user/14-export.md) | [Export](ko/14-export.md) | [Export](http://127.0.0.1:4002/examples/export) |
| Tree slots and Tree Row drag | [Tree Grid](user/17-tree-grid.md) | [Tree Grid](ko/17-tree-grid.md) | [Tree Grid](http://127.0.0.1:4002/examples/tree-grid) |
| External paste and Fill Handle | [Clipboard](user/09-clipboard.md) | [Clipboard](ko/09-clipboard.md) | [Selection and Clipboard](http://127.0.0.1:4002/examples/selection-clipboard), [Fill Handle](http://127.0.0.1:4002/examples/fill-handle) |
| Row Drag defaults and data ownership | [Row](user/07-row.md) | [Row](ko/07-row.md) | [Row](http://127.0.0.1:4002/examples/row) |
| Automatic height and variable virtualization | [Automatic Row Height](user/24-auto-row-height.md) | [Row 자동 높이](ko/24-auto-row-height.md) | [Automatic Row Height](http://127.0.0.1:4002/performance/auto-row-height) |
| Bounded range loading | [Viewport Datasource](user/25-viewport-datasource.md) | [Viewport Datasource](ko/25-viewport-datasource.md) | [Viewport Datasource](http://127.0.0.1:4002/performance/viewport-datasource) |
| Selection getters and copy priority | [Selection](user/10-selection.md), [Clipboard](user/09-clipboard.md) | [Selection](ko/10-selection.md), [Clipboard](ko/09-clipboard.md) | [Selection and Clipboard](http://127.0.0.1:4002/examples/selection-clipboard), [Ref API](http://127.0.0.1:4002/api/ref) |

### Choose a language

- [English feature guides](user/README.md)
- [한글 기능 가이드](ko/README.md)

### Run the Playground

From the repository root:

```bash
npm ci
npm run dev
```

Open [http://127.0.0.1:4002/docs/getting-started](http://127.0.0.1:4002/docs/getting-started).

### Guide categories

| Category | Main topics |
| --- | --- |
| Getting Started | Installation, first Table, Playground |
| Basics | Controlled data, CRUD, Core state, loading and empty states |
| Styling And Layout | Themes, CSS variables, sizing |
| Header | Sorting, movement, Header Groups, Filtering, Pinning |
| Row, Cell And Selection | Row and Cell callbacks, selection, Clipboard, Context Menu, Row Expand |
| Structured Rows | Summary Row, Tree Grid expansion and subtree drag, Row Grouping, Cross-Table Drag |
| Data Loading And Performance | Pagination, fixed/variable-height virtualization, automatic Row heights, Viewport Datasource, Infinite Scroll, Lazy Load |
| API And Utilities | Ref API, Core helpers, export |

## Maintainer documentation

[Design contract](../DESIGN.md) · [Componentization guide](https://github.com/kim1124/comins-table/blob/2ccf3ef52e43a07ca1a8c5ac9434d538da97f87a/docs/design/componentization.md) · [Canonical Feature Manifest](https://github.com/kim1124/comins-table/blob/2ccf3ef52e43a07ca1a8c5ac9434d538da97f87a/docs/feature-manifest.json)

For vulnerability reporting, see the [Security Policy](https://github.com/kim1124/comins-table/blob/2ccf3ef52e43a07ca1a8c5ac9434d538da97f87a/SECURITY.md).

## Release history

For release history, see the [CHANGELOG](../CHANGELOG.md).

Version 0.2.6 fixes cases where table data stayed in memory after replacement or unmounting, reduces repeated work when sorting, filtering, pasting, and filling large row sets, keeps `__proto__` field path segments as row data, and includes these guides in the npm package.

Version 0.2.5 removes the `xlsx` URL dependency, so the package installs with the default settings of npm 12.

Version 0.2.4 adds initial SSR HTML and hydration ([English](user/01-quick-start.md) · [한국어](ko/01-quick-start.md)), an Excel theme ([English](user/04-styling.md) · [한국어](ko/04-styling.md)), and `releaseFocus()` ([English](user/03-core-state.md) · [한국어](ko/03-core-state.md)).

Version 0.2.2 introduced the standard `render` API: [English migration](user/27-migration-0.2.2.md) · [한국어 전환](ko/27-migration-0.2.2.md).

Version 0.2.1 added framework-neutral CSV import, Tree/Group export metadata, and React Tree slots. [English migration](user/26-migration-0.2.0.md) · [한국어 마이그레이션](ko/26-migration-0.2.0.md).
