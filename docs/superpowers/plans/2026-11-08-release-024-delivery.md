# 0.2.4 Release Delivery Implementation Plan

> **For agentic workers:** Use superpowers:executing-plans to execute the applicable tasks in this session. Preserve evidence and existing local work.

**Goal:** Main 기반 comins-table 0.2.4의 정식 npm 공개, GitHub Release 및 공개 소비 검증을 완료한다.

**Architecture:** SDK 보유 결함과 전체 화면 수치 gate를 분리한다. 원인이 입증된 수정만 조건부 반복하고, 출시 차단을 해소한 뒤 기존 publish workflow가 생성·검증·stage한 동일 artifact를 공개한다.

**Tech Stack:** TypeScript, React 18/19, Vite, Vitest, Playwright/CDP, GitHub Actions, npm trusted publishing.

**Spec:** 현재 사용자 요청과 `docs/maintenance/memory-validation-contract.md`, AGENTS.md의 메모리 완료 기준, canonical Comins Contract v1.12 및 RELEASE_POLICY.md.

## Global Constraints

- 이번 요청은 0.2.4 버전 승격·관련 원격 작업·Release·publish·배포를 승인한다. 메모리 기준 예외나 개인정보/라이선스 예외 승인은 포함하지 않는다.
- Main과 Vue3 및 기존 dirty/untracked 작업을 보존한다. 릴리즈 관련 변경만 검토하여 반영하고 무관한 변경을 일괄 stage하지 않는다.
- JS Heap·DOM Nodes·리스너 각각 2% 이하, warmup10, 독립3×300, 최초 기준값·중간 FAIL을 유지한다. 과거 FAIL을 소급 변경하지 않는다.
- 각 조사 회차 가설1개·최대30분·신규 실험2회. 근거 없는 반복, 평균·대조군 차감·워밍업 증가·기준값 재설정으로 FAIL 해제 금지.
- P0/P1 및 최종 로컬 준비의 source/config/dependency가 같은 증거는 재사용한다. WebGPU는 기존 성능 기준 미달 미채택을 유지한다.
- 공개 산출물은 기존 workflow가 canonical owner다. 임의 로컬 재pack으로 workflow 증거를 대체하지 않는다.
- npm 2FA staged 승인은 maintainer가 수행하며 토큰·인증 우회를 만들지 않는다. 공개 registry 확인만으로 완료하지 않는다.

## Review Focus

- SDK 비귀속 판정을 전체 화면 수치 PASS 또는 모든 객체 무누수로 확대하지 않는다.
- V8/React 정상 메모리 및 weak 저장소 capacity를 실제 기여에서 제외하지 않는다.
- metadata/version 변경 전후 동일 SDK 바이트와 전체 tgz 동일성을 혼동하지 않는다.
- main 로컬 변경과 Vue3 변경을 섞거나 과거 조사 자료·원시 FAIL을 공개 패키지에 포함하지 않는다.
- stage·published·closed 상태와 실제 maintainer 2FA 승인 대기를 구별한다.

## Task 1: 출시 차단 근거 고정

**Files:** `.local/release-024-delivery-20261108/memory-release-matrix.{json,md}`

- [x] 기존 정식 28 FAIL 각각의 원시값·체크포인트·원인 근거·수정 가능성·SHA를 연결한다.
- [x] 직전 로컬 준비의 419 입력을 현재 해시와 비교한다. 419개 변경 없음.
- [x] 원격 main과 npm 최신 버전을 읽기 전용 확인한다. main 065058b, npm latest 0.2.3, 0.2.4 태그 없음.
- [x] 추가 SDK 결함은 선언 범위에서 입증되지 않았고 기존 전체 수치 FAIL은 출시 차단으로 유지한다.

## Task 2: 차단 원인별 조건부 해결

**Files:** 입증된 원인에 해당하는 `src/`, `example/`, `test/`의 최소 범위만 결정 후 변경.

- [ ] 새로운 동작 보존 개선 후보가 있으면 기존 근거와 차이를 기록하고 수정 전 회귀 실패를 확인한다.
- [ ] 최소 수정 후 동일 회귀와 영향 gate를 실행한다. 실패면 원인 분류 후 다음 조치, 통과면 반복 종료.
- [ ] SDK/메모리 계약 변경 시 focused perf 후 최종 전체 perf1회를 실행한다. 기존 FAIL은 역사로 보존하고 새 결과를 별도 기록한다.
- [ ] 안전한 수정 근거가 없고 수치 FAIL이 남으면 출시 예외 여부를 사용자에게 구체 자료로 요청한다. 예외 승인 전 수치 PASS나 출시 가능으로 처리하지 않는다.

## Task 3: 최종 후보와 원격 CI

**Files:** `package.json`, `package-lock.json`, `CHANGELOG.md`, 필요한 한영 문서·릴리즈 기록. 기존 publish workflow 유지.

- [ ] 출시 차단 해소 후 0.2.4 버전·출시 노트·잔여 위험을 반영한다.
- [ ] 변경 영향에 맞는 verify·브라우저·SSR·성능 gate를 실행하거나 조건 일치하는 성공 증거를 재사용한다.
- [ ] 보존된 기존 수정 중 릴리즈 관련 diff를 검토하고 공개 민감정보·라이선스 gate와 protected-branch 절차를 따른다.
- [ ] 승인된 관련 commit/원격 반영 및 필수 CI 결과를 기록한다. 공개 기록에 로컬 진단 원문·비공개 경로를 유출하지 않는다.

## Task 4: Stage → Published → Closed

**Files:** `.github/workflows/publish.yml`은 현행 사용. 출시 증거는 `reports/YYYY-MM-DD.md`에 기록.

- [ ] main의 정확한 0.2.4 버전으로 workflow 실행, license/Gitleaks/정확한 artifact consumer/Core/React18·19/XLSX·Worker/identity gate를 통과한다.
- [ ] OIDC `npm stage publish` 결과와 artifact digest를 기록하고 maintainer의 npm 2FA 승인 대기를 정확히 보고한다.
- [ ] 공개 0.2.4·latest·무결성·서명·provenance·publisher identity를 확인하고 동일 공개 패키지 소비 검증을 수행한다.
- [ ] GitHub tag/Release를 동일 소스에 연결하고 remote main과 로컬을 기존 작업 손상 없이 대조한다.
- [ ] 전체 사후 검증을 통과한 실제 closed 상태에서만 앱 Goal을 완료한다.

## 실행 기록

- 2026-11-08: 릴리즈 배포 Goal 실제 등록. Task1 완료, 신규 브라우저 실험0·제품 수정0.
- 현 수치 gate 79 PASS/28 FAIL, 선언 범위의 추가 SDK 보유 결함0. 일반 배포 승인을 수치 예외 승인으로 해석하지 않는다.
- 실제 공개에는 기존 policy의 maintainer 2FA가 필요하다. 사용자에게 반복 작업 승인을 묻지 않으며 이 승인 및 미해소 gate 예외만 실제 필요 시 요청한다.
