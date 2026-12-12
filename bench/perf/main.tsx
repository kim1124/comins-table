import { useCallback, useMemo, useRef, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { CominsTable, useCominsViewport, type CominsColumnFilterModel, type CominsLazyLoadRequest, type CominsTableColumn, type CominsTableRef, type CominsViewportRequest } from "../../src";
import "../../styles.css";

/** 성능 비교용 작업. 한 번의 run은 정해진 프레임 수만 기다리고, 결과를 검사해 빠진 동작을 통과시키지 않는다. */
type Row = { id: string; name: string; age: number; role: string; city: string; note: string };
const makeRows = (count: number, offset = 0): Row[] => Array.from({ length: count }, (_, i) => {
  const index = i + offset, mixed = (index * 7919) % 100_003;
  return { id: `r${index}`, name: `n${mixed}`, age: mixed % 90, role: ["admin", "editor", "viewer"][index % 3]!, city: `c${mixed % 500}`, note: `note ${index}` };
});
const getRowId = (row: Row) => row.id;
const columns: CominsTableColumn<Row>[] = (["name", "age", "role", "city", "note"] as const).map(field => ({ field, label: field, width: 180, sort: true }));
const filterColumns = columns.map(column => ({ ...column, filter: { kind: "text" as const } }));
const editColumns: CominsTableColumn<Row>[] = [
  { field: "name", id: "edit", label: "edit", width: 200, cell: { components: [{ type: "input", props: ({ value }: { value: unknown }) => ({ "aria-label": "edit", value: String(value) }) }] } } as CominsTableColumn<Row>,
  ...columns,
];
const all = (count: number) => ({ pageIndex: 0, pageSize: count });

const params = new URLSearchParams(location.hash.slice(1));
const op = params.get("op") ?? "mount-500", burnMs = Number(params.get("burn") ?? 0);
const burn = () => { const end = performance.now() + burnMs; while (performance.now() < end); };
const frame = () => new Promise<void>(resolve => requestAnimationFrame(() => setTimeout(resolve)));
const frames = async (count: number) => { for (let i = 0; i < count; i += 1) await frame(); };
const check = (value: unknown, message: string) => { if (!value) throw new Error(`${op}: ${message}`); };
const $ = <T extends Element = HTMLElement>(selector: string) => document.querySelector<T>(selector)!;
const cell = (row: number, column: string) => $(`tr[data-comins-row-data-index="${row}"] td[data-comins-cell-column-id="${column}"]`);
const text = (row: number, column: string) => cell(row, column)?.textContent;
const body = () => $(".comins-table__body-viewport");

let table: { current: CominsTableRef<Row> | null };
let setModel: (model: CominsColumnFilterModel) => void;
let loaded = 0, requests = 0;

function Flat({ count, virtualized = false, edit = false, filter = false }: { count: number; virtualized?: boolean; edit?: boolean; filter?: boolean }) {
  const ref = useRef<CominsTableRef<Row>>(null);
  const [rows, setRows] = useState(() => makeRows(count));
  const [model, set] = useState<CominsColumnFilterModel>([]);
  table = ref; setModel = set;
  const filtering = useMemo(() => ({ model, onChangeModel: set }), [model]);
  const pagination = useMemo(() => all(count), [count]);
  const shared = { columns: edit ? editColumns : columns, data: rows, getRowId, onChangeData: setRows, ref, rowHeight: 36, style: { height: 600 } };
  if (filter) return <CominsTable {...shared} columns={filterColumns} columnFiltering={filtering} virtualized />;
  if (virtualized) return <CominsTable {...shared} virtualized />;
  return <CominsTable {...shared} cellSelection={edit} clipboard={edit} clipboardPaste={edit} fillHandle={edit} pagination={pagination} />;
}
const TOTAL = 400, BATCH = 40;
function Lazy() {
  const [rows, setRows] = useState<Row[]>([]);
  loaded = rows.length;
  const load = useCallback(async ({ offset }: CominsLazyLoadRequest) => { const next = makeRows(BATCH, offset); await null; setRows(current => [...current, ...next]); }, []);
  const pagination = useMemo(() => all(TOTAL), []);
  return <CominsTable columns={columns} data={rows} getRowId={getRowId} hasMoreRows={rows.length < TOTAL} lazyLoad lazyLoadBatchSize={BATCH} onLazyLoad={load} pagination={pagination} rowHeight={36} style={{ height: 600 }} virtualized />;
}
function Remote() {
  const getRows = useCallback(async ({ startIndex, endIndex }: CominsViewportRequest) => { requests += 1; return makeRows(endIndex - startIndex, startIndex); }, []);
  const viewport = useCominsViewport<Row>({ rowCount: 100_000, queryKey: "all", getRows, blockSize: 50, cacheSize: 4 });
  return <CominsTable {...viewport.tableProps} columns={columns} getRowId={getRowId} rowHeight={36} style={{ height: 600 }} />;
}

let root: Root | undefined;
const mount = (node: React.ReactNode) => { root = createRoot($("#root")); root.render(node); };
const unmount = async () => { root!.unmount(); root = undefined; await frames(2); };
const sortBy = (id: string, direction: "asc" | "desc") => table.current!.setSortState({ columnId: id, direction });
const pointer = (target: Element, type: string, init: PointerEventInit = {}) => target.dispatchEvent(new (type.startsWith("pointer") ? PointerEvent : MouseEvent)(type, { bubbles: true, cancelable: true, button: 0, buttons: 1, ...init }));
const press = (target: Element, init: MouseEventInit = {}) => { pointer(target, "mousedown", init); pointer(target, "mouseup", init); pointer(target, "click", init); };
let turn = 0;

const ops: Record<string, { setup?: () => Promise<void>; run: () => Promise<void> }> = {
  "mount-500": { async run() { mount(<Flat count={500} />); await frames(3); check(cell(499, "note"), "마지막 행 없음"); await unmount(); } },
  "mount-100k": { async run() { mount(<Flat count={100_000} virtualized />); await frames(3); check(cell(0, "note"), "첫 행 없음"); await unmount(); } },
  "scroll-100k": {
    async setup() { mount(<Flat count={100_000} virtualized />); },
    async run() {
      for (let i = 0; i < 40; i += 1) { body().scrollTop += 90; await frame(); }
      for (let i = 1; i <= 20; i += 1) { body().scrollTop = i * 60_000; await frame(); }
      await frames(2); check(!cell(0, "name") && $("tr[data-comins-row-data-index]"), "스크롤 안 됨");
      body().scrollTop = 0; await frames(2); check(cell(0, "name"), "복귀 안 됨");
    },
  },
  ...Object.fromEntries([10_000, 100_000].map(count => [`sort-${count / 1000}k`, {
    async setup() { mount(<Flat count={count} virtualized />); },
    async run() {
      // 정렬해도 표는 맨 위에 보이던 행을 따라 스크롤하므로 결과를 읽기 전에 맨 위로 돌아간다.
      sortBy("age", "desc"); await frames(3); body().scrollTop = 0; await frames(2); const high = Number($("tr[data-comins-row-data-index] td[data-comins-cell-column-id=age]").textContent);
      sortBy("name", "asc"); await frames(3); check(high === 89, `정렬 결과 ${high}`);
      table.current!.clearSort(); await frames(3); body().scrollTop = 0; await frames(2); check(text(0, "note") === "note 0", "정렬 해제 안 됨");
    },
  }])),
  ...Object.fromEntries([10_000, 100_000].map(count => [`filter-${count / 1000}k`, {
    async setup() { mount(<Flat count={count} filter virtualized />); },
    async run() {
      setModel([{ columnId: "role", operator: "equals", value: "viewer" }]); await frames(3);
      check($("tr[data-comins-row-data-index] td[data-comins-cell-column-id=role]")?.textContent === "viewer", "필터 안 됨");
      setModel([]); await frames(3); check(text(0, "role") === "admin", "필터 해제 안 됨");
    },
  }])),
  "cell-edit": {
    async setup() { mount(<Flat count={200} edit />); },
    async run() {
      for (let row = 0; row < 4; row += 1) {
        press(cell(row, "name")); await frames(2);
        const input = cell(row, "edit").querySelector("input")!; check(input, "편집기 없음"); input.focus();
        const value = `e${turn += 1}`;
        for (let end = 1; end <= value.length; end += 1) { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, value.slice(0, end)); input.dispatchEvent(new InputEvent("input", { bubbles: true })); await frame(); }
        input.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true })); await frames(2);
        check(text(row, "name") === value, `확정 안 됨 ${text(row, "name")}`);
      }
    },
  },
  paste: {
    async setup() { mount(<Flat count={200} edit />); },
    async run() {
      turn += 1; const target = cell(2, "name"); press(target); target.focus(); await frames(2);
      const clipboardData = new DataTransfer(); clipboardData.setData("text/plain", Array.from({ length: 100 }, (_, i) => `p${turn}-${i}\t${i}`).join("\n"));
      cell(2, "name").dispatchEvent(new ClipboardEvent("paste", { bubbles: true, cancelable: true, clipboardData })); await frames(3);
      check(text(101, "name") === `p${turn}-99`, `붙여넣기 안 됨 ${text(101, "name")}`);
    },
  },
  fill: {
    async setup() { mount(<Flat count={200} edit />); },
    async run() {
      const first = turn % 2 ? 2 : 3; turn += 1;
      press(cell(first, "name")); await frames(2); press(cell(first + 100, "city"), { shiftKey: true }); await frames(2);
      const value = text(first, "name"); check(table.current!.fillSelection("down"), "채우기 거절"); await frames(3);
      check(text(first + 100, "name") === value, "채우기 안 됨");
      const reset = new DataTransfer(); reset.setData("text/plain", `s${turn}`); press(cell(2, "name")); cell(2, "name").focus(); await frames(2);
      cell(2, "name").dispatchEvent(new ClipboardEvent("paste", { bubbles: true, cancelable: true, clipboardData: reset })); await frames(2);
    },
  },
  // 실제 포인터 캡처가 필요하므로 이동 입력은 러너가 CDP로 보낸다.
  "column-drag": { async setup() { mount(<Flat count={200} />); }, async run() { await frames(3); } },
  "lazy-load": { async run() {
    mount(<Lazy />); await frames(4);
    for (let i = 0; i < 9; i += 1) { body().scrollTop = 1e7; await frames(4); }
    check(loaded === TOTAL, `적재 ${loaded}`); await unmount();
  } },
  viewport: {
    async setup() { mount(<Remote />); },
    async run() {
      const before = requests;
      for (let i = 1; i <= 15; i += 1) { body().scrollTop = i * 50_000 + turn; await frames(3); }
      turn += 1; check(requests - before >= 15, `요청 ${requests - before}`); check($("tr[data-comins-row-data-index] td[data-comins-cell-column-id=name]")?.textContent, "행 없음");
      body().scrollTop = 0; await frames(4);
    },
  },
};

Object.assign(window, { __perf: {
  ready: false,
  async setup() { await ops[op]!.setup?.(); await frames(5); },
  async run(count: number) { for (let i = 0; i < count; i += 1) { if (burnMs) burn(); await ops[op]!.run(); } return true; },
  rect(selector: string) { const { x, y, width, height } = $(selector).getBoundingClientRect(); return { x: x + width / 2, y: y + height / 2 }; },
  order: () => [...document.querySelectorAll("tr[data-comins-row-data-index='0'] td")].map(td => td.getAttribute("data-comins-cell-column-id")).join(","),
} });
