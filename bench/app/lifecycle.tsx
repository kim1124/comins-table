import { useEffect, useMemo, useRef, useState } from "react";
import { CominsTable, createCominsTableTransferCoordinator, type CominsRowId, type CominsTableColumn, type CominsTableRef, type CominsTableTransferResult } from "../../src";
import { getRowId, makeRows, Page, useRows, type Row } from "./common";
import { onRetire } from "./inject";
import { observeTables, registerMount, track } from "./probe";

const height = { height: 480 };
const plain = (fields = ["name", "age", "role"]): CominsTableColumn<Row>[] => fields.map(field => ({ field, label: field, width: 180, sort: true }));

export function LoadingPage() {
  const own = useRows(30);
  const [mode, setMode] = useState<"ready" | "refetch" | "initial" | "empty">("initial");
  const columns = useMemo(() => plain(), []);
  return (
    <Page own={own} state={{ mode }} acts={{ ready: () => setMode("ready"), refetch: () => setMode("refetch"), empty: () => setMode("empty"), initial: () => setMode("initial") }}>
      <CominsTable columns={columns} data={mode === "ready" || mode === "refetch" ? own.rows : []} emptyContent={{ render: () => <span data-empty>none</span> }} getRowId={getRowId}
        loading={mode === "initial" || mode === "refetch"} loadingContent={{ render: () => <span data-loading>wait</span> }} persistHeaderWhenEmpty ref={own.ref} skeletonRowCount={5} style={height} />
    </Page>
  );
}

/** 소비자가 배열을 교체하는 추가·수정·삭제. */
export function CrudPage() {
  const own = useRows(200);
  const [step, setStep] = useState(0);
  const columns = useMemo(() => plain(), []);
  const run = (next: Row[]) => { own.setRows(next); setStep(value => value + 1); };
  return (
    <Page own={own} state={{ step, count: own.rows.length }} acts={{
      add: () => run([...makeRows(50, "new"), ...own.rows]), update: () => run(own.rows.map(row => ({ ...row, name: `${row.name}*` }))),
      remove: () => run(own.rows.filter((_, index) => index % 2)), replace: () => run(makeRows(300, "x")),
    }}>
      <CominsTable columns={columns} data={own.rows} getRowId={getRowId} onChangeData={own.setRows} ref={own.ref} style={height} virtualized />
    </Page>
  );
}

// copySelection이 사용자의 OS 클립보드를 건드리지 않도록 쓰기를 가로챈다.
const clipboardStub = { writeText: async () => {}, readText: async () => "" };
export function RefApiPage() {
  const own = useRows(30);
  const [log, setLog] = useState("");
  const columns = useMemo(() => plain(), []);
  useEffect(() => {
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: clipboardStub });
  }, []);
  const api = () => own.ref.current!;
  return (
    <Page own={own} state={{ log, first: own.rows[0]!.id, filled: own.rows[1]!.name }} acts={{
      select: () => { api().setSelectedRows([0, 1, 2]); setLog("select"); },
      copy: () => { void api().copySelection("rows").then(text => setLog(`copy:${text ? "ok" : "none"}`)); },
      fill: () => setLog(`fill:${api().fillSelection("down")}`),
      move: () => { api().setMoveTargetRow(2, 0); setLog("move"); },
      layout: () => { const value = api().getColumnLayout(); api().setColumnLayout({ ...value, order: [...value.order].reverse() }); setLog("layout"); },
      sort: () => { api().setSortModel([{ columnId: "age", direction: "desc" }]); setLog(`sort:${api().getSortModel().length}`); },
      clear: () => { api().clearSort(); setLog("clear"); },
      blur: () => setLog(`blur:${(api() as { releaseFocus?: () => boolean }).releaseFocus?.() ?? "none"}`),
    }}>
      <CominsTable cellSelection clipboard clipboardPaste columns={columns} data={own.rows} fillHandle getRowId={getRowId} onChangeData={own.setRows} pagination={{ pageIndex: 0, pageSize: 30 }} ref={own.ref} rowSelectionOnClick={false} style={height} />
    </Page>
  );
}

const themes = ["basic", "dark", "excel"];
export function ThemePage() {
  const own = useRows(100);
  const [theme, setTheme] = useState(0);
  const [size, setSize] = useState(480);
  const [header, setHeader] = useState(true);
  const columns = useMemo(() => plain(), []);
  return (
    <Page own={own} state={{ theme, size, header }} acts={{ theme: () => setTheme(value => (value + 1) % 3), size: () => setSize(value => value === 480 ? 300 : 480), header: () => setHeader(value => !value) }}>
      <div style={{ height: size, width: size + 200 }}>
        <CominsTable className={`c-${theme}`} columns={columns} data={own.rows} getRowId={getRowId} ref={own.ref} rowHeight={theme ? 32 : 36} showHeader={header} virtualized
          theme={{ className: `comins-table-theme--${themes[theme]}`, density: theme ? "compact" : "comfortable", style: { "--comins-table-row-height": theme ? "32px" : "36px" } as React.CSSProperties }} />
      </div>
    </Page>
  );
}

/** 긴 목록의 자동 스크롤, Escape 취소, 생명주기 콜백. */
export function RowDragPage() {
  const own = useRows(2000);
  const [log, setLog] = useState("");
  const columns = useMemo(() => plain(), []);
  return (
    <Page own={own} state={{ log, first: own.rows[0]!.id }}>
      <CominsTable columns={columns} data={own.rows} getRowId={getRowId} onAfterDragRow={payload => { track("payload", payload); setLog(`${payload.result}:${payload.reason}`); }} onBeforeRowDrag={({ row }) => row.id !== "r1"}
        onChangeData={own.setRows} onRowDrag={payload => track("payload", payload)} ref={own.ref} rowProps={{ draggable: true }} style={height} virtualized />
    </Page>
  );
}

type Group = { id: string };
const getGroupId = (group: Group) => group.id;
// 앱 전역에서 하나만 만드는 coordinator. 표가 떠나면 등록이 풀려야 한다.
let handler: ((result: CominsTableTransferResult<Row, Group>) => void) | undefined;
const shared = createCominsTableTransferCoordinator<Row, Group>({ onTransfer: result => handler?.(result) });
export function SharedTransferPage() {
  const own = useRows(6, "a");
  const right = useRef<CominsTableRef<Row>>(null);
  const [rightRows, setRightRows] = useState<Row[]>(() => [...makeRows(6, "b"), { ...makeRows(1, "a")[0]!, name: "dup" }]);
  const [groups, setGroups] = useState<Record<string, Group[]>>({ left: [{ id: "east" }, { id: "west" }], right: [{ id: "east" }, { id: "west" }, { id: "extra" }] });
  const [rejected, setRejected] = useState(0);
  const columns = useMemo(() => plain(["name", "region"]), []);
  useEffect(() => {
    handler = result => {
      track("transfer", result);
      for (const side of [result.source, result.target]) { (side.tableId === "left" ? own.setRows : setRightRows)(side.data); setGroups(current => ({ ...current, [side.tableId]: side.groups ?? [] })); }
    };
    return () => { handler = undefined; };
  }, []);
  const transfer = (tableId: string) => ({ coordinator: shared, scope: "shared", tableId, resolveConflict: () => { setRejected(value => value + 1); return "reject" as const; }, rejectionFeedback: { duration: 60_000, tooltip: { render: () => <span data-rejected>dup</span> } } });
  const grouping = (side: string) => ({ expandedGroupIds: ["east", "west", "extra"], getGroupId, getRowGroupId: (row: Row) => row.region, groupDraggable: true, groups: groups[side]!, onChangeGroups: (next: Group[]) => setGroups(current => ({ ...current, [side]: next })), setRowGroupId: ({ row, toGroupId }: { row: Row; toGroupId: CominsRowId }) => ({ ...row, region: String(toGroupId) }) });
  return (
    <Page own={own} state={{ left: own.rows.length, right: rightRows.length, rejected: rejected > 0, groups: groups.left!.length }}>
      <div className="bench-split">
        <section data-table="left"><CominsTable columns={columns} data={own.rows} getRowId={getRowId} onChangeData={own.setRows} ref={own.ref} rowGrouping={grouping("left")} rowProps={{ draggable: true }} tableTransfer={transfer("left")} /></section>
        <section data-table="right"><CominsTable columns={columns} data={rightRows} getRowId={getRowId} onChangeData={setRightRows} ref={right} rowGrouping={grouping("right")} rowProps={{ draggable: true }} tableTransfer={transfer("right")} /></section>
      </div>
    </Page>
  );
}

/** 표를 unmount하지 않고 계속 쓰는 화면. 한 사이클이 데이터 한 세대이며 이전 세대가 풀려야 한다. */
export function PersistentPage() {
  const container = useRef<HTMLElement>(null);
  const ref = useRef<CominsTableRef<Row>>(null);
  const [generation, setGeneration] = useState(0);
  const rows = useMemo(() => makeRows(500, `g${generation}-`), [generation]);
  const [details, setDetails] = useState<CominsRowId[]>([]);
  const [touch, setTouch] = useState(0);
  const columns = useMemo<CominsTableColumn<Row>[]>(() => [...plain(), { field: "region", id: `region-${generation}`, label: "region", width: 160 }], [generation]);
  useEffect(() => {
    const retire = registerMount(container.current!, { data: [rows], row: rows.filter((_, index) => index % 50 === 0), column: [columns] }, false);
    return () => { onRetire(container.current ?? document.body, rows[0]!); retire(); };
  }, [generation]);
  useEffect(() => observeTables(container.current!));
  return (
    <main data-details={details.length} data-generation={generation} data-page="feature" ref={container}>
      <div className="bench-acts"><button data-act="next" onClick={() => { ref.current!.clearSort(); setDetails([]); setGeneration(value => value + 1); }} type="button">next</button><button data-act="touch" data-touch={touch} onClick={() => setTouch(value => (value + 1) % 10)} type="button">touch</button></div>
      <CominsTable cellSelection columns={columns} data={rows} expandedRowIds={details} getRowHeight={() => "auto"} getRowId={getRowId} onChangeExpandedRowIds={setDetails} ref={ref}
        rowDetail={{ render: ({ row }) => <div style={{ height: 90 }}>{row.data.name}</div> }} style={height} virtualized />
    </main>
  );
}
