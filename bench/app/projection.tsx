import { useCallback, useMemo, useState } from "react";
import { CominsTable, useCominsViewport, type CominsColumnFilterModel, type CominsRowId, type CominsTableColumn, type CominsTreeNode, type CominsViewportRequest } from "../../src";
import { getRowId, makeRows, Page, useRows, type Row } from "./common";
import { track } from "./probe";

const height = { height: 480 };
const page = { pageIndex: 0, pageSize: 30 };
const plain = (fields = ["name", "age", "role"]): CominsTableColumn<Row>[] => fields.map(field => ({ field, label: field, width: 180, sort: true }));

const conditionColumns: CominsTableColumn<Row>[] = [
  { field: "name", label: "name", width: 200, sort: true, filter: { kind: "text" } }, { field: "age", label: "age", width: 160, filter: { kind: "number" } },
  { field: "joined", label: "joined", width: 180, filter: { kind: "date" } }, { field: "active", label: "active", width: 160, filter: { kind: "boolean" } },
];
export function ConditionFilterPage() {
  const own = useRows(200);
  const [model, setModel] = useState<CominsColumnFilterModel>([]);
  const [open, setOpen] = useState<string | null>(null);
  return (
    <Page own={own} state={{ rules: model.length, open: open ?? "" }}>
      <CominsTable columnFiltering={{ model, onChangeModel: setModel, onChangeOpenColumnId: setOpen, openColumnId: open }} columns={conditionColumns} data={own.rows} getRowId={getRowId}
        ref={own.ref} style={height} summary={{ columns: { age: "sum", name: "count" } }} virtualized />
    </Page>
  );
}

export function ValueFilterPage() {
  const own = useRows(2000);
  const [model, setModel] = useState<CominsColumnFilterModel>([]);
  const [open, setOpen] = useState<string | null>(null);
  const columns = useMemo<CominsTableColumn<Row>[]>(() => [
    { field: "name", label: "name", width: 200, filter: { kind: "text", mode: "values" } },
    { field: "role", label: "role", width: 200, filter: { kind: "text", mode: "values",
      trigger: { render: params => <div {...params.getTriggerProps({ element: "custom" })} data-custom-trigger>filter</div> },
      option: { render: ({ option }) => <b data-option={String(option.value)}>{option.label}</b> },
      panel: { render: params => <section data-custom-panel><input {...params.getSearchInputProps()} /><input {...params.getSelectAllProps()} />
        {params.visibleOptions.map(option => <label key={option.id} {...params.getOptionContainerProps(option)}><input {...params.getOptionProps(option)} />{params.renderOption(option)}</label>)}
        <button {...params.getClearProps()}>clear</button><button {...params.getCloseProps()} data-custom-close>close</button></section> } } },
  ], []);
  return (
    <Page own={own} state={{ rules: model.length, open: open ?? "" }}>
      <CominsTable columnFiltering={{ model, onChangeModel: setModel, onChangeOpenColumnId: setOpen, openColumnId: open }} columns={columns} data={own.rows} getRowId={getRowId} ref={own.ref} style={height} virtualized />
    </Page>
  );
}

type Group = { id: string; label: string };
const initialGroups = (): Group[] => [{ id: "east", label: "East" }, { id: "empty", label: "Empty" }, { id: "west", label: "West" }];
const getGroupId = (group: Group) => group.id;
export function GroupingPage() {
  const own = useRows(8);
  const [groups, setGroups] = useState(initialGroups);
  const [expanded, setExpanded] = useState<CominsRowId[]>([]);
  const columns = useMemo(() => plain(["name", "age", "region"]), []);
  return (
    <Page own={own} state={{ groups: groups.map(getGroupId).join(","), expanded: expanded.length, east: own.rows.filter(row => row.region === "east").length }} acts={{
      expand: () => own.ref.current!.expandGroups(), fold: () => own.ref.current!.foldGroups(["west"]),
    }}>
      <CominsTable columns={columns} data={own.rows} getRowId={getRowId} multiSort onChangeData={own.setRows} ref={own.ref} style={height} rowProps={{ draggable: true }}
        rowGrouping={{ aggregations: { age: "sum", name: "count" }, expandedGroupIds: expanded, getGroupId, label: { render: group => <i>{group.label}</i> }, getRowGroupId: row => row.region, groupDraggable: true, groups,
          onChangeExpandedGroupIds: setExpanded, onChangeGroups: next => { track("group", ...next); setGroups(next); }, setRowGroupId: ({ row, toGroupId }) => ({ ...row, region: String(toGroupId) }) }} />
    </Page>
  );
}

/** 필터·요약·행 확장·가상화가 그룹과 함께 쓰이는 조합. */
export function GroupingVirtualPage() {
  const own = useRows(5000);
  const [groups] = useState(initialGroups);
  const [expanded, setExpanded] = useState<CominsRowId[]>(["east"]);
  const [details, setDetails] = useState<CominsRowId[]>([]);
  const [model, setModel] = useState<CominsColumnFilterModel>([]);
  const [open, setOpen] = useState<string | null>(null);
  return (
    <Page own={own} state={{ rules: model.length, details: details.length, expanded: expanded.length }} acts={{ rule: () => setModel([{ columnId: "age", operator: "greaterThan", value: 40 }]), all: () => setModel([]) }}>
      <CominsTable columnFiltering={{ model, onChangeModel: setModel, onChangeOpenColumnId: setOpen, openColumnId: open }} columns={conditionColumns} data={own.rows} getRowId={getRowId} ref={own.ref} style={height} virtualized
        expandedRowIds={details} onChangeExpandedRowIds={setDetails} rowDetail={{ render: ({ row }) => <div style={{ height: 80 }}>{row.data.name}</div> }} summary={{ columns: { age: "sum" } }}
        rowGrouping={{ aggregations: { age: "avg" }, expandedGroupIds: expanded, getGroupId, getRowGroupId: row => row.region, groups, onChangeExpandedGroupIds: setExpanded,
          getGroupRowProps: () => ({ style: { background: "#eef" } }), content: { render: ({ group, rowCount }) => <span data-group-content={group.id}>{group.label} {rowCount}</span> } }} />
    </Page>
  );
}

function NestedDetail({ row }: { row: Row }) {
  const [rows] = useState(() => makeRows(3, `${row.id}-`));
  const [tall, setTall] = useState(false);
  const columns = useMemo(() => plain(["name", "role"]), []);
  return <div data-detail={row.id} style={{ height: tall ? 260 : 170 }}><button data-tall={tall} onClick={() => setTall(value => !value)} type="button">tall</button>
    <CominsTable columns={columns} data={rows} getRowId={getRowId} style={{ height: 130 }} /></div>;
}
export function RowExpandPage() {
  const own = useRows(200);
  const [details, setDetails] = useState<CominsRowId[]>([]);
  const columns = useMemo(() => plain(), []);
  return (
    <Page own={own} state={{ details: details.length }}>
      <CominsTable columns={columns} data={own.rows} estimatedRowDetailHeight={170} expandedRowIds={details} getRowDetailHeight={({ row }) => row.id === "r1" ? 100 : "auto"} getRowId={getRowId}
        isRowExpandable={({ row }) => row.id !== "r3"} onChangeExpandedRowIds={setDetails} ref={own.ref} rowDetail={{ render: ({ row }) => row.id === "r0" ? <NestedDetail row={row.data} /> : <div data-detail={String(row.id)}>fixed</div> }} style={height} virtualized />
    </Page>
  );
}

const makeTree = (parents: number, children: number): CominsTreeNode<Row>[] => makeRows(parents, "p").map((item, index) => ({ item, expand: index === 0, children: makeRows(children, `p${index}-`).map(child => ({ item: child })) }));
const flat = (nodes: readonly CominsTreeNode<Row>[]): Row[] => nodes.flatMap(node => [node.item, ...flat(node.children ?? [])]);
export function TreePage() {
  const own = useRows(1, "unused");
  const [nodes, setNodes] = useState(() => makeTree(40, 50));
  const [log, setLog] = useState("");
  const columns = useMemo<CominsTableColumn<Row>[]>(() => [{ field: "name", label: "name", width: 320, sort: true }, { field: "age", label: "age", width: 120, sort: true },
    { field: "active", label: "active", width: 120, cell: { components: [{ type: "checkbox", props: ({ value }) => ({ checked: Boolean(value) }) }] } }], []);
  const change = (next: CominsTreeNode<Row>[]) => { track("tree", next, ...next); setNodes(next); };
  return (
    <Page own={{ ref: own.ref, rows: flat(nodes) }} state={{ log, open: nodes.filter(node => node.expand).length, first: nodes[0]!.item.active }} acts={{
      expand: () => own.ref.current!.expand(), fold: () => own.ref.current!.fold(), some: () => own.ref.current!.expand(["p1", "p2"]),
    }}>
      <CominsTable columns={columns} data={nodes} defaultExpandAll={false} getRowId={getRowId} multiSort onChangeData={change} ref={own.ref} style={height} summary={{ columns: { age: "sum" } }} tree virtualized
        treeSlots={{ leading: { render: ({ depth }) => <i>{depth}</i> }, content: { render: ({ defaultContent }) => <b>{defaultContent}</b> }, trailing: { render: ({ item }) => <button data-slot={item.id} onClick={() => setLog(item.id)} type="button">d</button> } }} />
    </Page>
  );
}

const autoHeight = () => "auto" as const;
function Expanding({ value }: { value: string }) {
  const [open, setOpen] = useState(false);
  return <div style={{ whiteSpace: "normal" }}><button data-grow={open} onClick={() => setOpen(current => !current)} type="button">grow</button>{value}{open ? " content".repeat(60) : ""}</div>;
}
export function AutoHeightPage() {
  const own = useRows(5000);
  const [narrow, setNarrow] = useState(false);
  const [details, setDetails] = useState<CominsRowId[]>([]);
  const columns = useMemo<CominsTableColumn<Row>[]>(() => [{ field: "name", label: "name", width: 120 }, { field: "role", label: "text", width: narrow ? 200 : 400, cell: {
    render: ({ row, value }) => row.id === "r0" ? <Expanding value={String(value)} /> : <div style={{ whiteSpace: "normal" }}>{String(value).repeat(Number(row.data.age) % 20 + 1)}</div> } }], [narrow]);
  return (
    <Page own={own} state={{ narrow, details: details.length }} acts={{ narrow: () => setNarrow(value => !value) }}>
      <CominsTable columns={columns} data={own.rows} estimatedRowHeight={56} expandedRowIds={details} getRowHeight={autoHeight} getRowId={getRowId} onChangeExpandedRowIds={setDetails} ref={own.ref}
        rowDetail={{ render: () => <div style={{ height: 90 }}>detail</div> }} style={height} virtualized />
    </Page>
  );
}

type Remote = Row & { index: number };
let failing = false;
const load = (start: number, end: number) => new Promise<Remote[]>((resolve, reject) => {
  const fail = failing;
  setTimeout(() => fail ? reject(new Error("bench failure")) : resolve(Array.from({ length: end - start }, (_, offset) => ({ ...makeRows(1)[0]!, id: `v${start + offset}`, name: `v${start + offset}`, role: "text ".repeat((start + offset) % 9 + 1), index: start + offset }))), 0);
});
/** 자동 높이 캐시, 블록 축출, 실패와 재시도, 로드된 셀 편집. */
export function ViewportAutoPage() {
  const own = useRows(1, "unused");
  const [fail, setFail] = useState(false);
  const getRows = useCallback(async ({ startIndex, endIndex }: CominsViewportRequest) => { const rows = await load(startIndex, endIndex); track("row", rows[0]!); return rows; }, []);
  const viewport = useCominsViewport<Remote>({ rowCount: 20_000, queryKey: "q", getRows, blockSize: 50, cacheSize: 4 });
  track("data", viewport.data);
  const columns = useMemo<CominsTableColumn<Remote>[]>(() => [{ field: "name", label: "name", width: 140, cell: { render: ({ value }) => <span data-cell={String(value)}>{String(value)}</span> } },
    { field: "role", label: "text", width: 200, cell: { render: ({ value }) => <div style={{ whiteSpace: "normal" }}>{String(value)}</div> } },
    { field: "active", label: "active", width: 100, cell: { components: [{ type: "toggle", props: ({ value }) => ({ checked: Boolean(value), children: value ? "ON" : "OFF", className: "v-toggle" }) }] } }], []);
  return (
    <Page own={own} state={{ fail }} acts={{ fail: () => { failing = !failing; setFail(failing); } }}>
      <CominsTable {...viewport.tableProps} columns={columns} estimatedRowHeight={48} getRowHeight={autoHeight} getRowId={row => row.id} style={height} />
    </Page>
  );
}

export function PaginationPage() {
  const own = useRows(300);
  const [pagination, setPagination] = useState(page);
  const columns = useMemo(() => plain(), []);
  return (
    <Page own={own} state={{ index: pagination.pageIndex, size: pagination.pageSize }} acts={{
      next: () => setPagination(current => ({ ...current, pageIndex: current.pageIndex + 1 })), size: () => setPagination({ pageIndex: 1, pageSize: 100 }),
    }}>
      <CominsTable columns={columns} data={own.rows} getRowId={getRowId} pagination={pagination} ref={own.ref} style={height} />
    </Page>
  );
}

export function SummaryPage() {
  const own = useRows(100);
  const [custom, setCustom] = useState(false);
  const columns = useMemo(() => plain(["name", "age", "role", "region"]), []);
  return (
    <Page own={own} state={{ custom }} acts={{ custom: () => setCustom(value => !value), data: () => own.setRows(own.rows.map(row => ({ ...row, age: row.age + 1 }))) }}>
      <CominsTable columns={columns} data={own.rows} getRowId={getRowId} onChangeData={own.setRows} ref={own.ref} style={height} summary={{ label: "S", className: "s", columns: custom
        ? { name: { aggregate: "count", colSpan: 2 }, role: { aggregate: ({ rows }) => rows.length, render: ({ value }) => <b data-summary-custom>{String(value)}</b> } }
        : { name: "count", age: { aggregate: "sum", format: ({ value }) => <span data-summary-sum={String(value)}>{String(value)}</span> } } }} />
    </Page>
  );
}
