# Comins Table

[한국어 가이드](https://github.com/kim1124/comins-table/blob/main/docs/ko/README.md)
· [English guide](https://github.com/kim1124/comins-table/blob/main/docs/user/README.md)
· [Changelog](https://github.com/kim1124/comins-table/blob/main/CHANGELOG.md)
· [Comins website](https://comins-website.vercel.app/ko/)

<a href="https://comins-website.vercel.app/ko/"><img src="https://raw.githubusercontent.com/kim1124/comins-table/main/example/public/comins-symbol.svg" width="64" height="64" alt="Comins brand website" /></a>

[![npm version](https://img.shields.io/npm/v/comins-table)](https://www.npmjs.com/package/comins-table)
[![TypeScript declarations](https://img.shields.io/npm/types/comins-table)](https://www.npmjs.com/package/comins-table)
[![Verify](https://github.com/kim1124/comins-table/actions/workflows/verify.yml/badge.svg?branch=main)](https://github.com/kim1124/comins-table/actions/workflows/verify.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://github.com/kim1124/comins-table/blob/main/LICENSE)

A React data table with application-owned data, virtualized rows, and customizable cells. Its framework-neutral TypeScript core is available as `comins-table/core`.

**Keywords:** React data table, data grid, TypeScript, virtualization, tree grid, row grouping, column pinning, filtering, clipboard, fill handle, infinite scroll, viewport datasource

## Demo

![Comins Table: clipboard and Fill Handle, Tree drag, automatic row heights, and Viewport loading](https://raw.githubusercontent.com/kim1124/comins-table/main/docs/assets/comins-table-overview.gif)

The preview was recorded with 0.2.7. Feature-specific recordings and examples are available in the guides.

## What's new in 0.2.7

- For Infinite Scroll, use `loadingMore` and a synchronous request guard. `onLoadMore` can now be called again when rows change without changing the row count.
- Dropping a row or group on another table now checks `canTransfer` an extra time. Avoid relying on the call count.
- A fill, paste, or drop can be discarded if a callback changes the table before the edit finishes.
- Fixed cases where edits, drops, and saved `ref` methods used stale rows or callbacks.

0.2.7 adds no new API. See the [changelog](https://github.com/kim1124/comins-table/blob/main/CHANGELOG.md#027---2026-12-27).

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

Your application owns `data`. Connect `onChangeData` to keep table edits. See the [한국어 시작 가이드](https://github.com/kim1124/comins-table/blob/main/docs/ko/01-quick-start.md) or [English Quick Start](https://github.com/kim1124/comins-table/blob/main/docs/user/01-quick-start.md).

## Features

- **Application-owned data:** controlled updates with stable row IDs and reusable Core helpers.
- **Large datasets:** virtualization, automatic row heights, and bounded Viewport loading. Use stable row IDs to preserve scroll position across data changes. See [virtualization](https://github.com/kim1124/comins-table/blob/main/docs/user/11-virtualization.md).
- **Table interactions:** sorting, filtering, column resizing and pinning, selection, clipboard, and Fill Handle.
- **Structured rows:** Tree Grid, row grouping, summaries, row details, and supported row/group drag operations.
- **Custom presentation:** cell/header renderers, built-in components, themes, and CSS variables.

## Browser support and limits

- Chrome and Edge are supported, with automated checks in Playwright Chromium. Firefox and Safari are outside the support contract.
- SSR initial HTML and hydration with React 18/19 are supported when server and client receive identical initial data and props. See [SSR setup](https://github.com/kim1124/comins-table/blob/main/docs/user/01-quick-start.md#server-rendering-and-hydration). Next.js App Router/RSC and a Vue adapter are not supported.
- Some features cannot be combined. Each feature guide lists its limits.
- With React 18, a mounted Table can keep references to some earlier rows until it unmounts.
- The runtime makes no package-owned network requests and loads no remote assets, telemetry, or error reporting.

## Documentation

- Guides: [한국어](https://github.com/kim1124/comins-table/blob/main/docs/ko/README.md) · [English](https://github.com/kim1124/comins-table/blob/main/docs/user/README.md) · [Documentation index](https://github.com/kim1124/comins-table/blob/main/docs/README.md)
- [Comins website (English)](https://comins-website.vercel.app/en/)
- API: [React Ref methods](https://github.com/kim1124/comins-table/blob/main/docs/user/03-core-state.md#react-ref-api) · [Props, events, and helpers](https://comins-website.vercel.app/en/docs/table/api/reference/) (documented for 0.2.6)
- 0.2.0 Core migration: [한국어](https://github.com/kim1124/comins-table/blob/main/docs/ko/26-migration-0.2.0.md) · [English](https://github.com/kim1124/comins-table/blob/main/docs/user/26-migration-0.2.0.md)
- 0.2.2 `render` migration: [한국어](https://github.com/kim1124/comins-table/blob/main/docs/ko/27-migration-0.2.2.md) · [English](https://github.com/kim1124/comins-table/blob/main/docs/user/27-migration-0.2.2.md). Legacy rendering aliases still work throughout 0.x.

## Run the Playground locally

Clone the repository to run the examples; the Playground is not installed into consumer applications.

```bash
git clone https://github.com/kim1124/comins-table.git
cd comins-table
npm ci
npm run dev
```

Open [the Playground](http://127.0.0.1:4002/docs/getting-started). The [Playground guide](https://github.com/kim1124/comins-table/blob/main/docs/user/12-playground.md) lists examples and language controls.

## License and support

[MIT](https://github.com/kim1124/comins-table/blob/main/LICENSE)
· [Third-party notices](https://github.com/kim1124/comins-table/blob/main/THIRD_PARTY_NOTICES.md)
· [Issues](https://github.com/kim1124/comins-table/issues)
· [Report a security issue](https://github.com/kim1124/comins-table/blob/main/SECURITY.md)
