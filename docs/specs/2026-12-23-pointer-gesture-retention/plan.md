# B2 수정 계획

## 등급과 검토 상태

중대(공통 모듈, 전역 리스너, 메모리 수명). 설계는 Opus가 했다. Codex 교차 검증은 2026-12-27 이후로 미검토다. 줄 번호는 `19e53bd` 기준이다.

## 유지관리자 결정(2026-12-24)

- Q1: 그룹 드래그 중 원본 그룹이 사라지면 즉시 취소한다. 알림은 보내지 않는다.
- Q2: 그룹 드래그 중 바뀐 `onChangeGroups`를 호출한다.
- Q3: 놓는 순간 표가 새 `data`를 받았지만 아직 조정하지 않았으면 그룹 없는 표에서도 행 이동을 취소한다(`rejected`/`stale-target` 한 번). 그룹 없는 표의 표 간 드롭은 원본과 대상이 새 행을 모두 그릴 때까지 취소한다. 드래그 중에 바뀐 `data`를 이미 그렸으면 드래그를 이어 간다.
- Q4: 그룹 없는 표가 새 `data`를 받았지만 아직 조정하지 않았으면 채우기, 붙여넣기, `setMoveTargetRow`도 적용하지 않고 새 `data`를 보존한다. 결과는 그룹 표와 같다(`fillSelection`은 `false`, 나머지는 무동작).
  - 한계: 새 `data`를 받는 커밋에서 표보다 앞선 형제의 layout cleanup이나 insertion effect가 부른 호출은 막지 못한다. 표가 막기 시작하기 전에 실행되기 때문이다.
- Q5: 셀 `input`도 같은 순간의 Enter·blur는 행에 적용하지 않고 새 `data`를 보존한다. `onChange`/`onValueChange`는 그대로 호출한다.
- Q6: Tree 행 이동은 표가 새 트리를 반영하기 전에 놓으면 `cancelled`/`stale-target`으로 끝낸다. 보이는 행이 같은 새 트리·Viewport snapshot이 도착한 순간의 셀 편집은 새 모델에 적용한다. Q4의 한계(앞선 형제의 layout cleanup·insertion effect)는 같고, 표 안 셀의 layout·ref cleanup에서 부른 채우기·붙여넣기도 이전 모델을 넘길 수 있다.
  - 앱 계약: Viewport에서 `onChangeData` 값을 함수형 갱신 없이 저장하면 먼저 큐에 든 응답을 덮어쓸 수 있다. 25번 가이드가 함수형 갱신을 안내한다.
- Q7: `ref.current`에서 꺼내 둔 `expand`, `fold`, `expandGroups`, `foldGroups`는 항상 최신 트리·그룹·펼침 목록·콜백으로 동작한다. 표가 언마운트됐거나 숨겨진 동안의 호출은 무시한다. `ref.current`에서 매번 읽는 호출은 그대로다.
  - 한계: 한 이벤트에서 렌더 없이 `fold(["a"])`, `fold(["b"])`를 연달아 부르면 뒤 호출이 앞 결과를 덮는다. 펼침 상태를 앱이 제어하기 때문이며 이번 범위가 아니다. 새 모델을 받는 커밋의 cleanup에서 부른 호출은 Q4·Q6과 같은 한계로 이전 모델을 넘길 수 있다.
- Q8(2026-12-25): `ref.current`에서 꺼내 둔 `setSelectedRow`, `setSelectedRows`, `setMoveTargetRow`, `copySelection`도 부르는 시점의 최신 표를 기준으로 동작한다. 언마운트·숨김 중 호출은 무시하고, 다시 보이면 동작한다. 새 렌더를 조정하기 전의 Viewport는 이미 조정된 행과 그 인덱스를 짝지어 다른 행을 고르지 않는다. `getColumnLayout`, `getSortModel`, `getSortState`는 이전 값 반환을 유지한다(Q10에서 바꿈).
  - 해결(Q9): `ref.current`에서 매번 읽은 `setSelectedRow(s)`도 새 Viewport 블록을 조정하기 전에는 이미 조정된 행과 그 인덱스를 짝짓는다. 아직 조정하지 않은 위치는 아무 행도 고르지 않는다.
- Q9(2026-12-25): 0.2.7 전수 점검에서 재현된 결함을 유지관리자 지시로 한 번에 고친다. 공개 API와 정상 상태의 동작은 유지하고, 결함마다 회귀 시험을 둔다.
  - 고침:
    - 불러오기: Lazy Load의 새 `data` 기준 offset, 시작 전 Viewport 요청의 최신 콜백, 실행 중 블록의 재시도 중복, 닫힌 `useCominsViewport` 질의의 수정
    - ref: `copySelection`의 최신 `rowProps.disabled`, Viewport 인덱스 짝, 숨김 전에 꺼낸 모든 메서드
    - 선택: 범위 드래그 뒤 첫 동작 무시, 사라지거나 숨은 시작점, 필터와 `data` 동시 변경, `cellSelection` 끄기, 표시 전 삭제된 행 클릭
    - 드래그·크기 조절: 그룹 접힘 때의 포커스, 표시 전 표 간 드롭, 자기 표 헤더·빈 영역의 target, data 교체 뒤 자리표시 target, 사라진 Tree 행의 포커스, 사라진 열의 크기 조절, `Activity`로 숨긴 크기 조절과 거절 알림
    - 콜백·props: 콜백 안에서 다시 바꾼 정렬·선택의 통지 순서, 값 필터의 이전 actions, 제거한 `theme`, 버려진 셀 입력값
  - 안내로 처리: 가상 행의 사용자 컴포넌트 상태는 11번 가이드에서 `key={row.id}`를 안내한다.
  - 한계: 새 `columns`를 받은 커밋의 부모 layout effect에서 부른 `setColumnLayout`·`setSortModel`은 새 열의 값을 버린다. 입력을 보관했다가 조정 뒤 다시 적용해야 해 통지 횟수와 순서가 바뀌므로 보류했다. 부모 `useEffect`에서 부르면 적용된다.
  - 한계: 가상화한 그룹 표는 행의 DOM을 위치별로 다시 쓴다. 위쪽 그룹을 접어 행 수가 줄면, `data`가 그대로여도 계속 보이는 행의 포커스가 사라질 수 있다. 이번 변경 전부터 있던 동작이다.
  - 한계: 포커스가 있던 행의 삭제와 그 그룹 접기가 같은 렌더에서 일어나면 포커스가 그룹 버튼으로 가지 않는다. 삭제된 행은 그룹을 알 수 없다. 이전에는 같은 위치의 다음 행으로 찾아 맞는 경우가 있었다.
  - 한계: 열 크기를 조절하는 동안 `setColumnLayout`으로 바꾼 다른 열의 너비는 다음 이동에서 조절을 시작할 때의 너비로 돌아간다.
- Q10(2026-12-26): Q9에서 남긴 네 건을 유지관리자가 정했다.
  - 고침: Infinite Scroll은 행 수가 같아도 행 객체가 하나라도 다른 새 `data`를 반영하면 `onLoadMore`를 다시 부를 수 있다. 요청 중에 `data`가 바뀌면 한 번 더 부를 수 있다. 행이 늘지 않은 실패 뒤의 재시도는 바꾸지 않았다.
  - 고침: `getSortModel`, `getSortState`, `getColumnLayout`, `getSelectedCells`는 화면을 그리기 전이나 꺼내 둔 뒤에도 최신 값을 반환한다. `copySelection`의 행 순서와 비활성 행 판단도 같은 순서를 쓴다. Tree는 정렬로 행 순서가 바뀌면 선택을 비우므로 순서를 미리 계산하지 않는다.
  - 고침: `checked`를 받은 checkbox·toggle은 행 객체가 하나라도 바뀐 `data`를 그릴 때 `checked` 값으로 돌아간다. 같은 행을 담은 새 배열이나 Tree 정렬은 세지 않는다.
  - 유지: `clipboard`를 켜지 않은 표에서 셀 복사와 행 복사는 버퍼를 따로 쓴다. 셀에 붙여넣으면 나중에 행을 복사했어도 먼저 복사한 셀 값이 들어간다.

## 설계 보정(2026-12-24 Opus 반박 검토, 아래 본문보다 우선)

1. `gestureOwnerRef`와 `gestureCommitRef`는 컴포넌트 상단에서 `useRef(null)`로 먼저 만든다. 정리 effect(`src/index.tsx:2813`)가 렌더 중 인자로 읽기 때문이다.
2. 게시와 검증을 나눈다. 게시는 루트의 첫 자식인 null 컴포넌트의 layout effect(의존성·cleanup 없음), 검증은 Table 본체의 마지막 layout effect에서 한다. 자식 layout effect는 부모보다 먼저 실행된다.
3. owner는 `createTablePointerGestureCleanupEffect`에서 `cleanup(true)` 뒤에만 null로 만든다.
4. `lastPointerEvent`는 커밋 검증에서 바꾸지 않는다. null로 만들면 포인터를 멈춘 자동 스크롤이 끊긴다. 회수 시험에서 실제 보유가 나오면 진행 표시를 따로 두고 이벤트만 바꾼다.
5. 원본 행이 사라졌는지는 `state.rowIds`(전체 데이터)로만 판정한다. 정렬, 접힘, 페이지, 가상화 창, 필터로 화면에서 빠진 행은 취소하지 않는다. 함수 이름은 `findSourceRowEntry`로 하고, 행 참조가 그대로면 검사를 건너뛴다.
6. 핸들러는 시작할 때 owner를 지역 변수로 잡고, 콜백을 부른 뒤 `finished`를 다시 확인한다. `finish`만 `ownerRef.current ?? owner`를 써서 콜백 안에서 표가 제거돼도 `onAfterDragRow`를 한 번 보낸다.
7. 종료 순서는 리스너·rAF·감시·commitRef 해제, 상태 초기화, `finished = true`, 콜백이다. commitRef는 원본 검증 뒤 등록하고 자기 것일 때만 지운다.
8. 대상 유효성은 현재 행의 그룹으로 판정한다. payload의 `sourceGroupId`는 시작 값을 유지한다.
9. 게시된 행 ID와 `stateRef`의 행 ID가 대상 위치에서 다르면 커밋하지 않고 기존 이유 값 `rejected`/`stale-target`으로 끝낸다.
10. `getRowId`가 없는 표는 위치가 ID라 중간 행 삭제를 알 수 없다. 동작은 바꾸지 않고 문서에 적는다.
11. 순서는 PR-1, B1, PR-2다. PR-2는 PR-1과 B1 위에 쌓는다.

## 제스처 전수 목록

| ID | 제스처 | 위치(리스너) | 클로저가 잡는 렌더 값 | data 교체 시 현재 동작 | 현재 패턴 | 판정 |
|---|---|---|---|---|---|---|
| G1 | 행 드래그 | `src/index.tsx:5437–5940`. window pointermove/up/cancel, blur, keydown(5934–5938). 자동 스크롤 `createCrossTableAutoScroll(updateTarget)`(5760). 표 간 감시 `createCominsCrossTableDropTarget(watchCrossTableDropTarget, …)`(5523). `registeredCleanup`(5928) | `entry`, `row=createEventRow(entry)`(5467), `rowGrouping`, `groupingActive`, `orderedGroupModel`(5692), `onRowDrag`·`onAfterDragRow`, `normalizedTableTransfer`, `commitState`, `expandedGroupIdSet`, `virtualized`, `lastPointerEvent`(대상 DOM), `handle` DOM | 계속한다. 드롭 계산은 `stateRef`(5857–5897), 콜백·row는 시작 값 | 렌더 클로저 | 고침(PR-2, C1) |
| G2 | 행 그룹 드래그 | `:5941–6278`. 리스너 6272–6276. 자동 스크롤 6126. 감시 5964 | `onChangeGroups`(5945), `rowGrouping.groups`(6226), `orderedGroupModel.groupIds`(6071), `normalizedTableTransfer`, `tableInstanceId` | 계속한다. 드롭은 시작 렌더 groups로 계산하고, 대상 index도 시작 렌더의 groupIds로 해석한다 | 렌더 클로저 | 고침(PR-2) |
| G3 | 셀 범위 포인터 드래그 | `:5379–5436`. 리스너 5432–5435 | `updateCellRangeDrag`→`commitState`, `getCellAddressFromPoint`, `registerActivePointerGesture` | 동작은 이미 ref 기준이다(`rangeDragInputRef` 5345). 시작 행이 사라지면 layout effect 5353–5371이 종료한다(문서 계약 `docs/user/10-selection.md:53`) | 렌더 클로저 | 보유만 고침(PR-1) |
| G4 | 열·열 그룹 이동(헤더·이동 핸들) | `:4795–4953`. 캡처 단계 pointer 리스너와 keydown·blur(4944–4948). 터치 길게 누르기 timer(4933) | `options.activate/resolveTarget/commitTarget`(4955~·5031~가 `column`·`group` 객체를 잡음), `getColumnMoveTargetIndex`의 `visibleColumns`(4488), `commitState`, `captureColumnMoveAnimationSnapshot` | 계속한다. columns가 바뀌어도 계속한다 | 렌더 클로저. unmount 정리만 모듈(`createColumnInteractionCleanupEffect` 2148) | 고침(PR-1) |
| G5 | 열 이동 Escape 뒤 정렬 클릭 억제 | `:4403–4428`. pointerup/cancel, blur(once) | `scheduleSuppressedSortClickClear`·`clearSuppressedSortClick`(렌더 클로저. 내부는 ref만 씀) | 포인터를 놓을 때까지 유지된다 | 렌더 클로저 | 고침(PR-1, 동작 동일) |
| G6 | 열 그룹 크기 조절 | `src/react/header-renderer.tsx:262–321`. 리스너 316–319 | env의 `commitState`, `registerActivePointerGesture`, `cell.group`, `visibleColumns`, `columnPinningBlocks` | 계속한다(`commitState`가 최신 `stateRef`에 적용) | `renderCominsHeaderCell` 안의 인라인 화살표 함수 | 고침(PR-1) |
| G7 | 열 크기 조절 | `header-renderer.tsx:566–629`. 리스너 625–628 | `commitState`, `column`(min/max), `suppressSortClickAfterResize` | 계속한다 | 위와 같음 | 고침(PR-1) |
| G8 | fill handle | `src/cell-fill.tsx:78–149`(`registerCominsPointerListeners` 145, rAF 146) | `initial = options`(state 포함) | 취소한다. passive effect(50–54)가 `state.rows` 변경 시 `cancelRef`를 호출하고, `validSnapshot`(87–89)도 검사한다 | hook 스코프 | 제외. 교체 재조정 커밋까지 한 커밋 보유 가능 [추론] |
| G9 | 트리 드래그(포인터·키보드) | `src/tree-drag.tsx:261–342` | `current` gesture | 취소한다. layout effect(200–205)가 `treeDragInputsChanged`(60–68, data 포함)일 때 stale-target으로 끝내고 리스너를 제거한다 | hook 스코프 | 제외 |

제스처가 아니어서 제외한 것:
- 셀 범위 마우스 경로(`src/react/body-renderer.tsx:962–981`)는 window 리스너가 없고 ref만 씁니다.
- 아래는 포인터 제스처가 아닌 window·document 리스너라 범위 밖입니다. 별도 확인은 하지 않았습니다.
  - 값 필터 팝업(`src/column-filter.tsx:450–461`, 계약상 모듈 함수)
  - 헤더 메뉴(`src/component-renderer.tsx:296–345`의 `installHeaderMenuDismissListeners`, 모듈)
  - 툴팁(`src/react/cell-tooltip.tsx:140–142`)
  - fill 메뉴(`cell-fill.tsx:45–46`)
  - 폰트(`src/browser/measurements.ts:81`)
  - abort(`src/browser/viewport-requests.ts:16,89`)

## 제스처별 설계

### 공통 전제

- 시작 처리(`onPointerDown`)는 지금처럼 렌더 클로저에서 동기로 합니다. React가 최신 커밋의 핸들러를 부르므로 문제가 없습니다.
- 오래 사는 것만 모듈에서 만듭니다. 리스너, rAF 콜백, timer, 감시 콜백이 대상입니다.
- 레코드에는 DOM 이벤트 객체와 분리될 수 있는 DOM을 두지 않습니다. 분리된 DOM은 `__reactFiber`로 이전 렌더 props(클로저)를 잡기 때문입니다.

### G1 행 드래그(C1, PR-2)

- 레코드 `CominsRowDragGesture`에 두는 값: `sourceRowId`, `sourceIdentity`, `sourceGroupId`(시작 값 고정. 지금과 같음), `sourceTableId`, `tableRoot`(표 루트, 교체 후에도 유지), `finished`, `lastTarget`(원시값 target), `lastPointerEvent`, `crossTarget`, `autoScroll`, `row`(현재 행 payload).
- `handle`은 시작 검사(`isCurrentRowDragSource`)에서만 쓰고 레코드에 넣지 않습니다.
- 커밋 검증(`onCommit`, 게시 직후 호출):
  1. 게시된 렌더의 행에서 `sourceRowId`를 찾습니다(`owner.findVisibleRowEntry(sourceRowId)`. 렌더 `state.rowIds` 기준으로 화면과 같은 세대).
  2. 없으면 즉시 `cancel(null, "stale-target")`을 호출해 리스너·자동 스크롤·감시를 해제하고, `rowMoveState`를 null로 만들고, `onAfterDragRow({ result: "cancelled", reason: "stale-target" })`를 보냅니다(승인).
  3. 있으면 `record.row = owner.createEventRow(entry)`로 바꿉니다(승인: row 인자는 현재 행).
  4. `lastPointerEvent?.target`이 분리된 Node이면 null로 만듭니다.
- `cancel`의 reason 타입은 내부에서만 `"stale-target"`까지 넓힙니다. 공개 `CominsRowDragReason`에는 이미 있습니다(`src/index.tsx:593`).
- 콜백: `notifyTarget`·`finish`가 `ownerRef.current.onRowDrag/onAfterDragRow`를 부릅니다(승인: 바뀐 콜백 호출). unmount 정리(`registeredCleanup(true)`)에서도 `onAfterDragRow`가 불려야 하므로, owner는 unmount 정리 뒤에야 null로 만듭니다(공통 헬퍼 참고).
- 드롭 가드: 드롭 계산은 지금처럼 `stateRef`입니다. 다만 드롭 직전에 원본이 게시된 렌더와 `stateRef` 양쪽에 모두 있는지 확인하고, 없으면 `finish(upEvent, "cancelled", "stale-target")`로 끝냅니다. B1 미조정 커밋 동안 놓은 경우에 화면에서 사라진 행이 되살아나는 것을 막기 위해서입니다.
- `orderedGroupModel`(5692)·`rowGrouping`·`groupingActive`·`expandedGroupIdSet`·`virtualized`·`normalizedTableTransfer`는 모두 owner의 최신 값을 씁니다.
- `disabled`·`draggable`이 드래그 중 false가 되는 경우는 지금처럼 계속합니다(동작 유지).
- 부르는 consumer 콜백을 layout 단계에서 부르는 데는 선례가 있습니다. 트리 드래그도 layout effect에서 `onAfterDragRow`를 부릅니다(`tree-drag.tsx:200–205`).

### G2 그룹 드래그(PR-2)

- 레코드 `CominsRowGroupDragGesture`에 두는 값: `sourceGroupId`, `crossTarget`, `autoScroll`, `finished`.
- `updateTarget`:
  - `owner.rowGrouping?.onChangeGroups`의 유무를 이벤트마다 최신 값으로 판단합니다.
  - DOM의 `data-comins-group-index`는 `owner.orderedGroupModel.groupIds[index]`(최신 커밋 렌더, DOM과 같은 세대)로 해석합니다. 6071의 시작 렌더 해석 버그를 함께 고칩니다.
- 드롭(6226~):
  - `groups = owner.rowGrouping.groups`, `getGroupId = owner.rowGrouping.getGroupId`로 계산합니다.
  - 콜백은 `owner.rowGrouping.onChangeGroups`를 부릅니다(Q2).
  - `fromIndex`·`toIndex`도 최신 groups 기준입니다.
  - 원본이나 대상이 최신 groups에 없으면 지금 `moveCominsRowGroup` 계약대로 changed=false가 되어 호출하지 않습니다(`src/core/rows/grouping.ts:351–361`).
- 커밋 검증: `!owner.orderedGroupModel?.groupsById.has(sourceGroupId)`이면 즉시 취소합니다. cleanup을 부르고 `setActiveGroupMoveState(null)`로 만들며, 그룹 드래그에는 콜백이 없으므로 알릴 것이 없습니다(Q1).
- 그룹 드래그에는 공개 lifecycle 이유 타입이 없습니다(`onBefore/AfterDragGroup` 없음. `src/grouping.ts:57` `onChangeGroups`뿐). 그래서 stale-target 알림을 새로 만들지 않습니다. 만들면 공개 API 추가라 금지 대상입니다.
- 표 간 그룹 전송은 드롭 시점의 등록소 스냅샷을 쓰므로(6159~) 그대로 둡니다. `normalizedTableTransfer`만 owner의 최신 값을 씁니다.

### G3 셀 범위(PR-1, 동작 동일)

- `beginCellRangePointerDrag`는 시작 검사와 등록 순서를 지금과 같게 둡니다. 리스너는 `CominsLifetime.createCominsCellRangePointerGesture({ ownerRef, activeGestureRef, rangeDragPointerCleanupRef, rangeDragAnchorRef })`가 만들고 `{ cleanup, attach }`를 반환합니다.
- 리스너 동작:
  - move: `buttons !== 1`이면 무시합니다. owner가 없으면 cleanup합니다. 있으면 `owner.getCellAddressFromPoint` → `owner.updateCellRangeDrag`를 부릅니다.
  - up·cancel·blur: cleanup하고 `rangeDragAnchorRef.current = null`로 만듭니다.
- 5353–5371 종료 effect는 그대로 둡니다. 문서 계약(시작 행·열이 투영을 벗어나면 종료)을 유지합니다.

### G4 열 이동(PR-1)

- `CominsColumnPointerOptions`의 클로저 세 개(activate, resolveTarget, commitTarget)를 데이터로 바꿉니다. 새 형태는 `{ kind, id, source: CominsColumnMoveHeader, sortColumnId?, activateImmediately }`입니다.
- 렌더에 둘 함수와 owner 게시:
  - `activateColumnMove(kind, id, x, y)`
  - `resolveColumnMoveTarget(source, target)`: kind가 column이면 `moveCominsColumn`, group이면 `moveCominsColumnGroup`을 씁니다. 4997–5025·5061–5085 코드를 그대로 옮깁니다.
  - `commitColumnMoveTarget(source, target)`
  - `getColumnMoveTarget`
  - `suppressNextSortClick`
  - `clearColumnPointerInteraction`
- 리스너, 터치 timer, `interaction.cleanup`은 `CominsLifetime.createCominsColumnPointerGesture(ownerRef, columnPointerInteractionRef, suppressedSortClickRef, data)`가 만듭니다.
- 데이터나 열이 바뀌어도 계속합니다(현재 유지).
- 그룹 대상의 첫 보이는 자식은 시작 시점의 열 ID 목록을 레코드에 고정해 고릅니다. 처음에는 이 결과를 유지했습니다. 2026-12-27 통합 검토에서, 이동 중에 열이 교체되면 그룹 대상이 이전 열을 가리켜 드롭이 무시되는 결함으로 확인해 최신 `visibleColumns`를 쓰도록 바꿨습니다. 이동 중에 열이 바뀌지 않으면 결과는 같습니다.

### G5 정렬 클릭 억제(PR-1, 동작 동일)

- `clearSuppressedSortClick`·`scheduleSuppressedSortClickClear`·`keepSuppressedSortClickUntilPointerEnd`의 본문을 모듈 함수로 옮깁니다. `(ref: TableLifecycleRef<CominsSuppressedSortClick|null>, …)`를 받습니다.
- 렌더 쪽은 `CominsLifetime.xxx(suppressedSortClickRef, …)`를 부르는 얇은 래퍼만 남깁니다.

### G6·G7 헤더 크기 조절(PR-1, 동작 동일)

- `CominsHeaderRenderEnvironment`(내부 타입)에 `gestureOwnerRef: MutableRef<{ commitState; suppressSortClickAfterResize } | null>`를 추가합니다.
- 리스너는 header-renderer 모듈의 `startCominsColumnResizeGesture`가 만듭니다. 인자는 `{ ownerRef, activeGestureRef, setResizingColumnId, kind: "column"|"group", id, startX, startWidth, minWidth, maxWidth, widthSnapshot: Map<string, number> }`이고 `{ cleanup, attach }`를 반환합니다.
- min·max는 시작 시점에 숫자로 고정합니다. column이면 `getEffectiveColumnMinWidth/MaxWidth(column)`와 `resizeMaxWidth`, group이면 `resizeMaxWidth`입니다. 지금도 시작 시점의 `column`을 쓰므로 결과가 같습니다.
- `onPointerDown`의 순서: `registerActivePointerGesture(cleanup)` 실패 시 종료 → `setResizingColumnId(id)` → `attach()`.
- header-renderer.tsx 끝에 파일 전용 `const CominsLifetime = Object.freeze({ startCominsColumnResizeGesture })`를 둡니다. `test/closure-lifetime-boundary.test.ts`가 파일별 레지스트리를 지원합니다(42–53).
- 이유: `renderCominsHeaderCell` 안의 어떤 클로저든 그 함수 컨텍스트(env의 렌더 클로저)를 잡습니다. 리스너를 별도 모듈 함수에서 만들어야 렌더 컨텍스트와 끊깁니다. [추론]

## 공통 헬퍼 설계

새 파일은 만들지 않습니다. `src/index.tsx`의 `createTablePointerGestureCleanupEffect`(1890) 근처에 둡니다.

```ts
type CominsGestureOwnerRef<TActions> = TableLifecycleRef<TActions | null>;

// 커밋마다 최신 동작을 게시하고 진행 중인 제스처의 커밋 검증을 부른다.
function useCominsGestureOwner<TActions>(
  actions: TActions,
  commitRef: TableLifecycleRef<(() => void) | null>,
): CominsGestureOwnerRef<TActions> {
  const ownerRef = useRef<TActions | null>(actions);
  useCominsLayoutEffect(() => {          // 의존성 없음, cleanup에서 null로 만들지 않음
    ownerRef.current = actions;
    commitRef.current?.();
  });
  return ownerRef;
}

// window 리스너 묶음. capture 여부를 항목별로 지정한다(G4는 pointer 캡처 단계, keydown은 비캡처).
function addCominsWindowListeners(
  entries: ReadonlyArray<readonly [type: string, listener: EventListener, capture?: boolean]>,
): () => void
```

- 렌더에서 `const gestureCommitRef = useRef<(() => void) | null>(null)`과 `const gestureOwnerRef = CominsLifetime.useCominsGestureOwner(gestureActions, gestureCommitRef)`를 둡니다.
  - hook 호출 위치는 동작 함수 정의가 모두 끝난 뒤, `return` 전입니다(약 6290행 뒤, 조건문 밖).
  - `gestureActions`는 매 렌더 새 객체이며 필요한 렌더 함수와 값을 담습니다.
    - G1: `createEventRow`, `findVisibleRowEntry`, `onRowDrag`, `onAfterDragRow`, `rowGrouping`, `groupingActive`, `orderedGroupModel`, `expandedGroupIdSet`, `virtualized`, `normalizedTableTransfer`, `commitState`, `getCrossTableTransferHit`, `isCurrentCrossTableTransferHit`, `watchCrossTableDropTarget`, `setExternalDropMarker`, `clearExternalDropMarker`, `publishCrossTableTransfer`, `showTransferRejectionFeedback`, `tableInstanceId`
    - G2: 위 공통 항목
    - G3: `getCellAddressFromPoint`, `updateCellRangeDrag`
    - G4: 위 열 함수들
    - G6·G7: `suppressSortClickAfterResize`
- unmount 순서: `createTablePointerGestureCleanupEffect`의 cleanup에서 `cleanup?.(true)`를 부른 다음 `gestureOwnerRef.current = null`, `gestureCommitRef.current = null`을 추가합니다. 이 effect에 두 ref를 인자로 넘깁니다. 이렇게 해야 unmount 취소 때도 G1이 `onAfterDragRow`를 보냅니다(`test/row-drag-unmount-dispatch.test.tsx`가 그대로 통과해야 합니다).
- 진행 중인 제스처는 등록 시 `gestureCommitRef.current = () => handlers.commit(record, ownerRef)`를 넣고 cleanup에서 지웁니다(G1, G2만).
- G1·G2·G3·G4 팩토리는 레코드와 `ownerRef`, 모듈 상수 handler만 잡습니다.
  - 자동 스크롤 콜백도 팩토리 안에서 `(x, y) => handlers.updateTarget(record, ownerRef, x, y)`로 만들어 `createCrossTableAutoScroll`에 넘깁니다.
  - 감시 함수도 `(tableId, onInvalidate) => ownerRef.current?.watchCrossTableDropTarget(tableId, onInvalidate) ?? null`로 넘깁니다.
- `CominsLifetime`(7163)에 등록할 항목:
  - `useCominsGestureOwner`
  - `createCominsCellRangePointerGesture`
  - `createCominsColumnPointerGesture`
  - 정렬 억제 모듈 함수 3개
  - `createCominsRowDragGesture`
  - `createCominsRowGroupDragGesture`
  - 렌더에서 부르는 경우 `addCominsWindowListeners`. 모듈 함수 안에서만 부르면 등록하지 않아도 됩니다.
- 게시된 actions는 마지막 커밋 렌더의 컨텍스트만 잡습니다. 이는 React의 현재 트리가 이미 잡고 있는 세대라 추가 보유가 아닙니다.

## PR 분할과 순서

| PR | 내용 | 파일 | 의존 |
|---|---|---|---|
| PR-1 `com-gesture-lifetime-0.2.7` | 공통 헬퍼, G3·G4·G5·G6·G7. 공개 동작 변화 없음, fixture·spec 일반화 | `src/index.tsx` 1890~·2814(cleanup effect 인자)·4370–4428·4680–5130·5379–5436·6506(env)·7163, `src/react/header-renderer.tsx`, `test/fixtures/react-retention-consumer/main.tsx`, `test/playwright/specs/react-closure-inline-retention.spec.ts`, 단위 시험, contract 169행, CHANGELOG | 없음 |
| PR-2 `com-row-drag-lifetime-0.2.7` | G1(C1)·G2, 승인된 동작 변화 | `src/index.tsx` 5437–6278·hook 호출부·7163, `docs/user`·`docs/ko` 07·20, fixture `grouped`, 단위 시험, CHANGELOG | PR-1(헬퍼·fixture) |

- 순서 이유: 동작 변화가 없는 PR-1에서 헬퍼와 수명 시험 틀을 먼저 검증합니다. 그러면 승인된 동작 변화만 담은 PR-2의 리뷰 범위가 작아집니다. 두 PR 모두 `src/index.tsx`와 `CominsLifetime` 목록을 건드리므로 병렬로 쌓지 않습니다.
- 등급은 둘 다 중대입니다(공통 모듈, 전역 리스너, 메모리 수명).

## 시험·문서 계획

### 먼저 실패하는 시험

구현 전에 쓰고, main에서 실패하는 것을 확인합니다.

#### Playwright 수명 시험(`react-closure-inline-retention.spec.ts`, `@perf @memory-lifetime`, built package·강제 인라인 두 모드)

- 시나리오를 `{ name, query, hold }` 표로 바꿉니다. 지금의 `endsWith("-drag")`·`replace("-drag","")` 규칙(22,30행)을 대체합니다.
  - PR-1: `range-drag`(basic, 셀 B→D로 누른 채 이동), `column-move-drag`(`column-move-handle-value`를 누른 채 `header-id` 위), `column-resize-drag`(`resize-value`), `group-resize-drag`(새 query `column-groups`, `resize-group-*`)
  - PR-2: `features-drag`(기존), `grouped-drag`(새 query `grouped`. 행 드래그), `row-group-drag`(`group-drag-handle-*`)
- fixture 변경:
  - `grouped`: groups를 prefix별로 만듭니다(`${prefix}-g0`, `${prefix}-g1`, `getRowGroupId: row => \`${prefix(row.id)}-g${row.value % 2}\``, `groupDraggable`, `onChangeGroups: setGroups`). `replace`가 groups도 함께 바꾸고 group cohort의 WeakRef를 기록하며, `inspect`에 `obsoleteGroups`를 추가합니다.
  - `column-groups`: 열 그룹 하나를 씁니다.
- 놓기 전 회수 단계(B2 완료 조건): hold → `A2`(같은 ID, 새 객체), `settleA1`, `settleA2`(fresh) → 제스처가 살아 있는지 확인(플레이스홀더·`data-resizing`·`data-column-drop-valid` 등) → 현재 표의 다른 셀 위로 포인터를 조금 이동 → `collectAfterJob` → `inspect({ prune: false })` → 모든 cohort가 `obsoleteArray:false, obsoleteRows:0`(+`obsoleteGroups:0`)인지 확인합니다.
- 이어서 `B1`, `B2`, `settle1`, `settle2`를 진행합니다.
  - row·group·range: 원본 ID가 사라지므로 제스처가 즉시 끝나는지 확인합니다. range는 기존 계약이고, row·group은 C1·Q1입니다. 플레이스홀더가 사라져야 합니다.
  - column·resize: 계속하는지 확인합니다.
- 그다음 `mouse.up`과 기존의 놓은 뒤 검사, 누른 채 unmount 검사를 그대로 합니다.
- 함정 1: `inspect()`는 죽은 cohort를 목록에서 지웁니다(fixture 158–163). 놓기 전 검사에서 지우면 뒤의 `cohorts.length > 0`(70행)이 비어 실패할 수 있습니다. 그래서 fixture에 `inspect(options?: { prune?: boolean })`를 추가하고 놓기 전 검사는 `prune:false`로 합니다.
- 함정 2: React는 마지막 이벤트 대상의 Fiber를 다음 이벤트까지 유지합니다(contract 165행). 교체 뒤 현재 DOM 위로 포인터를 한 번 움직여 대상을 갱신한 뒤 검사합니다. 셀이나 아이콘이 아니라 해당 요소 자체가 대상이 되게 합니다.
- 함정 3: ID가 바뀌는 교체만 쓰면 C1에서 제스처가 이미 취소된 상태로 검사하게 되어 의미가 없습니다. 같은 ID 교체(A2·fresh)로 진행 중인 경로를 반드시 검사합니다.

#### 단위(jsdom)

`test/pointer-gesture-handoff.test.tsx`에 추가하거나 새 파일 `test/pointer-gesture-replacement.test.tsx`를 만듭니다. 리스너 추적 방식(30–35행)을 재사용합니다.

- PR-1(main과 결과 동일해야 함. main에서 통과를 먼저 확인):
  - 셀 범위 중 같은 ID 교체 뒤 선택 확장과 `onChangeSelection` 최신 콜백
  - 시작 행 제거 시 리스너 0
  - 열 이동 중 data·columns 교체 뒤 드롭 결과와 `onChangeColumnLayout` 1회
  - Escape 뒤 같은 포인터를 놓을 때 정렬 클릭 억제
  - 열·열 그룹 크기 조절 중 교체 뒤 너비와 리스너 해제
  - 크기 조절 뒤 정렬 클릭 억제(`test/column-resize-sort-click.test.tsx`와 같은 기대)
- PR-2(main에서 실패 예상):
  - 행: 같은 ID 새 객체 교체 뒤 `onRowDrag`·`onAfterDragRow`의 `row.data`가 새 객체
  - 행: 원본 제거 커밋에서 즉시 `{result:"cancelled", reason:"stale-target"}`, 리스너·rAF 0, 플레이스홀더 없음
  - 행: 드래그 중 콜백을 바꾸면 새 콜백만 호출
  - 행: unmount 중 `pointer-cancel` 유지
  - 그룹: groups 순서만 바뀐 뒤 드롭하면 최신 배열 기준으로 `nextGroups`·`fromIndex`·`toIndex` 계산
  - 그룹: DOM index가 최신 groupIds로 해석
  - 그룹: 바뀐 `onChangeGroups` 호출
  - 그룹: 원본 그룹 삭제 커밋에서 즉시 취소되고, 놓아도 호출 0
  - 그룹: 대상 그룹만 삭제되면 호출 0
  - 그룹: data만 교체되면 계속 진행하고 드롭이 정상
  - 기존 표 간 전송 시험은 변경 없이 통과
- 모든 새 모듈 함수가 `CominsLifetime`을 거치는지는 `test/closure-lifetime-boundary.test.ts`가 자동으로 확인합니다.

### 영향 범위 Playwright

- PR-1: `header-basic`, `header-quality`, `column-pinning`, `cell-selection-option`, `selection-clipboard`, `react-lifecycle-cleanup`
- PR-2: `cross-table-drag`, `row-grouping`, `row-drag-examples`, `human-review-drag`, `react-lifecycle-cleanup`

### 필수 게이트(PR마다 마지막 변경 뒤 1회)

- `npm run verify`
- `npm run test:memory:lifetime`
- 공유 상호작용이 바뀌므로 `npm run test:e2e -- --workers=1`
- `npm run test:perf -- --workers=1`
- PR-2는 문서 변경이 있으므로 `npm run check:docs`, `npm run test:run -- test/user-docs.test.ts`
- 전역 리스너 코드가 바뀌므로, 출시 후보에서 AGENTS 메모리 기준 4·5번(장시간)을 실행할 조건에 해당합니다. 섞어 쓰는 기능에 열 드래그와 그룹을 포함합니다.

### 문서

- `docs/maintenance/memory-validation-contract.md:169`
  - "끝나지 않은 드래그는 시작 시점의 데이터를 쓰므로 교체 뒤의 해제는 드래그를 놓은 다음에 확인한다"를 "드래그를 놓기 전에도 교체 전 데이터가 회수되는지 확인한다"로 바꾸고 새 시나리오 목록을 넣습니다(PR-1에서 열 제스처, PR-2에서 그룹 반영).
  - 165행 근처에 "오래 사는 포인터 리스너는 모듈 팩토리에서 만들고 최신 동작은 `gestureOwnerRef`로 읽는다"를 추가합니다.
- PR-2 공개 문서(영·한 같은 내용):
  - `docs/user/07-row.md:50`: 원본 Row가 드래그 중 사라지면 즉시 `cancelled`/`stale-target`
  - `docs/user/07-row.md:52`: payload Row는 현재 Row이고, 콜백은 최신 prop
  - `docs/user/20-row-grouping.md:65`: 드롭은 놓는 시점의 `groups`로 계산하고 최신 `onChangeGroups`를 호출하며, 원본 Group이 사라지면 취소
  - 위와 같은 `docs/ko/07-row.md`, `docs/ko/20-row-grouping.md`
  - `docs/user/10-selection.md:53`과 06-header는 변경 없음
- CHANGELOG Unreleased Fixed:
  - PR-1 한 줄: 진행 중인 셀 범위·열 이동·크기 조절이 교체 전 데이터를 보유하지 않음
  - PR-2 두 줄: 행·그룹 드래그 보유, 그룹 드롭이 최신 groups를 씀. 행 드래그 동작 변화 세 가지 명시
- 병합 뒤 문서 후속은 AGENTS의 병합 후 절차를 따릅니다.

## B1과의 관계

- 파일 겹침:
  - B1은 `src/index.tsx`의 2488–2503(상태 box), 2802–2803, 3029–3044(`commitState`), 렌더 table 선택을 고칩니다(`docs/specs/2026-12-23-group-transfer-first-frame/plan.md` 설계 3–5).
  - B2는 `commitState`를 고치지 않습니다. B1과 충돌하므로 금지합니다. 글자 충돌은 `CominsLifetime` 목록 정도입니다.
  - B1 설계 6은 드래그 처리(6226)를 B2에 넘겼습니다.
- 의미 겹침:
  - 게시값은 렌더 값입니다. B1이 들어가면 미조정 커밋의 렌더 `state`와 `orderedGroupModel`이 현재 입력이 됩니다. 그러면 G1·G2의 커밋 검증과 그룹 index 해석이 화면과 같은 세대가 되고, 취소가 한 커밋 일찍 일어날 수 있습니다.
  - B1이 없어도 `groupsById`는 groups prop에서 만들어지므로 원본 그룹 소실 판정은 맞습니다.
  - 드롭 계산은 두 설계 모두 `stateRef` 기준을 유지합니다(B1 요구사항 2). G1의 양쪽 존재 가드가 B1 첫 커밋 동안 놓았을 때의 부활을 막습니다.
  - B1 완료 조건 5(첫 커밋 동안 `pointerup`이 삭제된 그룹을 되살리지 않음)는 표 간 endpoint 경로입니다. B2의 표 안 그룹 드롭 가드와 보완 관계입니다.
- 순서:
  - PR-1은 B1과 독립입니다.
  - PR-2와 B1은 어느 쪽이 먼저여도 됩니다. 나중에 병합하는 쪽이 결합 시험 1건을 추가합니다. 그룹 표에서 그룹 드래그를 누른 채 data와 groups를 같은 배치로 바꾸고 원본 그룹을 삭제한 뒤, 자식 layout effect 안에서 `pointerup`을 보내면 `onChangeGroups` 호출이 0이고 삭제 그룹이 되살아나지 않아야 합니다.
  - 같은 시기에 구현한다면 B1을 먼저 병합하고 PR-2를 그 위로 옮기는 것을 권고합니다.
