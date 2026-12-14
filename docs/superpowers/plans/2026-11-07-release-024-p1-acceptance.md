# 0.2.4 P1 Feature Acceptance Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Excel Table UI·React18/19 SSR 기존 구현의 현재 산출물 인수를 완료하고 확인된 공백만 보완한다.
**Architecture:** 기존 테마/CSS·SSR lifecycle·소비자 fixture를 유지한다. 새 source구현 없이 통과하면 재구현하지 않고 fresh focused 증거와 source/artifact 해시로 완료한다.
**Tech Stack:** React18.3.1/19.3.0, TypeScript, Vite, Vitest, Playwright Chromium.
**Spec:** `docs/superpowers/specs/2026-11-07-release-024-p1-acceptance-design.md`

## Global Constraints

- Main 현재 checkout·Vue3·기존 dirty 변경 보존. 기존 변경을 임의 stage/commit/reset하지 않는다.
- Excel은 Table UI, SSR은 일반 HTML/hydration만. 새 의존성/버전/원격/publish/배포 없음.
- source419 및 C13 artifact를 고정한다. WebGPU 기존 NoGo와 정식79PASS/28FAIL을 보존한다.
- 제품결함 수정이 필요할 때만 실패회귀→최소수정→요구된 전체gate를 추가한다.

## Review Focus

- 기본 테마의 색상·행 높이를 Excel 선택 후 복원할 수 있는가: Task1 UI spec.
- 서버에서 DOM 없이 loading/empty가 읽히며 요청·layout경고가 없는가: Task1 SSR node spec, Task2 6server cases.
- React18/19 각각 서버/클라이언트 동일 runtime과 identifierPrefix로 hydration하는가: Task2.
- 고의 mismatch를 탐지하지 못한 false PASS가 없는가: Task2 browser negative control.
- source/bundle이 현재 패키지·소비자와 다르거나 과거 메모리FAIL을 승격하지 않는가: Task0/2/3 해시와 판정표.

---

### Task0: 기존 구현·소스·산출물 기준 고정
**Files:** 위 spec의 source/test와 `.local/release-024-p1-20261107/{source-before,build-before}.json`.
- [x] 기존 승인범위/구현/NoGo·기존fullgate 확인.
- [x] source419 일치, dist/css와 screenshot 사본 보존.
- [x] `npm run build` 실행 후 dist/css를 C13 extracted package 및 이전 build와 파일별 SHA비교. Expected: 같은 라이브러리 바이트, 차이는 소비자 실행 전에 조사.

### Task1: Excel UI·서버 계약·기존 수명 guard의 focused 인수
**Files:** `test/playwright/specs/theme-playground.spec.ts`, `test/ssr.test.tsx`, `test/user-docs.test.ts`, `test/cell-tooltip.test.tsx`, `test/release-focus.test.tsx`.
- [x] `npm run test:run -- test/ssr.test.tsx test/user-docs.test.ts test/cell-tooltip.test.tsx test/release-focus.test.tsx`. Expected: 전체 PASS.
- [x] `npm run test:e2e -- test/playwright/specs/theme-playground.spec.ts --workers=1`. Expected: 전체 PASS, Excel 색상/geometry/복원 증거.
- [x] 실패하면 product/test/environment 분류. 확인제품결함만 실패회귀 먼저 추가하고 최소수정. 기존 테스트가 처음부터 통과하면 구현 존재의 확인이지 RED→GREEN 주장 아님.

### Task2: 동일 현재 build의 실제 React18/19 소비자 SSR
**Files:** `scripts/verify-ssr.mjs`, `test/fixtures/ssr-consumer.mjs`, 기존 `.local/release-024-six-lifetimes/final-candidate/consumer-18`.
- [x] `node scripts/verify-ssr.mjs` 실행. Expected: React19.3.0 서버6·browser13 PASS, inputs전후동일/실제serve바이트동일.
- [x] `node scripts/verify-ssr.mjs --react-root .local/release-024-six-lifetimes/final-candidate/consumer-18`. Expected: React18.3.1 동일 계약 PASS.
- [x] 현재 build/dist/css와 두 소비자 library 바이트를 확인하고 source419 전후동일을 기록. Runtime 주입·네트워크 설치 없음.

### Task3: 문서·채택·완료 상태 인수 및 독립 리뷰
**Files:** `docs/user/03-core-state.md`, `docs/ko/03-core-state.md`, `docs/user/04-styling.md`, `docs/ko/04-styling.md`, `CHANGELOG.md`, `reports/2026-11-07.md`.
- [x] `npm run check:docs` 및 `git diff --check`. Expected: PASS.
- [x] WebGPU 원시3회와 기존 analysis의20%미달·CPU동일결과를 확인하고 재측정 없이 미채택 명시.
- [x] 현재 P1 완료표/기존 P0 완료/28수치FAIL·출시보류를 구분해 계획·리포트 업데이트.
- [x] 새 증거·P1변경 범위만 독립 리뷰. 기존 SDK누수/검증은 재사용.
- [x] 요구별 실행·artifact·한영문서·보존을 대조한 뒤 이번 P1목표만 완료. 원격·버전·출시동작 없음.

## 실행 기록

`.local/release-024-p1-20261107/ledger.md` 및 같은 폴더의 원시 로그/상태에 기록한다. 실질적 코드변경이 없으면 전체perf 재실행을 추가하지 않는다. 원래 source/codegate 결과는 덮어쓰지 않는다.

## 최종 인수 — 2026-11-07

기존 구현의 현재 코드 인수를 완료했다. 새 제품 구현·SDK/공식 테스트/공개문서 변경은 없고, 실행 증거·목표/계획·작업 기록을 보강했다. 단위59/Theme2/React18·19각서버6·browser13·추가요청검증3 PASS,191dist+CSS=C13및현재소비자동일,source419동일이다. WebGPU는기존정수후보3실행의20%미달을재사용해미채택으로정리했다. 실제Astra/high독립통합리뷰는Critical/Important없음으로인수를수용했다.

Minor 보류: 기본복귀후Header색·행수만assert하며Body격자색·복귀후높이별도assert는추가하지않았다. 제품결함근거는없으며검증범위를이수준으로표현한다. 전체수치79PASS/28FAIL·출시보류는유지한다.
