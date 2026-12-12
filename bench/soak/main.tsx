import { useCallback, useMemo, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { createPortal } from "react-dom";
import { CominsTable, useCominsViewport, type CominsColumnFilterModel, type CominsLazyLoadRequest, type CominsRowId, type CominsTableColumn, type CominsTableRef, type CominsTreeNode, type CominsViewportRequest } from "../../src";
import { readTableStates, tableRoots } from "../app/fiber";
import "../../styles.css";

/** 한 문서에서 여섯 종류의 표를 계속 띄워 둔 채 오래 쓰는 화면. 조작은 러너가 실제 입력으로 보낸다. */
type Row = { id: string; name: string; age: number; role: string; city: string; note: string; [extra: string]: string | number };
const params = new URLSearchParams(location.hash.slice(1));
const ROWS = Number(params.get("rows") ?? 10_000), COLS = Number(params.get("cols") ?? 12);
const registry = params.get("registry") === "1", leak = params.get("leak") === "1";
// 100만 행에서는 열 수를 유지하되 행이 가진 필드 수를 줄여 브라우저의 힙 상한 안에 둔다.
const extras = Array.from({ length: Math.min(COLS - 6, Number(params.get("fields") ?? COLS)) }, (_, index) => `c${index}`);
const roles = ["admin", "editor", "viewer"];
const makeRows = (count: number, version: number, offset = 0): Row[] => Array.from({ length: count }, (_, i) => {
  const index = i + offset, mixed = (index * 7919 + version) % 100_003;
  const row: Row = { id: `r${index}`, name: `n${mixed}`, age: mixed % 90, role: roles[index % 3]!, city: `c${mixed % 500}`, note: `v${version}-${index}` };
  for (let extra = 0; extra < extras.length; extra += 1) row[extras[extra]!] = (mixed + extra) % 1000;
  return row;
});
const getRowId = (row: Row) => row.id;

type Entry = { ref: WeakRef<object>; kind: string };
let entries: Entry[] = [];
let seen = new WeakSet<object>();
const registered: Record<string, number> = {};
function track(kind: string, ...values: readonly object[]) {
  if (!registry) return;
  for (const value of values) if (!seen.has(value)) { seen.add(value); entries.push({ ref: new WeakRef(value), kind }); registered[kind] = (registered[kind] ?? 0) + 1; }
}
const sampled = (rows: readonly Row[]) => rows.filter((_, index) => index % Math.ceil(rows.length / 50) === 0);
// 양성 대조: 조작 한 번마다 작은 객체 하나를 놓지 않는다.
const leaked: object[] = [];

const small = (fields = ["name", "age"]): CominsTableColumn<Row>[] => fields.map(field => ({ field, label: field, width: 110, sort: true }));
const fill = { height: "100%" };
const api: Record<string, (value?: unknown) => unknown> = {};
let main: { current: CominsTableRef<Row> | null } = { current: null };

function Main() {
  const ref = useRef<CominsTableRef<Row>>(null);
  main = ref;
  const [rows, set] = useState(() => makeRows(ROWS, 0));
  const setRows = useCallback((next: Row[]) => { track("data", next); track("row", ...sampled(next)); set(next); }, []);
  const [model, setModel] = useState<CominsColumnFilterModel>([]);
  const [open, setOpen] = useState<string | null>(null);
  const [details, setDetails] = useState<CominsRowId[]>([]);
  const [hidden, setHidden] = useState(false);
  const [menu, setMenu] = useState<Row | null>(null);
  const columns = useMemo<CominsTableColumn<Row>[]>(() => {
    const next: CominsTableColumn<Row>[] = [
      { field: "name", id: "edit", label: "edit", width: 130, cell: { components: [{ type: "input", props: ({ value }: { value: unknown }) => ({ "aria-label": "edit", value: String(value) }) }] } } as CominsTableColumn<Row>,
      { field: "name", label: "name", width: 120, sort: true, filter: { kind: "text" }, cell: { tooltip: { render: ({ value }) => <span data-tip={String(value)}>{String(value)}</span> } } },
      { field: "age", label: "age", width: 110, sort: true, filter: { kind: "number" } },
      { field: "role", label: "role", width: 110, sort: true },
      ...(hidden ? [] : [{ field: "city", label: "city", width: 110, sort: true } as CominsTableColumn<Row>]),
      { field: "note", label: "note", width: 140 },
      ...Array.from({ length: COLS - 6 }, (_, index) => ({ field: extras[index % extras.length]!, id: `x${index}`, label: `c${index}`, width: 90, sort: true })),
    ];
    track("columns", next);
    return next;
  }, [hidden]);
  const groups = useMemo(() => [{ children: ["role", "note"], id: "info", label: "Info" }], []);
  api.replace = version => setRows(makeRows(ROWS, Number(version)));
  api.hide = () => setHidden(value => !value);
  api.calm = () => { setModel([]); setOpen(null); setDetails([]); setMenu(null); setHidden(false); ref.current!.clearSort(); };
  return (
    <section data-zone="main" data-rules={model.length} data-details={details.length} data-open={open ?? ""} data-version={rows[ROWS - 1]!.note.split("-")[0]}>
      <CominsTable cellSelection clipboard clipboardPaste fillHandle columnGroups={groups} columns={columns} data={rows} getRowId={getRowId} multiSort onChangeData={setRows} ref={ref} rowHeight={32} style={fill} virtualized
        columnFiltering={{ model, onChangeModel: setModel, onChangeOpenColumnId: setOpen, openColumnId: open }} expandedRowIds={details} onChangeExpandedRowIds={setDetails}
        rowDetail={{ render: ({ row }) => <div data-detail={String(row.id)} style={{ height: 80 }}>{row.data.note}</div> }} summary={{ columns: { age: "sum" } }}
        onContextMenuCell={({ event, row }) => { event.preventDefault(); setMenu(row.data); }} />
      {menu ? createPortal(<button data-menu onClick={() => setMenu(null)} style={{ position: "fixed", right: 8, top: 8, zIndex: 50 }} type="button">{menu.name}</button>, document.body) : null}
    </section>
  );
}

const makeTree = (version: number): CominsTreeNode<Row>[] => Array.from({ length: 40 }, (_, parent) => ({ item: makeRows(1, version, parent * 51)[0]!, expand: false, children: makeRows(50, version, parent * 51 + 1).map(item => ({ item })) }));
function Tree() {
  const ref = useRef<CominsTableRef<Row>>(null);
  const [nodes, set] = useState(() => makeTree(0));
  const columns = useMemo(() => small(), []);
  const change = (next: CominsTreeNode<Row>[]) => { track("tree", next); set(next); };
  api.tree = version => change(makeTree(Number(version)));
  api.fold = () => ref.current!.fold();
  return <section data-zone="tree" data-open={nodes.filter(node => node.expand).length}><CominsTable columns={columns} data={nodes} defaultExpandAll={false} getRowId={getRowId} onChangeData={change} ref={ref} style={fill} tree virtualized /></section>;
}

const rowGroups = roles.map(id => ({ id, label: id }));
function Grouped() {
  const [rows, setRows] = useState(() => makeRows(600, 0));
  const [expanded, setExpanded] = useState<CominsRowId[]>([]);
  const columns = useMemo(() => small(), []);
  api.grouped = version => { setRows(makeRows(600, Number(version))); setExpanded([]); };
  return <section data-zone="grouped" data-open={expanded.length}><CominsTable columns={columns} data={rows} getRowId={getRowId} onChangeData={setRows} style={fill} virtualized
    rowGrouping={{ aggregations: { age: "sum" }, expandedGroupIds: expanded, getGroupId: group => group.id, getRowGroupId: row => row.role, groups: rowGroups, onChangeExpandedGroupIds: setExpanded }} /></section>;
}

function Paged() {
  const [rows] = useState(() => makeRows(1000, 0));
  const [pageIndex, setPage] = useState(0);
  const columns = useMemo(() => small(), []);
  api.page = next => setPage(Number(next) % 20);
  return <section data-zone="paged" data-page={pageIndex}><CominsTable columns={columns} data={rows} getRowId={getRowId} pagination={{ pageIndex, pageSize: 50 }} style={fill} /></section>;
}

const LAZY_TOTAL = 2000, BATCH = 50;
function Lazy() {
  const [rows, setRows] = useState<Row[]>(() => makeRows(BATCH, 0));
  const columns = useMemo(() => small(), []);
  const load = useCallback(async ({ offset, signal }: CominsLazyLoadRequest) => {
    track("signal", signal);
    await new Promise(resolve => setTimeout(resolve, 15));
    if (signal.aborted) return;
    setRows(current => current.length === offset ? [...current, ...makeRows(BATCH, 0, offset)] : current);
  }, []);
  api.lazy = () => setRows(makeRows(BATCH, 0));
  return <section data-zone="lazy" data-rows={rows.length}><CominsTable columns={columns} data={rows} getRowId={getRowId} hasMoreRows={rows.length < LAZY_TOTAL} lazyLoad lazyLoadBatchSize={BATCH} onLazyLoad={load}
    pagination={{ pageIndex: 0, pageSize: LAZY_TOTAL }} style={fill} virtualized /></section>;
}

function Remote() {
  const [query, setQuery] = useState(0);
  const getRows = useCallback(async ({ startIndex, endIndex, signal }: CominsViewportRequest) => { track("signal", signal); await new Promise(resolve => setTimeout(resolve, 15)); return makeRows(endIndex - startIndex, query, startIndex); }, [query]);
  const viewport = useCominsViewport<Row>({ rowCount: 100_000, queryKey: String(query), getRows, blockSize: 50, cacheSize: 4 });
  track("viewport", viewport.data);
  const columns = useMemo(() => small(["name", "note"]), []);
  api.query = next => setQuery(Number(next));
  return <section data-zone="remote" data-query={query}><CominsTable {...viewport.tableProps} columns={columns} getRowId={getRowId} rowHeight={32} style={fill} /></section>;
}

// 입력 이벤트에서 그 결과가 그려진 다음 작업까지의 시간과 50ms가 넘는 작업을 잰다. 1분마다 비운다.
let latency: number[] = [], longTasks: number[] = [], from = 0;
const channel = new MessageChannel();
let waiting: number[] = [];
channel.port1.onmessage = () => { const now = performance.now(); for (const start of waiting) latency.push(Math.round((now - start) * 10) / 10); waiting = []; };
let scheduled = false;
const measure = (event: Event) => {
  waiting.push(event.timeStamp);
  if (scheduled) return;
  scheduled = true;
  requestAnimationFrame(() => { scheduled = false; channel.port2.postMessage(0); });
};
for (const type of ["pointerdown", "pointerup", "keydown", "wheel", "contextmenu"]) window.addEventListener(type, measure, { capture: true, passive: true });
new PerformanceObserver(list => { for (const entry of list.getEntries()) longTasks.push(Math.round(entry.duration)); }).observe({ entryTypes: ["longtask"] });

const $ = (selector: string) => document.querySelector<HTMLElement>(selector);
Object.assign(window, { __soak: {
  call: (name: string, value?: unknown) => { api[name]!(value); if (leak) leaked.push({ name, values: Array.from({ length: 24 }, (_, index) => index) }); },
  has: (selector: string) => Boolean($(selector)),
  attr: (selector: string, name: string) => $(selector)?.getAttribute(name) ?? null,
  text: (selector: string) => $(selector)?.textContent ?? null,
  rect(selector: string) { const box = $(selector)?.getBoundingClientRect(); return box && box.width ? { x: box.x + box.width / 2, y: box.y + box.height / 2, width: box.width, height: box.height } : null; },
  scroll(selector: string, top: number, left = 0) { const body = $(selector)!; body.scrollTop = top; body.scrollLeft = left; },
  fill: () => main.current!.fillSelection("down"),
  // 실제 OS 클립보드는 건드리지 않는다.
  paste(selector: string, text: string) { const clipboardData = new DataTransfer(); clipboardData.setData("text/plain", text); const target = $(selector)!; target.focus(); return !target.dispatchEvent(new ClipboardEvent("paste", { bubbles: true, cancelable: true, clipboardData })); },
  observe() { if (registry) for (const root of tableRoots(document.body)) { track("dom", root); for (const state of readTableStates(root)) track("state", state); } },
  longest() { const result = Math.max(0, ...longTasks.slice(from)); from = longTasks.length; return result; },
  drain() { from = 0; const result = JSON.stringify({ latency, longTasks }); latency = []; longTasks = []; return result; },
  // 시험 화면 자신이 마지막 표를 붙잡지 않게 한다.
  forget() { for (const name of Object.keys(api)) if (name !== "navigate" && name !== "tick") delete api[name]; main = { current: null }; },
  alive() { const alive: Record<string, number> = {}; entries = entries.filter(entry => entry.ref.deref()); for (const entry of entries) alive[entry.kind] = (alive[entry.kind] ?? 0) + 1; return JSON.stringify({ alive, registered }); },
} });

/** 한 문서 안에서 표 화면과 표 없는 화면을 오간다. */
function App() {
  const [shown, setShown] = useState(params.get("navigate") !== "1");
  const [tick, setTick] = useState(0);
  api.navigate = next => setShown(Boolean(next));
  // React는 직전 트리를 한 세대 보관하므로 빈 화면에서 한 번 더 그리게 한다.
  api.tick = () => setTick(value => (value + 1) % 10);
  return shown ? <div style={{ display: "grid", gap: 6, gridTemplateColumns: "repeat(5, 1fr)", gridTemplateRows: "520px 340px", width: 1500 }}>
    <style>{"section{min-width:0;min-height:0;overflow:hidden}[data-zone=main]{grid-column:1/-1}"}</style>
    <Main /><Tree /><Grouped /><Paged /><Lazy /><Remote />
  </div> : <main data-empty={tick}><input aria-label="focus reset" data-focus /></main>;
}
document.body.style.margin = "0";
createRoot(document.getElementById("root")!).render(<App />);
