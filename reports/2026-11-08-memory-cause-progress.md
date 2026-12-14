# 2026-11-08 메모리 원인 조사 진행 보고

현재 SDK 판단 갱신: 2026-11-08T14:54:03.750105+00:00. **검증한 테이블 수명 경로는 해제 확인·누수 미검출·추가 SDK 수정 불필요**이며 해당 범위는 SDK 누수 결함 목록에서 제외한다. [SDK 판정표](2026-11-08-sdk-retention-status.md)와 [소유 주체별 조치 계획](2026-11-08-memory-owner-action-plan.md)을 우선 참조한다. 아래 정식56개 수치 FAIL과 역사적 조사 기록은 별도 보존하며, 전체 수치 원인 분류의 완료를 뜻하지 않는다.

현재 상태: **목표 active·원인 조사 진행 중**. 최신 개발 29개·배포 27개, 합계 56개 수치 FAIL과 과거 28개 기록을 보존한다. 아래는 조사 시점별 기록이며 후속 결과가 앞선 다음 단계 메모보다 우선한다.

- 현재 대표 진단의 한정 해제 관측을56개 원래 실행행 중54개에 연결했다.54개 정식 독립 실행의 PASS를 뜻하지 않는다.모든56개 수치 FAIL과 과거28개 기록은 유지한다.
- 최신 추가 근거: 배포 SPA이동H19·배포 비가상 스크롤H21·개발Basic 두workloadH22의 실제SDK객체 해제·tier의존 코드/직접metadata·문서cache/Sidebar render 소유 경로를확인했다. H20의워밍업오류는원시보존후H21에서보완했다.
- Astra/high 독립 리뷰: H18/H19, H20의수정된한정해석, H21의원래워밍업·수명·문서cache/Sidebar소유와H22의새개발mode연결을수용했다. 이미확인한도구/동일source검토는SHA범위에서재사용했다.
- 추가 SDK 수정: 관측한 종료 객체·등록/직접collection에서는근거없음. SDK전체무누수·모든cache/자원·정식PASS를주장하지않는다.
- 역사적 PASS 전환: 수치전환은확인했으나과거heap/trace/전체HTTP기록부재로당시정확한tier/debug/root원인은복구할수없다. 완료조건에서임의삭제하지않고현재조사와분리한다.
- 다음 직접관측우선군: legacy2개행의현재소스·보유경로공백. 활성기능mode공백은H23한정관측으로보완했다. 다른mode/workload결과로자동종결하지않는다.


## 목표 및 범위

승인된3214자 조사 프롬프트를 실제Goal active로 등록했다. 원인 확정·수정계획까지만 수행하며 정식SDK/Playground/테스트계약·버전·릴리즈는 변경하지 않는다. Main기반HEAD1957475,Vue3와기존작업을보존했다. 실제global_architect 역할(Astra/high 설정)을분석·실험설계에투입했다. 별도backend모델telemetry는노출되지않는다.

## 실패 목록

| 구분 | 개발 FAIL 실행 수 | 배포 FAIL 실행 수 | 상태 |
| --- | ---: | ---: | --- |
| 10만 행 가상 스크롤 | 3 | 3 | 개발·배포 대응 진단의 행/모델 해제·tier 코드군 및 최소SPA 대조 확인; 역사적 PASS 전환 자료 부족은 별도 보존 |
| 나머지 시나리오 | 26 | 24 | 과거 소유 경로 증거의 조건 재사용 검토·실패별 조사 계속 |

합계56은 실행 실패 기록 수이며 제품결함56개를뜻하지않는다. 과거28 FAIL은별도보존한다. 모든원시값·실패시점·각실행ID의표는 `.local/memory-cause-20261108/progress.md`와`progress.csv`,체크포인트전체는`inventory.json`에기록했다. 전체행원인이확정된최종보고가아니다.

## 현재 확인된 사실

| 항목 | 관측 증거 | 확인한 범위·수정계획 판단 |
| --- | --- | --- |
| 대용량 원본 행·모델 수명 | 별도 개발진단에서 mounted 숫자ID행100000/고유ID100000/배열필드모델2 → Unmount 후모두0. 보유양성·해제대조통과 | 해당shape·모델predicate 해제확인. 모든SDK객체·폐쇄변수·전체6정식프로필판정을대체하지않음 |
| 남은 수명표식 배열1개 | Window.ReactRefresh.allFamiliesByID→BodyFeature.context.componentLargeVirtualItems;Item1/item-1등정적설정,소스BodyFeature.tsx18–21 | SDK종료모델이나10만행이아닌모듈설정의보유경로확인. 배열삭제를누수수정으로제안하지않음 |
| 코드와직접deopt메타데이터 | 같은154개JS응답·같은서버·런타임에서기본Code186→338(+152),제한arm은전단계0. 직접연결·중복제거metadata804→1474,제한arm0;BASELINE존재 | 특정계열optimizing-tier의존성확정. 전체JSHeap바이트분해·SDK누수량·정식PASS아님. JIT제한을제품수정으로반영하지않음 |
| 코드source소유자 | 양arm52개Script원문을HTTP·inlineHTML·post-snapshotDebugger·설치Playwright의표준AST리터럴로전부연결 | ReactDOM뿐아니라SDK실행함수·Playwright주입코드가포함됨. SDK코드메모리기여0이라고표현하지않음 |

## 진단 체계에서 별도로 확인한 문제

| 문제 | 확정 근거 | 처리·계획 |
| --- | --- | --- |
| H1변경전후대조의추가차이 | Vite서버재시작에따른dependency query/body 및client websocket token 차이 | 순수3파일인과비교INVALID보존. 개별행·모델수명증거와구분. 같은가설재실험않음. H2는단일공통서버/noDiscovery/13deps/Node두차례HTTP·cachefreeze로교란차단 |
| snapshot sourceSHA의가짜drift | ReactRouter HTTP원문SHA=실제Debugger원문SHA. snapshot에서만9개비BMP코드포인트상위비트손실이관찰됨 | 실제HTTP변경과구별. 원시두SHA·문자위치·loss관계보존. 일반정규화로차이를지우지않고직접Debugger/HTTP대응으로검증하는계획 |
| HTML사전요청404 | 진단준비코드가HTML에Sec-Fetch-Dest:script전송;ViteindexHtmlMiddleware가script를제외 | 준비실패로그보존·document헤더로교정. 발생시브라우저0. 정식Playground결함으로분류하지않음 |

## 회차 상한 및 다음 단계

H1은브라우저2회/실행72.414초이며인과비교무효를보존했다. H2는브라우저2회/기록된실행160.584초였으나, 준비기록부터후속원인결론까지시간은1965.608초로30분상한을165.608초초과했다. 시간준수라고보고하지않으며원시증거와절차위반을함께보존한다. 다음회차는준비시점에deadline을고정하고수집·snapshot별분석·원문대응을자동파이프라인으로제한한다.

다음가설은같은BodyFeature의데이터/props/callback생성을유지한최소실제SPA에서실제SDK와SDK-free중립React renderer를비교하는것이다. SDK없는군에SDK모델/root를흉내내지않으며두군각100000행입력·동일physicalscrollcap1500000·실제SPA이탈을검증한다. 배포모드원인을개발진단에서자동전이하지않는다. 나머지50개실행도분리조사를계속한다.

정식수치기준2%·warmup10·독립3×300·중간FAIL은유지했다. 정식코드수정0·외부쓰기0이며현재목표는active·미완료다. 수정위치와최소계획의최종통합Astra독립리뷰는남아있다.

근거:`.local/memory-cause-20261108/`의goal/inventory/frozen-inputs,round01/02의원시result·snapshot·각phase분석·source-bridge·conclusion·실패로그.

## 최소 실제 SPA 대조군 검증 결과

H3의 2회는 viewport 높이가 목표 445px과 다른 443px이어서 무효로 보존했다. H4에서 진단용 CSS의 flex/border 규칙을 이전/신규/이전/신규 순으로 되돌렸을 때 실제 SDK viewport가 443/445/443/445px으로 재현됐다. 원인은 진단용 CSS의 내부 flex viewport 크기 계약이다. 외부 테이블 frame은 실제로 500px을 유지했으며 `height:auto` 선언은 관측상 적용되지 않았다. SDK 또는 정식 Playground 결함 수정으로 분류하지 않는다.

H4는 별도 Chromium 2회와 자동 분석을 준비 시점부터 263.492초에 완료했다. 양성 강한 보유 1개 검출과 해제 후 0개 대조를 양쪽에서 통과했다. 원래 BodyFeature 소스를 동일하게 사용하고 SDK import 경계만 실제 SDK/중립 React renderer로 구분했다. 공통 실제 JS 응답 16개가 같고 React 대조군의 SDK JS 모듈은 0개다. 두 군 모두 mounted 입력 행 100000개·고유 ID 100000개 → Unmount 후 0개이며 SDK 모델은 2개 → 0개, 중립군은 0개다.

Unmount 후 남은 InstructionStream 증가는 SDK 군 320672B, 중립군 314560B다. 실제 Script 원문과 연결한 SDK 군 코드에는 React 187200B, Playwright 66208B, SDK 27680B 등의 instruction 증가가 포함됐다. 이는 SDK 실행 코드의 메모리 기여가 있다는 뜻이며, 종료된 SDK 모델·행이 누수됐다는 뜻은 아니다. 중립군도 React·Playwright 코드가 증가했다. 두 군 차이를 SDK 누수량으로 차감하지 않는다. 이 값은 진단 snapshot의 코드 self-size이며 정식 JSHeap 증가량과 동일한 양으로 취급하지 않는다.

이 진단은 지정한 행·모델 predicate와 실행 코드에 한정한다. 모든 SDK 내부 자원·캐시·배포 모드 또는 최신 56개 FAIL의 원인이 확정됐다는 판정은 하지 않는다. 정식 수치 FAIL은 유지하며, 배포 모드 번들의 실제 함수 위치와 원본 소유 소스를 연결하는 후속 조사를 진행한다. 근거는 `round-04/conclusion.json`, `bounded-conclusion.json`, 각 arm 원시 result·snapshot·분석·source-bridge다.

## 배포 대용량 원인 분리 결과

H5는 기존 production 산출물을 재빌드하지 않고 제공했다. 원래 정식 실행 manifest와 현재 산출물 전체 SHA를 비교했고 실제 main JS HTTP 응답도 양쪽에서 같았다. 별도 디렉터리의 hidden sourcemap 빌드 main·worker 코드 SHA도 기존 번들과 정확히 일치했다. map의 원본 source content와 현재 소스 SHA를 확인해 함수 위치에 연결했다.

| 비교 | 기본 V8 | optimizing tier 제한 진단 |
| --- | ---: | ---: |
| free 기준 → 최종 Code/deopt 계열 수 | 129 → 249 | 0 → 0 |
| 해당 instruction stream 크기 | 189664 → 378432B | 0 → 0B |
| mounted 입력 행·고유 ID | 100000·100000 | 100000·100000 |
| mounted 실제 모델 → free 모델 | 2 → 0 | 2 → 0 |
| free JSHeap 기준 → 최종 | 7086592 → 7440448B | 7010768 → 7029632B |

마지막 JSHeap 행은 진단 관측값이다. 제한 flag를 제품 수정이나 정식 PASS로 사용하지 않는다. default 최종 960개 Code 중 403개에 직접 살아 있는 closure entry 위치가 있었으며, 그 위치만 원본 SDK·React 등의 파일에 연결했다. 나머지를 함수명으로 추측하지 않았다. inlining된 다른 모듈의 코드까지 entry 소유자에게 독점 귀속하지 않는다.

이 배포 바이트·대용량 시나리오에서 특정 Code/deopt 계열의 optimizing-tier 의존성은 확인됐다. SDK 종료 행·모델의 반복 보유는 관찰되지 않았다. SDK 전체 자원 또는 원래 정식 3회 각각의 전체 힙 원인 확정을 대체하지 않는다. 준비부터 수집·분석 파이프라인까지 256.226초, 새 브라우저 2회, 보유/해제 양성 대조와 원문 대응 모두 통과했다. 원시 증거는 `round-05/`에 보존했다.

## 최신 개발 컬럼 그룹 분리 결과

H6는 현재 개발 소스·동일 실제 JS·원본 300회 workload를 사용한 2회 진단이다. SDK 모델은 mounted 2개 → free 0개였고, 기본 Code/deopt 계열은 258 → 578개, instruction은 392288 → 991072B였다. 제한군에서는 해당 계열이 모든 단계 0개였다. 지정한 코드 계열의 tier 의존성은 현재 조건에서도 확인했다.

React 개발 metadata는 클래스 이름만으로 분류하지 않았다. 실제 강한 경로의 `_debugStack`·`_debugTask`와 설치된 react-jsx-dev-runtime 전체 원문이 실제 dependency map과 일치함을 확인했다. mounted 기준 시 양군 각각 debug Error 3840개·task 3840개였고, mounted300에서 기본군은 각각 344개, 제한군은 3840개였다. free 최종은 각각 750개와 756개였다. 확인한 경로의 ephemeron 미해결은 0개다.

**이번 진단은 기존 mounted 16–18% 증가를 재현하지 않았다.** 진단의 기본 mounted 기준 힙은 22008096B로, mounted300의 20532460B보다 이미 높았다. 진단 snapshot이 있는 실행을 원래 counter 수치 판정과 혼합하지 않는다. 따라서 기존 3건의 mounted FAIL 원인을 모두 확정했다고 처리하지 않는다. 확인된 모델 해제·코드 계열·debug 경로를 보강 증거로 기록하고, 해당 FAIL 단계와의 남은 연결을 별도로 남긴다.

준비부터 소유 경로 후속 분석까지 436.191초, 브라우저 2회다. SDK cleanup 패치·React private override·V8 flag 제품 반영은 근거가 없어 제안하지 않는다. 수치 FAIL과 출시 보류는 유지된다. 다음은 기존 일반 스크롤 tier 실험 반복보다, 현재 배포 조건의 pending 요청·여러 table 등록·Portal처럼 고유한 정리 책임의 공백을 우선 조사한다.

## 배포 pending 요청·늦은 완료 검증

H7는 고정된 production 번들에서 초기 요청·재조회·Lazy 요청을 조작했다. 두 실행 각각 고정 워밍업을 포함한 310회 조작, 요청 1550개, 취소 930개를 관찰했다. 매 조작에서 실제 ERR_ABORTED 이후 늦은 응답을 전달하고 요청 5개 전부 종료됐으며, 취소 순서는 `[true,false,true,false,true]`였다. 이 집계는 조작 외 baseline 준비 요청 1개를 포함하지 않는다.

mounted 초기 pending 모델 1개 → free 모델 0개를 양쪽에서 확인했다. snapshot의 모든 native AbortController·AbortSignal을 검사했고, 기준 free와 최종 free의 ID 집합이 일치했다. 중간 pending 요청의 추가 native 객체는 최종 snapshot에 없었다. 남은 controller 1개는 클래스 수만 보고 무시하지 않았다. 양쪽 모두 실제 `FiberRoot.current.memoizedState.cache.controller`와 동일 객체임을 확인했으며, 정확히 일치하는 hidden map의 ReactDOM production 원문 `createCache`(3337행)와 연결했다. 해당 객체는 종료된 SDK 요청 controller가 아니다.

기본 Code/deopt는 254→481개·instruction 360032→797600B였고, 제한군은 전 단계 0개였다. 보유/해제 양성 대조·같은 실제 HTTP·원본 소스 대응을 통과했다. 이 증거는 해당 요청 계약·관측 모델·native 객체·코드 계열에 한정하며 모든 callback/SDK store를 포함한 전체 무누수나 정식 FAIL 해제를 뜻하지 않는다. 근거는 `round-07/`의 원시 result·snapshot·분석·abort-owners·remaining-cache-identity·bounded-conclusion이다.

## 과거 증거와 현재 소스의 연결

과거 counter 입력 260개 중 현재 SHA가 같은 것은 253개다. SDK 입력 85개는 모두 같고 SDK 변경은 0개다. 다른 7개는 Playground 3개 파일, playwright.config, memory-runtime, memory-sustained, theme-playground spec이다. 새로 수집하는 입력 15개도 별도 기록했다. 따라서 과거와 현재가 Playground 3개 파일만 다른 완전 동일 실행이라고 주장하지 않는다. 수명 계약의 재사용과 실제 HTTP·렌더 횟수·React sampling 시점의 동일성은 구별한다. 근거는 `prior-source-bridge.json`이다.

## 현재 개발 owner stack 인과 대조

H8는 V8 기본 설정을 양쪽에 유지하고 React private counter에만 진단용 억제/복원을 적용했다. 둘 다 원래 값 744에서 같은 getter(10001)/무시 setter를 설치했으며, 복원군은 기존 data descriptor로 되돌렸다. 실제 프로젝트 HTTP 바이트는 같았다.

| actual 강한 경로로 분류한 debug Error/task 각각의 수 | 억제군 | 원래 설정 복원군 |
| --- | ---: | ---: |
| free 기준 | 344 | 750 |
| mounted 기준 | 344 | 3840 |
| mounted 300 | 344 | 344 |
| 최종 free | 344 | 750 |

과거에 생성된 껍데기 metadata가 억제 후에도 남을 수 있으므로 억제군을 0으로 요구하지 않았다. 새로운 기능 렌더의 metadata 계열이 sampling counter에 의존한다는 예측과 실제 경로가 일치했다. 설치된 React JSX의 10000회 threshold·ReactDOM의 1000ms 이후 렌더 시작 시 reset 소스가 확인됐다. 단, reset 순간을 계측해 개별 Error 생성 시각까지 입증한 것은 아니다. 모델은 양군 2개 mounted → 0개 free였다.

이 제어는 해당 개발 debug 계열의 인과 진단이며 SDK 수정이나 정식 PASS를 위한 우회가 아니다. 원래 mounted 16–18%의 전체 증가량을 소급 귀속하거나 FAIL을 해제하지 않는다. H7/H8의 새 한정 결론은 별도 실제 Astra/high 독립 리뷰 중이다. 전체 목표의 모든 실패 원인·수정계획이 완료됐다는 의미는 아니다.

## H7/H8 독립 리뷰 반영

실제 `global_integrator` 역할(Astra/high 설정)의 읽기 전용 독립 리뷰가 H7/H8의 한정 주장을 수용했다. 별도 backend 모델 telemetry는 노출되지 않는다. 리뷰는 새 브라우저나 코드 변경 없이 source·실제 HTTP inline map·metadata·native current cache 동일성·ID를 확인했다.

H8 원시 protocol.comparison에 남아 있던 optimizing-tier 전용 비교 문구는 잘못된 기록이다. 실제 개입은 owner-stack descriptor 억제/복원이고 launch flags는 양쪽 `[]`다. 실행된 driver와 원시 result SHA는 보존하고 `round-08/protocol-erratum.json`에 해석 보정을 남겼다. `scrollCycles`라는 복사된 필드는 기능 workload 300회를 가리키며 스크롤 300회로 해석하지 않는다. 전체 실제 브라우저 command line은 CDP 조회 실패로 독립 확인하지 못했다.

억제군 debug Error/task 344개의 ID 집합은 네 시점에 같았다. 복원군 free 750개와 final 750개는 수량만 같고 각각 406개가 교체되며 공통은 344개다. 같은 수량을 같은 객체 복귀로 해석하지 않는다. React의 1초 조건은 주기 타이머가 아니라 해당 렌더 준비 경로의 경과 시간 조건이다.

리뷰 근거는 `.local/memory-cause-20261108/independent-review-h7-h8.json`에 기록했다. 정식 56개 원시 SHA와 기존 감사 파일 SHA를 다시 확인했고 모두 보존됐다. tracked SDK·Playground·테스트 계약 변경은 없다. 전체 원인·수정계획 및 출시 목표는 완료 처리하지 않았다.

## 현재 cross-table 등록·gesture 종료 결과

H9는 현재 개발·배포 각각 원래 warmup10과 300회·회당 3종 held gesture를 수행했다. 두 mode 모두 모델 4개·coordinator state 2개가 활성 상태에서 확인됐고, 세 종류의 실제 SPA 종료 직후 **물리적 pointer-up 전에** 모두 0개였다. state/options/registry/get/register/onTransfer/scope Map/table Map/registration Set/getSnapshot 등 28개 실제 객체 ID도 각 종료 snapshot과 최종 free에 없었다. get/register는 SDK 소스, onTransfer는 CrossTableDragFeature 소비자 소스에 연결됐다.

SDK module WeakMap 자체는 유지된다. backing은 148→276B로 128B 커졌으나 최종 conditional pair는 모두 Hole이며 실제 state·registration 값은 없다. `weakNonHoleEdges`는 활성에서도 0이므로 live entry 수로 사용하지 않았다. 이 backing은 실제 SDK 관련 VM footprint다. 불필요한 live 등록 데이터 누수와 구분하며 장기 상한·SDK 메모리 기여 0을 주장하지 않는다. global WeakMap을 교체하면 살아 있는 소비자 coordinator의 options 계약을 깨므로 cleanup 수정으로 제안하지 않는다.

표시된 SDK DOM subset은 373→0, native RO는 4→0이었다. 처음 키워드 검색에 잡혔던 logo img/favicon 두 개는 source/data attribute 분류로 제외했고 이전 분석과 원시 snapshot을 보존했다. 전체 private 세대·모든 DOM의 보편적 무누수 판정은 아니다. 준비부터 최종 한정 분석까지 1575.96초, 신규 브라우저 2개다.

## pending·visible Tooltip 종료 결과

H10은 원 pending-focus 조작 310회의 click/commit<50ms assertion을 유지했다. 최대 commit은 개발 42.70ms, 배포 6.30ms다. GC와 snapshot은 원 commit 이후에만 수행했으므로 실제 50ms 이내 객체 회수 시각을 증명하지 않는다. 원래 종료 snapshot을 모두 남긴 뒤 추가 visible Tooltip 1회만 별도로 활성화했다.

visible 상태에서 모델 1개·표시된 SDK DOM 427개·native RO 2개·실제 active cell Object 2개가 관찰됐다. 모델/active cell 두 개/anchor/Portal/native RO 두 개/callback 두 개의 9개 ID는 최종 실제 SPA 종료 후 모두 없었다. RO의 native→V8ResizeObserverCallback→closure 경로는 각각 `src/react/cell-tooltip.tsx`, `src/browser/measurements.ts`와 연결됐다. 추가 SDK cleanup 변경 근거는 없다.

남은 anchor/key/ready 형태 Object 한 개는 anchor/key가 모두 native system/Hole이고 실제 AllocationSite.transition_info 경로의 template였다. 실제 DOM tag anchor와 문자열 key를 요구해 분류를 보정했고 원시·이전 분석을 보존했다. 해당 VM template footprint를 실제 셀 보유로 해석하지 않는다. 준비부터 한정 분석까지 1217.20초, 새 브라우저 2개다.

실제 Astra/high 독립 리뷰가 H9/H10의 한정 결론을 수용했다. reviewer는 네 arm의 snapshot 36개 SHA와 helper의 지정 변환만 존재하는지, production HTTP/map JS/source SHA를 직접 대조했다. 전체 56개 원인 종결·정식 수치 PASS·출시 승인은 아니다.

## 자연 mounted 단계 비교와 남은 공백

H11은 중간 snapshot·React 설정 변경 없이 동일 현재 source/runtime에서 독립 endpoint를 비교했다. mounted 기준 endpoint는 JSHeap 21985096B/debug Error 3840개였고, 미리 고정한 mounted100 endpoint는 20104648B/344개였다. 과거의 낮은 기준→높은 mounted 증가 방향은 재현되지 않았다. 억제/복원으로 현상을 강제로 만드는 초기 제안은 Astra 검토에 따라 실행하지 않았다.

현재 확정된 debug metadata 메커니즘과 과거 mounted 16–18% FAIL의 단계 연결은 구분해 유지한다. 같은 비교를 반복하지 않고, H12에서 사전 양성 교정의 App 초기화 전/후 배치라는 새 준비 조건만 분리한다. 양성 교정 자체·추가 GC·경과 시간의 단독 원인으로 확대하지 않으며, 동일 isolate·document 차이·profiler 활성화 시점을 기록한다.

## 자연 17.08% mounted 증가 포착과 원인군 연결

H13은 두 실행 전에 촬영 규칙을 고정했다. A는 mounted 기준을 촬영하고, B는 원래 필수 mounted10/50/100/200/300 중 자기 기준 대비 반올림 없는 증가율이 처음 10%를 초과한 지점에서 촬영한다. 없으면 300 지점 미재현을 기록하는 규칙이다. 10%는 원인 진단의 촬영 조건이며 기존 2% 합격 기준과 다르다. 기준·checkpoint·워밍업을 결과에 맞춰 바꾸지 않았다.

B는 자기 mounted 기준 19445192B에서 mounted200의 22766452B로 **17.080109057292926%** 증가했다. counter 함수 반환 직후 추가 UI·명시적 GC·파일 저장 대기 없이 snapshot을 요청했다. 두 timestamp는 같은 millisecond지만 counter 내부의 metrics/DOM/RSS 전체가 단일 순간이라는 뜻은 아니다.

| 관측 | 독립 기준 A | 자연 peak B |
| --- | ---: | ---: |
| 실제 React debug Error/task 각각 | 344 | 3840 |
| 해당 debug StackFrame | 4236 | 63529 |
| SDK 모델 | 2 | 2 |
| 실제 DOM nodes·표시 행·table root·리스너 | 1947·60·2·675 | 1947·60·2·675 |

실제 `_debugStack/_debugTask` 보유 경로·현재 React JSX 원문과 자연 peak를 연결했다. H8의 억제/복원 인과 control, H6의 tier control과 공통 사전해시 275개 및 runtime·실제 HTTP JSX 원문 SHA가 같음을 Astra 독립 리뷰가 확인했다. **현재 동일 현상에서 React 개발 metadata sampling과 V8 코드/metadata 원인군 연결은 지지된다.** peak의 모델 2개는 실제 FiberRoot.current의 committed hook state/ref.current와 동일 객체임을 추가 자체 검증했다. 종료 해제는 별도 H6/H8 관측에 의존하며 H13은 mounted에서 중단했다.

A의 344개는 별도 프로세스 값이며 B baseline의 metadata 수나 B에서 새로 생성된 객체 수가 아니다. 전체 17.08%를 정확히 바이트 분해한 결과도 아니다. 과거 개발 3개 FAIL에는 현재 대응 현상의 원인군을 근거 있는 재현 추론으로 연결하며, 각 원시 실행의 객체를 직접 확인한 종결로 쓰지 않는다. 모든 원시 수치 FAIL은 유지한다.

B의 실제 완료는 warmup10 + 본 조작199회이며 mounted200 진입·측정 뒤 조작 전에 종료했다. protocol.workloadCycles300은 계획 상한임을 raw·driver 보존과 함께 erratum으로 명시했다. 300회 완료나 정식 독립3×300을 대신하지 않는다.

## 진단 준비 절차의 영향

H12에서 같은 profiler 활성화·같은 origin 단순 HTML·동일 isolate를 확인한 뒤 교정 위치만 달리했다. App 전 교정은 19446504→20106372B(+3.393247444373549%), App 후 교정은 21985584→20089108B(-8.625997835672685%)였다. baseline 객체를 직접 촬영하지 않았으므로 이 차이를 React metadata의 정확한 기여량이나 snapshot·GC 단독 효과로 귀속하지 않는다. 교정 배치 전체의 측정 민감성은 확인됐다.

진단 개선안은 실제 App workload 전 동일 isolate의 별도 단순 문서에서 계측 교정을 마치고, App에 최초 진입한 뒤 모델 등 실제 대상 양성을 추가 확인하는 것이다. 문서가 다르므로 단순 문서 교정을 App 객체의 직접 교정으로 부르지 않는다. 실제 SPA 왕복·고정 warmup10·수치2%·과거 FAIL은 유지한다. 정식 counter는 원래 snapshot을 넣지 않으므로 이 진단 준비 변경으로 기존 FAIL을 무효화하지 않는다.


## 선택·필터 종료 관측 (H14/H15)

현재 개발·배포 각각 원래 warmup10과 300회 workload를 수행한 별도 진단이다. H14는 마지막 range·Meta 선택 gesture에서 실제 모델·imperative handle·공개 method 20개·표시된 DOM·RO·native callback을 연결했다. 402/403개 실제 객체 ID는 물리적 pointer/modifier 해제 전 SPA 종료 snapshot에서 모두 없었다. native wrapper 14개/JS 함수 8개는 Window gesture 4개/3개와 header DOM 10개/5개로 구분된다. 직접 cleanup 근거는 src/index.tsx:4745, header 등록은1424, unmount 호출은1686이다. 다른 sort/column interaction cleanup 참조를 이번 gesture의 직접 근거로 사용하지 않는다.

H15는 열린 custom filter에서 360/361개 실제 모델·표시 DOM·RO·등록 wrapper·함수 ID가 SPA 종료와 최종 snapshot에서 모두 사라졌다. 이벤트 등록 5개는 Window3개와 Document2개이며, RAF1개는 Document animation-controller 경로다. callback 5개는 src/column-filter.tsx의 원문과 연결된다. 남은 v1~v6 여섯 객체는 baseline/final 동일 ID이고 소비자 ValueListFilteringSample의 module sample 배열 경로다. SDK 반복 누적으로 판정하지 않는다.

실제 Astra/high 설정 global_integrator 독립 리뷰가 snapshot36개 SHA·실제 HTTP/inline map·production hidden map·관련 원문 SHA를 확인하고 위 한정 결론을 수용했다. backend 실행 telemetry는 별도로 노출되지 않는다. 두 회차는 각각 신규 브라우저2개, 준비부터 한정 결론까지1075.56초/956.44초다. 추가 SDK cleanup 수정 근거는 확인되지 않았다. 모든 private store·모든300세대·OS clipboard·독립적으로 대기 중인 모든 callback의 무누수를 뜻하지 않는다. 정식56개 FAIL과 원시 증거는 유지한다.


## H16 동일 서버 비교 사전 조건 미충족

같은 Vite 서버에서 세 모듈 원문만 교체하는 사전 비교를 시도했다. 지정 Sidebar의 React memo import 추가는 원문 변경 자체에 따른 차이로 사전 허용했다. 앞선 계획의 useMemo 표기는 잘못됐으며 실제는 memo다. 첫 브라우저 warmup 후 실제 versioned dependency URL이 Node 사전 manifest에 없어서 free 기준 측정 전에 중단했다. 브라우저1개이며 source 비교는 INVALID다. 알려진 파일의 query 없는 응답과 같다고 가정하여 진행하지 않았다. 정식 결과나 이전 FAIL을 변경하지 않았다. 다음 준비는 실제 dependency import graph의 versioned URL을 브라우저 없이 먼저 검증하는 것이다.


## H17 동일 서버에서 최근 Playground 변경의 필요성 검증

H16에서 확인된 versioned dependency URL 목록 누락을 사전 보강했다. 같은 Vite 서버에서 old/current 원문을 교체하고 177개 URL의 응답을 고정했다. 차이는 지정된 DocsSidebar·dataTableOptionGuide·docsRoutes 세 모듈이며 inline map의 sourcesContent도 각 원문과 연결됐다. Sidebar의 memo import에 따른 React import 추가만 사전에 허용했고, 실제 React URL과 HTTP SHA는 두 브라우저에서 같았다. 브라우저 두 개 모두 고정 warmup10·원래300회 가상 스크롤을 수행했다. snapshot·cohort·양성 교정·추가 초기 문서는 사용하지 않았다.

| 소스 조건 | free JS Heap 기준(B) | 최종 안정화(B) | 증가(B) | 반올림하지 않은 증가율(%) | DOM Nodes | 리스너 |
| --- | ---: | ---: | ---: | ---: | --- | --- |
| 이전 세 파일 | 16780016 | 17537936 | 757920 | 4.516801414253717 | 831→831 | 211→211 |
| 현재 세 파일 | 16730960 | 17222524 | 491564 | 2.9380501776347563 | 831→831 | 211→211 |

양쪽 모두 현재 free JS Heap FAIL이므로 최근 세 파일 변경은 이 조건의 FAIL 발생에 필요한 조건이 아니다. 한 pair의 차이를 개선량이나 세 파일 각각의 인과 효과로 주장하지 않는다. 이전 역사적 PASS→최신 FAIL 전환의 원인을 설명하지 않으며 SDK 객체 보유 판정도 하지 않는다. 별도 counter 비교이며 정식56개 FAIL은 유지한다. 독립 리뷰 결과는 별도로 기록한다.

H17 독립 Astra/high 설정 리뷰가 같은 서버·177개 사전 HTTP/154개 실제 script·세 원문 SHA·counter 계약·raw SHA를 확인하고 한정 결론을 수용했다. viewport의 표시 행23개를 전체 페이지 행 수로 해석하지 않는다. 검토 결과는 `.local/memory-cause-20261108/independent-review-h17.json`에 보존했다.


## H18 기존 증거의 재사용 범위

과거 전체 gate의419개 입력을 현재 파일과 직접 비교했다.411개가 같으며 SDK85개는 모두 같다. 차이는 문서 화면3개와 playwright config, memory-runtime, memory-sustained, theme spec, test-reliability contract의5개다. 앞선260개 subset의7개 차이와 구분한다. AST 선언 범위의 원문 SHA도 비교하여 sustained의settle/route/scroll/readCounter 및 legacy spec 전체와 helper가 같음을 확인했다. runtime manifest와 Chrome 버전도 과거virtual PASS/현재FAIL 기록에서 같았다.

변경된 orchestration에는 기준값 직전 HTTP 수집 완료 대기가 포함된다. 함수 원문과 동작 순서가 같아도 시간·React sampling·V8 tier 상태가 같다는 증거는 아니다. Astra/high 설정 architect 검토에 따라 같은 소스의 특정 객체군·보유 경로·소유/정리 구현·기존 반증 메커니즘만 재사용한다. 과거 수치나 객체 증가량을 현재 값으로 복사하거나 현재 전체FAIL 원인으로 승격하지 않는다.

가장 명확한 현재 공백인 배포route-unmount를H19에서 우선 보완한다. 정확히 같은 배포 번들의 기본 실행과optimizing tier 제한 실행에서 원래300회SPA이동을 수행하고, SDK모델·직접lexical collection·표시DOM 해제와 코드/직접metadata 보유를 함께 확인한다. 정식56FAIL은 유지한다.


## H19 현재 배포 SPA 이동의 원인군과 해제 검증

같은 배포 번들·Basic30행·warmup10·실제SPA300회에서 기본 실행과optimizing tier 제한 실행을 비교했다. 양쪽932×257px·scrollHeight1080·표시행30·BODY focus가 같았다. App 전에 같은 origin 단순 문서에서 보유1/해제0을 확인하고 같은 isolate에서 실제 모델 양성을 확인했다. 원래counter와 별도 실행이며 snapshot이 개입했다.

| 항목 | 기본 실행 | tier 제한 진단 |
| --- | --- | --- |
| free JS Heap 기준→최종(B) | 7349264→7944656(+595392) | 7181704→7192580(+10876) |
| mounted 기준→300(B) | 7687240→8323928(+636688) | 7497460→7504328(+6868) |
| optimizing Code free | 170→378 | 0→0 |
| optimizing Code mounted | 181→404 | 0→0 |
| 모델·표시SDK DOM·nativeRO·SDK native event wrapper | 1·248·1·6→모두0 | 1·248·1·6→모두0 |

각 mounted 두 단계의293개 실제 객체ID(모델·표시DOM·RO·활성직접collection34·native wrapper6·함수3)는 최종 전체heap에 모두 없다. mappedSDK 함수 lexical context에 연결된 직접collection81개는 기준/최종 같은ID다. 전부SDK소유라는 뜻은 아니다.80개는 관측backing reference edge 집합도 같았다. 유일한 차이인WeakSet은AST+hidden map+전체원문SHA로src/index.tsx:1417의cominsColumnPlaceholderNativeBoundaries에 연결됐다. backing은148→532B와276→532B이며 최종 기록pair는모두Hole이다.384/256B의실제SDK footprint는 지우지 않았고 장기상한을 주장하지 않는다.

실제 main 번들과 hidden-map 생성번들 바이트가 같고 map163개 원문이 현재SHA와 일치한다. 확인된4개script의source 연결은해결됐으나 OTHER Code106개는source미해결로남고수량증가는없다. 실제commandline회수는양쪽실패했으며driver launch설정과관측된deopt0으로개입을지지한다. CDP로실행인자까지회수했다고표현하지않는다.

Astra/high 설정독립리뷰가12snapshot·2result·원래route3rawSHA와293ID의최종부재를검토하고한정결론을수용했다. 신규browser2개·준비부터한정결론480.19초다. 현재같은현상의V8코드/직접metadata기전은확인했으며관측경로의추가SDK cleanup 수정근거는없다. WeakSet을강제교체하면dedup계약을깨고native등록이중복될수있으므로제안하지않는다. 현재대표재현의기전을원래3개프로필전체바이트소급판정이나정식PASS·다른workload종결로확대하지않는다.

## 과거 PASS 전환 증거의 한계

Astra architect가과거27개counter폴더와virtual3개의빈heapFiles,실제cold/warmoptimizedmetadata·entry·scriptsSHA동일성을확인했다. cold계측도입증가량은6회모두498712B다. 현재−과거free기준차이는−351208/−317548/−340204B이고final차이는+218664/+227292/+231452B다. 기준하락과종료값상승이함께있어분모차이만으로설명되지않는다. 이는산술이며객체귀속량이아니다.

과거counter에는heap·trace·HTTP전체원문이없어당시tier/debug/root상태를복구할수없다. 이항목은전환확인·원인식별불가(과거실행상태기록부족)로보존하며목표완료조건에서임의삭제하지않는다. 원래독립artifact가발견될때만역사분기를재개한다. 현재미종결객체군조사는계속한다.


## H20 워밍업 오류 보존과 H21 원래 계약 보완

H20은 비가상 스크롤 본 측정300회의 fraction은 맞았지만 warmup 호출에 반복 index를 전달하지 않아10회 모두0.5→0이었다. 독립 리뷰가 이를 발견했다. 양 arm의 동일조건 tier대조·관측해제는 유효하나 원 counter의 정확한 warmup과 같다는 주장은 제외했다. 원시driver/result/snapshot과부분결론은보존하고protocol-erratum.json에기록했다. 이 실행의OTHER Code미해결은105개다. 동일한 모델 수명의 두 mounted 관측 시점을 다른세대로 표현한문구도정정했다.

H21은cycle(i)를 전달해원래워밍업을보완했다. AST에서원 helper의fraction표현식을추출해warmup0~9및main1~300의모든값과실제driver표현식을대조했고모두같았다. 다른실행로직은변경하지않았다. 같은배포번들·Basic30행·300회비가상스크롤과최종실제SPA종료를수행했다.

| 항목 | 기본 실행 | tier 제한 진단 |
| --- | --- | --- |
| free JS Heap 기준→최종(B) | 6823800→7232628(+408828) | 6825408→6876016(+50608) |
| mounted 기준→300(B) | 7220488→7601464(+380976) | 7169348→7170168(+820) |
| optimizing Code free | 102→227 | 0→0 |
| optimizing Code mounted | 123→249 | 0→0 |
| 관측 모델·표시SDK DOM·nativeRO·SDK native wrapper | 1·248·1·6→모두0 | 1·248·1·6→모두0 |

각 mounted 시점의293개ID, 동일테이블수명에서두시점합집합295개/arm모두최종전체heap에없었다. 연결된직접collection81개는ID와관측backing reference가같았으며WeakSet도52→52B였다. 모든SDK소유collection/모든primitive값을조사했다는뜻은아니다. OTHER Code105개source미해결과실제commandline회수실패를명시한다. H19도구·동일main/map의검토를재사용하고새12snapshot·2resultSHA와새warmup조건·ID해제를Astra독립리뷰가확인했다. core한정결론은준비부터333.76초,신규browser2개다. 정식56FAIL을변경하지않는다.

## 현재 production 문서 캐시·Sidebar 소유 경로

H21의기준/최종snapshot에서실제getLocalizedGuideEntry함수의contextbinding과컴파일별칭을전체원문SHA로연결했다. 영어entry의own-property/array-element문서data291개ID(Object97+Array7+string187)는최종에도같고한국어binding은undefined다. 최초분석이frozenArray내부elements를순회하지않은부분3-node결과였음을보존했고,최종분석과독립추출은291개로일치했다. prototype·모든내부backing·다른locale까지의증거로확대하지않는다.

Sidebar의matching{groups}props는각시점3개다. 하나는실제root.current트리의Sidebar.memoizedProps다. 나머지둘은실제current hostFiber및직접paired alternate의memoizedProps→children[1]→ReactElement.props→children[0]→ReactElement.props경로에있다. stablememoizedProps와groups배열ID는같고,기준의두render wrapperID는최종전체heap에없다. V1의미분류두객체는보존하고실제edge로분류공백을보완했다. Astra의별도새범위리뷰가root.current/stateNode역참조·양방향alternate pair·raw edge와wrapper해제를확인했다. 현재production plain조건의render소유판정이며개발모드·모든Sidebar내부·모든alternate·모든상태전이의무누수주장은아니다.

관측경로의추가SDK cleanup·문서cache삭제수정근거는없다. 진단워밍업오류는보완했고기존library/Playground/정식테스트코드는변경하지않았다. 남은개발Basic/SPA·legacy·모드별공백과역사전환미식별은목표에유지한다.


## H22 현재 개발 모드 Basic 스크롤·SPA 이동

같은 현재 개발 서버에서 기본 비가상 스크롤과 실제 SPA 이동을 각각 새 브라우저로 수행했다. 각 실행은 원래 warmup10·본 측정300회이며, 실행 전에 AST로 인덱스 전달·스크롤 위치·워크로드별 이동 순서를 확인했다. 두 workload는 별도 관측이며, 서로의 수치 차이를 효과 비교로 사용하지 않았다.

| 관측 | 비가상 스크롤 | SPA 이동 |
| --- | --- | --- |
| free JS Heap 기준→최종(B) | 16671744→17246600(+574856) | 17322944→18112644(+789700) |
| mounted 기준→300(B) | 17934452→18491920(+557468) | 18528264→18942816(+414552) |
| Code/deopt family free | 150→310 | 232→483 |
| Code/deopt family mounted | 174→341 | 248→508 |
| 모델·표시SDK DOM·nativeRO·native callback wrapper | 1·248·1·6→모두0 | 1·248·1·6→모두0 |
| 직접 collection | 4→42→4 | 4→42→4 |

각 mounted 시점의297개 실제ID는 최종 전체heap에 없다. SDK전역 직접collection4개는 같은ID이며, 선언 소유파일·실제 lexical context·HTTP본문/inline원문/현재파일 SHA를 연결했다. 스크롤은 모든관측backing reference가같다. SPA의WeakSet만276→532B이며 최종기록pair는Hole이다. +256B SDK footprint는 보존하며 장기capacity상한을 주장하지 않는다.

현재 코드 증가의 source/root를 확인했다. 기존 같은V8/소스의인과 대조는 그기전 범위에서만 재사용하며 이번 두실행을새 tier대조로표현하지않는다. React `_debugStack/_debugTask` 표적은free에서각754→754였고, mounted는scroll1531→1531·route1531→939였다. 이수량을JSHeap원인량으로환산하지않는다. OTHER Code111/112개는source미해결이며각실행내수량·instruction bytes는같다. 확인된script연결51/63개가해결됐다는사실과구별한다.

영어문서cache의291개 own-property/array-element dataID는양쪽기준/최종에서같고한국어binding은undefined다. Sidebarmatching props각3개는실제현재/직접paired alternate 렌더소유이고이전wrapper2개는최종heap에없다. 실제개발HTTP·inline sourcesContent·현재원문SHA로새mode연결을검증했다. 모든locale·모든Sidebar/React객체로확대하지않는다.

소스연결분석기의이전arm경로 ENOENT는원시실행과별개인offline오류였다. 초기status/log를보존하고실패한소스연결단계만보완했으며브라우저를재실행하지않았다. Astra/high설정독립리뷰가새12snapshot·2resultSHA,297개ID최종부재,6개소유파일의실제HTTP/inline/원문SHA,cache·Sidebar경로를확인하고한정결론을승인했다. core결론은준비부터1008.50초·신규브라우저2개다.

관측경로의추가SDK cleanup수정근거는없다. 원래6개formal실행의직접heap소급관찰이나전체바이트분해가아니며정식56FAIL은유지한다. 원래counter가보유진단을수집하지않았다는사실은증거수준으로표시하며,목표에없는소급snapshot요구를새완료조건으로추가하지않는다. 대표재현의소스·워크로드·모드·root증거수준을따로기록한다.

H22 시간 기록 보완: core 조사·독립 리뷰는30분이내였지만 최종목표표·보고정리까지포함하면2201.40초로상한을넘었다. 보수적으로절차초과로기록하며회차전체시간준수를주장하지않는다. 추가브라우저는없고원시증거·한정결론은보존한다.


## H23 활성 기능의 남은 모드 연결

개발 loading과 배포 column-group을 각각 새 브라우저에서 원 helper 그대로 수행했다. 원 TS를 제거·로컬 import 확장자만 보완했으며 warmup10·본300회의 assertion은 유지했다. loading은310 cycles·1550 requests·930 aborts다. 원래helper의첫leave직전/직후를마지막회차에추가촬영했다. App기반보유1/해제0교정과같은isolate를확인했지만기준형성영향은알려져있으므로진단heap을정식수치로쓰지않는다.

| 관측 | 개발 loading | 배포 group |
| --- | --- | --- |
| SDK 모델 initial/last active→retired | 2/1→0 | 2/2→0 |
| 표시 SDK DOM active→retired | 74→0 | 924→0 |
| native RO active→retired | 1→0 | 2→0 |
| 실제 lifetime 대상 initial/last active | 143/128 | 1051/1059 |
| active 대상의 첫 SPA exit 직후 | 모두 heap에서 없음 | 모두 heap에서 없음 |
| 직접 collection baseline→active→free | 4→56/42→4 | 81→158→81 |

개발의보강전140/125개에baseline에없던nativeAbortController1개·Signal2개를추가해최종143/128개로확인했다. 원시snapshot은변경하지않았다. 배포의추가8개대상은Portalcontainer1개·consumer nativeevent wrapper4개·함수3개다. SDKROcallback은src/browser/measurements.ts, consumercallback은example/src/components/ui/multi-select.tsx에실제HTTP/inline원문또는동일배포번들/hidden map으로연결됐다. 모든SDK/Portal하위객체·모든pending callback·timer까지의무누수로확대하지않는다.

양 mode에서최종남은nativeAbort IDs는baseline과같고실제appRoot.current.memoizedState.cache.controller의동일객체임을확인했다. SDK요청별추가Abort객체는종료후없다. 전역직접collection의ID도같으며유일한관측backing차이는빈SDKWeakSet532→1044B와1044→2068B다. 각각512/1024B의실제footprint를보존하고logicalsize나장기capacity상한으로해석하지않는다.

free진단JSHeap은개발17672776→18558708B(+885932),배포7669420→8549976B(+880556)다. 이값을SDK누수량으로쓰지않으며정식FAIL을삭제하지않는다. 추가SDK/PlaygroundPortalcleanup수정근거는관측범위에서없다. Astra/high설정독립리뷰가16snapshot·2resultSHA·source변환·sourcecallback·실제ID부재·rootcache경로를확인하고한정결론을승인했다. 보수적준비시점부터core결론1191.94초·신규browser2개이며최종리뷰시간은bounded-conclusion.json에기록했다. 남은직접관측우선군은legacy2개이며역사분기와전체최종귀속표는미완료다.


## H24 legacy 진단 및 객체 ID 계측 결함

두 legacy 원 시나리오는 새 브라우저 각1회에서 assertion 오류 없이 완료했다. 양성 대조는 각각 강한 보유1·해제0이다. 기능 순회/상세행의 최종 table-free snapshot에서 유한 모델 판별식·표시 SDK DOM·native ResizeObserver는 모두0이다. 상세행 활성 모델8~10개는 현재 렌더3개·직접 paired alternate2~3개·선택된 debug 경로3~4개로 구분되며 Basic 복귀 후 현재 모델1개다. 선택 경로는 유일한 보유자 증명이 아니다.

**중요한 계측 결함:** snapshot 간 같은 숫자 ID가 다른 종류의 객체에 재사용된 사실을 확인했다. 기능 순회 baseline 모델 ID454145는 최종 closure/fontcolor이고, 상세행 baseline 모델 ID76901은 최종 native/AccessorPair다. 따라서 이번 cross-ID 보유/해제 산출은 무효이며 실패 중간물도 보존한다. 원인은 아직 특정하지 않았고 HeapProfiler 세션 동작을 우선 감사한다. 기존54건 연결도 같은 ID 계약을 사용했으면 재검토해야 한다. 56건 수명 해제 입증 완료로 올리지 않는다.

최종0 관측과 개별 snapshot의 현재/alternate/source 경로는 별도 근거다. 원래56건 수치 FAIL·과거28건·출시 보류는 유지한다. SDK 추가 수정 근거는 현재 관측에서 확보하지 못했다. 다음 순서는 기존 ID 비교 유효성 감사와 각 실패의 원인/수정가능성 표 완성이다. 제품·공식 테스트 코드, 버전·태그·원격은 변경하지 않았다.

Astra/high 설정 독립 리뷰는 위 시점별 한정 관측을 승인하고, 객체 수명 해제 완료 판정은 승인하지 않았다. sustained counter는 전달 session 재사용, legacy counter는 매회 새 CDP session 생성·enable·detach로 구조가 다르므로 기존 결과를 일괄 무효화하지 않는다. 계보별 감사 후 유효 범위를 확정한다. 이번 준비부터 독립 리뷰 기록까지 약27분, 신규 브라우저2개로 상한을 준수했다. Git HEAD/Main/Vue3·정식56개 원시 SHA·감사/판정표 SHA 및 tracked diff 없음도 재확인했다.


## H25 snapshot ID 불연속 원인 분리

SDK 없는 HTTP fixture에서 Window 배열에 계속 강하게 보유한 같은 대상8개를 관찰했다. 같은 CDP session 대조에서는 ID가 유지됐고, 원래 legacy helper 전체 호출 후에는 두 번 모두 ID가 바뀌었다. Astra/high 독립 리뷰는 태그·payload·Window 강한 경로와 raw SHA7개를 확인하고 한정 인과와 진단 수정 계획을 승인했다. enable·detach 중 단독 원인, counter 수치 오염, 제품 누수는 입증한 결과가 아니다.

최소 대응은 공식 counter를 유지하고 별도 retainer 진단에서만 persistent session을 공유하는 것이다. 계속 보유하는 태그 anchor의 구조·ID 불변 guard를 추가하고 실패 시 교차 ID 판정을 INVALID로 처리한다. 최초 양성 대조 parser 오류1회와 유효1회로 browser 상한2회를 사용했다. 계획한 역순 두 번째 실행은 미실시다.

과거34쌍을 오프라인 비교했다. H24 이전32쌍에서는 불변 flat string의 동일 ID·상이한 내용/형태가 검출되지 않았고 H24 두 쌍에서는 각각66118/69783건 검출됐다. 과거 모든 대상의 동일성 보장은 아니며 기존 결과의 일괄 무효화도 지지하지 않는다. 다음은 guard를 적용한 legacy2건의 별도 재진단이다.


## H26 계측을 보완한 legacy 수명 재진단

공식 counter는 변경하지 않고 별도 retainer driver에서만 persistent session을 공유했다. 두 실행의17snapshot 모두 Window 배열에 강하게 보유한 anchor8개의 태그·구조·ID 불변 guard와 held1/released0을 통과했다. 원 동작·assertion을 완료했으며 source 전후 SHA도 같다. private collector 수치는 정식 판정에 사용하지 않는다.

| 대상 | 활성 표본 | 최종 잔류 |
| --- | --- | --- |
| 기능 순회 | 모델1, SDK DOM369, RO1, native SDK callback 관련 ID9 | 모두0 |
| 상세행 | 모델8~10, SDK DOM446, RO3, native SDK callback 관련 ID33 | 모두0 |
| 실제 Ref API | handle1·own method closure20 | Basic 복귀 및 최종 모두0 |

callback 관련 ID는 native wrapper와 closure를 합친 표본이며 리스너 수가 아니다. Ref API와 같은 key의 V8 literal template는 실제 closure method 판별로 제외했다. 활성 상세행의 current3/직접pairedalternate2~3/선택debug경로3~4 구분은 유지하며 debug의 전체 원인 확정은 아니다. 종료 후 직접 SDK 전역 collection4개는 남는다.

Astra/high 설정 독립 리뷰는17raw SHA·강한 anchor 경로·실제20method SDK HTTP/inline source·종료 ID 부재를 확인하고 한정 수명 결론을 승인했다. 56개 원래 FAIL 모두 별도 대표 수명 근거에 연결됐으나 56개 수치 PASS 또는 전체 SDK 무누수를 뜻하지 않는다. 전체 수치 원인표와 역사 전환은 미완료다. 다음은 추가 브라우저 없이 H9/H10/H14/H15의 기존32단계 자료를 원인표에 연결한다.


## H27 기존 증거의 소유 경로 보강

Drag·tooltip·selection·filter의 개발/배포8조건·32단계·16비교를 신규 브라우저 없이 분석했다. Code/InstructionStream/직접 metadata는 단계별 ID union으로 중복을 제거했으며 snapshot self-size와 JSHeap을 구분했다. 전체양·음의 class 증감과 잔여를 보존한다. 실제SDK/React/Playground entry source에 연결한 최적화 코드가 증가했고 SDK85개×8조건 SHA도 현재와 같다. 잔여 대표 경로에 V8 retained_maps/relocation, React debug stack, Performance 기록·Blink 캐시가 확인됐다. 대표 path를 class 증가 전체나 정상 상한으로 확대하지 않는다.

Astra/high 독립 리뷰 후 /src의example 경로 바인딩, 이미V8union에포함된잔여표본 제외, loader와동일한class정규화3건을보완했다. 최종sourceproof19127건 중18745현재일치/382localbinding없음/실제불일치0, 중복member5798제외 후 residual표본74개를검토했다. 새브라우저는0회다. 실행56행과원인군20행을별도 matrix 보고서에정리했고원수치FAIL은유지했다. 다음은기존snapshot의잔여class전체구성원소유집계다.


## H28 잔여 전수 분류와 브라우저 보유 계층 확인

추가 브라우저 없이16단계의 양의 residual class 전체 구성원을4816개의 서로 겹치지 않는 class/대표경로 signature로 집계했다. 각 합계는 H27과 일치한다. 라벨은 겹칠 수 있으며 조건부 ephemeron의 table 조상 경로까지 합친 소유 분류가 아니다. H15 개발 string class 증가는192B이지만 경로 bucket은 +2265400B/-2265208B로 이동했다. 이 이동을 신규 할당량으로 취급하지 않는다.

| 기존 진단 | 실제 buffer 변화 | 하위 객체 전량 분리 |
| --- | --- | --- |
| H14 selection 개발·배포 | ICP50→150 | LCP52→152=direct2+nestedICP |
| H15 filter 개발 | LayoutShift25→150, ICP10→150 | Rect140→822, LCP12→152 |
| H15 filter 배포 | LayoutShift21→150, ICP19→150 | Rect124→902, LCP21→152 |
| H10/H14/H15 이동 기록 | Navigation vector21/41→50·activation 추가1 | 전체nativeHistory22/42→51 |

이 실행들의 Chromium revision과 같은 공식 source를 확인했다. Performance buffer의각150개 제한·초과시dropped·Trace, 실제LayoutShift producer의fixedarray5개 순회와attribution당Rect2개 생성까지 연결했다. 해당생성/150entrybuffer 경로에서Rect≤1500이며관측Rect/LCP전량이해당보유계층에속한다. Navigation은기본50개정책·prune-beforepush와일치한다. testingoverride가있으며activation추가1/전체51은이번관측값이지보편상한이아니다.

해당buffer/container를제거하기위한SDKcleanup 근거는없다. 전체Performance수명·DevTools영향·serializedHistory bytes·원JSHeap기여량이나전체SDK무누수를확정한결과가아니다. 정식56FAIL은유지한다. 실제source·전수구조·상한과이제한은Astra/high설정독립리뷰가확인했다. 원source자료는ignored.local/benchmarks에보존한다.

원천: [동일Chromium Performance 구현](https://chromium.googlesource.com/chromium/src/+/f842f52ef39fd97b449eb27cff414bf05a98ddce/third_party/blink/renderer/core/timing/performance.cc), [LayoutShift 생성 구현](https://chromium.googlesource.com/chromium/src/+/f842f52ef39fd97b449eb27cff414bf05a98ddce/third_party/blink/renderer/core/layout/layout_shift_tracker.cc).


## H29 React debug 객체와 DevTools 경로 분리

H14 개발의 원래 baseline/final 두 heap에서 실제_debugStack/task 직접 대상과 제한된stack metadata를 전수 수집했다. cohort6300→14837개, snapshot self-size186604→447332B다. 명시적인DevTools console 진입8개 edge만오프라인그래프에서제외해도모두도달했고대체경로의명시적InjectedScript/UtilityScript표시는0이었다. 이는해당console진입이이그래프의필수보유경로가아니라는근거다. 실제CDP분리·GC결과나정식counter오염을검증한실험은아니다.

고유holder는두시점모두1358개(currentFiber550/직접paired129/기타Fiber1/ReactElement678)이며field참조2715개와구분했다. 현재/paired트리밖의Fiber1개는부모hostDOM의reactFiber/alternate.deletions배열에연결된DocsRoutes다. props/state/child/updateQueue등정리대상필드는null이고debugStack/task는남아있었다. 실제HTTP/inline원문과현재ReactJSX/ReactDOM파일SHA를연결했으며이상태는detachFiberAfterEffects의정리코드와일치한다. 함수실행자체·부모다음재사용이나해제시점을추적한것은아니다.

Astra/high독립리뷰가전수cohort/정확한8edge/조건부참조/실제current·alternate·source연결을확인했다. sampling10000이나임시stackTraceLimit10을전체보유객체·nativeFrame상한으로쓰지않는다. 관측분기의SDK상태보유또는추가SDKcleanup근거는확보하지못했다. 전체normalbound·V8code버전수명·원래56counter기여·역사전환은미완료다. 다음분기는기존heap의liveJSFunction/Code/SharedFunctionInfo/feedback/deopt소유·수명이며추가브라우저반복은예약하지않았다.


## H30–H31 현재 V8 dispatch 코드 연결 확인

H14개발 두시점의최적화Code349→623개는전부강하게도달가능한함수의현재code슬롯에연결됐다. 현재함수연결없는Code후보는0개다. 전체closure9769→9777개,최적화Code의함수binding1039→1407개를별도로계수했다. SFI한개에Code두개가연결된10건은모두Playwright직렬화함수로,설치ASTpayload가실제Script.source에포함됐고서로다른NativeContext7401/7405의함수가각자의현재Code를참조했다. context역할명·context-specializedflag·생성원인을추정해확정하지않는다. SDK원문연결Code60개는각binding1개이며위10그룹에SDK항목은없다.

실행Chromium의DEPS로V8revision을고정하고profiler가closure.code를JSFunction.code()에서생성하며이getter가현재JSDispatchTable.GetCode(handle)를읽는구현을확인했다. 실제함수실행·deopt예정상태·모든cache의수명이나전역상한을검증한결과는아니다.

H31에서는같은방법을기존20대표조건에적용했다. 단계별판별대상합계9340Code/19290binding전부현재강한함수연결이있고누락후보0이다. 9340을단일프로세스의고유객체수나결함수로합산하지않는다. 조건별SDK85개와기록된example94개파일·runtime revision은일치했다. 개발group은mounted200활성peak/모델2개이고다른19개는free endpoint/모델0개다. H30과중복인개발selection은독립재현으로세지않는다. 신규browser0이며정식3x300재시험이나56FAIL전체귀속완료도아니다.

실제Astra/high설정독립리뷰가원시SHA·포인터·도달성·sourceABI와범위를확인했다. 이currentCode관측에서추가SDKcleanup후보는없다. closurecapture·SFI/feedback/bytecode잔여와원수치전체원인·역사전환은계속분리해조사한다.


## H32 SDK 함수 캡처와 모듈·개발 메타데이터 분리

H26상세행의기존guardedactive/finalheap을사용했다. 실제SDK함수위치→HTTP응답/inline원문→현재SDKsource→AST선언범위를연결했다. 소스맵이arrow선언/JSX속성이름을가리키는경우를보정했으며중간nested2661분류는최종3947로대체했다. 원시heap/수치는변경하지않았다.

| 관측 | 활성 | 종료 |
| --- | ---: | ---: |
| 원문으로매핑한SDKclosure | 4737 | 503 |
| AST상중첩closure | 3947 | 0 |
| lexicalcontext | 586 | 69 |
| 직접/ref.current모델참조binding | 28 | 0 |

강하게보유한anchor8개의태그·ID가유지된진단에서,활성중첩closure3947개와binding28개가가리킨고유모델10개는종료전체heap ID집합에없었다. 이결론은새브라우저나정식counter재시험이아니다.

최종미분류후보79개를이전101후보집합과ID로대조했다. 61개는실제SourceTextModule→Generator.function,8개는generatedimport.meta.hot.accept,9개는custom-hook signaturecallback이다. 79개모두활성/종료시점에존재한다. 나머지CominsHeightIndex관련1개의정확한privateSymbol역할은미확정으로남긴다. HMR의moduleexports/hook참조를테이블인스턴스상태보유로오인하지않는다.

Astra/high설정독립리뷰가실제AST·lexicalancestor·sourceSHA·전수ID부재와79개역할대조를확인했다. 위치가있는SDK원문매핑cohort및직접lexical/ref.current범위이며임의객체그래프·모든SDKclosure/cache무누수를증명하지않는다. 관측해제를위한추가SDKcleanup근거는없다. 원래56수치FAIL과전체원인·역사전환미완료상태는유지한다.


## H33 클래스 함수 1개의 역할 확정

이전남은CominsHeightIndex함수1개는V8 class-field initializer로확정했다. 실제생성자own descriptor6개·3slot배치·정순property출력을동일revision소스로확인했다. descriptor slot15의canonicalclass_fields_symbol(1935)이함수193653에대응하며다른symbol은ClassPositions메타데이터다. 실제제공된JS의heights/tree/totalHeight필드3개, V8의initializer생성→생성자symbol저장→instance전달호출과일치한다.

해당initializer는두guarded시점에같은ID로존재하고명명된CominsHeightIndex object-instance predicate는양쪽0개다. 이함수상주를테이블인스턴스보유또는SDKcleanup대상으로볼근거는없다. Astra/high설정독립리뷰로한정역할을확인했다. 새브라우저·제품코드변경은없고56수치FAIL과전체목표미완료상태는유지한다. 다음은검증한SDK함수캡처분류를나머지대표조건의기존heap에적용한다.


H34 완료: 기존 대표 체크포인트20개(종료19·활성group peak1)를 분석하였다. 종료19개에서 소스 매핑된 SDK 중첩 함수 및 직접/ref.current 모델 보유는0이다. 활성 peak의8926중첩 함수·16모델 binding은 종료 상태가 아니다. production unmapped=0은 개발URL 필터 결과이므로 production 미매핑 커버리지를 입증하지 않는다. 전체 객체/간접 capture 무누수 및 정식56건 원인 확정으로 확대하지 않는다. 실제 Astra/high 독립 리뷰 승인, 신규 브라우저0회. 근거: `.local/memory-cause-20261108/round-34/bounded-conclusion.json`.


H35 완료: 개발100,000행 가상 스크롤 counter-only 단일 대조에서 DEFAULT free 16,948,932→17,683,448B(+4.333700790114681%, FAIL), max-opt=1 16,527,436→16,809,704B(+1.707875317139331%)를 관찰했다. 종료 DOM831·리스너211은 양쪽 모두 각 기준값과 같다. 두 실행의 상태 geometry는 원래 개발3회와 일치한다. 증가량 차이452,248B는 고정순서·시간·실행 변동이 분리되지 않아 정확한 JIT 효과량으로 확정하지 않는다. 제한 설정의 mounted 기준값은11,091,356B 더 높아 제품 적용을 권고하지 않는다. 양 arm의 CVDisplayLink stderr 각2건, 종료0을 보존했다. 원 helper/판정 함수 및277파일·154HTTP 일치를 실제 Astra/high 독립 리뷰가 승인했다. 신규브라우저2회 종료. 정식56 FAIL과 과거28건은 유지하며 SDK 전체 제외·정식3×300 대체·완료를 주장하지 않는다.


H36 SDK 판단 정리(신규브라우저0): 사용자 우선순위에 따라 실제 Astra/high의 SDK 결정 검토를 반영했다. 현재 소스·대표 workload의 검증된 수명 경로는 해제 확인/누수 미검출/추가 SDK 수정 불필요이며 해당 범위는 SDK 누수 결함 목록에서 제외한다. 전체56 numeric FAIL은 유지한다. 미관측 private객체 가능성/전체JSHeap미분해만으로 SDK의심조사를 계속하지 않는다. 구체적인 종료객체의 SDK강한root 또는 반복저장소누적이 발견될 때 재개한다. 상세20군 및56연결은 reports/2026-11-08-sdk-retention-status.md와 inventory currentSDK* 필드. React counter 대조 미실행. 전체원인분류 목표는 미완료.
