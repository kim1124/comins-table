// Keys are guide number and example ID. Each scaffold declares only the
// application-owned values that the named snippet expects to be in scope.
const table = (body = "") => ({ before: `import { CominsTable } from "comins-table";\n${body}` });
const row = 'type Row = { id: string; name: string };';
const person = 'type PersonRow = { id: string; name: string; age: number; role: string };';
const columnImport = 'import type { CominsTableColumn } from "comins-table";';
const personColumns = `${columnImport}
declare const columns: CominsTableColumn<PersonRow>[];`;
const personRows = 'declare const rows: PersonRow[];';
const rowColumns = `${columnImport}
declare const columns: CominsTableColumn<Row>[];`;
const rowData = 'declare const data: Row[];';
const rowRows = 'declare const rows: Row[];';
const app = { before: 'declare function App(): React.JSX.Element;' };

function columnExample(fields, extra = "") {
  return {
    before: `import type { CominsTableColumn } from "comins-table";
type Row = { id: string; ${fields} };
${extra}
const column: CominsTableColumn<Row> = (`,
    after: ");",
  };
}

function summaryExample(extra = "") {
  return {
    before: `import { CominsTable } from "comins-table";
type Row = { id: string; item: string; amount: number };
${extra}
<CominsTable<Row> columns={[]} data={[]}`,
    after: "/>;",
  };
}

export const exampleContexts = {
  "01/ssr-server": app,
  "01/ssr-client": app,
  "03/release-focus": { before: `import type { CominsTableRef } from "comins-table";
${person}
declare const tableRef: React.RefObject<CominsTableRef<PersonRow> | null>;
declare const nextPath: string;
declare function navigate(path: string): void;` },
  "04/styling-props": table(`type Row = { id: string; name: string; role: string; locked: boolean; active: boolean };
${rowData}`),
  "04/theme-tokens": table(`${row}\n${rowColumns}\n${rowData}`),
  "04/excel-theme": table(`${row}\n${rowColumns}\n${rowData}`),
  "05/pagination": table(),
  "06/layout-ref": table(`import { useRef } from "react";
import type { CominsTableRef, CominsColumnLayout, CominsSortState } from "comins-table";
type Row = { id: string; name: string; age: number };
${rowData}
declare const showHeader: boolean;
declare function setLayout(layout: CominsColumnLayout): void;
declare function setSort(sort: CominsSortState | null): void;`),
  "06/multi-sort": table(`import { useRef, useState } from "react";
import type { CominsSortModel, CominsTableColumn, CominsTableRef } from "comins-table";
${person}
${personRows}`),
  "06/column-groups": table(`${person}
declare const data: PersonRow[];`),
  "06/header-render": columnExample("name: string"),
  "06/header-select": table('type Row = { role: string };'),
  "06/header-menu": columnExample("status: string", `import type { CominsComponentPrimitiveValue } from "comins-table";
declare function setMenuOpen(open: boolean): void;
declare function handleHeaderMenu(value: CominsComponentPrimitiveValue): void;`),
  "07/row-events": table(`import type { CominsRowId } from "comins-table";
type Row = { id: string; name: string; role: string; locked: boolean; active: boolean };
${rowData}
declare function openMenu(id: CominsRowId): void;`),
  "07/row-availability": table(`type Row = { id: string; name: string; status: "active" | "locked" | "archived" };
${rowColumns}
${rowData}`),
  "07/move-row": table(`import { useRef, useState } from "react";
import type { CominsTableRef } from "comins-table";
${person}`),
  "08/cell-events": table(`import type { CominsRowId } from "comins-table";
type Row = { id: string; name: string; profile: { age: number }; locked: boolean };
${rowData}
declare function openCellMenu(id: CominsRowId, columnId: string): void;`),
  "08/cell-render": columnExample("name: string", `import type { CominsEventRow, CominsTableRuntimeColumn } from "comins-table";
declare function MyCell(props: { row: CominsEventRow<Row>; column: CominsTableRuntimeColumn<Row>; value: unknown }): React.JSX.Element;`),
  "08/cell-checkbox": columnExample("enabled: boolean", "declare const setData: React.Dispatch<React.SetStateAction<Row[]>>;"),
  "08/cell-virtual-list": columnExample("items: { label: string; value: string }[]"),
  "09/copy-paste": { before: `import type { CominsTableState } from "comins-table";
type Row = { id: string; name: string; locked: boolean };
declare const state: CominsTableState<Row>;` },
  "09/clipboard-validation": table(`${columnImport}
type Row = { id: string; amount: number };
${rowRows}
declare function setRows(next: Row[]): void;
declare function setError(message: string): void;`),
  "10/selection-control": table(`import { useRef } from "react";
import type { CominsSelectionState, CominsTableRef } from "comins-table";
${row}
${rowData}
declare function setSelection(selection: CominsSelectionState): void;`),
  "10/independent-selection": table(`import { useRef } from "react";
import type { CominsTableRef } from "comins-table";
${person}
${personColumns}
${personRows}
declare function setRows(next: PersonRow[]): void;`),
  "11/virtualization": table(row),
  "13/loading-empty": table(`import { useState } from "react";
${person}
${personColumns}
declare function toPersonRow(user: unknown): PersonRow;`),
  "15/infinite-scroll": { before: `declare function fetchNextBatch(options: {
  offset: number; limit: number; signal: AbortSignal;
}): Promise<{ rows: PersonRow[]; total: number }>;` },
  "16/lazy-load": { before: `${person}
${personColumns}` },
  "17/tree-ref": { before: `import type { CominsTableRef } from "comins-table";
${person}
declare const tableRef: React.RefObject<CominsTableRef<PersonRow> | null>;` },
  "17/tree-drag": table(`import type { CominsTreeNode } from "comins-table";
${person}
${personColumns}
declare const nodes: CominsTreeNode<PersonRow>[];
declare function setNodes(next: CominsTreeNode<PersonRow>[]): void;`),
  "17/tree-slots": table(`import type { CominsTreeNode } from "comins-table";
${person}
${personColumns}
declare const nodes: CominsTreeNode<PersonRow>[];
declare function setNodes(next: CominsTreeNode<PersonRow>[]): void;
declare function showDetails(item: PersonRow): void;`),
  "18/summary": table(`type Row = { id: string; item: string; quantity: number; unitPrice: number; amount: number; score: number };
${rowColumns}
${rowRows}`),
  "18/custom-aggregate": summaryExample(`import type { CominsTableRuntimeColumn } from "comins-table";
declare function calculateTotal(rows: readonly Row[], values: readonly unknown[], column: CominsTableRuntimeColumn<Row>): number;`),
  "18/summary-format": summaryExample("declare function formatAmount(value: React.ReactNode): string;"),
  "18/summary-style": summaryExample(),
  "19/detail-types": {
    before: `import type { CominsEventRow, CominsRowId } from "comins-table";
import type * as Public from "comins-table";`,
    after: `type Assignable<T, U extends T> = U;
type DetailTypesMatch<TData> = [
  Assignable<CominsRowDetailParams<TData>, Public.CominsRowDetailParams<TData>>,
  Assignable<Public.CominsRowDetailParams<TData>, CominsRowDetailParams<TData>>,
  Assignable<CominsRowDetailHeight, Public.CominsRowDetailHeight>,
  Assignable<Public.CominsRowDetailHeight, CominsRowDetailHeight>,
  Assignable<CominsRowDetailProps<TData>, Public.CominsRowDetailProps<TData>>,
  Assignable<Public.CominsRowDetailProps<TData>, CominsRowDetailProps<TData>>,
];`,
  },
  "19/detail-controlled": { before: `${row}
${rowColumns}
${rowRows}
declare function Detail(props: { row: Row }): React.JSX.Element;` },
  "19/single-detail": { before: `${row}
${rowColumns}
${rowRows}` },
  "19/detail-height": table(`${row}
${rowColumns}
${rowRows}
declare function Detail(props: { row: Row }): React.JSX.Element;`),
  "20/row-grouping": table(`import { useState } from "react";
import type { CominsRowId } from "comins-table";
${rowColumns}
declare const initialRows: Row[];`),
  "20/group-ref": { before: `import { useRef } from "react";
import type { CominsTableRef } from "comins-table";
${row}` },
  "20/group-render": {
    before: `import { CominsTable } from "comins-table";
type Row = { id: string; groupId: string };
type Group = { id: string; label: string };
declare const groups: Group[];
declare function GroupContent(props: {
  amount: React.ReactNode; expanded: boolean; group: Group; index: number;
  isEmpty: boolean; rowCount: number;
}): React.JSX.Element;
<CominsTable<Row, Group> columns={[]} data={[]}`,
    after: "/>;",
  },
  "21/column-filter": table(`import { useState } from "react";
import type { CominsColumnFilterModel, CominsTableColumn } from "comins-table";
${rowRows}`),
  "21/custom-filter-value": columnExample("owner?: { displayName: string }"),
  "21/value-filter": { before: 'import type { CominsColumnFilterModel, CominsTableColumn } from "comins-table";' },
  "22/column-pinning": { before: `type Row = { id: string; name: string; amount: number; status: string };
${rowRows}` },
  "23/table-transfer": { before: `import type { CominsTableTransferRejection } from "comins-table";
type Row = { id: string; name: string; groupId: string };
type Group = { id: string; label: string };
${rowColumns}
declare const leftRows: Row[];
declare const rightRows: Row[];
declare const leftGroups: Group[];
declare const rightGroups: Group[];
declare function updateTable(tableId: string, rows: Row[], groups?: Group[]): void;
declare function logTransferRejection(rejection: Pick<CominsTableTransferRejection<Row, Group>, "conflict" | "reason">): void;` },
  "24/auto-height": table(`${row}\n${rowColumns}\n${rowRows}`),
  "25/viewport": table(`import { useCominsViewport, type CominsTableColumn } from "comins-table";
type Person = { id: string; name: string };
declare const columns: CominsTableColumn<Person>[];
declare const rowCount: number;
declare const searchRevision: number;`),
};

// To allow an intentional difference, record its guide/example key and reason.
export const exampleParityExceptions = {};
