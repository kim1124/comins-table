# 0.2.4 메모리 검증 계약 재설계 검토안

**상태:** 검토 초안·미적용. 사용자 선택 `1`은 재설계안 검토 승인이다. 현재 Goal 본문, AGENTS.md, 테스트, CI, 2% 기준과 출시 보류는 변경하지 않는다.

**권고:** 제품 수명·활성 기능·전체 화면 예산의 세 층을 각각 판정하고 보고서와 명령의 책임도 분리한다. 기존 전체 힙 예산은 그대로 FAIL로 보존한다. 수명 검증의 성공을 예산 PASS나 출시 승인으로 치환하지 않는다.

## 1. 현재 증거와 해결하지 못한 부분

- 최종 전체 perf: 107건 = 79 PASS / 28 FAIL. 장기 카운터 27회 = 2 PASS / 25 FAIL, 선택 6개 기능의 18회는 모두 수치 FAIL이다. 초과 지표는 JS Heap이며 DOM Nodes·리스너의 2% 초과는 없다.
- SDK 미포함 대조군도 snapshot 없는 독립 3회에서 약 725KB 증가했다. 직접 CDP와 설치 Chrome에서도 증가했다. 별도 진단은 실행 코드·V8 메타데이터가 주요 증가 영역임을 지지한다. SDK 소스에 연결된 생성 코드도 있어 Table의 기여가 0이라는 뜻은 아니다.
- 진단 tracker가 정식 수치 실행에 섞인 결함은 수정했다. 이는 원래 독립 SPA의 약 735KB 증가가 모두 해결됐다는 증거가 아니다.
- 종료 객체 표본 해제·object/closure 순증 0·일부 V8 캐시의 크기 설명으로 모든 내부 객체·원시값 캐시·장기 상한의 무누수를 증명하지 않는다.
- 재검토 시점에도 고정 입력 656개의 해시는 동일하다. 이전 source/원인/패치 리뷰를 재사용한다.

근거: [최종 결과](../../../.local/release-024-heap-cause/counter-only-perf/summary.json), [수치 재계산](../../../.local/release-024-heap-cause/counter-only-perf/counter-audit.json), [원인 비교](../../../.local/release-024-heap-cause/comparison.json), [하네스 수정](../../../.local/release-024-heap-cause/resource-mode-correction.json), [최종 Astra 리뷰](../../../.local/release-024-heap-cause/astra-gate-final-review.json).

## 2. 검토한 접근

| 접근 | 효과 | 한계·권고 |
|---|---|---|
| 기존 수치 PASS/FAIL 한 개로 모든 질문에 답함 | 단순한 예산 차단 | 수치 FAIL이 제품 누수 확정처럼 읽히며 같은 조사를 반복하게 됨. 비권고 |
| 세 층의 판정·증거·명령을 분리하고 기존 예산 차단 유지 | 누수 결함과 공유 실행 코드 비용을 구분하면서 과거 FAIL 보존 | **권고**. 보고·재개 조건을 고치지만 현재 2% 미달과 출시 차단을 해결하지는 않음 |
| JS Heap 허용률 인상·추가 워밍업·차감·JIT 비활성화로 통과 | 수치를 낮출 가능성 | 현재 자료만으로 새 허용률의 근거 부족. 기존 계약 변경이며 이번 안에서 채택하지 않음 |

현재 AGENTS.md도 수치와 보유 귀속을 구분한다. 이번 안의 실제 추가분은 독립 결과 스키마, 필수 coverage 목록, 테스트 분류, 재개·완료 상태의 집계 규칙이다.

## 3. 세 층의 제안 판정

| 층 | 실행·목적 | 직접 판정과 수치 |
|---|---|---|
| L1 제품 수명 | 현재 packed SDK의 최소 실제 SPA + SDK 런타임을 로드하지 않는 React 대조군, 별도 보유 진단 | 사전 지정한 종료 SDK 표본·소유 자원의 **불필요한 잔류 0**. 생존 또는 저장소 누적은 강한 root/책임 source로 귀속. 관측 범위만 판정 |
| L2 활성 기능 통합 | 선택 6개 기능의 실제 pending 요청·늦은 완료·drag·Portal·listener/timer/observer·소비자 callback 계약 | 시나리오별로 선언한 정리 책임 위반 0. 문서상 소비자 소유 작업이나 취소 불가능한 작업에 일률적인 취소를 강요하지 않음 |
| L3 전체 화면 예산 | 기존 Playground 및 필수 스크롤·실제 table-free SPA 왕복의 깨끗한 카운터 프로세스 | JS Heap·DOM Nodes·이벤트 리스너 **각각 2% 이하**. 기존 계산·warmup10·독립 3×300·체크포인트·중간 FAIL 보존을 유지 |

L1/L2에 2% 여유를 부여하지 않는다. 1개의 실제 결함도 수정 대상이다. 동시에 단순 표본 생존만으로 SDK 결함을 확정하지 않는다. 검사 도구·소비자·런타임 소유 경로일 수 있다.

### L1/L2의 coverage를 먼저 고정

각 시나리오의 실행 전에 다음 항목의 필수 여부·대상 선택 방법·소유 source·기대 수명을 명시한다. **승인된 시나리오별 필수 목록만 gate에 반영한다.** 기존에 보조 진단이던 항목을 필수로 승격하는 것은 별도 계약 변경 승인 대상이며, 실행자가 임의로 정하지 않는다. 일반 RSS/native/전체 observer·timer 미수집만으로 차단하지 않는 현재 규칙은 유지한다. 해당하지 않는 항목은 근거와 함께 N/A로 선언하고, 실패 후 제외하지 않는다.

- 실제 행 data/props/callback/ref handle 및 종료 인스턴스의 내부 객체.
- 종료 SDK DOM·Portal·외부 전역 리스너와 callback이 보유하는 대상.
- pending/late 요청·timer/RAF/observer의 정리 책임 및 비동기 완료 후 수명.
- 제품 소유 Map/Set/배열/저장소의 반복 누적. 문자열·숫자만 누적돼도 별도 검사한다.

표본 해제가 확인돼도 필수 저장소 검사가 없으면 그 범위는 미검증이다. V8 AllocationSite/Hole 템플릿·문서화된 소비자 정적 fixture·공유 실행 코드를 종료 SDK 인스턴스로 오인하지 않는다. 허용되는 공유 저장소는 소유권과 수명·용량 계약을 근거로 설명하며 임의 허용량을 만들지 않는다.

결함 수정 착수는 두 경로를 유지한다: (A) 종료 제품 대상 → 불필요한 강한 GC root → 제품 소유 source → 수정 전 실패 회귀, (B) 제품 소유 저장소의 불필요한 반복 누적 → 정리/용량 책임 source → 수정 전 실패 회귀.

## 4. 결과 스키마와 집계 규칙

단일 `memoryAuditStatus`를 제품 누수 판정으로 재사용하지 않는다. 다음은 제안 필드이며 아직 구현하지 않았다.

| 필드 | 값·의미 |
|---|---|
| `lifetimeObservation` | `RELEASED_IN_SCOPE` / `SURVIVOR_OBSERVED` / `NOT_ASSESSED` / `INVALID` |
| `defectAttribution` | `CONFIRMED_DEFECT` / `UNATTRIBUTED` / `NO_DEFECT_FOUND_IN_SCOPE`; owner는 SDK·소비자·runtime·하네스·혼합 가능 |
| `requiredCoverage` | 승인된 대상 목록·단계·기대값과 항목별 `VERIFIED` / `NOT_ASSESSED` / `INVALID` / 사전 선언 `NOT_APPLICABLE` |
| `checkOutcome` | 항목별 `SATISFIED` / `VIOLATED` / `UNRESOLVED`. 관측 실행 여부와 요건 충족을 구분 |
| `defectResolution` | `OPEN` / `FIXED_UNVERIFIED` / `VERIFIED_FIXED` / `NOT_APPLICABLE`. 현재 artifact의 수정 포함 여부·회귀 증거와 연결 |
| `numericBudget` | `PASS` / `FAIL` / `INVALID` / `NOT_RUN`; 3개 지표의 원시값·고정 기준·각 실패 checkpoint 보존 |
| `releaseMemoryGate` | `PASS` / `BLOCKED`; 아래의 모든 허용 조건을 만족할 때만 PASS |

출시 메모리 gate의 PASS는 다음 조건을 **모두** 요구한다.

1. 기존 legacy 예산 audit를 포함해 출시에 필수인 모든 L3 결과가 `PASS`다. `FAIL`·`INVALID`·`NOT_RUN`은 모두 BLOCKED다. 태그 이름을 바꿔 기존 필수 테스트를 제외하지 않는다.
2. 승인된 모든 필수 L1/L2 항목의 coverage가 유효하고, 기대 조건의 `checkOutcome`이 `SATISFIED`다. 퇴거 후 해제가 필수인 표본의 미해결 생존은 owner가 SDK가 아니거나 미확정이어도 차단한다. 다만 SDK에 추측 패치를 적용하지는 않는다.
3. 미해결 확정 결함이 없다. 과거 결함은 현재 artifact에 수정이 포함되고 해당 수정의 유효한 회귀 증거가 연결된 `VERIFIED_FIXED`일 때만 해결로 취급한다. Tooltip 등 수정 완료 결함의 역사적 `CONFIRMED_DEFECT` 기록 때문에 영구 차단하지 않으며, `FIXED_UNVERIFIED`는 해결로 인정하지 않는다.

양성 대조에서 의도적으로 살아 있는 대상과 실제 퇴거 표본을 구분한다. 관측 상태는 단계·대상·기대값과 함께 평가하므로 양성 검출 성공을 퇴거 실패로 처리하지 않는다. 일반 보조 진단은 미수집을 별도 기록하고, 승인된 필수 항목처럼 자동 차단하지 않는다.

수명 관측과 저장소 귀속은 독립이다. `RELEASED_IN_SCOPE`와 제품 캐시의 `CONFIRMED_DEFECT`가 동시에 가능하며 집계는 결함을 차단한다. `NO_DEFECT_FOUND_IN_SCOPE`는 범위가 붙은 관측 결론으로, 전체 무누수 PASS가 아니다.

| 입력 조합 | 필수 출력 |
|---|---|
| 표본 해제 + 전체 힙 2% 초과 | 수명 관측은 유지, numeric FAIL, 출시 BLOCKED |
| 수치 2% 이내 + 제품 저장소 누적 확정 | 결함 CONFIRMED, 출시 BLOCKED |
| 생존 표본이 있으나 owner 미확정 | UNATTRIBUTED, 해당 필수 항목 미완료; SDK 추측 수정 금지 |
| 제품 표본은 해제됐으나 필수 timer/cache 진단 없음 | 해당 범위 NOT_ASSESSED; 완전한 수명 합격으로 집계하지 않음 |
| 양성 대조 실패·필수 지표 누락·조건 불일치 | 해당 층 INVALID, 출시 BLOCKED, PASS로 대체 금지 |
| 필수 수치 NOT_RUN·INVALID | 출시 BLOCKED |
| 퇴거 해제 필수 대상 생존 + runtime/소비자 귀속 | 기대 위반 또는 미해결로 차단; SDK 결함으로 자동 전환하지 않음 |
| 과거 확정 결함 + 현재 artifact 수정·회귀 검증 완료 | 과거 결함 보존, 현재 해결 상태 VERIFIED_FIXED. 다른 필수 조건을 별도 판정 |
| SDK 없는 대조군도 증가 또는 JIT 개입에서 증가 억제 | 원인 귀속의 보조 증거. numeric 차감·JITless 정식 PASS 금지 |

기존 원래 Goal의 완료 조건은 이번 검토로 바꾸지 않는다. 위 스키마를 구현해도 현재 Goal을 완료로 처리할 수 없다. 향후 수명 결함 목표와 힙 예산 목표를 분리하려면 목표 변경 승인이 별도로 필요하고, 예산 FAIL에 따른 출시 차단은 계속 남는다.

## 5. 실행·계측 계약

- 수치 프로세스에는 반복 객체/WeakRef/cohort 이력, observer/timer wrapping, heap snapshot, allocation profiler를 넣지 않는다. 값과 이력은 브라우저 밖에 저장한다. 이미 수정한 명시적 `counter`/`diagnostic` 분리를 유지한다.
- 보유 진단은 별도 브라우저에서 한다. 강한 보유 양성 → 참조 제거 → 별도 task·GC·안정화 후 해제 교정을 먼저 검증한다. 실패·재시도도 조사 상한에 포함한다. console/ElementHandle/RemoteObject가 대상 객체를 보유하지 않게 한다.
- **L3**의 기존 독립 3회×300회와 0/10/50/100/200/300/최종 Unmount 측정을 유지한다. **L1/L2**는 기존에 승인된 횟수·표본·절차를 유지한다. 명시되지 않은 항목까지 자동으로 3×300을 새로 요구하지 않는다. 확대가 필요하면 시나리오·횟수·표본 채취·예상 비용을 별도 승인 대상으로 제시한다. 과거 1회·표본 3개 회귀를 L3 정식 검증이나 L1/L2 전체 coverage의 PASS로 승격하지 않는다.
- package/tgz·source·실제 loaded bundle·React/Router·browser/V8/flags·build mode·데이터·props/callback·viewport·선택·경로/이동 정책·GC/안정화를 고정하고 기록한다.
- 최소 production SPA와 Vite 개발 Playground는 build mode를 따로 기록한다. 둘의 절대 바이트를 직접 합치지 않는다. production Playground로 바꾸려면 별도 조건의 신규 실행으로 표시하고 과거 FAIL을 보존한다.
- 두 대조군의 React/Router 청크 SHA와 실제 loaded SDK 유무를 입증한다. 대조군도 같은 시점의 포커스 해제 정책을 적용하며 조건 차이를 기록한다.
- `releaseFocus()`는 소비자가 제거 전에 호출하는 명시 API다. 테스트 드라이버가 몰래 blur하지 않으며, 이 조건의 통과를 자동 Unmount 해제로 표현하지 않는다. production StrictMode와 개발 모드 effect 재실행 검증을 구분한다.
- 보조 자원 미수집은 NOT_ASSESSED/not collected다. DOM root/행 0은 연결된 화면 상태 증거이며 detached 객체의 수집 증명과 다르다.

## 6. 승인 후 적용 대상과 검증 범위 — 아직 실행하지 않음

1. **판정기와 회귀:** `test/playwright/helpers/memory-verdict.ts`, `test/memory-verdict.test.ts`를 추가하는 안. 4절 조합과 양성 실패·수치 0 기준·누락·캐시 누적을 회귀로 고정한다. `memory-growth.ts`의 기존 2% 계산은 유지한다.
2. **실행 분류·보고:** 기존 sustained/unmount/소유권 spec에 카운터·수명·통합·계측·legacy 구분 태그/메타데이터를 붙이고 명령별 결과를 분리한다. L1/L2 전용 명령의 성공으로 기존 `test:perf`나 출시 gate를 우회하지 않는다. `package.json` 명령 추가와 모듈 AGENTS.md 갱신은 실제 변경 승인 후 한다.
3. **coverage 표:** 선택 6개와 필수 기본 시나리오별 소유 대상·저장소·정리 책임·필수 진단·기존 증거 재사용 가능 여부를 기록한다. 기존 자료가 새 필드를 입증하지 못하면 미검증으로 둔다.
4. **검증:** 새 순수 판정 unit → affected focused perf → 마지막 의미 있는 계약 변경 후 전체 `npm run test:perf -- --workers=1` 1회. library/type/build 변경이 생기면 `npm run verify`, UI/라우팅 변경이면 영향 E2E를 추가한다. 단순 문서 검토만으로 69분짜리 게이트를 재실행하지 않는다.
5. **리뷰·기록:** 실제 Astra/high 독립 리뷰를 새 판정/coverage/최종 결과에 한정한다. 동일 source/원인 리뷰는 재사용한다. 조건·기간·실험수·원시값·과거 FAIL을 보존한다. 과거 artifact의 판정은 덮어쓰지 않는다. 새 스키마로 투영할 때 없는 필드는 미검증으로 표시하고, 기존 FAIL을 무효/미실행으로 재분류해 없애지 않는다.

정식 검증은 사전 승인된 고정 artifact·시나리오·회귀·횟수를 실행하는 단계이고, 원인 조사는 가설을 판별하기 위한 단계다. 조사 실행을 정식 검증이라고 이름만 바꿔 상한을 우회하지 않는다. 조사 회차는 30분·가설 1개·새 실험 최대 2회, 무효 실행과 재시도 포함으로 제한한다. 새 보유 결함 증거·수정 가능한 source·조건 불일치의 구체 근거 없이 같은 조사를 재개하지 않는다. 제품 수정 후에는 동일 실패 회귀와 영향 검증을 수행한다.

## 7. 승인 경계와 현재 결론

이번 검토는 설계 초안만 만든다. AGENTS.md·테스트·패키지·기존 Goal을 수정하지 않고 브라우저 실험을 실행하지 않는다. Main/Vue3/기존 로컬 작업과 Excel·SSR·WebGPU 후속 범위를 보존한다. 원격 쓰기·버전·태그·Release/publish/배포는 별도 승인이다.

**권고하는 현재 결정은 세 층 판정과 coverage/명령 분리안의 채택 검토다.** 2% 완화·수치 차감·추가 워밍업은 제안하지 않는다. 현재 자료로 다른 보편적 JS Heap 허용률을 정할 근거도 충분하지 않다. 이 설계가 승인돼도 현재 수치 FAIL이나 출시 보류가 자동으로 해제되지 않는다는 점을 함께 승인해야 한다.
