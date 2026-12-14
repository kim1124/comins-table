# Vue 3 어댑터: 지원 범위·패키지·렌더링 및 슬롯 계약

설계일: 2026-10-13 KST. 조사 기준: `codex-0.3.0-vue3`, HEAD `f1053c9`.
상태: 사용자 결정과 구현 전 기술 설계. 제품 구현·지원 완료·패키지 게시 기록이 아니다.
공식 Governance `Comins Contract v1.11`을 확인했다.

진행 상태 추가(2026-10-13 KST): 위 상태와 아래 현재 소스 사실·설계 예시는 최초
설계 시점의 스냅샷이다. 이후 T0~T5 로컬 최소 구현과 Astra acceptance가 통과하여
같은 패키지 `/vue`의 experimental `minimal-table-preview`가 개발 브랜치에 존재한다.
아래 전체 기능 대응표의 지원 완료를 뜻하지 않으며 T6 fresh 통합 게이트는 대기 중이다.
현재 npm `0.2.1`에는 이 preview가 없고 Vue 정식 출시·React 28개 기능 동등성은
미완료다. 현재 지원 예시는 [영문](../../user/28-vue-preview.md)·
[국문](../../ko/28-vue-preview.md) preview 가이드, 실제 단계 결과는
[작업 리포트](../../../reports/2026-10-13.md)와
[구현 계획 진행 기록](../plans/2026-10-13-vue3-package-boundary-and-minimal-adapter.md#7-실제-진행-기록2026-10-13-kst)을 기준으로 한다.

## 1. 확정된 방향과 현재 상태

사용자가 이번 대화에서 선택한 방향:

- 같은 `comins-table` 패키지에 `/vue` 진입점을 추가한다.
- React와 Vue가 공통 Core를 사용하는 형제 어댑터 구조로 확장한다.
- 첫 Vue 정식 릴리스는 React 기능 동등성을 기준으로 한다. 최소 Table 완성은 중간 마일스톤이다.
- 기존 application-owned data/callback, client-only 경계와 React 공개 API를 유지한다.

이번 설계의 기술 선택은 아래 계약으로 제안한다. 설계 작성 요청은 구현·push·publish 요청으로 해석하지 않는다.

현재 확인된 사실:

| 구분 | 실제 상태 |
| --- | --- |
| 공통 계층 | `src/core/`는 상태·계산·정책, `src/browser/`는 DOM 실행·측정·요청 취소를 소유 |
| React 계층 | `src/react/`에 연결 코드가 있고, Table 본체와 일부 React UI는 `src/index.tsx` 및 루트 TSX 파일에 남음 |
| 공개 진입점 | 루트 `comins-table`은 React, `/core`는 프레임워크 중립. `/react`, `/vue`, `/core/react`, `/core/vue`는 현재 없음 |
| 보조 진입점 | `/clipboard`, `/selection`은 `./react/core-compat` 재수출이므로 Vue 공통 진입점으로 간주하지 않음 |
| 설치 경계 | React/React DOM 필수 peer와 직접 의존성 `@radix-ui/react-icons`가 있음 |
| Vue 실증 | `test/vue-core-consumer.mjs`와 HTML table fixture만 존재. 실제 Vue Table/SFC 지원은 아직 없음 |

2026-10-12 기록에는 Vue 3.5.43 + packed Core strict 타입·Chromium 11개 시나리오 통과가 있다.
React를 임시 설치에서 제외한 격리 실험이며 일반 설치의 React-free 보장은 아니다. 이번 설계 조사에서 재실행하지 않았다.
참조: [준비 상태](2026-10-12-0.2.2-priorities-and-vue3-readiness.md), [기록](../../../reports/2026-10-12.md).

## 2. 지원 범위와 기능 동등성 기준

### 2.1 플랫폼

- 제안 지원 범위: Vue `>=3.5.0 <4`, ESM, 브라우저 client-only, TypeScript 및 JavaScript 소비자.
- `.vue` SFC의 template/scoped slot과 `h()` 렌더 함수를 정식 소비 방식으로 검증한다. JSX를 사용하기 위해 React 타입을 요구하지 않는다.
- 3.5.0은 최소 버전 검증 대상이며 현재 통과한 버전이라는 뜻이 아니다. 첫 구현 단계에서 최소 버전과 당시 선택한 최신 지원 버전을 정확히 고정해 검증한다.
- Vue 2, SSR/hydration, Nuxt 통합 보장, Vue와 React 사이의 테이블 drag/transfer는 첫 범위에 포함하지 않는다. Nuxt의 client-only 사용 가능성도 별도 소비자 검증 전 지원으로 선언하지 않는다.
- 브라우저 지원 범위와 접근성 기준은 React 제품과 동일하게 유지한다. 실제 지원 브라우저별 결과를 기록한다.

### 2.2 동등성의 기준선

기본 목록은 조사 시점 `docs/feature-manifest.json`의 React `shipped` 28개 항목과 공개 API·지원 조합이다.
구현 착수 시 실제 React 기준 커밋과 manifest를 고정하여 기능별 React/Vue 테스트 대응표를 만든다.
이후 React 변경은 영향 항목과 기준선 갱신을 기록하여 반영하며, 알리지 않고 대상을 늘리거나 줄이지 않는다.

| 구현 묶음 | Vue 정식 출시 목표 |
| --- | --- |
| 기본 표시 | basic/basic-crud, 크기·theme·body, 헤더·열 그룹·pinning, 로딩/빈 상태 |
| 입력·셀 | 셀/행 이벤트, 정렬, 선택·clipboard·편집·Fill, context menu, 공개 ref 명령 |
| 내장 UI | button/input/checkbox/radio/select/toggle/progress/menu/virtual-list 및 헤더·셀 배치 의미 |
| 레이아웃 | 열 이동·폭 조정·숨김, 가상화, 고정/자동 행 높이, 상세 행 높이·스크롤 유지 |
| 행 모드 | Tree, Group, Summary, 상세 행, 필터, 행 이동·Vue 테이블 간 이동 |
| 데이터 로딩 | pagination, append infinite/lazy loading, Viewport datasource·요청 취소·오래된 응답 배제 |
| 데이터 보조 API | 현재 CSV Import, CSV/JSON Export 및 Tree/Group 준비 함수 등 기준선에 포함된 공통 API |

함수명·React Hook·SyntheticEvent를 그대로 복제하는 것을 동등성으로 정의하지 않는다.
동일 입력과 사용자 조작의 데이터 결과·상태 변화·지원 제한·접근성·스타일 역할이 대응해야 한다.
Vue에서는 native event, composable, template ref, scoped slot으로 제공할 수 있다.

0.2.2와의 관계:

- [렌더링 API 설계](2026-10-12-rendering-api-migration-design.md)의 `.render` 의미·Summary·커스텀 셀 툴팁은 Vue에도 적용할 목표 계약이다. 현재 구현 완료로 취급하지 않는다.
- 신규 값 목록 필터의 세부 상태 타입, Excel 엔진/입출력 정책은 기존 별도 설계 항목이다. 이 문서는 해당 기능을 새로 설계하거나 완료 처리하지 않는다.
- Vue 기준선에 0.2.2 기능을 반영할 때에는 완료된 Core·동작 계약과 검증된 변경을 사용한다. 아직 없는 기능에 빈 props나 `any` payload를 먼저 공개하지 않는다.
- 0.2.2 전체 릴리스는 Vue 설계·기반 구현의 선행 조건이 아니다. 관련 렌더 영역과 신규 필터를 구현하기 전 해당 계약을 확보해야 한다.

### 2.3 그대로 유지할 조합 제한

| 모드 | 유지할 제한 |
| --- | --- |
| Filtered Flat | row drag/table transfer/lazy/infinite 조합 금지 |
| Grouped | pagination/lazy/infinite 금지. Filtered Grouped의 row drag/transfer 제한 유지 |
| Tree | flat filter/group/pagination/lazy/infinite/table transfer/row detail과 결합 금지 |
| Viewport | Tree/group/detail/row drag/append loading/pagination 금지. 내장 정렬·필터·자동 Summary 금지 |
| 공통 | ID `1`과 `"1"` 구별, 표시/원본/Viewport 절대 위치 구별, Fill 반복이며 자동 수열 생성 아님 |

React props union과 runtime guard를 함께 기준으로 삼는다. Vue template 검사로 잡히지 않는 금지 조합은 runtime guard로 차단한다.
기존 manifest의 SSR, server-side row model, pivot, charts, AI assistant 미지원도 유지한다.

## 3. 패키지와 소스 구조

`core/react`와 `core/vue`는 각각 **Core + React**, **Core + Vue**의 조합을 뜻한다.
Core 내부에 UI 어댑터를 넣거나 `comins-table/core/vue`를 공개하는 구조가 아니다.

```text
comins-table                -> 기존 React UI / 타입 / 호환 API
comins-table/vue            -> 신규 Vue UI / 타입 / composable
comins-table/core           -> 프레임워크 중립 공개 데이터 API
comins-table/clipboard      -> 기존 React 호환 API 유지
comins-table/selection      -> 기존 React 호환 API 유지
comins-table/styles.css     -> 공통 CSS

src/core/                  <- React와 Vue가 공유하는 순수 정책/계산
src/browser/               <- React와 Vue가 공유하는 DOM/요청 실행
src/react/ + 기존 루트 TSX   -> React 생명주기/렌더링/호환 처리
src/vue/                   -> Vue 생명주기/렌더링/타입
src/vue.ts                 -> 신규 공개 facade; dist/vue.js, dist/vue.d.ts
```

- 기존 루트와 `/core`, `/clipboard`, `/selection`, `/styles.css`를 유지한다. 불필요한 `/react` 별칭, `/browser` 공개 진입점, 별도 npm 패키지를 추가하지 않는다.
- Vue → Browser/Core, React → Browser/Core, Browser → Core만 허용한다. Vue → React, React → Vue, Core → Vue/React/DOM을 금지한다.
- Vue 어댑터는 같은 패키지 내부의 state reconciliation, change detection, row projection을 재사용할 수 있다. 재사용을 위해 Core 내부 전체를 공개 export할 필요가 없다.
- React 본체를 모두 `src/react/`로 옮기는 작업은 선행 조건이 아니다. 공유가 필요한 순수 정책·DOM 실행만 집중 회귀 검증과 함께 추출한다.
- Vue 공개 helper는 공통 연산이면 `/core`로 안내하고, Vue 메타데이터를 받는 경우 `/vue` wrapper를 제공한다. React 호환 상태/열 타입을 Vue에 import하지 않는다.

### 3.1 설치 의존성

목표 package metadata는 React `>=18.0.0 <20.0.0`, React DOM 같은 범위, Vue `>=3.5.0 <4`를 peer로 두고
각각 `peerDependenciesMeta.optional: true`로 설정한다. 사용하는 프레임워크는 소비자가 명시적으로 설치한다.

- React 소비자: `comins-table` + `react` + `react-dom`.
- Vue 소비자: `comins-table` + `vue`.
- Core 전용 소비자: `comins-table`만 설치. UI 런타임/타입이 필요하지 않아야 한다.
- optional peer는 해당 UI가 프레임워크 없이 동작한다는 뜻이 아니다. 설치 가이드와 누락 peer 오류 소비자 검증을 제공한다.
- `optionalDependencies`는 이 목적에 사용하지 않는다. 기본 설치 시 다른 UI 의존성을 끌어올 수 있는 경로를 남기지 않는다.

`@radix-ui/react-icons`를 직접 runtime dependency로 유지한 채 peer만 optional로 바꾸는 것은 불충분하다.
아이콘은 현재 사용분의 라이선스가 확인된 프레임워크 중립 SVG 데이터로 공유하고 각 어댑터에서 렌더링하는 방향을 채택한다.
출처·라이선스/NOTICE·기존 외형·CSS class/ARIA 회귀를 확인한 뒤 직접 React 아이콘 의존성을 제거한다.
이 문서에서는 SVG 복제나 의존성 변경을 실행하지 않는다. 실제 재사용 시 Governance 라이선스 정책을 적용한다.

한 패키지 tarball에 양쪽 어댑터 파일이 포함되는 것은 허용한다. 설치된 의존성, 소비자 번들, 선언 파일의 전이 참조를 별도로 검사한다.
Vue 번들·타입에는 React/React DOM/JSX runtime/React 타입이 없어야 하며, React 소비자에는 Vue 설치를 요구하지 않는다.

### 3.2 빌드·타입

- Vue facade를 독립 entry로 빌드하고 `vue`는 external peer로 유지한다. React entry와 공유 chunk에 UI runtime이 섞이지 않게 검사한다.
- Vue SFC를 채택하는 파일에는 Vue 빌드 플러그인과 선언 생성 경로를 적용한다. React JSX와 Vue template/JSX 변환을 파일 범위로 구분한다.
- `vue-tsc` 기반 packed SFC 소비자 검증을 추가한다. 기존 `tsc`만 통과한 것으로 SFC 계약을 완료 처리하지 않는다.
- Vue·compiler·플러그인·vue-tsc의 정확한 dev 버전은 실제 구현 시 현재 TypeScript/Vite와 호환 검증 후 고정하고 lockfile에 기록한다. 이번에 버전을 추측해 설치하지 않는다.
- 스타일 entry와 CSS side effects는 기존대로 유지한다. theme/CSS token은 공통이며 프레임워크별 global reset을 추가하지 않는다.

## 4. Vue props/events와 상태 계약

### 4.1 데이터와 명령

- 기본 입력 이름 `data`, `columns`, `getRowId`, Tree/Group/Viewport discriminator와 데이터 형태를 유지한다.
- 데이터 변경 알림은 `change-data`로 제공한다. 애플리케이션이 새 배열/Tree/Viewport snapshot을 props로 반영한다. 입력 데이터의 직접 변경이나 숨겨진 서버 저장은 하지 않는다.
- 첫 버전은 `:data` + `@change-data`를 표준으로 삼는다. `v-model:data`/`update:data`를 중복 제공해 동일 변경을 두 번 알리지 않는다.
- 상태는 Core의 immutable 결과와 참조 보존을 사용하고 Vue에서는 shallow state holder로 연결한다. 중복 emit과 prop 반영 루프를 방지한다.
- 데이터/열 정의는 교체 기반 계약으로 문서화한다. 같은 객체를 깊게 변경하는 자동 추적을 무제한 deep watch로 추가하지 않는다. 프레임워크 proxy를 무조건 벗겨 사용자 데이터의 identity를 바꾸지도 않는다.
- 한 번의 명령에서 변경된 항목만 data → selection → column layout → sort → sort model 순서로 알린다. 부모 props 재동기화에서는 data/layout을 다시 알리지 않는 기존 정책을 보존한다.
- 같은 tick의 여러 명령은 직전 계산 결과에 이어서 계산하고, 부모가 다음에 반영한 props와 reconcile한다. 부모의 반영 거부·지연·데이터 교체도 회귀 대상으로 둔다.
- 공개 `CominsTableRef<TData>`는 `/vue`에서 독립 제공한다. 현재 명령의 이름·반환 의미와 모드 제한을 유지하고 template ref에 expose한다. 내부 store/DOM registry는 노출하지 않는다.

### 4.2 알림과 반환값 콜백 구분

| React 계약 | Vue 계약 | 의미 |
| --- | --- | --- |
| `onChangeData` | `@change-data` | application-owned 새 data 알림 |
| `onChangeSelection`, `onChangeColumnLayout` | `@change-selection`, `@change-column-layout` | 선택·열 배치 알림 |
| `onChangeSort`, `onChangeSortModel`, `onChangeExpandedRowIds` | `@change-sort`, `@change-sort-model`, `@change-expanded-row-ids` | 정렬·상세 행 확장 알림 |
| `onClickCell`, `onClickRow`, `onDoubleClickCell`, `onDoubleClickRow` | `@click-cell`, `@click-row`, `@double-click-cell`, `@double-click-row` | native event와 동일 행·열 좌표 의미 |
| `onContextMenuCell`, `onContextMenuRow`, `onKeyDownCell`, `onKeyDownRow` | `@context-menu-cell`, `@context-menu-row`, `@key-down-cell`, `@key-down-row` | DOM 이벤트 취소/내부 조작 우선권 유지 |
| `onRowDrag`, `onAfterDragRow`, `onClipboardError` | `@row-drag`, `@after-drag-row`, `@clipboard-error` | 알림 |
| `onBeforeRowDrag` | `beforeRowDrag` 함수 prop | `false` 거부, `void` 허용. emit 반환값으로 판정하지 않음 |
| `onLazyLoad` | `loadRows` 함수 prop | 요청 객체/AbortSignal 및 `void \| Promise<void>` 계약 유지 |
| `onLoadMore` | `@load-more` | 반환값 없는 추가 로딩 요청 알림 |
| Viewport `onRequest` / `getRows` | 함수형 `requestRows` / composable `getRows` | 완료·오류·취소를 소유하는 함수 계약 유지 |
| `getRowId`, parse/validate/sort, transfer guard 등 | 함수형 설정 유지 | 반환값에 의미가 있는 정책 함수는 일반 이벤트로 변환하지 않음 |

실제 이벤트를 `emits`에 선언하여 attrs fallthrough로 두 번 실행되지 않게 한다.
Vue payload는 native MouseEvent/PointerEvent/KeyboardEvent를 사용하며 React SyntheticEvent 타입을 참조하지 않는다.
Vue `class`/`style`과 기존 설정의 `className` 역할을 명시적으로 연결하고, wrapper/row/cell의 적용 위치를 보존한다.

## 5. 렌더링 API와 scoped slot 대응

### 5.1 공통 원칙

- 설정 객체에서 UI를 반환하는 진입점은 마지막 이름을 `render`로 통일한다. Vue 반환 타입은 `VNodeChild`이며 Promise나 컴포넌트 정의 객체를 직접 반환하지 않는다.
- 사용자 컴포넌트는 render 함수에서 `h(Component, props)`, SFC에서는 `<Component />`로 렌더링한다. 함수 형태만 보고 컴포넌트 생성자와 일반 callback을 구별하지 않는다.
- Vue는 신규 API이므로 React deprecated 이름(`renderer`, `renderRowDetail`, 정적 `loadingComponent` 등)을 새로 도입하지 않는다. 기존 React 이름은 0.x 동안 유지하며 0.3.0에서 제거하지 않는다.
- Core에는 Vue VNode, Vue slot, ReactNode, DOM ref/event를 전달하지 않는다. 데이터 정책을 allowlist로 투영하고 UI 메타데이터는 Vue adapter가 보관한다.
- 콘텐츠를 바꾸는 계약이다. 외부 `table`/`tr`/`td`/`th`, Tree 들여쓰기·펼침 버튼, 선택·측정용 구조는 Table이 소유한다.

### 5.2 영역 대응표

모든 slot payload는 객체다. 아래 render payload의 데이터·좌표 의미를 유지하고, 기본 표시가 있는 영역에는
`defaultContent: VNodeChild`와 `DefaultContent: FunctionalComponent`를 slot 전용으로 제공한다.
`DefaultContent`는 해당 영역의 현재 기본 콘텐츠를 출력하는 Vue 전용 컴포넌트이며 `<component :is="DefaultContent" />`로 사용한다.

| 영역 | Vue 설정 경로 | Vue scoped slot | 핵심 payload / 기본 콘텐츠 |
| --- | --- | --- | --- |
| 셀 | `column.cell.render` | `cell` | `{ row, column, value, selection }`; 내장 components/format 값 |
| 헤더 | `column.header.render` | `header` | `{ column, layout, sort }`; 내장 components/label |
| 상세 행 | `rowDetail.render` | `row-detail` | `{ row }`; 추가 콘텐츠 없음 |
| 그룹 콘텐츠 | `rowGrouping.content.render` | `group-content` | 기존 Group render payload의 Vue 타입; 기본 그룹 콘텐츠 |
| 그룹 라벨 | `rowGrouping.label.render` | `group-label` | render는 `group` 자체, slot은 `{ group, defaultContent, DefaultContent }` |
| Tree 앞 | `treeSlots.leading.render` | `tree-leading` | Tree visible-row payload; 추가 콘텐츠 없음 |
| Tree 본문 | `treeSlots.content.render` | `tree-content` | Tree visible-row + `defaultContent`; 기본 셀 콘텐츠 |
| Tree 뒤 | `treeSlots.trailing.render` | `tree-trailing` | Tree visible-row payload; 추가 콘텐츠 없음 |
| Summary | `summary.columns[columnId].render` | `summary-cell` | `{ column, rows, value, values, formattedValue }`; format 결과 |
| 셀 툴팁 | `column.cell.tooltip.render` | `cell-tooltip` | 셀 payload; 추가 콘텐츠 없음 |
| 이동 거부 안내 | `tableTransfer.rejectionFeedback.tooltip.render` | `transfer-rejection-tooltip` | render는 rejection 자체, slot은 `{ rejection, defaultContent, DefaultContent }` |
| 로딩 | `loadingContent.render` | `loading` | render 무인자; slot은 기본 콘텐츠 helper만 포함 |
| 빈 상태 | `emptyContent.render` | `empty` | render 무인자; slot은 기본 콘텐츠 helper만 포함 |
| 값 목록 필터 트리거 | `column.filter.trigger.render` | `filter-trigger` | 별도 필터 모델 + Vue event/ref/ARIA 바인딩 |
| 값 목록 필터 항목 | `column.filter.option.render` | `filter-option` | 별도 옵션 모델; 선택 컨트롤을 제외한 콘텐츠 |
| 값 목록 필터 패널 | `column.filter.panel.render` | `filter-panel` | 별도 필터 모델 + 바인딩 + option 콘텐츠 렌더 도우미 |

필터 3개 영역은 0.2.2 값 목록 필터 설계에 의존하는 예약 계약이다. 현재 필터의 지원 완료 표시에 섞지 않는다.
나머지 영역도 실제 구현·타입 검증 전에는 공개 가이드에 사용 가능한 API로 게시하지 않는다.
slot은 Table 전체에 적용되며 열별 분기는 payload.column.id로 수행한다. 첫 버전에 동적 `cell-<id>` 슬롯 이름 규칙을 추가하지 않는다.

### 5.3 우선순위와 반환값

각 렌더 영역은 다음 순서로 하나의 경로만 선택한다.

1. 해당 영역에 callable `render`가 있으면 실행한다.
2. render가 없거나 설정 값이 `undefined`이고 해당 named slot이 존재하면 그 slot을 실행한다.
3. 둘 다 없으면 기본 콘텐츠를 표시한다.

render와 slot을 동시에 제공하면 render가 우선하고 slot은 호출하지 않는다.
render의 **설정 부재**와 실행 후 **반환값 undefined**는 구별한다.
선택한 render가 undefined를 반환하면 바로 기본 콘텐츠로 가며 낮은 우선순위 slot을 호출하지 않는다.

| 선택한 render의 반환값 | 결과 |
| --- | --- |
| `undefined` | 기본 콘텐츠 |
| `null`, `false`, `""`, 빈 배열 | 해당 콘텐츠를 비움; Table 소유 구조 유지 |
| `0` | 숫자 0 표시 |
| 그 밖의 유효한 VNodeChild | Vue 콘텐츠로 렌더링 |
| 예외 | Vue error boundary/앱 오류 처리로 전달; fallback으로 숨기지 않음 |

named slot은 함수의 존재 여부로 선택한다. 선택 후 빈 배열/comment-only/조건부 빈 결과가 나와도 콘텐츠를 비운다.
Vue의 일반 `<slot>` fallback 판정에 의존하여 빈 slot을 기본 콘텐츠로 되돌리지 않는다.
slot 함수는 Vue 렌더링 과정에서 호출하고 setup/watch에서 미리 실행하거나 결과를 오래 캐시하지 않는다.
SFC에서 부분적으로 기본 표시를 유지하려면 아래처럼 `DefaultContent`를 명시적으로 렌더링한다.
slot 반환 타입의 정적 검사만으로 빈 결과 의미를 보장하지 않고 SFC runtime 테스트를 수행한다.

### 5.4 payload·기본 콘텐츠의 소유권

- `TData`와 `TGroup` 추론을 유지하고 단일 컬럼 render의 `TValue`를 보존한다. 여러 타입의 열을 받는 공통 `cell` slot의 value는 안전한 공통 타입/unknown이며 임의로 any로 넓히지 않는다.
- row.id, row.index, row.dataIndex, column.id/index 의미는 React 모드별 계약과 같다. Viewport skeleton에는 업무 render/slot/getRowId를 호출하지 않는다.
- `DefaultContent`는 동일 custom render/slot을 재진입하지 않는 기본 경로를 렌더링한다. Tree 본문의 기본 경로는 이미 선택된 셀 콘텐츠를 포함할 수 있지만 Tree slot 자체를 다시 호출하지 않는다.
- 같은 표시 영역에서 `DefaultContent`의 컴포넌트 타입 identity를 유지하고 현재 payload를 갱신한다. 매 render마다 새 컴포넌트 타입을 만들어 내장 input의 draft/focus를 remount로 잃지 않도록 검증한다. 해당 영역이 제거되면 보유한 참조를 해제한다.
- `defaultContent`/helper는 해당 render cycle의 콘텐츠다. 다른 행·다른 Table·다음 cycle로 보관하지 않는다. VNode 중복 배치가 필요한 경우 Vue 측에서 안전하게 별도 생성/복제한다.
- 그룹 content → 기본 group label, Tree content → 기본 cell 표시처럼 서로 다른 영역의 조합은 허용한다. 같은 영역의 callback을 fallback 때문에 중복 호출하지 않는다.
- Summary는 aggregate → format → render/slot 순서다. 원본 value와 formattedValue를 구분하며 명시적 빈 결과를 summary.label로 다시 채우지 않는다.
- `format`, `aggregate`, `label`, `components`, class/style은 별도 역할을 유지한다. Vue의 표시값/이벤트 타입만 adapter 타입으로 연결한다.

### 5.5 툴팁·필터·스타일

- 셀 tooltip의 문자열 또는 문자열 반환 함수는 native title을 사용한다. render/slot 경로는 커스텀 tooltip이며 title을 중복 표시하지 않는다.
- tooltip render가 없고 `cell-tooltip` slot이 있으면 그 slot이 문자열 title보다 우선한다. 선택된 custom 경로가 비어도 title로 되돌아가지 않는다.
- 커스텀 셀 tooltip은 Table당 하나의 controller로 hover/focus/Escape/스크롤/셀 재사용·제거/unmount를 처리한다. role=tooltip과 aria-describedby를 사용하고 기존 ARIA ID를 보존한다.
- 이동 거부 tooltip은 기존 상태 알림과 별도 생명주기를 유지한다. 셀 tooltip에 대화형 popover/폼 지원을 추가하지 않는다.
- filter-option은 체크 컨트롤 밖의 콘텐츠, filter-panel은 검색·선택 등을 포함한 패널 내부를 바꾼다. 팝업 위치·외부 클릭·focus 복귀 경계는 Table 소유다.
- 커스텀 trigger/panel은 제공된 ref·event·ARIA binding을 실제 요소에 연결해야 한다. panel을 선택한 경우 option slot은 자동 삽입하지 않으며 제공된 렌더 도우미로 명시 호출한다.
- custom render/slot은 기존 wrapper class/style을 제거하지 않는다. 스타일 우선순위와 input/button의 키보드·포인터 우선권은 React 기능별 계약을 보존한다.

## 6. 소비자 예시 — 구현 후 제공할 문법

아래는 아직 컴파일되지 않은 설계 예시다. 실제 `/vue` export는 현재 존재하지 않는다.

```vue
<script setup lang="ts">
import { shallowRef } from 'vue';
import { CominsTable, type CominsTableColumn } from 'comins-table/vue';
import 'comins-table/styles.css';

type Row = { id: string; name: string; status: string };
const rows = shallowRef<Row[]>([{ id: 'a', name: 'Alpha', status: 'ready' }]);
const columns: CominsTableColumn<Row>[] = [
  { field: 'name', label: 'Name', sort: true },
  { field: 'status', label: 'Status' },
];
const getRowId = (row: Row) => row.id;
const replaceData = (next: Row[]) => { rows.value = next; };
</script>

<template>
  <CominsTable
    :data="rows"
    :columns="columns"
    :get-row-id="getRowId"
    @change-data="replaceData"
  >
    <template #cell="{ column, value, DefaultContent }">
      <span v-if="column.id === 'status'" class="status-badge">{{ value }}</span>
      <component :is="DefaultContent" v-else />
    </template>
    <template #empty>표시할 데이터가 없습니다.</template>
  </CominsTable>
</template>
```

render 함수 방식은 `cell: { render: ({ value }) => h(StatusBadge, { value }) }`다.
이 설정을 가진 열에서는 공통 `cell` slot을 실행하지 않는다. `render: StatusBadge`는 컴포넌트 등록 문법이 아니다.
Tree/Viewport props와 template ref는 각각의 제네릭·모드 타입 fixture로 추가 검증한다.

## 7. 구현 순서와 검증 인수 조건

| 단계 | 작업 | 통과 기준 |
| --- | --- | --- |
| A | `/vue` 빌드·선언·optional peers·아이콘 분리 | 일반 Vue 전용 설치에서 React/React DOM/types 없음. React 설치에서 Vue 불필요. Core-only 설치 독립성 |
| B | Vue props/event bridge와 기본 Table/SFC | data 반영·교체·불변성·ID·통지 순서, template 제네릭과 native event 타입, mount/update/unmount |
| C | 표준 render/slot·내장 UI | 대응표 각 행의 precedence/빈값/default/예외, slot 부모 반응성·콜백 교체·사용자 input 상태 유지 |
| D | 가상화·입력·측정·모드 확장 | 기존 모드별 동작·금지 조합, 브라우저 focus/scroll/포인터, 요청 취소·오래된 결과 차단·자원 해제 |
| E | 기능 동등성·문서·소비자 검증 | 기준선 전체 대응표, 양 언어 문서와 Vue Playground, 동일 최종 tarball의 React/Vue/Core 소비자 통과 |

추가 필수 사례:

1. render와 slot 동시 지정 시 선택되지 않은 callback 0회, render undefined 시 slot 0회, 빈 SFC slot의 숨김 보존.
2. `DefaultContent` 재귀 없음, Tree 기본 셀과 내장 components 보존, Summary 첫 셀 null과 숫자 0 처리.
3. 부모 slot의 reactive 값 변경, 열 render 교체, 정렬/가상화 중 행 ID 변경, tooltip ARIA stale 참조 제거.
4. Tree/Viewport 금지 props와 row-detail slot을 함께 차단. 타입 우회/JavaScript 사용에서도 runtime guard 유지.
5. 순수 Core 객체의 runtime 참조 그래프에 VNode/slot/event/ref가 없고, Vue 선언 파일이 React 타입을 요구하지 않음.
6. packed `.vue` fixture의 행/그룹 타입 추론, 잘못된 필드의 실패 대조군, native event, generic template ref, 선택한 Vue 최소/상한 검증 버전.
7. 기존 Vue/Core 실증을 보조 검사로 보존하되 React 폴더 이동 없는 정상 설치 검사를 별도로 추가. 일반 설치 검사를 실증 runner로 대체하지 않음.
8. table 두 개·반복 mount/unmount·페이지 전환·요청 중 unmount에서 listeners/observers/frames/requests와 DOM registry가 정리됨.

구현 이후 검증 명령은 기존 `npm run verify`, 영향받는 Playwright, 공유 UI 변경 시
`npm run test:e2e -- --workers=1`, 가상화/스크롤 변경 시 focused perf 후 `npm run test:perf -- --workers=1`을 따른다.
Vue-specific 타입·소비자 gate는 실제 추가한 스크립트 이름을 기록해 연결한다. 아직 없는 명령을 실행한 것처럼 기재하지 않는다.
공개 가이드 변경 시 `npm run test:run -- test/user-docs.test.ts`를 수행한다.
이번 설계 작성에는 제품 테스트 전체를 실행하지 않고 문서 차이·링크·정합성만 확인한다.

## 8. 후속 상세 설계 경계

- 완료된 선택: 동일 패키지 `/vue`, 공통 Core/Browser, React 기능 동등성, client-only 유지.
- 이번 문서의 기술 계약: Vue 버전 목표, 의존성 분리, props/events 분류, render/slot 명명·우선순위·빈값·기본 콘텐츠·DOM 소유권.
- 구현 직전 확인: 실제 React 기준 커밋, Vue 빌드 도구 버전 조합, 아이콘 출처/라이선스, 공개 export inventory와 feature-by-feature 테스트 대응표.
- 별도 기능 설계 의존: 값 목록 필터의 옵션 식별·선택·검색 모델과 정확한 binding payload. 그 기능의 구현에만 선행하며 기본 Vue 어댑터를 막지 않는다.
- 아직 미실행: Vue UI 구현, 패키지/lockfile 변경, fresh 타입/E2E/성능 소비자 검증, 커밋·원격 쓰기·게시.

## 9. 근거

저장소: `src/core.ts`, `src/core/model.ts`, `src/react/model.ts`, `src/react/state.ts`, `src/react/viewport.ts`,
`src/browser/viewport-requests.ts`, `src/index.tsx`, `src/react-types.ts`, `src/clipboard.ts`, `src/selection.ts`,
`src/table-icons.tsx`, `package.json`, `vite.config.ts`, `docs/feature-manifest.json`.

공식 자료 확인일: 2026-10-13 KST. 아래는 Vue/npm 메커니즘의 근거이며 Comins 지원 완료의 근거가 아니다.

- [Vue slots](https://vuejs.org/guide/components/slots.html): named/scoped slot과 부모 렌더 범위.
- [Vue render functions](https://vuejs.org/guide/extras/render-function.html): VNode·함수형 slot·렌더링 모델.
- [Vue SFC script setup](https://vuejs.org/api/sfc-script-setup.html): generic/defineSlots/defineExpose. slot 반환 타입 검사에는 한계가 있어 runtime 검증 필요.
- [Vue events](https://vuejs.org/guide/components/events.html): emits와 이벤트 이름·payload. 정책 함수와 Promise executor의 분리는 본 설계의 판단.
- [Vue shallowRef](https://vuejs.org/api/reactivity-advanced.html#shallowref): Core 결과를 얕은 상태 holder에 연결하는 근거.
- [Vue TypeScript tooling](https://vuejs.org/guide/typescript/overview.html): SFC의 vue-tsc 검증 경로.
- [npm peerDependenciesMeta](https://docs.npmjs.com/cli/v11/configuring-npm/package-json/#peerdependenciesmeta): optional peer 자동 설치 제외.
- [Comins Contract v1.11](https://github.com/kim1124/comins-governance/blob/main/COMINS_CONTRACT.md): 적용 범위·공개 API·프레임워크 peer·검증 규칙.

## 10. 최소 구현 진행과 미완료 경계(2026-10-13 KST)

현재 로컬 구현은 client-only·소량 Flat·비가상 Table, 교체 기반 data/columns/getRowId,
단일·다중 정렬과 행 선택, 정확히 9개 ref 명령, native wrapper 속성·이벤트 및
cell/header/loading/empty의 render·scoped slot·기본 콘텐츠 helper로 한정된다.
Core에는 Vue VNode·slot·event·ref를 전달하지 않으며 기존 React entry와 shipped
28개 목록을 유지한다. 전체 Tree/Group/Viewport·pagination·가상화·편집/clipboard/
Fill·drag/transfer·내장 UI·tooltip 지원은 후속 설계·구현·검증 범위다.

T5의 실제 정상 설치 matrix는 같은 artifact에서 Core-only, Vue 3.5.0/3.5.43,
React 18.3.1/19.3.0을 검증했다. Vue는 반대 프레임워크가 없는 설치 직후 증거,
strict packed SFC·양 언어 문서 예제·production JS/CSS·실패 대조군 및 실제
production Chromium을 통과했다. 이것은 자동화된 브라우저 증거이며 별도
Computer Use/주관적 시각 평가 또는 전체 지원 브라우저 인증을 뜻하지 않는다.

적용 정책은 승인된 verified Governance v1.12의 미게시 로컬 adoption이다.
stock TypeScript 7과 선택 vanilla vue-tsc의 실제 호환 실패는 보존했고 private
exact bridge는 개발 검증 companion일 뿐 제품 런타임 요구가 아니다. 최초 설계의
v1.11 원격 조회·미구현 사실은 역사적 맥락으로 유지한다. 상세 근거는
[2026-10-13 리포트](../../../reports/2026-10-13.md) 및 로컬
`.local/vue3-evidence/t5-acceptance.md`에 있다.

T6 fresh 전체 verify·최종 artifact 소비자·React E2E·최종 리포트 판정은 아직 남아
있다. 커밋·원격 CI 실행·push·publish·배포는 수행하지 않았으며 최소 구현 완료를
정식 Vue 릴리스나 이 설계 전체의 완료로 표시하지 않는다.
