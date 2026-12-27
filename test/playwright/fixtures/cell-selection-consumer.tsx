import { createElement, createRef, type MouseEvent, type PointerEvent } from "react";
import { createRoot } from "react-dom/client";
import { CominsTable, type CominsTableRef } from "../../../src";

type Row = { id: string; name: string; value: string };
const rows = (ids: string): Row[] => [...ids].map(id => ({ id, name: `name-${id}`, value: `value-${id}` }));
const getRowId = (row: Row) => row.id;
const ref = createRef<CominsTableRef<Row>>();
const clicked: string[] = [];
const stop = (event: MouseEvent | PointerEvent) => event.stopPropagation();
// 행 선택과 셀 범위 드래그를 막고 click만 표로 보내는 버튼이다.
const columns = [
  { field: "name" as const, label: "Name", width: 160 },
  { field: "value" as const, label: "Value", width: 160 },
  { id: "open", field: "id" as const, label: "Open", width: 160, cell: { render: () => createElement("button", { type: "button", onPointerDown: stop, onMouseDown: stop }, "Open") } },
];
const root = createRoot(document.body.appendChild(document.createElement("div")));

export function show(ids: string) {
  root.render(createElement(CominsTable<Row>, {
    ref, columns, data: rows(ids), getRowId, onClickCell: ({ column, row }) => { clicked.push(`${row.id}.${column.id}`); },
  }));
}
export function read() {
  const { range } = ref.current!.getSelection();
  return {
    cells: ref.current!.getSelectedCells().map(cell => `${cell.rowId}.${cell.columnId}`),
    clicked: clicked.splice(0),
    range: range && `${range.anchor.rowId}-${range.focus.rowId}`,
  };
}
