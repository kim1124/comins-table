import { isRefProfile, startValueFilterRefConsumer } from "./value-filter-ref";
import { isOpenUiDataProfile, startOpenUiDataLifetime } from "./open-ui-data-lifetime";
import React, { Activity, StrictMode, useEffect, useLayoutEffect, useMemo, useState } from "react";
import { createRoot } from "react-dom/client";
import { CominsTable, createCominsTableTransferCoordinator, useCominsViewport, type CominsTableColumn, type CominsTableRef } from "comins-retention-source";
import "../../../styles.css";

type Row = { id: string; value: number };
type Group = { id: string };
type Cohort = { label: string; array: WeakRef<Row[]>; rows: WeakRef<Row>[]; groups: WeakRef<Group>[] };
const query = new URLSearchParams(location.search);
// auto-scroll은 자동 스크롤이 도는 동안 데이터를 교체하는 경우다. 검사가 끝날 때까지 끝에 닿지 않을 만큼 길다.
const autoScroll = query.has("auto-scroll");
const size = query.get("profile") === "large" ? 100000 : autoScroll ? 5000 : 30;
const tables = size === 100000 ? 2 : 1;
const lifecycle = { setups: 0, cleanups: 0 };
const strictDetails = query.has("lifecycle");
const expanded = ["A-0"];
const detail = { render: () => <div data-testid="strict-detail" style={{ height: 40 }}>Measured detail</div> };
const autoHeight = () => "auto" as const;
function lifecycleEffect() {
  lifecycle.setups++;
  return () => { lifecycle.cleanups++; };
}
let current: Row[] | null = null;
let previous: WeakRef<Row[]> | null = null;
let expected: WeakRef<Row[]> | null = null;
let dispatch: React.Dispatch<React.SetStateAction<Row[]>> | null = null;
let commit = 0;
let witness = false;
let pendingLabel = "A1";
let cohortLabel = "A1";
let cohorts: Cohort[] = [];
let deleted: WeakRef<Row>[] = [];
let currentReferences: WeakRef<Row>[] = [];
let currentArrayReference: WeakRef<Row[]> | null = null;
let control: object | null = {};
const controlRef = new WeakRef(control);
const columns: CominsTableColumn<Row>[] = [{ field: "id", label: "ID", width: 180 }, { field: "value", label: "Value", width: 180 }];
const getRowId = (row: Row) => row.id;
// 수명 경로 진단: paths는 imperative handle·폰트 감시·lazy load를, tree는 tree 표와 행 드래그를 켠다.
const lifetimePaths = query.has("paths");
// ref-removed는 소비자가 handle을 보유한 채 첫 교체부터 ref를 넘기지 않는 경우다.
const refRemoved = query.has("ref-removed");
const treeMode = query.has("tree");
// public은 데이터를 가진 소비자 컴포넌트가 공개 hook과 팩토리를 직접 한 번씩 호출하는 경우다.
const publicApi = query.has("public");
// features는 custom renderer, 펼친 행 상세, 행 드래그, 표 간 전송 연결을 한 표에 켠다.
const features = query.has("features");
const featureColumns: CominsTableColumn<Row>[] = [{ field: "id", label: "ID", width: 180, cell: { render: ({ value }) => <span data-testid="custom-cell">{String(value)}</span> } }, columns[1]!];
const featureExpanded = ["A-0", "B-0"];
const featureRowProps = { draggable: true };
// filter는 값 필터 팝업을 연 채로 데이터를 교체하는 경우다.
const filterOpen = query.has("filter");
const ignoreChange = () => undefined;
const filterColumns: CominsTableColumn<Row>[] = [{ field: "id", label: "ID", width: 180, filter: { kind: "text", mode: "values" } }, columns[1]!];
const columnFiltering = { model: [], openColumnId: "id", onChangeModel: ignoreChange, onChangeOpenColumnId: ignoreChange };
// lazy-pending은 lazy load 응답을 기다리는 동안 데이터를 교체하는 경우다.
const lazyPending = query.has("lazy-pending");
const pendingLazyLoad = new Promise<void>(() => undefined);
const startPendingLazyLoad = () => { document.body.dataset.lazyPending = "true"; return pendingLazyLoad; };
// column-groups는 열 그룹 이동과 크기 조절 중에 데이터를 교체하는 경우다.
const columnGroups = query.has("column-groups") ? [{ id: "pair", label: "Pair", children: ["id", "value"] }] : undefined;
// grouped는 행 드래그와 행 그룹 드래그 중에 데이터와 그룹을 함께 교체하는 경우다. 그룹 ID도 교체마다 바뀐다.
const grouped = query.has("grouped");
// group-table은 그룹 ID를 유지한 채 데이터와 그룹을 한 배치로 교체하는 그룹 표다. edited는 소비자가 받지 않은 화면 편집을 더한다.
const groupTable = query.has("group-table") || query.has("group-table-edited");
const getGroupId = (group: Group) => group.id;
const getDragRowGroupId = (row: Row) => `${row.id.split("-")[0]}-g${row.value < 2 ? 0 : 1}`;
const getTableRowGroupId = (row: Row) => Number(row.id.split("-")[1]) % 2 ? "odd" : "even";
const expandedGroupIds = ["even", "odd"];
const createGroups = (prefix: string): Group[] => groupTable ? [{ id: "even" }, { id: "odd" }]
  : grouped ? [{ id: `${prefix}-g0` }, { id: `${prefix}-g1` }] : [];
let currentGroups = createGroups("A");
let dispatchGroups: React.Dispatch<React.SetStateAction<Group[]>> | null = null;
const transferOptions = { onTransfer: () => undefined };
const viewportOptions = { rowCount: 0, queryKey: "retention", getRows: () => [] };
let retiredGroups: WeakRef<Group>[] = [];
let retiredGroupArrays: WeakRef<Group[]>[] = [];
let editedRows: WeakRef<Row>[] = [];
let editedArrays: WeakRef<Row[]>[] = [];
const recordEdit = (rows: Row[]) => {
  const source = new Set(current ?? []);
  editedArrays.push(new WeakRef(rows));
  for (const row of rows) if (!source.has(row)) editedRows.push(new WeakRef(row));
};
const countAlive = (references: WeakRef<object>[], live?: object | null) => references.reduce((sum, reference) => {
  const value = reference.deref();
  return sum + Number(value !== undefined && value !== live);
}, 0);
const handleRef: { current: CominsTableRef<Row> | null } = { current: null };
// 실제 consumer처럼 handle을 별도로 계속 보유한다. 언마운트 뒤에도 데이터가 남으면 안 된다.
let heldHandle: CominsTableRef<Row> | null = null;
const noRowHeight = () => undefined;
const resolveLazyLoad = () => Promise.resolve();
const treeDrag = {};
const createRows = (prefix: string) => Array.from({ length: size }, (_, index) => ({ id: `${prefix}-${index}`, value: index }));

function replaceGroups(next: Group[]) {
  if (next === currentGroups) return;
  const kept = new Set(next);
  retiredGroups.push(...currentGroups.filter(group => !kept.has(group)).map(group => new WeakRef(group)));
  retiredGroupArrays.push(new WeakRef(currentGroups));
  currentGroups = next;
  dispatchGroups!(next);
}

function replace(next: Row[], label: string, nextGroups = currentGroups) {
  // 데이터 자체를 controller history에 넣지 않는다. 직전 배열도 WeakRef로만 분류한다.
  if (current) {
    cohorts.push({ label: cohortLabel, array: new WeakRef(current), rows: current.map(row => new WeakRef(row)), groups: currentGroups.map(group => new WeakRef(group)) });
    previous = new WeakRef(current);
  }
  current = next;
  currentReferences = next.map(row => new WeakRef(row));
  currentArrayReference = new WeakRef(next);
  expected = new WeakRef(next);
  pendingLabel = label;
  dispatch!(next);
  replaceGroups(nextGroups);
}

function Consumer() {
  const [data, setData] = useState(() => current ?? (current = createRows("A")));
  if (currentReferences.length === 0) currentReferences = data.map(row => new WeakRef(row));
  currentArrayReference ??= new WeakRef(data);
  const [groups, setGroups] = useState(() => currentGroups);
  dispatch = setData;
  dispatchGroups = setGroups;
  // 계측 effect 자체가 최초 render Context의 data를 보유하지 않게 module scope에서 만든다.
  useEffect(lifecycleEffect, []);
  useLayoutEffect(() => {
    // 실제 consumer commit의 정확 배열 identity를 primitive 값으로만 노출한다.
    witness = data === current && (expected === null || data === expected.deref());
    commit++;
    cohortLabel = pendingLabel;
    document.body.dataset.commit = String(commit);
  }, [data]);
  if (publicApi) {
    // publicApi는 페이지가 열려 있는 동안 바뀌지 않으므로 hook 순서가 유지된다.
    useState(() => createCominsTableTransferCoordinator<Row>(transferOptions));
    useCominsViewport<Row>(viewportOptions);
  }
  const [coordinator] = useState(() => features ? createCominsTableTransferCoordinator<Row>(transferOptions) : null);
  const tableTransfer = useMemo(() => coordinator ? { coordinator, scope: "retention", tableId: "retention" } : undefined, [coordinator]);
  const rowGrouping = useMemo(() => grouped ? {
    getGroupId, getRowGroupId: getDragRowGroupId, groups, expandedGroupIds: groups.map(getGroupId), groupDraggable: true, onChangeGroups: setGroups,
  } : undefined, [groups]);
  const treeData = useMemo(() => treeMode ? [{ item: data[0]!, children: [{ item: data[1]! }] }, ...data.slice(2).map(item => ({ item }))] : null, [data]);
  useLayoutEffect(() => { if (lifetimePaths) heldHandle = handleRef.current ?? heldHandle; }, [data]);
  return <>{Array.from({ length: tables }, (_, index) => <section key={index} data-testid={`retention-table-${index}`} style={{ height: 260 }}>
    {groupTable
      ? <CominsTable data={data} onChangeData={recordEdit} columns={columns} getRowId={getRowId} clipboardPaste rowGrouping={{ groups, getGroupId, getRowGroupId: getTableRowGroupId, expandedGroupIds }} style={{ height: 260 }} />
      : lazyPending
      ? <CominsTable data={data} columns={columns} getRowId={getRowId} lazyLoad onLazyLoad={startPendingLazyLoad} hasMoreRows style={{ height: 260 }} />
      : filterOpen
      ? <CominsTable data={data} columns={filterColumns} getRowId={getRowId} columnFiltering={columnFiltering} style={{ height: 260 }} />
      : treeData
      ? <CominsTable tree data={treeData} onChangeData={nodes => setData(nodes.map(node => node.item))} columns={columns} getRowId={getRowId} treeRowDrag={treeDrag} style={{ height: 260 }} />
      : <CominsTable data={data} onChangeData={setData} columns={features ? featureColumns : columns} columnGroups={columnGroups} getRowId={getRowId} fillHandle={false} virtualized={size > 30} style={{ height: 260 }}
        expandedRowIds={strictDetails ? expanded : features ? featureExpanded : undefined} getRowDetailHeight={strictDetails ? autoHeight : undefined} rowDetail={strictDetails || features ? detail : undefined}
        {...(features ? { rowProps: featureRowProps, tableTransfer } : grouped || autoScroll ? { rowProps: featureRowProps, rowGrouping } : {})}
        {...(lifetimePaths && index === 0 ? { ref: refRemoved && commit > 0 ? null : handleRef, getRowHeight: noRowHeight, lazyLoad: true, onLazyLoad: resolveLazyLoad, hasMoreRows: false } : {})} />}
  </section>)}</>;
}
let changeVisibility: React.Dispatch<React.SetStateAction<boolean>> | null = null;
function ActivityConsumer() {
  const [visible, setVisible] = useState(true);
  changeVisibility = setVisible;
  return <Activity mode={visible ? "visible" : "hidden"}><Consumer /></Activity>;
}
const root = createRoot(document.getElementById("app")!);
const refProfile = query.get("profile");
if (refProfile === "row-data-retirement") void import("./row-data-retirement").then(({ startRowDataRetirementConsumer }) => startRowDataRetirementConsumer(root));
else if (isRefProfile(refProfile)) Object.assign(window, { valueFilterRef: startValueFilterRefConsumer(root, refProfile) });
else if (isOpenUiDataProfile(refProfile)) Object.assign(window, { openUiData: startOpenUiDataLifetime(root, refProfile) });
else root.render(query.has("activity") ? <ActivityConsumer /> : query.has("strict") ? <StrictMode><Consumer /></StrictMode> : <Consumer />);

const controller = {
  hide() { changeVisibility?.(false); },
  show() { changeVisibility?.(true); },
  lifecycle: () => ({ ...lifecycle }),
  status: () => ({ commit, witness, size: current?.length ?? 0, tables, label: cohortLabel, fillDisabled: true }),
  replace(prefix: string, label: string) { replace(createRows(prefix), label, createGroups(prefix)); },
  fresh(label: string, copyRows = true) {
    replace(current!.map(row => copyRows ? { ...row } : row), label, currentGroups.map(group => copyRows ? { ...group } : group));
  },
  deleteHalf() {
    deleted = current!.filter((_, index) => index % 2 === 0).map(row => new WeakRef(row));
    replace(current!.filter((_, index) => index % 2 !== 0), "partial-delete");
  },
  releaseControl() { control = null; },
  // 이전 그룹 배열은 이전 데이터 배열처럼 직전 한 세대만 따로 센다.
  inspectGroups() {
    const previousArray = retiredGroupArrays.at(-1)?.deref() ?? null;
    return { retired: retiredGroups.length, groups: countAlive(retiredGroups), arrays: countAlive(retiredGroupArrays, previousArray), previousArray: previousArray !== null,
      edits: editedArrays.length, editedRows: countAlive(editedRows), editedArrays: countAlive(editedArrays) };
  },
  handleHeld: () => heldHandle !== null,
  // prune이 false면 죽은 cohort를 남겨 이후 검사에서 같은 cohort를 다시 볼 수 있다.
  inspect({ prune = true }: { prune?: boolean } = {}) {
    const liveRows = new Set(current ?? []);
    const liveGroups = new Set(currentGroups);
    const prior = previous?.deref();
    const results = cohorts.map(cohort => {
      let obsoleteRows = 0, currentRows = 0;
      for (const reference of cohort.rows) {
        const row = reference.deref();
        if (row) { if (liveRows.has(row)) currentRows++; else obsoleteRows++; }
      }
      const array = cohort.array.deref();
      const obsoleteGroups = cohort.groups.filter(reference => {
        const group = reference.deref();
        return group && !liveGroups.has(group);
      }).length;
      return { label: cohort.label, total: cohort.rows.length, obsoleteRows, currentRows, obsoleteGroups,
        obsoleteArray: Boolean(array && array !== current && array !== prior), previousArray: Boolean(array && array === prior) };
    });
    const result = { cohorts: results, deletedAlive: deleted.reduce((sum, ref) => sum + Number(Boolean(ref.deref())), 0),
      currentAlive: currentReferences.reduce((sum, ref) => sum + Number(Boolean(ref.deref())), 0),
      currentArrayAlive: Boolean(currentArrayReference?.deref()),
      controlAlive: Boolean(controlRef.deref()) };
    // 전수 검사한 dead cohort의 wrapper는 매 회차 버려 계측 메모리의 무한 증가를 방지한다.
    if (prune) cohorts = cohorts.filter((_, index) => {
      const item = results[index]!;
      return item.obsoleteRows > 0 || item.obsoleteGroups > 0 || item.currentRows > 0 || item.obsoleteArray || item.previousArray;
    });
    return result;
  },
  unmount() {
    if (current) cohorts.push({ label: "unmounted-current", array: new WeakRef(current), rows: currentReferences, groups: currentGroups.map(group => new WeakRef(group)) });
    retiredGroups.push(...currentGroups.map(group => new WeakRef(group)));
    retiredGroupArrays.push(new WeakRef(currentGroups));
    root.unmount();
    changeVisibility = null;
    dispatch = null; dispatchGroups = null; currentGroups = []; current = null; expected = null; previous = null; currentReferences = [];
  },
};
Object.assign(window, { retention: controller });
export type RetentionController = typeof controller;
