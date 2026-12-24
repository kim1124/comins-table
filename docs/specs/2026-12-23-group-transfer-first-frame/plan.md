# B1 수정 계획

## 등급

중대. 공통 모듈(`src/index.tsx`의 상태 보관은 모든 표가 거친다)을 바꾸며, 과거 세 후보가 보유·알림 순서 문제로 기각된 결함이다.

## 설계 이력

- 1안(렌더 중 `setState`로 조정): Codex 1차 반박 검토에서 차단. 조정 기준이 렌더의 `state`로 바뀌어 `commitState`의 전체 값 갱신과 충돌하고, 렌더 중 공유 WeakMap 쓰기가 순수성 규칙에 어긋난다.
- 2안(동기화 effect를 layout으로, 알림은 passive 대기열): Codex 2차·3차에서 차단. 공개 ref(`src/index.tsx:4510`)가 동기화 effect(`:2773`)보다 뒤에 선언되어 첫 커밋의 `tableRef` 콜백이 조정 후 `stateRef`를 보고, `setSortModel`의 정규화 결과와 알림 순서가 바뀐다(`src/core/state/table.ts:232–247`). 대기열 규칙으로는 알림 부활도 막지 못한다. 조정을 페인트 전으로 앞당기면 그 사이에 실행되는 소비자 코드가 보는 상태가 바뀌므로 이 계열을 접는다.
- 3안(그룹 입력을 행과 짝인 이전 세대로 고정): 2026-12-23 유지관리자가 2026-12-10에 기각한 후보를 다시 열었으나 Codex 반박 검토에서 차단 6건(검토 상태 참고).
- 4안(B안, 아래): 같은 날 유지관리자가 채택. 미조정 커밋의 렌더 입력 전체를 현재 props 한 세대로 계산한다. 요구사항 1·3·6의 문구는 이 결정에 맞게 바꿨다(spec.md 배경).

## 설계(4안, B안): 미조정 커밋의 렌더 행만 현재 입력으로 계산

상태 동기화 effect(`src/index.tsx:2773–2804`), 알림, `stateRef`, `commitState`의 순서는 바꾸지 않는다. data 입력이 아직 상태에 조정되지 않은 커밋에서만 렌더에 쓰는 table을 현재 props로 계산해, 필터·그룹 투영·정렬·요약·본문·전송 endpoint·핸들 클로저가 모두 같은 세대를 보게 한다.

1. 상태 값을 `{ table, source }`로 바꾼다(`:2488`). `source`는 그룹 사용 표이고 `table.rows`가 마지막 조정 data와 다른 참조일 때만 그 data, 그 밖에는 `null`이다. 판정은 반드시 같은 state 값 안의 짝으로 한다. ref로 판정하면 동기화 effect가 ref를 바꾼 뒤 그 setState보다 먼저 SyncLane 렌더가 끼어들 때 다시 섞인다(렌더 중 ref 읽기 금지, https://react.dev/reference/react/useRef).
2. ref 둘: `sourceDataRef`(초기 `effectiveData`, `:2802`에서 `stateRef`와 같은 자리에서 갱신)와 `boxRef`(마지막으로 큐에 넣은 box).
3. setState 두 곳만 바꾼다. `:2803`은 `setBox(pair(next, effectiveData))`, `commitState`(`:3042`)는 `pair(next, sourceDataRef.current)`. `next === boxRef.current.table`이고 source도 같으면 `boxRef.current`를 그대로 넘겨 no-op setter의 Object.is 커밋 생략을 유지한다. `pair(t, src) = { table: t, source: groupingRequested && t.rows !== src ? src : null }`.
4. 미조정 판정(렌더, 순수): `src = box.source ?? box.table.rows`, `unreconciled = groupingRequested && effectiveData !== box.table.rows && effectiveData !== src`.
5. 렌더용 table: `useMemo`로 미조정일 때만 `reconcileNormalizedTableState`를 `current: box.table`, `dataChanged: true`, `getRowIdChanged`, `nextInput: { rows: effectiveData, getRowId, pagination, showHeader }`, `viewportIndices`로 호출하고 결과의 `rows`·`rowIds`·`getRowId`·`pagination`·`selection`만 덮어쓴다. columns·sortModel·columnOrder 참조는 그대로, `invalidatedDetailRowIds`와 이력 결과는 버린다(부수효과 없음). 이 값을 지역 `state`로 쓴다. `:3044`의 `initial?.state === state`는 `box.table` 기준으로 고친다.
6. 바꾸지 않는 것: 동기화 effect의 조건·의존성·reconcile·알림, `stateRef` 사용처, 선택 정리 effect(`:3457`), 드래그 처리(`:6226`, B2에서 별도 수정), `grouping.ts`.
7. 선택 최적화(측정 뒤 결정): effect가 같은 렌더의 rowIds를 재사용해 두 번째 커밋의 렌더 중 `getRowId` O(n) 중복을 없앤다.

알려진 한계(요구사항 예외로 승인됨): 화면에서 고친 행이 있고 data는 그대로인 채 그룹을 켜는 커밋에서 한 프레임 원본 data가 보인다(행·그룹 세대는 일치). 첫 커밋의 layout·자식 effect 동안 DOM은 새 세대, getter는 이전 세대다. 그룹 소속만 바뀌는 교체의 선택 정리 시점 차이.

## 설계 보정(2026-12-24 Opus 반박 검토, 위 설계보다 우선)

줄 번호는 `19e53bd` 기준이다.

1. `pair`는 렌더 클로저의 `groupingRequested`를 읽지 않는다. `sourceDataRef.current = groupingRequested ? effectiveData : null`을 초기값과 `:2802` 자리에서만 정하고, `pair(t) = { table: t, source: src !== null && t.rows !== src ? src : null }`의 `src`는 ref에서만 읽는다. 그룹을 켜기 전에 보관한 핸들이나 시작한 크기 조절이 `commitState`를 불러도 원본 표시가 굳지 않는다.
2. 미조정 커밋의 렌더용 table은 `columns`·`columnGroups`까지 현재 입력으로 조정한다(`reconcileReactState`). 이전 열 정의가 새 행을 받지 않게 한다. 이력 입력은 ref 대신 `box.table.columnOrder`를 쓰고 `getRowIdChanged`는 `false`로 둔다. `viewportIndices`는 그룹 경로에 해당하지 않아 넘기지 않는다.
3. 핸들의 `getColumnLayout`·`getSortModel`·`getSortState`(`:4605-4607`)는 렌더용 table이 아니라 `box.table`을 읽는다.
4. 요구사항 3-2: 미조정 렌더에서만 만든 작은 표식 객체를 조정 effect가 해제하고, 해제되기 전에는 행을 바꾸는 `commitState` 경로와 채우기·붙여넣기를 실행하지 않는다. 표식은 행이나 렌더 값을 갖지 않는다.
5. `:3044`의 `initial?.state === state` 비교는 고치지 않는다.
6. 렌더용 table 계산은 컴포넌트 밖 모듈 함수로 두고 `CominsLifetime`에 등록한다. 미조정이 아닐 때 memo 의존성은 모두 `null`로 둔다. `stateRef`와 `columnOrderHistoryRef`의 초기값은 `box.table` 기준이다.
7. 설계 7번(rowIds 재사용)은 하지 않는다. 첫 커밋에서 투영 전체를 계산하는 비용을 "`data`만 교체 + 정렬 + 집계 + 대량 행"으로 측정해 기록한다.
8. 전송 endpoint 등록은 루트의 마지막 자식이라 앞선 자식의 layout effect는 이전 endpoint를 볼 수 있다. 완료 조건의 "첫 커밋 자식 layout에서 endpoint는 현재 입력"을 시험으로 확인하고, 맞지 않으면 결과를 보고한다.

추가 회귀 시험: 켜기 전 핸들·크기 조절로 켠 뒤 `commitState`, `data`+`groups`+`columns` 동시 교체에서 이전 열×새 행 조합 0회, `controlled-data-commit-ref`의 그룹 표 판, 표식 해제 전 채우기·붙여넣기 차단과 해제 뒤 정상 동작, 같은 `data` 재렌더 뒤 비제어 수정 유지, 그룹+필터의 선택 알림, 그룹 미사용 표의 커밋 수.

## 바꿀 파일

- `src/index.tsx`: `:2488–2503`, `:2802–2803`, `:3029–3044`, 렌더 table 선택 한 곳.
- 새 단위 시험, `test/playwright/specs/cross-table-drag.spec.ts`(또는 새 spec) 회귀 단계, CHANGELOG 한 줄.

## 순서

1. 수정 전 코드에서 실패하는 회귀 시험(단위: 같은 배치 교체 첫 커밋 세대 일치, Playwright: 전송 60회 첫 rAF)을 먼저 쓴다.
2. 설계 1–5 구현.
3. 회귀 사례: (1) 전송·일반 교체 커밋마다 세대 일치, 첫 커밋 이동 반영 (2) `groups`만 교체 시 추가 커밋 0 (3) Playground식 `expandedGroupIds`, 외부 매핑 `getRowGroupId` (4) 입력 알림 횟수·값·순서·passive 시점, 선택 정리 순서(StrictMode), 요구사항 3 예외 경우의 차이 고정 (5) 첫 커밋 자식 layout·passive·`tableRef` 콜백의 DOM·endpoint·getter·setter (6) 첫 커밋 동안 드래그 `pointerup`의 삭제 그룹 부활 없음 (7) `startTransition` data, 같은 이벤트 `commitState`+prop, 전환 중 sync 조작의 최종 상태 (8) 18.3.1 선택 알림 안 정렬·data 재요청 (9) 비제어 수정 뒤 교체, 그룹 켜기·끄기(+data, +비제어 수정), 행 0개, 가상화, `getRowId`+data 동시 변경(+detail, 자동 행 높이), 그룹 미사용 표(source 항상 null), no-op setter 커밋 생략, SSR hydration 직후 교체.
4. React 18.0.0, 18.3.1, 19.x 실행.
5. `npm run verify`.
6. 비용: 그룹 표 data 교체의 렌더 시간과 다음 페인트까지 시간.
7. 메모리: A→B→C 6힙 비교(이전 그룹 객체 추가 보유 없음), 그룹 미사용 표 동일. 교차 표 전송 카운터.

## 검증 방법

| 완료 조건 | 검증 |
|---|---|
| 프레임마다 같은 세대 | Playwright 회귀 시험(수정 전 실패), 재현 스크립트 60회 |
| 같은 배치 일반 교체 | 단위 시험, production 브라우저 첫 rAF |
| `groups`만 교체 | 단위 시험, 6단계 커밋 수 |
| 알림 계약 | 단위 시험: 콜백 기록을 수정 전후 대조 |
| React 18·19 | 4단계 |
| 우선순위 혼합 | 단위 시험 |
| 비용 | 6단계 |
| 보유 | 7단계 |
| 필수 게이트 | `npm run verify`, `npm run test:e2e -- --workers=1`, `npm run test:perf -- --workers=1` |

## 교체 비용 측정(2026-12-24)

- 기기: Apple M5 Pro, 48GB, macOS 27.3.1, headless Chromium 160.0.8195.19, React 19.3.1. 수정 전은 HEAD(`707044e`) 소스 사본, 후는 이 작업 폴더. 둘 다 production 번들이며 저장소에 넣지 않은 일회성 스크립트로 쟀다.
- 방법: 데이터는 미리 만들고 GC한 뒤, 일반 task에서 `setState` 한 번으로 교체했다. 다음 rAF 뒤의 MessageChannel task를 페인트 시점으로 봤다. 워밍업 8회를 버리고 60회를 쟀으며 매회 전·후 순서를 바꿨다. "맞는 화면"은 새 그룹과 새 행이 함께 그려진 첫 프레임, "작업량"은 CDP `TaskDuration` 증가분이다. 20그룹 모두 펼침, 1,000행은 가상화 없음, 10,000행은 가상화.
- 값은 중앙값/p95(ms)이다.

| 표 | 첫 페인트 전→후 | 맞는 화면 전→후 | 작업량 전→후 |
|---|---|---|---|
| 그룹 1,000행, `data`+`groups` | 32.5/33.8 → 20.3/29.2 | 32.8/33.8 → 20.3/29.2 | 33.3/34.2 → 29.4/30.1 |
| 그룹 10,000행, `data`+`groups` | 13.8/19.1 → 11.3/18.0 | 16.8/22.8 → 11.3/18.0 | 13.9/14.8 → 16.5/17.5 |
| 그룹 10,000행+정렬+집계, `data`만 | 17.9/18.9 → 22.3/23.7 | 18.8/23.5 → 22.3/23.7 | 18.8/19.5 → 23.2/24.1 |
| 그룹 없음 1,000행 | 26.6/27.8 → 26.7/28.1 | 27.6/33.8 → 27.8/34.5 | 27.5/28.7 → 27.6/28.7 |
| 그룹 없음 10,000행 | 6.5/9.0 → 6.4/8.8 | 6.5/9.0 → 6.4/8.8 | 3.4/4.6 → 3.4/4.6 |

- `data`와 `groups`를 함께 바꾸면 맞는 화면이 더 일찍 나온다. 10,000행 그룹 표는 첫 커밋에서 투영을 한 번 더 계산해 작업량이 2.6ms(19%) 늘고, 정렬·집계까지 있으면 4.4ms(23%) 늘어 맞는 화면도 3.5ms 늦다. 그룹을 쓰지 않는 표는 차이가 없다. 유지관리자가 이 비용을 허용했다(2026-12-24 승인).
- 한 번 더 실행한 60회도 같은 방향이다. 정렬·집계 표의 수정 전 첫 페인트만 12.2/19.1로 흔들렸고, 맞는 화면은 19.8/24.4 → 22.1/23.6, 작업량은 18.9/19.6 → 23.2/24.2였다.
- 세대가 섞인 프레임이 나온 교체(60회씩 두 번, 화면의 모든 행과 바로 앞 그룹 헤더를 대조, 교체 전 화면이 남은 프레임은 제외): 수정 전은 1,000행 20회·17회, 10,000행 16회·10회, 수정 후는 모두 0회다.

## 되돌리기 어려운 작업

없음. 커밋·push·PR은 사용자 지시 범위 안에서.

## 검토 상태

- Codex Sol high 1차: 1안 차단.
- Codex Sol high 2차: 2안 차단 1건 반영 뒤 3차 확인에서 새 차단 3건(알림 부활, `tableRef` 콜백의 setter 정규화·알림 순서 변경, 문서 모순). 2안 폐기.
- Codex Sol high 3안 반박 검토(2026-12-23): 차단 6건, 중간 1건으로 구현 착수 차단. 사용자 지시에 따라 구현하지 않고 멈췄다. 1번과 5번은 메인이 소스로 확인했다.
  1. 그룹 배열만 이전 값으로 돌리면 부족하다. Playground는 `expandedGroupIds`를 현재 `groups`에서 계산하고(`example/src/features/CrossTableDragFeature.tsx:133–134`), 투영은 펼치지 않은 그룹의 멤버를 건너뛴다(`src/core/rows/grouping.ts:313`). 첫 커밋에서 출발 표는 G 헤더만 남고 멤버가 숨으며 목적지 표에는 G가 없다. `getRowGroupId`가 새 세대의 외부 매핑을 참조하는 경우도 같다.
  2. 그룹만 바뀔 때의 장부 커밋이 `stateRef.current` 전체를 새 우선순위로 다시 넣어, 대기 중인 정렬을 앞당기거나 방금 그린 그룹을 되돌릴 수 있다. 소비자 콜백을 거친 `commitState`에 다른 세대의 `syncedRef`가 붙을 수 있다.
  3. 그룹 사용을 켜거나 끄는 커밋에 `data`도 바뀌면 요구사항 1을 위반한다(설계 5번의 한계가 요구사항과 충돌).
  4. 첫 커밋 투영이 이전 세대가 되어 선택 정리 effect의 결과와 알림이 수정 전과 달라지는 경로가 있다(그룹 이동으로 사라지던 선택이 남거나, 반대로 지워짐). `getSelectedCells`·`setSelectedRow(s)`도 투영을 읽는다.
  5. 첫 커밋 동안 등록된 이전 세대 endpoint(`src/react/table-transfer.ts:153–156`)로, 진행 중 드래그의 `pointerup`이 이미 삭제된 그룹과 멤버를 전송해 되살릴 수 있다.
  6. 추가 보유를 한 커밋과 그룹 배열로 한정한다는 주장이 내부 이동으로 만든 행 배열(A→A′→B), 그룹 해제, 대기 중인 전환에서 성립하지 않는다.
  - 중간: 장부 커밋 비용·no-op setter의 커밋 생략 손실·가상화 앵커와 포커스의 판정 조건.
- Gemini Neon high: 사용 한도로 미검토.
- 4안(B안): 설계 서브 에이전트(Opus) 검토에서 3안 차단 1·2·5·6 구조적 해소, 3·4는 승인된 예외로 남음. 2026-12-23 유지관리자 채택과 요구사항 문구 변경. Codex 확인은 사용 한도(2026-12-27 08:57 초기화)로 대기 중. 이후 유지관리자가 조건을 바꿔, Codex 확인을 기다리지 않고 Opus로 설계 검토·구현·시험·리뷰를 마친 뒤 draft PR로 올린다. 병합은 Codex 교차 검증 뒤에 한다.
- Opus 반박 검토(2026-12-24): 문서 그대로는 차단 2건·높음 1건이었다. 설계 보정과 요구사항 3-1~3-3으로 해소하고 구현한다. Codex는 미검토다.
