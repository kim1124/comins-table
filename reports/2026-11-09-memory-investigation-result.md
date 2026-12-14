# Main 기반 0.2.4 메모리 조사 최종 결과와 수정 계획

후속 수정: 이후 사용자 승인에 따라 RowExpand 타이머 패치를 적용하고 해당 수명 결함의 수정 검증을 완료했다. 최종 전체 성능은77 PASS·30 FAIL이다. 최신 구현 상태는 [2026-11-09 작업 기록](2026-11-09.md)을 따른다. 아래는 수정 전 조사 결과로 보존한다.

기록: 2026-11-08T17:32:47.399573+00:00 (한국시간 2026-11-09)

현재20개 조건군·56개 실행의 원인군 분류, 검증 범위의 SDK 판단, Playground/진단 환경의 소유자별 수정 계획을 완료했다. 전체 목표의 과거 virtual PASS→FAIL 정확한 전환 원인은 당시 실행 자료 부재로 확정하지 못했다. 이 항목을 해결됐다고 표시하지 않으며 전체 목표 완료도 선언하지 않는다.

## 현재 판단

| 대상 | 판정 | 조치 |
| --- | --- | --- |
| 테이블 SDK 수명·활성 기능 | 검사한 종료 객체·자원의 해제와 잔류 저장소의 소유·내용을 확인했으며, 해당 범위에서 누수 미검출 | 추가 SDK 정리 패치 불필요. 전체 사용법 무누수나 SDK 메모리 기여0을 뜻하지 않음 |
| 최신56개 수치 FAIL | 모두 JS Heap 2% 초과. V8 현재 함수 Code/metadata, React 개발 정보, 화면·정적 자료·browser buffer의 대응 원인군 연결 | 원시 FAIL 유지. SDK 누수 결함 목록과 분리 |
| Playground RowExpand | 종료 후 timer callback이 분리된 Fiber·queue·update를 React 전역큐에 보유하는 결함 확정 | 실제제품패치는 미적용. layout 종료 시 timer취소·mounted guard 계획 |
| 진단 snapshot ID | 새CDP/enable/GC/counter/detach 조합의 ID연속성 문제 확인 | H26 persistent session/anchor guard 교정 유지. 정식수치오염으로 해석하지 않음 |
| private Vite cache | /node_modules/ 제외조건을 벗어나 dependency ReactDOM에 추가Refresh 변환 발생 | 격리 cacheDir를 base/node_modules/.vite로 교정. 공식설정은 미변경 |
| 과거 virtual PASS 전환 | HISTORICAL_NOT_IDENTIFIABLE | 원래실행의 actualHTTP·heap/trace/JIT 상태가 필요. 현재검증/SDK판정을 되돌리지 않음 |

## 실행별 원인군

아래 원인군 확정은 대응 상태의 관측 증가 객체·소유 경로·소스와 검증된 기전을 연결했다는 의미다. 원래 각프로필의 직접 heap이나 전체증가바이트의 배분, 정상메모리의 보편상한, 정식 수치 PASS를 뜻하지 않는다. SDK 소스에서 생성된 Code도 V8의 현재함수 캐시로 상주할 수 있으며 이를 SDK 종료데이터 누수와 구분한다.

| 모드 | 시나리오 | 연결 실행 ID | 원인군 | SDK 수정 |
| --- | --- | --- | --- | --- |
| current-development | row-expand-detail-lifecycle | current-development/row-expand-detail-lifecycle/None | V8현재함수Code/metadata와 React JSX debugStack/debugTask/stackframe 소유·생성기전. 공통JSX producer본문으로정식과범위를연결; oldprivateextraRefresh정량효과는분리. | 검증 범위 추가수정 불필요 |
| current-development | feature-lifecycle | current-development/feature-lifecycle/None | V8현재함수Code/metadata와 JSXsource-location literalboilerplate. 신규138개는고정HMR함수→feedback→AllocationSite보유, 등록Map/참조증가아님. | 검증 범위 추가수정 불필요 |
| current-development | virtual-scroll | current-development/virtual-scroll/1, current-development/virtual-scroll/2, current-development/virtual-scroll/3 | V8 Code/metadata의 실제 source/root와 tier 대조; 개발은H35 counter 연결 | 검증 범위 추가수정 불필요 |
| current-development | route-unmount | current-development/route-unmount/2, current-development/route-unmount/3, current-development/route-unmount/1 | V8 Code/metadata, 현재·alternate 렌더·문서cache와 빈weak backing 분리 | 검증 범위 추가수정 불필요 |
| current-development | loading-pending-unmount | current-development/loading-pending-unmount/2, current-development/loading-pending-unmount/3, current-development/loading-pending-unmount/1 | V8 Code/metadata, React 현재cache controller와 종료요청 자원 분리 | 검증 범위 추가수정 불필요 |
| current-development | cross-table-drag-gesture-unmount | current-development/cross-table-drag-gesture-unmount/2, current-development/cross-table-drag-gesture-unmount/3, current-development/cross-table-drag-gesture-unmount/1 | V8 Code/metadata, 종료gesture등록 해제와 빈registry backing 분리 | 검증 범위 추가수정 불필요 |
| current-development | plain-scroll | current-development/plain-scroll/1, current-development/plain-scroll/3, current-development/plain-scroll/2 | V8 Code/metadata, 현재 화면 props·고정 문서data·안정된 SDK전역 상태 | 검증 범위 추가수정 불필요 |
| current-development | portal-menu-tooltip-teardown-case8 | current-development/portal-menu-tooltip-teardown-case8/1, current-development/portal-menu-tooltip-teardown-case8/3, current-development/portal-menu-tooltip-teardown-case8/2 | V8 Code/metadata와 실제 Navigation기록; 종료Portal/tooltip 자원 분리 | 검증 범위 추가수정 불필요 |
| current-development | selection-clipboard-gesture-unmount | current-development/selection-clipboard-gesture-unmount/2, current-development/selection-clipboard-gesture-unmount/3, current-development/selection-clipboard-gesture-unmount/1 | V8 Code/metadata와 실제 Performance/Navigation buffer; 개발H29 debug보유 경로 | 검증 범위 추가수정 불필요 |
| current-development | column-filtering-open-ui-unmount-case2 | current-development/column-filtering-open-ui-unmount-case2/1, current-development/column-filtering-open-ui-unmount-case2/3, current-development/column-filtering-open-ui-unmount-case2/2 | V8 Code/metadata, 소스소유 정적sampledata와 Performance/Navigation buffer | 검증 범위 추가수정 불필요 |
| current-development | column-groups-open-ui-unmount | current-development/column-groups-open-ui-unmount/1, current-development/column-groups-open-ui-unmount/3, current-development/column-groups-open-ui-unmount/2 | V8 Code/metadata·현재cache/종료자원 분리; 개발React debug mountedpeak/H38와V8 finalfree/H39 분리 | 검증 범위 추가수정 불필요 |
| current-production | column-filtering-open-ui-unmount-case2 | current-production/column-filtering-open-ui-unmount-case2/1, current-production/column-filtering-open-ui-unmount-case2/2, current-production/column-filtering-open-ui-unmount-case2/3 | V8 Code/metadata, 소스소유 정적sampledata와 Performance/Navigation buffer | 검증 범위 추가수정 불필요 |
| current-production | column-groups-open-ui-unmount | current-production/column-groups-open-ui-unmount/1, current-production/column-groups-open-ui-unmount/2, current-production/column-groups-open-ui-unmount/3 | V8 Code/metadata·현재cache/종료자원 분리 | 검증 범위 추가수정 불필요 |
| current-production | cross-table-drag-gesture-unmount | current-production/cross-table-drag-gesture-unmount/1, current-production/cross-table-drag-gesture-unmount/2, current-production/cross-table-drag-gesture-unmount/3 | V8 Code/metadata, 종료gesture등록 해제와 빈registry backing 분리 | 검증 범위 추가수정 불필요 |
| current-production | loading-pending-unmount | current-production/loading-pending-unmount/1, current-production/loading-pending-unmount/2, current-production/loading-pending-unmount/3 | V8 Code/metadata, React 현재cache controller와 종료요청 자원 분리 | 검증 범위 추가수정 불필요 |
| current-production | plain-scroll | current-production/plain-scroll/1, current-production/plain-scroll/2, current-production/plain-scroll/3 | V8 Code/metadata, 현재 화면 props·고정 문서data·안정된 SDK전역 상태 | 검증 범위 추가수정 불필요 |
| current-production | portal-menu-tooltip-teardown-case8 | current-production/portal-menu-tooltip-teardown-case8/1, current-production/portal-menu-tooltip-teardown-case8/2, current-production/portal-menu-tooltip-teardown-case8/3 | V8 Code/metadata와 실제 Navigation기록; 종료Portal/tooltip 자원 분리 | 검증 범위 추가수정 불필요 |
| current-production | route-unmount | current-production/route-unmount/1, current-production/route-unmount/2, current-production/route-unmount/3 | V8 Code/metadata, 현재·alternate 렌더·문서cache와 빈weak backing 분리 | 검증 범위 추가수정 불필요 |
| current-production | selection-clipboard-gesture-unmount | current-production/selection-clipboard-gesture-unmount/1, current-production/selection-clipboard-gesture-unmount/2, current-production/selection-clipboard-gesture-unmount/3 | V8 Code/metadata와 실제 Performance/Navigation buffer | 검증 범위 추가수정 불필요 |
| current-production | virtual-scroll | current-production/virtual-scroll/1, current-production/virtual-scroll/2, current-production/virtual-scroll/3 | V8 Code/metadata의 실제 source/root와 tier 대조 | 검증 범위 추가수정 불필요 |

[56행 전체 제출표](../.local/memory-cause-20261108/attribution-deliverable.csv)는 데이터 규모·모든실패 checkpoint·기준값/측정값/증감률·source/root·대조/반증·최소조치/회귀계획·원시SHA를 포함한다. [512 checkpoint 연결](../.local/memory-cause-20261108/round-41/failure-state-map.json)은36개 mounted/free 상태쌍의 대표근거와 연결하며 directOriginalCheckpointHeap:false를 명시한다.

## 증거의 적용 범위

H4의 최소 실제SPA와SDK제거React대조는100,000행 조건에 한정한다. 같은데이터 생성·보관·이동을 비교했지만 renderer와 작업량 차이는 유지했다. 이 대조만으로 다른기능을 배제하지 않고 각기능의 직접수명·source/root를 함께 사용했다. 모든시나리오×모드의 새대조군을 요구하거나 최소진단1회를 정식독립3회×300회로 바꾸지 않았다.

H42의 Reactdebug 객체군은 실제 debug필드와 생성소스로 연결했고, 실제JSX producer 전체본문이 정식보관본문과 공통임을 H45에서 확인했다. H43의 위치정보모양 객체174→312개는 전부 literalboilerplate이며 fileName은Hole이다. 신규138개는 HMR경유이고 다른37개까지HMR소유로 일반화하지 않았다. HMR 등록Map/테이블/참조 자체는 같았다. 두기존 Legacy공백은 이역할연결로 해소했다.

일부private 개발진단은 정식에없는 dependency Refresh 변환을 포함했다. 관측한 객체·root는 해당실행의 사실로 보존하되 추가metadata·timing·H35/H38/H39의 수치효과를 정식환경의 정확한효과량으로 옮기지 않는다. H44의 교정된helper는 import3개와 sourcemap주석1줄만 정규화한 ReactDOM 전체본문911,942B가 정식과 일치하고 dependency15개 디스크SHA도 같다. 앱Refresh는유지했다. 동일배포번들의 production근거는 이개발차이만으로 무효화하지 않았다.

## 실제 Playground 결함과 실행 가능한 수정안

[RowExpand 원인·회귀 계획](../reports/2026-11-09-playground-unmount-retention-plan.md): `example/src/features/RowExpandFeature.tsx:228`의 지연갱신이 종료 후 실행되어 concurrentQueues[0..2]에 분리된 Fiber·queue·update를 남겼다. 대상timer만취소한 대조군에서는 보유가없었고, 원본도 다음정상Basic렌더뒤 세객체ID가 전체heap에서부재했다. 이는 추가UI렌더없이 관찰된 불필요한idle보유이며 무한누적이나전체DOM/SDK보유가아니다. 기존56개workload의 원인으로 합산하지 않는다.

최소수정은 pendingtimer 전체ID관리, layout lifecycle 종료에서 mounted=false와취소, callback의mounted검사다. cleanup setState·React내부큐변경·강제추가렌더를 해결책으로쓰지않는다. 정상지연growth·disabled상태·행데이터/API를유지한다. 빠른중복클릭·예약직후SPA이탈·종료후callback0/queue0를 회귀로고정한다. 실제패치후 private취소개입없이검증하고 row-expand.spec.ts/집중lifecycle검증을먼저수행한뒤 마지막메모리변경후 test:perf전체를한번실행한다. 이번권한은조사·계획이므로 실제제품패치는 하지않았다.

CSV다운로드는 관측한추가대기후 timer/URL등록이해제되고 다운로드가완료됐다. Blob객체전체수거를뜻하지않으며 의도된수명으로유지한다. XLSX의 worker·URL정리는소스에존재하고 남은timer취소는 source-only보강후보다. 동적누수확정으로쓰지않는다. 새로운의존성·버전·SDK API수정은필요하지않다.

## 역사적 전환과 재개 조건

[교정 비교](../reports/2026-11-09-historical-memory-comparison.md)에서 Docs3 old/current 모두freeFAIL이었다. 정상dependency조건의 기존collector on/off도둘다FAIL이다. 원래GC/route/scroll/counter본문은기록된oldGit과동일했다. 따라서검사한변경요인만으로 과거PASS전환을설명하지못했고 같은비교를반복할새근거도없다. 미시험조합이있다는이유로 전수조합을추가하지않는다.

과거PASS3개raw는 숫자와Chrome버전/디스크증거를남겼지만 actualHTTPinventory와그실행의heap/trace가없다. 당시실행모드오류·환경변동을추정원인으로확정하지않는다. 정확한역사원인조사를재개하려면 원래PASS의실제응답본문/trace/heap·retainer·allocation등실행자료 또는새로운구체적반증관측이필요하다. 현재분류·SDK판정·수정계획은이자료와별개로완료됐다.

## 검증 및 보존

원시정식측정은기록재사용이고 새정식전체게이트를실행했다고보고하지않는다. 이번추가검증은별도진단·대조·source/root오프라인분석이며 정식브라우저에 snapshot/WeakRef/cohort이력을추가하지않았다. 원시이력은Node/local파일에보존했다. JSHeap·DOM·리스너 각각2%, warmup10, 독립3×300, 최초동일상태기준과중간FAIL은그대로다. 평균·대조군차감·baseline재설정·warmup증가로PASS를만들지않았다. 정식56FAIL·과거28기록·Main/HEAD/Vue3/PR97·98 경계를보존했다. 원격쓰기·버전·태그·Release·publish·배포는없다.

개별소유판정은검사대상범위만이며 L1/L2해제관측이 L3수치합격을대체하지않는다. 현재출시수치게이트는보류상태다. RSS/native/snapshot self-size를 JSHeap증가량에합산하지않았다. 수행하지않은 production자원진단·OSclipboard·모든private객체·모든미래동작은무누수로표현하지않았다.

H45의 snapshot SHA·강한 양성/해제 대조·8개 anchor·실제 본문/코드 연결과 H46의 counter-only 실행·HTTP 동일성·수치 판정은 각각 독립검토했다. H46에는 snapshot·양성 대조·anchor 검증을 적용하지 않았다. 실제역할은global_architect/global_integrator(Astra/high설정)이며backendtelemetry는확인불가다. 동일증거의기술리뷰를불필요하게반복하지않고새범위/보정만검토했다. H22의조사시간초과와기타무효/환경실행은이력에서지우지않는다. 최근회차의조건·원시·제한은각bounded-conclusion에기록했다.

공식소스변경이없어 전체verify/E2E/perf를새로실행하지않았다. privatehelper교정은 실제HTTP본문동등성·dependency/App변환경계·cache불변·후속보유대조로검증했다.
