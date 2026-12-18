<!-- comins-reference:managed-start -->
# Comins Module AGENTS.md

## Common Policy

- Before changing this repository, read the latest
  [Comins Contract](https://github.com/kim1124/comins-governance/blob/main/COMINS_CONTRACT.md)
  from Governance `main` once per run. A local copy counts only as freshly
  fetched `origin/main`. For inspection-only work, load it only when a Contract
  stage is relevant. Stop if it is unavailable. Governance is the only
  common-policy owner.
- Load the Contract's license, sensitive-data, or release policy only when its
  corresponding stage is triggered.
- Keep module API, implementation, performance, browser, and checker commands
  in `Module Guidance`; the module owns their CI implementation.
- For task models, read `.codex/agent-roles.md` only when needed.
<!-- comins-reference:managed-end -->

## Module Guidance

- This repository owns the Comins Table React library, Playground, public docs, tests, and releases; KMSF references under `reports/` are historical only.
- Preserve the application-owned `data`/callback flow, documented types, exports (`comins-table`, `/core`, `/clipboard`, `/selection`, `/styles.css`), and documented React SSR HTML/hydration boundary as public API.
- Keep implementation in `src/`, Playground in `example/`, English docs in `docs/user/`, matching Korean docs in `docs/ko/` for public behavior changes, tests in `test/`, and reports in `reports/YYYY-MM-DD.md`.
- Keep all third-party benchmark research, artifacts, and license notes under the ignored `.local/benchmarks/` tree. Public documentation may describe Comins behavior but must not contain named competitor comparisons; never bypass hygiene or add allowlist exceptions for local-only material.
- Run `npm run setup:hooks` once per clone and `npm run verify` for library, type, or build changes.
- For public documentation changes, run `npm run check:docs` to type-check Markdown examples and verify English/Korean example parity.
- For public documentation changes, run `npm run test:run -- test/user-docs.test.ts`. For Playground or UI changes, run the affected Playwright spec, and use `npm run test:e2e -- --workers=1` when shared interaction or routing can change.
- For virtualization, scrolling, or memory-counter changes, run the focused performance spec first and run `npm run test:perf -- --workers=1` once after a meaningful code or test-contract change. Treat a local `listen EPERM` bind failure as an execution-environment failure unless evidence shows otherwise.
- For releases, follow Governance, `SECURITY.md`, and `.github/workflows/publish.yml`; do not claim closure when consumer and publish artifacts differ.
- Version 0.x releases by `docs/maintenance/releasing.md`: breaking changes (removed or renamed public API, a new required member on an interface consumers implement, removed documented DOM classes, changed documented defaults) bump MINOR; fixes, performance, and optional additions bump PATCH. Follow its release steps: verify a committed release-branch SHA, hold dependency merges while a release branch is open, and expect both the GitHub `npm` environment approval and the npm staged-publish 2FA approval.
- After a feature or verification PR merges, run the Contract's post-merge documentation follow-up without a separate request: update affected `README.md`, `docs/user/`, `docs/ko/`, Playground copy in `example/`, and `CHANGELOG.md`, run `npm run test:run -- test/user-docs.test.ts`, and open a documentation PR. Merging and publishing still need maintainer approval.

### 메모리 검증 및 완료 기준

- 누수는 사용이 끝난 객체·DOM·리스너·요청이 남거나, 같은 동작을 반복할수록 저장소가 계속 커지는 것이다. 힙 총량의 비율만으로 누수를 판정하지 않는다. V8은 자주 실행되는 함수를 기계어로 바꾸며 그 코드와 메타데이터도 JS Heap에 포함된다.
- 다음을 모두 만족해야 합격이다. 하나라도 어기거나 측정하지 못하면 합격이 아니다.
  1. **퇴역 객체 0:** Unmount·교체·취소 후 강제 GC를 거치면 이전 Table root, 상태, 행, 열 정의, callback, ref, 요청 signal이 남지 않는다. React가 직전 화면을 보관하는 한 세대는 화면을 한 번 더 갱신한 뒤 판정한다.
  2. **개수 고정:** 같은 화면 상태에서 DOM Nodes, 이벤트 리스너, Comins 객체 수와 내부 저장소 항목 수가 반복 횟수에 따라 늘지 않는다.
  3. **바이트 기울기:** 배포 빌드를 최적화 컴파일러를 끄고 실행해(`--js-flags=--max-opt=1`) 같은 화면 상태끼리 비교한다. 100→200회와 200→300회 두 구간의 힙 증가가 모두 반복당 50B를 넘으면 FAIL이다. FAIL이 아니어도 200→300회 구간이 넘거나, 10→300회 평균이 반복당 50B를 넘거나, 50·100회 중 높은 값 대비 300회 증가가 10,000B(200회×50B)를 넘으면 REVIEW이며, 스냅샷으로 소유자를 밝히고 반복할수록 커지는 보유가 아님을 확인하기 전까지 합격이 아니다. 100→200회 구간만 넘고 위 조건에 모두 해당하지 않는 경우(한 번 늘고 멈춘 증가, 100회 한 시점의 낮은 측정)는 PASS다.
  4. **장시간 평탄(조건부):** 아래 장시간 조건에 해당하면, 최적화 컴파일러를 끄고 40분 이상 여러 기능을 섞어 쓴 실행에서 같은 화면 상태로 돌려 잰 힙을 판정한다. 첫·가운데·마지막 10분의 중앙값으로 나눈 두 구간이 모두 주기당 50B를 넘거나, 마지막 10분 중앙값이 첫 10분보다 1% 넘게 크면 FAIL이다. 이전 렌더 한 세대가 남아 힙이 두 수준을 오가면 낮은 수준끼리 비교하고, 높은 수준도 한 세대를 넘지 않는지 확인한다.
  5. **장시간 지연(조건부):** 아래 장시간 조건에 해당하면, 기본 V8에서 60분 이상 섞어 쓴 실행의 상호작용 지연 p95가 첫 10분보다 마지막 10분에 10% 넘게 늘지 않는다. 힙 스냅샷은 이후 지연을 늘리므로 이 실행에서 찍지 않는다.
  6. **주입 대조:** 2·3번과 같은 검사에 누수를 일부러 넣은 실행이 반드시 실패한다. 비가상 반복 스크롤, 100,000행 가상 스크롤, SPA 반복 이동 시나리오마다 객체·리스너·DOM 노드를 함께 남기는 대조 1회와, 힙만 기준의 약 1.6배(반복당 약 80B) 남기는 대조 독립 3회가 모두 FAIL이어야 한다. 장시간 시험을 실행하면 같은 조건의 주입 실행도 함께 FAIL이어야 한다. 대조가 하나라도 통과하면 검사 결과 전체가 무효다.
- 기본 V8에서 측정한 총 힙 증가율(기존 2% 지표)은 조사 신호로 계속 기록하며 출시를 막지 않는다. 2%를 넘은 시나리오의 2·3번 판정이 FAIL·REVIEW이면 기준 시점과 종료 시점의 힙 스냅샷을 V8 코드·메타데이터와 일반 객체로 나누고, 일반 객체 쪽 증가의 보유 경로를 소스까지 추적한다. V8 코드로 확인되지 않은 초과를 V8 탓으로 적지 않는다.
- 같은 화면 상태끼리 비교한다. 열 배치 변경처럼 마지막 상태가 다른 시나리오는 10회 시점의 같은 상태를 기준으로 삼고, 처음 상태로 돌아온 시점도 함께 비교한다. 기준 시점과 워밍업 횟수는 실행 전에 고정하며 실패한 뒤 바꾸지 않는다.
- 필수 시나리오는 비가상 반복 스크롤, 100,000행 가상 스크롤, Table 페이지와 Table 없는 실제 SPA 페이지 사이의 반복 이동, 변경한 기능의 시나리오다. 시나리오마다 새 브라우저 프로세스로 독립 3회, 회당 300회 이상 실행한다.
- **장시간 조건:** 다음 중 하나에 해당하는 출시 후보는 4·5번을 실행한다. 해당하지 않으면 출시 기록에 "장시간 미실행(조건 미해당)"과 마지막 장시간 시험 버전을 적는다.
  - 가상화, 스크롤, Mount·Unmount 수명, 전역 이벤트 리스너, 캐시, 타이머·관찰자(ResizeObserver 등)를 다루는 `src/` 코드가 마지막 장시간 시험 이후 바뀌었다.
  - MINOR 이상 출시다.
  - 마지막 장시간 시험 이후 PATCH 출시가 세 번째다.
- 장시간 시험은 전원 연결 상태에서 다른 성능 측정·브라우저 자동화와 겹치지 않게 실행하고 기기 열 상태를 기록한다. 이 조건이 깨진 실행은 FAIL이 아니라 미검증이며 다시 실행한다. 섞어 쓰는 기능에는 스크롤·가상 스크롤·정렬 외에 필터, 열 드래그, 그룹, 클립보드 중 바뀐 기능을 포함한다.
- 대상 소스·번들·브라우저 버전, 데이터 규모, 워밍업, GC 절차를 실행 전에 고정한다. 힙 스냅샷과 WeakRef 추적은 바이트·지연을 재는 실행과 분리한다. 실행 환경 실패는 미검증으로 적는다.
- 평균, 대조군 차감, 재시도로 실패를 지우지 않는다. 합격은 시험한 시나리오와 검출 한계 안의 결과이며 전체 무누수라고 적지 않는다.
- 이전 기준으로 기록된 FAIL은 그대로 보존하고 소급해서 PASS로 바꾸지 않는다. 기준을 바꾼 뒤에는 대상 버전을 새 기준으로 처음부터 다시 측정하며, 바꾸기 전 실행의 결과를 새 기준으로 재판정해 합격 근거로 쓰지 않는다.
- 출시 후보를 측정할 때 직전 배포 버전도 같은 기기·브라우저·명령으로 정식 L3를 독립 1회 이상 측정해 함께 기록한다. 비교 기록이며 합격 판정을 바꾸지 않는다.

### 메모리 검증 실행 분류 (0.2.4)

- [메모리 실행·coverage 계약](docs/maintenance/memory-validation-contract.md)을 따른다. 제품 수명(L1), 활성 기능(L2), 전체 화면 수치(L3)를 각각 보고한다.
- `test:memory:lifetime`, `test:memory:integration`, `test:memory:counter`, `test:memory:legacy`, `test:memory:instrumentation`은 집중 실행용이다. 기존 최종 `npm run test:perf -- --workers=1`과 모든 @perf 선택은 유지하며 선택 실행으로 대체하지 않는다.
- `memory-verdict.ts`의 사전 승인 manifest에는 필수 ID뿐 아니라 대상·층·단계·기대값을 고정한다. 결과 누락·부적합·미해결 결함을 차단하고 과거 FAIL은 증거 유효성과 독립 보존한다. 테스트 실행 PASS는 전체 제품 무누수 또는 출시 PASS가 아니다.
- 기본 reporter의 `memory-layers.json`은 실행 요약이며 출시 판정을 하지 않는다. `releaseMemoryGate`를 `NOT_ASSESSED`로 기록하고 PASS를 만들지 않는다. 출시 판정은 승인된 전체 coverage/evidence를 `evaluateMemoryVerdict`에 넣어 얻는다. warmup10, 독립3×300과 과거 FAIL 기록은 유지한다.
