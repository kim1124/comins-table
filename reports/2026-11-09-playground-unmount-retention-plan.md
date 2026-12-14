# Playground 종료 후 상태 갱신의 불필요한 보유 — 원인 및 수정 계획

후속 상태: 사용자 “수정도 진행하자” 승인에 따라 실제 Playground 패치를 적용했다. 수정 전 회귀 실패, 수정 후 단위·개발/production E2E 및 별도 실제 수명 진단을 통과했다. 전체 성능 수치 결과는 [후속 작업 기록](2026-11-09.md)을 따른다. 아래는 패치 전 원인 조사·계획 기록으로 보존한다.

**개발 Playground의 RowExpand 예제에서 타이머 취소 누락이 종료 후 상태 갱신을 만들고, 종료된 Fiber·queue·update를 다음 React 작업까지 보유하는 결함을 확정했다.** 테이블 SDK 결함이나 기존56개 수치 FAIL의 원인으로 확대하지 않는다. 공식 제품 코드는 수정하지 않았다.

| 구분 | 원본 | 대상 타이머만 종료 시 취소한 격리 대조 |
| --- | --- | --- |
| SPA 이탈 시 table root·행 DOM | 0·0 | 0·0 |
| 이탈 후 성장 callback | 1회 | 0회 |
| callback/취소 이후 GC 후 RowExpand Fiber | 1개 | 0개 |
| concurrentQueues의 해당 항목 | Fiber·queue·update 보유 | 없음 |
| 정상 Basic 렌더 이후 | 세 대상 ID가 전체 heap에서 부재 | 해당 보유 없음 |

원본의 Fiber153321은 return·child·props·state·updateQueue·stateNode·alternate가 모두 null이었다. 실제 React module context의 concurrentQueues[0..2]가 Fiber153321·queue489081·update651847을 직접 참조했다. queue의 마지막 상태는false, 갱신 action/eagerState는true다. 소스의 `setAutoDetailGrown(true)`와 부합한다. 다음 정상 UI 렌더 후 세 객체 ID가 전부 없어졌다.

원인 위치는 `example/src/features/RowExpandFeature.tsx:228`이다. React는 update를 전역 배열에 넣은 뒤 root를 찾으며, 분리된 Fiber에서는 새 렌더가 예약되지 않는다. 이후 React 작업의 finishQueueingConcurrentUpdates가 슬롯을 비운다. React 내부 배열을 강제로 비우는 변경을 해결책으로 사용하지 않는다.

최초 선택 root 경로에는 DevTools가 포함된다. 명시적 console 진입 edge8개를 제외한 오프라인 그래프에서도 native C++Persistent/HistoryItem/DocumentState/현재 input의 React context를 통한 대체 강한 경로가 존재했다. 이는 실제 도구 제거 실험이나 배타적 root 증명이 아니다. 진단 저장소에는 callback·Fiber·DOM을 직접 넣지 않았고, 타이머ID·카운터만 기록했다.

source 조건은 H44 교정 helper다. dependency에 추가 Refresh 변환이 없고 실제 ReactDOM 전체 본문이 정식 보관본과 import 경로·sourcemap 주석만 제외하고 일치한다. 원본·대조군의275개 공식 입력+driver/helper 총277개 해시와 HTTP154개가 고정됐다. 중립 문서에서 held1/drop0을 확인한 뒤 실제 SPA를 시작했고, App4개 시점마다 Window 강한 anchor8개의 ID가 유지됐다. 두 브라우저/12개 snapshot과 소유 경로를 global_integrator 역할(Astra/high 설정)이 독립 승인했다. backend telemetry는 확인할 수 없다.

이 결함은 **추가 UI 렌더 없이 관찰된 idle 보유**다. 무한 누적이나 전체 테이블·DOM의 대량 보유를 확인한 것이 아니다. 세 직접 대상 외의 전체 retained size도 정식 JSHeap 증가량으로 환산하지 않는다. 원래 row-detail 수치 spec은 최초 growth 완료 뒤 baseline을 잡으므로 이 종료 후 타이머 조건을 기존56건에 소급 적용하지 않는다.

최소 수정안은 RowExpand가 예약한 모든 growth timer ID를 소유하고, layout lifecycle의 종료 경계에서 mounted 상태를false로 전환하면서 모두취소하는 것이다. callback도 mounted를 확인한 뒤 상태를발행한다. 빠른 중복클릭에서이전 timer ID를덮어쓰지않도록 전체ID 집합을관리하거나중복예약을명시적으로방지한다. cleanup에서 setState를호출하거나 React 내부큐를수정하지않는다. 정상50ms 지연growth·완료후disabled동작·API·행데이터는유지한다.

수정 전 회귀는 이번 원본 조건이다. 실제 패치 후에는 private 취소 개입 없이 동일 클릭·실제 SPA 이탈·안정화·GC에서 종료 후 callback0, 해당 queue보유0 및 active target 해제를 요구한다. 정상growth와 빠른중복클릭/예약직후이탈도검증한다. 영향범위는 Playground RowExpand이며 SDK·SSR·공개타입/exports는변경할필요가없다. `test/playwright/specs/row-expand.spec.ts` 및 해당lifecycle집중검증을먼저실행하고, 메모리동작수정의마지막변경후 `npm run test:perf -- --workers=1`을한번수행한다. 기존2%/warmup10/독립3×300/중간FAIL은유지한다.

이번 권한은 조사·분리대조·수정계획까지다. 실제 제품패치·버전·태그·Release·publish·배포는수행하지않았다. 상세 원시와검토: `.local/memory-cause-20261108/round-45/`.

기록: 2026-11-08T16:42:41.681350+00:00
