# Comins Table

<a href="https://comins-website.vercel.app/ko/"><img src="https://raw.githubusercontent.com/kim1124/comins-table/main/example/public/comins-symbol.svg" width="64" height="64" alt="Comins brand website" /></a>

A React data table backed by the framework-neutral TypeScript `comins-table/core`. Build data-heavy screens with application-owned data, virtualized rows, Tree Grid, grouping, and customizable cells.

[![npm version](https://img.shields.io/npm/v/comins-table)](https://www.npmjs.com/package/comins-table)
[![TypeScript declarations](https://img.shields.io/npm/types/comins-table)](https://www.npmjs.com/package/comins-table)
[![Verify](https://github.com/kim1124/comins-table/actions/workflows/verify.yml/badge.svg?branch=main)](https://github.com/kim1124/comins-table/actions/workflows/verify.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)

[한국어 가이드](https://github.com/kim1124/comins-table/blob/main/docs/ko/README.md)
· [English Guide](https://github.com/kim1124/comins-table/blob/main/docs/user/README.md)
· [Comins Brand](https://comins-website.vercel.app/ko/)
· [Changelog](https://github.com/kim1124/comins-table/blob/main/CHANGELOG.md)

0.2.7 fixes edits, drops, and `ref` methods that could use previous rows or callbacks while `data` was being replaced, and releases table data held by drags and saved `ref` methods. It adds no new API. See the [changelog](https://github.com/kim1124/comins-table/blob/main/CHANGELOG.md).

0.2.6 releases table data after replacement or unmounting in cases where 0.2.5 kept it in memory, including applications bundled with a minifier that inlines single-use functions, such as the one in Vite 8.4.4. See the [changelog](https://github.com/kim1124/comins-table/blob/main/CHANGELOG.md) for the affected cases.

It also reduces repeated work when sorting, filtering,
pasting and filling large row sets, and keeps `__proto__` field path segments as row data. Use stable row IDs to preserve scroll
position across data changes. See [virtualization](https://github.com/kim1124/comins-table/blob/main/docs/user/11-virtualization.md).

0.2.5 installs with the default settings of npm 12: `comins-table/xlsx` no longer depends on a package outside the npm registry.

0.2.4 adds initial SSR HTML and hydration, an Excel theme, and `releaseFocus()`. It reduces main-thread work for mounting, sorting, and filtering, and fixes memory retention, drag, and clipboard issues. Many plain text cells no longer contain an inner `comins-table__cell-value` element, and row paste follows `getRowId`; check the [changelog](https://github.com/kim1124/comins-table/blob/main/CHANGELOG.md) if you style or test those parts.

0.2.2: standard `render` customization with 0.x compatibility, value list filters, and styled Excel import/export. [한국어 전환 안내](https://github.com/kim1124/comins-table/blob/main/docs/ko/27-migration-0.2.2.md) · [English migration](https://github.com/kim1124/comins-table/blob/main/docs/user/27-migration-0.2.2.md).

![Comins Table: clipboard and Fill Handle, Tree drag, automatic row heights, and Viewport loading](https://raw.githubusercontent.com/kim1124/comins-table/main/docs/assets/comins-table-overview.gif)

The preview was recorded with 0.2.4. Feature-specific recordings and examples are available in the guides.

## Highlights

- **Application-owned data:** controlled updates with stable row IDs and reusable Core helpers.
- **Large datasets:** virtualization, automatic row heights, and bounded Viewport loading.
- **Table interactions:** sorting, filtering, column resizing and pinning, selection, clipboard, and Fill Handle.
- **Structured rows:** Tree Grid, row grouping, summaries, row details, and supported row/group drag operations.
- **Custom presentation:** cell/header renderers, built-in components, themes, and CSS variables.

## Installation

```bash
npm install comins-table react react-dom
```

React and React DOM `>=18.0.0 <20.0.0` are peer dependencies. TypeScript declarations are included for JavaScript entry points. Import `comins-table/styles.css` for the default table appearance.

## Quick Start

<!-- comins-doc-example: readme -->
```tsx
import { useState } from "react";
import { CominsTable, type CominsTableColumn } from "comins-table";
import "comins-table/styles.css";

type UserRow = { id: string; name: string; age: number };

const columns: CominsTableColumn<UserRow>[] = [
  { field: "name", label: "Name", sort: true },
  { field: "age", label: "Age", sort: true },
];

export function UsersTable() {
  const [data, setData] = useState<UserRow[]>([
    { id: "u-1", name: "Example user", age: 31 },
  ]);

  return (
    <CominsTable
      columns={columns}
      data={data}
      getRowId={(row) => row.id}
      onChangeData={setData}
    />
  );
}
```

Your application owns `data`; connect `onChangeData` to retain table-side edits. See the [한국어 시작 가이드](https://github.com/kim1124/comins-table/blob/main/docs/ko/01-quick-start.md) or [English Quick Start](https://github.com/kim1124/comins-table/blob/main/docs/user/01-quick-start.md) for setup details.

## Documentation

| Language | Guides | 0.2.0 migration |
| --- | --- | --- |
| 한국어 | [기능별 가이드](https://github.com/kim1124/comins-table/blob/main/docs/ko/README.md) | [Core 마이그레이션](https://github.com/kim1124/comins-table/blob/main/docs/ko/26-migration-0.2.0.md) |
| English | [Feature guides](https://github.com/kim1124/comins-table/blob/main/docs/user/README.md) | [Core migration](https://github.com/kim1124/comins-table/blob/main/docs/user/26-migration-0.2.0.md) |

The [documentation index](https://github.com/kim1124/comins-table/blob/main/docs/README.md) links API usage, feature limits, and runnable examples. Browse the public website in [한국어](https://comins-website.vercel.app/ko/) or [English](https://comins-website.vercel.app/en/).

## Run the Playground locally

Clone the repository to run the examples; the Playground is not installed into consumer applications.

```bash
git clone https://github.com/kim1124/comins-table.git
cd comins-table
npm ci
npm run dev
```

Open [the Playground](http://127.0.0.1:4002/docs/getting-started). The [Playground guide](https://github.com/kim1124/comins-table/blob/main/docs/user/12-playground.md) lists examples and language controls.

## Version and support

**0.2.4** reduces main-thread time compared with 0.2.3 by about 65% for mounting and unmounting 100,000 virtualized rows and by about 50% for sorting them in our Chromium and React 19 benchmark. This is CPU time, not perceived latency, and results depend on your data and hardware. With React 18, a mounted Table can keep references to some earlier rows until it unmounts.

**0.2.2** adds standard `render` customization, customizable value list filters, and framework-neutral Excel import/export with export styles. Existing 0.x rendering aliases remain compatible until 1.0.0. See the migration guides above and the [changelog](https://github.com/kim1124/comins-table/blob/main/CHANGELOG.md) for version history.

The React Table supports SSR initial HTML and hydration with React 18/19. Interactive behavior and DOM measurement run in the browser. Server and client must receive identical initial data and props; see [SSR setup](https://github.com/kim1124/comins-table/blob/main/docs/user/01-quick-start.md#server-rendering-and-hydration). Next.js App Router/RSC and a Vue adapter are outside this support contract. Chrome and Edge are the supported browser targets, with automated browser checks using Playwright Chromium. Firefox and Safari are outside the current support contract. Feature combinations and limits are documented in the corresponding guides.

The Table runtime makes no package-owned network requests and loads no remote assets, telemetry, or error reporting.

## License and support

[MIT](https://github.com/kim1124/comins-table/blob/main/LICENSE)
· [Issues](https://github.com/kim1124/comins-table/issues)
· [Report a security issue](https://github.com/kim1124/comins-table/blob/main/SECURITY.md)
