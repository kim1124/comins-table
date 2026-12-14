# 0.2.4 Unmount 메모리 문제 해결 목표 및 실행 계약

작성: 2026-11-06. 사용자 요청: 목표를 상세화하고, 원인 확정·수정 없이 분석과 토큰 사용만 이어지는 상황을 방지한다.

## 1. 최종 목표

**최신 우선순위: Unmount 메모리 해제가0.2.4의 P0이며, 해결·검증 전에는 후속 기능의 신규 구현·확장에 착수하지 않는다.** Excel 스타일·SSR·WebGPU는 전체 목표에 유지한다. 상세 우선순위와 세션 목표 교체 문구는 [출시 목표](2026-11-06-release-0.2.4-goal.md)를 따른다.

Main 기반 comins-table 0.2.4의 우선 Unmount 6개 시나리오를 대상으로, 종료된 제품 객체의 불필요한 강한 보유 경로를 입증하여 수정하고, 동일 조건의 반복 검증에서 JS Heap·DOM Nodes·이벤트 리스너 각각 고정 기준 대비 증가율 2% 이하를 충족한다.

**원인 조사 완료, 제품 결함 수정 완료, 수치 합격, 0.2.4 출시 준비 완료는 서로 다른 상태다.** 제한된 조사 회차를 마쳐도 원인이 미확정이거나 수치가 초과하면 목표 달성으로 처리하지 않는다. 현재 메모리 게이트는 미달이며 출시 합격을 선언하지 않는다.

Excel UI·SSR·WebGPU의 기존 확정 범위는 유지한다. 이 문서는 메모리 P0의 최신 실행 계약이며, 기존 출시 계획에 누적된 과거의 '다음 조사' 문구는 자동 실행 목록이 아니다.

## 2. 변경하지 않는 합격 기준

- JS Heap·DOM Nodes·이벤트 리스너 각각 `(현재값-고정 기준값)/고정 기준값*100 <= 2`. 반올림하지 않는다. 기준값0은 현재값도0.
- 동일 상태·고정 워밍업10·GC 후 측정. cold/warm과 mounted/free 기준을 분리하며 실패 해소를 위한 기준 재설정·워밍업 증가는 금지한다.
- 새 브라우저 프로세스/프로필 독립3회, 회당300회. 0/10/50/100/200/300 및 최종 Unmount 안정화 증거를 보존한다. 중간 FAIL도 실패이며 하나의 실행이라도 초과하면 전체 PASS가 아니다.
- 실제 동일 문서 SPA 왕복과 table-free 페이지를 사용한다. table-free에서 테이블 root·행 DOM0. reload/root 교체로 대체하지 않는다.
- 필수 비가상 스크롤·100,000행 가상 스크롤·SPA 왕복을 생략하지 않는다.
- 주 카운터와 snapshot 진단을 분리한다. 코드/Native/RSS/대조군 증가분을 차감하거나 평균으로 FAIL을 지우지 않는다.
- 2% 이내라도 종료 제품 객체의 불필요한 강한 보유가 입증되면 제품 결함이다. 반대로 2% 초과만으로 제품 누수를 확정하지 않는다.
- 테스트 계약·판정 기준 변경은 별도 사용자 결정 사항이며 이번 목표 상세화로 승인되지 않는다.

## 3. 고정 범위와 현재 기준선

- Main HEAD: `065058b950662b4860fd809f8ad3696d71940aec`. 현재 패키지 버전0.2.3. Vue3와 기존 로컬 작업 보존. 버전 승격·외부 쓰기는 별도 승인.
- 현재 전체 성능 게이트102건: **75 PASS / 27 FAIL**. 우선6개 시나리오의 독립18회는 **18 FAIL**. 이 판정을 유지한다.
- 추가 production Selection 카운터3회도 모두 JS Heap FAIL. 최종 free 증가율은9.634079678247264% /9.686619868619992% /9.716946142361557%. DOM/listeners는기준과동일, table root/행0.
- Lazy Load·Viewport·Clipboard pending completion의 확인된 보유 경로는 이미 수정·좁은 회귀 검증됐다. 이 수정이 우선6건 수치 FAIL 전체를 해결했다는 근거는 없다.
- 별도 귀속 진단에서 관측한 제품 표본 해제 및 실행 코드/메타데이터 증가는 확인했다. 전체 JS Heap 증가의 완전한 원인 분해와 제품 전체 무누수는 미확정이다.
- 근거: `.local/release-024-ui-ssr/perf-final-summary.json`, `.local/release-024-production-selection/runs/2026-11-06T01-22-57.003Z/summary.json`, `.local/release-024-decisions/priority-six-ownership-audit.json`.

### P0의 두 검증 축

- 기본 Unmount: 부가 상호작용 없이 Mount→실제 동일 문서 SPA의 table-free 페이지로 이탈→정리·GC. 고정 table-free 기준과 비교한다.
- 활성 상태 Unmount: 아래6개 원본 기능의 활성 조건을 유지한 채 이탈·정리한다. 최소 화면 진단은 별도 귀속 근거이며 원래 실제 시나리오·실패를 대체하지 않는다.
- 기본 축이 통과해도6개 전체의 해제·수치 합격이나 전체0.2.4 완료로 확대하지 않는다.

대상6건:
1. `loading-pending-unmount`: initial/refetch/lazy 요청이 남은 상태에서 이탈.
2. `cross-table-drag-gesture-unmount`: 세 가지 실제 드래그 제스처가 활성인 상태에서 이탈.
3. `portal-menu-tooltip-teardown-case8`: 원래 Tooltip 예약·포커스/클릭 타이밍에서 이탈.
4. `column-groups-open-ui-unmount`: 그룹 UI가 열린 상태에서 이탈.
5. `selection-clipboard-gesture-unmount`: 두 실제 선택 제스처 및 Clipboard 콜백 수명.
6. `column-filtering-open-ui-unmount-case2`: 원래 필터 조건·팝업·결과 상태에서 이탈.

## 4. 조사 회차의 착수 조건

추가 실험 전에 다음을 **한 장의 작업표**로 고정한다. 작성하지 못하면 실험을 시작하지 않는다.

| 항목 | 필수 내용 |
|---|---|
| 대상 | 6개 중1건. 제품 객체/수명 경계와 예상 소스 위치 |
| 가설 | 반증 가능한 문장1개. '힙이 늘어난다', '다른 메타데이터도 본다'는 가설이 아님 |
| 기존 근거 | 기존 artifact의 정확한 경로·객체·강한 경로 또는 아직 답하지 못한 판별 질문 |
| 중복 확인 | 같은 소스·같은 질문의 기존 실험 유무. 이미 답했으면 재실행하지 않음 |
| 실험 | 예상 분기 결과가 다른 최소 실험. 대조 조건·새로 도입되는 차이 명시 |
| 판별 | 어떤 결과가 가설을 지지/기각하는지 실행 전에 기재 |
| 산출물 | 다음에 허용되는 행동: regression 추가 / 가설 기각 / 원인 미확정 보고 중 하나 |
| 상한 | 시간·신규 실험 수, 시작 시각과 사용한 실행 수 |

신규 구분 가능한 가설이 없으면 **실험0회로 조사 종료 보고**한다. 원인 미확정을 성공으로 바꾸거나 가설을 만들어 횟수를 채우지 않는다.

## 5. 조사 예산과 강제 중단

사용자가 실제 세션 목표에 **30분·가설1개·신규 실험 최대2회**를 설정했다. 기존 자료 재분석과 Astra 리뷰 시간도 회차에 포함한다. 이는 회차 운영 상한이며 별도의 Codex 토큰 budget 값은 설정하지 않았다.

- 시간은 착수 작업표 작성부터 집계하고, 신규 실험은 새 브라우저 실행·새 counter/snapshot 수집 등 실제 데이터 수집 단위를 뜻한다. 재시도도 실행 횟수와 사유를 기록한다.
- 원본 artifact를 다시 파싱한 것은 신규 브라우저 실험으로 세지 않지만 회차 시간에는 포함한다. 파서 범위를 계속 늘리는 방식으로 상한을 우회하지 않는다.
- 새 사실 없이 동일 측정 반복, 동일 질문의 도구만 교체, '다음 native/metadata 노드'로 무제한 확장, snapshot 양을 성과로 보고하는 행위를 금지한다.
- 다른 가설이 필요하면 현재 가설을 종료·보고한다. 같은 회차에서 다른 가설로 갈아타지 않는다.
- 상한 도달·가설 기각·판별 결과 불충분 중 하나면 즉시 조사 회차를 종료한다. 이미 시작한 프로세스는 상태를 확인하고 필요시 본인이 시작한 실행만 안전하게 중단한다.
- **상한 종료 후 자동으로 새 조사 회차를 만들지 않는다.** 원인 미확정과 출시 미달 상태를 보고하고 다음 조사 회차는 사용자 결정 후 진행한다.
- 기본 실행자는1명이다. 독립 검토가 필요한 구체 산출물만1회 검토한다. 같은 결과를 여러 에이전트가 재분석하는 고정 절차를 만들지 않는다.
- 분석 회차의 상한은 좁은 원인 조사에 적용한다. 아래 필수 최종3×300/전체 gate는 수정 근거가 생겼을 때 수행하는 별도 검증 단계이며 시간을 우회하기 위한 새 조사 회차가 아니다.

## 메모리 독립 리뷰 — 사용자 확정 모델

- 메모리 원인 귀속·수정안·최종 판정은 `global_integrator` 역할의 **Astra/high**로 실제 독립 검토한다. 별도 요청 없이 자동 실행한다.
- 원인 귀속·수정안 확정 전1회, 의미 있는 수정 후 최종 메모리 판정 시1회 검토한다. 같은 소스·증거의 진행 중/완료 리뷰는 재사용한다.
- 기존 Sol 리뷰는 보조 근거이며 Astra를 대체하지 않는다. Astra는 읽기 전용으로 검토하고 새 실험·파일 변경·하위 위임을 하지 않는다.
- 실제 모델·역할·결과·시간을 기록한다. 모델을 사용할 수 없으면 보고하고 임의 대체하지 않는다.

## 6. 제품 수정으로 넘어가는 증거

다음 네 가지가 모두 있어야 제품 코드 수정에 착수한다.

1. **종료된 객체**: 실제로 종료된 테이블 인스턴스/상태/콜백/리스너/요청 payload임을 확인한다. 단순 shape·누적 힙 ID·정적 모듈 데이터·AllocationSite 템플릿은 충분하지 않다.
2. **불필요한 강한 경로**: 정리 완료·GC 뒤에도 그 객체가 남으며 GC root까지 강한 경로가 이어진다. weak/ephemeron 관계와 계측 도구 보유를 구분한다.
3. **제품 소유 소스**: 어떤 등록·참조·continuation·캐시가 해제 의무를 놓쳤는지 소스에 연결한다. 애플리케이션 소유 data/callback, React·브라우저 보유와 구분한다.
4. **실패 회귀**: 실제 수명 경계를 재현하는 focused regression을 수정 전 실패시킨다. 필요하면 제품을 계속 사용하는 mounted 양성 대조도 둔다.

이후 최소 수정 → 동일 회귀 통과 → 해당 원본 시나리오 focused 성능 → 같은 조건 독립3×300을 수행한다. 의미 있는 코드/테스트 계약 변경 후 최종 전체 `npm run test:perf -- --workers=1`은 한 번 실행하고, 라이브러리 변경은 `npm run verify` 및 영향 E2E를 수행한다. 성공한 무관한 gate를 새 변경 없이 반복하지 않는다.

## 7. 회차별 필수 산출물과 판정

매 회차 보고는 다음 표로 끝낸다.

| 필드 | 결과 |
|---|---|
| 대상·가설·시간·실험 수 | 계획값과 실제값 |
| 판별 결과 | 지지 / 기각 / 불충분 |
| 확인 객체·root·source | 정확한 증거 경로 또는 미확정 |
| 제품 변경 | 변경 파일·필요성 또는 수정 근거 없음 |
| 검증 | PASS / FAIL / 미검증 / 미실행을 분리 |
| 수치 판정 | 세 지표 각각, 중간 checkpoint 포함 |
| 제품 귀속 | 결함 확정 / 특정 수정 경로 해소 / 원인 미확정 |
| 출시 상태 | 합격 근거 충족 / 미달. 회차 종료와 구분 |
| 다음 조치 | 수정 검증 / 조사 중단·사용자 판단. 추상적 '계속 분석' 금지 |

상태의 조합을 숨기지 않는다. 예를 들어 '수치FAIL·제품 귀속 미확정', '수치PASS·제품 보유 결함 확인'은 둘 다 출시 합격이 아니다. 런타임/도구의 영향이 확인돼도 현행 2%를 초과하면 수치 FAIL을 유지한다.

## 8. 최종 완료 조건

- 우선6건 각각의 판정·귀속·변경·회귀 근거를 제출한다. 미확정 건을 완료로 바꾸지 않는다.
- 필수 원본 시나리오의 동일 상태 지표3개가 모든 독립 실행과 중간 checkpoint에서2% 이내이고, 관측 범위에 입증된 제품 보유 결함이 남지 않는다.
- 필수 비가상/100,000행 가상/SPA 왕복, 관련 전체 성능·verify·E2E 및 최종 동일 artifact 소비자 gate의 미실행·실패가 없다.
- 한영 공개 문서/CHANGELOG와 최종0.2.4 후보가 같은 결과를 설명한다. 외부 쓰기·publish·배포는 별도 승인 후다.
- 이 조건이 충족되기 전까지 전체0.2.4 목표를 complete로 처리하지 않는다. 조사 예산 소진은 기준 완화나 완료 사유가 아니다.

## 9. 후속 실행에 사용할 목표 프롬프트

> Main 기반0.2.4의 Unmount 메모리 문제를 이 문서의 실행 계약에 따라 처리한다. 기존 FAIL과2%기준을 보존한다. 우선6건 중1건에 대해 기존 증거로 반증 가능한 가설1개와 판별 실험을 먼저 고정한다. 사용자와 확정한 회차 예산 안에서만 조사하며, 새 구분 가능한 가설이 없거나 예산에 도달하면 원인 미확정·출시 미달로 보고하고 자동 추가 조사를 중단한다. 종료 제품 객체→불필요한 강한 GC-root 경로→제품 소유 source→수정 전 실패 회귀가 모두 갖춰진 경우에만 최소 수정한다. 수정 후 focused regression과동일3×300 및필요한최종gate로 검증한다. 추가 heap자료 수집이나코드영역증가만으로제품누수·수정완료·수치합격을주장하지않는다. Main/Vue3/기존로컬작업을보존하며외부쓰기는별도승인사항이다.


## 재개 회차: 명시적 스크롤 없는 기본 Unmount 분리 진단

- blocked 이후 앱 목표 active 재개를 확인하고 fresh 회차로 처리했다. 기존 route-unmount의cycle170–175/mounted-baseline195행에는 scroll(.5)/scroll(0)이 있어 새 목표의 부가 조작 없는 기본 Unmount와 다름을 확인했다. 기존과 구분되는 질문임을 Astra/high가 검토했다.
- 단일 가설: 명시적 테이블 스크롤/기능 조작 없이도 기본 Table의 실제 동일문서 SPA 왕복만으로 free상태2%초과가 재현되는가. frozen production bundle/고정10warmup/300cycles/GC3/동일checkpoint를 사용한 새profile1회만 계획·실행했다. private helper는 import경로와 두scroll블록만 제외했으며 제품/주검증633소스는 변경하지 않았다. 앱이 수행하는 기본 SPA 동작은 유지했다.
- Astra가 지적한 wrapper의 'unchanged helper' 오표기를privatevariant로교정했고, raw합산numericStatus와free-only진단판정을분리했다. 원래판정함수findMemoryThresholdFailures를freepoint에만그대로적용했다. scroll함수의RAF대기도제거되므로시간차이가있으며미재현시scroll만원인이라고단정할수없다.
- 결과: free-only FAIL. 기준JSHeap7324736B→cycle50 7518912B(2.65096243741754%)가최초초과,최종7915852B(8.070133858749312%). free DOM821/listeners206동일,모든free roots/rows0,errors/auxwarnings0. raw합산FAIL도그대로보존했다. 입력646개/실제제공4HTTP자산전후동일.
- 허용결론: 이1profile에서명시적scroll/기능활성은2%초과재현의필수조건이아니었다. 제품누수원인확정·기본3×300합격/완료·활성6유형해결로확대하지않는다. 기존75/27·우선18FAIL·productionSelection3FAIL을변경하지않는다.
- Astra/high가새workload차이(02:55:52–02:56:20UTC)와새결과/free수치(02:58:55–02:59:03UTC)를읽기전용확인했고추가판정오류가없었다. 기존전체metadata조사는반복하지않았다.
- 새실험1/가설1/제품변경0. wrapper exit0,소유preview SIGINT130. 두번째실험·추측패치는추가하지않고회차종료했다. 부모turn시작02:51:07UTC→확인03:01:14UTC의607초(10분7초)에리뷰/기존자료확인이포함된다. 최종정리는보수deadline03:10UTC안에서수행했다.
- 증거: `.local/release-024-basic-unmount/runs/2026-11-06T02-56-52.097Z/summary.json`,같은폴더13파일SHA 불일치0,source-diff/source-extraction/astra-review/rawcounter. `round-timing.json`·`work-order.json`에회차를기록했다. Main633입력drift0·기존17backup/Main/Vue3보존은 `.local/release-024-ui-ssr/current-state-after-basic-unmount.json`이다.
- 현재제품의불필요한보유root·source는여전히미확정이다. 같은질문/기존metadata탐색을반복하지않고다음조사회차는사용자명시재개후진행한다. P0/출시목표는미완료이며P1/P2구현은시작하지않았다.


## 사용자 제안 재개: Bare Table+최소 SPA 귀속 진단

- 사용자 제안에 따라 과거 최소 재현과 현재 범위를 대조했다. docs/maintenance/memory-follow-up.md:56은 실제feature컴포넌트를재사용하고Router/DocsShell/하이라이터를뺀fixture여서현재BareTable+실제SPA와같지않다. 최근기본무조작진단도fullPlayground였다.
- 새단일가설은현재packedartifact의BareTable+최소SPA에서종료인스턴스가Table군에만강하게보유되는지다. 같은JS번들/라이브러리import와같은cohortpayload를생성하되Table/Reactstub만다른두군을계획했다. ReactRouterBrowserRouter의/table↔/empty 이동에하나의createRoot를유지하고30행/10warmup/300cycle/GC3/2RAF+1초안정화를고정했다. WeakRef/snapshot계측귀속진단으로주2%합격판정과분리했다.
- 현재후보tgz SHA4bf7b89d8cff996381d5519b310a14eac7b5e7d73240d80f31f6fb87422740bd와추출198파일의바이트가일치했다. DocsShell·문서하이라이터·기능예제컨트롤은소비자에없다. 같은번들에React-only분기코드도있지만이번회차미실행이다.
- 첫Tableprofile은콜백ref가handle을강하게보관하지않는데mountedhandlealive1을기대한잘못된양성대조로중단됐다. 진단하네스오류이며제품FAIL이아니다. raw/log/초기mainsource(map복원)와classification을보존하고실험1회소비로계산했다.
- 정상objectref로mountedhandle을보관하고이탈전최신handle/method를WeakRef로갱신하도록수정한후두번째이자마지막Tableprofile을실행했다. cleanup은primitiveid만capture하고글로벌기록은WeakRef만보관한다. 이수정은진단fixture에만적용됐고제품/주테스트/설정은변경하지않았다.
- 보정Tableprofile완료: mounted양성대조에서현재data/columns/callbacks/refholder/handle/DOM각1·행30이생존했다. 최종free에서311cohort의data/columns/onChangeData/getRowId/refholder/handle/pageHost/tableRoot각311표본,행9330표본및실제관측한getSelectedRows/setSelectedRow메서드표본은모두retiredAlive0이었다. getSortColumn은관측되지않아검증했다고보고하지않는다. 실제documenttoken동일/rootCreates1/rootUnmounts0/root·행DOM0/errors0/입력전후같음을확인했다.
- Astra/high는fixture구성(04:09:38–04:10:03UTC)과보정결과(04:19:32–04:19:45UTC)를읽기전용확인했고새보유오염·표본집계오류가없었다. Table군추가ref/DOM프로브로계측객체수가다르므로전체heap차이를누수량으로해석하지않는다. WeakRef읽기와후속GC작업을분리했다.
- 허용결론: 이BareTable단일실행에서관측한종료표본은해제됐다. React대조군미실행으로A/B가설은미완료이며기존Playground8.07%의원인을SPA껍데기에귀속하거나전체제품무누수/원래2%PASS로확대하지않는다. 기존75/27·우선18FAIL과P0미완료는유지한다.
- 회차실험2회(설정무효1+유효Table1),가설1,제품변경0. 04:00:22–04:21:57UTC 확인가능경과1295초(21분35초),전체마무리는보수deadline04:25UTC안에서수행했다. runner최초exit1/보정exit0,소유previewSIGINT130. 3번째profile을추가하지않았다.
- 근거: `.local/release-024-bare-spa/runs/2026-11-06T04-18-22.034Z/summary.json` 및astra-review/sourcecopies/3snapshot. 유효17파일SHA불일치0,초기무효7파일SHA불일치0. Main633입력/기존17backup/Main·Vue3보존은 `.local/release-024-ui-ssr/current-state-after-bare-spa.json`.
- 남은정의된작업은동일고정번들/프로토콜의React-only대조군1회다. 다음회차명시재개시유효Table결과를재사용하고같은Table실험을반복하지않는다.
