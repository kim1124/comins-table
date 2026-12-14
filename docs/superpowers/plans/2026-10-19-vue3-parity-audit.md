# Vue 3 기능 동등성 감사와 확정 잔여 목록

현재 작업 목록은 [2026-10-20 잔여 작업 정리](2026-10-20-vue3-remaining-work.md)를
따른다. 아래 단계별 잔여·실패·로컬 미공개 거버넌스 표기는 당시 이력으로 보존한다.

기준일: 2026-10-19 KST. 브랜치 `codex-0.3.0-vue3`, HEAD
`f1053c9853cd01e6ce2a847a0a74a3d2539b92d8`와 기존 미커밋 작업을 기준으로 한다.
감사 범위는 React shipped 28개 기능의 공개 계약, Vue 연결, Playground 카드·외부
조작 목록과 기존 검증 근거다. 제품 수정이나 shipped/complete 승격은 수행하지 않았다.

후속 수락의 최신 판정은 16절(2026-10-20)이다. G01–G12 감사 확정 사항의 조치는
완료해 남은 known G 항목은 0개이며, 정의한 V01 로컬 Chromium 범위도 수락했다.
Matrix NT/NS·28개 partial·fullParity deferred와 환경 한계는 유지하며, 아래 최초
감사와 단계별 잔여·실패는 당시 이력이다. 전체 기능 동등성·정식 출시 완료는 아니다.

## 1. 결론과 증거의 적용 범위

- 한·영 각각 React/Vue 28개 페이지, 프레임워크당 67개 카드의 ID·제목·순서가
  일치했다. 총 112회 페이지 로드이며 pageerror는 없었다.
- 카드 내부의 Table 밖 button/input/select/textarea를 비교하면 21개 기능은
  종류·이름·초기 disabled·select options가 일치한다. 나머지 7개는 G10에 기재했다.
  팝업을 연 뒤 생기는 조작이나 전체 동작 시퀀스의 일치까지 뜻하지 않는다.
- 양쪽 Ref 메서드 이름은 19개가 일치한다. 이름 일치는 각 모드의 의미 동등성과
  별개이며 기존 Ref/Tree/Group/Fill 단위·브라우저 테스트를 함께 참조한다.
- 구현·타입·문서 차이를 G01–G12로 구체화했다. 이 목록은 전체 28개 기능이
  구현되지 않았다는 뜻도, 기재되지 않은 모든 조합이 검증됐다는 뜻도 아니다.
- manifest의 experimental / fullParity deferred와 28개 partial 표기를 유지한다.

기존 전체 gate는 2026-10-19 실행 `verify` 단위 1,033개, E2E 311개, 성능 55개,
Core/Vue 3.5.0·3.5.43/React 18.3.1·19.3.0 단일 tarball 소비자 모두 PASS다.
이번 감사 시작 시 해당 gate 입력과 비교한 변경은 사후 리포트
`reports/2026-10-19.md`뿐이었다. 제품·테스트·설정은 같으므로 기록된 증거를 재사용했다.
이번 감사에서 전체 gate를 재실행했다고 보고하지 않는다.

기존 gate 입력 SHA-256:
`f50a4416f27e0bc128507863fb71de4b4f2fe4c205fd47781cd3b0b445fa0276`

소비자 tarball SHA-256:
`eb29a0a1c5caf77ef2039e30bdc189ebf3096027040c6e8f4d6b07bcbbf66d77`

감사 시작 nonignored 입력 SHA-256:
`81718eec6598dc2a2750e74f40e2466cf66d52e083638faa786a381f3a6613d1`

## 2. 정상적인 Vue 표현 차이

다음 항목은 승인된 어댑터 설계에 따른 대응이며 API 이름 차이만으로 결함 처리하지 않는다.

| React 표현 | Vue 대응 |
| --- | --- |
| `onChangeData`, SyntheticEvent | `@change-data` 등 emits, native Event; veto/async는 함수 prop |
| `cell.renderer` / `header.renderer` | `cell.render` / `header.render`, scoped slots와 DefaultContent |
| `className`, `buffer-size` | Vue `class`, `bufferSize` / template의 `buffer-size` |
| `loadingComponent` / `emptyComponent` | `loadingContent.render` / `emptyContent.render`, loading/empty slot |
| `tree: true`, node data, treeSlots | `data: []`, `tree: { nodes, defaultExpandAll, rowDrag }`, tree-* slots |
| Viewport snapshot-as-data / React hook | Vue `useCominsViewport`와 tableProps의 snapshot+loaded data |
| 선택 가능한 기본 row ID | Vue가 명시적인 `getRowId`를 요구하는 설계 |
| `lazyLoadMode: 'append'` | Vue Lazy의 현재 append 동작; 새 모드를 구현할 필요 없이 문서 대응을 설명 |

`estimatedRowDetailHeight`, controlled Filter open, 누락된 native props/콜백 payload는
위 이름 변환으로 대체되지 않는다.

## 3. 검증 근거 약어

모든 아래 브라우저 파일은 `test/playwright/specs/` 아래에 있다.

| 약어 | 파일과 주 검증 범위 |
| --- | --- |
| B | `vue-basic-crud-theme-cell.spec.ts`: 기본·CRUD·6 Theme·Cell 실제 이벤트 |
| P | `vue-playground.spec.ts`: 공통 셸·전환·열·선택·clipboard·내장 UI·batch 조합 |
| H | `vue-header-visuals.spec.ts`: Header 4카드·정렬·포인터·취소·move 시각 효과 |
| R | `vue-row-ref-size.spec.ts`: Row 4카드·Ref 명령·고정/부모 크기 |
| S | `vue-summary-filter-detail.spec.ts`: Summary 4카드·필터·fixed/auto/tall Detail |
| G | `vue-groups-transfer-pagination.spec.ts`: 페이지 경계·그룹 모델·전송·pinning 경계 |
| T | `vue-tree-feature.spec.ts`: Tree 8카드·typed ID·slot·키보드/포인터·1만 노드 |
| C | `vue-context-menu.spec.ts`: Tree/Group/disabled 문맥 메뉴 |
| X | `vue-export.spec.ts`: CSV 파일·원자적 오류·수식 방어·structured export |
| F | `vue-fill-contract.spec.ts`: OS TSV·원자적 Fill·취소·offscreen/autoscroll |
| A | `vue-async-features.spec.ts`: 로딩·Infinite/Lazy·취소·stale response |
| V | `vue-virtual-features.spec.ts`: Body·sparse Viewport·캐시·anchor·observer 수명 |

단위 테스트 경로는 아래 표에서 `test/` 접두어를 생략했다. 표의 PASS 근거는 기존
전체 gate에서 실제 실행된 해당 테스트이며, 이번 진단은 별도 5절에 기록했다.

## 4. 28개 기능 대응표

모든 행은 공식 상태 partial을 유지한다. 카드 수는 이번 한·영 브라우저 관찰 결과다.
잔여 칸의 V01은 뒤의 공통 검증 공백을 뜻하며, 구현 누락이 확정됐다는 뜻이 아니다.

| Feature ID / 카드 수 | 현재 Vue API·실제 조작 | 기존 근거 | 확정 잔여 또는 추가 확인 |
| --- | --- | --- | --- |
| `basic` / 1 | data/columns/ID, 교체 통지, 정렬·선택 | B, `vue-state.test.ts`, `vue-render-contract.test.ts` | 공통 native 계약 G04–G06의 영향은 해당 기능에서 관리; 새 기본 조작 누락은 이번 범위에서 발견하지 않음 |
| `basic-crud` / 1 | 추가·선택 JSON 수정·불량 JSON 보존·다중 삭제·Reset·행 이동 | B, `vue-state.test.ts` | 새 CRUD 조작 누락은 발견하지 않음; 데이터 변경 뒤 모든 상호작용 조합은 V01 |
| `size` / 1 | manual 300px / parent 500px, 내부 가로·세로 scroll | R, `vue-row-ref-size.test.ts` | 실제 native thumb 조작의 Vue 전용 증거 V01 |
| `theme` / 1 | 6 preset·density·CSS 변수, 32px virtual rows | B, `vue-table.test.ts` | Header/Cell native style 계약 G04–G06 |
| `loading` / 2 | skeleton 수, retained refetch, empty/ready/retry·header 유지 | A, `vue-loading-options.test.ts`, `vue-async-body-contract.test.ts` | async와 다른 행 모드의 입력 제한 G01 |
| `header` / 4 | 표시·숨김·저장/복원·single/multi-sort·move/resize·취소 | H, P, `vue-column-interactions.test.ts` | Header native props G05, Restore 초기 상태 G10 |
| `column-groups` / 2 | 부모/자식 이동·resize·rich label·동적 columns/groups | H, P, G, `vue-header-visuals.test.ts` | Header props G05, 버튼 type G10 |
| `column-pinning` / 2 | 양끝 pin·demotion·width budget·layout·Summary scrollbar·Group drag | P, G, `vue-row-boundary.test.ts` | 버튼 type G10, Vue native thumb/Group 조합 V01 |
| `cell` / 1 | format/render/tooltip·typed class·guard·native 이벤트 | B, `vue-cell-style.test.ts`, `vue-render-contract.test.ts` | props resolver·style callback G04, nested field 값·타입 G12 |
| `selection-clipboard` / 1 | Row/Cell/range·Ctrl/Shift·native clipboard·copy target·Reset stale 차단 | P, F, `vue-selection-example-lifetime.test.ts`, `vue-table.test.ts` | G04의 dynamic guard 반환, nested 값의 표시/복사 일치 G12; 경계의 추가 교차 검증 V01 |
| `component` / 12 | 7종 Header/Cell UI·renderer·Menu·Virtual List/More/Search, draft commit | P, B, `vue-table.test.ts`, `vue-model.test.ts` | 제한적인 native prop 타입/validator G06 |
| `row` / 4 | 표시/원본 이벤트 좌표·disabled·class/style·이동·veto/result | R, `vue-row-ref-size.test.ts`, `vue-drag-focused-escape.test.ts` | grouped/transfer drag source metadata G08, mode guard G01 |
| `row-expand` / 3 | controlled ID·fixed/auto/tall·paging/layout·collapse·focus 복구 | S, `vue-summary-filter-detail.test.ts` | 기본·invalid·추정 높이 G02, disclosure/region 관계 G03 |
| `row-grouping` / 3 | explicit groups·aggregation·empty·rename·이동·custom content/props·Detail | G, `vue-group-content.test.ts`, `vue-drag-focused-escape.test.ts` | mode G01, Detail G02/G03, TGroup G09, Reset/type 차이 G10 |
| `cross-table-drag` / 2 | Vue coordinator·atomic row/group transfer·중복 거부/overwrite·tooltip·scope | G, `vue-transfer-feedback.test.ts` | pagination 금지 G01, rejection/source payload G08, TGroup G09, 추가 조작 G10 |
| `column-filtering` / 2 | text/number/UTC date/Boolean AND·apply/clear/cancel·Group·100k | S, `vue-summary-filter-detail.test.ts` | controlled open G07, mode G01, 문서 alias G11 |
| `summary-row` / 4 | count/sum/avg/min/max·VNode formatter·span/style·filter/Tree/pinned 분할 | S, P, `vue-summary-filter-detail.test.ts`, `vue-tree-summary.test.ts` | 동작별 근거 존재; 정렬/숨김/resize와 모든 행 모드 조합은 V01 |
| `tree-grid` / 8 | nodes·disclosure·slots·typed IDs·subtree 이동·keyboard·1만 노드·summary | T, `vue-tree-*.test.ts` | async 금지 G01, 추가 Reset 조작 G10 |
| `context-menu` / 1 | context selection 유지·키보드·포커스·경계·CRUD·Tree/Group/disabled | P, C, `vue-context-menu.test.ts` | Vue 전용 select/button과 label G10 |
| `export` / 3 | 공통 Core CSV/JSON·파일 UTF-8/size/schema 검증·download/reimport·구조 metadata | X, `vue-csv-file*.test.ts`, 공통 Core export/import tests | helper는 공통 구현; 이전 CSV AI scan 미실행은 별도 보안 증거 공백이며 기능 미구현으로 집계하지 않음 |
| `ref-api` / 1 | 19개 노출 메서드, selection/sort/layout/visible row move | R, P, `vue-state.test.ts`, Tree/Fill tests | 이름 19/19 일치; 금지 조합 타입 G01, 모든 모드별 no-op/오류 계약 검증 V01 |
| `pagination` / 1 | controlled page/size·clamp·stable IDs·처음/끝·한영 nav | G, `vue-virtual-pagination-contract.test.ts` | React가 허용하는 Flat transfer 조합을 Vue가 거부: G01 |
| `infinite-scroll` / 1 | controlled append·중복 억제·threshold·end·refresh race | A, `vue-infinite-loading-row.test.ts`, `vue-async-body-contract.test.ts` | Tree/Group/Filter 조합 제한 G01 |
| `lazy-load` / 1 | initial/scroll/refresh·batch·AbortSignal·retry·1000행 | A, `vue-async-body-contract.test.ts` | Tree/Group/Filter의 no-op/잘못된 실행 경로 G01, append-only 문서 G11 |
| `body` / 2 | 100k heavy/component renderer·offscreen state·header sync·Detail window | V, P, `vue-virtualization*.test.ts` | Detail G02/G03, Vue native thumb와 DOM/heap 반복 수명 V01 |
| `viewport-datasource` / 1 | million-row sparse snapshot·query/reset/retry·cancel·cache·끝행·anchor | V, `vue-viewport.test.ts`, `vue-virtualization-lifetime.test.ts` | 금지 조합 타입 G01, 실제 native thumb의 Vue 전용 증거 V01 |
| `visual-fill-handle` / 1 | 원자적 pattern Fill·guards/parsers·오류·direction menu·autoscroll/unmount | F, `vue-fill-contract.test.ts` | G04 dynamic props가 반환한 guards, nested field G12; 모든 모드의 gap/disabled 원자성 V01 |
| `auto-row-height` / 1 | 숫자/auto·ResizeObserver·폭/폰트 변경·anchor·정리·bounded frames | V, P, `vue-virtualization-lifetime.test.ts` | Detail 추정 G02, Vue 반복 DOM/heap 수명과 native thumb V01 |

## 5. 확정 잔여 작업

우선순위 P1은 동작·접근성·애플리케이션 제어 계약, P2는 공개 옵션·타입·예제/문서
정합 작업이다. 우선순위는 보안 심각도 등급을 뜻하지 않는다.

### G01 / P1 — 지원 조합과 거부 계약

- React `src/index.tsx`의 `CominsFilteredTableProps`, `CominsGroupedTableBaseProps`,
  `CominsTreeTableProps`와 승인 설계는 Filtered drag/append, Group append,
  Tree append 등을 금지한다. Vue `src/vue/types.ts`는 독립 optional props라
  이런 조합을 타입에서 허용한다.
- `src/vue/model.ts`도 Tree+Lazy/Infinite, Group+Lazy, Filtered+drag/Infinite를
  허용했다. 진단 mount에서 Group+Lazy의 initial callback은 0회였다.
  `src/vue/loading.ts`가 Group/Filter 요청을 조용히 반환하는 경로와 일치한다.
- 반대로 React Flat transfer 타입은 pagination을 배제하지 않지만 Vue validator는
  pagination+transfer를 거부한다. 동일 범위 지원으로 정합해야 한다.
- 수락 기준: 승인된 모드 조합 표를 타입/JS runtime 양쪽으로 대조한다. 금지 조합은
  no-op 대신 명확히 거부하고, 허용된 pagination+transfer는 실제 양쪽 snapshot을
  한 번 갱신한다. source/packed SFC 부정 타입 검사와 mounted 조작을 포함한다.

### G02 / P1 — Detail 높이 계약

- React `src/core/layout/virtual.ts`, `docs/user/19-row-expand.md`는 생략/invalid/auto
  높이를 자동 측정하고, 측정 전에는 유효한 `estimatedRowDetailHeight` 또는 rowHeight를 쓴다.
- Vue `src/vue/virtualization.ts`는 생략 시 고정 240px, auto의 초기값도 240px이다.
  Vue 타입·validator에 별도 Detail estimate가 없고 invalid 값은 거부한다.
- 수락 기준: 기본/auto/invalid/fixed와 양수·비유한 estimate를 같은 입력으로 대조한다.
  기본 자동 Detail은 inline 고정 높이가 없고, 측정·폭 변경·재진입 시 올바른 anchor를 유지한다.

### G03 / P1 — Detail 접근성 관계

- React `src/row-detail.tsx`의 disclosure ID/aria-controls와 region ID/aria-labelledby가
  Vue `src/vue/CominsTable.vue`에는 없다. 실제 mount에서도 누락을 확인했다.
- 수락 기준: 열기/닫기·owner 삭제/페이지 이탈·복수 Table에서 유일한 관계가 유지되고,
  Detail 내부 focus의 collapse 복구 및 기존 높이/scroll 회귀가 통과한다.

### G04 / P1 — 동적 Cell props/style

- React `src/react-types.ts`의 `cell.props(payload)`와 `props.style(payload)`를 Vue는
  타입에서 받지 않는다. props resolver는 validator도 거부한다.
- JS로 style 함수를 넘기면 validator는 허용하지만 `src/vue/features.ts`는 함수를
  실행하지 않으며 색상도 반영되지 않았다. 명시적인 거부도 없는 미연결 경로다.
- 수락 기준: typed value·정렬 후 visible/source 좌표·새 callback·undefined 제거를
  확인하고 반환된 disabled/copyable/pasteable가 선택/clipboard/Fill까지 일관되게 적용된다.

### G05 / P2 — Header native props

- React `CominsTableHeaderConfig.props`가 Vue Header 타입/렌더 경로에 없고 입력을 거부한다.
- 수락 기준: Vue native class/style·aria/data·허용 이벤트를 실제 th에 연결하고,
  정렬/이동/resize의 Table-owned 속성·이벤트 소유권을 보존한다. 단순 VNode renderer로
  내부 콘텐츠만 바꾸는 것은 th props의 대체가 아니다.

### G06 / P2 — 내장 Component native props

- `src/vue/component-types.ts`와 `component-validation.ts`는 하나의 제한적인 whitelist를
  쓴다. React의 input/button 등 native contract가 허용하는 required/min/step,
  aria-pressed/data-custom은 Vue validator에서 거부됨을 확인했다.
- 수락 기준: 컨트롤별 지원 native props와 차단 속성을 구체화하고 input validation,
  aria/data 및 native listener가 실제 요소에 도달하는지 타입·mount·브라우저로 검증한다.
  위험한 DOM 덮어쓰기 허용으로 전체 whitelist를 제거하는 방식은 사용하지 않는다.

### G07 / P1 — controlled Filter 팝업

- React `src/filtering.ts`의 openColumnId/onChangeOpenColumnId가 `VueColumnFiltering`에
  없으며 `src/vue/FilterControl.vue`는 내부 open ref만 쓴다.
- 수락 기준: parent open/close·미반영·column 숨김/삭제·unmount·Escape/밖 클릭을 검증한다.
  pinned/scroll/resize 시 실제 팝업 위치 및 trigger focus도 대조한다.

### G08 / P1 — drag/transfer callback payload

- React `src/react/table-transfer.ts`의 onTransferRejected는 Core rejection의 kind,
  duplicate-id, conflict를 전달하지만 Vue coordinator는 source/target ID와
  reason:'rejected'만 전달한다. tooltip renderer에 conflict가 있다는 것으로 callback을 대체할 수 없다.
- React drag payload의 optional sourceGroupId/sourceTableId도 Vue 타입·row-drag 발행에 없다.
  기존 `test/vue-transfer-feedback.test.ts`는 이를 legacy 계약으로 보존하므로,
  변경 시 기존 소비자 호환성과 최종 공개 계약을 함께 정해야 한다.
- 수락 기준: Flat/Group duplicate·canTransfer veto·overwrite·취소에서 이벤트 횟수,
  source/target typed ID·conflict·result/reason과 snapshot 원자성을 대조한다.

### G09 / P2 — Group 타입 정보

- React는 Group config/coordinator/result에 TGroup을 유지한다. Vue는 그룹 목록과
  callbacks/results를 unknown으로 고정하고 일부 callback을 bivariant로 허용한다.
  실제 Vue 예제의 Group callback에는 명시적 cast가 필요하다.
- 수락 기준: 그룹 속성 추론을 보존하는 Vue 공개 타입을 정하고, SFC/렌더 함수 및
  packed 최소/선택 버전에서 잘못된 Group 속성·row/group 혼용을 거부한다.

### G10 / P2 — Playground 초기 조작 차이 7개

| 기능 | 한·영 공통 관찰 차이 |
| --- | --- |
| header | 저장 전 Restore가 React는 enabled/no-op, Vue는 disabled |
| column-groups | Vue의 toolbar button type 누락 |
| column-pinning | Vue의 toolbar button type 누락 |
| row-grouping | Vue에 Reset 추가, toolbar button type 누락 |
| cross-table-drag | Vue에 Reset·Show right tables 추가, toolbar button type 누락 |
| tree-grid | Vue에 Reset tree 추가; Many siblings의 type도 React/Vue가 다름 |
| context-menu | Vue에 모드 select·Select two Rows 추가. 추가 select의 accessible label도 없음 |

수락 기준: 공식 예제에 필요한 동일 조작과 진단 전용 fixture를 구분해 배치한다.
기존 검증 조작을 임의 삭제하지 않는다. 공유 예제 기준에 맞춰 초기 enabled/no-op,
button type, form 안 accidental submit과 accessible name을 검사한다.

### G11 / P2 — 문서 대응표의 누락 alias

- 실제 registry 옵션 158개를 `example/vue/documentation.ts`에 입력했을 때 4개가
  unsupported 문구로 나왔다: lazyLoadMode, columnFiltering.onChangeModel,
  columnFiltering.openColumnId, columnFiltering.onChangeOpenColumnId.
- onChangeModel은 실제 구현됐지만 이름이 다른 alias만 매핑돼 있다. open 변경 이벤트는
  정확한 unsupported 설명의 분기도 누락됐다. append-only는 지원 없음과 구분해야 한다.
- 수락 기준: 구현된 nested callback은 정확한 Vue usage를 표시하고 실제 미지원은
  구체적으로 설명한다. G02의 기본/추정 높이 등 공통 설명도 Vue 사실과 일치해야 한다.

### G12 / P1 — 점 표기 nested field 조회·타입

- React/Core는 `profile.score` 같은 field를 `getNestedFieldValue`로 조회한다.
  `test/basic-core.test.ts`, `test/filtering.test.ts`, `test/clipboard-edit-core.test.ts`에
  기존 지원 근거가 있다.
- Vue 타입은 `keyof TData & string`으로 제한한다. JavaScript로 점 표기 field를
  넘기면 validator는 허용하지만 `src/vue/model.ts`의 cell payload와 custom comparator는
  `row[column.field]`를 직접 조회한다. `{profile:{score:42}}`의 실제 mounted Cell은
  빈 문자열이었다. 타입 차이로만 정당화할 수 없는 렌더 누락이다.
- 수락 기준: nested path를 지원하는 field/value 타입과 공통 Core 조회를 연결한다.
  기본 표시·format/render/tooltip·sort comparator·filter·copy/paste·Fill이 같은
  nested 값을 사용하고 원본 행 불변성·부정 타입 검사·prototype 안전성을 보존한다.

## 6. 검증 공백과 실행 순서

V01은 추가 검증 대상이다. 아래 항목을 아직 발견된 제품 결함으로 보고하지 않는다.

- Vue Body/Viewport의 실제 native scrollbar thumb 이후 wheel·anchor·끝행 확인.
  기존 Vue 성능은 script/wheel·bounded DOM·observer를 증명하지만 React용 physical
  scrollbar spec을 Vue 결과로 재집계하지 않는다.
- React 경로 중심 full memory audit의 DOM/listener/heap 반복 기준을 Vue 경로에도
  적용할 범위 확정. Vue 기존 observer cleanup PASS와 전체 heap 동등성을 구분한다.
- sorted/filtered/grouped/pinned/Viewport와 선택·clipboard·Fill·Detail의 교차 조합.
  지원 조합만 추출하고, 각 셀마다 기존 테스트 assertion 또는 새 재현을 연결한다.
- Firefox/WebKit·실제 모바일 터치·원격 CI·CSV AI 보안 검토는 별도 미실행 상태다.

권장 구현 순서:

1. G12: nested field가 빈 값으로 보이는 결함과 typed payload 연결 수정.
2. G01: finite 모드 조합 표와 source/packed 타입·runtime 경계 확정.
3. G02/G03: Detail 기본 의미·측정·접근성·focus를 하나의 영향 범위로 수정.
4. G04/G05/G06: Cell/Header/native UI props 연결과 typed payload 회귀.
5. G07: controlled Filter 상태와 팝업 수명/geometry.
6. G08/G09: transfer callback 호환성·Group 타입 정합.
7. G10/G11: 공식 Playground 조작·문서 대응 정합, V01의 높은 위험 조합 보완.
8. 마지막 의미 있는 변경 뒤 전체 gate·단일 artifact 검증 및 대응표 재판정.

## 7. 이번 fresh 감사 실행

ignored `.local/vue3-evidence/parity-audit-20261019/`에 다음 자료를 보존했다.

- `source-inventory.json`: AST로 수집한 양쪽 타입 멤버·소스 위치, Ref 19/19,
  입력별 SHA-256, 이전 gate와의 변경 경로.
- `observations.test.ts`, `observations-with-nested.log`, `observations.json`: 21개 관찰.
  미지원/잘못 허용된 조합·Detail DOM·미호출 style callback을 확인한 진단이며
  테스트 PASS가 해당 제품 차이를 수락했다는 뜻은 아니다.
- 정렬 후 disabled Row의 Ref selection 불일치 가설은 실제 선택이 차단되어 기각했다.
  이 항목은 결함 목록에 넣지 않았다. 가설 단계 실패 로그와 최종 관찰을 구분해 보존했다.
- `guide-entries.json`: 158개 옵션의 현재 Vue 사용법 문자열.
- `browser-inventory.json`, `inventory.spec.ts`, `browser-inventory-ready.log`: 한·영
  112회 페이지 로드의 카드·외부 control 초기 상태, 28개/언어의 비교 원본.
- 첫 브라우저 진단은 임시 config 기준 상대 서버 경로 문제로 시작하지 못했다.
  webServer cwd를 저장소로 지정한 후 같은 관찰을 완료했다. 제품 실패가 아니다.

감사 중 제품 소스·공식 테스트·설정은 수정하지 않았다. 문서 작성 후 변경 파일을 다시
대조하고 내부 문서의 feature/경로/잔여 ID 참조 및 hygiene를 검증한다.

## 8. 후속 구현 진행 — 2026-10-19 10:44 KST 기록 기준

이 절은 위 최초 감사의 RED 관찰을 보존한 후속 기록이다. G12/G01 이후 제품·테스트
입력이 변경됐으므로 1절의 기존 전체 gate와 artifact를 현재 변경의 최종 수락으로
전환하지 않는다. 기준 HEAD는 그대로지만 dirty tree 입력은 단계마다 다르며 각
Astra 실행의 `inputs-before.json`/`inputs-after.json`과 `inputUnchanged`를 구분한다.

실제 spawn 인자는 구현·기록 `gpt-6.1-sol` / `high`, 검증 `gpt-6-astra` /
`medium`으로 전달됐다. 독립 runtime model/effort introspection은 불가하다.
이 기록은 저장된 JSON 직접 확인과 orchestrator의 단계 수락을 근거로 작성했으며
기록 담당은 검증 명령을 직접 실행하지 않았다. 로컬 Governance v1.12는 unpublished다.

| 항목 | 현재 수락 범위 | 남은 경계 |
| --- | --- | --- |
| G12 | Core nested lookup 연결, field/value source 타입, nested unit 7/7 및 관련 98개 기존 PASS 근거, 브라우저 1/1 PASS | 새로운 105개 일괄 unit 실행이나 packed/전체 gate 완료를 의미하지 않음 |
| G01 | 공개 finite union·source 부정 타입 19개, lint PASS, 전용 unit 65/65와 관련 회귀 68/68 PASS | packed 양성/음성 fixture 실행, 실제 예제 browser·교차 matrix·최종 전체 gate 미실행 |
| G02/G03 | RED 고정: unit 4 PASS / 22 FAIL / 0 skipped, lint TS2561 2개 | 제품 수정 진행 중, GREEN·browser·perf·packed 수락 미수령 |

G12 타입은 field segment 최대 5개까지 허용한다. optional 또는 null/undefined인
중간 객체와 경로가 없는 union 분기는 결과에 `undefined`를 남긴다. leaf에 선언된
null을 모두 제거하는 타입은 아니다. 배열은 leaf로 받고 index/method 아래 경로는
타입에서 제외하며 Date 등 atomic 객체의 method 경로도 제외한다. 이 경계는 JS
runtime depth 제한이나 arbitrary JS dotted path의 일괄 거부를 뜻하지 않는다.

G01은 금지 모드의 활성 append·명시 callback·활성 loading 상태를 거부하고
Filtered leaf의 Ref 우회를 차단했다. JS false·Viewport benign tuning과 Filtered
Group의 Group drag는 보존했다. 양쪽 non-first page의 Flat transfer는 원본
dataIndex·stable typed ID와 전체 snapshot의 단일 coordinator 통지로 확인했다.
이 전송 검증은 jsdom mounted 범위이며 실제 browser E2E 수락과 구분한다.
공개 SFC union을 유지한 채 내부 readonly 옵션 view와 모드별 예제 객체 반환으로
타입 추론 오류를 보정했다. 루트 public named export는 추가하지 않았다.

직접 확인한 증거 위치:

- G12 루트 `.local/vue3-evidence/g12-astra-medium-20261019/`:
  `red-20261019T101913/summary.json`은 3 PASS/4 FAIL 및 lint 25 진단이다.
  `green-20261019T102330/summary.json`은 lint PASS이나 unit 104 PASS/1 FAIL이다.
  `green-recheck-20261019T102437/{results.json,unit.json}`의 nested 재검증은
  7/7 PASS다. 98개 기존 PASS를 재사용한 범위는 후속 browser summary에 명시돼 있다.
- G12 브라우저는 첫 `listen EPERM` 서버 실패, `browser-unrestricted-20261019T102513`
  의 fixture 시작 실패, `browser-unrestricted-20261019T102641`의 행 선택에 따른
  copy 불일치 이력을 보존했다. 최종 `browser-unrestricted-20261019T102755/summary.json`
  은 1 PASS/0 FAIL/0 skipped/0 flaky, copy `7`, paste 90, Fill `[42,42]`,
  commit 2회, 원본 불변·console/pageerror 0을 기록한다. DOM ClipboardEvent/
  DataTransfer 범위이며 OS clipboard 권한·키 제스처 검증은 아니다.
- G01 루트 `.local/vue3-evidence/g01-astra-medium-20261019/`:
  `red-20261019T103132/summary.json`은 unit 12 PASS/46 FAIL와 unused 부정 지시문
  19개다. `green-20261019T103614/summary.json`은 unit 65 PASS이나 lint 20 FAIL이다.
  `green-20261019T103933/{results.json,unit.json}`에서 lint와 65개가 PASS이며,
  `regression-20261019T103950/{summary.json,results.json}`에서 관련 68개가 PASS다.
  독립 정적 검토 확정 이슈 0개는 packed/browser 실행 PASS를 대신하지 않는다.
- G02/G03 루트 `.local/vue3-evidence/detail-astra-medium-20261019/`:
  `red-20261019T104237/{summary.json,results.json}`은 26개 중 4 PASS/22 FAIL와
  `estimatedRowDetailHeight` 부재에 따른 lint 2개를 기록한다. fixed 및 collapse
  focus 기준 4개만 PASS이며 invalid mount·접근성 관계·유일성의 미도달 assertion은
  수락하지 않는다. estimate 부정 타입은 옵션 추가 후 다시 평가한다.

이 실행들은 각각 입력 불변이지만 서로 다른 단계의 테스트 수를 합산하지 않는다.
G02/G03 편집 종료 뒤 새 입력을 동결하여 build, `verify`, 실제 browser E2E,
performance와 단일 tarball 소비자 검증을 수행해야 한다. G04–G11과 V01,
experimental/partial 및 fullParity deferred 상태는 그대로 유지한다.
세부 변경 파일·실패 분류는 `reports/2026-10-19.md`의 후속 구현 절에 기록했다.

## 9. G12·G01·G02/G03 최종 로컬 통합 수락 — 2026-10-19 11:09 KST

8절은 10:44 시점의 중간 기록으로 보존한다. 아래는 이후 구현·소비자 fixture
보정과 최종 동결 실행을 반영한 현재 판정이며, 1절의 이전 artifact와 구분한다.

| 잔여 ID | 이번 회차 수락 범위 |
| --- | --- |
| G12 | Core nested 조회·typed field/value 및 5개 segment·optional/union·배열 leaf 경계. focused source/unit/browser와 최종 packed Vue 두 버전 PASS |
| G01 | 공개 finite union·JS 금지 조합·Filtered Ref 차단과 Group drag 보존. benign false/Viewport tuning 유지, pagination+transfer의 원본 좌표·전체 snapshot 회귀, source/packed 부정 타입 PASS |
| G02 | Detail 생략/invalid/auto는 공통 Core 자동 높이 정책을 사용. 별도 estimate·rowHeight fallback, fixed 보존, 비활성 callback 차단, 측정/anchor/폭 변경·수명 회귀 PASS |
| G03 | disclosure/region ID와 aria-controls/aria-labelledby 연결, typed ID·복수 app·페이지 이탈·focus 복구 회귀 PASS |

Detail의 추가 focused 근거는
`.local/vue3-evidence/detail-astra-medium-20261019/green-20261019T104717/summary.json`
의 lint PASS와 관련 unit 123/123 PASS다. 이 중 Detail 전용 14개·가상화 전용
17개가 포함된다. `focused-browser-perf-20261019T105104/summary.json`은 Detail
browser 2개·관련 browser 17개·focused perf 6개 PASS이며 fail/skipped/flaky는 0이다.
앞선 RED 4 PASS/22 FAIL와 source estimate 누락 2개는 수정 전 이력으로 남긴다.

첫 통합 `.local/vue3-evidence/vue-integration-astra-medium-20261019/20261019T105334/`
은 offline packed strict-types에서 FAIL이었다. Batch의 독립 optional 모드 props와
Mode의 비공개 `/core` helper import가 원인이며, 관련 Viewport 부정 fixture도
당시 의도한 오류에 아직 도달하지 못했다. Batch를 모드별 완성 객체로 바꾸고
공개 `useCominsViewport`로 소비자 fixture를 정합했다. 공개 타입 약화나 새 API
export는 없으며 그 실행의 실패 로그·snapshot을 보존했다.

최종 증거 루트는
`.local/vue3-evidence/vue-integration-astra-medium-20261019/20261019T105651/`다.
기록 담당이 `summary.json`, `freeze.json`, `results.json`,
`final-negative-diagnostics.json`을 직접 읽었다. HEAD와 snapshot HEAD는
`f1053c9853cd01e6ce2a847a0a74a3d2539b92d8`, 동결 735개 파일의 원본/snapshot은
동일하고 각 gate 전후 입력 변경은 없다. lockfile SHA-256은
`09e17507a0ff392d068b136823608c845953e74320860d2569929620ee38f87a`다.

| 최종 게이트 | 실제 결과 |
| --- | --- |
| `npm run verify` | exit 0, unit 97파일/1,136 PASS·0 FAIL·0 skipped, node 검사 137 PASS·skipped 0, hygiene/docs·타입·build·Core/Vue 경계/packed 검사 PASS |
| 전체 Chromium E2E | 314 PASS·0 FAIL·0 skipped·0 flaky |
| 전체 performance | 55 PASS·0 FAIL·0 skipped·0 flaky |
| 단일 artifact framework 소비자 | Core, Vue 3.5.0/3.5.43, React 18.3.1/19.3.0의 5개 phase PASS; 동일 artifact 불변 |

137개 node 검사는 security 25·license 33·Core boundary 47·Vue boundary 27·Vue
package boundary 5개다. focused 개수와 최종 전체 개수는 겹치므로 합산하지 않는다.

최종 artifact는 증거 루트의 `artifact/comins-table-0.2.1.tgz`이며 SHA-256은
`94a3b1edb3ce6703221e1701196da3fe0a299b5930faebe3ad10713e6de7dab3`다.
Vue 버전별 독립 부정 fixture 21개씩 총 42회에서 의도한 타입 진단에 도달했고
import 오류는 0이다. packed 등록만 하고 실행하지 않은 상태와 구분한다.

`npm pack` exit 0 뒤 npm notice가 JSON에 합쳐진 wrapper parser 오류는
`failure.json`과 `wrapper-recovery.json`에 보존했다. 첫 완결 JSON을 읽어 기존
tarball을 재사용했으며 재pack 없이 같은 SHA로 consumer matrix를 통과했다.
원본 dist를 build로 덮어쓰지 않고 snapshot에서 실행했으며 원격 쓰기·commit은 없다.

실제 spawn 인자는 사용자 지정 작업 `gpt-6.1-sol` / `high`, 검증
`gpt-6-astra` / `medium`이다. 독립 runtime model/effort introspection은 불가하고
PASS는 Astra 실행 증거 기준이다. 로컬 Governance v1.12는 unpublished다.

**남은 잔여 목록은 G04–G11의 8개 묶음**이다. 28개 partial 및 fullParity
deferred/experimental 상태를 유지한다. V01 교차 matrix의 모든 셀을 검증했다는
주장은 하지 않는다. native OS clipboard, 다른 브라우저·실제 모바일, 원격 CI와
publish/deploy, 별도 AI 보안 스캔은 미실행이다. 최종 통합 수락은 이번 네 묶음과
기존 branch 회귀의 로컬 범위이며 전체 Vue parity·출시 수락으로 확대하지 않는다.

이 사후 갱신은 본 문서와 `reports/2026-10-19.md` 두 파일뿐이다. 735개 입력의
불변성은 gate 시점의 기록이며 문서 추가 후 별도 전체 해시 검사를 실행한 결과가
아니다. 동결 snapshot·원본 제품·테스트·설정은 문서 작업에서 수정하지 않았다.

## 10. G04–G06 후속 로컬 수락 — 2026-10-19

이전 RED·실패와 9절의 G04–G11 잔여 판정은 당시 기록으로 보존한다. 후속 구현 및
최종 동결 근거에 따라 아래 세 묶음의 로컬 수락을 추가한다.

| 잔여 ID | 추가 수락 범위 |
| --- | --- |
| G04 | 필드 타입 유지 Cell props/style resolver, 최신 값·표시/원본 좌표·callback 및 undefined 제거. 공통 검증/guard를 선택 이벤트·clipboard·Fill에 연결하고 행 disabled 우선·Core Fill skip 정책 보존 |
| G05 | 실제 th의 finite native props/class/style, 소비자 click/key veto, placeholder·pointerdown·파생 click 경계. 구조·정렬 ARIA·내부 data·너비·pinning의 Table 소유권 보존 |
| G06 | 컨트롤별 finite native props·23종 listener의 실제 recipient/currentTarget·입력 제약·동적 ARIA/data/listener 교체. 내부 상태·DOM overwrite/key/ref/Vue hook 방어 보존 |

G04 resolver/내부 callback은 순수 동기 함수이며 렌더링에서 반복 평가할 수 있다.
정확히 한 번 호출을 보장하지 않고 clipboard guard는 class/style을 평가하지 않는다.
Header click은 MouseEvent 공통 계약이며 consumer preventDefault 이후 Table 정렬을
차단한다. G06 native event의 한 번 전달과 resolver 호출 횟수는 별개 계약이다.
전체 HTML 속성·모든 React 이벤트 동등성이나 새 public named export를 추가하지 않는다.

Focused root `.local/vue3-evidence/native-props-astra-medium-20261019/`의 최초 RED는
unit 15 PASS/24 FAIL·lint 27건이다. 후속 unit 123 PASS와 타입 보정 뒤 lint PASS·
unit 186 PASS를 확인했다. `green-focused-20261019T113054/`의 browser 15 PASS/2 FAIL는
그대로 보존한다. Browser fixture 3개 파일의 보정으로 inline getRowId/상태 조회 순환을
안정 참조로 수정하고, G06 Delete+Enter 이벤트 수를 독립 event identity/phase/
currentTarget 관측과 정합했다. 제품과 errors=[] 등 기능 단언을 완화하지 않았다.
`focused-recheck-20261019T113549/summary.json`은 신규 browser 2·선택/clipboard browser
2·집중 perf 6 PASS, fail/skipped/flaky 0 및 이전 결과 재사용 범위를 기록한다.

첫 통합 `native-props-integration-astra-medium-20261019/20261019T113704/`은 packed
negative matcher가 의도된 string.toFixed TS2551을 받지 못해 실패했다. 두 runner에서
BadCellStyleValue·BadComponentNativeValue만 TS2339/2551과 정확한 오류 문구를 허용했고,
제품 타입/fixture를 완화하거나 임의 오류를 수락하지 않았다.

최종 root는
`.local/vue3-evidence/native-props-integration-astra-medium-20261019/20261019T113908/`다.
최신 `summary.json`, `results.json`, `freeze.json`, `perf-single-recheck.json/log`를 읽었다.
HEAD·snapshot HEAD는 `f1053c9853cd01e6ce2a847a0a74a3d2539b92d8`이며 원본/snapshot
758개 입력 일치와 모든 실행 전후 불변을 기록한다. Perf 실패 뒤 matrix 및 단일
재검증 사이에도 제품/테스트 입력 변경 공백이 없다.

| 최종 대상 | 실제 결과 |
| --- | --- |
| `npm run verify` | exit 0; unit 100 files/1,177 PASS, node 137 PASS 및 타입·build·경계·docs·packed 검사 PASS |
| 전체 Chromium E2E | 316 PASS, fail/skipped/flaky 0 |
| 최초 full perf | 54 PASS/1 FAIL, skipped/flaky 0; React wheel 평균 48.6009ms > 48ms |
| 동일 입력의 실패 항목 단일 1회 재검증 | 1 PASS, fail/skipped/flaky 0; 평균 43.2364ms ≤ 48ms, p95 46.8684ms ≤ 72ms, timeout 0, diagnostics `[]` |
| 단일 artifact matrix | Core·Vue 3.5.0/3.5.43·React 18.3.1/19.3.0·normal install·consumer smoke PASS, 동일 artifact 불변 |

Node는 security 25·license 33·Core boundary 47·Vue boundary 27·Vue package boundary
5개이며 focused와 합산하지 않는다. 최초 perf는 평균 단언에서 중단되어 후속 p95/
diagnostics 단언에 도달하지 않았다. 재검증은 도달했다. 최초 실패 원인은 미확정이며,
나중에 관측한 타 Sortable 작업 부하를 확정 원인으로 기록하지 않는다. **55개 전체
perf의 단일 fresh PASS 실행이 아니라 최초 54 PASS + 승인된 실패 항목 1회 PASS**다.

Artifact는 위 root의 `artifact/comins-table-0.2.1.tgz`, SHA-256
`4ec23ab72726211a3b21cb4a90c15d9f3832b86c9ef2305bd0a1859675ba6096`이다.
Offline 및 Vue 버전별 독립 음성 31개씩(각 신규 10개 포함)은 의도한 타입 거부에
도달했으며 incidental TS2305/2307은 0이다. 이는 registry publish 결과가 아니다.

**현재 남은 묶음은 G07–G11의 5개**다. 28개 partial·fullParity deferred/experimental을
유지하며 V01 모든 교차 조합이나 전체 Vue parity 수락으로 확대하지 않는다. 이번
native props의 clipboard browser는 DOM ClipboardEvent/DataTransfer 범위다. 추가 OS
clipboard·다른 브라우저·실제 모바일·별도 AI 보안 스캔·원격 CI·push/publish/deploy는
미실행이며, 소유권 정적 검토는 보안 스캔이 아니다.

사용자 지정 spawn 설정은 구현 `gpt-6.1-sol` high·검증 `gpt-6-astra` medium이고 capacity
중단 후 동일 검증 세션을 재개했다. Runtime model/effort의 독립 introspection은
불가하므로 설정 전달과 실행 내부 metadata 증명을 구분한다. Governance v1.12는
승인된 로컬 unpublished 기준이다. 기록자는 검증 명령을 재실행하지 않았으며, 이
사후 갱신은 본 문서와 `reports/2026-10-19.md`만 편집했다. 758개 불변성은 gate 시점의
근거이며 문서 추가 후 새 전체 hash 검증을 의미하지 않는다. 제품·테스트·설정 및
동결 snapshot은 이 기록 작업에서 수정하지 않았다.

## 11. G07 controlled Filter popup 최종 로컬 수락 — 2026-10-19 13:09 KST

10절의 G07–G11 잔여 판정과 G04–G06의 perf 54 PASS/1 FAIL·단일 재검증 PASS는
당시 이력으로 보존한다. 이번 G07 수락과 fresh 전체 perf 결과는 별도 실행이다.

G07은 `columnFiltering.openColumnId`의 undefined 비제어형·null 제어형 닫힘과
`onChangeOpenColumnId` 요청 계약을 연결했다. 부모 미반영 시 내부 전이는 없고,
외부 prop 변경은 콜백을 발행하지 않는다. 제어형 해제는 마지막 유효 ID를 이어받아
오래된 내부 상태를 되살리지 않는다. 숨김·삭제·filter 비활성화는 실제 popup을
제거하되 제어형 ID를 변경·통지하지 않는다. Kind/model rule 교체는 열린 draft를
재동기화하고 기존 애플리케이션 소유 Apply/Clear 흐름을 유지한다.

복수 Table/app의 ID·focus 소유권, body Teleport의 owner theme/font/dir/density,
scroll/resize/RAF 위치 추적·viewport clamp/flip 및 listener/frame/stale 작업 정리를
검증했다. 새 public root export나 Core/React·설정·의존성 변경, SSR 지원 확대는 없다.

Focused 근거는 `.local/vue3-evidence/filter-popup-astra-medium-20261019/`다.
`red-20261019T124416/`의 2 PASS/11 FAIL와 public field 누락 lint 1건을 보존한다.
`green-20261019T124817/`은 lint PASS·unit 121 PASS였고, 전환/소유권 회귀를 추가한
`green-focused-20261019T125401/`은 lint PASS·unit 172 PASS·browser 10 PASS/2 FAIL였다.
실패는 존재하지 않는 viewport testid와 body Teleport를 Table 자손으로 찾은 locator
계약이다. `focused-recheck-20261019T125627/`은 G07/Summary browser 5 PASS로
geometry 단언에 모두 도달했으나 기존 batch 자손 locator 1 FAIL을 추가 확인했다.
`batch-recheck-20261019T125757/`은 제품 변경 없이 해당 locator 정합 후 batch 1·
focused perf 6 PASS, fail/skipped/flaky 0이다. 재사용 Header browser 7 PASS와
lint/unit 범위는 summary에 기록하며 중복 수를 합산하지 않는다.

최종 근거 root는
`.local/vue3-evidence/filter-popup-integration-astra-medium-20261019/20261019T125857/`다.
기록 담당이 `summary.json`, `results.json`, `final-negative-diagnostics.json`,
`freeze.json`, 원본/snapshot 전후 입력 manifest와 동결 feature manifest를 직접 읽었다.
HEAD·snapshot HEAD는 `f1053c9853cd01e6ce2a847a0a74a3d2539b92d8`, 765개 입력은
원본/snapshot 동일·모든 gate 전후 불변이다. Snapshot에서 12:58:57–13:09:31 KST에 실행했다.

| 최종 fresh 전체 gate | 실제 결과 |
| --- | --- |
| setup-hooks·`npm run verify` | exit 0; unit 101파일/1,192 PASS, fail/skipped 0; docs·lint·build·경계·packed PASS |
| verify node 검사 | security 25·license 33·Core boundary 47·Vue boundary 27·Vue package boundary 5, 합계 137 PASS |
| 전체 Chromium E2E | 318 PASS, fail/skipped/flaky 0 |
| 전체 performance | 55 PASS, fail/skipped/flaky 0; 이전 perf 단일 재검증과 별도 fresh 실행 |
| 동일 tarball framework matrix | Core closure·normal installs·Vue·React consumers·consumer smoke 5단계 PASS, artifact 불변 |

Artifact는 위 root의 `artifact/comins-table-0.2.1.tgz`, SHA-256
`457fc458eded5cda170c3db2e80522eb42d5a4f9387a22aec367c48020af0b2a`다.
Vue 3.5.0/3.5.43과 React 18.3.1/19.3.0을 같은 artifact로 검사했다. Offline 및
Vue 각 버전의 독립 음성 33개씩 중 신규 popup ID/callback은 의도한 TS2322에
도달했으며 incidental import 오류는 0이다. Registry publish 결과는 아니다.

**현재 남은 묶음은 G08–G11의 4개**다. Vue experimental·fullParity deferred·28개
partial을 유지하며 V01 전체 교차 조합이나 full parity·출시 수락을 뜻하지 않는다.
OS clipboard·다른 엔진/실제 모바일·별도 AI 보안 스캔·원격 CI·commit/push/publish/
deploy는 미실행이다. 정적 소유권 검토와 결정적 security gate는 AI 보안 스캔과 구분한다.

사용자 지정 invocation은 구현/문서 `gpt-6.1-sol` high·검증 `gpt-6-astra` medium이며,
runtime model/effort는 사용 가능한 introspection에서 관측할 수 없다. 승인된 로컬
Contract v1.12는 unpublished다. 기록자는 검증 명령을 재실행하지 않았다. 이번 편집은
본 문서와 `reports/2026-10-19.md`뿐이며 제품·테스트·설정·공개 preview/CHANGELOG·snapshot은
수정하지 않았다. 765개 불변성은 gate 시점의 근거로, 이 사후 기록 후 새 전체 hash
검증을 수행한 것으로 보고하지 않는다.

## 12. G08 drag/transfer payload 최종 로컬 수락 — 2026-10-19 17:33 KST

G08은 coordinator의 legacy `reason: 'rejected'`·source/target Table ID를 보존하며
작업 kind와 상관된 선택적 Core rejection을 추가했다. Duplicate의 typed conflict와
행의 원본 dataIndex를 feedback/콜백에 동일 frozen 객체로 전달한다. Group 작업의
멤버 행 충돌은 `conflict.kind: 'row'`일 수 있으며 일반 Core null에는 가짜 duplicate
정보가 없다. Veto/cancel의 rejection 콜백 0회와 resolver fallback을 유지한다.
데이터 행 before/progress/after에는 선택적 source Group/Table metadata를 원본
dataIndex 기준으로 연결하고 `0`·`'0'`·빈 ID를 구분한다. Group handle의 해당
lifecycle 콜백 미발행과 Group 객체 `unknown`은 유지해 G09로 범위를 넓히지 않았다.

행동 호환성 영향은 Row `after-drag-row.reason` 정정이다. 실제 resolver 거부 conflict
없이 target same-ID만으로 `duplicate-id`였던 경우를 `invalid-target`으로 바꿨다.
모드 불일치처럼 중복 검사 이전 실패가 대상이며 새 회귀로 횟수까지 확인했다.
Coordinator legacy reason과 nested duplicate reason을 서로 바꾼 것이 아니다.

Focused root `.local/vue3-evidence/transfer-payload-astra-medium-20261019/`의
`red-20261019T171816/`은 unit 12 FAIL·lint 15건이다. `green-20261019T172005/`은
lint PASS·unit 118 PASS(신규 12개), `green-focused-20261019T172412/`은 lint PASS·
unit 158 PASS(신규 13개)·browser 11+batch 1 PASS, fail/skipped/flaky 0이다.
이전 G07 이력은 보존하며 단계별 중복 개수는 합산하지 않는다.

최종 root는
`.local/vue3-evidence/transfer-payload-integration-astra-medium-20261019/20261019T172518/`다.
기록자가 summary/results/final-negative/freeze, 원본/snapshot 전후 manifest와
동결 feature manifest, performance-reuse를 직접 읽었다. HEAD·snapshot HEAD는
`f1053c9853cd01e6ce2a847a0a74a3d2539b92d8`, 772개 입력 동일·전후 불변이며
snapshot에서 17:25:18–17:33:45 KST에 실행했다.

| 최종 대상 | 실제 결과 |
| --- | --- |
| setup-hooks·`npm run verify` | exit 0; unit 102파일/1,205 PASS·fail/skipped 0, node 137 PASS, docs·lint·build·경계·packed PASS |
| 전체 Chromium E2E | 320 PASS, fail/skipped/flaky 0 |
| 같은 tarball framework matrix | Core·normal installs·Vue 3.5.0/3.5.43·React 18.3.1/19.3.0·smoke 5단계 PASS, artifact 불변 |
| full performance | 이번 미실행; G07 `20261019T125857`의 fresh 55 PASS 승인 재사용 |

Artifact는 위 root의 `artifact/comins-table-0.2.1.tgz`, SHA-256
`818f843f5c267a3fbe6a422f657ab72470bb03a470f128531e8e77a9d6585dec`다.
Offline 및 Vue 각 버전의 독립 음성은 35개씩이다. 신규 kind/Row fixture는 의도한
TS2322/TS2339를 내며 incidental import 오류는 0이다. Node 137개는 기존
security 25·license 33·Core 47·Vue 27·Vue package 5개다.

성능 재사용 근거는 `performance-reuse.json`이다. 제품 변경 5개
`src/vue/{feature-types,row-drag,transfer-types,transfer,types}.ts`는 payload/type/사유
경로이며 geometry·scroll·pointer RAF·render·virtualization·설정·의존성과 관련
성능 단언은 유지됐다. G07 fresh 55 PASS를 G08의 새 실행으로 표현하지 않는다.
기존 G06 54 PASS/1 FAIL와 단일 재검증 PASS도 소급 변경하지 않는다.

**현재 남은 묶음은 G09–G11의 3개**다. 28개 partial·experimental·fullParity
deferred와 V01 미확인 범위를 유지한다. OS clipboard·다른 엔진/실제 모바일·별도
AI 보안 스캔·원격 CI·commit/push/publish/deploy는 미실행이다. Invocation Sol high/
Astra medium과 별개로 runtime model/effort introspection은 노출되지 않는다.
로컬 Contract v1.12는 승인된 unpublished 기준이다. 기록자는 검증을 재실행하지
않았고 이번 편집은 본 문서와 보고서뿐이다. 772개 불변성은 gate 시점의 근거로,
사후 기록 후 새 전체 hash 검사를 했다는 뜻이 아니다. 제품·테스트·설정·공개
preview/CHANGELOG와 동결 snapshot은 수정하지 않았다.

## 13. G09 Group generic 최종 로컬 수락 — 2026-10-19 18:22 KST

`Props<Row, Group>`·SFC·grouping callbacks·coordinator·transfer intent/result/
conflict/feedback/nested rejection까지 TGroup을 유지한다. Inline SFC와 렌더 함수,
기존 Row cell/header/tree slots를 확인했으며 새 Group slot은 없다. 기본 unknown과
기존 `<Row>` 선언은 유지한다. GroupFn bivariance 제거로 unknown 자리에 좁은
Group 콜백을 넣던 사용은 의도적으로 거부하며 명시 Group 또는 narrowing이 필요하다.

예제 5개의 Group cast를 정합했다. 같은 컴파일러/options/module ID의 runtime emit
비교는 22개 중 21개 동일, 예제 5개와 CominsTable runtime props 동일이다. 유일한
차이는 row-drag integer/bounds guard로, 유효 undefined Group과 잘못된 index를
구분한다. 전부 type-only라고 주장하지 않으며 해당 guard는 8개 unit으로 검증했다.

Focused root `.local/vue3-evidence/group-generics-astra-medium-20261019/`의 RED는
lint 40건, 초기 구현은 제품 타입 오류 2건이었다. 이후 lint PASS와 source 독립
부정 5개의 의도한 TS2339/TS2322를 확인했다. `green-focused-20261019T180600/`의
160 PASS/2 FAIL·unhandled 2건은 immutable 복제 행을 원본과 동일 참조로 가정한
fixture 계약 실패다. `green-recheck-20261019T181004/`의 새 guard unit 8 PASS와
기존 154 PASS 재사용, browser 10 PASS를 구분하며 앞선 미도달/실패를 보존한다.
첫 통합 `20261019T181104`의 BadGroupRows matcher 실패는 정확한 Rows/Membership
거부 문구로 두 runner만 정합했다. 제품 타입과 부정 fixture는 완화하지 않았다.

최종 root는
`.local/vue3-evidence/group-generics-integration-astra-medium-20261019/20261019T181355/`다.
summary/results·negative-diagnostics·performance-reuse·freeze·전후 입력 manifest와
동결 feature manifest를 직접 읽었다. HEAD·snapshot 기준은
`f1053c9853cd01e6ce2a847a0a74a3d2539b92d8`, 781개 입력 동일·전후 불변이며
snapshot에서 18:13:55–18:22:30 KST에 실행했다.

| 최종 대상 | 실제 결과 |
| --- | --- |
| setup-hooks·offline preflight·`npm run verify` | exit 0; unit 103파일/1,213 PASS, node 137 PASS 및 docs·lint·build·경계·packed PASS |
| 전체 Chromium E2E | 320 PASS, fail/skipped/flaky 0 |
| 같은 tarball matrix | Core·normal install·Vue 3.5.0/3.5.43·React 18.3.1/19.3.0·smoke 5단계 PASS, artifact 불변 |
| performance | 이번 미실행; G07 `20261019T125857` fresh 55 PASS 승인 재사용 |

Artifact는 위 root의 `artifact/comins-table-0.2.1.tgz`, SHA-256
`5bd492d05ea6183d9c1b15c4640c7160a1b0af1cec3db56bd117fb8899d358d8`다.
신규 Group positive 및 negative 5개가 offline/각 Vue 버전에서 확인됐고 각 negative는
의도한 단일 TS2339/TS2322이며 import 오류 혼입은 0이다. Source 독립 부정 5개도
별도로 확인했다. 성능은 위 emit 비교와 Core/Browser·geometry/virtualization·설정·
의존성·성능 단언 불변을 근거로 재사용하며 이번 fresh full perf PASS로 표현하지 않는다.

**현재 남은 묶음은 G10–G11의 2개**다. 28개 partial·experimental·fullParity
deferred와 V01 미확인 범위를 유지한다. OS clipboard·다른 엔진/실제 모바일·별도
AI 보안 스캔·원격 CI·commit/push/publish/deploy는 미실행이다. Sol high/Astra medium
invocation과 runtime introspection 미노출을 구분하며 로컬 Contract v1.12는
unpublished다. 기록자는 검증을 재실행하지 않았다. 이번 편집은 audit/보고서만이며
781개 불변성은 gate 시점 기록이다. 사후 기록 후 새 hash 검사나 제품·테스트·설정·
공개 preview/CHANGELOG·snapshot 수정은 수행하지 않았다.

## 14. G10 Playground 조작 최종 로컬 수락 — 2026-10-19 20:10 KST

Header Restore의 초기/Reset 후 enabled·저장값 없을 때 no-op을 정합하고 Pinning의
별도 saved 조건은 유지했다. Toolbar 버튼의 type을 명시하고 기존 Reset·Show right
tables·Reset tree는 지역화된 추가 예제 조작 영역에 보존했다. Context의 mode label과
Select two Rows는 기존 동작이며 label을 신규 추가한 것은 아니다. Many siblings는
checkbox가 아닌 버튼이다. React type만 보완하고 200개 생성·반복 동작을 유지했다.

Focused root `.local/vue3-evidence/playground-controls-astra-medium-20261019/`의
RED16 FAIL 뒤 `green-focused-20261019T195021`은 lint/문서 unit70 PASS·browser
14 PASS/2 FAIL였다. 폭 390 원본/form 모두 첫 RowGrouping 버튼 x=-188.671875,
right=-110.90625, 폭 1280 두 경우 x=301/right=427.25로 확인해 제품 nowrap/clipping
결함으로 분류했다. 첫 toolbar 한 곳의 wrap 보정 후 신규 16 PASS·영향 25 PASS/1 FAIL였다.
나머지 실패는 target scroll 뒤 source 실제 hit가 PRE가 되는 drag helper 순서 문제다.
자연 source 노출/hit→pointer down→target scroll/hit 순서로 보정한 해당 spec 7개가
PASS하여 focused 고유 42개를 수락했다. Force/synthetic drag나 기대 결과 완화는 없다.
앞선 실패·미도달 이력과 좌표 근거는 보고서 및 각 summary/geometry에 보존한다.

최종 root는
`.local/vue3-evidence/playground-controls-integration-astra-medium-20261019/20261019T200337/`다.
summary/reuse-scope/results/freeze·전후 입력 manifest와 동결 feature manifest를 직접
읽었다. HEAD·snapshot HEAD는 `f1053c9853cd01e6ce2a847a0a74a3d2539b92d8`,
782개 입력 동일·전후 불변이며 20:03:37–20:10:58 KST에 snapshot에서 실행했다.

| 대상 | 실제 결과와 재사용 경계 |
| --- | --- |
| fresh setup-hooks·lint·docs·hygiene | 모두 exit 0 |
| fresh 문서 unit | 4파일/70 PASS, fail 0 |
| fresh 전체 Chromium E2E | 336 PASS, fail/skipped/flaky 0 |
| 제품 unit/node/build·matrix | 변경 없는 라이브러리 그래프에 G09 unit1,213·node137·build와 기존 Core/Vue/React artifact 소비자 근거 재사용 |
| performance | 이번 미실행; 라이브러리 CSS/geometry/virtualization 불변으로 G07 fresh55 재사용 |

이번 delta는 예제7·공개문서3·spec3과 보존된 이전 보고2개다. Src/타입·package/
config·의존성의 protected 변경은 없다. **이번 full verify/build/pack/matrix는 미실행**이다.
재사용 matrix는 G09의 Vue 3.5.0/3.5.43·React 18.3.1/19.3.0과 SHA-256
`5bd492d05ea6183d9c1b15c4640c7160a1b0af1cec3db56bd117fb8899d358d8` 대상이다.
CHANGELOG가 달라 현재 전체 tarball byte 동일성이나 새 packed 검증을 주장하지 않는다.
모바일 wrap은 예제 한 toolbar에 한정하며 이번 fresh perf PASS 주장도 하지 않는다.

**현재 잔여는 G11 한 묶음**이다. 28개 partial·experimental·fullParity deferred와
V01 미확인 범위를 유지한다. OS clipboard·다른 엔진/실제 모바일·별도 AI 보안 스캔·
원격 CI·commit/push/publish/deploy는 미실행이다. Sol high/Astra medium invocation과
runtime introspection 미노출을 구분하며 로컬 Contract v1.12는 unpublished다.
기록자는 검증을 재실행하지 않았고 본 audit/보고서 외 파일은 수정하지 않았다.
782개 불변성은 gate 시점 기록이며 사후 추가 후 새 hash 검사를 했다는 뜻이 아니다.

## 15. G11 문서 대응표 수락과 감사 조치 종료 — 2026-10-20 KST

G11 canonical 4개와 short alias를 정합했다. Nested Filter model/open 콜백은
config 함수이며 emit이 아니다. Undefined/null/ID 제어와 부모 미반영 요청 의미를
설명한다. Lazy는 mode prop 추가 없이 append-only 요청으로 대응하고, application
초기/refresh 배열 교체와 replace 로딩 모드 미지원을 구분한다. Detail finite
positive fixed/measured auto·estimate→전역 rowHeight 기본 36, height alias와
unknown/prototype fallback을 정합했다. 실제 mapping/preview/CHANGELOG/검사 6개
파일만 변경했으며 library·scripts·package/lock·설정·공통 routing/layout은 불변이다.

근거 root `.local/vue3-evidence/documentation-alias-astra-medium-20261020/`의
`red-20261020T155519/`은 unit 7 PASS/10 FAIL·browser 2 FAIL였다. 당시 generic
fallback 3개와 open의 오래된 unsupported 설명 및 미도달 단언을 보존한다.
`green-final-20261020T155752/`의 summary/registry-inventory/reuse-scope/
snapshot-hygiene/results와 전후/final 입력 manifest를 직접 읽었다. HEAD 기준은
`f1053c9853cd01e6ce2a847a0a74a3d2539b92d8`, 783개 입력 동결·불변이며 snapshot
cached index의 783개 등록 hygiene도 PASS다. 원본 index는 수정하지 않았다.

| 이번 fresh 대상 | 실제 결과 |
| --- | --- |
| lint·docs·hygiene·snapshot hygiene | 모두 PASS |
| 문서 unit | 5파일/102 PASS, fail/skipped 0 |
| 신규 한영 문서 browser + 기존 docs/framework | 2+5=7 PASS, fail/skipped/flaky 0 |
| 현재 registry 전체 순회 | 한영 각각 28 features/158 options, generic 미분류 0·canonical 4개 누락 0 |

분류 누락 0은 모든 옵션을 지원한다는 뜻이 아니다. 불변 src/scripts/package/lock/
config/공유 구조 범위에 G09 unit1,213·node137·build/기존 artifact matrix, G07 fresh
perf55, G10 전체 E2E336 근거를 재사용했다. 이번 full verify/build/pack/matrix/perf와
전체 E2E는 미실행이며 CHANGELOG가 달라 현재 tarball byte 동일성은 주장하지 않는다.

**G01–G12 감사 확정 사항의 조치를 완료했고 남은 known G 항목은 0개다.** 이는
V01 추가 통합/교차 검증이나 full parity·출시 완료가 아니다. Vue experimental·
28개 partial·fullParity deferred를 유지한다. OS clipboard·다른 엔진/실제 모바일·
원격 CI·별도 AI 보안 스캔·publish/deploy 등은 미실행이다. 다음 단계로 V01의
frozen acceptance를 제안할 뿐 이번 범위에서 자동 실행하지 않았다.

Sol high/Astra medium invocation과 runtime metadata introspection 미노출을
구분하며 승인된 로컬 Contract v1.12는 unpublished다. 기록자는 검증을 재실행하지
않았다. 이번 편집은 새 `reports/2026-10-20.md`와 본 audit뿐이며 10/19 보고서는
보존했다. 783개 불변성은 gate 시점의 근거로, 사후 기록 후 새 hash/hygiene 검사를
뜻하지 않는다. 제품·테스트·설정·공개 preview/CHANGELOG·snapshot은 수정하지 않았다.

## 16. V01 bounded 로컬 수락 — 2026-10-20 KST

조합 3개와 물리 2개·bounded memory 1개를 정의한 범위에서 수락했다. 정확한 matrix와
NS/NT는 `2026-10-20-vue3-v01-verification.md`, 실패·보정 상세는 10/20 보고서에 기록한다.
추가 파일은 전용 spec 2개(각 3 case)·fixture 1개·plan 1개이며 제품 src 변경은 없다.

최종 주근거는 `.local/vue3-evidence/v01-integration-astra-medium-20261020/`의
`endpoint-final-20261020T171209/final-summary.json`이다. Summary/results·raw 측정·
입력 manifest와 `serial-memory-recheck-20261020T171938/summary.json`을 직접 읽었다.
HEAD는 `f1053c9853cd01e6ce2a847a0a74a3d2539b92d8`, 788개 원본/snapshot 입력은
각 실행 전후 불변이다. 최종 delta는 perf spec 1개뿐이므로 관련 입력이 같은
`20261020T164709`의 아래 근거를 재사용한다.

| 검사 | 실제 실행/수락 경계 |
| --- | --- |
| verify·build | 164709 fresh PASS: unit 103파일/1,224·node137, fail/skipped 0 |
| 전체 Chromium E2E | 164709 fresh 341 PASS, fail/skipped/flaky 0 |
| 동일 artifact matrix | Core·normal install·Vue3.5.0/3.5.43·React18.3.1/19.3.0·smoke PASS |
| 최초 전체 perf | 164709 명령58 PASS; sparse 끝행 clip 입증 부족으로 그 endpoint 수락은 철회 |
| 보강 fresh lint/full perf | 171209 lint PASS; perf56 PASS/기존 React heap1 FAIL/1 미실행 |
| 승인된 동일 입력 serial 재검증 | 171938 2 PASS, fail/skipped/flaky 0; 56개 기존 PASS와 함께 수락 |

새 전체58 fresh PASS로 합성하지 않는다. React heap 최초 17,071,644→18,898,708 bytes는
한도18,778,809를 넘었다(+10.70%). Serial은 18,032,348→17,983,432와 미실행됐던
18,642,644→18,123,376으로 PASS했다. 조건·threshold 변경은 없고 최초 원인은 미확정이다.
Artifact SHA-256은 `2ac7678b40316b8ee8f772ca0e9b011278f51d4531eb78186952ea22815b0fe0`다.
Vue 버전별 보고 check47·음성 fixture40·artifact negative control3·browser checkpoint13은
다른 집계 단위로 합산하지 않으며 부수 TS2305/2307은 0이다.

물리 검증은 headed Chromium/1280×900·24px CSS gutter의 실제 mouse만 사용한다.
Body 양끝 각1 gesture, sparse는 extent 변화 뒤 추가1회로 총2 gesture를 사용해
끝 거리≤1px·작은 끝행 전체 세로 clip 노출·교차·실제 hit를 연속4표본에서 확인했다.
Sparse 마지막행 y712.1875–808.1875/clip448.1875–808.1875, scroll=max1,499,641이다.
단일 gesture 후 자동 bottom pinning과 extent 감소는 미검증이다.

최종 Vue memory는 React docs 포함 dev SPA의 warmup1·자연 devtools REPLAY 준비·
최초 유효 baseline3표본의 마지막 값·5 cycle/고정10% budget이다. Baseline22,517,900→
최대23,750,600 bytes(+5.4743%), nodes3420/listeners988/docs3/live684는 동일하다.
Slope127,271.6 bytes/cycle은 진단 전용이다. 초기149MB baseline은 약3초 자연 buffer
해제 후22MB로 감소해 준비 조건을 정합했으며 제품 누수 수정·장기 leak-free 증명은 아니다.

G01–G12 종료 이력은 보존한다. V01의 정의한 로컬 범위 수락도 matrix NT/NS,
default overlay·타 엔진/OS·실제 모바일·OS clipboard·원격 CI·별도 AI 보안 스캔·
출시 미완료를 없애지 않는다. 28 partial·experimental·fullParity deferred는 유지한다.
이전 약485MiB heap은 ignored local에 보존했고 원문 출력/외부 전송은 없다.
Sol high/Astra medium invocation과 runtime introspection 미노출, 로컬 Contract
v1.12 unpublished를 구분한다. 이번 사후 편집은 10/20 보고서·본 audit·V01 plan뿐이다.
10/19 보고서/공개 문서·manifest·CHANGELOG·제품·테스트·설정은 수정하지 않았고
검증을 직접 실행하거나 사후 기록 뒤 새 hash 검증을 했다고 주장하지 않는다.
