# 2026-10-26 — Playground 껍데기만의 메모리 검사

> 후속 원인 분리 결과: [빈 Playground 증가 원인 분석](2026-10-26-playground-shell-cause.md). V8·계측·방문 이력 대조와 3,000회 결과를 별도 기록했습니다. 아래의 당시 원시 수치는 유지합니다.

- 일시: 2026-10-26 11:19:31 KST
- 원본: v0.2.2 local main 05d64d6f8fa657b684839daf5f3ec329edbe92c7.
- 범위 정정: 앞선 2026-10-26.md의 환경은 예제 컴포넌트·데이터·문서 본문이 남아 있어 사용자가 요청한 껍데기 검사가 아니었다. 이전 수치를 껍데기 누수 근거로 사용하지 않는다. 기존 측정값은 변경하지 않고 범위 오류를 명시했다.
- 결론: **테이블·예제·데이터·본문 코드를 아예 제외한 사이트에서도 JS heap 증가가 검출되어 엄격한 0 증가 기준 FAIL이다. 그러나 Playground 앱 객체의 지속 누수는 확인되지 않았다.** V8 코드/메타데이터 및 dev UserTiming 누적을 별도 확인했다. 상한·수렴 및 원인별 바이트 귀속은 미확인이다.

## 실제 코드 범위

독립 진단 디렉터리: ../.local/playground-shell-only-20261026/app. 원본 checkout의 제품 코드·사용자 미커밋 변경은 보존했다.

남긴 실행 코드는 DocsShell, DocsTopNav, DocsSidebar, 검색 함수, locale, 라우터, main이다. 메뉴 category/label/path/summary/title 문자열을 JSON으로 보존했다. main 본문은 자식이 없는 div 하나이며, 제목·문서 본문·예제·테이블 대체 DOM도 없다. CSS/폰트/SVG는 기존 사이트 것을 유지하고 라이브러리 CSS는 제외했다.

복사본에는 라이브러리 src, features, fixtures, data, readme, FeatureContent, DocsArticle, CodeExample, FeatureApiTable, LiveExampleSection 파일 자체가 없다. CominsTable stub도 없다. Vite allowlist 밖의 로컬 소스 로드를 차단했다. module-graph.json의 자체 runtime 소스는 10개이며 라이브러리/예제/데이터/Prism 모듈은 0개다.

모든 checkpoint에서 tables=tableRoots=rows=features=controls=article=0, bodyChildren=1, emptyContentChildren=0을 강제 확인했다. screenshot: ../.local/playground-shell-only-20261026/shell-only.png.

## 고정 조건과 수행

- 설치 추가/업데이트 없이 기존 node_modules 재사용. React/ReactDOM 19.2.7, Vite 8.3.4, Playwright 1.64.0, Chromium 156.0.8078.4, Node v24.19.0.
- dev 및 production 각각 sidebar-scroll/route × 새 browser process/profile 3회 × 300회. 총 12회, 3,600 workload cycles. warmup 10회 고정.
- sidebar-scroll: 실제 사이드바를 0 → 끝 → 0으로 스크롤. route: 실제 anchor로 Getting Started → Props를 왕복하며 양쪽 본문은 비어 있음. document token으로 SPA 이동 확인.
- 1280×720, browser en-US, UI en, UTC. 각 checkpoint GC 3회. 0/10/50/100/200/300 및 1초 안정화 시점 기록. cold와 warm baseline을 각각 보존하고 coldGrowth에도 증가를 남김. 최초 baseline 및 직전값 대비 양의 증가 모두 FAIL.
- JS heap, embedder/backing storage, DOM/documents/listeners, observer/timer/RAF, 프로세스별 RSS를 별도 기록. RSS는 JS와 native를 포함하며 다른 값과 합산/차감하지 않음.
- 주 카운터 후 별도 heap 실행: dev/production route 각 1회, 총 14 snapshots. 주 3회 반복과 합쳐 PASS 집계하지 않음. 별도 실행의 RSS와 주 실행을 비교하지 않음.

## 주 카운터 결과

단위 bytes. warm baseline → cycle-300의 증감이며 중간 증가/반등은 원시 growth에 보존한다.

| 모드 | 동작 | JS heap 증감 | embedder 증감 | 전체 browser RSS 증감 | 엄격 판정 |
| --- | --- | ---: | ---: | ---: | --- |
| production | sidebar-scroll | 80,212 | -1,328 | -3,244,032 ~ -2,801,664 | 3/3 FAIL |
| production | route | 523,572 ~ 523,608 | 19,576 | 8,814,592 ~ 8,994,816 | 3/3 FAIL |
| dev | sidebar-scroll | 80,252 ~ 80,264 | -1,712 | -3,227,648 ~ -2,965,504 | 3/3 FAIL |
| dev | route | 733,336 ~ 745,840 | 275,760 ~ 284,960 | 12,910,592 ~ 13,139,968 | 3/3 FAIL |

모든 실행에서 DOM node/document/listener, observer/timer/RAF의 동일 상태 checkpoint 증가는 검출되지 않았다. 예제/테이블 관련 DOM은 항상 0이다. Page error/금지된 소스 request도 0이다. Dev의 interval 1개는 baseline부터 일정하며 production은 0이다. 전체 console warning 감시는 하지 않았다.

## 별도 snapshot 진단

| 항목 | production baseline → 300회 | dev baseline → 300회 |
| --- | --- | --- |
| 행 데이터 형태 객체 / 테이블 상태 형태 객체 | 0 / 0 유지 | 0 / 0 유지 |
| React Fiber / Hook | 301 / 735 유지 | 301 / 735 유지 |
| Map / Set / closure | 33 / 34 / 5,849 유지 | 54 / 96 / 8,136 유지 |
| detached DOM | 0 유지 | 0 유지 |
| MediaQueryFeatureExpNode | 9 → 9 | 4 → 4 |
| PerformanceMeasure | 0 → 0 | 80 → 2,157 |
| V8 code shallow bytes 증가 | +484,128 | +698,236 |

앞선 예제/문서 포함 환경의 MediaQueryFeatureExpNode +300은 이번 빈 껍데기에서 재현되지 않았다. 이 결과를 모든 native 항목 안정으로 확대하지 않는다. Production native shallow 합계는 +51,212B, dev는 +343,447B이며 WeakArrayList 등 증가가 남는다. Native shallow, JS heap, code shallow, RSS를 서로 더하지 않는다.

Production code 증가의 주요 클래스는 InstructionStream +296,000B, TrustedByteArray +111,204B, ProtectedFixedArray +51,608B다. Dev에도 같은 종류의 코드 증가가 있고 React prepare/commit 관련 함수, DocsTopNav의 onBlur 등으로 이어지는 경로가 보인다. Production은 minified bundle 함수명/getter 및 React.Children.forEach 경로가 남으며 일부 source category는 unresolved다. Map.dependent_code → WeakArrayList도 증가한다. Retainers는 GC root 경로 증거이며 배타적인 원인별 바이트 분배가 아니다.

Dev PerformanceMeasure는 +2,077개/+282,472 native shallow bytes이며 Performance → UserTiming → PerformanceEntry vector 경로에 유지된다. Production에는 없다. 이 값은 별도 snapshot 실행의 값이며 주 카운터 dev measure +2,114~2,171개와 혼용하지 않는다.

따라서 **실행 환경의 자원 증가 FAIL**과 **Playground 자체 코드의 참조 해제 누락 확정**을 구분한다. 현재 증거에서는 같은 상태의 앱 객체 수 증가가 없고 실행 코드/런타임 메타데이터 증가가 확인됐다. 이를 장기 무누수 PASS 또는 모두 정상 JIT라고 단정하지 않는다.

## 변경·검증 및 한계

- 새 환경/runner/원시 증거: ../.local/playground-shell-only-20261026/ 아래만 생성. 공개 제품 동작은 변경하지 않았다.
- reports/2026-10-26.md에 범위 정정 추가, 본 보고서 신규 작성.
- production build PASS(100 modules). 최초 복사본에서 누락된 기존 PostCSS 설정/폰트를 보충한 뒤 통과. 최초 CSS 처리 오류는 진단 환경 구성 오류였고 제품 오류로 분류하지 않았다.
- source 및 runner hash 일치, 모듈/DOM 제외 조건, 12회 completion/14 snapshots, pageerror 및 request 조건은 final-verification.json에 기록.
- npm run verify / 기존 test:perf 전체 / 독립 typecheck: 미실행. 원본 제품 src/example 및 공식 테스트 계약을 바꾸지 않은 별도 진단이다. 기존 전체 게이트 PASS를 주장하지 않는다.
- 실제 검색 입력·locale 전환, idle-only 대조, Playwright 미사용 대조, 장시간 수렴/상한, 다른 브라우저, 완전한 native allocator ownership 및 시나리오당 3회 heap 진단은 미검증이다.
- 코드 수정으로 누수를 해결했다는 주장이 아니다. 원격 push/배포/publish는 수행하지 않았다.

환경 열기: http://127.0.0.1:4386/docs/getting-started

설명/재실행: ../.local/playground-shell-only-20261026/README.md. 원시 결과: ../.local/playground-shell-only-20261026/summary.json 및 dev/, production/. 보존 경로: 각 route-1-heap/retainers.json.
