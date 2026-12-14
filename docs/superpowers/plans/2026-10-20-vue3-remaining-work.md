# Vue 3 현재 잔여 작업 — 2026-10-20

기준 브랜치는 `codex-0.3.0-vue3`, HEAD는
`f1053c9853cd01e6ce2a847a0a74a3d2539b92d8`와 기존 미커밋 작업이다.
이 문서는 이전 단계의 잔여 목록을 대체하는 현재 작업 목록이다. 과거 실패와
수락 이력은 원본에 보존한다. 이번 작업은 거버넌스 적용과 목록 정리이며,
아래 미검증 항목의 구현·실행·출시 수락을 뜻하지 않는다.

## 완료한 범위

| 항목 | 현재 판정 | 근거 |
| --- | --- | --- |
| Governance | 공식 공개 Contract v1.12 로컬 적용 | 공식 main `68309e2d27d4727ee3727a651343963766ff067e`; 관리 블록·config·역할 10개와 안내/handoff 2개·receipt 원본 대조 |
| G01–G12 | 감사 확정 조치 종료, known G 잔여 0 | [감사 16절](2026-10-19-vue3-parity-audit.md#16-v01-bounded-로컬-수락--2026-10-20-kst) |
| V01 | 정의한 로컬 Chromium 조합 3·물리 2·bounded memory 1 수락 | [V01 범위와 NT/NS](2026-10-20-vue3-v01-verification.md) |
| Native cache 원인 분리 | Chromium UA functional break-inside→StyleEngine 경로의 순수 HTML 인과 진단 완료; 전체 무누수 완료와 별개 | 아래 메모리 후속 진단과 미확정 경계 |

공식 거버넌스의 공개와 이 모듈의 원격 반영은 별개다. 현재 적용은 미커밋 로컬
상태다. 이전 보고서의 `local/unpublished` 표기는 당시 적용 원본에 대한 이력이다.
설정 파일 정합은 현재 세션의 모델 전환이나 역할 실행을 입증하지 않는다.

## 실제 잔여 목록과 진행 순서

| 우선순위 / ID | 항목 | 다음 조치와 종료 기준 |
| --- | --- | --- |
| P1 / MEM01 | 신규 행 radio 슬롯 상한 개선 한정 수락, MQ·React 성능 실패 원인·JS plateau·장기 잔여 | 10/23 신규 행60회 native40→41(이전40→1,543)과 동일 행40유지를 확인했다. 전체 perf56 PASS/1 FAIL/1 NOT-RUN 뒤 대상별 단독2 PASS는 별도 이력이다. 최초 React heap 실패 원인·MQ 누적은 미해결이며 전체 메모리 종료로 승격하지 않는다. |
| P1 / NT01 | Sparse gap copy 표현 | 공개 지원 계약과 실제 gap 선택/복사 결과를 대조하고 허용 표현·거부 경계의 단독 회귀 근거를 기록한다. |
| P1 / NT02 | grouped+filtered 편집 | 지원 조합을 고정하고 편집·선택·callback 결과를 같은 시나리오에서 관측한다. 개별 기능 PASS를 조합 PASS로 합성하지 않는다. |
| P1 / NT03 | 다중 pinned 경계 span + 가상 Detail 동시 편집 | 경계 span, Detail mount/unmount, 편집 보존을 하나의 지원 fixture에서 확인한다. |
| P1 / NT04 | 모드별 ref no-op/오류 | 각 공개 ref의 허용·no-op·오류 계약과 관련 mode 조합을 matrix로 확정하고 지원 범위별 종료 조건을 기록한다. |
| P1 / SC01 | Sparse 단일 gesture 자동 bottom pinning | 먼저 지원 계약을 확인한다. 단일 gesture 후 자동 pinning이 지원 보장이면 extent 갱신 후 끝행 clip 노출·hit-test를 검증하고, 의도적 미지원이면 경계를 문서화한다. 지원 확대는 별도 설계이며 이번 목록 정리는 새 기능 승인이 아니다. 기존 추가 gesture 성공으로 단일 gesture PASS를 대체하지 않는다. |
| P1 / SC02 | Sparse extent 감소 | extent 감소 후 scroll clamp·anchor·끝행 노출·placeholder를 관측한다. |
| P1 / SC03 | default overlay scrollbar | CSS gutter 강제 없이 실제 지원 OS의 기본 overlay 환경에서 native 동작과 양끝 노출을 검증한다. |
| P2 / ENV01 | Firefox/WebKit | 목표 엔진/버전을 고정하고 지원 계약·미지원 차이·실패를 각각 관측해 기록한다. |
| P2 / ENV02 | 다른 OS·실제 모바일·OS-native clipboard | 목표 환경과 실제 입력/clipboard 권한 경계를 정한 뒤 환경별 결과를 기록한다. 로컬 Chromium으로 대체하지 않는다. |
| P2 / SEC01 | 별도 AI 보안 검토 | 범위와 도구를 확정한 별도 검토 결과 및 미검증 경계를 기록한다. 기존 deterministic gate PASS를 AI 검토로 표현하지 않는다. |
| P2 / PAR01 | manifest·공개 한영 문서·28 기능 동등성 | 기능별 지원·의도적 미지원·미검증과 한영 문서를 정합하고 기능별 종료 근거를 갖춘 경우에만 승격한다. 현재 `experimental`, `partial 28`, `pending 0`, `complete 0`, `fullParity deferred`를 유지한다. |
| P3 / REL01 | 최종 artifact·CI·출시 | 위 범위를 확정한 source/test/dependency/config를 동결하고 필요한 gate와 동일 단일 artifact 소비자 검증을 수행한다. 원격 CI·push·PR·merge·publish·deploy는 별도 승인과 절차를 따른다. 현재 package `0.2.1`은 출시 확정이 아니다. |

NS는 공개 타입/runtime이 거부하는 조합이며 구현 누락 작업에 자동 편입하지 않는다.
Filtered drag/transfer/append, Group pagination/append, Tree Detail/filter/transfer/
pagination, Viewport Group/Summary/Detail/filter/transfer/append와 sparse local sort의
정확한 경계는 V01 문서를 따른다. Sparse local sort의 runtime-disabled NS와 서버 query sort 계약은 구분하며 서버 query sort를 자동 NS로 확대하지 않는다. 지원 확대는 별도 API 설계 범위다.

## 검증 근거를 읽는 기준

10/20 기록상 verify의 unit 1,224·Node 137·build, 전체 E2E 341 및 동일 tarball
matrix가 통과했다. 과거 보강 full perf 56 PASS/1 FAIL/1 미실행과 serial 2 PASS
이력은 보존한다. 이후 frozen-current에서 전체 `npm run test:perf -- --workers=1
--max-failures=1`을 단 1회 실행한 별도 기록은 **58 PASS/0 FAIL/0 skipped/0 flaky**다.
근거는 ignored `react-baseline-comparison-20261020/reconfirmation-20261020T174425/summary.json`이며
실행 시각은 2026-10-20 17:44:59–17:47:48 KST이며 관련 입력 불변을 확인했다. 두 실행을 합산하거나 과거 실패를 지우지 않는다.
이번 문서 갱신에서는 해당 증거를 읽어 재사용했으며 제품 gate를 새로 실행하지 않았다.

## 메모리 후속 진단과 미확정 경계

개발/prod × Playwright/direct CDP 4조건은 count-only로 DOM/listener 등 카운터를
비교했다. 구조 cohort는 production direct 고정 30회 snapshot 1/30에서 분석했으며
행/Fiber/Hook/closure/context/DOM/selection의 반복 누적은 관측하지 않았다.
Production 1→30 snapshot의 native/synthetic 제외 shallow 증가 897,696바이트 중
code 876,124바이트가 97.597%다. 이는 **snapshot non-native shallow 증가분 구성비**이며
raw JSHeapUsed 증가의 기여율이 아니다. Playwright listener +13은 최초 초기화 이후 고정이었다.

실제 Chromium 153.0.8010.12, revision `971a7443b0c9b0a9b2860529b33331b76077ec62`의
UA thead/tfoot functional `break-inside` query가 StyleEngine cache에 남는 경로를 확인했다.
제품·프레임워크 없는 순수 HTML에서 query 각 0→60, 진단 author CSS override 0→0,
print→screen 전환 후 60→2가 관측됐다. 같은 실험의 JS heap은 443,868→443,872바이트로
고정이므로 이 native cache를 기존 JS +4% 증가 원인으로 동일시하지 않는다.
진단 CSS는 인쇄 동작에 영향을 줄 수 있어 정식 제품 수정에 적용하지 않았다.

Vue production은 아래 MEM01에서 별도 고정 100회로 관측했다. 실제 일수 장기 수명은 React production 30회·순수 HTML·이번 고정 실행으로 대체 검증하지 않는다.
최초 +10.70% FAIL 당시 heap snapshot이 없어 현재 원인을 소급 확정할 수 없다.
장기 무누수·전체 제품 누수 배제는 미확정이며, 재발 시 실패 시점의 heap/retainer를
보존하고 native/JS/code/timing을 분리해야 한다. Dominator/retained size는 미계산이다.
상세 ignored 증거는 `memory-environment-isolation-20261020/summary-final.json`과
`analysis.md`다. Vue 약485MiB의 이전 artifact와 fresh React/순수 HTML 진단은 별개다.

과거 artifact SHA-256은
`2ac7678b40316b8ee8f772ca0e9b011278f51d4531eb78186952ea22815b0fe0`다.
이 값은 당시 검증 artifact 식별자이며 현재 변경 문서를 포함한 새 tarball의
검증 결과나 registry 배포 결과가 아니다.

MEM01의 이번 한정 실행·최초 신호 수집 설계는 아래 결과로 완료했다. 실제 장기·다른 지원 환경과 native cache 수명은 잔여로 유지하며, 다음 구현 검증은 NT 지원 조합, 미검증 스크롤, 환경·보안, 전체 동등성·최종 artifact 순으로 진행한다.
G01–G12나 완료한 V01을 다시 미완료 작업으로 열지 않는다.


## MEM01 Vue production 고정 수명 관측 — 2026-10-20

20:01:09–20:06:17 KST에 Chromium headless shell 153.0.8010.12·Node 24 native
child/WebSocket CDP로 Vue SPA 고정 100 lifecycle을 **1회** 실행했다. 새 profile·확장 없음·
1280×720이며 Playwright import/attach·trace·video·DevTools hook 설치는 없었다.
원본/frozen 관련 551개 파일 해시가 같고 전후 불변이었다. 모듈 그래프 수집용 production
빌드의 모든 산출물 해시도 기존 재사용 빌드와 일치했으며 Vue 별도 chunk의 runtime과
기능 SFC를 확인했다. production replay absent·UserTiming measure 0을 관측했다.

원문 V01 lifecycle의 네 Vue 경로와 실제 행동을 유지했다: virtualization wheel 2400 후
first>0/rows<40, auto-height renderer-resize 후 높이>40px 증가, row detail toggle/grow
노출, controlled name filter popup 열기 후 Basic 30행 복귀와 popup/detail 제거다.
Native 입력 전 geometry/hit-test를 확인했다. Warmup은 고정 5회이며 최대 8개 중 최초
안정 triple의 마지막인 sample3을 baseline으로 선택했다. 모든 sample은 GC 2회 후
primitive만 반환했고 동일 CDP/HeapProfiler session을 유지했다.

| 관측 | Baseline | 최초 신호 47회 | 종료 100회 |
| --- | ---: | ---: | ---: |
| JSHeapUsedSize bytes | 9,281,268 | 10,216,204 | 10,704,744 |
| documents / nodes / listeners / live elements | 3 / 1,618 / 956 / 682 | 동일 | 동일 |
| Basic rows / path / document timeOrigin | 30 / 동일 Basic / 동일 document | 동일 | 동일 |

행동·페이지 오류는 0개다. Heap>baseline×1.1 의심 신호가 47회(+10.07%)에서 발생했고,
원시 상태와 heap을 즉시 보존했다. 최종 heap은 +15.34%이며 종료 후 .5/2/5초 idle와
각 GC 2회에서도 10,704,744바이트였다. 이는 회수 예산 무신호 PASS가 아니며 제품 누수
확정도 아니다. 사전 정책대로 baseline/최초 신호/final **3개** snapshot만 stream으로
보존하고 SHA-256을 재검증했다. 반복 신호에 추가 수집하지 않는 합성 dry-trigger도
최초 trigger 1회·최대 3파일을 통과했다. Snapshot 이후 관측은 계측 영향을 포함한다.

Snapshot native/synthetic 제외 shallow는 8,634,772→9,488,872→9,959,368바이트,
code는 5,093,076→5,925,996→6,397,796바이트였다. Baseline→final non-native shallow
+1,324,596 중 code +1,304,720은 **98.499% 구성비**이며 raw JSHeapUsed 증가 기여율이
아니다. Vue instance105/VNode777/Effect247/Scope104/Dep698/Ref44/Proxy 이름패턴250,
closure7,260/context1,801은 count가 동일했다. 구조 분류는 완전한 타입 증명이 아니다.
전체 shared ID type/name 일치율 99.8488%로 strict global ID 기준은 실패했으며 code
이름 변경을 포함한다. 구조 cohort의 shared ID 불일치는 0으로 해당 집단만 해석했다.

Row id/name/age/role 형태는 1,118→1,132→1,132(+14/+448바이트)였다. 추가 14개의
대표 경로는 Vue setup→feedback_cell→FeedbackVector→V8 AllocationSite→
Array[transition_info]→Object다. 47→100회에는 1,072개 ID가 호환 유지됐고 현재 Basic의
60개가 교체됐다. 반복 제품 행 누적 근거와 구분한다. Native MediaQueryFeatureExpNode
+1,300은 StyleEngine 경로, RadioButtonGroup75→780→1,575는 HTMLDocument의
BasicHeapHashMap 경로였다. 모든 radio group의 하위 HeapHashTableBacking은 outgoing
edge 0으로 빈 backing 보존을 관측했다. 제품 DOM 보존이나 browser bug로 확정하지 않으며 native cache의
실제 장기 상한과 다른 Chromium 버전 영향은 미확정이다. PerformanceEventTiming/LongAnimationFrameTiming은
Performance buffer 경로였다. Dominator/retained size는 미계산이다.

CPU 관측 104개에서 system idle은 71.60–92.96%였고 분석은 수집 종료 후 수행했다.
준비 단계의 sandbox listen EPERM과 원문 auto-polling을 빠뜨린 detail 제거 드라이버 오류는
각 raw로 보존했고 본 측정은 시작 전이었다. 동일 제거 조건 polling만 복구한 후 위 100회를
실행했으며 성공 목적의 본 측정 재시도는 없었다. 제품·공식 spec·CSS는 수정하지 않았다.

상세 자료는 ignored `.local/vue3-evidence/vue-production-mem01-20261020/`의
`protocol.md`, `summary.json`, `run-03/result.json`, raw heap/상태/CPU/비weak rootpath/
구조 cohort다. 최초 과거 +10.70% 실패에는 heap이 없어 원인 소급이 불가능하다.
이번 MEM01은 고정 수명·실패 수집 범위 완료이며 실제 일수 장기·다른 엔진/OS·전체
무누수·full parity·출시 완료가 아니다. G01–G12/bounded V01과 partial28/experimental/
fullParity deferred를 유지한다.


## Vue native cache 기능별 원인 분리 — 2026-10-20 Sol high

RadioButtonGroup 증가는 실제 radio의 신규 name 생성과 Chromium 문서 map의 빈 group
유지 정책으로 원인을 특정했다. 배정 gpt-6.1-sol/high 단독 분석이며 추가 모델 호출은 없다.
모델 runtime introspection은 별도 제공되지 않았다. HEAD f1053c9와 기존 dirty source 551개,
재사용 production asset 10개는 SHA가 유지됐다. 제품·공식 spec·CSS·의존성은 수정하지 않았다.

20:29:44–20:30:24 KST, 새 production Chromium 153.0.8010.12 profile에서 direct CDP/native
입력·동일 GC2·persistent HeapProfiler로 사전 고정 18단계를 수집했다. Page 예외/console 오류 0,
geometry/hit-test·first row/scrollTop 변화·원복 0·가상행 40 미만·renderer 높이 +40px·
Detail/popup 표시·Basic 30행/제거 guard를 통과했다. 분석은 수집 종료 후 수행했다.

| 동작 | DOM radio/name group | native group | 빈 native backing |
| --- | ---: | ---: | ---: |
| Basic 대조 | 0/0 | 0 | 0 |
| 가상화 화면 진입 | 45/15 | 15 | 0 |
| 기존 workload의 기본 테이블 down/up | 45/15 | 15 유지 | 0 |
| radio가 있는 component-large 테이블 down | 75/25 | 40 | 15 |
| component-large 테이블 up/원복 | 45/15 | 55 | 40 |
| Basic 해제 후 및 다른 3기능 종료 | 0/0 | 55 유지 | 55 |

가상화 화면은 기본 테이블 외에 radio 컬럼을 가진 component-large 테이블을 함께 mount한다.
기존 100회 workload의 +15/회는 화면 진입에서 생성되며 첫 테이블 스크롤의 증분은 0이다.
Radio 테이블 자체의 가상행 교체는 새 name 25개/원복 15개를 생성했다. 기본 테이블은
first 0→150→0/rows 23→33→23, component-large는 first 0→150→0/rows 15→25→15,
두 경우 scrollTop 0→2400→0이었다. Name 해시는 기본 스크롤에서 동일 15개였고 component
테이블 down/up에서 기존 15/25개 제거·신규 25/15개 생성을 보였다. Radio는 form 없음/document
scope/group당 input 3개·checked 1개다. `src/vue/BuiltInControl.vue`의 mount별
useId+nextRadioId name 생성과 일치한다.

동일 실행 revision 971a7443b0c9b0a9b2860529b33331b76077ec62의 공식 Chromium
`radio_button_group_scope.h`는 Member group map을 소유하고 `.cc:290–308`은 마지막
member 제거 후 빈 group을 성능 이유로 map에서 지우지 않으며 Trace한다고 명시한다.
최종 native 경로는 HTMLDocument→BasicHeapHashMap→HashTableBacking→RadioButtonGroup이며
55개 모두 하위 backing outgoing 0이다. 제품 DOM/checked input이 함께 남는 관측은 없으며
브라우저 버그로 단정하지 않는다.

MediaQueryFeatureExpNode 증분은 가상화 진입 +2/기본·component 스크롤 0/auto 진입 +1·resize 0/
Detail 진입 +4·grow 0/Filter 진입 +4·popup 0/각 Basic 복귀 +2였다. 새 thead/tfoot 수와 일치하며
HTMLDocument→StyleEngine→MediaQuerySet→MediaQuery→Feature 경로다. 동일 revision의 UA
html.css의 thead/tfoot functional media break-inside 규칙과 StyleEngine의 Member key map,
Trace·media 결과 변경/전체 style 재계산 시 clear 정책을 확인했다. 기존 lifecycle은
2+1+4+4+2=13개/회, 이번에는 중간 Basic 복귀 3회 추가로 +6이 붙어 +19(13→32)다.
스크롤/콘텐츠 동작의 증가와 구분한다.

제품·Vue·React·Playwright 없는 순수 HTML에서 radio 3개 group 생성/제거 30회를 조건별
새 profile로 대조했다. Unique name은 native 0→30, 동일 name 재사용은 0→1이며 최종 DOM 0/
전부 빈 backing/query 0/page 예외 0이었다. 최초 시도는 공통 locale localStorage 주입이
data URL에서 SecurityError를 내어 조건당 예외 1이 발생했다. Startup-only/heap 없는 대조로
확인 후 locale script만 제외한 수집기로 같은 2조건/30회를 정정 수집했다. 첫 4개 heap/raw를
보존·제외했고 정정 4개 heap을 사용했다. 전체 26개 heap 중 유효 22개(기능 18+순수 4)이며
모든 SHA와 진단 runner freeze를 재검증했다. 기능 18단계는 재실행하지 않았다.

상세 증거는 ignored `.local/vue3-evidence/vue-native-cause-sol-high-20261020/`의
`analysis.md`, `protocol.md`, `verification.json`, `feature-run-01/native-summary.json`,
`pure-{unique,reused}-02/native-summary.json`과 원시 heap이다. 공식 source의 actual revision
URL/SHA도 보존했다. Native count/shallow를 MEM01 raw JSHeap +15.34% 기여율로 환산하지 않으며
dominator/retained size는 미계산이다. 장기 문서 상한·다른 엔진/버전·전체 무누수·fullParity는
미검증이다. 다음 구현 검토는 table/column/row별 독립성을 지키는 radio name 수명 설계다.
이번에는 제품을 수정하지 않았으며 G01–G12/bounded V01·partial28/experimental/fullParity
deferred를 유지한다.

Cold Basic의 Memory.documents는 2, 첫 가상화 진입부터 3으로 이후 고정됐고 실제
location timeOrigin은 전 단계 동일했다. 초기 추가 document의 정확한 귀속은 미확정이다.
이번 결과는 warmup5 후 documents3인 MEM01 baseline과 구분한다.
문서 갱신 후 documentation checker, hygiene checker, 대상 diff 검사를 수행했다.
제품/공식 테스트 계약이 같으므로 전체 verify/E2E/perf는 이번에 실행하지 않았다.


## Radio name 수명 A→B 한정 수정 수락 — 2026-10-20

[수정 계획](2026-10-20-vue3-radio-name-lifetime-fix-plan.md) A와 B를 승인 후 구현했다.
같은 table의 typed row/column/component/area 이름을 안정화하고 동시 복제 occurrence를
분리하며, 실제 DOM 해제 후 radio 전용 table namespace를 재사용한다.
방문 행 history를 보관하지 않고 Transfer/Core/React/공개 API/UA 스타일은 변경하지 않았다.
독립 검토에서 재현한 Shadow host 제거 예약 반환 누락도 수정 및 실패→통과 검증했다.

새 로컬 결과는 unit 1,242/105파일, 전체 E2E 343, 전체 perf 58 PASS다.
최초 verify의 신규 파일 B1 분류 누락 실패는 보존하고 목록만 보완하여 unit/미실행 뒤단을 재개했다.
production/direct-CDP 동일 collector의 radio scroll 6회는 수정 전 15→55→255,
수정 후 15→40→40이었다. 순차 screen mount 30회는 수정 전 15→30→465,
수정 후 15→15→15로 측정 구간 신규 name 0이었다. DOM/checked/행 ID와 종료 회수도 확인했다.

**MEM01 전체는 계속 잔여다.** 수정 후 mount30의 MediaQuery 17→137과 raw JSHeap
7,905,676→9,160,188바이트 증가는 남았다. 신규 ID 지속 방문·독립 번들·다른 지원 환경·
장기 상한·전체 무누수는 이 결과로 종료하지 않는다. 기존 100회 진단과 이번 30회 한정 비교는
다른 workload이므로 대체/합산하지 않는다. 상세는 [당일 보고](../../../reports/2026-10-20.md)와
ignored `.local/vue3-evidence/vue-radio-fix-20261020/verification/final-summary.json`을 따른다.
experimental/partial28/fullParity deferred 상태는 유지한다.


## Radio slot 상한 개선 — 2026-10-23

논리 ID 대신 table namespace/동시 활성 슬롯 이름을 재사용하도록 Vue radio를 수정했다.
KeepAlive detached update의 현재 input 추적도 wrapper containment로 교정했다.
동일한 production 신규 행1,543개 방문에서 native group은 이전1,543개→수정41개였고,
같은 구간60회 반복은 전후40개 유지였다. 실제 row/offset/live group수는 동일하다.
상한은 namespace별 peak outstanding lease 수 합으로 한정하며 문서 전체 native memory
상한이나 전역 동시 DOM 수와 동일하게 표현하지 않는다. 독립 Astra 검토는 radio 개선에
한정해 수락 가능하다고 판정했다.

새 verify(exit0,unit1,244)·전체E2E344 PASS. 전체 performance는56 PASS/1 FAIL/1 NOT-RUN
이었다. React header-row-cell-size의 heap+10.617% 실패를 보존했고 공식506/553을 각각
새worker/browser에서 한 번씩 실행해2 PASS했다. 전체 명령을 PASS로 덮어쓰지 않는다.
trace에서 이번 Vue 제품 모듈 미로드를 확인했지만 당시 heap이 없어 정확한 객체 원인은
미확정이다. MQ 후보CSS는 사용자 avoid를auto로덮는 cascade회귀가 확인돼 미적용 상태다.

현재 MEM01 잔여는 MQ·최초 React performance 실패 원인·엄격한 JS plateau·지원 환경/장기
수명이다. 상세는 [10/23 보고서](../../../reports/2026-10-23.md)와 ignored
`.local/vue3-evidence/vue-native-bound-fix-20261023/`의 최종 검증/진단 기록을 따른다.
experimental/partial28/fullParity deferred 및 원격 미반영 상태는 유지한다.


## 메모리 검증 후속 결함 보강 — 2026-10-23

고정 scenario JSON 덮어쓰기로 최초 증거가 유실되는 결함과 header/row/cell/size의
결과 assertion 누락을 수정했다. 고유 원본 경로/SHA 보존, 동일 동작 예열1회 후 고정
baseline3회 회수, 원본 document token 검사, 실패 판정 후에만 제한된 heap 수집을
추가했다. 기존10% 및 DOM/listener/document/observer 기준은 유지한다. 예열 전 증가나
장기 plateau는 이 계약으로 판정하지 않는다. 제품·CSS·API·의존성은 변경하지 않았다.

unit5/lint/최종 focused1 PASS, 실제 Chrome 진단에서 원래 assertion과 heap SHA를
확인했다. 새 전체perf는56 PASS/2 FAIL/0 SKIPPED/0 NOT-RUN(exit1)이며 메모리 감사6개는
모두 PASS다. 실패는 변경 밖 human-review-drag의 행 위치131/132 불일치와 physical
scrollbar의 평균응답51.532ms>49.278ms다. 원인 귀속은 별도이며 전체 성능 수락은 유보한다.
이전 verify/E2E 성공 증거는 불변 제품/config/deps에 한해 재사용했다. 테스트 직접 strict
타입 검사는 기존 @types/node 부재로 미검증이며 standard lint와 혼동하지 않는다.

과거 React heap 실패의 객체 원인은 여전히 미확정이다. MQ·JS 엄격 plateau·지원환경/장기
수명·MEM01/fullParity/출시 수락은 종료하지 않는다. 상세 결과와 실패 원본 보존 위치는
[당일 보고](../../../reports/2026-10-23.md) 및 ignored
`.local/vue3-evidence/memory-next-defect-20261023/`에 기록했다.


## 잔여 React 성능 실패 후속 — 2026-10-23

행 drag의131기대/132결과는 자동스크롤 후 사전 target이 stale해진 테스트 계약으로
확인했다. pointerup hit·제품 대상 재계산·commit은 모두132였다. 시작점/드롭점을 모두
edge40px밖으로선택하고 strict index·내용·checkbox·scroll불변을유지하도록교정했다.
관련identity2개와기존자동스크롤2개는focusedPASS다. 제품Core/drag를변경하지않았다.

wheel 완료 조건의 OR(native scroll만으로성공)는 입력전 관측으로교정했다. 같은샘플의
방향scroll·DOMsignature/transform변화·coverage/IDtext를확인하며 Nodeclock/48·72ms/
135%/6회/20ms/1200ms를유지한다. 다만교정focused평균63.181ms>48로성능실패가남았다.
12개실제반영·timeout0을확인했고원인없는같은테스트재시도를하지않았다.

추가1회rAF+CPU진단은지연을callback이후DOM반영구간으로좁혔고React개발JSX비용증가를
관측했다. 프레임콜백대기·실행은각0~0.1ms여서제품rAF수정근거가없다. 양쪽10column/
렌더행수/JSXcallsite는같지만호출수대비호출당비용은미분리다. 개발/운영동일성·정확원인은
미확정이며운영대조는공식개발게이트대체로사용하지않는다.

현재drag/wheel은React에서재현했으며Vue동일조건미검증이다. MQ는순수HTML브라우저
경로에서도재현되어Vue전용이아니다. Vueradio한정개선·JS장기상한/MEM01잔여는기존판정을
유지한다. 상세및최종전체성능통합결과는[당일보고](../../../reports/2026-10-23.md)와
ignored `.local/vue3-evidence/remaining-perf-fix-20261023/`를따른다.

최종후속전체perf는56PASS/2FAIL/0SKIPPED/0NOT-RUN(exit1)이다. human과memory는PASS,
Reactwheel평균56.234>52.971msFAIL,이번에Vue sparse anchor재측정offset60>1pxFAIL이
새로관측됐다. Vue대응native-thumb/wheel검사는PASS지만React와helper/준비단계가달라
동일조건대조가아니다. 새anchor원인은미확정이며이번테스트교정의제품회귀로단정하지않는다.
전체성능·MEM01·fullParity는계속미수락이다.

동일frozen702production대조1회는wheel평균25.260→24.455ms로기존48/72ms예산에
PASS했다. 개발환경비용기여가능성을지지하는한정진단이며공식dev전체실패대체나
정확원인해소가아니다. 다음분석우선순위는Vue sparseanchor60px와React개발JSX렌더비용이다.
최종3테스트교정은독립검토한정수락,전체성능·MEM01·출시는미수락을유지한다.
