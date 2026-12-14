# 메모리 검증 계약 분리 구현 계획

기준 설계: ../specs/2026-11-07-memory-contract-redesign-design.md
사용자 승인: 2026-11-07 `진행`. 현재 Main에서 기존 dirty 파일을 보존하고 직접 구현한다. 원격/릴리스/목표/2% 변경은 제외한다.

## Task 1: 독립 판정기
- 생성: test/playwright/helpers/memory-verdict.ts, test/memory-verdict.test.ts.
- 인터페이스: evaluateMemoryVerdict(input: MemoryVerdictInput), assessNumericBudget(points, mode).
- 승인된 필수 ID 목록과 실제 evidence 결과를 별도 전달한다. 목록·결과 누락, 중복, 부적합 N/A, calibration 실패, artifact 불일치는 차단한다.
- L1 관측/귀속/해결, L2 coverage 결과, L3 수치를 독립 보존한다. 과거 VERIFIED_FIXED는 현재 artifact+회귀 근거로 확인한다.
- 테스트 먼저 작성·실패 확인 후 구현. 수치 FAIL/INVALID/NOT_RUN, 표본 생존의 기대 단계, 저장소 결함, 해결된 과거 결함, 필수·보조 누락, 0 기준과 중간 FAIL을 검증한다.
- 실행: npm run test:run -- test/memory-verdict.test.ts test/memory-growth.test.ts.

## Task 2: 실행 분류와 보고
- Task 1 인터페이스를 sustained 결과에 연결한다. 진단은 numeric NOT_RUN, 수치 프로세스는 L1 미검증으로 저장한다. 기존 numericStatus/원시값을 유지한다.
- 기존 @perf를 유지하며 대상 spec에 @memory-counter/lifetime/integration/instrumentation/legacy 태그를 추가한다. 진단 환경에서는 counter 태그를 부여하지 않는다.
- 생성: test/playwright/reporters/memory-layers.ts. 실행 결과를 층별 기록하고, 테스트 성공을 전범위 수명 합격으로 변환하지 않는다. 선택 실행은 출시 전체 검증으로 집계하지 않는다.
- package.json에 분리 명령을 추가하고 기존 test:perf 선택을 유지한다. 새 의존성은 추가하지 않는다.
- 분류/list 및 reporter 회귀 테스트, 집중 perf 실행으로 확인한다.

## Task 3: coverage·지침·최종 검증
- 생성: docs/maintenance/memory-validation-contract.md. 기본3+선택6의 소유권/정리/관측/기존 증거 한계 목록을 기록한다. 기존 보조 진단을 필수로 승격하거나 새 반복 실험을 승인하지 않는다.
- AGENTS.md Module Guidance에 명령과 판정 해석을 추가한다.
- 새 변경에 한정한 실제 Astra/high 독립 리뷰를 수행한다. 이미 검증된 SDK/원인 리뷰는 재사용한다.
- focused perf 후 마지막 의미 있는 계약 변경에서 npm run test:perf -- --workers=1을 1회 수행한다. 알려진 수치 FAIL은 보존한다. 판정기/unit 전체 및 lint, hygiene/doc 계약을 실행한다. SDK/라우팅 변경은 없으므로 build/E2E는 재실행하지 않는다.
- reports/2026-11-07.md에 fresh/reused, pass/fail/not-assessed, 기존 Goal blocked 유지와 출시 보류를 기록한다.

## Review Focus
- 필수 목록을 빈 값/태그 제외/임의 N/A로 우회하지 않는가.
- 진단/선택 실행/오류/누락이 numeric PASS나 전체 gate PASS가 되지 않는가.
- 양성 대조 생존과 퇴거 표본 생존을 구별하는가.
- 과거 결함을 영구 차단하거나 증거 없는 수정 상태로 해제하지 않는가.
- 필수 관측 미검증을 일반 보조 진단과 구별하는가.

기록 방침: 기존 미커밋 변경이 많으므로 임의 commit 없이 .local/memory-contract-redesign에 전후 SHA와 실행 로그를 보존한다. Task 2는 Task 1의 타입을 그대로 사용하며 공유 인터페이스 충돌은 없다.
