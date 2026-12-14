# 0.2.4 P1 기능 인수 설계

사용자 요청: 완료한 누수 수정 다음 작업의 계획·앱 목표를 설정하고 진행한다. 기존 승인 범위(2026-11-05/06 계획)를 재사용하며 현재 Main의 이미 구현된 기능을 검증·필요 보완한다.

## 범위와 판단

- Excel: `comins-table-theme--excel` 선택형 Table UI. 기본/Excel 전환, 가상 행 geometry 유지, 기본 테마 복원. XLSX 출력 확장·새 편집 기능은 범위 밖.
- SSR: React18.3.1/19.3.0 초기 HTML·일반 hydration. 기본/가상/auto-height/empty/loading/multiple 6경우, 무JS표시, hydration·정렬·Unmount·의도적 mismatch 검출. Next/RSC/streaming/Vue 확장 제외.
- WebGPU: 정수 후보의 CPU동일결과·end-to-end p95 20% 기준 미달(3독립실행) 근거 재사용, 해당 후보 미채택. 제품 코드 없음/새 근거 없는 재측정 없음.

## 접근 방법

기존 기능을 재구현하는 방안은 승인 범위를 늘리고 회귀 위험이 있어 채택하지 않는다. 현재 구현을 유지하고 요구별 fresh focused 실행과 동일 build/소비자 바이트 증명을 묶는 방안을 선택한다(진행 방식은 에이전트 판단). 마지막 의미있는 SDK변경 후 통과한 전체 verify/E2E 및 실패한 전체perf는 source동일성을 확인하여 재사용한다. 확인 결함이 생기면 먼저 실패회귀를 확보하고 최소수정한다.

## 소유 파일과 경계

- `styles.css`, `example/src/features/ThemeFeature.tsx`: Excel 기존 스타일·미리보기.
- `src/react/layout-effect.ts` 및 현재 사용처: 서버 effect/browser layout lifecycle 경계 유지.
- `test/ssr.test.tsx`, `test/fixtures/ssr-consumer.mjs`, `scripts/verify-ssr.mjs`: 기존 단위/실제 두 React 소비자 검증.
- `test/playwright/specs/theme-playground.spec.ts`: 선택·색상·행수·높이·복원 검증.
- `docs/user`, `docs/ko`의 core-state/styling 및 CHANGELOG: 공개 계약 정합성.

## 완료와 제한

현재 build/packed C13 산출물 바이트 및 runtime을 고정하고 검증한다. 누수 수정 source를 보존하고, 새 의미있는 라이브러리/타입/빌드 변경 시 verify 및 영향 회귀, UI공통흐름 변경 시 전체E2E, 메모리/가상화/계약 변경 시 focusedperf+전체perf1회를 수행한다. 단순 검증 실행은 새 코드변경이 아니다. 수치79PASS/28FAIL·기준2%·warm10·독립3x300·중간FAIL은 변경하지 않는다.

기능 인수 완료와 출시 승인은 분리한다. 버전0.2.3인 현재 미출시 로컬 후보를 유지하며 원격/버전/태그/Release/publish/배포는 수행하지 않는다. Main·Vue3·기존 로컬 작업 보존. 사용자의 계획 설정 후 진행 지시에 따라 같은 checkout에서 순차 실행한다.
