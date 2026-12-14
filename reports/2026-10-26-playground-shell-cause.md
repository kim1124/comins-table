# 2026-10-26 — 빈 Playground의 메모리 증가 원인 분리

- 작성: 2026-10-26 12:05:30 KST.
- 대상: v0.2.2 local main 05d64d6f8fa657b684839daf5f3ec329edbe92c7에서 분리한 **빈 Playground 사이트**. 상단바·사이드바·검색·locale·라우터와 빈 본문만 유지한다. 테이블/예제/데이터/문서/API 표/코드 뷰어/대체 테이블은 없다.
- 결론: **큰 JS 힙 증가의 원인은 V8의 실행 코드/메타데이터 생성이며, Playwright 및 자체 계측 코드도 일부를 만든다. native에는 브라우저 방문 이력과 실행 컨텍스트 관리 구조의 증가가 존재한다. 이번 범위에서 Playground 앱 상태/DOM/리스너가 반복 누적되는 누수 증거는 발견되지 않았다.**
- 엄격한 자원 증가 0 판정은 계속 **FAIL**이다. 원인 귀속은 합격 기준 완화나 무누수 PASS를 뜻하지 않는다. 정상 JIT 3,000회에도 증가가 남으며 무기한 수렴과 OS RSS의 소유권까지 확인한 것은 아니다.

## 1. 비교 조건

기존 빈 사이트의 production bundle/CSS/fonts를 그대로 복사한 site/를 사용했다. 실제 사이트 파일·기존 진단 raw 결과·기존 미커밋 변경을 보존했다. 원격 Contract v1.12를 읽었으며 제품/의존성/공식 테스트 계약을 수정하지 않았다.

- Chromium 156.0.8078.4, revision f842f52ef39fd97b449eb27cff414bf05a98ddce, V8 15.6.75. React/ReactDOM 19.2.7, Playwright 1.64.0, Node v24.19.0.
- 직접 CDP는 Node core child_process와 Chromium pipe protocol만 사용한다. Playwright를 import하거나 연결하지 않고 UtilityScript/InjectedScript를 주입하지 않는다. 실행 플래그와 incognito context를 기존 Playwright 조건에 맞췄다.
- viewport 1280×720, en-US/UTC, 실제 UI en. 새 browser process/profile, warmup 10회 고정, GC 3회, 0/10/50/100/200/300 및 idle checkpoint. cold 값과 coldGrowth도 보존했다. 어느 checkpoint든 최초 baseline 또는 직전값 대비 양의 증가는 FAIL이다.
- 실제 메뉴 anchor를 통해 두 빈 페이지를 SPA 왕복한다. document token/최종 route를 검사한다. Sidebar는 실제 사이드바 0→끝→0이다. reload/root 교체로 대체하지 않는다.
- 기본 원인 비교는 조건당 독립 3회. 현재 진단의 주요 300회 비교 21건, 별도 탐색 5건, 3,000회 확장 2건, 별도 compiler trace 1건, heap 진단 8건/56 snapshots, smoke 1건이다. 서로 다른 종류를 합쳐 PASS로 집계하지 않는다.
- 주 카운터의 JS/embedder/backing/DOM/listener/observer/timer/process RSS와 heap shallow bytes를 분리한다. RSS는 JS와 native를 모두 포함하며 빼거나 더해 native-only 값으로 사용하지 않는다.

## 2. 주요 새 대조 결과

아래는 각각 300회 후 동일 상태에서 GC 후 측정한 baseline 대비 JS heap 차이다. 단위 bytes. 평균·반올림·허용치를 적용하지 않았다.

| 조건 | 독립 3회의 JS heap 증가량 | embedder 증가량 범위 |
| --- | ---: | ---: |
| Production / 직접 CDP / 정상 JIT | 432,676 / 432,508 / 433,368 | 7,112 |
| Production / 직접 CDP / JIT 비활성 | 1,096 / 1,068 / 1,068 | 6,872 |
| 같은 화면의 정적 HTML / 직접 CDP | 18,396 / 18,396 / 18,396 | 9,048 |
| JIT 비활성 / 측정기 패치 제외 | 0 / 0 / 4 | 6,872 ~ 7,024 |
| JIT 비활성 / history replace 대조 | 1,092 / 1,080 / 1,056 | 1,352 |
| 사이드바 스크롤 / 직접 CDP | 27,404 / 27,404 / 27,404 | -1,328 |
| 사이드바 스크롤 / Playwright / JIT 비활성 | 1,464 / 1,464 / 1,464 | -1,328 |

기록된 기존 빈 Playground의 Playwright 결과는 route +523,572~523,608B, sidebar +80,212B였으며, 해당 원본/build hash를 재확인하여 비교 문맥에만 재사용했다. 새 직접 CDP와의 차이를 독점적인 Playwright 바이트 몫으로 차감/배분하지 않는다.

탐색 조건에서는 직접 CDP의 매-route Runtime.evaluate +430,872B, 페이지 함수 재사용 batch +432,604B였다. 단순히 평가 명령을 줄이는 것만으로 큰 증가가 사라지지 않았다. 동작 없는 같은 사이트 조건은 +14,080B였고 정적 HTML은 +18,396B였다.

## 3. 큰 JS 증가: V8 실행 코드 생성으로 확인

동일 사이트·동작·계측에서 JIT를 비활성화했을 때 +432,508~433,368B가 +1,068~1,096B로 줄었다. V8의 --jitless는 런타임 실행 코드 생성을 비활성화하는 진단 조건이다. 이 옵션은 실제 사이트 설정에 적용하지 않았다. [V8 공식 설명](https://v8.dev/blog/jitless).

별도 snapshot에서 정상 JIT의 code shallow bytes는 +407,008B, JIT 비활성은 +668B였다. 이 값은 주 카운터와 독립이며 합산하지 않는다. 정상 JIT의 주요 새 객체는 InstructionStream, TrustedByteArray, ProtectedFixedArray, Code, dependent_code의 WeakArrayList다.

단순 클래스 추정에 머물지 않고 다음 경로를 연결했다.

1. 한 실행 안의 baseline 대비 새로 관찰된 code 객체 → 강한 GC-root 보존 경로 → owning function/source SHA.
2. 별도 V8 trace-opt/print-opt-source 로그 → generated offset → 원본과 동일한 bundle의 sourcemap.
3. React Router useNavigateUnstable/hooks.js:274, useResolvedPath/hooks.js:530 및 ReactDOM setProp/react-dom-client.production.js:12957, workLoopConcurrentByScheduler/react-dom-client.production.js:11300로 연결했다.

Compiler trace는 초기 로드/warmup도 포함하며 baseline 후 증가만을 모두 뜻하지 않는다. 연결한 고유 함수 위치 118개 중 ReactDOM 71, React Router 33, React 11, Scheduler 2, source 미지정 1이었다. 이 건수를 바이트 배분이나 제품 결함 수로 해석하지 않는다. 중복 minified 이름은 ambiguous로 남겼다.

Sourcemap 생성 빌드는 실행한 원본 JS가 byte-for-byte prefix로 동일하고 sourceMappingURL 주석만 추가됨을 확인했다. 실제 실험에는 기존 원본 minified JS를 사용했다. 관련 증거는 compiler-sources.json, sourcemap-verification.json, retainer-source-links.json이다.

## 4. Sidebar: React 이벤트 처리 및 Playwright 실행 코드

빈 본문이라도 React root의 기본 이벤트 처리 경로는 존재한다. 스크롤 snapshot에서 code shallow +68,708B가 발생했고 Fiber 154/Hook 369/closure 5,588은 일정했다.

새 code 객체의 경로는 ReactDOM dispatchEventForPluginEventSystem(12408행), getEventTarget(1419행) 및 Playwright UtilityScript.isTypedArray로 연결됐다. 따라서 실제 스크롤 이벤트가 React 기본 이벤트 처리기를 실행하고, 도구도 값 직렬화/평가 helper를 실행하면서 코드가 생성된다. 모든 스크롤 증가를 Playwright에만 귀속하지 않는다.

기존 Playwright +80,212B는 같은 Playwright에서 JIT만 끄면 3회 모두 +1,464B로 줄었다. Playwright 없는 실제 스크롤은 3회 모두 +27,404B였다. 코드 생성과 도구 효과가 재현됐으며 앱의 추가 DOM/상태 누적은 확인되지 않았다. 관련 증거는 scroll-source-links.json 및 pw-normal-scroll-heap/.../retainers.json이다.

## 5. 작은 JS 잔여: 자체 계측 feedback 및 inline cache

JIT 비활성 snapshot에 남은 FeedbackVector +456B는 Window.__memoryResources → read → feedback_cell → FeedbackVector 경로였다. Source SHA 5c08e9e8dd2ff8372f4310878ebdfbdda19404cb5355ca6be8943c09b41c824e는 이번에 주입한 계측 read 함수 전체 소스의 SHA와 일치한다. AllocationSite/Map/DescriptorArray 등의 관련 metadata도 확인했다. 실제 행 데이터나 사용자 Map 항목으로 해석하지 않는다.

이 계측 패치/read 호출을 제거하면 주 카운터 3회는 0B, 0B, +4B였다. 별도 bare heap 진단은 +16B이며 ReactDOM performWorkOnRootViaSchedulerTask의 FeedbackVector에 연결된 LoadHandler 1개(+16B)로 확인됐다. 별도 진단의 +16B와 주 카운터 +4B가 같은 객체라는 증거는 없으므로 +4B를 특정 객체에 단정 귀속하지 않는다. 해당 독립 실행의 FAIL을 보존한다.

## 6. Native 잔여: 방문 이력 및 Window 내부 관리 구조

JIT 비활성 tracked 조건의 native/embedded 증가 +6,872B는 세 번 재현됐다. 별도 snapshot에서는 다음을 확인했다.

- NavigationHistoryEntry: 22 → 50개, +28개/+5,376 native shallow bytes.
- 해당 entries vector backing: +144B.
- Window가 보유한 C++ ContextLifecycleObserver 관리용 hash backing: 개수 증가 없이 용량 +2,048B.
- 같은 Window의 observer registry vector backing: 개수 증가 없이 +632B.
- ElementDataCache/관련 backing/ShareableElementData는 총 -1,328B. 이 감소로 위 양의 항목을 통과시키지 않는다.

보존 경로는 Window → Navigation → entries vector → NavigationHistoryEntry 및 Window → execution context registry backing이다. 여기의 ContextLifecycleObserver는 JS ResizeObserver/MutationObserver와 별개인 Chromium C++ 내부 구조다.

동일 동작에서 pushState를 replaceState로 바꾼 독립 대조에서는 history 객체가 2개로 유지되고 native 증가는 세 번 모두 +1,352B였다. 차이 +5,520B는 이력 객체 +5,376B와 vector +144B에 일치했다. 나머지 +1,352B도 snapshot에서 Window registry backing +2,680B와 ElementData 계열 -1,328B로 연결됐다. 이는 raw counter와 별도로 각 snapshot 내부를 합산한 native-class balance이며 JS heap 또는 RSS와 합산하지 않았다. class 비교에는 사라진 클래스도 포함하는 union을 사용했다(native-balances.json).

Native 내부 구조의 모든 allocator 경로/무기한 상한을 입증한 것은 아니다. 브라우저 내부 귀속이라는 이유로 FAIL을 PASS로 바꾸지 않는다.

## 7. 3,000회 확장

각 조건은 별도 새 브라우저에서 1회씩 수행했다. 아래는 baseline 대비 JS heap 차이(bytes)다.

| checkpoint | 정상 JIT + 계측 | JIT 비활성 + 계측 제외 |
| --- | ---: | ---: |
| baseline | 0 | 0 |
| cycle-10 | 34,132 | 0 |
| cycle-50 | 91,008 | 0 |
| cycle-100 | 171,864 | 0 |
| cycle-200 | 243,332 | 0 |
| cycle-300 | 432,700 | 0 |
| cycle-600 | 457,540 | 0 |
| cycle-1000 | 465,372 | -12 |
| cycle-2000 | 476,544 | -12 |
| cycle-3000 | 500,932 | -12 |
| final-idle | 500,932 | -12 |

정상 JIT는 300회 이후 증가 속도가 작아졌으나 3,000회에도 양의 증가가 남는다. 완전 수렴/무기한 상한을 주장하지 않는다. JIT 비활성·계측 제외 조건은 중간 양의 증가 없이 최종 -12B였고 history.length는 관찰 범위에서 50으로 유지됐다. 이 한 실행으로 다른 독립 실행의 +4B나 native/RSS FAIL을 지우지 않는다. 장기 실행의 중간 heap snapshot은 없어 3,000회의 모든 클래스별 소유권을 확인한 것은 아니다.

## 8. 앱 객체 및 detached DOM

정상/JIT 비활성 route snapshot에서 Fiber 301/Hook 735, Map 8/Set 12/closure 2,857 및 행/테이블 상태 형태 객체 0은 동일 상태 checkpoint에서 일정했다. 계측 제외의 Set/closure 절대값은 패치 자체가 없어 더 작지만 각 실행 내부에서 일정했다. DOM/document/listener의 반복 증가는 없었고, 계측 패치를 사용한 조건의 JS observer/timer/RAF도 일정했다. 계측 패치를 제거한 bare 조건의 observer/timer 카운터는 미계측이며 0으로 대체하지 않았다.

raw CDP snapshot에는 baseline부터 detached div 1개가 일정하게 있었다. CSSStyleDeclaration → div 경로와 ReactDOM 모듈의 document.createElement('div').style feature detection 코드로 연결했다(react-dom-client.production.js:2273). 이를 0으로 보고하거나 반복 누적으로 오인하지 않는다. 이전 Playwright 실행과 객체 ID/절대 개수를 결합하지 않았다.

## 8a. 개발 모드 추가분: React UserTiming

Playwright 없는 같은 빈 사이트의 개발 모드도 별도 heap 진단 1회/300회로 재확인했다. PerformanceMeasure는 baseline 97개 → 2,555개(+2,458), native shallow bytes는 13,192 → 347,480(+334,288)이었다. 생성 당시의 최초 8개 호출 스택을 제한 수집하여 React 개발 런타임 prepareFreshStack 및 logComponentTrigger로 연결했다. 보존 경로는 Performance → UserTiming → PerformanceEntry vector다.

호출 스택 수집 wrapper는 이 진단에만 존재하며 초기 8개의 문자열만 저장한다. 이 실행의 수치를 주 3회 counter와 합치거나 production과 차감하지 않는다. 개발 모드의 추가 UserTiming 누적도 계측 경로로 확인됐으며, 해당 옵션 또는 clearMeasures를 제품에 적용하지 않았다. raw: dev-diagnostic/dev-tracked-1-heap/result.json.

## 9. 검증 상태, 실패 및 한계

- 주요 조건당 3회 재현, 별도 heap 56개, compiler 로그와 동일 bundle source map, source/build hash 및 DOM 범위 검사를 수행했다.
- 원시 증거: ../.local/playground-shell-cause-20261026/summary.json, 각 result.json/retainers.json, compiler-sources.json, native-balances.json, final-verification.json.
- 초기 smoke의 재사용 scriptId 가정, 첫 pilot의 navigation throttling, 첫 장기 실행의 60초 command watchdog은 진단 도구/실행 조건 오류였다. 실패 raw를 보존하고 집계에서 제외했다. 수정 후 새 브라우저/label로 실행했다. 동작·warmup·기준값을 늘리거나 재설정하지 않았다.
- bare-control 마지막 실행 말미와 history-replace 첫 실행 초반은 별도 브라우저로 일부 겹쳤다. 이 구간의 RSS 차이를 인과적 바이트 배분에 사용하지 않았다.
- 통과한 진단 실행 조건/자료 무결성과, 메모리 증가 기준 FAIL을 구분한다. +4B, 여러 native/RSS 증가와 정상 JIT의 장기 증가가 남으므로 전체 무누수 PASS/제품 결함 해결로 보고하지 않는다.
- RSS의 allocator별 귀속, 다른 브라우저, 실제 검색 입력/locale 변경, 장시간 모든 workload의 상한, 모든 독립 실행의 세부 heap 원인은 미검증이다.
- 제품 src/example/의존성/공식 memory gate를 수정하지 않았으므로 기존 npm run verify / npm run test:perf 전체는 이번 진단에서 재실행하지 않았다. controller syntax·빈 DOM·주입 모듈·완료 횟수·원시 입력 hash·비교 산식을 별도로 검증했다.

## 변경 범위 및 조치

진단 도구/대조군/원시 증거는 ignored ../.local/playground-shell-cause-20261026/ 아래에만 추가했다. 본 보고서를 새로 작성하고 이전 껍데기 보고서에서 연결했다. 실제 Playground/라이브러리 코드, 공개 동작, dependency, 원격 저장소는 변경하지 않았다.

이번 증거로 Playground 앱의 참조 해제 누락을 고치는 제품 패치를 만들 근거는 없다. JIT 비활성/측정기 제거/history replace는 원인 분리용 조건이며 production 수정안이 아니다. 기준을 완화하지 않고 증가 검출 FAIL과 앱 결함 귀속을 분리하여 유지한다.
