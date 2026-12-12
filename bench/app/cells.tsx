import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { CominsTable, type CominsTableColumn } from "../../src";
import { getRowId, Page, useRows, type Row } from "./common";

const page = { pageIndex: 0, pageSize: 30 };
const height = { height: 500 };
const options = ["admin", "editor", "viewer"].map(value => ({ label: value, value }));
const items = Array.from({ length: 2000 }, (_, index) => ({ label: `item-${index}`, value: `item-${index}` }));

export function CellComponentsPage() {
  const own = useRows();
  const [log, setLog] = useState("");
  const patch = (id: string | number, value: Partial<Row>) => own.setRows(own.rows.map(row => row.id === id ? { ...row, ...value } : row));
  const columns: CominsTableColumn<Row>[] = [
    { field: "name", id: "button", label: "button", width: 120, cell: { components: [{ type: "button", props: { children: "go" }, onClick: ({ row }) => setLog(`button:${row.id}`) }] } },
    { field: "active", id: "check", label: "check", width: 100, cell: { components: [{ type: "checkbox", props: ({ value }) => ({ checked: Boolean(value) }), onCheckedChange: ({ row, checked }) => patch(row.id, { active: checked }) }] } },
    { field: "active", id: "toggle", label: "toggle", width: 120, cell: { components: [{ type: "toggle", props: ({ value }) => ({ checked: Boolean(value), children: value ? "ON" : "OFF" }), onCheckedChange: ({ row, checked }) => patch(row.id, { active: checked }) }] } },
    { field: "role", id: "radio", label: "radio", width: 280, cell: { components: [{ type: "radio", options, props: ({ value }) => ({ value: String(value) }), onValueChange: ({ row, value }) => patch(row.id, { role: value }) }] } },
    { field: "role", id: "select", label: "select", width: 140, cell: { components: [{ type: "select", options, props: ({ value }) => ({ value: String(value) }), onValueChange: ({ row, value }) => patch(row.id, { role: value }) }] } },
    { field: "age", id: "progress", label: "progress", width: 140, cell: { components: [{ type: "progress", props: ({ value }) => ({ max: 100, value: Number(value) }) }] } },
  ];
  const first = own.rows[0]!;
  return (
    <Page own={own} state={{ log, active: first.active, role: first.role }}>
      <CominsTable columns={columns} data={own.rows} getRowId={getRowId} onChangeData={own.setRows} pagination={page} ref={own.ref} style={height} />
    </Page>
  );
}

export function VirtualListPage() {
  const own = useRows(10);
  const [log, setLog] = useState("");
  const columns = useMemo<CominsTableColumn<Row>[]>(() => ["more", "search"].map(kind => ({
    field: "name", id: kind, label: kind, width: 320, cell: { components: [{
      type: "virtual-list", items: () => items, onClickItem: ({ item }) => setLog(String(item.value)),
      searchFilter: ({ item, value }) => String(item.label).includes(value),
      props: { "aria-label": kind, height: 186, itemHeight: 28, limit: 5, more: kind === "more", searchable: kind === "search" },
    }] },
  })), []);
  return (
    <Page own={own} state={{ log }}>
      <CominsTable columns={columns} data={own.rows} getRowId={getRowId} pagination={page} ref={own.ref} rowHeight={190} style={height} />
    </Page>
  );
}

function Stateful({ value }: { value: string }) {
  const [count, setCount] = useState(0);
  useEffect(() => { const timer = setInterval(() => {}, 1000); return () => clearInterval(timer); }, []);
  return <button data-count={count} data-render={value} onClick={event => { event.stopPropagation(); setCount(current => current + 1); }} type="button">{value}:{count}</button>;
}
export function RenderersPage() {
  const own = useRows();
  const [version, setVersion] = useState(0);
  const columns = useMemo<CominsTableColumn<Row>[]>(() => [
    { field: "name", label: "render", width: 200, header: { render: ({ column }) => <em data-version={version}>{column.label} {version}</em> }, cell: { render: ({ value }) => <Stateful value={String(value)} /> } },
    { field: "age", label: "format", width: 160, cell: { format: ({ value }) => `${Number(value) + version} yrs`, props: ({ row }) => ({ className: row.selected ? "on" : "off", style: { color: "#333" } }) } },
    { field: "role", label: "legacy", width: 160, header: { renderer: () => <b>legacy</b> }, cell: { renderer: ({ value }) => <i>{String(value)}</i> } },
  ], [version]);
  return (
    <Page own={own} acts={{ version: () => setVersion(value => value + 1) }}>
      <CominsTable columns={columns} data={own.rows} getRowId={getRowId} pagination={page} ref={own.ref} style={height} rowProps={{ className: row => ({ odd: !row.active }), style: { background: "#fff" } }} />
    </Page>
  );
}

export function TooltipPage() {
  const own = useRows();
  const columns = useMemo<CominsTableColumn<Row>[]>(() => [
    { field: "name", label: "name", width: 200, cell: { tooltip: { render: ({ value, row }) => <span data-tip={String(value)}>{row.data.role}</span> } } },
    { field: "role", label: "role", width: 200, cell: { tooltip: "static tip" } },
    { field: "age", label: "age", width: 200 },
  ], []);
  return (
    <Page own={own}>
      <CominsTable cellSelection columns={columns} data={own.rows} getRowId={getRowId} pagination={page} ref={own.ref} style={height} />
    </Page>
  );
}

/** 행·셀 이벤트와, 이벤트 payload를 상태로 들고 있는 소비자 메뉴. */
export function ContextMenuPage() {
  const own = useRows();
  const [menu, setMenu] = useState<{ id: string | number; row: Row } | null>(null);
  const [log, setLog] = useState("");
  const columns = useMemo<CominsTableColumn<Row>[]>(() => ["name", "age", "role"].map(field => ({ field, label: field, width: 200 })), []);
  return (
    <Page own={own} state={{ log, menu: menu?.id ?? "" }}>
      <CominsTable columns={columns} data={own.rows} getRowId={getRowId} pagination={page} ref={own.ref} style={height}
        onClickCell={({ row }) => setLog(`click:${row.id}`)} onClickRow={() => {}} onDoubleClickCell={({ row }) => setLog(`double:${row.id}`)} onDoubleClickRow={() => {}}
        onKeyDownCell={({ event }) => setLog(`key:${event.key}`)} onKeyDownRow={() => {}}
        onContextMenuCell={({ event, row }) => { event.preventDefault(); setMenu({ id: row.id, row: row.data }); }} onContextMenuRow={({ event }) => event.preventDefault()} />
      {menu ? createPortal(<div className="bench-popup" data-popup role="menu"><button data-menu-close onClick={() => setMenu(null)} type="button">{menu.row.name}</button></div>, document.body) : null}
    </Page>
  );
}

export function SelectionPage() {
  const own = useRows();
  const columns = useMemo<CominsTableColumn<Row>[]>(() => ["name", "age", "role"].map(field => ({ field, label: field, width: 200 })), []);
  const [selection, setSelection] = useState({ rows: 0, cells: 0 });
  const [read, setRead] = useState("");
  return (
    <Page own={own} state={{ rows: selection.rows, cells: selection.cells, read }} acts={{
      read: () => { const api = own.ref.current!; setRead(`${api.getSelectedRows().length}/${api.getSelectedCells().length}/${api.getSelection().rowIds.length}`); },
      set: () => own.ref.current!.setSelectedRows([0, 1, 2, 3, 4]), one: () => own.ref.current!.setSelectedRow(7),
    }}>
      <CominsTable cellSelection columns={columns} data={own.rows} getRowId={getRowId} pagination={page} ref={own.ref} style={height}
        onChangeSelection={next => setSelection({ rows: next.rowIds.length, cells: own.ref.current?.getSelectedCells().length ?? 0 })} />
    </Page>
  );
}
