# Vue 3 기능 동등성 후속 포팅 계획 및 대응표

현재 상태와 다음 작업은 [2026-10-20 잔여 작업 정리](2026-10-20-vue3-remaining-work.md)를
따른다. 아래 단계별 잔여 목록은 당시 이력이며 현재 미완료 목록으로 사용하지 않는다.

기준일: 2026-10-15 KST. 브랜치 `codex-0.3.0-vue3`, HEAD `f1053c9853cd01e6ce2a847a0a74a3d2539b92d8`
및 기존 미커밋 작업을 기준으로 한다. 동일 패키지 `/vue`, Core/Browser 재사용,
client-only, React 기능 동등성을 첫 정식 출시 조건으로 유지한다.
[기존 설계](../specs/2026-10-13-vue3-adapter-design.md)와
[최소 어댑터 T6](2026-10-13-vue3-package-boundary-and-minimal-adapter.md)의 후속이다.

## 현재 일괄 연결 상태 — 2026-10-16

유지보수자의 일괄 진행 지시에 따라 남은 데이터 기능을 같은 로컬 작업에서 연결했다.
현재 partial 28/pending 0/complete 0이다. 이는 모든 페이지에 실제 Vue 예제가 있다는
뜻이며 React의 모든 API 옵션·샘플/조작·모드 조합 완료 선언은 아니다. Core·Browser
알고리즘은 그대로 재사용하고 Vue 메타데이터·렌더·수명주기·콜백을 연결했다.
최종 검증과 제한은 2026-10-16 리포트의 일괄 연결 항목에서 관리한다.

아래 2026-10-15 단계 및 단위별 기록은 당시 검증 이력이다.

## 이번 단계: Flat 가상화와 공식 Playground — PASS

- 고정/행별 숫자/auto 행 높이와 제한된 body 높이, buffer, 공유 Core 높이 인덱스·물리 스크롤 스케일을 연결했다.
- ResizeObserver 결과를 다음 프레임에 배치하고 행 anchor·폭/폰트 변화·캐시 무효화·unmount 정리를 검증했다.
- 공식 `/vue/` Playground에 기본·정렬·행 선택·가상화·자동 행 높이 route, React/Vue 전환 및 한·영 전환을 추가했다.
- 추가 의존성과 버전 변경은 없다. Vue는 experimental이며 shippedFeatureIds는 빈 배열을 유지한다.
- 전체 verify 739 unit, E2E 242, perf 40 및 동일 tarball의 Core/Vue 3.5.0·3.5.43/React 18·19 소비자가 PASS다.
- Vue의 전체 기능 동등성·정식 출시 또는 모든 모드의 가상화 완료 판정은 아니다.

## React shipped 28개 기준 대응표

아래 상태는 구현 범위를 설명하며 Vue 기능의 shipped 선언이 아니다.
기준 목록은 현재 manifest의 React shipped 28개다. unsupported/planned 항목은 추가하지 않는다.

| React 기능 ID | 현재 Vue 대응 및 잔여 |
| --- | --- |
| `basic` | Flat 표시·교체 데이터·render/slot 검증. 전체 조합 대응은 미완료 |
| `basic-crud` | 애플리케이션 소유 CRUD 예제 연결. Core helper 및 전체 조작 조합 동등성은 추가 검증 대상 |
| `size` | 숫자 body 높이·열 폭·가로 스크롤 구현. 전체 Size 옵션은 잔여 |
| `theme` | density·class·style 지원. 전체 preset/모드 조합 대응은 잔여 |
| `loading` | loading/empty render·slot·기본 overlay 검증. 모드별 조합은 잔여 |
| `header` | 단일 헤더·정렬·render/slot 및 Flat 이동·resize·숨김·layout 복원 연결. 그룹 헤더 연결 완료, 고정·ghost/placeholder/애니메이션은 잔여 |
| `column-groups` | 2단 헤더·rich label·부모/자식 이동과 resize·동적 표시·group layout 연결. 행 drag 및 이동 시각 효과/전체 조합은 잔여 |
| `column-pinning` | Flat/그룹 좌우 pin·offset·경계·반응형 demotion·48px resize 예산·layout 복원 연결. Summary pin 경계 span 분리·하단 scrollbar·Row Group 내부 sticky·controlled drag 예제 연결. 전체 조합은 잔여 |
| `cell` | typed format/render·slot·native click 지원. 편집·전체 키보드는 잔여 |
| `selection-clipboard` | 셀/다중/Shift/드래그 범위 선택·Tab 포커스·Enter/Space·getSelectedCells 연결. 클립보드 copy/paste·guard/parser·오류와 컨텍스트 메뉴 연결. 전체 편집/키보드 조합은 잔여 |
| `component` | Header/Cell 7종·Menu·Virtual List 3종·Vue renderer 연결. 전체 옵션/오류 경로 동등성은 미완료 |
| `row` | 행 선택·native click 및 표시/원본 좌표 지원. 행 props·disabled·drag 연결. 전체 옵션/모드 조합은 잔여 |
| `row-expand` | 제어형 fixed/auto/tall Detail·가상 높이·포커스 복구 연결. 전체 모드 조합은 미완료 |
| `row-grouping` | Core explicit groups·집계·empty group·제어형 펼침/순서·멤버십 이동·가상화 연결. 전체 스타일/조합은 미완료 |
| `cross-table-drag` | Vue 전용 coordinator와 Core 행/그룹 전송·scope/등록·중복 정책·애플리케이션 양쪽 snapshot 연결 |
| `column-filtering` | Core text/number/date/boolean 모델·Header UI·Group/가상화 경로 연결. 전체 옵션/조합은 미완료 |
| `summary-row` | Core 집계·formatter·span/style·보이는 행 summary 연결. 고정 열 등 전체 조합은 미완료 |
| `tree-grid` | Core 펼침·정렬·서브트리 이동·typed ID·Vue 렌더/컴포넌트·가상화 연결. Vue는 tree.nodes 입력을 사용 |
| `context-menu` | 셀/행 이벤트·선택 유지·Shift+F10 및 실제 Vue 메뉴/CRUD 예제/복사 대상·키보드·포커스·경계 연결. Row disabled·Tree/Group 조합은 잔여 |
| `export` | Core CSV/JSON·구조 metadata·애플리케이션 파일 가져오기/다운로드 연결. React 전체 샘플 조작 동등성은 미완료 |
| `ref-api` | 정렬·선택·layout 13개에 Fill·행 이동·Tree/Group expand/fold를 추가한 19개 메서드 연결 |
| `pagination` | Core 필터/정렬 후 제어형 페이지 보정·이동 연결 |
| `infinite-scroll` | 중복 offset 억제·controlled loadingMore/hasMoreRows·애플리케이션 append 연결 |
| `lazy-load` | offset/limit/reason/AbortSignal·동시 요청 억제·오류 Retry·종료 취소 연결 |
| `body` | Flat 가상화·스크롤 스케일·헤더 동기화 검증. 모드별 조합은 잔여 |
| `viewport-datasource` | Core sparse snapshot·요청 계획·Browser 실행기·Vue 소비자 composable·placeholder·오류 Retry 연결 |
| `visual-fill-handle` | Core 원자적 Fill·guard/validateFill·typed parser·핸들 드래그/방향 메뉴·Table 수명주기·autoscroll 연결 |
| `auto-row-height` | Flat 숫자/auto 높이·측정·앵커·자원 해제 검증. 상세 행/모드 조합은 잔여 |

## 남은 구현 순서

1. 열 layout: 공개 열 그룹·고정·숨김·이동·resize, 헤더/셀 정렬과 자동 높이 무효화.
2. 입력/내장 UI: 셀/범위 선택·키보드·component·context menu·편집/clipboard/Fill 및 CRUD ref API.
3. 행 모드: 상세 행·Summary·Group·Tree·필터와 모드 금지 조합, 행 drag/transfer.
4. 로딩/보조 API: pagination·infinite/lazy·Viewport 요청/취소/stale 결과 차단, import/export 연결.
5. 각 기능의 어댑터 연결·타입/상태/이벤트 테스트를 먼저 완료하고, UI 확인이 필요하면 해당 Playground 예제만 연결하여 검증한 후 다음 기능으로 이동한다. 마지막으로 전체 조합과 단일 artifact 동등성을 판정한다.

각 단계에서 미지원 옵션은 타입·runtime에서 거부하며 no-op 대체 API를 만들지 않는다.
공통 Core/Browser 변경이 필요한 경우 React 회귀를 포함한다. Vue끼리 transfer만
기존 설계 대상이며 React/Vue 교차 transfer, SSR/Nuxt 보장은 현재 범위가 아니다.
원격 CI·commit/push/publish/deploy는 이번 로컬 작업에 포함하지 않는다.

세부 증거와 예외는 [2026-10-15 작업 리포트](../../../reports/2026-10-15.md)의
가상화 후속 구간에 기록했다.


## 추가 확정된 Playground 완료 기준 — 2026-10-15

사용자 요구: Playground 구성은 React와 동일해야 하며 모든 동작이 정상이어야 한다.
이전 별도 5개 메뉴 preview와 그 집중 테스트만으로 이 기준을 완료 처리하지 않는다.

1. 동일한 전체 메뉴·순서·카테고리·페이지 경로·검색·언어·설명/API/코드/예제 구조를 사용한다. 프레임워크 전환은 같은 페이지를 유지한다.
2. 페이지별 React sample/card/control 목록과 Vue 대응표를 완성한다. 현재 공통 셸 사용은 sample/control 동등성을 증명하지 않는다.
3. 모든 사용자 조작의 실제 Vue 상태/이벤트/화면 결과, 오류·취소·초기화와 mount/unmount를 검증한다. 무동작·고정 출력·React 대체 렌더로 통과시키지 않는다.
4. 28개 기능의 전체 대응과 전체 검증이 통과하고 partial/pending 페이지가 없어야 Playground 완료다.

현재 공통 문서 셸과 28개 기능 경로를 공유하도록 교정했지만 11개 부분 구현/17개
미구현 상태다. 따라서 전체 동작 및 전체 샘플 구성 동등성 판정은 **미완료**다.
현재 정상으로 확인한 조작은 별도 리포트에만 기록한다.

## 2026-10-15 진행 순서 확정 및 Flat 열 연결

유지보수자 지시에 따라 `기능 연결 1 → 해당 기능 Playground 추가·검증 1 → 기능 연결 2` 순서로 진행한다. Playground를 선행 확장하지 않는다. 미구현 표기는 Core 알고리즘 부재가 아닌 Vue 타입·상태·렌더·이벤트 연결의 잔여를 뜻한다.

첫 단위는 Flat 열 크기·순서·숨김·레이아웃이다. Core 계산은 변경하지 않고 Browser 포인터 유틸리티, 공통 열 폭 제약과 Core 이동/복원 함수를 연결했다. `getColumnLayout`, `setColumnLayout`, `hidden`, `lockPosition`, `showColumnMoveHandle`을 공개하며 미지원 그룹/고정 layout은 명시적으로 거부한다. 실제 Header Playground의 저장/불러오기/초기화/숨김은 어댑터 집중 테스트 통과 후 연결했다. 그룹 헤더와 고정 컬럼을 다음 단위로 남긴다.

이 단계는 React의 ghost/placeholder/애니메이션 및 전체 Header 옵션 동등성 완료가 아니다. 전체 28개 기능의 완료 상태를 변경하지 않는다. 검증 결과와 패키지 SHA는 `reports/2026-10-15.md`의 Flat 열 연결 항목에 기록한다.

## 2026-10-16 그룹 헤더 연결

기능 2로 `columnGroups`와 `CominsTableColumnGroup`을 Vue에 공개했다. Core의
그룹 정규화·헤더 행·부모 이동·부모 폭 배분·자식 폭 보정을 재사용하며 Core와
Browser 구현은 변경하지 않았다. Vue label VNode는 Core로 전달하지 않는다.
그룹 layout snapshot, group 숨김, 교체 props 정합성과 제스처 해제를 연결했다.

어댑터 집중 테스트를 먼저 통과한 후 React와 동일한 두 sample/card를 Vue에
추가했다. 기본 그룹 조작과 동적 column SelectBox, rich label fixture를 제공한다.
페이지는 여전히 partial이며 행 drag, ghost/placeholder/animation, 고정 열과 전체
기능 동등성은 완료하지 않았다. Vue 예제 연결 상태는 partial 12/pending 16이다.
검증과 artifact SHA는 `reports/2026-10-16.md`에 기록한다. 다음 단위는 고정 열이다.

## 2026-10-16 고정 컬럼 연결

기능 3은 열·그룹의 `pinned` 타입/상태/렌더/제스처 연결이다. 공통 pinning
resolver·고정 block resize budget을 재사용했고 Core·Browser·React 코드는
변경하지 않았다. 공간 부족 시 block 전체를 demote하되 저장된 layout 의도는
유지한다. 부모 pin이 자식보다 우선하며 선언된 고정 block의 이동을 제한한다.

Vue 집중 unit 통과 이후 React와 같은 두 pinning sample/card와 대응 조작을
연결했다. 미지원 Summary·Row Grouping·별도 하단 scrollbar는 화면에 명시한다.
현재 예제 연결은 partial 13/pending 15이며 전체 parity 완료 선언은 아니다.
검증 결과는 `reports/2026-10-16.md` 기능 3에 기록한다. 다음 단위는 셀·범위
선택과 키보드 연결이다. 이전 React heap 초과의 원인 미확정 이슈는 유지한다.

## 기능 연결 4 — 셀·범위 선택

Core의 단일/다중/범위 선택, 정렬 표시 순서, Vue 포인터 수명주기 및
`getSelectedCells`를 연결했다. 어댑터 검증 후 동일 Selection 카드에 검증 조작을 추가했다.
Tab·Enter/Space는 지원하며 방향키 이동·Clipboard·편집·context menu는 완료 범위가 아니다.
Vue는 partial 14/pending 14이며 전체 동등성은 계속 미완료다.
다음 단위는 클립보드 복사·붙여넣기다. 검증은 기능 4 리포트에 기록한다.

기능 4 최종 검증: verify 757 unit, E2E 249 및 동일 artifact 소비자는 PASS다.
전체 성능은 41 pass/1 fail/1 not-run이며 React heap +10.9094% 한도 초과가
집중 실행에서도 재현되었다. 미실행 lifecycle은 별도 1 PASS다. 근본 원인 미확정으로
전체 gate는 미통과이며 선택 구현의 통과와 구분한다.

## 기능 연결 5 — 클립보드

기존 React copy 준비 로직을 공유 Core로 추출하고 Vue clipboard opt-in,
copySelection, guard/parser, 오류 및 application-owned paste 흐름을 연결했다.
어댑터 검증 이후 Selection Playground의 복사·키보드 붙여넣기를 추가했다.
ref 메서드는 13개이며 컨텍스트 메뉴·내장 편집·Fill·전체 기능 동등성은 잔여다.
다음 단위는 컨텍스트 메뉴 연결이다. 기존 React 메모리 원인 미확정 이슈도 유지한다.

기능 5 최종: verify 762 unit, 전체 E2E 250 및 단일 SHA 소비자 PASS.
가상화/스크롤 변경이 없어 전체 perf는 이번에 재실행하지 않았다. 기능 4에서
기록된 React heap 실패는 미해결 위험으로 유지하며 release/fullParity 완료가 아니다.

## 기능 연결 6 — 컨텍스트 메뉴

어댑터 검증 이후 React와 같은 Context Menu 카드 및 Selection 복사 메뉴를 연결했다.
Vue는 partial 15/pending 13, fullParity deferred다. 기능 6 리포트에 검증을 기록한다.
다음 단위는 내장 Cell 컴포넌트 연결이며, 기존 React 메모리 실패도 미해결로 유지한다.

기능 6 검증: verify 767 unit, 전체 E2E 252, 단일 tarball Core/Vue/React 소비자 PASS.
이번 전체 perf는 미실행이며 기존 React heap 한도 초과는 미해결 위험으로 유지한다.

## 기능 연결 7 — 기본 Header·Cell 컴포넌트

button/input/checkbox/radio/select/toggle/progress 7종의 Vue 메타데이터·렌더·native
이벤트와 애플리케이션 콜백을 연결했다. 어댑터 집중 검증 후 React와 같은 12개 카드의
Component Playground를 연결했다. Input/Select 단일 행 선택 표시, Enter/blur 확정,
IME·중복 확정 방지, 외부 데이터 반영 및 별도 Vue 앱 Radio 그룹 격리를 검증한다.
Core·Browser·React 알고리즘은 변경하지 않는다. partial 16/pending 12이며 fullParity는
계속 deferred다. Header Menu·Virtual List 3종·행 drag 및 전체 조합은 잔여다.
단일 패키지 소비자와 전체 검증은 기능 7 리포트에 기록한다. 이전 React heap 실패는
미해결이며 이번 단위에서 가상화/scroll/memory counter를 변경하지 않았다.

기능 7 최종: verify 773 unit, 전체 E2E 253, 단일 tarball Core/Vue/React 소비자 PASS.
다음 단위는 Header Menu 연결이다. 전체 perf는 이번 미실행이며 기존 React heap
원인 미확정 이슈를 유지한다.

## 기능 연결 8 — Header Menu

Header 전용 menu 타입·항목 resolver·before/open/select 콜백과 native 이벤트를 연결했다.
열기/닫기 veto, 키보드 이동·disabled 제외·포커스 복구·화면 경계·정리 검증 이후
React와 같은 메뉴 카드에 연결했다. partial 16/pending 12는 유지하며 Component의
미구현 카드는 Virtual List 3개다. Core·Browser·React 계산은 변경하지 않았다.
다음 단위는 Virtual List 연결이다. 전체 parity 및 기존 React heap 원인 미확정 문제는 잔여다.
검증 결과는 2026-10-16 기능 8 리포트에 기록한다.

기능 8 최종: verify 777 unit, 전체 E2E 254, 단일 tarball Core/Vue/React 소비자 PASS.
이번 전체 perf는 미실행이며 기존 React heap 실패는 미해결이다.

## 기능 연결 9 이후 — 일괄 연결

Virtual List를 시작으로 pagination/filter/Summary/Detail·Tree/Group·Fill·행/그룹 이동과
전송·infinite/lazy·sparse Viewport·Core import/export 예제를 연결했다. unit/타입 집중
검증 후 해당 Playground 카드를 연결하고 브라우저 검증을 반복했다. 전체 Vue E2E
17개를 통과했으며 최종 전체 회귀·성능·같은 tarball 소비자 결과는 리포트에 기록한다.
기존 React 메모리 실패의 이번 실행은 통과했으나 첫 전체 perf는 42 pass/2 fail이다.
최종 고정 소스에서 재검증하며 소스 변경 중 수집한 결과를 최종 완료 증거로 쓰지 않는다.

일괄 연결 최종 검증: verify 788 unit PASS, 전체 E2E 259 PASS 및 마지막 Vue 보완 후
Vue E2E 18 PASS, SHA-256 `42bbb0a8a1e3cb6174ae00540ff2a4b6288f3b516e92aa0ee0e923d54f96e6ad`
단일 tarball의 Core/Vue 최소·선택 버전/React 18·19 소비자 PASS다.
최종 전체 perf는 41 pass/2 fail/1 not-run이다. React heap 약 +11.0%와 wheel 평균
58.122ms(한도 48.352ms)가 실패했다. 별도 lifecycle 및 wheel은 2 PASS지만 전체 gate는
미통과 상태다. Vue 성능 항목은 PASS하며 fullParity는 deferred로 유지한다.

## Playground 후속 — Column Pinning 조합

Summary pin span·하단 scrollbar·Header/본문/footer 동기화·가로/Shift-wheel과
controlled Row Group/행 이동 예제를 연결했다. 바깥 Vue feature wrapper의 class 누락으로
공통 CSS가 300px 높이를 선택해 본문과 scrollbar를 자르는 원인을 수정했다.
고정 열 조합 집중 브라우저 2개 및 Table unit 47개가 PASS이며 최종 전체 결과는
2026-10-16 리포트의 후속 항목에서 관리한다. partial 28/complete 0을 유지한다.

다음 비교에서 확인한 미연결 예제: Row의 row-basic/row-disabled/row-styling/row-events
4개 카드, Ref API의 복수 행 선택·복수 정렬·layout 저장/변경/복원·행 이동 조작,
Sizing의 고정 300px/부모 500px 비교. 이 목록은 다음 구현 대상이며 이번 통과 범위가 아니다.

Column Pinning 후속 최종: verify 790 unit, docs 33, 전체 E2E 260, 전체 perf 44,
동일 SHA `66a3e346742bcfc982e6fe71639c6c67b7e53ea50fd902715bb0b153a625fec4` 소비자 모두 PASS다.
이전 React 성능 실패는 이번 실행에서 통과했지만 원인 수정으로 해결됐다고 주장하지 않는다.
