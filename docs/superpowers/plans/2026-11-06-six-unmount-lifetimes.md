# 선택 6건 Unmount 수명 검증 현황

2026-11-06 사용자 최신 목표에 따른 판정이다. 전체 힙 증가 공통 원인 조사는 이 P0를 대체하지 않는다.

- A: 확인된 누수 수정 및 회귀 검증 완료.
- B: 명시한 고정 시나리오의 관측 범위에서 해제 조건 충족·누수 미재현. 전체 제품 무누수나 수치 PASS가 아니다.
- C: 구체적인 검증 공백 또는 실행 실패로 미완료.

| 대상 | 판정 | 확인 범위 또는 남은 공백 |
|---|---|---|
| Loading pending | B | 원래 initial/refetch/lazy Fetch 취소 후, 늦은 응답 전달 전·후의 종료 표본 해제 |
| Cross-table drag | B | 3개 활성 제스처의 등록·상태·리스너 표본 해제, coordinator를 보유해도 원래 등록 표본 해제 |
| Tooltip/Portal | A | 표시된 focus/hover Tooltip의 종료 anchor 보유 결함 수정·동일 객체 해제 회귀 통과 |
| Column Groups | B | 열린 팝업 owner·Portal·위치 callback·리스너·테이블 표본 해제 |
| Selection/Clipboard | B | 실제 복사 완료 Promise 대기 중 SPA 이탈·늦은 성공/실패·native 복사/내부 붙여넣기의 관측 제품 표본 해제 |
| Column Filtering | B | 고정 case2의 열린 필터·포커스·13행 상태에서 panel·control·source·callback 표본 해제 |

## 이번 Loading 보강

제품과 공식 테스트 계약은 변경하지 않았다. 기존 실제 Playground workload의 늦은 응답 fulfill 직전에 진단 hook만 추가했다. 새 브라우저 1회, workload 1회에 initial/refetch/lazy 3개 이탈을 수행했다. 활성 양성 3점과 free 6점에서 각 표본의 존재·해제를 확인했다. 취소 후에도 route gate가 닫혀 있는 `aborted=true/done=false` 상태에서 모든 관측 종료 표본이 해제됐고, 응답 전달 뒤에도 root·행 0과 오류 0을 확인했다.

이 검증은 실제 Fetch 취소 경계다. 취소를 무시하는 임의의 외부 Promise·Viewport 소비자 hook·사용하지 않은 ref API까지 검증한 것은 아니다. 0 warmup의 좁은 객체 수명 진단이며 정식 고정 warmup10·독립3×300·2% 기준은 변경하지 않았다.

## 한계와 다음 조치

B는 관측 범위의 종료이며 임의 clone·모든 내부 객체의 부재 증명이 아니다. Cross 전체 registry Map cardinality는 직접 측정하지 않았다. Groups/Filtering/Cross의 정적 모듈 데이터 생존은 종료된 제품 표본과 구분했다. 기존 수치 75PASS/27FAIL 및 우선6건 18FAIL은 보존한다.

Astra 실제 gpt-6-astra/high가 신규 Loading 결과와 위 분류를 읽기 전용 검토했다. 현재 A1/B5/C0로 선언한 6건의 수명 관측 범위를 확인했다. 수정 후 전체 성능 게이트는 74PASS/29FAIL로 종료됐다. Astra/high 최종 검토 후 현재 세션의 선택6건 수명 검증 목표는 완료했다. 더 넓은 출시 P0 수치 조건은 FAIL로 남는다. 원인 미확정 전체 힙 비교나 회차별 재개 질문을 반복하지 않는다.

상세 근거: `.local/release-024-six-lifetimes/lifetime-status.json` 및 `runs/2026-11-06T07-25-14.082Z/`.

## Tooltip/Portal 확인된 보유 결함과 수정

표시된 focus Tooltip에서 SPA 이탈 후 실제 종료 anchor가 React concurrentQueues의 lastRenderedState를 통해 강하게 보유됐다. 이는 일반 힙 증가가 아닌 실제 종료 객체의 보유 경로다. 정확히 어떤 callback이 언제 dispatch했는지는 미확정이다. 중복 WeakRef 생존 관측4개를 고유 누수4개로 해석하지 않는다.

useCominsCellTooltip의 layout cleanup에서 mounted 상태를 먼저 해제하고 timer/ref/flag를 정리하며 늦은 상태 발행을 차단했다. 초기 자식 autoFocus는 parent layout setup보다 먼저 발생하므로 ref 초기값을 true로 유지했다. 첫 수정안의 autoFocus 회귀를 단위 테스트로 검출하고 보완했다.

원래 private 진단 FAIL → 같은 진단의 최종 수정 후 focus/hover PASS, 종료 표본0/observer disconnect/listener remove/80ms timer 취소·미실행을 확인했다. 간소 공식 테스트의 수정 전 PASS는 주 실패 근거로 사용하지 않는다. 최종 관련 단위19개, verify109파일1039개, 관련 브라우저3개가 통과했다. Astra/high 최종 리뷰가 A의 제한 범위를 확인했다.

수정 후 전체 E2E 294건과 verify 109파일·1039테스트가 통과했다. 현재 build와 198개 파일이 동일한 새 로컬 패키지를 만들었으며, React 18.3.1·19.3.0에서 공개 진입점·SSR/hydration을 확인했다. 전체 perf 103건은 74PASS/29FAIL로 종료됐으며 고정 입력 636개의 전후 SHA가 같다. 기존 4bf7 candidate는 수정 전 artifact로 보존하고 새 a1eb5e7e candidate와 구분한다. 버전은 0.2.3을 유지한다. 상세: `.local/release-024-six-lifetimes/tooltip-resolution.json` 및 `final-candidate/package-byte-proof.json`.


## Selection/Clipboard 보강 결과

원래 SelectionClipboardFeature에서 toolbar/context menu의 실제 navigator.clipboard.writeText 호출과 읽기 검증을 수행했다. 운영체제 쓰기는 이미 완료했으며 반환 API Promise의 완료만 외부 gate로 지연했다. 실제 SPA 이탈 직후 제품 DOM/Fiber/props/state/정규화 column/rowIds/map/공개 handle/복사 buffer/handler 표본은 해제됐다. 대기 중 남은 data·row alias·dispatch·ref holder는 snapshot의 PromiseReaction → 해당 Feature.copy async context로 소유를 확인했으며 holder.current는 null이었다. 늦은 성공과 실패 이후 이 표본도 모두 해제됐다. 실제 키보드 복사와 내부 붙여넣기 반영 뒤 SPA 이탈도 관측 표본 해제를 확인했다.

외부 TSV 붙여넣기·FillHandle·모든 내부 객체·정식 3×300 수치 검증으로 확대하지 않는다. 한 가설·한 profile의 세 모드이며 제품/공식 테스트 계약 변경은 없다. Astra/high의 기존 최종 리뷰를 재사용한다. 근거: `.local/release-024-six-lifetimes/runs/clipboard-spa-2026-11-06T08-18-47.120Z/`.


## 수정 후 전체 성능 게이트 결과

전체 103건은 74PASS/29FAIL, skipped0/timedOut0이다. 고정 워밍업10·독립3×300의 원시 counter 27실행 중 1PASS/26FAIL이며, 선택6건×3=18실행은 모두 수치FAIL이다. 추가 Row Expand Detail·component columns·feature lifecycle 3건도 JS Heap2% 초과였다. 29건 모두 JS Heap 수치 초과이며 DOM Nodes/리스너 초과 또는 실행 오류로 분류된 항목은 없다. 모든 중간 FAIL과 과거75PASS/27FAIL은 보존한다.

이번 검증 전후 고정636파일 SHA 및 현재 worktree 대응은 같다. 실행 시간 약69분, 종료 코드1이다. heap snapshot/진단 cohort는 해당 counter 실행에 추가하지 않았다. 29개 numeric FAIL이 제품 누수29개를 의미하지 않는다. 확인된 Tooltip 종료 anchor 결함 수정의 A와 나머지5개의 선언 범위B를 수치PASS·전체 무누수로 바꾸지 않는다. 수치FAIL의 공통 원인 조사는 이 P0의 자동 추가 조사로 시작하지 않는다.

원시 결과와 분류: `.local/release-024-six-lifetimes/final-perf/{report,summary,counter-audit,failure-classification,source-before,source-after}.json`. 출시 수치 게이트는 FAIL이다. 최종 Astra/high가 새로운 결과를 검토했으며 선택6건의 선언한 수명 검증 목표 종료와 출시 수치게이트 FAIL의 분리를 확인했다.


## 현재 세션 목표 종료 범위

선택6건의 활성 Unmount 해제 경계 검증·확인된 Tooltip 보유 결함 수정·동일조건 회귀·항목별 판정과 독립 리뷰 기록을 완료했다(A1/B5/C0). 현재 목표의 B 종료 조건을 적용한 것이며 선언한 범위 밖의 모든 내부 객체·캐시·기능의 무누수를 주장하지 않는다. 전체 0.2.4 출시 목표와 수치FAIL29건은 미완료로 남기고, 원인 미확정 전체 힙 비교는 자동 재개하지 않는다.

실제 Astra/high 최종 리뷰는 `.local/release-024-six-lifetimes/final-perf/astra-final-review.json`, 요구사항별 완료 감사는 `.local/release-024-six-lifetimes/completion-audit.json`이다. 리뷰가 지적한 실행중/미실행 기록은 terminal FAIL로 갱신했다. 후속 Excel 스타일·SSR·WebGPU·출시 검증과 별도 외부 승인 조건을 보존한다.
