# 독립 SPA 메모리 원인 분석 및 수정 계획

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. 기존 성공 증거를 재사용하고 해당 작업의 실패 조건만 검증한다.

**Goal:** Table 내장 검색 input 제거 경계의 실제 DOM 보유를 회귀로 고정하고, SDK 내부에서 해결 가능한 수명 정리를 우선 검증하여 효과가 입증된 최소 수정을 적용한다. SPA 이동 전 정리는 별도 보완책으로 유지한다.

**Architecture:** 현재 로컬 tgz를 사용하는 독립 production SPA와 제품을 전혀 로드하지 않는 React 대조군을 별도 진입점으로 구성했다. 원래 소비자 컴포넌트의 props/callback을 재사용하되 Playground docs shell/registry는 런타임에서 제외했다. 동일 문서의 실제 Router 이동 후 별도 task·GC로 객체를 검사했다.

**Tech Stack:** React/React DOM 19.3.0, React Router, Chromium 156.0.8078.4, 현재 설치된 Vite/Playwright. 의존성·버전 변경 없음.

**Spec:** 사용자 요청: Playground 외 SPA에서 테이블 귀속을 원인까지 확인하고 수정 계획 작성. 원시 증거는 `.local/release-024-independent-spa/`에 보존한다.

## Global Constraints

- JS Heap·DOM Nodes·리스너 각각 2%, 고정 워밍업10·독립3×300의 기존 출시 기준과 과거 FAIL을 유지한다. 진단 결과로 FAIL을 소급 해제하지 않는다.
- 전체 화면 수치 FAIL과 제품 소유의 불필요한 강한 보유를 구분한다. 대조군 차감·평균·워밍업 증가로 FAIL을 없애지 않는다.
- Main/Vue3와 기존 로컬 변경을 보존한다. 제품 코드·공식 테스트·버전·원격·배포는 이번 분석에서 변경하지 않았다.
- 새로운 원인 조사에는 회차당30분·가설1개·신규 실험2회 상한을 적용하고 무효 실행·재시도도 포함한다. 상한 도달 시 증거와 공백을 보고하며 단계 이름 변경으로 상한을 회피하지 않는다. 구현 후 필수 회귀 게이트는 조사 실험과 구분해 기록한다.
- 이번 문서는 분석과 수정 계획이다. 기존 Sidebar 구현은 재사용하며 계획 작성만으로 제품·공식 테스트를 수정하지 않는다. SDK 수정 완료나 출시 완료를 뜻하지 않는다.

## 확인된 원인과 판정

| 대상 | 직접 확인한 결과 | 판정 |
|---|---|---|
| 기본 Table SPA 300왕복 | 실제 행30·DOM·ref 강한 보유 양성 검출. 해제 후 baseline/final에서 해당 표본과 식별 행0 | 관측한 제품 수명 해제 충족 |
| 제품 미포함 대조군 | 전이 import와 실제 로드 script에 SDK 없음. 같은 React/Router 청크에서 코드 증가 발생 | 제품은 이 증가의 필요조건이 아님 |
| 선택6개 활성 경계 | Cross3제스처, Loading initial/refetch/lazy, 표시된 Tooltip, 열린 Groups, Selection2제스처, 열린 Filtering에서 root/Fiber/props/state/Map/handle 해제 | 선언한 관측 범위 해제 충족 |
| Clipboard 실제 작업 | native write/readback 후 반환 Promise 대기, 늦은 성공/실패, native copy/internal paste. 제품 표본 해제·소비자 Promise 완료 후 남은 표본도 해제 | 소비자 대기 데이터와 제품 해제를 분리 확인 |
| 비가상/100,000행 가상 스크롤·SPA왕복 | 각300조작 후 관측 제품 표본0 | 해당 조작의 종료 제품 표본 해제 확인. 정식 독립3회 수치 검증 대체 아님 |
| Component 검색 입력 | ReactDOM module context.`activeElement` → Virtual List 검색 input → 종료 소비자 DOM 트리 → 12개 Table DOM. 12개 Table DOM 잔존, 제품 모델/props/Map은0 | 실제 DOM 보유. 직접 소유자는 ReactDOM 공통 포커스 추적 |
| 일반 React input 대조 | SDK 미포함 상태에서도 no-blur와 이번 조건부 layout-cleanup-blur 방식에서 input/부모 보유. 이동 전 blur 조건에서는 해제 | SDK 고유 보유 결함이 아닌 React 공통 경계 재현 |
| 동일 Component의 이동 전 blur | 같은 SDK/소비자 조작 후 이탈 전 자기 input blur 시 12개 Table DOM 전부 해제 | 국소 개입의 효과 확인. SDK에 구현한 수정은 아님 |
| Row Detail | 원본 폭 정규화 조건은 독립 CSS에서220→253.734375px로 맞지 않아 설정 실패 보존. 별도 선언한10회 펼침/비동기성장/resize/닫힘과 마지막 펼친 상태 Unmount에서 observer대상0·제품 표본0 | 원본 동일-폭 수치 시나리오 PASS 아님. 별도 observer 수명 경계 해제 확인 |
| 화면 순환 | 원래11개 기능5회 순환 후 제품 표본 해제 | 남은 data는 `multiSortRows` 등 소비자 모듈 상수로 연결 |

기본 SPA snapshot의 주요 증가 영역은 생성된 실행 코드와 deoptimization metadata다(Table code shallow +456,444B / 제품 미포함군 +487,804B). 실제 신규 code 객체에서 `function.code → instruction_stream`, `deoptimization_data` 경로를 확인했다. 큰 배열은 V8 GC strong root의 `smi_string_cache`(65,544B), LayoutShift150개는 브라우저 Performance buffer 경로다. 이 값들을 원래 JS Heap 증가의 정확한 바이트 분해나 유일 원인으로 사용하지 않는다.

소비자 생존 data는 `initialFlatLeft`, `filteringRows`, `sample`, `fixedRows`, `autoRows`, `tallRows`, `multiSortRows` 등의 실제 명명된 모듈 binding 또는 완료 전 `copy` async context로 연결됐다. 내부 row 표본과 application data의 동일 snapshot alias도 확인했다. 종료된 TableState나 Table 소유 저장소가 이 데이터의 보유 주체라는 증거는 없다.

**핵심 결론:** 29건 모두를 Table 누수로 분류할 근거는 없다. 이번에 실제로 재현하고 소유자를 확인한 Component DOM 보유는 ReactDOM 공통 포커스 경계다. 단, Table을 사용한 화면에서도 실제 종료 DOM 보유가 발생하므로 무누수로 표현하지 않는다. 29개 과거 수치 FAIL의 모든 바이트 원인을 확정한 것은 아니다.

## Review Focus

- 네이티브 클릭과 프로그램적 Router 이동의 focusout 발생 차이. 프로그램적 이동을 없애서 실패를 숨기지 않는다.
- 이번 조건부 `useLayoutEffect` cleanup 방식은 해제에 실패했다. 모든 layout cleanup이 원리적으로 불가능하거나 실제 blur가 호출됐다고 확대하지 않는다.
- 다른 화면으로 이미 옮겨 간 포커스를 빼앗지 않는다. 소유 중인 실제 focused input만 대상으로 한다.
- 조건부 검색 input 제거(`searchEnabled=false`)와 전체 Table Unmount를 별도 검증한다.
- WeakRef의 수거된 대상은 성공이다. 진단용 JSHandle·objectGroup이 대상을 보유하지 않아야 한다.

## Task 1: 기존 증거 보존 및 계측 경계 정리

**Files:** 기존 `.local/release-024-{bare-spa,counter-spa,driver-ab}/run*.mjs`는 역사적 증거로 보존. 정식화 대상 `test/playwright/helpers/independent-spa.ts`와 `test/playwright/specs/independent-spa-ownership.spec.ts`는 Task3-3에서 생성하며, 이 단계는 기존 증거/계측 규칙만 고정한다.

**Interfaces:** 진단은 제품 artifact SHA·로딩 module graph·실제 loaded-script SHA·동일 문서 token·활성 양성·free 판정을 반환한다. 수치 측정은 진단과 별도 실행으로 유지한다.

- [ ] `waitForFunction(() => window.diag)` 객체 반환·미dispose의 기존 DevTools 보유 경로를 회귀로 고정한다.
- [ ] 준비 상태는 Boolean으로 반환하고 반환 handle은 dispose한다. raw CDP objectGroup도 해제한다.
- [ ] 수거된 WeakRef를 `.current !== null` 실패로 오인하지 않는다. 살아 있는 holder만 current=null을 요구한다.
- [ ] 브라우저 시작 전 HTML/JS 응답 SHA와 MIME을 검증해 잘못된 정적 root를 차단한다.
- [ ] 실제 보유한 제품 data/DOM/ref의 양성 검출→보유 해제→별도 task/GC 해제를 검사한다. 진단 프로필 실패·재시도 수를 숨기지 않는다.

이번 private 보강에는 Boolean/dispose, dead WeakRef 처리, HTTP SHA 사전 검사가 반영되어 검증됐다. 역사적 runner나 공식 계약은 수정하지 않았다.

## Task 2: Table SDK 내장 검색 input의 제거 수명 정리 우선 검증

**수정 위치:** `src/component-renderer.tsx:505`의 `CominsCellVirtualListComponent`, 특히 `:788`의 조건부 검색 input. 후보 범위는 해당 input의 ref·포커스·제거 시점 관리다. Table 전체 저장소나 다른5개 기능까지 일괄 변경하지 않는다.

**상태 구분:** 실제 종료 Table DOM 보유와 직접 경로 ReactDOM.activeElement는 확인됐다. SDK 내부에서 독립적으로 해제할 구현 수단은 아직 입증되지 않았다. 'SDK 수정 후보 위치 확인'을 'SDK 수정 방식 확정'으로 표현하지 않는다.

**Files:** 우선 Create `test/playwright/specs/virtual-list-input-retention.spec.ts`; 이후 효과가 입증된 경우에만 Modify `src/component-renderer.tsx`; Extend `test/component-renderer-api.test.tsx`의 Virtual List 회귀를 사용한다.

- [ ] 기존 독립 SPA의 프로그램적 table-free 이동을 그대로 사용해 SDK 수정 전 검색 input·종료 부모·Table DOM 보유 실패를 공식 회귀로 고정한다. Router 사전 blur와 드라이버 수동 blur는 이 SDK 회귀에 넣지 않는다.
- [ ] 일반 React input 대조군의 같은 보유 경로를 유지해 React 공통 원인과 SDK 국소 대응을 구분한다.
- [ ] 전체 Table Unmount, 검색 비활성화로 input만 제거, 행 제거·재사용을 각각 분리한다. 각 경계의 실제 focusout 전달 시점과 연결 상태를 확인한다.
- [ ] 이번 조건부 layout cleanup 방식의 실패 증거를 재사용한다. 같은 방식을 이름만 바꿔 반복하지 않고, 다른 수명 경계를 제안하려면 detach/React 이벤트 처리 시점의 근거를 먼저 제시한다.
- [ ] SDK 내 대응이 가능하면 해당 내장 input만 대상으로 최소 수정한다. 외부 focus를 빼앗거나 custom editor의 blur 저장 동작을 변경하지 않는다. React 내부 변수 직접 수정·가짜 전역 이벤트·DOM 재부착을 사용하지 않는다.
- [ ] 수정 후 같은 SDK 회귀에서 라우팅 보완 없이 종료 표본이 해제되는지 확인한다. React18/19·StrictMode·조건부 제거·사용자 callback 부작용을 검증한다.
- [ ] SDK만으로 유효한 해제 시점을 확보하지 못하면 기술적 제약과 필요한 React/consumer 경계를 명시한다. SPA 보완 결과를 SDK 해결 결과로 대체하거나 SDK를 근거 없이 수정 대상에서 삭제하지 않는다. 공개 API·의존성 변경이 필요하면 별도 설계 범위로 남긴다.

검증: 수정 전 실패와 수정 후 성공을 같은 독립 SPA·artifact 조건으로 비교한다. 영향 단위 테스트와 `npm run verify`, 관련 브라우저 회귀를 실행한다. **SDK 후보 조사·효과 입증·최소 수정·회귀를 하나의 우선 작업으로 유지하되, 미입증 방법을 확정 수정안으로 약속하지 않는다.**

## Task 3: 기존 SPA 포커스 정책 재사용 및 누락 경로 보완

### 현재 구현과 수정 범위

- `example/src/components/docs/prepareDocsSidebarNavigation.ts`에 이동 전 blur가 이미 구현되어 있다. `DocsSidebar.tsx:23`의 NavLink가 호출한다.
- 기존 보호 대상은 **Table 내장 Virtual List 검색 input과 표식이 있는 내장 필터 값 input**이다. custom editor와 일반 input의 blur 저장 계약은 보호한다.
- `DocsTopNav.tsx`의 `navigateToResult`는 직접 `navigate(item.path)`를 호출한다. 일반 사용자 조작에서는 이미 포커스가 검색 UI로 옮겨질 수 있으므로 이 경로가 현재 누수 원인이라고 단정하지 않는다. 공통 정책 적용과 회귀 확인 대상이다.
- 기존 `test/docs-sidebar-navigation.test.ts`의 수정키·취소·동일 pathname·외부 이동·custom input 보호 검증을 재사용한다.
- SDK 수정 검증은 Task2의 우선 범위다. 이 Task3은 별도 SPA 보완이며, 이것만 통과해 SDK 내부 대응이 완료됐다고 보고하지 않는다. React 내부 변경·의존성 변경·전역 blur·새 공개 API를 임의 도입하지 않는다.

### 3-1. 공통 사전 처리 추출

**Files:** Modify `example/src/components/docs/prepareDocsSidebarNavigation.ts`; Extend `test/docs-sidebar-navigation.test.ts`; Create `test/docs-route-navigation.test.ts`.

**Interface:** `prepareDocsRouteNavigation(doc: Document, destination: string): boolean`.

- true: 기존 이동을 계속해도 됨. 적격 input이 없거나 같은 pathname이면 blur 없이 true.
- false: 같은 document의 재진입 또는 blur 도중 발생한 다른 동기 전환을 감지했으므로 바깥 이동을 중복 실행하지 않음.
- 함수 자체가 navigate를 호출하지 않는다. caller의 기본 동작/차단 정책과 분리한다.

- [ ] 기존 단위 테스트를 먼저 실행해 현재 보호 동작을 확인한다. 이미 통과한 동작을 새 결함으로 취급하지 않는다.
- [ ] 공통 함수의 실패 회귀를 추가한다: 내장 입력 값 보존·blur1회, custom input/외부 포커스 유지, 같은 pathname의 query/hash 이동 유지, 동기 onBlur 재진입·다른 Router 이동 시 중복 전환 차단.
- [ ] 기존 origin/pathname/소유 input 판정과 blur만 공통 함수로 추출한다. 소유 input의 범위를 모든 HTMLElement로 넓히지 않는다. ownerDocument/defaultView를 사용하며 모듈 평가 시 document를 읽지 않는다.
- [ ] document별 실행 중 guard와 blur 전후 URL/Router history location key 비교로 false를 반환한다. `finally`에서 guard를 해제한다. 검출 조건은 단위 회귀에 고정한다.
- [ ] `prepareDocsSidebarNavigation(event)`는 기존 클릭/수정키/download/target/defaultPrevented 조건을 먼저 검사한다. 공통 함수가 false일 때만 `event.preventDefault()`로 바깥 NavLink 이동을 취소한다.

검증: `npm run test:run -- test/docs-sidebar-navigation.test.ts test/docs-route-navigation.test.ts`.

### 3-2. 직접 navigate 경로 연결

**Files:** Modify `example/src/components/docs/DocsTopNav.tsx`; Extend `test/docs-top-nav-route-cost.test.tsx` 또는 Create `test/docs-top-nav-navigation.test.tsx`.

- [ ] 실제 `navigateToResult` 경로에서 내장 Table 입력이 활성화된 상태와 일반 검색 UI 포커스 상태를 각각 재현한다.
- [ ] 다른 pathname 이동 직전, 화면을 닫는 `onSelect`/navigate보다 먼저 공통 사전 처리를 호출한다. false면 중복 navigate와 뒤늦은 검색 UI 종료를 실행하지 않는다. true면 기존 검색 결과 닫기·이동을 유지한다. 같은 경로의 결과 선택은 기존 결과 닫기 동작을 유지한다.
- [ ] 이미 취소/차단된 전환에는 사전 처리를 호출하지 않는다. 현재 BrowserRouter에 없는 비동기 blocker나 취소 후 focus 복원 기능을 이번에 새로 만들지 않는다. 향후 비동기 차단을 도입하면 승인 이후 사전 처리하도록 별도 통합한다.
- [ ] 외부로 이동한 포커스를 빼앗지 않고, blur 도중 다른 전환이 발생해도 최종 목적지를 되돌리지 않는지 확인한다.
- [ ] 기존 TopNav/DocsShell 렌더 비용 회귀를 유지한다. `DocsShell.tsx`의 pathname 기반 수명 경계는 변경하지 않는다.

검증: `npm run test:run -- test/docs-top-nav-navigation.test.tsx test/docs-top-nav-route-cost.test.tsx test/docs-shell-route-cost.test.tsx` (신규 파일을 만들지 않았다면 해당 경로 제외).

### 3-3. 실제 table-free 회귀와 독립 consumer 고정

**Files:** Extend `test/playwright/specs/virtual-list-navigation-lifecycle.spec.ts`; Create `test/playwright/specs/independent-spa-ownership.spec.ts`; Create `test/playwright/helpers/independent-spa.ts`; Create `test/playwright/fixtures/independent-spa/{app,table,control}.tsx` 및 HTML 진입점. 빌드 산출물은 `.local/`에 둔다.

**Interface:** `startIndependentSpaFixture({ artifactPath }): Promise<{ baseURL, manifest, close }>`는 현재 패키지 artifact로 production fixture를 만들고 전용 로컬 서버를 정리한다. 기존 `.local/release-024-independent-spa/`의 검증된 구성에서 필요한 부분만 옮긴다. 신규 의존성·전역 Playwright config 변경은 하지 않는다.

- [ ] 기존 다른 Table 화면 복귀 회귀는 유지한다. 추가 회귀는 실제 `/api/props` table-free 이동으로 root/행0·동일 document·종료 input/부모/Table DOM 해제를 검사한다.
- [ ] 일반 React input 대조군은 import graph·modulepreload·실제 loaded script 모두에서 SDK0을 입증한다. 두 군의 React/Router 청크 SHA를 기록한다.
- [ ] 정책 미적용의 종료 DOM 보유와 정책 적용의 해제를 별도 사례로 고정한다. 테스트 드라이버에만 몰래 blur를 넣지 않는다. 성공은 consumer에 사전 처리 정책을 연결한 조건에서 확인한다.
- [ ] 실제 강한 보유 양성→해제→별도 task/GC 음성을 검사한다. Boolean 준비 상태와 handle dispose, 수거된 WeakRef의 정상 처리를 포함한다.
- [ ] 외부 포커스·native click·프로그램적 이동·내장 필터 입력을 포함한다. React18/19를 각각 실행하고 StrictMode를 별도 확인한다. 기존 React19 결과를 React18 결과로 대체하지 않는다.
- [ ] 조건부 검색 input 제거는 라우팅과 다른 경계로 별도 기록한다. 실패하면 이번 SPA 사전 처리로 해결됐다고 보고하지 않으며, SDK 대응 필요성을 별도 판단한다.

검증 순서: 신규/변경 focused 성능 spec → 관련 Docs navigation E2E → 마지막 의미있는 변경 후 필수 전체 게이트1회. 새 원인 없이 실패를 반복 실행하지 않는다.

### 완료 조건

기존 Sidebar 동작 유지, 직접 navigate의 같은 사전 처리 적용, custom/외부 포커스 보호, 취소·재진입 회귀, 실제 table-free 해제와 계측 유효성을 확인한다. SDK 전체 무누수 또는 29개 수치 FAIL 해결로 확대하지 않는다. 현재는 계획 작성 단계이며 정식 helper 추출·통합·신규 공식 회귀는 아직 구현하지 않았다.

## Task 4: 공식 판정과 출시 검증

- [ ] 제품 수명 회귀와 전체 화면 수치 게이트를 별도 결과로 기록한다. 기존29 FAIL을 그대로 보존한다.
- [ ] 원래 프로그램적 이동을 조용히 native click이나 수동 blur로 바꿔 PASS로 만들지 않는다. 포커스 정책을 실제 consumer에 적용한 새로운 조건으로 명시한다.
- [ ] 공식 수명 계약 변경 시 focused 성능 spec을 먼저 실행한다. 마지막 의미있는 변경 후 `npm run verify`, `npm run test:e2e -- --workers=1`, `npm run test:perf -- --workers=1`을 각각 한 번 실행한다. 알려진 수치 FAIL은 보존·분류하며 새 원인 없이 재실행하지 않는다.
- [ ] SDK 변경이 실제 필요해지면 수정 전 실패→최소 수정→해당 회귀→`npm run verify` 및 영향 E2E를 실행한다. 지금 증거만으로 캐시 삭제·전체 focus 강제 해제·모듈 상수 초기화를 적용하지 않는다.

## 검증 한계와 실행 기록

원래 29 FAIL은18개 선택기능 반복+8개 기본/가상/SPA 반복+3개 보조 audit의 실행 결과이며29개 고유 누수 원인이 아니다. 독립 SPA 진단은 관측 종료 객체의 소유자를 밝히는 실행이며 전체 제품/모든 내부 clone의 무누수 증명이 아니다. 원본 Row Detail의 동일 폭 수치 조건은 이 SPA에서 재현 완료하지 않았다. SDK 수정 후 정식 독립3×300도 아직 수행한 것이 아니다.

설정 실패(정적 server root), 검사기 실패(dead WeakRef), 실패한 layout-blur 가설, 원본 폭 복원 실패를 별도 raw 결과로 보존했다. 조사·검사기 보완·개입 검증을 통틀어 여러 프로필을 실행했으며 과거 회차당2회 상한을 모두 준수했다고 보고하지 않는다. 추가 전체 수치 재실행은 하지 않았다. 새로운 실험은 이 계획에 없는 자동 반복으로 이어가지 않는다.

완료된 run의 입력 전후 일치는 raw result의 before/after로 확인했다. 중단된 run에는 after가 없으므로 전체 입력 동일성은 미확인으로 남긴다. 그 안에서 이미 기록된 개별 조건의 실제 root 경로·개입 결과는 해당 부분 증거로만 사용한다. 모든10프로필의 입력 전후 동일성을 일괄 확정하지 않는다.

## 계획 정정 기록

현재 소스를 다시 확인하여 Sidebar 사전 처리와 단위 테스트가 이미 존재함을 반영했다. 새 helper를 별도로 중복 구현하는 안을 기존 구현의 공통 핵심 추출·직접 navigate 경로 보완으로 바꿨다. 이전 정정에서 Table SDK를 완전히 제외했던 판단은 철회한다. SDK 후보 위치를 우선 검증·수정 범위로 유지하고, SPA 보완은 별도 경로로 구분한다. 이번 계획 변경으로 새 브라우저 실험이나 제품 코드 변경은 수행하지 않았다.

### SDK 범위 정정

사용자 지적에 따라 SDK 내부 수정 후보를 계획에서 제거한 결정을 바로잡았다. 확정된 사실은 내장 검색 input을 포함한 실제 DOM 보유와 React 공통 보유 경로다. 수정 후보 위치는 component-renderer.tsx이며 SDK 내부 해결 방식은 미검증이다. SDK 검증을 Task2 우선 범위로 복원했고 SPA 통합 보완을 Task3으로 분리했다. 이번 정정은 계획 문서에 한정하며 SDK 코드나 테스트는 변경하지 않았다.


## 승인된 SDK API 적용 (2026-11-06)

사용자가 권고안을 승인했다. 이번 실행은 Task 2의 공개 SDK 경로를 `CominsTableRef.releaseFocus(): boolean` 추가와 소비자의 제거 전 명시 호출로 구체화한다. 이전 native focusin 차단 후보는 React select/selectCapture 및 native focusin 호환성 때문에 채택하지 않는다. Task 3의 Playground 공통 helper 추출·직접 navigate 확장은 별도 미구현으로 보존하며 이번 API 추가의 완료 범위에 포함하지 않는다.

- SDK는 root 내부의 현재 활성 HTMLElement에 native blur를 호출하고 callback 이후 원래 요소에서 포커스가 떠났는지 반환한다. 자동 Unmount cleanup·이동 API·Table 전체 포커스 또는 GC 보장은 아니다. Portal 외부는 범위 밖이다.
- 실제 production 독립 SPA에서 consumer가 Link 전환 전에 ref API를 호출한다. 테스트 드라이버에는 blur를 추가하지 않는다. 제품 미포함 일반 React input 대조의 보유는 런타임 원인 재현이며 제품 결함 판정과 구분한다.
- 수정 전 패키지에서 실제 DOM 해제 회귀 2FAIL/대조1PASS, 수정 후 React19 및18 각각3PASS를 확인했다. production StrictMode 구성은 개발 mode effect 재실행 검증과 다르다. 단위 테스트는 development StrictMode를 사용한다.
- 실제 Astra/high 독립 리뷰에서 차단 결함 없음. 이전 원인 분석은 재사용했다. 반환 true는 Table 안의 다른 input으로 callback이 포커스를 옮겨도 성립할 수 있다.
- 정식 수치는 새 패키지의 동일 SPA에서 고정 warmup10·독립3process×300·세 지표2% 및 중간 FAIL 보존으로 별도 실행한다. WeakRef·snapshot·allocation 이력은 이 실행에 넣지 않는다. 기존29FAIL과 필수 Playground 전체 gate는 대체하지 않는다.

원시 근거: `.local/release-024-release-focus/`. 전체 출시 완료는 선언하지 않는다.
