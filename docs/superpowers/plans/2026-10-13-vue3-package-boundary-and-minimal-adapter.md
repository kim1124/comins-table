# Vue 3 패키지 설치 경계와 최소 어댑터 구현 계획

작성일: 2026-10-13 KST. 기준 브랜치: `codex-0.3.0-vue3`, HEAD `f1053c9`.
설계: [Vue 3 어댑터 계약](../specs/2026-10-13-vue3-adapter-design.md).
최초 작성 상태: 구현 전 계획. 최초 작성 시 체크박스·명령·통과 기준은 모두 향후 수행 대상이었다.

진행 상태 갱신: 2026-10-15 KST, T0~T5의 로컬 최소 구현과 기존 Astra acceptance에 이어
T6 fresh 전체 검증 및 아래 최소 어댑터 종료 기준도 PASS다. 최종 기록은
[2026-10-15 작업 리포트](../../../reports/2026-10-15.md)를 참조한다. 미출시
experimental `minimal-table-preview`이며 Vue 정식 출시·React 전체 기능 동등성은
완료하지 않았다. commit/push/publish/deploy 및 원격 CI 실행은 수행하지 않았다.
T0~T5 체크박스는 당시 acceptance, 종료 기준 체크박스는 T6 최종 판정에 따라 갱신했다. 본문의 조사 당시
현재 상태·신규 예정·도구 선택·원격 정책 조회 문구는 최초 작성 스냅샷으로 보존하며,
T0~T5 구현 결과는 [진행 기록](#7-실제-진행-기록2026-10-13-kst),
최종 통합 결과는 [T6 최종 판정](#8-t6-최종-판정--2026-10-15-kst)과
[작업 리포트](../../../reports/2026-10-15.md)를 기준으로 구분한다.

## 1. 목표와 이번 구현 단위

동일 `comins-table` 패키지에서 React 소비자는 기존 루트를, Vue 소비자는 신규 `/vue`를 사용한다.
두 UI가 공통 Core/Browser를 공유하며, 정상 npm 설치에서 사용하지 않는 프레임워크를 요구하지 않도록 한다.
그 위에 실제 Vue Table과 packed SFC 소비자를 연결하는 첫 수직 구현 단위를 완성한다.

**최소 어댑터 완료는 Vue 정식 출시 완료가 아니다.** 첫 정식 출시의 React 기능 동등성 결정은 유지한다.
구현은 현재 Vue 브랜치에서 검토 가능한 작업 단위로 진행하고, 현재 존재하는 다른 작업의 변경 파일을 보존한다.

| 이번 최소 구현에 포함 | 후속 기능 동등성 단계 |
| --- | --- |
| Flat 데이터·단일 레벨 헤더·셀, 안정적인 row ID, 기본 크기/theme/CSS 연결 | Tree/Group/Summary/상세 행/열 그룹 |
| 외부 data/columns 교체, Core reconciliation, 단일·다중 정렬 | Viewport·pagination·lazy/infinite loading |
| 행 클릭 선택과 행 선택 ref 명령·조회, 관련 변경 알림 | 셀 범위 선택·키보드 탐색 전체·clipboard·편집·Fill |
| cell/header render와 scoped slot, loading/empty render와 slot, DefaultContent | 내장 UI 전체, 커스텀 tooltip, 값 목록 필터 |
| Vue native cell/row click payload와 기본 키보드 접근성 | drag/transfer/열 이동·리사이즈·pinning |
| 비가상 소량 데이터 표시, mount/update/unmount 및 사용자 콘텐츠 상태 유지 | 가상화·자동 행 높이·측정·스크롤 성능 |
| Vue/Core/React 독립 설치·타입·번들 소비자, 실제 `.vue` 소비자 | 지원 브라우저 전체·기능 28개 동등성 검증 |

최소 어댑터에서 가상화는 `virtualized: false`만 허용한다. 큰 데이터 지원을 선언하지 않는다.
미구현 모드/옵션/slot은 타입에서 제외하고 runtime에서도 명시적으로 거부한다. 기능이 있는 것처럼 no-op을 노출하지 않는다.
이 단계는 로컬 통합 결과이며 버전 변경·정식 배포·전체 Vue 지원 표시는 후속 범위다.

## 2. 조사에서 확인한 실제 연동 지점

| 현재 위치 | 구현 계획에 미치는 영향 |
| --- | --- |
| `package.json`, `vite.config.ts`, `tsconfig.build.json` | React 필수 peers, Radix 직접 의존성, React 플러그인과 tsc 선언 생성만 있음 |
| `src/clipboard.ts`, `src/selection.ts` | React 호환 facade이므로 Vue에서 import 금지. 공통 연산은 Core로 연결 |
| `scripts/check-core-boundary.mjs` | Core/Browser의 React 경계 검사에 Vue 및 Vue adapter 경계를 추가해야 함 |
| `scripts/check-licenses.mjs`, `scripts/verify-package-artifact.mjs` | Radix 1.3.2 직접 의존성과 external import를 강제. 아이콘 분리와 함께 검증 계약 전환 필요 |
| `test/license-gates.node.mjs`, `test/package-artifact-gate.node.mjs` | 실행 초기부터 설치된 Radix LICENSE를 읽음. 의존성 제거 후에도 자체 fixture가 작동하도록 전환 필요 |
| `scripts/consumer-smoke.mjs`, `test/public-api-boundary.test.ts` | Radix 설치/직접 의존성 assertion을 새 설치 계약으로 전환 필요 |
| `test/public-package-consumer.mjs` | manifest의 모든 entry를 React 소비자에서 import함. `/vue` 추가 시 어댑터별 inventory 분리 필요 |
| `example/src/components/docs/DocsTopNav.tsx`, `example/src/features/PaginationFeature.tsx` | 라이브러리 외에도 Radix 직접 사용. 제거 범위에서 누락하면 Playground 빌드가 실패함 |
| `src/react/state.ts`, `src/core/state/reconcile.ts`, `src/core/rows/projection.ts` | Vue에서 재사용할 상태 조정·변경 통지·행 projection 계약의 기준 |
| `.github/workflows/verify.yml`, `scripts/classify-verification-scope.mjs` | 현재 Chromium은 React Playground만 실행. 신규 Vue 파일/설정/소비자 검사에 대한 CI 경로 추가 필요 |

계획 작성에 사용한 사용자 제공 지침과 공식 원격 Contract는 v1.11이다.
작업 트리의 AGENTS.md에는 미커밋 v1.12 변경이 있으므로 실제 구현 착수 시 적용 버전·원격/승인된 로컬 상태를 재확인한다.
이번 작업에서 해당 지침이나 모델 설정·기존 정책 테스트를 수정하지 않는다.

## 3. 단계 순서와 산출물

`T0 기준선·도구 검증 → T1 설치 경계·아이콘 → T2 Vue 빌드·타입 → T3 상태 bridge → T4 Table·render/slot → T5 packed 소비자·CI → T6 통합 검증`

각 단계의 실패는 관련 단계에서 해결한다. 코드·검사 계약을 의미 있게 바꾼 뒤 관련 집중 검사를 수행하고,
최종 후보에서 전체 게이트를 한 번 실행한다. 동일 소스의 성공한 전체 검사를 이유 없이 반복하지 않는다.
모든 신규 파일명은 아래를 구현 시 생성할 예정이며 현재 존재한다고 가정하지 않는다.

### T0. 구현 기준선과 Vue 도구 호환성 확보

**수정 예정:** 구현 기록 `reports/YYYY-MM-DD.md`. 실제 도구 선택 결과는 T2의 package/lockfile 변경에 반영.

- [x] 현재 HEAD·dirty 경로·사용자 설계 결정을 기록하고 `docs/feature-manifest.json` 기준선을 고정한다. 기존 변경을 stash/reset/일괄 add하지 않는다.
- [x] 현재 Contract의 일치 여부를 확인한다. clone의 hook 설정이 없을 때만 `npm run setup:hooks`를 수행한다.
- [x] Vue 3.5.0과 당시 지원 최신 Vue 3 버전을 검증 후보로 고정한다. 기존 실증의 3.5.43을 최신 버전이라고 가정하지 않는다.
- [x] 임시 도구 소비자에서 현재 Vite 8/TypeScript 7과 Vue compiler·Vue 플러그인·vue-tsc 조합을 확인한다. 실제 설치 버전·peer 제약·SPDX 목록을 기록한다.
- [x] generic SFC의 data/column/cell slot/template ref를 선언 파일로 내보내고 독립 `.vue` 소비자에서 다시 검사하는 작은 fixture를 먼저 통과시킨다. 잘못된 row field가 실패하는 대조군을 포함한다.
- [x] React TSX와 Vue SFC의 변환 및 선언 생성이 함께 통과하는지 확인한다. `skipLibCheck`나 `any`로 호환 실패를 숨기지 않는다.

**선택 원칙:** Table은 generic `.vue` SFC, Core 연결·타입·render resolver는 `.ts`로 작성한다. Vue JSX는 이번 단계에서 도입하지 않는다.
선언 파일은 단일 생성 경로가 소유하도록 기존 tsc 경로를 vue-tsc로 대체하는 후보를 먼저 검증한다.
도구가 현재 TypeScript와 호환되지 않으면 이 단계에서 실제 실패와 대안을 기록한다. React 전체 TypeScript/Vite 다운그레이드나 중복 선언 덮어쓰기로 우회하지 않는다.
검증된 조합 없이 후속 빌드 변경을 확정하지 않는다. 이 기술 검증은 기존 제품 범위 결정을 다시 묻는 단계가 아니다.

**완료 기준:** 최소/선택 최신 Vue의 SFC 소비자 검증이 가능한 정확한 도구 버전 조합과 선언 생성 경로 확보.

### T1. 프레임워크 설치 격리와 중립 아이콘

**신규 예정:** `src/shared/icon-data.ts`, `test/fixtures/icon-license/`의 원문·출처·고정 도형 대조 자료,
`test/package-install-boundary.mjs`.

**수정 예정:** `src/table-icons.tsx`, `package.json`, `package-lock.json`, `vite.config.ts`, `THIRD_PARTY_NOTICES.md`,
`scripts/check-licenses.mjs`, `scripts/verify-package-artifact.mjs`, `scripts/consumer-smoke.mjs`,
`test/license-gates.node.mjs`, `test/package-artifact-gate.node.mjs`, `test/public-api-boundary.test.ts`, `test/table-icons.test.tsx`,
위 표에 명시한 Playground의 Radix 사용 파일.

- [x] 현재 일반 설치가 React를 끌어오는 실패 조건과 React/Vue/Core별 목표 설치 목록을 소비자 테스트로 고정한다.
- [x] 실제 사용하는 Radix 도형을 라이브러리·Playground까지 조사한다. 중립 SVG 데이터의 정확한 upstream revision/버전·출처·라이선스 원문·수정 상태·도형 목록을 기록한다.
- [x] 중립 도형은 `src/shared/`에 둔다. Core에는 아이콘/렌더 타입을 넣지 않는다. 기존 React icon wrapper를 유지하며 크기·path·class·ARIA·button ref와 이벤트를 보존한다.
- [x] Playground 직접 import도 같은 private wrapper 또는 중립 데이터로 전환한다. React 아이콘 패키지를 런타임·optional dependency로 남기지 않는다.
- [x] React/React DOM peers를 optional로 전환한다. Vue peer는 T2의 실제 `/vue` entry와 함께 추가한다. 프레임워크 개발·테스트 실행용 dev dependency는 명시하여 optional peer 자동 설치에 의존하지 않는다.
- [x] Radix 의존성 및 Vite external 항목을 제거한다. license test fixture가 삭제된 node_modules LICENSE를 읽지 않도록 고정된 합법적 근거 자료로 전환한다.
- [x] NOTICE의 기존 external/unmodified 설명을 실제 copied/adapted SVG 사용 형태로 갱신한다. 과거 배포물을 위한 legacy notice는 유지한다.
- [x] 게이트의 Radix 직접 의존성/외부 import 강제를 새 asset inventory·원문·해시/도형·NOTICE 검사로 대체한다. 무기록 third-party JS/source map 금지와 private icon API 유출 금지는 유지한다.
- [x] NOTICE 제거, 출처/도형 변조, 미등록 복제물, 잘못된 dependency metadata 대조군이 실패하는지 확인한다. 기존 검사를 삭제하여 통과시키지 않는다.

라이선스 정책은 명확한 copied material의 출처·원문·수정 여부를 기록하도록 요구한다. 정보가 불명확한 경우에는 해당 자산 선택만 보류한다.
현재 조사만으로 아이콘 복제나 새로운 라이선스 예외를 승인받았다고 기록하지 않는다.

**집중 검증:** `npm run test:licenses`, `npm run check:licenses`,
`node --test test/package-artifact-gate.node.mjs`,
`npm run test:run -- test/table-icons.test.tsx test/public-api-boundary.test.ts`.
새 설치 runner로 Core-only·React 18·React 19 정상 설치를 확인하고 Vue 소비자 검사는 T2 이후 연결한다.

**완료 기준:** 직접 React 아이콘 의존성 없이 기존 React 아이콘과 Playground가 동작하고, 자산 기록·게이트·정상 설치가 일치.

### T2. `/vue` 빌드·공개 타입·경계 검사

**신규 예정:** `src/vue.ts`, `src/vue/types.ts`, `src/vue/CominsTable.vue`,
`test/typecheck/vue/`, `test/fixtures/vue-public-consumer/`, `test/vue-boundary-checker.node.mjs`.

**수정 예정:** `package.json`, `package-lock.json`, `vite.config.ts`, `tsconfig.json`, `tsconfig.build.json`,
`scripts/check-core-boundary.mjs`, `test/core-boundary-checker.node.mjs`, `scripts/verify-package-artifact.mjs`,
`docs/feature-manifest.json`, `scripts/check-documentation-contract.mjs`, `test/documentation-contract.test.ts`,
`test/public-package-consumer.mjs`.

- [x] `/vue`의 types/import를 `dist/vue.d.ts` / `dist/vue.js`로 추가한다. 기존 entry와 CSS sideEffects를 보존한다.
- [x] Vue peer `>=3.5.0 <4`, optional metadata, 검증된 dev 도구 버전과 lockfile을 추가한다. React와 Vue의 runtime/subpath import를 각각 external로 처리한다.
- [x] React 플러그인은 TSX, Vue 플러그인은 SFC를 처리한다. T0에서 검증한 선언 생성 경로에 `.vue`를 포함하고 중복 emit이나 `declare module '*.vue': any` 우회를 금지한다.
- [x] 기존 `lint: tsc --noEmit`도 Vue SFC와 타입 fixture를 실제 검사하도록 검증된 vue-tsc 경로로 연결한다. 기존 React TSX/typecheck 범위는 유지한다. build 선언만 통과하고 소스 SFC 검사가 빠지는 상태를 허용하지 않는다.
- [x] `/vue` facade에 구현된 component/types만 명시적으로 export한다. Core 전체/React root를 `export *`하여 우회하지 않는다.
- [x] source boundary에서 Core → Vue/React/Browser, Browser → Vue/React, Vue → React를 차단한다. `vue`, `@vue/*`, local Vue facade/SFC·재수출·type import·literal dynamic import 대조군을 추가한다.
- [x] 기존 Core graph의 미해석 import 실패 기준을 유지한다. Vue SFC graph는 공식 SFC compiler가 읽는 script/template 의존성을 포함하여 검사하고, 단순 문자열 검색을 완전한 증거로 취급하지 않는다.
- [x] emitted JS와 선언의 transitive closure를 별도로 검사한다. Vue consumer strict 검사에는 React 타입을 설치하지 않는다.
- [x] manifest entry마다 `react`/`vue`/`neutral` 소비 범주를 명시한다. 기존 항목은 실제 경계에 맞춰 기록하고 새 항목의 범주 누락은 실패시킨다.
- [x] source TypeScript API를 사용하는 문서 검사기가 Vue facade의 explicit export 이름을 올바르게 수집하는지 확인한다. 현재 verify는 build 전에 check:docs를 실행하므로 이전 dist를 읽어 통과시키지 않는다. SFC 타입 정확성은 별도 vue-tsc gate가 소유한다.
- [x] React 소비자는 React+neutral entry만, Vue 소비자는 Vue+neutral entry만 검사하도록 수정한다. 전체 export inventory 일치 검사는 별도로 유지한다. `/clipboard`, `/selection`을 neutral로 잘못 분류하지 않는다.

**완료 기준:** 동일 tarball의 `/vue` import·선언과 CSS가 존재하고, 최소 Vue 타입이 `.vue` 소비자까지 보존된다.
T2 임시 Table은 T4를 완료하기 전 지원 완료로 보고하지 않는다.

### T3. Vue 상태 bridge와 좁은 공개 계약

**신규 예정:** `src/vue/model.ts`, `src/vue/state.ts`, `src/vue/rows.ts`,
`test/vue-model.test.ts`, `test/vue-state.test.ts`, `test/typecheck/vue/minimal-api.vue`.

**재사용:** `src/core/state/table.ts`, `src/core/state/reconcile.ts`, `src/core/state/changes.ts`,
`src/core/rows/projection.ts`, `src/core/selection/state.ts`. 수정이 필요할 때만 기존 Core 회귀 테스트를 함께 보강한다.

- [x] 최소 props는 data/columns/getRowId, showHeader/loading, multiSort/rowSelectionOnClick, class/style/theme,
  cell/header render·format 및 loading/empty 콘텐츠로 한정한다. 미구현 Tree/Group/Viewport·기능 설정은 허용하지 않는다.
- [x] Vue column 정의와 원래 callback을 adapter metadata에 보존한다. Core에는 명시된 데이터 필드만 투영하며 Vue label/VNode/slot/event를 넣지 않는다.
- [x] shallow state와 Core immutable 결과를 연결한다. 외부 data/column/getRowId 교체를 reconcile하고 정렬·선택·열 identity 및 typed ID를 보존한다.
- [x] 명령 변경은 data → selection → column layout → sort → sort model의 변경 항목만 알린다. prop 반영으로 data/layout이 다시 emit되지 않게 한다.
- [x] 부모 반영 전 연속 명령, 부모의 동일 참조 재전달/새 참조 교체, 정렬 후 선택 좌표, 선택 행 삭제를 테스트한다.
- [x] data 변경 명령은 내부 bridge 테스트에서 Core 연산으로 확인한다. 이 단계에 없는 공개 편집 메서드를 만들어 테스트용으로 노출하지 않는다.
- [x] 최소 template ref는 `clearSort`, `getSortModel`, `getSortState`, `setSortModel`, `setSortState`,
  `getSelectedRows`, `getSelection`, `setSelectedRow`, `setSelectedRows`로 제한한다. 전체 ref의 나머지 기능은 후속 구현 때 추가한다.
- [x] 공개 타입은 최소 구현만 정직하게 표현한다. API inventory에 아직 없는 기능을 stub으로 넣지 않는다.

**집중 검증:** 신규 Vue model/state unit, 기존 `test/core-state-reconciliation.test.ts`,
`test/core-state-changes.test.ts`, `test/core-row-projection.test.ts`, `test/react-core-bridge.test.ts` 중 영향을 받는 검사.

**완료 기준:** Vue 반응성에서도 Core 계산과 통지 계약을 보존하고 React 타입/함수를 경유하지 않음.

### T4. 실제 최소 Table과 네 개 렌더 영역

**신규/수정 예정:** `src/vue/CominsTable.vue`, `src/vue/render-content.ts`, `src/vue/icons.ts`,
`test/vue-table.test.ts`, `test/vue-render-contract.test.ts`,
`test/fixtures/vue-public-consumer/App.vue`, 해당 소비자의 `main.ts`·`index.html`·Vite 설정.

- [x] 최소 Flat table의 thead/tbody/행·셀, 기존 CSS wrapper 구조, 정렬 헤더 button/aria-sort, 선택 상태를 렌더링한다.
- [x] row key는 typed ID를 구별하고 정렬·데이터 교체 시 동일 row component identity를 보존한다.
- [x] `cell`, `header`, `loading`, `empty` slot과 대응 render를 연결한다. custom 콘텐츠가 외부 table/tr/td/th를 바꾸지 못하게 한다.
- [x] `render 존재 → slot 존재 → 기본 콘텐츠`로 한 경로를 선택한다. render undefined 반환은 기본값이며 slot으로 재진입하지 않는다.
- [x] null/false/빈 문자열/빈 배열은 비우고 숫자 0은 표시한다. 빈 SFC slot·comment-only·조건부 빈 결과는 명시적 숨김이다.
- [x] DefaultContent helper의 타입 identity를 유지하면서 현재 payload를 갱신한다. 부모 slot 반응성, callback 교체, 순서 변경에서 stale 값이나 불필요한 remount가 없어야 한다.
- [x] 기본 cell.format이 만든 사용자 input 또는 slot의 사용자 컴포넌트로 draft/focus 보존을 확인한다. 내장 components 전체 지원은 후속 단계로 남긴다.
- [x] 정렬과 행 선택을 실제 조작·template ref로 연결한다. click-cell/click-row는 native event와 정확한 원본/표시 좌표를 제공한다.
- [x] 사용자 input/button 이벤트가 행 선택·정렬에 잘못 전파되지 않도록 기존 관련 계약을 대조한다. tabindex/선택 ARIA를 검증하되 키보드 grid 탐색 전체 완료로 확대하지 않는다.
- [x] unmount에서 Vue watch/effect·보유한 참조를 해제한다. 아직 사용하지 않는 Browser observer/pointer controller는 미리 만들지 않는다.

**SFC 타입 사례:** Row 제네릭, column render TValue, 공통 cell slot unknown 값의 안전한 사용,
native MouseEvent, generic template ref, 잘못된 Row field/미지원 prop·slot의 실패 대조군.

**완료 기준:** 실제 Vue runtime으로 mount/update/unmount·정렬·선택·네 렌더 영역을 검증.
Core fixture의 HTML table을 다시 만드는 것으로 이 단계를 대체하지 않는다.

### T5. 동일 패키지 소비자와 CI 연결

**신규 예정:** `test/vue-package-consumer.mjs`, `test/vue-package-boundary.node.mjs`,
`scripts/verify-framework-consumers.mjs`, `docs/user/28-vue-preview.md`, `docs/ko/28-vue-preview.md`.
가이드는 미출시 개발 브랜치의 최소 기능 예제임을 명시하고 현재 npm 버전에서 사용할 수 있다고 안내하지 않는다.

**수정 예정:** `test/public-package-consumer.mjs`, `scripts/consumer-smoke.mjs`, `package.json`,
`.github/workflows/verify.yml`, `scripts/classify-verification-scope.mjs`, `test/verification-scope.test.ts`,
`docs/feature-manifest.json`, 필요 시 `scripts/check-documentation-contract.mjs`와 대응 테스트.

| 소비자 | 설치 | 필수 검증 |
| --- | --- | --- |
| Core-only | tarball | React/React DOM/Vue 및 프레임워크 타입 설치 없음, `/core` strict 타입·런타임 |
| Vue 최소/선택 최신 | tarball + 고정 Vue | React/React DOM/React 타입 없음, SFC 타입·JS/CSS build·실제 브라우저 |
| React 18/19 | tarball + 각 React/DOM/타입 | Vue 없음, 기존 root/clipboard/selection 타입·mount·JS/CSS build |
| 실패 대조군 | UI peer 누락 또는 Vue 선언/CSS 누락 | 대상 import/type/build가 실제 누락을 지목하며 실패 |

- [x] 설치 격리 증거는 **일반 npm 설치 직후**, 테스트 도구 추가 전에 수집한다. 설치 트리·실제 resolution을 확인하며 `--legacy-peer-deps`/`--omit=peer`/React 폴더 이동을 사용하지 않는다.
- [x] 타입·빌드 도구를 이후 추가하거나 별도 도구 루트에서 실행한다. 테스트 도구의 의존성을 제품 설치 목록으로 오인하지 않는다. `NODE_PATH` 등 우회와 저장소 패키지 alias를 제거한다.
- [x] trusted local tarball을 한 번 만들고 SHA-256을 기록하여 모든 소비자에 같은 파일을 전달한다. runner별 재pack·소스 import로 대체하지 않는다.
- [x] Vue fixture는 `.vue` SFC를 빌드한 production JS/CSS를 로컬에서 서빙하고 Playwright로 검사한다. 기존 React Playground 라우터에 Vue 앱을 억지로 끼워 넣지 않는다.
- [x] console warning/error, page error, 의도하지 않은 외부 요청 0건과 두 Vue Table 동시 mount·정렬·선택·데이터 교체·slot 변경·unmount를 확인한다.
- [x] bundle module inventory에서 반대 프레임워크 유입을 검사한다. declaration 누락 및 간접 React type 참조를 탐지하는 대조군을 넣는다.
- [x] 현재 `test/vue-core-consumer.mjs`는 historical Core probe로 유지한다. 새 정상 설치/실제 Vue UI 검사의 합격 증거로 대체 사용하지 않는다.
- [x] CI에 network 설치 소비자 job을 추가하고 exact tool/runtime 버전을 기록한다. 기존 offline `verify:core-package`는 유지한다. CI 최종 집계가 새 job의 실패/예상 밖 skip을 무시하지 않게 한다.
- [x] 범위 분류에서 `src/vue/`, Vue 빌드·타입 설정, Vue runner/fixture, package·lockfile 변경이 적절한 검사 job을 실행하게 한다. 새 설정 파일명 때문에 browser gate가 누락되는 대조군을 추가한다.
- [x] feature manifest는 기존 React shipped 상태를 보존하고 Vue 최소 구현/후속 기능 상태를 구별할 수 있게 보강한다. Vue entry를 추가했다고 모든 기능이 Vue에서도 shipped로 표시하지 않는다.

브라우저 runner는 `test/vue-package-consumer.mjs` 내부의 packed 앱 경로를 사용한다.
현재 React용 `npm run test:e2e`가 이 신규 검사를 자동으로 실행한다고 가정하지 않는다.
`scripts/verify-framework-consumers.mjs`는 동일 artifact를 설치 경계·Vue·기존 React runner에 전달하는 역할만 맡고,
각 runner의 성공/실패 및 버전·hash를 합산한다. 이 명령은 T5에서 추가할 예정이며 현재는 없다.

## 4. T6 최종 검증 순서

최종 소스·lockfile·검사 계약을 고정한 뒤 아래 순서로 수행한다.

1. 라이선스·아이콘·경계 checker 대조군과 Vue model/state/render 집중 검사를 완료한다.
2. `npm run verify`를 한 번 실행한다. T2에서 Vue 소스 타입/선언 검사와 offline Vue 경계 검사도 이 명령에 연결한다.
3. build 결과에 `npm run verify:package-artifact`를 적용한다. 실제 출력된 tarball 경로·SHA-256을 저장한다. checker가 자체 pack하는 현재 동작을 인지하고 그 결과 파일을 최종 소비자 입력으로 재사용한다.
4. 추가 예정 명령 `node scripts/verify-framework-consumers.mjs <trusted-local.tgz>`로 Core/Vue 최소·최신/React 18·19 설치·타입·런타임·브라우저 증거를 모은다.
5. React 공용 아이콘/Playground와 package build를 변경하므로 `npm run test:e2e -- --workers=1`을 실행한다. Vue 브라우저 검사는 4번에서 별도로 완료한다.
6. 공개 한·영 문서 변경 시 `npm run test:run -- test/user-docs.test.ts`를 수행한다. 구현되지 않은 기능을 지원 예시에 섞지 않는다.
7. 이번 최소 단계는 가상화/스크롤/메모리 로직을 변경하지 않으므로 performance 전체 suite를 필수로 추가하지 않는다. 실제 영향 변경이 생긴 경우 focused perf → `npm run test:perf -- --workers=1`로 전환한다.
8. 최종 diff에서 기존 변경 보존·export 호환·미지원 영역·검증 누락을 검토하고 `reports/YYYY-MM-DD.md`에 검증 revision과 미커밋 예외, artifact hash, 잔여 범위를 기록한다.

추가 수정이 생기면 영향받은 검사와 필요한 전체 게이트를 다시 실행한다.
network 설치 실패나 `listen EPERM`은 제품 실패와 구분하고, 허용된 실행 환경에서 해당 검사만 재시도한다.
소비자 검사를 네트워크/브라우저 문제로 실행하지 못했다면 설치 경계·최소 어댑터 완료로 보고하지 않는다.

## 5. 종료 기준 및 다음 단계

- [x] Vue-only 정상 설치에 React/DOM/React 타입이 없고 React-only 설치에 Vue가 없다.
- [x] Core runtime/type/source/Browser 경계와 기존 React entry를 유지한다.
- [x] 실제 `/vue` + CSS + `.vue` 타입·브라우저 소비자가 동일 tarball로 통과한다.
- [x] 최소 Table의 외부 데이터 반영·정렬·행 선택·render/slot·생명주기를 검증한다.
- [x] 아이콘 의존성 전환의 source/NOTICE/게이트/패키지·Playground가 일치한다.
- [x] 미구현 기능은 정직하게 제외하고 Vue 정식 출시 조건인 React 전체 동등성은 미완료로 남긴다.

이 단계 다음은 가상화·측정·키보드/포인터·편집/clipboard/Fill 및 모드별 UI 확장 계획이다.
본 계획은 구현 범위와 검사 순서를 정리한 문서이며 실제 코드 변경·dependency 설치·테스트·커밋·원격 쓰기·배포를 수행한 기록이 아니다.

## 6. 작성 근거와 이번 문서 검증

근거는 상위 설계, 본문에 명시한 현재 소스·빌드·게이트·소비자 파일과 다음 공식 정책이다.

- [Comins Contract](https://github.com/kim1124/comins-governance/blob/main/COMINS_CONTRACT.md): 이번 조회 응답의 heading은 v1.11.
- [OSS License Policy](https://github.com/kim1124/comins-governance/blob/main/OSS_LICENSE_POLICY.md): copied/distributed material 기록과 실제 module checker 소유권.
- Vue/npm 동작의 공식 근거는 [상위 설계의 근거 목록](../specs/2026-10-13-vue3-adapter-design.md#9-근거)을 재사용한다.

계획 문서의 상대 링크·코드 블록·공백·기존 파일 경로를 검사한다. 제품과 의존성을 변경하지 않으므로 이번 작성에는 제품 전체 테스트를 실행하지 않는다.

## 7. 실제 진행 기록(2026-10-13 KST)

- T0: 실제 도구 호환성 실패와 대안을 검증하고 최소/선택 최신 Vue의 generic SFC 선언 소비 경로를 확보했다. stock TypeScript 7.0.2와 vanilla vue-tsc 3.3.13 조합은 호환되지 않아 문서화된 custom compiler 경로와 정확히 고정한 private bridge companion을 개발 검증에만 사용한다. 제품 런타임 의존성으로 배포하지 않는다.
- T1: 실제 사용 SVG를 중립 데이터로 옮기고 원문·출처·도형·NOTICE·해시 대조군을 유지했다. React icon 직접 의존성을 제거하고 정상 Core/React 설치 격리를 검증했다.
- T2: 동일 패키지 `/vue`, SFC 변환·단일 선언 생성, source/runtime/declaration 경계 및 framework별 명시 export inventory를 검증했다. 초기 scaffold를 실제 Table 지원으로 보고하지 않았다.
- T3: 교체 기반 props reconciliation, typed ID, 최신 상태를 사용하는 연속 명령·통지, 표시/원본 좌표·선택과 실제 9개 ref bridge를 검증했다.
- T4: 최소 Flat Table과 네 render/slot 영역, helper identity·최신 반응성·안전한 VNode 복제, 사용자 입력 상태, 이벤트 격리·두 Table·unmount를 검증했다. 최초 실패와 최소 수정의 RED→GREEN 증거를 보존했다.
- T5: 일반 설치 직후의 프레임워크 격리, 같은 tarball의 Core/Vue 3.5.0·3.5.43/React 18.3.1·19.3.0 소비자, strict SFC·한/영 문서 실제 fence·production JS/CSS·누락 대조군 및 두 Vue 버전의 production Chromium 검증을 완료했다. CI job/최종 합산·scope negative는 로컬 검사했으며 원격 CI 실행 증거는 아니다.

T5 최종 artifact는 `.local/package-artifacts/candidate-DuX3Vr/comins-table-0.2.1.tgz`,
SHA-256 `855f3133e81872cdca26538bc71b2f12a972809c377605e7e2fab59cb8f40117`다.
검증 source snapshot은 `a211d3f60a0030e179dc6ce9e22aa815658a855d30b39da81af35cb085b12cda`이며
단계별 집계 범위가 달라 이전 snapshot과 단순 비교하지 않는다. 최소 Vue 선언의
10개 native 속성 호환 실패는 실제 strict RED를 확인한 뒤 유한 DOM 타입으로
수정했다. superseded artifact 결과를 최종 소비자 증거로 재사용하지 않았다.
현재 `node scripts/verify-framework-consumers.mjs <trusted-local.tgz>`는 실제 추가되어
동일 artifact의 전체 소비자 matrix를 합산한다. 과거 Core 실증과 새 정상 설치·
실제 Vue production 검증은 별도 증거로 유지한다.

기록은 [2026-10-13 작업 리포트](../../../reports/2026-10-13.md) 및 로컬
`.local/vue3-evidence/t3-acceptance.md`, `t4-acceptance.md`, `t5-acceptance.md`에 보존한다.
적용 공통 정책은 명시 승인된 verified Governance v1.12의 미게시 로컬 adoption이며,
원래 문서의 v1.11 원격 조회 이력을 덮어쓰지 않았다.

잔여 판정은 T6 fresh `npm run verify`, 최종 artifact 및 동일 artifact 전체 소비자,
영향받는 React E2E·문서 검사·최종 diff/리포트다. T6 통과 전 종료 기준을 완료 표시하지
않는다. T6 통과 뒤에도 가상화·모드 확장·전체 React 동등성·정식 출시는 후속 범위다.


## 8. T6 최종 판정 — 2026-10-15 KST

T6 PASS. `npm run verify`, 최종 artifact 검사, 동일 tarball의 Core/정상 설치
5개 조합/Vue 3.5.0·3.5.43/React 18.3.1·19.3.0 소비자, React Chromium E2E
241/241 및 사용자 문서 33/33을 새로 실행해 통과했다. 초기 통합 검사에서 발견한
기존 테스트 계약 누락과 stock TypeScript 경로만 보정했으며 제품 코드는 변경하지 않았다.
최종 후보는 `.local/package-artifacts/candidate-bmLurD/comins-table-0.2.1.tgz`,
SHA-256 `855f3133e81872cdca26538bc71b2f12a972809c377605e7e2fab59cb8f40117`이다.
검증 시작/종료 사이 후보 입력은 불변이다.

기본 npm cache의 EPERM, registry DNS ENOTFOUND, localhost listen EPERM은
실행 환경 실패로 분류했고 저장소 내부 캐시 또는 허용 환경에서 해당 검사만 재실행했다.
원격 CI, Computer Use, performance 전체 suite는 실행하지 않았다.
최소 어댑터는 로컬 미커밋 완료이며 `experimental/minimal-table-preview`를 유지한다.
공식 Vue Playground·React 전체 기능 동등성·정식 출시는 후속 범위다.
기존 본문의 T6 대기·신규 예정 문구는 당시 기록이며 이 최종 판정이 현재 상태다.
