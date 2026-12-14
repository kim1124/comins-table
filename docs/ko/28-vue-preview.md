# Vue 3 개발 preview

이 문서는 **미출시 `codex-0.3.0-vue3` 개발 브랜치의 구현**을 설명합니다. 현재 npm의 `comins-table@0.2.1`에는 이 Vue preview가 없으며, 해당 레지스트리 버전을 설치하면 `/vue`를 사용할 수 있는 것이 아닙니다. preview 소비자는 해당 브랜치에서 생성한 신뢰할 수 있는 로컬 tarball을 사용합니다. 정식 출시 공지가 아닙니다.

## 패키지와 설치 경계

### 저장소 Playground 시작

개발 checkout의 의존성을 설치한 후 `npm run dev:vue`를 실행하고 터미널 프로세스를
유지합니다. 임시 packed 소비자 앱이 아닌 정식 Playground의
`http://127.0.0.1:4002/vue/docs/getting-started`를 엽니다. `npm run dev:react`는
`/docs/getting-started`를 열며 기존 `npm run dev`는 그대로 유지합니다.
4002 포트가 사용 중이면 `-- --port 4003`을 추가하고 해당 포트에 접속합니다.

프레임워크 탭은 문서 호스트를 공유하면서 실제 React 또는 Vue Table 런타임을
선택합니다. 전환 시 현재 페이지·query·hash와 선택한 언어를 유지합니다.
좌우 화살표·Home·End는 탭 포커스를 이동하고 Enter·Space는 선택을 실행합니다.
현재 선택 탭은 강조 표시합니다. Vue 동등성 미완료 안내와 기능별 `partial`
표시는 유지하며, 연결된 28개 preview는 모두 부분 지원이지 React 동등성 완료가
아닙니다. 레지스트리 제공 상태나 전체 Vue 지원 완료를 변경하는 안내가 아닙니다.

별도 Vue 패키지 없이 동일 `comins-table` 패키지를 사용합니다. 로컬 `.tgz`와 애플리케이션에 필요한 런타임을 함께 설치합니다.

- Core 전용: `comins-table/core`를 import합니다. React·React DOM·Vue 런타임 및 프레임워크 타입은 필요하지 않습니다.
- React: `comins-table`과 필요한 React `/clipboard`·`/selection` entry를 import하고 React·React DOM 18 또는 19를 제공합니다.
- Vue: `comins-table/vue`를 import하고 Vue `>=3.5.0 <4`를 제공합니다. React·React DOM·React 타입은 필요하지 않습니다.
- 두 UI adapter의 CSS는 정확한 side-effect import `comins-table/styles.css`로 연결합니다.

세 프레임워크 peer는 모두 optional로 표시됩니다. 사용하지 않는 프레임워크의 설치를 피하기 위한 경계이며, 선택한 UI의 런타임까지 선택 사항이라는 의미는 아닙니다. 프레임워크 `optionalDependencies`는 없습니다. Core 전용 애플리케이션은 UI entry를 import하지 않습니다. Table은 client-only이며 SSR·서버 렌더링 지원 계약이 아닙니다.

개발 도구 제약: 선택한 stock TypeScript 7.0.2와 vanilla `vue-tsc` 3.3.13의 조합은 이 브랜치의 선언 검사에 호환되지 않습니다. 저장소 검증은 문서화된 custom-compiler 진입점을 통해 별도로 정확히 고정한 private bridge companion을 사용합니다. 이는 개발 검증 도구이며 배포 의존성이나 Vue 애플리케이션 런타임 필수 조건이 아닙니다. preview 결과를 일반 stock TypeScript 7/vanilla vue-tsc 호환성으로 해석하지 않습니다.

## 지원 부분집합

| 모드 | Pagination | Infinite/Lazy append | 데이터 행 이동 | 그룹 이동 | Transfer | Row Detail |
| --- | --- | --- | --- | --- | --- | --- |
| Flat | 허용 | 허용 | 허용 | 해당 없음 | 선택 사용 | 허용 |
| Flat + Transfer | 허용 | 금지 | 허용 | 해당 없음 | 허용 | 허용 |
| Flat + Filter | 허용 | 금지 | 금지 | 해당 없음 | 금지 | 허용 |
| Group | 금지 | 금지 | 허용 | 허용 | 허용 | 허용 |
| Group + Filter | 금지 | 금지 | 금지 | 허용 | 금지 | 허용 |
| Tree | 금지 | 금지 | Tree 설정으로 허용 | 해당 없음 | 금지 | 금지 |
| Viewport | 금지 | 금지 | 금지 | 해당 없음 | 금지 | 금지 |

공개 타입은 append를 지원하지 않는 Flat/Group/Tree 조합에서 플래그·상태·콜백·보조 설정을 제외하며 명시적인 `false`도 받지 않습니다. Filtered의 `rowProps.draggable`도 false 여부와 관계없이 제외하므로 타입을 사용하는 설정에서는 속성을 생략합니다. JavaScript 검증은 Vue가 생략한 Boolean prop을 false로 바꾸는 기존 동작과 비활성 false 값을 허용합니다. 반면 금지 모드에서 활성 append 플래그, `hasMoreRows`/`loadingMore: true` 또는 정의된 `onLoadMore`/`onLazyLoad` 콜백은 거부합니다. 보조 숫자만으로 append가 활성화되지는 않으며 Viewport의 기존 threshold/batch-size 설정은 유지합니다. Tree와 Viewport는 renderer가 없어도 Detail 확장 상태·높이·확장 가능성 설정을 거부합니다. Filtered Group의 그룹 이동은 유지하며 `setMoveTargetRow`는 필터된 데이터 행과 Viewport 행을 이동하지 않습니다.

Flat Transfer는 양쪽 Table의 비가상 pagination을 허용합니다. ID는 페이지 위치와 독립적으로 안정적이어야 합니다. coordinator는 양쪽 전체 원본 데이터가 담긴 결과를 한 번 받으며 대상 삽입은 원본 `row.dataIndex`를 사용합니다. 페이지 일부만 전송하지 않습니다. 배열 기반 가상 Table은 기존과 같이 pagination 일부가 아닌 전체 데이터의 표시 범위를 계산합니다.

실험적 개발 어댑터는 아래 모드 제약 안에서 client-side Flat table과 명시적 Tree/Group 입력을 지원합니다. 선택적 가상 스크롤, 고정/측정 기반 자동 행 높이, 필드 타입을 유지하는 열, 애플리케이션 소유 교체 데이터, 단일·다중 정렬, 선택, 콘텐츠 slot, native wrapper 속성·이벤트, 열 리사이즈·이동·숨김·레이아웃 복원과 실제 ref 메서드 19개를 포함합니다. Inventory의 `minimal-table-preview` milestone은 React 기능 동등성이나 릴리스 인증이 아니며 기존 React shipped 목록은 그대로 유지됩니다.

변경 전달 시 `data`, `columns`, `getRowId`의 참조를 교체합니다. 깊은 변경 감시나 자동 proxy-to-raw 변환을 전제로 사용하지 마십시오. 안정적인 행 ID를 유지하며 숫자 `1`과 문자열 `"1"`은 서로 다른 ID입니다. `row.index`와 event `index`는 정렬 후 표시 인덱스이고 `row.dataIndex`는 원본 데이터 인덱스입니다. 선택 행 getter는 원본 데이터 순서의 복사본을 반환하며 `setSelectedRow(s)`는 표시 인덱스를 받습니다. 연속 ref 명령은 최신 계산 상태를 사용하고, 교체 props는 지연되거나 거부된 데이터 반영을 포함한 애플리케이션 변경을 reconcile합니다.

## Flat 열 레이아웃

`getColumnLayout()`은 분리된 스냅샷을 반환하며 `setColumnLayout(layout)`은 Core의 순서·폭·숨김을 복원하고 `change-column-layout`을 발생시킵니다. 열의 `hidden`, `lockPosition`과 `showColumnMoveHandle`을 지원합니다. 헤더는 수평 6px 드래그, 터치는 이동 없이 1초 유지 시 활성화하며 공통 최소·최대 폭 제약으로 리사이즈합니다. Escape·pointer cancel·blur·열 교체·unmount 시 이벤트를 해제합니다. `lockPosition`은 포인터 이동을 막으며 명령형 복원에는 Core 정규화 규칙을 적용합니다.

`columnGroups`로 Vue 라벨, 독립 열의 rowSpan, 부모 블록 이동·리사이즈, 그룹 내부 자식 이동, 그룹 총폭을 유지하는 자식 리사이즈를 지원합니다. 그룹 숨김은 `layout.groups`로 복원하고 그룹 선언 교체는 Core에서 정합성을 반영합니다. 열·그룹의 `pinned: 'left' | 'right'`를 지원합니다. 그룹의 고정 값이 자식보다 우선합니다. 공통 viewport 예산에 따라 블록 전체를 고정 해제하며 저장된 layout은 변경하지 않습니다. 고정 블록의 직접 리사이즈는 가운데 48px를 보존합니다. 선언된 고정 블록은 고정 해제 상태에서도 이동할 수 없습니다. 헤더·본문·Summary에 동일한 sticky offset과 경계 속성을 반영합니다. Summary colSpan은 실제 고정 경계에서 분리하고 첫 fragment에만 내용을 표시합니다. Summary 아래의 키보드 포커스 가능한 가로 스크롤바가 헤더·본문·Summary를 동기화하며 가로 wheel·Shift-wheel을 지원합니다. 그룹 행은 전체 폭을 유지하고 내부 조작 요소만 viewport 시작점에 고정합니다. 높이가 제한된 flex 컨테이너에서는 본문이 축소되어 Summary와 하단 스크롤바가 Table 내부에 표시됩니다. React ghost·placeholder·애니메이션 동등성 완료는 아닙니다.

## 중첩 필드 값

열의 `field: 'profile.score'`처럼 타입이 지정된 객체 경로를 사용할 수 있습니다.
사용자 sort/filter 콜백, `cell.format`·`render`·`tooltip`, props resolver와
clipboard parser에 해당 필드의 값 타입이 유지됩니다. 표시·선택·복사/붙여넣기·Fill은
공유 Core 경로 의미를 따릅니다. 점은 객체를 순회하며 점이 포함된 리터럴 속성을
선택하지 않습니다. 중간 객체가 없거나 null이면 값은 `undefined`이고 기본 표시와
복사는 빈 문자열을 사용합니다. Clipboard parser는 실제 필드 값 타입을 반환하며,
`validateFill.value`는 들어오는 값을 검사하므로 기존 `unknown`을 유지합니다.
붙여넣기와 Fill은 변경한 객체 경로를 복제하고 기존 애플리케이션 소유 흐름으로 새
행을 emit합니다.

타입 추론은 재귀 객체를 포함하여 최대 5개 경로 segment를 지원합니다. optional/nullable
부모와 union의 일부 분기에만 존재하는 경로는 값 타입에 `undefined`를 포함합니다.
배열·Date·Map·Set·Promise·정규식·함수는 말단 값으로 취급하며 인덱스와 메서드를
중첩 경로로 추론하지 않습니다. 기존 최상위 필드 값 타입도 유지합니다. 이 preview
변경이 전체 React 기능 동등성 검증 완료를 의미하지는 않습니다.

## 완결 SFC 예제

아래 완결 `.vue` 예제는 packed preview 소비자로 추출하여 배포 선언과 함께 검사합니다. `CominsTableProps<Row>`, 열별 값, native event 및 template ref 타입을 유지합니다.

```vue
<script setup lang="ts">
import { computed, h, ref, shallowRef } from 'vue';
import {
  CominsTable, type CominsTableColumn, type CominsTableProps,
  type CominsTableRef, type CominsCellEventPayload, type CominsRowEventPayload,
} from 'comins-table/vue';
import 'comins-table/styles.css';

type Row = { id: string | number; name: string; score: number };
const data = shallowRef<Row[]>([
  { id: 1, name: 'Alpha', score: 3 },
  { id: '1', name: 'Beta', score: 1 },
]);
const columns = shallowRef<CominsTableColumn<Row>[]>([
  { field: 'name', label: 'Name', sort: true },
  { field: 'score', label: 'Score', sort: (left, right) => left - right,
    cell: { format: ({ row, value }) => h('span', `${row.data.name}: ${value.toFixed(1)}`),
      render: () => undefined } },
]);
const props = computed<CominsTableProps<Row>>(() => ({
  data: data.value, columns: columns.value, getRowId: row => row.id,
  virtualized: false, multiSort: true, rowSelectionOnClick: true, clipboard: true, clipboardPaste: true,
  theme: { density: 'compact' }, id: 'preview-table', title: 'Preview results',
}));
const table = ref<CominsTableRef<Row>>();
function restoreLayout() { const layout = table.value?.getColumnLayout(); if (layout) table.value?.setColumnLayout(layout); }
const status = ref('Ready');
const loading = ref(false);
function sortNames() { table.value?.setSortModel([{ columnId: 'name', direction: 'asc' }]); }
function sortScores() { table.value?.setSortState({ columnId: 'score', direction: 'desc' }); }
function clearSort() { table.value?.clearSort(); }
function selectFirst() { table.value?.setSelectedRow(0); }
function selectBoth() { table.value?.setSelectedRows([0, 1]); }
async function copySelection() { try { status.value = await table.value?.copySelection('cells') ?? ''; } catch { status.value = 'Clipboard unavailable'; } }
function inspect() {
  status.value = JSON.stringify({ sort: table.value?.getSortState(),
    sortModel: table.value?.getSortModel(), selection: table.value?.getSelection(),
    selectedCells: table.value?.getSelectedCells(), selectedRows: table.value?.getSelectedRows() });
}
function replaceData() { data.value = data.value.map(row => ({ ...row, score: row.score + 1 })); }
function cellClick(payload: CominsCellEventPayload<Row>) {
  const event: MouseEvent = payload.event;
  status.value = `${event.type}: ${payload.row.data.name}, source=${payload.row.dataIndex}`;
}
function rowClick(payload: CominsRowEventPayload<Row>) { status.value = payload.row.data.name; }
function nativeClick(event: MouseEvent) { if (event.defaultPrevented) status.value = 'Prevented'; }
</script>
<template>
  <button type="button" @click="restoreLayout">레이아웃 복원</button>
  <button type="button" @click="sortNames">Sort names</button>
  <button type="button" @click="sortScores">Sort scores</button>
  <button type="button" @click="clearSort">Clear sort</button>
  <button type="button" @click="selectFirst">Select first visible row</button>
  <button type="button" @click="selectBoth">Select both</button>
  <button type="button" @click="copySelection">Copy selected cells</button>
  <button type="button" @click="inspect">Inspect state</button>
  <button type="button" @click="replaceData">Replace data</button>
  <button type="button" @click="loading = !loading">Toggle loading</button>
  <CominsTable ref="table" v-bind="props" :loading="loading"
    @change-data="data = $event" @clipboard-error="status = $event.message" @click="nativeClick" @click-cell="cellClick" @click-row="rowClick">
    <template #cell="{ row, value, DefaultContent }">
      <span :title="`${row.data.name}: ${String(value)}`"><component :is="DefaultContent" /></span>
    </template>
    <template #header="{ sort, DefaultContent }">
      <component :is="DefaultContent" /><small>{{ sort.direction ?? '' }}</small>
    </template>
    <template #loading="{ DefaultContent }"><component :is="DefaultContent" /> Loading</template>
    <template #empty="{ DefaultContent }"><component :is="DefaultContent" /></template>
  </CominsTable>
  <output>{{ status }}</output>
</template>
```

네 일반 콘텐츠 slot은 선택 사항이지만, 선택된 slot payload에는 필수 멤버 `defaultContent: VNodeChild`와 `DefaultContent: FunctionalComponent`가 있습니다. 공통 cell slot은 모든 열의 값 타입이 같다고 가정하지 않고 `value`를 좁히거나 `String(value)`를 사용합니다. `cell.format`은 Core raw row가 아닌 `row.data`, `column`, `selection`, `value`를 포함한 component payload를 받습니다. Tree 장식에는 아래의 추가 slot 3개를 사용합니다.

cell/header/loading/empty는 설정된 `render` → named slot → 기본 콘텐츠 순서로 한 경로를 선택합니다. 선택한 render가 `undefined`를 반환하면 slot을 호출하지 않고 바로 기본 콘텐츠를 사용합니다. `null`, `false`, 빈 문자열·배열 및 빈/comment-only slot은 의도적으로 숨기며 숫자 `0`은 표시합니다. `DefaultContent`는 render·slot에 재진입하지 않는 기본 경로이며 helper 타입 identity와 최신 payload를 유지합니다. render callback은 `h(MyComponent, props)` 같은 VNode를 반환하며 컴포넌트 등록 단축 문법이 아닙니다. custom 콘텐츠는 Table 소유 wrapper 안에서만 렌더링됩니다.

예제의 score `render: () => undefined`는 cell slot을 건너뛰고 formatter를 사용합니다. 등록된 `click-cell` listener가 해당 상호작용을 소유하므로 같은 클릭으로 `click-row`를 중복 호출하지 않습니다. 행 알림만 필요하면 cell listener를 제거합니다. native `@click`은 wrapper 이벤트를 별도로 관찰합니다. 내부 input·button·label은 자체 상호작용을 유지합니다. 지원하는 전역 HTML 속성과 명시적 DOM listener는 전달하며, 파괴적인 `innerHTML`·`textContent` 및 알 수 없는 옵션은 허용하지 않습니다.

## 후속 기능과 검증 경계

Pagination·Tree/Group·Summary·제어형 Detail·Filter·Fill·행 이동/전송·비동기 로딩·Viewport와 Core import/export 예제를 연결했습니다. 전체 React 옵션·조작·모드 조합의 동등성 판정은 미완료입니다. 미지원 prop·named slot은 타입에서 제외하고 업데이트 이후에도 runtime에서 명시적으로 거부합니다. 기능 동등성처럼 보이는 no-op stub은 제공하지 않습니다. 허용하는 slot은 `cell`·`header`·`loading`·`empty`와 `tree-leading`·`tree-content`·`tree-trailing`입니다.

실제 ref 표면은 `copySelection`, `clearSort`, `getSortModel`, `getSortState`, `setSortModel`, `setSortState`, `getSelectedRows`, `getSelectedCells`, `getSelection`, `setSelectedRow`, `setSelectedRows`, `getColumnLayout`, `setColumnLayout`, `fillSelection`, `setMoveTargetRow`, `expand`, `fold`, `expandGroups`, `foldGroups`의 정확히 19개입니다. 정상 설치 및 실제 브라우저 소비자 acceptance는 소스·unit·build 검사와 별도입니다. 개발 증거를 정식 출시나 전체 프레임워크 기능 동등성 완료로 해석하지 않습니다.


## Flat 가상화와 공식 Playground

개발 Playground는 React와 문서 셸·사이드바·검색·설명/API/코드/예제 배치 및
페이지 경로를 공유하며 Vue 경로에는 `/vue` 접두사가 붙습니다. 예를 들어
`/examples/header`와 `/vue/examples/header`, `/performance/virtualization`과
`/vue/performance/virtualization`이 대응합니다. 프레임워크 전환 시 같은 페이지를
유지하고 이전 5개 hash 주소는 대응 경로로 이동합니다. 문서 호스트는 React로
공유하지만 Vue Table 실행 영역은 native Vue 어댑터입니다. 독립 Vue 소비자는
여전히 React가 필요하지 않습니다.

공통 조작은 기본 toolbar에 유지합니다. Vue의 Reset·Show right tables 조작은
지역화된 ‘추가 예제 조작’ 영역에서 계속 제공하며, Context combinations의 모드
선택과 Select two Rows도 유지합니다. Header 예제의 Layout 복원은 저장 전과
Reset 뒤에도 활성화되지만 저장한 layout이 없으면 아무 동작도 하지 않습니다.
Pinning 예제는 별도로 저장 전 비활성화를 유지합니다. 모두 기존 예제 상태와 API를 사용합니다.

동작 동등성은 미완료입니다. 28개 기능 페이지 모두 Vue 실행 예제를 연결했고 pending 페이지는 없습니다. 모든 페이지는 partial이며, React 전체 샘플·조작·오류·초기화 및 모드 조합을 완전히 검증했다는 뜻은 아닙니다. SSR·Nuxt·React/Vue 간 전송은 이번 preview 범위가 아닙니다.


`virtualized: true`, `body: { height: 360 }`으로 body viewport를 제한합니다.
기본값은 비가상이며 `rowHeight` 기본값은 36, `bufferSize` 기본값은 10입니다.
`getRowHeight: ({ row }) => 'auto'`는 표시된 행을 측정하고, 양수를 반환하면 해당
행 높이를 지정합니다. `estimatedRowHeight`는 미측정 auto 행의 추정 높이입니다.
`row.data`, `row.id`, `row.index`, `row.dataIndex`는 정렬 좌표를 유지합니다.
높이는 유한한 양수, buffer는 0 이상의 정수이며 body 높이는 픽셀입니다.
임의 body 옵션은 거부합니다.

Core 높이 인덱스와 스크롤 스케일을 사용하여 물리 spacer를 최대 1,500,000px로
제한하고 표시 행과 buffer만 mount합니다. 교체·정렬·측정 후 유지된 행 key로
스크롤을 복구하며 삭제된 key는 공통 이웃 fallback을 사용합니다.
행 참조·열 참조·viewport 폭·폰트 변경에 따라 자동 측정을 무효화하고 최대 2,048개
행 측정을 캐시합니다. Flat 높이 인덱스는 데이터 수에 비례합니다. unmount 시
observer와 예약 frame을 해제합니다. 가상 표시 범위 밖의 행은 unmount되므로
지속할 편집 상태는 애플리케이션 데이터에 보존해야 합니다. 편집·스크롤 ref API는
이번에 추가하지 않았습니다.


셀 선택은 기본 활성화됩니다. 클릭은 단일 셀, Ctrl/Cmd는 개별 셀 토글, Shift는 활성 셀부터 범위, 마우스/펜 드래그는 사각 범위를 선택합니다. 범위는 정렬된 표시 행과 표시 열을 사용하며 `rowSelectionOnClick`과 독립적입니다. 내부 컨트롤의 이벤트를 보존합니다. Tab은 기본 포커스 순서, Enter/Space는 현재 셀 선택을 사용합니다. 방향키 이동은 미구현입니다. `getSelectedCells()`는 복사한 셀 주소와 원본 값을 반환하며 요청 시에만 범위를 열거합니다. Input/Select 컴포넌트는 아래 범위에 포함되며 편집/Fill 모드는 후속 단계입니다.


`clipboard`로 native plain-text 복사, `clipboardPaste`로 붙여넣기를 활성화합니다. 붙여넣기는 셀 선택·`change-data` listener·비로딩 상태도 필요합니다. 내부 native editor의 클립보드 이벤트는 보존합니다. `copySelection('auto' | 'cells' | 'rows')`는 복사한 문자열 또는 null을 반환하며 OS 권한 거부는 `clipboard-error`를 emit하고 Promise를 reject합니다. native 오류도 `clipboard-error`로 전달합니다. auto 우선순위는 여러 셀 → 선택 행 → 단일 셀이며 선택 hole·TSV 인용·문자열 수식 무력화는 공유 Core 정책을 따릅니다. `cell.props.copyable`·`pasteable`은 boolean 또는 Vue 셀 payload 콜백, `cell.parseClipboard`는 필드 값 타입을 반환하는 parser입니다. 콜백에 원본 dataIndex와 정렬된 표시 row index를 제공합니다. parser가 예외를 던지면 붙여넣기 전체를 취소합니다. 공유 parser는 1,000,000문자·100,000셀 상한을 적용합니다.


Vue는 native `MouseEvent`·원본 값·typed 행/열 좌표를 담은 `context-menu-cell`과 `context-menu-row`를 emit합니다. 셀 listener가 전파를 소유하며, 없으면 선택 갱신을 중복하지 않고 행 이벤트로 이어집니다. 선택된 행·개별 셀·범위에서 우클릭하면 선택을 유지하고 밖의 대상은 새로 선택합니다. `rowSelectionOnClick`·`cellSelection`은 독립적입니다. 내부 native control과 defaultPrevented 이벤트는 보존합니다. 컨텍스트 listener가 등록되면 Shift+F10·ContextMenu 키는 포커스 셀 중앙 좌표의 synthetic MouseEvent로 메뉴를 요청합니다. 애플리케이션이 `event.preventDefault()`를 호출하고 메뉴를 렌더링합니다. disabled 행·셀은 Table 콜백과 브라우저 기본 메뉴를 억제합니다. Vue Playground는 Context Menu 카드·복사 대상, 메뉴 키보드 이동·포커스 복구·화면 경계·정리와 집중 Tree/Group/disabled-row 조합을 제공합니다. 이 집중 조합 통과는 전체 모드 조합 완료를 뜻하지 않습니다.


## 행 이벤트·이동·높이

`double-click-cell`·`double-click-row`는 native `MouseEvent`,
`key-down-cell`·`key-down-row`는 native `KeyboardEvent` payload를 전달합니다.
해당 셀 listener가 등록되면 같은 상호작용의 행 콜백은 중복 호출하지 않습니다.
내부 컨트롤의 이벤트는 보존하고 disabled 행·셀의 Table 콜백은 억제합니다.
index는 표시 순서이며 `row.dataIndex`는 원본 데이터 좌표입니다.
`rowProps` 교체 시 재마운트 없이 guard를 갱신합니다.

`onBeforeRowDrag`에서 false 반환 또는 `event.preventDefault()`로 취소합니다.
`row-drag`는 대상 변화, `after-drag-row`는 `moved`·`cancelled`·`rejected` 결과와
사유를 전달하며 거부된 전송을 성공으로 보고하지 않습니다. 취소·Escape·blur·
입력 교체·unmount 시 제스처 자원을 해제합니다.
이 데이터 행 lifecycle payload는 값이 있는 경우 선택적 `sourceGroupId`·
`sourceTableId`를 포함합니다. 그룹 조회는 표시 index가 아닌 원본 `row.dataIndex`를
사용하며 숫자 `0`·문자열 `"0"`·`""` ID를 구분합니다. Group handle은 기존과 같이
이 데이터 행 lifecycle 콜백을 발행하지 않습니다. Table 간 결과에서
`after-drag-row.reason`은 Core resolver가 실제 중복 conflict를 거부한 경우에만
`duplicate-id`입니다. 모드 불일치 등 중복 검사 이전 실패는 대상에 우연히 같은 ID가
있더라도 `invalid-target`입니다.
`setMoveTargetRow(targetIndex, sourceIndex)`는 표시 index를 받습니다. Flat 정렬
상태에서는 표시 순서로 이동하며 정렬을 해제하고, pagination에서는 다른 페이지의
행을 보존합니다. 필터 적용 Flat·Viewport의 Ref 이동은 guard로 제한합니다.

Row Playground는 기본·disabled·스타일·이벤트 카드로 구분합니다. Ref API는
복수 행 선택·복수 정렬·layout 저장/변경/복원·이동을 실제 조작합니다. Sizing은
본문 고정 300px과 부모 500px 채우기를 비교하며 가로 스크롤은 Table 내부에
유지합니다. 이 집중 예제들은 전체 기능 동등성 완료를 뜻하지 않습니다.

## Header 이동 피드백

Header 이동은 사용자 콘텐츠를 교체하지 않고 source placeholder·drag preview와
허용/거부 대상 피드백을 표시합니다. 그룹 깊이·pin 제약은 Core 정책을 사용합니다.
수락된 이동은 keyed Header·본문 셀을 애니메이션하고 reduced motion을 존중하며
취소·unmount 시 정리합니다. 포커스된 정렬 Header는 Enter/Space를 받고 내부 native
컨트롤의 키 입력은 보존합니다. 예제는 기본·표시 여부·layout·복수 정렬 카드입니다.

## 기본 Header·Cell 컴포넌트

`header.components`와 `cell.components`는 button, input, checkbox, radio, select, toggle, progress를 지원합니다. `/vue`의 `CominsHeaderComponent`, `CominsCellComponent`, `CominsTableComponentOption`, `CominsInputCommitEvent`를 사용합니다. 배치 `id`·`align`·`direction`과 유한한 native `props` 객체 또는 payload resolver를 받습니다. Vue 명칭 `class`·`onKeydown`을 사용하며 임의 속성·HTML 직접 삽입·미지원 variant는 거부합니다. Radio/Select는 배열 또는 resolver인 `options`가 필요하며 label은 VNode를 지원합니다.

내장 라디오 그룹은 테이블·셀·헤더·복제한 기본 콘텐츠 사이에서 선택 독립성을 유지합니다. 생성된 native 그룹 이름은 내부 식별자이며 기존 입력이 제거되거나 이름이 변경된 뒤 재사용될 수 있으므로 영구 행 식별자로 사용하지 않습니다. 값과 콜백은 계속 애플리케이션이 소유합니다.

Native props는 컨트롤별로 구분합니다. Input은 `required`·`min`·`max`·`step`·`pattern`
등 브라우저 제약을 지원하며 Button/Menu·Select·Checkbox/Toggle·Radio·Progress·Virtual
List는 각각 유한한 props를 유지합니다. 선언된 Vue native listener 23종은 실제 수신
요소의 native `currentTarget`을 유지하여 이벤트마다 한 번 전달합니다. 동적 `aria-*`·
`data-*`와 listener 교체·제거를 지원합니다. 내부 value/draft/checked/type/role 및 ARIA
상태의 컨트롤 소유권을 유지하며 DOM 덮어쓰기·`key`·`ref`·Vue lifecycle hook은 계속
거부합니다. 전체 HTML 속성이나 모든 React 이벤트의 동등성을 의미하지 않습니다.

Cell Input/Select는 단일 선택 행에서만 표시하고 Header는 항상 표시합니다. Input은 draft를 유지하고 Enter/blur에서 변경 값을 한 번 확정하며 IME 조합 중 Enter는 확정하지 않습니다. `onValueChange`는 문자열 값, `onChange`는 native FocusEvent/KeyboardEvent도 전달합니다. Checkbox/Toggle은 `onCheckedChange`, Radio/Select는 `onValueChange`, Button은 MouseEvent를 포함한 `onClick`을 사용합니다. 콜백은 현재 행/열 payload를 제공하며 애플리케이션이 데이터를 교체합니다. 컴포넌트가 원본 행을 변경하지 않습니다. 외부 값 교체를 반영하고 내부 조작은 Table 선택/정렬 제스처와 분리합니다.

render/slot 우선순위를 유지하며 `DefaultContent`에 기본 컴포넌트를 포함합니다. 명시적 null renderer는 숨김을 유지합니다. Component Playground는 React와 같은 12개 카드 ID·제목·순서에 7종 기본 컨트롤과 Vue 사용자 렌더링을 연결합니다. Header Menu 카드를 연결했으며 Virtual List 3개 카드도 연결했습니다. 전체 React 동등성 판정은 잔여입니다.


## Header Menu

Header의 `type: 'menu'`는 `items` 배열 또는 현재 Header payload resolver를 받습니다. `CominsTableMenuItem`은 선택 항목 `{ label, value, disabled? }`, `{ type: 'label', label }`, `{ type: 'divider' }`를 지원합니다. label은 VNode를 받으며 선택 값의 string/number/boolean 타입을 유지합니다. Cell의 menu는 타입과 runtime에서 거부합니다.

`onBeforeChange({ ...payload, event, open })`가 false를 반환하면 열기/닫기를 취소하고, 수락된 전환 후 `onOpenChange`를 호출합니다. `onSelect`는 native MouseEvent·항목·원시 값을 받으며 React와 동일하게 닫기 취소 시에도 선택 콜백은 전달합니다. Vue 명칭의 trigger native callback에서 기본 동작을 취소할 수 있습니다. 외부 disabled 교체 시 비활성 trigger에 popup이 남지 않도록 veto를 우회해 닫고 native event 없는 `onOpenChange`를 호출합니다. 열 제거/unmount는 변경 콜백 없이 메뉴를 제거합니다.

Trigger 클릭·Enter/Space·ArrowUp/Down으로 열며 방향키·Home/End는 disabled 항목을 건너뜁니다. Escape·항목 선택 후 trigger 포커스를 복구하고 바깥 pointer로 닫습니다. resize/scroll에 trigger 위치를 따라 화면 안에 보정하고 닫기/unmount 시 document/window listener를 해제합니다. 메뉴 조작은 Header 정렬/이동·셀 선택을 유발하지 않습니다. 전체 React 기능 동등성 판정은 잔여입니다.


## Tree 장식·이동

Vue Tree는 빈 Flat `data`, `tree: { nodes, defaultExpandAll?, rowDrag? }`와
애플리케이션 소유 `change-tree-data` 이벤트를 유지합니다. 별도 `treeSlots` prop이나
React boolean tree/data overload는 받지 않습니다.

`tree-leading`·`tree-content`·`tree-trailing`은 `CominsTreeSlotPayload<Row>`로
`item`·`rowId`·`path`·`depth`·`hasChildren`·`expanded`와 `defaultContent`·
`DefaultContent`를 받습니다. 펼침 버튼·들여쓰기는 Table이 소유합니다. 먼저 기존
셀 renderer/slot/default를 해결하고 Tree 장식에 그 결과를 기본 콘텐츠로 전달합니다.
셀 renderer가 있어도 Tree content slot을 무시하지 않습니다. 기본 helper는 같은
VNode를 이중 마운트하지 않고 재사용할 수 있습니다. 장식 내부 컨트롤의 native
선택·클립보드 이벤트는 보존하고 일반 텍스트는 Table 상호작용을 유지합니다.

선택된 Tree slot의 빈 출력은 해당 장식 영역을 숨깁니다. Vue는 slot의 raw undefined
반환도 빈 콘텐츠로 정규화하므로 renderer 콜백의 undefined 기본값 fallback과
구분합니다. 기존 renderer 우선순위는 바꾸지 않습니다.

`tree.rowDrag`만으로 이동 handle을 활성화하며 `rowProps.draggable: true`를
중복 지정하지 않아도 됩니다. 명시적 false·disabled 행·정렬·change-tree-data
listener 부재는 이동을 제한합니다. Space로 시작하고 위/아래는 before/after,
오른쪽은 inside, 왼쪽은 outdent를 선택합니다. inside/outdent는 allowReparent가
필요합니다. Enter는 확정, Escape는 취소이며 canDrop을 확정 직전에 재검사합니다.
이동 콜백은 native PointerEvent/KeyboardEvent 또는 정리 시 null을 전달하고
`target.tree`에 중립 목적지 메타데이터를 포함합니다. 입력 교체·unmount는 제스처를
취소합니다. 실제 가상 스크롤·포커스와 Playground 전체 수락은 타입·unit과 별도입니다.

Tree Summary는 표시된 branch가 아니라 접힌 자손을 포함한 전체 leaf를 집계합니다.
expand/fold는 branch만 대상으로 하며 빈/미확인/leaf 대상과 이미 같은 유효 펼침
상태는 no-op입니다. 특정 자식의 펼침은 부모도 함께 요청하거나 이미 펼쳐져 있어야
합니다. 실제 내부 펼침 상태 변경은 진행 중 이동을 취소하고 no-op은 유지합니다.

Tree의 첫 선언 열은 위치를 고정하며 그 외 허용된 열은 이동할 수 있습니다.
표시 Tree 행 순서가 바뀌면 React와 동일하게 호환되지 않는 선택을 해제합니다.
다시 펼쳐도 해제된 선택은 복원하지 않으며 선택 의존 컨트롤은 행을 다시 선택해야
활성화합니다.

## Fill 피드백·취소

진행 중 Fill은 대상 preview와 가장자리 자동 스크롤을 제공합니다. Escape·입력
교체·Fill 또는 셀 선택 비활성화·unmount는 commit 없이 취소합니다. 방향 메뉴는
허용되지 않는 동작을 비활성화하고 허용 동작에 포커스하며 Escape 시 trigger로
복구합니다. 바깥 조작·스크롤·blur는 메뉴를 닫습니다. Popup은 같은 Table root에
소속되어 가상 셀 clipping에 따른 hit target 이동을 피하고 theme을 유지합니다.
원자적 Fill이 성공한 경우에만 애플리케이션 데이터 교체를 요청합니다.

## 일괄 연결한 데이터 기능

새 필터 draft는 text의 `contains`, number/date의 `equals`, Boolean의
`equals`·true로 시작합니다. `between`이 아닌 rule은 `valueTo`를 포함하지 않습니다.
모델은 계속 애플리케이션 소유이며 `columnFiltering.onChangeModel`로 받은 교체값을 반영해야 합니다.

`columnFiltering.openColumnId`는 하나의 열린 Filter popup을 별도로 제어합니다.
생략하거나 `undefined`이면 Table이 열림 상태를 소유하고, `null`은 제어형 닫힘,
열 ID는 제어형으로 열 대상을 지정합니다. 최신 `columnFiltering.onChangeOpenColumnId(idOrNull)`는
사용자 요청을 알립니다. 제어형에서는 부모가 해당 값을 반영할 때까지 실제 popup은
바뀌지 않으며, 부모가 직접 열기·전환·닫기를 지정할 때는 콜백을 호출하지 않습니다.
다시 `undefined`로 전환하면 `null`을 포함한 마지막 유효 ID를 이어받고, 이전의
비제어형 popup을 되살리지 않습니다.

열 숨김·삭제 또는 해당 filter 비활성화는 실제 popup을 제거하되 제어형 ID를
임의로 바꾸거나 통지하지 않습니다. 유효한 열을 복구하면 유지된 ID에 따라 다시
열릴 수 있습니다. 해당 model rule이나 filter kind 교체는 열린 draft를 초기화합니다.
Apply/Clear는 애플리케이션 소유 모델의 교체를 요청한 뒤 닫기를 요청하며, draft 편집만으로
필터를 적용하지 않습니다. Cancel/Escape는 닫기를 요청하고 소유 trigger로 포커스를
복구합니다. 바깥 pointer 판정에서는 해당 trigger와 popup 내부를 제외합니다.

Popup은 body Teleport를 사용하며 소유 Table의 `--comins-*` token·font·방향·density를
국소적으로 상속합니다. Scroll·resize·프레임 단위 레이아웃 변화에서 실측 trigger 위치를
추적하고 viewport 안으로 보정하며, 아래 공간이 부족하면 위에 엽니다. 닫힘이나 owner
제거 시 listener·animation frame을 해제하고 unmount 뒤 남은 위치 갱신도 취소합니다.

`pagination`은 제어형 pageIndex/pageSize이며 Core filter/sort 이후 비가상 페이지를 보정합니다. `virtualized: true`에서는 React와 동일하게 페이지로 자르지 않고 전체 projection에 windowing을 적용합니다. 가상 window 자체가 클라이언트 페이지는 아닙니다. `column.filter`와 `columnFiltering: { model, onChangeModel }`로 text/number/date/boolean 필터를 제어합니다. `summary: { columns, label }`은 집계·사용자 formatter·span/style을 받습니다. 행/셀 속성은 disabled guard와 Vue class/style, tooltip은 텍스트 또는 Vue renderer를 지원합니다.

`cell.props`는 props 객체 또는 해당 객체를 반환하는 필드 타입 유지 셀 payload
resolver를 받습니다. 내부 `class`는 문자열 또는 문자열/undefined를 반환하는 payload
콜백이며, `style`은 Vue style 객체 또는 객체/undefined를 반환하는 payload 콜백입니다.
정렬·데이터 교체·콜백 교체 후 현재 필드 값과 표시/원본 좌표를 사용합니다. undefined는
설정한 class/style을 제거하며 `colSpan`은 양의 정수를 유지합니다.

`disabled`·`copyable`·`pasteable`은 Boolean 또는 payload 콜백입니다. 렌더링·선택
이벤트·clipboard·Fill이 동적 반환값 검증을 포함한 props 해석 경로를 공유합니다.
행 disabled는 Cell의 `disabled: false`보다 우선합니다. Fill은 허용하지 않는 대상을
건너뛰는 Core 정책을 유지하며 복사가 금지된 원본은 Fill 패턴을 만들지 않습니다.
Clipboard guard 경로에서는 class/style 콜백을 평가하지 않습니다. Resolver와 내부
콜백은 순수한 동기 함수여야 하며 렌더링 중 반복 평가할 수 있어 정확히 한 번 호출을
보장하지 않습니다. DOM 덮어쓰기 키와 임의의 Cell 이벤트 props는 거부합니다.

`header.props`는 실제 `th`에 적용하는 유한한 정적 native props 객체입니다. Vue
`class`·style 객체·`aria-*`·`data-*`와 선언된 DOM listener를 지원하며 교체 시 생략한
장식과 listener를 제거합니다. Span·scope·tab index·정렬 ARIA·내부 data 속성·너비
제약·유효한 pinned 위치는 Table이 소유합니다. 소비자 click/keydown을 정렬보다 먼저
호출하며 `preventDefault()`로 정렬을 취소할 수 있습니다. Click 콜백은 pointer 클릭
하위 타입을 포함한 `MouseEvent`를 받습니다. 활성 placeholder에서는 소비자 콜백을
호출하지 않으며 pointerdown은 Table 전용입니다. Resize/move 직후 파생 click은 소비자에
전달할 수 있지만 정렬하지 않습니다. DOM 덮어쓰기 속성과 lifecycle hook은 거부합니다.

`expandedRowIds`·`renderRowDetail`·`isRowExpandable`·`rowDetailHeight`와 `change-expanded-row-ids`로 상세 행을 제어합니다. 유한한 양수 픽셀 높이는 fixed입니다. 생략·invalid 숫자·콜백의 `auto` 반환은 inline 고정 높이 없이 자동 측정을 사용합니다. 현재 레이아웃과 일치하는 측정 전에는 유한한 양수 `estimatedRowDetailHeight`를 쓰고, 그렇지 않으면 전역 `rowHeight`(기본 36)를 씁니다. 개별 행의 `getRowHeight` 결과와는 독립적입니다. 닫히거나 비활성인 Detail은 높이 콜백을 평가하지 않습니다. 가상 Detail 높이는 기존 shared observer와 anchor 보정을 통해 owner slot에 반영합니다.

Disclosure에는 Table 범위의 안정적인 ID가 있습니다. 열린 동안 `aria-controls`가
Detail의 `role="region"`을 가리키고, region의 `aria-labelledby`는 disclosure를
가리킵니다. 기존 접근성 이름 `Toggle row detail`은 유지합니다. 숫자·문자열 owner ID는
서로 구분하며 별도 Vue 애플리케이션 사이에서도 ID가 겹치지 않습니다. Detail 내부에
포커스가 있을 때 닫으면 남아 있는 disclosure로 복구합니다. 페이지를 벗어나거나 삭제된
owner의 region 관계는 DOM에 남지 않습니다. Unmount는 대기 중인 focus 복구와 측정을
취소합니다. Tree·sparse Viewport 모드는 `estimatedRowDetailHeight`를 포함한 Detail
옵션을 받지 않습니다.

`rowProps.draggable`·`onBeforeRowDrag`·`setMoveTargetRow`는 행 이동, `fillHandle`·`fillSelection('down'|'right')`는 Core 원자적 Fill·validateFill·guard·오류에 연결합니다.

Vue Tree는 빈 Flat `data`와 `tree: { nodes, defaultExpandAll?, rowDrag? }`, `change-tree-data`를 사용합니다. React의 boolean tree/data overload와 구분합니다. Core가 서브트리 이동·펼침·typed ID를 소유합니다. `rowGrouping`은 explicit groups·ID·집계·제어형 펼침/순서·membership setter·Vue group renderer를 사용합니다. expand/fold·expandGroups/foldGroups로 명령형 조작을 제공합니다.

`persistHeaderWhenEmpty` 기본값은 true입니다. false이면 빈 비로딩 Header를
숨기되 로딩 중 Header는 유지합니다. `skeletonRowCount`는 유한 숫자를 받아 내림한
뒤 최소 1로 제한합니다. 생략 시 상수 5가 아니라 현재 pageSize를 최소 1·최대 5로
제한하며 제어형 `pagination.pageSize`도 반영합니다. 기존 행이 남은 로딩은 행을
skeleton으로 교체하지 않습니다.

`infiniteScroll/onLoadMore`는 loadingMore·hasMoreRows에 따라 애플리케이션의 append를 요청합니다. hasMoreRows 기본값은 false, 하단 임계값 기본값은 160px입니다. `lazyLoad/onLazyLoad`는 offset/limit/reason/AbortSignal, 요청 중복 차단과 오류 Retry를 제공합니다. Lazy 초기 요청은 offset 0부터 시작하며 lazyLoadBatchSize 기본값은 30입니다. 스크롤 임계값은 lazyLoadThreshold, 생략 시 infiniteScrollThreshold를 사용합니다. 애플리케이션 콜백은 취소된 요청의 늦은 결과를 append하지 않아야 합니다.

Vue의 `lazyLoad/onLazyLoad`는 append-only 로딩 요청에 대응하며, 별도 Vue
`lazyLoadMode` prop이나 replace 로딩 모드는 없습니다. 애플리케이션이 소유한
데이터 배열을 초기 로딩·새로고침 때 교체하는 것은 이 요청 모드와 별개입니다.

`useCominsViewport(() => options)`는 queryKey·rowCount·getRows·getRowId·block/cache 크기·onEdit를 받고 소비자 snapshot을 소유합니다. `viewport.tableProps.value`를 바인딩합니다. Vue viewportDatasource에는 sparse snapshot·로드된 절대 index·요청/변경 콜백이 들어가며 React의 snapshot-as-data overload와 구분합니다. 공유 scheduler/executor가 취소·stale revision·오류/Retry·cache를 처리합니다. Placeholder는 표시 window에 한정하고 Tree/Group/filter/page/detail/transfer 금지 조합은 거부합니다.

`createCominsTableTransferCoordinator({ onTransfer, onTransferRejected? })`와 tableTransfer의 coordinator/scope/tableId/canTransfer/resolveConflict로 Vue끼리 행/그룹을 전송합니다. 애플리케이션이 결과 양쪽 snapshot을 반영하며 React coordinator는 사용하지 않습니다. CSV/JSON·구조 metadata는 `/core` helper를 사용하고 파일 선택/다운로드는 Playground가 소유합니다.

Export Playground는 helper·CSV 파일·구조형 Tree/Group의 3카드로 구분합니다.
CSV 파일 정책은 예제 애플리케이션 소유이며 읽기 전 최대 1,000,000 byte,
fatal UTF-8 decode, 정확한 `id,name,score` header, 빈 값 없는 ID·이름과 ID 중복 여부,
유한 숫자 score를 검사합니다. 읽기·검증 실패는 기존 행을 보존합니다. 다운로드는
수식 시작 문자열을 중립화하며 다시 가져와도 추가된 apostrophe는 데이터로 남습니다.
파일은 업로드하지 않고 브라우저 안에서 처리합니다. 구조형 export에는 접힌 자손과
명시적 group 순서도 포함합니다. 이 예제 정책이 범용 Core importer 계약을 제한하지는
않습니다.

`rowGrouping.getGroupRowProps`는 Vue class/style만 포함한 객체 또는 undefined를
반환합니다. renderGroupContent와 aggregateValues·expanded·group·groupId·
groupIndex·isEmpty·rowCount를 공유합니다. 사용자 콘텐츠 함수가 없으면 label·count와
null이 아닌 집계를 표시합니다. 함수가 있으면 빈 출력도 기본 콘텐츠를 대체하고
숫자 0은 표시합니다. 펼침 버튼은 계속 Table이 소유합니다.

구체적인 Group 모델은 `CominsTableProps<Row, Group>`으로 유지합니다. 예를 들어
`type Group = { id: string; label: string }`이면 grouping 설정을
`NonNullable<CominsTableProps<Row, Group>['rowGrouping']>`으로 선언하여
label/content/style 콜백의 `group.label`과 `onChangeGroups`의 `Group[]`을 추론합니다.
`createCominsTableTransferCoordinator<Row, Group>`은 같은 모델을 transfer intent·
결과 groups·conflict·feedback·nested rejection까지 유지합니다. SFC는 inline
grouping 객체를 포함한 typed groups/설정에서 Group을 추론하며, 렌더 함수는
`h(CominsTable<Row, Group>, props)`로 명시할 수 있습니다. 기존 cell/header/tree
slot의 Row 타입 계약을 유지하며 새 Group slot은 추가하지 않습니다.

두 번째 generic의 기본값은 `unknown`이므로 기존 `<Row>` 선언 경로를 유지합니다.
Group 콜백의 매개변수는 엄격하게 검사합니다. 이전에 `unknown` 자리에 더 좁은
Group 콜백을 넣던 코드는 `<Row, Group>`을 선언하거나 unknown 값을 직접 좁혀야
합니다. Group을 선언하면 존재하지 않는 Group 속성·Row/Group 혼용·다른 Group
모델의 coordinator를 거부합니다.

데이터 행을 빈 Group을 포함한 Group 헤더로 드래그하면 `setRowGroupId`를 통해
소속을 변경하고 교체 데이터를 통지합니다. 애플리케이션이 해당 데이터를 적용하며
명시적인 Group 목록은 유지합니다.

`tableTransfer.rejectionFeedback`은 대상 Table 설정을 사용합니다. false는 중복 ID의
시각 피드백만 끄며 전송 거부 자체는 바꾸지 않습니다. 기본 표시 시간은 1,800ms,
유한 값은 500–10,000ms로 제한하고 비유한 값은 기본값을 사용합니다. renderTooltip은
typed row/group conflict를 포함한 중립 Core 거부 payload로 Vue 콘텐츠를 반환합니다.
null/undefined는 기본 tooltip을 사용합니다. 새 피드백은 이전 timer·대상 marker를
교체하고 source unmount는 이를 정리합니다.

`onTransferRejected`는 기존 `reason: 'rejected'`·`sourceTableId`·`targetTableId`를
유지하고 전송 작업의 `kind: 'row' | 'group'`을 추가합니다. 중복 거부는 선택적
`rejection`에 feedback renderer가 받은 것과 동일한 frozen Core 거부 객체를 담습니다.
이 객체에는 `reason: 'duplicate-id'`와 typed source/target conflict 항목·행의 원본
dataIndex가 있습니다. Group 객체 값은 선언한 `Group` 모델을 사용하며 생략 시
`unknown`을 기본값으로 사용합니다.
`kind`는 콜백의 작업 kind와 상관된 타입입니다. Group 전송에서도
멤버 행이 중복되면 `rejection.conflict.kind`는 `row`일 수 있습니다. 이는 작업이
아닌 충돌 종류입니다. 일반적인 Core null 결과는 기존 콜백을 유지하되 가짜 중복
정보를 만들지 않습니다. `canTransfer` veto나 취소에서는 콜백을 호출하지 않습니다.
대상 conflict resolver가 `undefined`를 반환하면 기존과 같이 원본 정책으로 fallback합니다.

Virtual List는 label/value/disabled·data/searchText, 원본 항목 index·typed value 콜백을 지원합니다. 단일 선택 시 제한된 DOM window와 검색을 활성화하고 More는 단일 행 선택을 요청합니다. 검색·선택 해제 시 query/scroll을 복구하며 unmount 시 observer를 해제합니다.
