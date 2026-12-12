import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { CominsTable, type CominsColumnLayout, type CominsTableColumn, type CominsTableRef } from "../../src";
import { onRetire } from "./inject";
import { observeTables, registerMount } from "./probe";

export type Row = { id: string; name: string; age: number; active: boolean; locked: boolean; role: string };

const groups = [
  { children: ["name", "age"], id: "profile", label: "Profile" },
  { children: ["active", "locked"], id: "status", label: "Status" },
];
const columnIds = ["name", "age", "active", "locked", "role"] as const;
const createRows = (): Row[] => Array.from({ length: 30 }, (_, index) => ({
  id: `row-${index}`, name: `Row ${index}`, age: 20 + index, active: index % 2 === 0, locked: index % 3 === 0, role: index % 2 ? "admin" : "user",
}));
const createColumns = (): CominsTableColumn<Row>[] => columnIds.map(field => ({ field, label: field, minWidth: 80, width: 120 }));

export function ColumnGroupsPage() {
  const container = useRef<HTMLElement>(null);
  const firstRef = useRef<CominsTableRef<Row>>(null);
  const secondRef = useRef<CominsTableRef<Row>>(null);
  const [rows, setRows] = useState(createRows);
  const [secondRows] = useState(createRows);
  const columns = useMemo(createColumns, []);
  const [layout, setLayout] = useState<CominsColumnLayout>({ columns: {}, groups: {}, order: [...columnIds] });
  const [open, setOpen] = useState(false);
  const [visible, setVisible] = useState<string[]>([...columnIds]);
  const dynamicColumns = useMemo(() => columns.filter(column => visible.includes(String(column.field))), [columns, visible]);
  const getRowId = useMemo(() => (row: Row) => row.id, []);

  useEffect(() => {
    const root = container.current!;
    const retire = registerMount(root, { rows: [...rows, ...secondRows], callbacks: [getRowId, setRows, setLayout], refs: [firstRef.current!, secondRef.current!] });
    return () => { onRetire(root, rows); retire(); };
    // 마운트 한 세대에 한 번만 등록한다.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // 레이아웃 변경으로 새로 만들어진 table state도 같은 세대에 등록한다.
  useEffect(() => observeTables(container.current!));

  const toggle = (id: string) => setVisible(current => current.includes(id) ? current.filter(value => value !== id) : columnIds.filter(value => value === id || current.includes(value)));
  return (
    <main data-page="column-groups" ref={container}>
      <button aria-expanded={open} data-popup-trigger onClick={() => setOpen(value => !value)} type="button">columns</button>
      {open ? createPortal(
        <div className="bench-popup" data-popup role="dialog">
          {columnIds.map(id => (
            <label key={id}><input checked={visible.includes(id)} data-checked={visible.includes(id)} data-column={id} onChange={() => toggle(id)} type="checkbox" />{id}</label>
          ))}
        </div>, document.body) : null}
      <section data-table="static">
        <CominsTable columnGroups={groups} columns={columns} data={rows} getRowId={getRowId} onChangeColumnLayout={setLayout}
          onChangeData={setRows} pagination={{ pageIndex: 0, pageSize: 30 }} ref={firstRef} rowProps={{ draggable: true }} />
      </section>
      <section data-order={layout.order?.length} data-table="dynamic" data-visible={visible.length}>
        <CominsTable columnGroups={groups} columns={dynamicColumns} data={secondRows} getRowId={getRowId}
          pagination={{ pageIndex: 0, pageSize: 30 }} ref={secondRef} />
      </section>
    </main>
  );
}
