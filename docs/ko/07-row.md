# Row

[문서 홈](../README.md) · [한글 가이드](README.md) · [English](../user/07-row.md) · [Row](http://127.0.0.1:4002/examples/row) · [Context Menu](http://127.0.0.1:4002/examples/context-menu)

Row interaction은 React event prop으로 받는다. 이벤트 payload는 `event`, `row`, `index`를 포함한다.

<!-- comins-doc-example: row-events -->
```tsx
<CominsTable
  columns={[{ field: "name", label: "Name" }]}
  data={data}
  getRowId={(row) => row.id}
  onClickRow={({ row }) => console.log("click", row.id, row.index)}
  onContextMenuRow={({ event, row }) => {
    event.preventDefault();
    openMenu(row.id);
  }}
  onDoubleClickRow={({ row }) => console.log("double", row.id)}
  onKeyDownRow={({ event, row }) => console.log(event.key, row.id)}
  rowProps={{
    className: (row) => (row.role === "Owner" ? "row-owner" : undefined),
    disabled: (row) => row.locked === true,
    draggable: (row) => row.locked !== true,
    style: (row) => (row.active ? { background: "#2f0f5f" } : undefined),
  }}
/>
```

기본 `clipboard={false}`의 Row copy/paste는 focused row에서 `Ctrl+C`, `Ctrl+V`로 동작하며 paste mode는 `insert-after`다.
Row 위치 이동은 cell range drag와 충돌하지 않도록 첫 번째 cell 안의 Row drag handle을 기준으로 수행한다.

## Row Drag lifecycle

`onBeforeRowDrag`, `onRowDrag`, `onAfterDragRow`는 `onChangeData` 또는 Cross-Table Coordinator의 model 소유권을 변경하지 않고 handle gesture를 관찰하고 제어한다.

- `onBeforeRowDrag(payload)`는 pointer listener 등록 전에 실행한다. `false`를 반환하면 gesture를 시작하지 않으며 이후 callback도 호출하지 않는다.
- `onRowDrag(payload)`는 raw pointer move마다 실행하지 않고 `CominsRowDragTarget`의 identity 또는 validity가 바뀔 때만 실행한다. Row에서 같은 Table의 Header나 빈 영역으로 나가면 `valid: false`인 target을 알리고, 그곳에서 drag가 끝나면 `onAfterDragRow`도 같은 target을 전달한다.
- `onAfterDragRow(payload)`는 시작된 gesture마다 정확히 한 번 실행하며 `CominsRowDragResult` (`moved`, `cancelled`, `rejected`)와 `CominsRowDragReason` (`drop`, `unchanged`, `invalid-target`, `duplicate-id`, `escape`, `blur` 등)을 전달한다.
- `data`를 교체해도 drag는 계속된다. 끌던 Row가 `data`에서 사라지면 `result: "cancelled"`, `reason: "stale-target"`으로 즉시 취소한다. 정렬, 접힌 Group, pagination, 가상화, filter 때문에 화면에서만 빠진 Row는 취소하지 않는다.

`CominsBeforeRowDragPayload`, `CominsRowDragPayload`, `CominsAfterDragRowPayload`는 typed source Row, 선택적인 source Group/Table identity, pointer event와 target identity를 유지한다. 같은 Table, 다른 Group, Cross-Table Row gesture가 같은 lifecycle 계약을 사용하지만 Cross-Table model 변경은 계속 Coordinator가 소유한다.

`onRowDrag`와 `onAfterDragRow`는 항상 최신 render의 callback을 호출하고, `row`는 drag를 시작할 때의 Row가 아니라 현재 Row다. Row가 사라졌으면 `row`는 마지막 값이다. `row.index`는 모든 page를 통틀어 센 위치다. 접힌 Group이나 filter로 끌던 Row가 빠져 있는 동안에는 마지막으로 보이던 위치를 유지한다.

새 `data`가 화면에 모두 반영되기 전에 놓으면 `result: "rejected"`, `reason: "stale-target"`으로 끝날 수 있다. render마다 새 배열을 넘기면 내용이 같아도 새 `data`로 보므로, Row가 바뀌지 않았으면 같은 배열 참조를 유지한다.

`getRowId`가 없으면 `data` 안의 위치가 Row ID이므로 중간 Row가 삭제된 것을 알 수 없다. 이때 drag는 그 위치로 옮겨 온 Row로 계속된다. drag 중에 `data`가 바뀔 수 있으면 `getRowId`를 지정한다.

## rowProps.draggable

`rowProps.draggable`은 0.1.11부터 기본값이 `false`입니다. `true` 또는 Row별로 `true`를 반환하는 함수를 지정하면 핸들을 표시하고 이동을 활성화합니다. 비활성·잠금·미지원 Row에는 핸들을 표시하지 않습니다.
`rowProps.disabled`는 row와 cell interaction 전체를 차단하고, `rowProps.draggable`은 row 이동 gesture만 차단한다.
비활성 row의 기본 배경과 글자색은 theme CSS 변수 `--comins-table-row-disabled-background`, `--comins-table-row-disabled-color`로 조정한다.

<!-- comins-doc-example: row-availability -->
```tsx
<CominsTable
  columns={columns}
  data={data}
  getRowId={(row) => row.id}
  rowProps={{
    disabled: (row) => row.status === "archived",
    draggable: (row) => row.status !== "locked",
  }}
/>
```

## setMoveTargetRow

`setMoveTargetRow(targetIdx, sourceIdx)`는 현재 화면에 보이는 row index 기준으로 source row를 target 위치로 이동한다.
sort가 적용된 상태에서는 sort를 해제한 뒤 이동 결과를 data 순서에 반영한다.
pagination을 사용하는 비가상 테이블에서 두 index는 현재 페이지 기준으로 0부터 시작하며 다른 페이지의 Row 순서는 유지한다. 가상화 테이블은 정렬된 전체 Row의 위치를 사용한다. 어느 한쪽이라도 이 범위를 벗어나거나, Table이 새 `data`를 받았지만 아직 적용하지 않았으면 아무 동작도 하지 않는다.

<!-- comins-doc-example: move-row -->
```tsx
function MovableTable({ rows }: { rows: PersonRow[] }) {
  const tableRef = useRef<CominsTableRef<PersonRow>>(null);
  const [data, setData] = useState(rows);

  return (
    <>
      <button type="button" onClick={() => tableRef.current?.setMoveTargetRow(2, 0)}>
        첫 번째 행을 세 번째 위치로 이동
      </button>
      <CominsTable
        ref={tableRef}
        columns={[{ field: "name", label: "Name" }]}
        data={data}
        getRowId={(row) => row.id}
        onChangeData={setData}
      />
    </>
  );
}
```

[`/api/ref`](http://127.0.0.1:4002/api/ref) live 예제는 `setMoveTargetRow(2, 0)`이 active sort를 해제하고 visible Row 이동 결과를 controlled `onChangeData`로 반영하는 흐름을 보여준다.

기본 `rowSelectionOnClick={true}`의 선택 기준:

- 최초 렌더링 시 row selection은 없다.
- 일반 click은 단일 row를 선택한다.
- `Ctrl` 또는 `Cmd` click은 row 선택을 toggle한다.
- `Shift` click은 마지막 active row부터 클릭한 row까지 visible range를 선택한다.
- Sort 이후에도 selection은 row id 기준으로 유지된다.
- `data` 교체로 row ID의 순서가 바뀌면 selection은 초기화된다. ID와 순서가 같으면 유지된다.
- 이미 선택된 row를 우클릭하면 현재 단일/다중 selection을 유지한다.
- 선택되지 않은 row를 우클릭하면 해당 row를 단독 선택한다. Cell context menu도 같은 Row 정책을 적용한 뒤 Cell focus를 갱신한다.
- 선택 row에는 `data-selected-row="true"`와 `comins-row-selected` class가 적용된다.
- 기본 playground 스타일은 선택 row의 `tr`에 COMINS mint 배경색을 적용하고, `td` 배경은 투명하게 둔다.
- Row styling playground는 `rowProps.className`과 `rowProps.style.background`를 함께 사용해 기본 테마와 확실히 다른 배경, 글자색, font, border를 보여준다.
- Context menu 예제는 선택한 row/cell data object와 선택 0/1/N에 따른 조회·추가·수정·삭제 활성화 상태를 보여준다.
- Row drag handle은 Row 이동 전용 gesture이며, 같은 column의 cell drag는 range selection으로만 처리한다.

## Playground Context Menu 0/1/N matrix

| 선택 Row 수 | 조회 (View) | 추가 (Create) | 수정 (Update) | 삭제 (Delete) |
| ---: | :---: | :---: | :---: | :---: |
| 0 | 활성 | 활성 | 비활성 | 비활성 |
| 1 | 활성 | 활성 | 활성 | 활성 |
| N | 활성 | 활성 | 비활성 | 활성 |

메뉴 실행 결과는 Playground Alert에 표시됩니다. Create는 새 Row를 추가하고 Delete는 선택한 Row를 예제 데이터에서 삭제합니다. View와 Update는 선택한 동작을 안내합니다.

Playground 검증 기준:

- `Tr Row 예제`는 row click, double click, context menu, keyboard event가 각각 어떤 callback을 발생시키는지 inline Alert로 보여준다.
- Row drag 중에는 이동할 위치를 보여주는 placeholder를 표시한다.
- Row drag 검증은 drag handle을 source로 사용하고, cell drag가 row reorder로 해석되지 않는지 함께 확인한다.
- Selection 검증은 내부 state가 아니라 `tr`의 DOM attribute와 computed CSS를 기준으로 한다.
- Row selection 관련 작업은 initial no-selection, single selection, Ctrl/Cmd toggle, Shift range, sort 후 유지, data 교체 시 초기화를 각각 증거로 남긴다.
- 사용자가 selection 색상 또는 초기화 문제를 지적한 경우 browser proof에는 selected row의 `data-selected-row`, `background-color`, 관련 event 결과를 포함한다.

`columnFiltering`을 설정하면 일부만 보일 수 있는 projection에서 이동 의미가 모호하므로 Row Drag와 `setMoveTargetRow`를 비활성화한다. 지원되는 Row Grouping 결합의 Group Drag는 별도 Group-model operation으로 유지한다.

`rowSelectionOnClick={false}`이면 Cell 조작 중에도 Row 선택을 유지합니다. `getSelectedRows`, `getSelectedCells`, `getSelection`으로 Row 데이터·Cell 값·선택 ID를 각각 조회합니다. Viewport 선택 setter는 절대 인덱스를 받고 미로딩 Row를 건너뛰며 Row 이동은 지원하지 않습니다. [Selection](10-selection.md)을 참고합니다. Tree 이동은 별도 `treeRowDrag` 설정과 Tree lifecycle payload 타입을 사용하며 [Tree Grid](17-tree-grid.md)에 설명합니다.

Row 또는 Group을 현재 보이는 Table의 위·아래 가장자리로 드래그하면 해당 Table이 자동 스크롤됩니다. 가상화된 Row가 새로 표시될 때도 드롭 대상을 다시 계산하며, 드롭 또는 취소하면 스크롤을 중단합니다. 데이터 기반의 고정 Row ID를 사용합니다. 일반 Row의 내부 이동에는 `onChangeData`가 필수가 아니며, 옵션만 바뀌는 렌더링에서는 이동 순서를 유지합니다. 외부 상태 동기화가 필요할 때 콜백을 연결하며, 새로운 `data` 배열을 전달하면 내부 데이터를 교체합니다. Viewport Datasource는 Row Drag를 지원하지 않습니다.
