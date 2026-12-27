# 메모리 검증 실행과 판정

2026-11-07 사용자 승인 재설계안 적용. 이 문서는 모듈의 실행·보고 계약이다. 과거 FAIL은 바꾸지 않는다.

## 2026-12-17 판정 방식 보완

2026-12-13 기준의 운영 결함을 고쳤다. 기준값(DOM·리스너 0, 반복당 50B, 장시간 1%·10%)은 그대로다.

- **바이트 판정:** 10→300회와 100→300회의 끝점 비교는 한 시점의 측정이 낮거나 높으면 결과가 바뀌었다. 2026-12-15 0.2.6 측정의 배포 빌드 원시 계열 172개 중 3개가 이 이유로만 FAIL이었다. 이제 100→200회와 200→300회 두 구간이 모두 기준을 넘어야 FAIL이다. 같은 원시에서 정상 계열의 FAIL은 0개, 주입 계열 12개는 모두 FAIL(최소 144.5B/회)이었다. 200→300회 구간이 넘거나, 10→300회 평균이 넘거나, 50·100회 중 높은 값 대비 300회 증가가 10,000B를 넘는 계열은 REVIEW로 출시를 막는다. 마지막 조건은 초반에 낮게 잰 값이 이후의 증가를 가리지 않도록 이전의 100→300회 끝점 비교를 남긴 것이다. 100회 한 시점의 낮은 측정으로 바뀌지 않도록 50·100회 중 높은 값을 기준으로 삼는다.
- **2% 신호:** 판정기는 2% 초과를 출시 차단에 쓰고 있었고, 해제에는 수동 V8 코드 분류가 필요했다. 이제 `numericBudget`은 보유 판정 결과이고 2% 결과는 `investigationSignal`에 따로 기록한다.
- **주입 대조:** 기존 대조는 반복당 약 800B와 DOM·리스너를 함께 남겨 개수 판정만으로도 잡혔다. 힙만 반복당 약 80B 남기는 대조를 추가해 바이트 판정의 검출력을 직접 확인한다.
- **실행 요약:** reporter 요약은 출시 판정을 하지 않으므로 `releaseMemoryGate`를 `NOT_ASSESSED`로 기록한다.
- **장시간 시험:** 2026-12-15 0.2.6 실행을 검토한 결과, 40분 힙 1% 기준의 검출 한계는 약 186B/주기로 300회 카운터의 50B보다 약 3.7배 둔했다. 주입 대조는 DOM·리스너도 늘려 카운터에서도 잡히는 형태였다. 과거 누수 수정은 모두 300회 카운터와 2% 신호에서 발견됐고, 장시간 시험이 찾은 결함은 측정 도구의 누수 하나였다. 따라서 장시간 힙에도 구간 기울기 판정을 더하고, 실행은 `AGENTS.md`의 장시간 조건에 해당할 때로 한정한다. 60분 지연 시험은 두 실행에서 ±1.4%와 +3.79%(동시 부하)였고 10% 기준에 닿은 적이 없다.

## 2026-12-13 합격 기준 변경

`AGENTS.md`의 "메모리 검증 및 완료 기준"이 현재 기준이다. 아래 절에 남은 "2% 기준"은 조사 신호의 계산법과 과거 기록을 가리키며 합격 기준이 아니다.

**이유:** 기본 V8은 자주 실행되는 함수를 기계어로 바꾸고 그 코드와 메타데이터를 JS Heap에 넣는다. 대표 시나리오 4개의 스냅샷에서 2% 초과분의 91~100%가 이 코드였고, Table을 제거한 뒤 늘어난 일반 객체는 0.6KB 이하였다. 같은 코드가 최적화 컴파일러를 끄면 반복당 31B 이하로 평탄했다. 따라서 2% 비율은 제품의 보유를 구분하지 못한다.

| 구분 | 기준 | 실행 |
|---|---|---|
| 정식 L3 | 10회 시점 대비 DOM Nodes·리스너 증가 0(이탈 후 안정화 포함). JS Heap은 100→200회와 200→300회가 모두 반복당 50B를 넘으면 FAIL, 그 밖에 200→300회 구간, 10→300회 평균, 50·100회 중 높은 값 대비 300회 증가(10,000B) 중 하나라도 넘으면 REVIEW | `PLAYWRIGHT_PLAYGROUND_MODE=production npm run test:memory:counter -- --workers=1`. 브라우저는 기본으로 `--js-flags=--max-opt=1`을 쓴다 |
| 주입 대조 | 반복마다 작은 객체·리스너·DOM 노드를 남긴 실행(시나리오당 1회)과 힙만 약 80B 남긴 실행(시나리오당 독립 3회)이 모두 위 기준에서 FAIL | `PLAYWRIGHT_PLAYGROUND_MODE=production npm run test:memory:instrumentation -- --workers=1` |
| 조사 신호 | 최초 동일 상태 대비 세 지표 2% 초과 여부. `numericStatus`, `growth`, 판정기의 `investigationSignal`에 기록하며 출시를 막지 않는다 | 기본 V8은 `MEMORY_AUDIT_V8=default`로 실행한다. 이 실행의 바이트 판정은 `NOT_RUN`이다 |
| 퇴역 객체 | 종료·교체 뒤 남은 객체 0 | L1 명령 |
| 장시간(조건부) | 최적화 컴파일러를 끈 40분 이상 복합 사용의 힙(구간 기울기 50B/주기, 첫·마지막 10분 중앙값 1%), 기본 V8 60분 이상 사용의 지연 p95 10% | `AGENTS.md`의 장시간 조건에 해당할 때만 실행한다. `npm run test:memory:long` |

- 종합 판정기는 2% 초과 FAIL을 지우지 않고 `investigationSignal`에 보존한다. 출시 차단은 보유 판정(`numericBudget`)과 주입 대조가 맡는다. DOM·리스너 증가는 보유 판정의 증가 0 기준에서 차단된다. 2026-12-13~16의 `heapAttribution` 입력은 이전 결과와의 호환을 위해 받기만 하고 판정에 쓰지 않는다.
- legacy 검사는 한 번 방문하므로 최초 사용 비용과 누적을 구분하지 못한다. DOM·리스너 2% 초과는 실패로 유지하고 힙 초과는 `numericBudgets`에 FAIL로 기록한다. 기록된 힙 초과는 배포 빌드에서 같은 동작을 반복해 계속 느는지 확인한다.
- 바이트 기준은 배포 빌드에서만 판정한다. 개발 빌드에서는 가상 스크롤이 반복당 약 5KB씩 늘었으나 같은 소스의 배포 빌드는 30B 이하였다. 개발 빌드 증가의 소유자는 추적하지 않았다. 개발 빌드 실행은 DOM·리스너 개수만 판정하고 바이트는 `NOT_RUN`으로 남긴다.
- 카운터 명령의 통과만으로는 주입 대조가 확인되지 않는다. 종합 판정에는 대조 결과를 함께 연결한다.
- 0.2.4 이전 기준의 0.2.4 정식 실행은 기본 V8에서 30회 중 30회 FAIL이다. 이 기록을 PASS로 바꾸지 않는다.

## 실제 Playground 개발·배포 빌드 분리

2026-11-08 승인된 후속 검증은 실제 Playground에 개발/배포 실행을 각각 적용한다. 기본값은 development다. `PLAYWRIGHT_PLAYGROUND_MODE=production npm run test:memory:counter -- --workers=1`은 같은 workload·warmup10·독립3×300·합격 기준을 배포 빌드에 별도로 적용한다. 개발 모드의 과거 FAIL을 배포 결과로 소급 해제하지 않는다. production counter 선택은 production의 모든 legacy/L1 검사나 전체 출시 gate의 대체가 아니다.

- 전용 `scripts/serve-memory-playground.mjs`가 두 모드를 제공한다. 배포 모드는 실제 build 후 HTML·JS·CSS·public 자산 전체 출력 inventory/digest를 입력·React 모듈 목록과 함께 고정하고, baseline 전부터 출력의 변경·추가·삭제를 차단한다. 실행 중 현재 출력과 동일한지도 다시 확인한다.
- 개발 모드 수치 실행은 전용 서버의 현재 입력·origin·살아 있는 PID 증거를 확인한다. 실제 HTTP inventory에 Vite 개발 진입점과 React optimized entry가 있어야 하며, 해당 HTTP 바이트를 같은 서버에서 재조회해 비교한다. raw optimized disk entry와 Vite가 변환한 HTTP 바이트를 같은 것으로 가정하지 않는다.
- 개발 서버 재사용은 기존과 같이 `PLAYWRIGHT_REUSE_EXISTING_SERVER=1`일 때만 허용한다. 수치 실행에서 재사용할 서버는 `node scripts/serve-memory-playground.mjs --mode development --port 4002`로 시작하고 소스가 고정되어 있어야 한다. 일반 E2E의 명시적 재사용 옵션은 유지한다. 배포 수치 실행은 기존 서버를 재사용하지 않는다.
- 실제 스크립트 URL·해시는 Node runner에서 기준 측정 전에 수집한다. 본 측정에서는 새 URL 유입을 검사하되 같은 URL의 재응답 바이트·상태 전부를 연속 입증하는 것은 아니다. 새 브라우저 객체 이력·WeakRef·snapshot을 정식 수치 실행에 추가하지 않는다.
- mode·입력·번들 증거 불일치는 실행 무효/미검증이다. 수치 FAIL과 분리하며 허위 PASS를 만들지 않는다.

## 독립된 세 층

| 층 | 목적 | 명령 | 판정 범위 |
|---|---|---|---|
| L1 제품 수명 | 최소 실제 production SPA와 SDK 없는 React 대조군, 별도 보유 진단 | `npm run test:memory:lifetime -- --workers=1` | 기존 표본·회귀 실행만. 전체 내부 객체/저장소 무누수를 뜻하지 않음 |
| L2 활성 기능 | 선택 6개 실제 pending/drag/Portal 등 정리 책임 | `npm run test:memory:integration -- --workers=1` | 실제 상호작용·화면 정리 회귀. 연결 DOM 0을 GC 수집으로 바꾸지 않음 |
| L3 전체 화면 | Playground의 반복당 증가와 조사 신호 | `npm run test:memory:counter -- --workers=1`, `npm run test:memory:legacy -- --workers=1` | DOM·리스너 증가 0, JS Heap 반복당 50B 이하. legacy도 필수 gate 유지 |
| 계측 | 카운터 분리와 계측 유효성 회귀 | `npm run test:memory:instrumentation -- --workers=1` | 테스트 도구 회귀이며 L1/L2/L3 합격을 대체하지 않음 |

**최종 전체 명령은 기존 `npm run test:perf -- --workers=1`이다.** 기존 모든 @perf 테스트와 추가 회귀를 포함한다. 분류가 없는 기존 perf도 전체에서 제외하지 않는다. 선택 명령 결과로 출시를 승인하지 않는다. `MEMORY_AUDIT_DIAGNOSTICS=1`은 별도 진단 실행이며 카운터 태그/수치 합격을 제공하지 않는다. 진단 실행을 기본 정식 명령에 혼합하지 않는다.

장시간 조건에 해당하는 출시 후보는 `npm run test:memory:long`을 따로 실행한다. 배포 Playground에서 40분 힙, 40분 누수 주입 대조, 60분 지연을 차례로 재며 약 2시간 20분이 걸린다. 전원을 연결하고 다른 브라우저 시험이나 측정과 겹치지 않게 실행한다.

- 일반 스크롤, 100,000행 가상 스크롤, Fill과 정렬, 붙여넣기, 열 그룹 드래그, 100,000행 자동 높이, 열린 필터 팝업, 펼친 행 상세, 끝나지 않은 lazy load, 화면 이동을 5초 간격으로 반복한다. 출시에서 바꾼 다른 기능이 있으면 `memory-long-run.spec.ts`의 `actions`에 추가한다.
- 힙은 10분 구간의 중앙값과 낮은 수준(10%)으로 판정한다. 뒤 구간이나 전체 평균만 주기당 50B를 넘으면 REVIEW이며, 소유자를 밝히기 전까지 합격이 아니다. 주입 대조는 힙만 주기당 약 80B 남기고, 힙 판정이 직접 잡아야 한다.
- 지연은 페이지 안에서 입력부터 DOM 반영과 layout까지 잰 시간이다. 열 그룹 드래그·크기 조절과 비가상 스크롤은 실행하지만 지연은 재지 않는다. 조작 합계의 p95가 10% 넘게 늘거나, 조작 하나의 p95가 10%와 1ms를 모두 넘게 늘면 FAIL이다. 지연 10%와 힙 1% 비교에는 비율에 `1e-9` 허용 오차를 두며, 정확히 경계값이면 초과로 판정하지 않는다.
- 가상 스크롤은 합성 `scroll` 이벤트 없이 `scrollTop`만 바꾼다. `scrollTop` 대입 시간과 네이티브 `scroll` 시작부터 마지막 행이 스크롤 뷰포트 안에 보이고 layout이 끝날 때까지의 시간을 더한다. 대입 직후부터 네이티브 `scroll` 시작까지 React 커밋이 있거나 반영이 끝나기까지 네이티브 `scroll`이 관측되지 않으면 표본은 측정 불가다. 대기 구간의 커밋은 시각이 아니라 누적 커밋 수로 가린다.
- 자동 높이는 클릭부터 대상 행 크기 변화가 전달된 뒤의 마지막 React 커밋(layout 포함)까지 잰다. 이후 두 frame 동안 커밋이 없으면 측정을 끝낸다. 100,000행 표는 sizer 높이가 상한에 묶이므로 대상 행의 크기 변화를 관측하고, Table이 렌더하는 행 범위가 크기 변화가 전달된 시점과 달라지고 스크롤 위치와 뷰포트 높이는 그대로여야 유효하다. 가상 스크롤과 자동 높이는 측정 전에 두 frame 동안 커밋이 없기를 기다리고(3초 안에 멈추지 않으면 그 조작은 측정 불가다), 측정 중에만 React DevTools hook에 둔 관측기로 커밋 시각을 기록한다.
- 열 그룹 숨김·표시는 그룹 헤더와 `name`·`age` 헤더 및 본문 셀이 모두 사라지거나 돌아온 시점까지 잰다. 숨김에서는 `active` 헤더와 본문 셀이 남아 있어야 하고, 표시에서는 두 열의 본문 셀 수가 각각 본문 행 수와 같아야 한다. 측정 전후 Table 인스턴스와 본문 행 수는 같아야 한다.
- 지연을 재는 12개 조작은 `longRunLatencyNames`로 고정한다. 모든 모드에서 각 표본은 정확히 이 키를 가지며 모든 값이 유한한 양수여야 한다. 누락, 추가 또는 측정 불가 값이 있거나 표본이 하나도 없으면 실행은 INVALID다. 조작이 끝나지 않으면 예외 대신 측정 불가로 남기고, `result.json`의 `unmeasured`에 조작·사유별 건수를 적는다. 0 이하 값과 끝난 주기의 조작 누락·추가도 사유로 적는다. 워밍업에서 잴 수 없던 조작과 도중에 실패한 주기의 사유도 적으며, 워밍업에 측정 불가가 있으면 INVALID다.
- 시간이나 표본이 모자라거나, 전원·열 조건이 깨졌거나 확인할 수 없으면 INVALID다. 전원과 열 상태는 macOS의 `pmset`으로 읽으므로 합격 판정은 macOS에서만 나온다. `pmset` 호출이 실패하거나 `CPU_Speed_Limit`·`CPU_Scheduler_Limit` 줄을 `키 = 정수` 형식으로 읽을 수 없거나 전원 기록이 하나도 없으면 INVALID 사유로 기록한다.
- `samples.ndjson`의 `times`는 작업 전체 시간이며 판정에 쓰지 않는다. Playwright Test가 시험 하나의 모든 step을 쌓고 새 step마다 훑어서, 제품이 그대로여도 주기가 늘수록 커진다.
- 힙은 10% 분위수 외에 각 구간에서 두 번째로 작은 값(`floor`)도 비교한다. `floor` 표본끼리의 주기 차이로 구한 가운데→마지막 구간 기울기나 첫→마지막 평균 기울기가 주기당 50B를 넘거나 첫→마지막 구간 증가율이 1%를 넘으면 REVIEW다. 힙이 두 수준을 오가는 실행은 `result.json`의 구간별 최솟값(`minimums`)도 사람이 확인한다. 저점이 구간마다 한 번뿐이면 `floor`도 증가를 보지 못한다.
- `memory-long-run.ts`의 `finalizeLongRunVerdict`가 시간과 측정값 판정에 조작 키·값 검사, 전원·열 상태, 예행 여부를 합쳐 최종 판정을 정한다.
- 결과와 표본, 전원·열 상태는 `reports/artifacts/memory-long-run/`에 남는다. `MEMORY_LONG_TRIAL_MS`로 실행한 예행의 최종 판정은 `result.json`에도 항상 INVALID로 기록한다.
- 조작이나 확인이 도중에 실패해도 `result.json`에 `Run aborted` 사유로 INVALID를 남긴 뒤 시험이 실패한다. 실행 뒤 번들 파일을 읽을 수 없을 때도 사유를 남기고 실패한다.
- `Run aborted`, `unmeasured` 또는 비어 있지 않은 `failures`가 있는 INVALID는 제품 결함일 수 있다. 원인을 밝혀 기록하기 전에는 재실행 결과로 대체하지 않는다.
- 페이지 안의 측정 경계(`memory-long-run.spec.ts`)를 바꾸면 커밋하지 않는 사본에 지연을 주입해 검출되는지 확인하고 수치를 기록한다. 단위 시험은 모은 숫자의 계산만 본다.
- `MEMORY_LONG_RUN=1`이 없으면 등록되지 않으므로 일반 E2E와 `test:perf`에는 포함되지 않는다.

`memory-verdict.ts`는 사전에 고정된 필수 ID 목록과 별도 관측 결과를 집계한다. requiredNumeric/requiredCoverage를 성공한 결과에서 생성해서는 안 된다. 빈 목록, 중복, 필수 누락, 무효, 미실행, artifact 불일치, 미해결 확정 결함은 차단한다. 필수 대상의 미해결 생존은 소유자가 SDK/소비자/runtime/미확정인지와 별개로 차단하며 SDK 추측 수정을 허용하지 않는다.

N/A는 실행 전에 근거를 남긴 승인 목록에서 필수 제외로 선언하고 관측 목록에 NOT_APPLICABLE로 기록한다. 실행 후 required 목록을 줄이거나 필수 결과 자체를 N/A로 바꿔 통과시키지 않는다. 일반 보조 RSS/native/observer 미수집은 기록만 하며 자동 필수로 승격하지 않는다.

과거 CONFIRMED_DEFECT는 현재 artifact의 수정 포함과 유효한 회귀 근거가 연결된 VERIFIED_FIXED만 해결로 취급한다. 표본 RELEASED_IN_SCOPE와 원시값 저장소 결함은 공존할 수 있다. 의도적으로 강하게 보유한 calibration-held 표본의 생존은 성공 조건이지만, 실제 retired 표본의 retained 기대값은 허용하지 않는다. 진단 전 강한 보유 검출→해제→별도 task/GC/안정화 교정은 여전히 필수다. 기존 테스트의 mounted 생존 확인만으로 이 교정을 모두 증명했다고 처리하지 않는다.

## Coverage 목록과 현재 증거 한계

`column-native-bookkeeping.spec.ts`는 development 실제 SPA의 헤더 등록 저장소를 검사하는 L2 보조 회귀다. 같은 App의 강한 보유/해제 교정 후 모듈만 초기화한 빈 소유자 상태, warmup10 후 해제 상태, 300회 후 해제 상태의 지정 WeakSet backing 크기를 비교한다. snapshot은 별도 브라우저 실행에서만 수집한다. 이 검사는 전역 2% 수치, 독립3회 검증, 모든 저장소나 DOM의 해제 판정을 대체하지 않는다. production 실행에는 지정 개발 소스 바인딩이 없으므로 이 진단의 실행 조건 오류로 보고하며 수치 PASS로 처리하지 않는다.

아래 표는 기존 승인 시나리오와 책임을 정리한 목록이다. 모든 항목에 새 진단/필수 반복 수를 부과하는 승인이 아니다. 실행 전에 대상·필수 여부·source·기대 수명·N/A 근거·관측 방법을 고정한다. 기존 증거가 없는 대상은 NOT_ASSESSED다. 특히 내부 원시값 캐시와 모든 timer/observer가 검사됐다고 확대하지 않는다.

| 시나리오 | 소유 대상·정리 책임 | 기존 직접 확인/증거 재사용 한계 |
|---|---|---|
| plain-scroll | SDK viewport/측정 refs·행 메타데이터의 수명/용량; 소비자 data | 기존 비가상 3×300 수치. 객체/저장소 전수 해제는 미검증 |
| virtual-scroll | SDK 가상 구간 측정·재방문 캐시; 소비자 100k data | 같은/새/재방문 3×300 수치. 소비자 정적 data는 퇴거 제품 표본이 아님 |
| route-unmount | SDK root/행/핸들·측정 자원; Router/React 소비자 수명 | 실제 table-free 3×300 수치. 독립 SPA releaseFocus 회귀는 특정 포커스 경로만 확인 |
| cross-table-drag-gesture-unmount | SDK drag 리스너·마커·전송 대상 refs; 소비자 transfer callback | held pointer 실제 SPA exit/물리 해제, flat/group 변형. 전역 리스너 root와 저장소 누적 전체는 미검증 |
| loading-pending-unmount | SDK lazy/viewport 요청 refs·중단 정책; 소비자 pending Promise와 callback | initial/refetch/lazy의 실제 pending·늦은 완료, 별도 ownership resolve/reject 회귀. 취소 불가능 소비자 Promise 자체 제거를 강제하지 않음 |
| portal-menu-tooltip-teardown-case8 | SDK Portal/tooltip anchor·document 리스너·callback refs | 실제 열린 UI 종료; visible-tooltip 표본 회귀. 모든 menu 경로/내부 원시 캐시는 미검증 |
| column-groups-open-ui-unmount | SDK 그룹 UI·메뉴 refs/리스너; 소비자 column config | 열린 UI SPA 종료 회귀. 모든 그룹 metadata/Portal 표본 해제는 미검증. mounted 측정이 약 8,840B 낮게 나오는 이중 상태는 표 요소 인라인 스타일 래퍼의 V8 회수 여부로 귀속했다(2026-12-23, `docs/plans/0.2.7-candidates.md` Q1). 판정 기준은 바꾸지 않으며 REVIEW가 나오면 그 실행에서 같은 귀속을 재확인한다. |
| selection-clipboard-gesture-unmount | SDK selection drag·pending clipboard가 보유한 data/ref; 소비자 clipboard Promise | 현재 workload는 범위·비연속 선택 제스처와 종료를 관측한다. 복사·붙여넣기 동작과 pending-copy ownership resolve/reject는 별도 증거로 기록한다. |
| column-filtering-open-ui-unmount-case2 | SDK filter popup/선택/포커스 refs·document 리스너; 소비자 filter state | 실제 열린 UI 종료와 focused-filter dismissal 표본 회귀. 전체 map/cache 수명은 미검증 |

기존 근거: `test/playwright/helpers/memory-unmount-workloads.ts`, `memory-loading-workload.ts`와 각 ownership/lifetime spec. 이 테스트의 통과만으로 위 미검증 항목을 VERIFIED로 승격하지 않는다. 소스/번들/런타임/조건이 같은 범위에서만 기존 증거를 재사용한다.

mounted 측정이 한 시점만 일정량 낮고 다음 시점에 돌아오면, 낮은/높은 상태 스냅샷에서 같은 개수의 native 객체 크기 차이(JS 래퍼 유무)를 먼저 확인한다. 래퍼는 native 노드에 합쳐 표시되므로 객체 수 비교만으로는 보이지 않는다. 보조 진단으로 `--js-flags=--no-reclaim-unmodified-wrappers` 대조를 쓸 수 있으나 판정 실행에 섞지 않는다.

## 컬럼 그룹 레이아웃 동작의 L3 추가 coverage

`column-groups-layout-operations-unmount`는 같은 실제 컬럼 그룹 페이지의 두 테이블·각30행에서 그룹 숨김/복원, 부모 리사이즈, 부모 이동, 초기 폭·순서 복원을 확인한 후 실제 SPA로 이탈한다. 팝업 열기만 수행하는 기존 `column-groups-open-ui-unmount`를 보존하고 별도 L3 counter로 추가한다. warmup10·독립3×300·고정 기준값·합격 기준·중간FAIL 보존은 동일하다. mounted 최초 기준과 조작 직전·초기 레이아웃 복원 직후 체크포인트를 비교하며, 기준과 복원 상태 모두 Reset 버튼 포커스를 고정한다. 기존 L1/L2 표본과 반복 수는 늘리지 않는다. snapshot/WeakRef 진단을 이 수치 실행에 혼합하지 않는다. 통과해도 객체 수명 전체 VERIFIED를 뜻하지 않는다.

공통 체크포인트의 화면 서명은 포커스 대상의 DOM 경로와 Table 바깥의 팝업·메뉴·툴팁 상태도 비교한다. 레이아웃 변경으로 생긴 상태·콜백의 회수는 별도 스냅샷에서 실제 조작 직후의 양성 표본과 Table 없는 이탈 샘플을 대응해 확인한다. 이 진단은 L3 카운터와 분리한다.

## 실행 결과 저장

- sustained `result.json`의 기존 numericStatus/growth/raw measurements를 보존하고 독립 `verdict`를 추가한다. 수치 실행은 L1/L2 NOT_ASSESSED, 진단 실행은 numeric NOT_RUN이다. 단일 프로필 verdict는 전체 독립 3회 gate가 아니다.
- 기본 Playwright reporter는 `reports/artifacts/memory-layers.json`에 층별 **실행 결과**를 저장한다. `MEMORY_LAYER_REPORT`로 경로를 지정한다. 첨부된 numeric FAIL은 보존한다. 실행 요약은 출시 판정을 하지 않으므로 `releaseMemoryGate`와 수명 모두 NOT_ASSESSED다. 수치 PASS 첨부가 있어도 선택 실행만으로 전체 numeric PASS를 만들지 않는다. legacy 원시 증거는 기존 파일로 확인한다.
- 테스트 제목 태그는 실행 분류다. 양성 대조·관측 성공과 제품 해제 성공을 같은 의미로 취급하지 않는다. L1 명령에는 기존 양성 대조 회귀도 포함된다.
- 새 판정기의 gate PASS를 실제 출시 근거로 사용하려면 승인된 **전체** numeric/coverage inventory, 각 실제 결과, 현재 artifact SHA, 정리 source와 회귀 근거를 제공해야 한다. 현재 누락 범위는 미검증으로 남아 있어 출시 승인이 불가능하다.

## 유지되는 조건

고정 warmup10, 독립3×300, 0/10/50/100/200/300 및 최종 Unmount 안정화, mounted/free 최초 동일 상태 기준, 중간 FAIL 보존, 반올림 없는 2% 조사 신호 계산을 유지한다. L1/L2는 기존 승인 횟수·표본만 유지하며 3×300으로 임의 확대하지 않는다.

카운터 실행에는 반복 WeakRef/cohort 이력·observer/timer wrapping·snapshot·allocation profiler를 추가하지 않는다. 원시 이력은 브라우저 밖에 저장한다. package/source/loaded bundle/runtime/browser/V8/flags/**build mode**/data/props/callback/경로/viewport/선택/GC·안정화를 고정한다. 최소 production SPA와 Vite 개발 Playground의 절대 수치를 합산하지 않는다. releaseFocus는 제거 전에 소비자가 호출하는 API이며 자동 Unmount 해제로 표현하지 않는다.

수치 FAIL을 rebaseline/워밍업 추가/평균/대조군 차감으로 해제하지 않는다. 수정 착수는 종료 객체→불필요한 강한 root→제품 source→수정 전 실패 회귀 또는 불필요한 저장소 누적→정리 책임 source→회귀의 증거가 필요하다. 원인 조사30분·가설1개·새 실험2회(무효/재시도 포함)를 유지한다. 고정 회귀 실행을 새 원인 실험의 우회 명칭으로 사용하지 않는다. 구현자와 분리된 독립 리뷰를 실제로 수행하며 새 변경/증거만 대상으로 한다.

과거 79 PASS/28 FAIL과 원시 증거는 별도 epoch로 보존하며 새 실행은 새 디렉터리에 기록한다. 원래 Goal/Excel·SSR·WebGPU 후속 목표·Main/Vue 로컬 작업·릴리스 승인 경계를 변경하지 않는다.

## 반복 스크롤 전달 경계

- plain-scroll/virtual-scroll/route-unmount의 스크롤은 실행당 하나의 CDP helper가 최초 main frame/default context에서 수행한다. 고정 함수에 유한한 [0,1] fraction만 전달하며 DOM/remote handle을 저장하지 않는다. 실제 경로 이동은 기존 anchor/React Router를 유지한다.
- 호출자는 기존 mount/visible/settle 조건으로 일반 DOM viewport 준비를 확인한다. helper는 정확히 하나의 data-testid viewport, 양수 scroll range, 원래 scrollTop 대입·bubbling event·2 RAF·양수 이동 확인을 유지한다. Locator의 attached 대기나 shadow DOM 탐색을 제공하는 범용 helper가 아니다.
- context 소멸·교체·초기화 실패·CDP 예외는 실행 실패다. 새 context로 복구하지 않으며 마지막 scroll 이후에도 완료 직전 부작용 없는 verify로 무효화를 확인한다. helper는 자신의 listener만 제거하며 session detach는 실행 finally가 담당한다.
- 해당 세 시나리오는 cold-before-tooling 전에 Runtime context 추적을 설치하고 protocol에 기록한다. 이 cold 이름은 initializeMemoryInstrumentation 전 단계이며 diagnostic resource hooks(addInitScript)와 적용 시 scroll context는 이미 활성이다. 모든 도구 설치 이전이라는 뜻이 아니다. 기능 Unmount workload에는 사용하지 않는 scroll context를 설치하지 않는다.
- 원래 warmup10·fraction 순서·300회·checkpoint·GC·mounted/free·2% 기준과 과거 FAIL은 유지한다. 전달 경계가 달라졌으므로 과거 선택 실행의 PASS를 새 계약의 정식 독립3회 검증으로 대체하지 않는다.


## 개발 모드의 동일 ID 데이터 교체 회귀

`row-data-retirement.spec.ts`는 별도 `@perf @memory-lifetime` 회귀다. 실제 SPA의 동일 문서에서 A1000행을 렌더·측정한 뒤 r0을 화면 밖으로 이동하고 같은 ID의 B/C를 별도 commit으로 교체한다. SDK의 실제 개발 debugStack·생성자 Script/HTTP·원시 snapshot 전체 노드를 검증하여 A0/C1000을 요구한다. 같은 App에서 강한 보유1/해제0 교정을 먼저 통과해야 한다.

fixture의 새 controller는 setter만 캡처하며 대상 배열/객체/WeakRef 코호트 이력을 저장하지 않는다. 기존 공용 fixture의 무관한 빈 계측 초기화는 보존한다. 이 추가 사례는 mounted 상태에서 교체된 A 코호트의 해제만 판정하며, C의 Unmount·모든 SDK 자원/원시 캐시·조건부 skeleton/summary/select/radio 경로 또는 전체 수치 합격을 대신하지 않는다. 기존 필수 ID·counter/legacy·2%·warmup10·독립3×300·중간 FAIL 보존은 그대로다.

수정 전/후 회귀를 고정할 때 development fixture의 `COMINS_RETENTION_SOURCE_ROOT`는 보존된 SDK source 디렉터리만 교체한다. 기본값은 현재 저장소이며, 실제 alias 경로·Script/HTTP 및 소스 전후 해시를 검증한다. 보존된 이전 source와 새 source의 SDK 차이, 독립 서버/cache URL 차이를 기록한다. fixture 파일이 같다는 사실을 실제 HTTP 바이트 전체 동일로 표현하지 않는다.

교정·schema·source 검증 실패는 실행 무효이며 제품 RED가 아니다. 실제 행의 prototype→constructor 소유 관계로 생성자를 검증하고, 같은 이름의 사용되지 않는 VM closure 개수로 생성자 수를 제한하지 않는다. 정상 교체 후 `completed: true`·`FAIL_A_COHORT_RETAINED`가 기록되면 유효한 보유 실패다. 이 회귀의 성공도 정식 L3 수치·기존 L1/L2 범위를 대체하지 않는다.

## 조사 종결과 예산·출시 판정의 경계

조사 상태는 작업 보고에서 `OPEN`, `CLOSED_IN_SCOPE`, `INVALID`로 구분한다. 이 상태는 SDK API나 기존 실행 reporter의 자동 승인 필드가 아니다. 기존 `lifetimeObservation`, `defectAttribution`, `numericBudget`, `releaseMemoryGate`를 재사용하며 새 판정 엔진이나 필수 테스트 분류를 추가하지 않는다.

- **조사 종결:** 사전 고정한 범위의 필수 대상·기대 수명·질문·증거 적격성·미해결 결함을 대조하고 구현자와 분리된 독립 리뷰가 그 범위의 종결을 실제로 검토한다. 리뷰를 수행하지 못했거나 유효한 필수 증거가 부족하거나 필수 질문·결함이 남으면 `OPEN`, 입력 자체가 무효이면 `INVALID`다. `CLOSED_IN_SCOPE`는 전체 SDK 무누수나 출시 합격이 아니다.
- **제품 수명·기능:** L1/L2의 기존 승인 표본과 정리 책임을 판단한다. 수치 PASS로 미해결 필수 생존을 지우지 않는다. 양성 대조의 의도적 보유를 retired 표본의 회수 성공으로 바꾸지 않는다.
- **수치 예산:** L3 전체 반복당 보유 기준을 적용하고 2% 초과를 조사 신호로 함께 기록한다. 이 FAIL만으로 제품 누수를 확정하거나 조사 상태를 결정하지 않는다. 반대로 조사 종결·선택 표본 회수로 수치 FAIL을 해제하지 않는다.
- **실제 사용 관측:** 자연 GC의 피크·회수 후 바닥값·GC 부담은 조건을 명시한 별도 관찰이다. 강제 GC 결과와 합산하거나 새 합격 임계값을 임의로 만들지 않는다.
- **출시:** 기존 전체 inventory·artifact·결함 해결·정식 수치 gate를 충족해야 한다. 유효한 조사 종결과 수치 FAIL이 공존하면 출시 상태는 계속 `BLOCKED`다.

기존 자료를 재사용할 때는 원시 파일·소스/번들/런타임/collector 해시·실행 모드·대상·기대값과 절차 준수를 함께 확인한다. 사후 작성 설명, 시간 제한 위반, 제한된 객체 표본, 다른 artifact는 각각의 제약으로 남긴다. 적격성이 부족한 자료는 참고 관찰로만 사용하며 필수 검증 PASS로 승격하지 않는다. 보고용 증거 연결표를 과거 실행 전에 승인된 manifest나 전체 출시 inventory로 표현하지 않는다.

Code/VM·캐시 유형 분류와 대조군 증가는 객체 위치와 비교 범위를 설명할 뿐, 전체 정상성·유한 상한·SDK 무관성·독점 보유량을 입증하지 않는다. 필수 질문을 사후 제거하거나 미검증 보조 자원을 새 필수 조건으로 늘려 종결을 만들거나 지연하지 않는다. 다음 판정을 바꿀 새 구체적 질문이 없으면 같은 측정·전수 감사를 반복하지 않는다.

종합 보고는 조사 상태, 수명/귀속 관측, 수치 예산, 실제 사용 관찰, 출시 상태, artifact·근거·제약·최종 검토를 각각 기록한다. 예를 들어 `CLOSED_IN_SCOPE`와 `numericBudget: FAIL`, `releaseMemoryGate: BLOCKED`는 함께 성립할 수 있다. 실행 요약의 `NOT_ASSESSED`를 이 예시만으로 승인된 전체 coverage로 승격하지 않는다.

기존 Goal의 완료 조건과 실제 상태는 해당 Goal에서 별도로 유지한다. 이 운영 경계의 정리나 후속 Goal 제안 문서 작성만으로 기존 Goal을 완료·재개·변경하지 않는다. 고정 warmup10·독립3×300·체크포인트·최초 동일 상태 기준·중간 FAIL 보존은 그대로다.

## 압축기의 함수 합치기와 closure 수명

effect, ref, 이벤트 closure를 렌더 함수 밖의 팩토리에서 만드는 이유는 이전 렌더의 `data`를 붙잡지 않게 하기 위해서다. 그런데 압축기는 한 번만 호출되는 함수를 호출 위치로 합칠 수 있다. 그러면 closure가 렌더 컨텍스트를 공유해, 교체하거나 언마운트한 뒤에도 처음 마운트한 데이터가 남는다. 이 문제는 소비자 앱의 번들뿐 아니라 이 패키지의 자체 빌드에서도 생긴다.

2026-12-19에 606f8a4 소스로 만든 앱 번들에서 Rolldown 1.5.1(Vite 8.4.4 기본 압축), Terser(Next.js 포함본, `passes: 2`), SWC 1.15.33(`passes: 2`)이 모두 이전 데이터를 남겼다. esbuild 0.28.2에서는 남지 않았다.

- 수명을 나누는 팩토리와 hook은 파일 끝의 `CominsLifetime = Object.freeze({ ... })`를 거쳐 호출한다. 직접 호출로 되돌리지 않는다.
- 이런 함수를 새로 추가하면 `CominsLifetime`에도 등록한다. 소비자 컴포넌트에서 직접 호출하는 공개 hook과 팩토리도 포함한다.
- `react-closure-inline-retention.spec.ts`(`@memory-lifetime`)는 두 가지를 확인한다.
  - 한 번만 직접 호출되는 함수 선언을 모두 펼친 앱 번들에서 데이터가 해제되는지
  - 저장소 설정으로 빌드한 패키지 산출물을 넣은 앱에서 데이터가 해제되는지
- `test/closure-lifetime-boundary.test.ts`(`npm run verify`)는 등록된 함수를 직접 호출하거나 값으로 넘긴 코드를 찾는다. 등록하지 않은 새 함수는 찾지 못하므로 리뷰에서 확인한다.
- 이 방법은 위 압축기들이 `Object.freeze` 호출 결과의 메서드를 펼치지 않는다는 관측에 기댄다. 압축기나 번들러 버전을 올리면 이 spec을 다시 실행한다.
- 압축과 무관하게, 여러 렌더에 걸쳐 유지되는 observer, 전역 리스너, 대기 중인 비동기 콜백을 컴포넌트 안에서 만들면 만든 시점의 데이터가 남는다. 펼친 행 상세의 `ResizeObserver`, 필터 팝업의 리스너, 응답을 기다리는 lazy load의 완료 콜백이 그랬다. 이런 closure는 모듈 함수에서 만들고 최신 값은 ref로 읽는다. 셀 범위 드래그, 행·행 그룹 드래그, 열·열 그룹 이동과 크기 조절의 리스너와 타이머, 자동 스크롤 프레임은 모듈 팩토리에서 만들고, 최신 동작은 표 루트의 첫 자식이 커밋마다 게시하는 `gestureOwnerRef`로 읽는다. 행 드래그가 콜백에 넘길 행은 커밋마다 현재 행으로 바꾼다.
- JSX의 `ref`에 넘기는 콜백도 모듈 함수에서 만든다. React는 언마운트한 뒤에도 마지막 이벤트 대상의 Fiber와 그 `ref`를 다음 이벤트까지 유지한다. 필터 버튼과 자동 높이 행의 `ref`가 그렇게 행 전체를 잡았다. 시험할 때는 안쪽 아이콘이나 셀이 아니라 그 요소 자체가 이벤트 대상이어야 한다.
- 시험은 basic, paths, ref-removed(handle을 보유한 채 `ref`를 제거한 뒤 교체), tree, public과 features(사용자 렌더러, 펼친 행 상세, 행 드래그, 표 간 전송 연결), features-drag·auto-scroll-drag·grouped-drag·row-group-drag(행 드래그, 포인터를 멈춘 채 자동 스크롤하는 행 드래그, 그룹 표의 행 드래그, 행 그룹 드래그 중 교체와 언마운트), tree-drag(드래그 중 교체와 언마운트), group-table·group-table-edited(드래그 없이 그룹 표의 데이터·그룹 동시 교체, 화면에서 고친 행이 있는 교체), filter(열린 값 필터 팝업), lazy-pending(끝나지 않은 lazy load), column-move(컬럼 이동 뒤 교체), range-drag·column-move-drag·column-move-touch-wait·column-move-escape·group-move-drag·column-resize-drag·group-resize-drag(셀 범위 드래그, 열 이동, 터치 길게 누르기 대기, Escape로 취소한 열 이동, 열 그룹 이동, 열·열 그룹 크기 조절 중 교체와 언마운트) 시나리오만 다룬다. tree-drag를 뺀 드래그 시나리오는 포인터를 놓기 전에도 교체 전 데이터가 회수되는지 확인하고, 그룹 표에서는 교체 전 그룹도 확인한다. 트리 드래그는 입력이 바뀌면 취소되므로 tree-drag는 놓은 다음의 해제만 확인한다. 표 간 드래그에서 포인터가 대상 표 위에 있는 동안의 대상 표 데이터 회수는 이 시험에 없다. 모든 압축기와 설정에서의 무누수를 뜻하지 않는다.
