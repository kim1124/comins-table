import { useMemo, useState } from "react";
import { CominsTable, type CominsColumnLayout, type CominsSortModel, type CominsTableColumn } from "../../src";
import { getRowId, Page, useRows, type Row } from "./common";

const page = { pageIndex: 0, pageSize: 30 };
const height = { height: 500 };
const base = (): CominsTableColumn<Row>[] => ["name", "age", "role", "joined", "region"].map(field => ({ field, label: field, width: 160, minWidth: 88, sort: true }));

export function SortPage() {
  const own = useRows();
  const columns = useMemo(() => base(), []);
  const [model, setModel] = useState<CominsSortModel>([]);
  return (
    <Page own={own} state={{ sort: model.map(rule => `${rule.columnId}:${rule.direction}`).join(",") }} acts={{
      model: () => own.ref.current!.setSortModel([{ columnId: "role", direction: "desc" }, { columnId: "age", direction: "asc" }]),
      one: () => own.ref.current!.setSortState({ columnId: "age", direction: "desc" }),
      clear: () => own.ref.current!.clearSort(),
    }}>
      <CominsTable columns={columns} data={own.rows} getRowId={getRowId} multiSort onChangeSort={() => {}} onChangeSortModel={setModel} pagination={page} ref={own.ref} style={height} />
    </Page>
  );
}

const groups = [{ children: ["name", "age"], id: "profile", label: "Profile" }, { children: ["role", "joined"], id: "status", label: "Status" }];
export function ResizeMovePage() {
  const own = useRows();
  const columns = useMemo(() => base(), []);
  const [layout, setLayout] = useState<CominsColumnLayout | null>(null);
  return (
    <Page own={own} state={{ order: layout?.order?.join(",") ?? "", width: layout?.columns?.name?.width ?? "", group: layout?.columns?.role?.width ?? "" }}>
      <CominsTable columnGroups={groups} columns={columns} data={own.rows} getRowId={getRowId} onChangeColumnLayout={setLayout} pagination={page} ref={own.ref} style={height} />
    </Page>
  );
}

export function PinningPage() {
  const own = useRows(500);
  const columns = useMemo(() => [...base(), ...base().map(column => ({ ...column, id: `${column.field}-2`, label: `${column.field}-2`, width: 260 }))], []);
  const [layout, setLayout] = useState<CominsColumnLayout | null>(null);
  const apply = (patch: CominsColumnLayout["columns"]) => {
    const current = own.ref.current!.getColumnLayout();
    own.ref.current!.setColumnLayout({ ...current, columns: { ...current.columns, ...Object.fromEntries(Object.entries(patch).map(([id, value]) => [id, { ...current.columns[id], ...value }])) } });
  };
  return (
    <Page own={own} state={{ pinned: layout?.columns?.name?.pinned ?? "", hidden: Boolean(layout?.columns?.role?.hidden) }} acts={{
      left: () => apply({ name: { pinned: "left" }, age: { pinned: "right" } } as CominsColumnLayout["columns"]),
      swap: () => apply({ name: { pinned: "right" }, age: { pinned: "left" } } as CominsColumnLayout["columns"]),
      hide: () => apply({ role: { hidden: true } } as CominsColumnLayout["columns"]),
      show: () => apply({ role: { hidden: false } } as CominsColumnLayout["columns"]),
    }}>
      <CominsTable columns={columns} data={own.rows} getRowId={getRowId} onChangeColumnLayout={setLayout} ref={own.ref} style={{ height: 500, width: 800 }} summary={{ columns: { age: "sum", name: "count" } }} virtualized />
    </Page>
  );
}

const options = ["a", "b", "c"].map(value => ({ label: value, value }));
export function HeaderComponentsPage() {
  const own = useRows();
  const [log, setLog] = useState("");
  const [value, setValue] = useState({ checked: false, text: "t", radio: "a", select: "a", toggle: false });
  const columns = useMemo<CominsTableColumn<Row>[]>(() => [
    { field: "name", label: "menu", width: 160, header: { components: [{ type: "menu", props: { children: "menu" }, items: [{ type: "label", label: "L" }, { label: "pick", value: "pick" }, { type: "divider" }, { label: "off", value: "off", disabled: true }],
      onBeforeChange: () => true, onOpenChange: ({ open }) => setLog(`open:${open}`), onSelect: ({ value }) => setLog(`select:${String(value)}`) }] } },
    { field: "age", label: "button", width: 140, header: { components: [{ type: "button", props: { children: "go", className: "h-button" }, onClick: () => setLog("button") }] } },
    { field: "role", label: "input", width: 200, header: { components: [{ type: "input", props: { value: value.text, className: "h-input" }, onValueChange: ({ value: text }) => setValue(current => ({ ...current, text })) }] } },
    { field: "active", label: "check", width: 120, header: { components: [{ type: "checkbox", props: { checked: value.checked, className: "h-check" }, onCheckedChange: ({ checked }) => setValue(current => ({ ...current, checked })) }] } },
    { field: "joined", label: "toggle", width: 140, header: { components: [{ type: "toggle", props: { checked: value.toggle, children: "t", className: "h-toggle" }, onCheckedChange: ({ checked }) => setValue(current => ({ ...current, toggle: checked })) }] } },
    { field: "region", label: "radio", width: 220, header: { components: [{ type: "radio", options, props: { value: value.radio, className: "h-radio" }, onValueChange: ({ value: radio }) => setValue(current => ({ ...current, radio })) }] } },
    { field: "id", label: "select", width: 160, header: { components: [{ type: "select", options, props: { value: value.select }, onValueChange: ({ value: select }) => setValue(current => ({ ...current, select })) }, { type: "progress", props: { max: 100, value: 40 } }] } },
  ], [value]);
  return (
    <Page own={own} state={{ log, checked: value.checked, toggle: value.toggle, text: value.text }}>
      <CominsTable columns={columns} data={own.rows} getRowId={getRowId} pagination={page} ref={own.ref} style={height} />
    </Page>
  );
}

/** columns prop 자체가 바뀌는 경우. 표는 최근에 사라진 열 ID 128개의 위치를 기억한다. */
export function ColumnSchemaPage() {
  const own = useRows();
  const [generation, setGeneration] = useState(0);
  const columns = useMemo<CominsTableColumn<Row>[]>(() => [...base().slice(0, 2), ...Array.from({ length: 12 }, (_, index) => ({ field: "role", id: `extra-${generation}-${index}`, label: `extra ${generation}-${index}`, width: 100 }))], [generation]);
  return (
    <Page own={own} state={{ generation }} acts={{ next: () => setGeneration(value => value + 1) }}>
      <CominsTable columns={columns} data={own.rows} getRowId={getRowId} pagination={page} ref={own.ref} style={height} />
    </Page>
  );
}
