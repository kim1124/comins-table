import { useLayoutEffect, useState } from "react";
import type { Root } from "react-dom/client";
import { CominsTable, type CominsColumnFilterModel, type CominsTableColumn, type CominsValueFilterPanelRenderParams } from "comins-retention-source";

// 열린 사용자 정의 필터 패널이나 Fill 메뉴가 있는 채로 data를 교체하고 언마운트한다.
// 행 수명은 WeakRef로만 관찰하고, 애플리케이션 소유 참조는 교체·언마운트 때 비운다.
type Generation = "A" | "B";
type Row = { id: string; status: string; generation: Generation };
// B에만 있는 상태 값으로 표와 열린 패널이 새 행을 화면에 반영했는지 구분한다.
const createRows = (generation: Generation) => Array.from({ length: 1000 }, (_, index): Row => ({ id: `open-ui-${index}`, status: index % 2 ? "Blocked" : generation === "A" ? "Ready" : "Ready B", generation }));
const getRowId = (row: Row) => row.id;
const ignore = () => undefined;

let owned: Row[] | null = null;
let dispatch: ((rows: Row[]) => void) | null = null;
let commits = 0;
// 진단 전 교정: 강하게 보유한 표본이 살아 있고, 해제 뒤 같은 GC 절차에서 사라지는지 먼저 확인한다.
let calibrationHeld: object | null = null;
let calibrationRef: WeakRef<object> | null = null;
let finalArray: WeakRef<Row[]> | null = null;
let modelChanges = 0;
const cohorts: Record<Generation, { array: WeakRef<Row[]> | null; rows: WeakRef<Row>[] }> = { A: { array: null, rows: [] }, B: { array: null, rows: [] } };
function own(rows: Row[], generation: Generation) {
  owned = rows;
  cohorts[generation] = { array: new WeakRef(rows), rows: rows.map(row => new WeakRef(row)) };
}
function countCommit() { commits++; }

// 기본 패널 대신 소비자가 렌더한 요소. 검색, 옵션 체크, custom select-all 요소를 실제로 조작한다.
function renderCustomPanel(panel: CominsValueFilterPanelRenderParams<Row>) {
  return <section data-testid="custom-filter-panel">
    <input {...panel.getSearchInputProps()} />
    <div {...panel.getSelectAllProps({ element: "custom" })} data-testid="custom-select-all">Toggle matching values</div>
    <ul>{panel.visibleOptions.map(option => <li key={option.id} {...panel.getOptionContainerProps(option)}>
      <input {...panel.getOptionProps(option)} />{panel.renderOption(option)}
    </li>)}</ul>
    <button {...panel.getClearProps()}>Clear</button>
  </section>;
}
const filterColumns: CominsTableColumn<Row>[] = [{ id: "status", field: "status", label: "Status", filter: { kind: "text", mode: "values", panel: { render: renderCustomPanel } } }];
function CustomFilterConsumer() {
  const [data, setData] = useState(() => owned!);
  const [model, setModel] = useState<CominsColumnFilterModel>([]);
  dispatch = setData;
  useLayoutEffect(countCommit, [data]);
  return <CominsTable data={data} columns={filterColumns} getRowId={getRowId}
    columnFiltering={{ model, openColumnId: "status", onChangeModel: next => { modelChanges++; setModel(next); }, onChangeOpenColumnId: ignore }} />;
}

const fillColumns: CominsTableColumn<Row>[] = [{ id: "status", field: "status", label: "Status", width: 180 }, { id: "id", field: "id", label: "ID", width: 180 }];
function FillMenuConsumer() {
  const [data, setData] = useState(() => owned!);
  dispatch = setData;
  useLayoutEffect(countCommit, [data]);
  return <CominsTable data={data} onChangeData={setData} columns={fillColumns} getRowId={getRowId} cellSelection fillHandle rowSelectionOnClick={false} virtualized style={{ height: 280 }} />;
}

const consumers = { "custom-filter-panel": CustomFilterConsumer, "fill-menu": FillMenuConsumer };
export type OpenUiDataProfile = keyof typeof consumers;
export const isOpenUiDataProfile = (value: string | null): value is OpenUiDataProfile => value !== null && Object.hasOwn(consumers, value);

const alive = (rows: WeakRef<Row>[]) => rows.reduce((count, row) => count + Number(Boolean(row.deref())), 0);
export function startOpenUiDataLifetime(root: Root, profile: OpenUiDataProfile) {
  own(createRows("A"), "A");
  const Consumer = consumers[profile];
  root.render(<Consumer />);
  return {
    // 같은 ID의 새 행 객체로 교체한다.
    replace() { own(createRows("B"), "B"); dispatch!(owned!); },
    // React가 직전 화면을 보관하는 한 세대를 넘기려고 같은 행으로 화면을 한 번 더 갱신한다.
    settle() { owned = [...owned!]; finalArray = new WeakRef(owned); dispatch!(owned); },
    holdCalibration() { calibrationHeld = { rows: createRows("A") }; calibrationRef = new WeakRef(calibrationHeld); },
    releaseCalibration() { calibrationHeld = null; },
    inspect: () => ({ commits, modelChanges,
      aliveA: alive(cohorts.A.rows), arrayA: Boolean(cohorts.A.array?.deref()),
      aliveB: alive(cohorts.B.rows), arrayB: Boolean(cohorts.B.array?.deref()), arrayFinal: Boolean(finalArray?.deref()),
      calibration: Boolean(calibrationRef?.deref()) }),
    unmount() {
      root.unmount();
      owned = null;
      dispatch = null;
    },
  };
}
export type OpenUiDataLifetimeController = ReturnType<typeof startOpenUiDataLifetime>;
