# 0.2.4 Local Preparation Implementation Plan

> **For agentic workers:** Use the established inline plan workflow; final broad gate is full E2E once.

**Goal:** Excel 복귀 검증 공백을 닫고 동일 로컬 패키지/소비자 검증과 출시 잔여사항을 준비한다.
**Architecture:** 기존 Table UI·SSR 구현은 유지하고 비어 있던 복귀 후 색/격자/높이 assertion만 기존Theme spec에 추가한다. 제품결함이 재현될 때만 최소수정한다.
**Tech Stack:** Existing React/TypeScript/Vite/Vitest/Playwright Chromium.
**Spec:** 이전 승인설계 `../specs/2026-11-07-release-024-p1-acceptance-design.md` 및 P1리뷰의 복귀검증 보류사항.

## Global Constraints

Main/기존dirty/Vue3 보존,원격/버전/태그/Release/publish/배포/의존성확장없음. 기존79PASS/28FAIL·2%·warm10·3x300·중간FAIL 유지. 메모리원인추측재조사나새기능추가없음. 제품무변경이면현재C13 source/artifact를재사용한다.

## Review Focus

- 최초행boundingBox가null이라높이비교가거짓통과하지않는가.
- Body홀짝색과수직/수평격자가기본값으로복귀하는가.
- Excel기간과복귀후행수/높이를동일baseline과비교하는가.
- 전체E2E변경범위와기존perfFAIL을혼동하지않는가.
- public/core/XLSX소비자가동일artifact를읽으며원격install없이검증되는가.

### Task1: Theme 복귀 assertions
**Modify:** `test/playwright/specs/theme-playground.spec.ts:128`
- [x] 최초 visible행 boundingBox notnull/height>0 및초기header/body홀짝/격자색을캡처한다.
- [x] 기존Excelassertions 유지 후 basic class/header/body2색/격자2색/행수/높이를최초값과비교한다.
- [x] focusedTheme2tests 실행. Expected:PASS이면기존기능확인,실패면환경/테스트/제품분류.
- [x] 해당전체 `npm run test:e2e -- --workers=1`1회. Expected:allPASS,실패는관련원인만수정/재검증.

### Task2: 동일패키지/offline소비자 준비
**Files:** 현재`dist`,C13 tgz,기존corechecker 및`.local/release-024-local-prep-20261107/` 증거.
- [x] 후보패키지를offline/ignore-scripts로local폴더에pack;file별C13/현재byte차이확인. 버전0.2.3미출시후보.
- [x] core checker·public export·CSS·XLSX roundtrip을기존설치dependency를활용해같은artifact로확인. 설치/registry요청없음.
- [x] source419중Theme spec만변경인지확인하고원래FAIL/source기록보존.

### Task3: 완료감사와출시잔여정리
- [x] 한영기능문서/CHANGELOG·문서checker 및diffhygiene.
- [x] 변경한검증과재사용한P0/P1/SSR/기존perf를분리해리포트.
- [x] 새실패없으면해당목표반복종료. 출시는28수치FAIL과별도버전/배포승인때문에보류.

실행기록은`.local/release-024-local-prep-20261107/ledger.md`. source/build 변경 시모듈verify/영향gate를추가하고,공식메모리·가상화계약변경시focused+전체perf1회.

## 최종 실행 결과

기존제품동작은통과했고확인된제품결함은없었다. Theme spec의복귀후Body색2/격자2/행높이및null거짓통과방지만보강했다. focused2→전체E2E294 PASS,같은새localartifact의core·publicReact18/19·XLSX Node/browser/moduleWorker 및license/lint/docs/hygiene PASS다.

새tgz6f15c270…와C13의차이는package.json의기존메모리검증scripts5개뿐이며나머지197파일동일이다. 이를새SDK패치나버전승격이라하지않는다. 첫license경로인수오류는설정오류로분류/원본보존후지원basename으로수정해통과했다. npm원격설치형기존smoke는실행하지않고기존설치dependency를활용한offline동일artifact소비자로검증했다.

최종 broad gate로전체E2E1회를선택했으며SDKsource불변이어서기존P0/P1독립리뷰/SSR·전체verify·fullperf를재사용한다. 새근거없는반복은종료한다. 이번로컬준비완료와0.2.4출시는별개이며기존28수치FAIL과버전/공개승인은출시잔여다. `.local/release-024-local-prep-20261107/release-checklist.md` 참조.
