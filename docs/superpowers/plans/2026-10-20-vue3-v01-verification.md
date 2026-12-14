# Vue V01 bounded 조합 검증 범위 — 2026-10-20

G01–G12의 수정 수락 이후 V01의 bounded 조합 회귀와 별도 담당의 물리 스크롤·memory
집중 수락 범위를 기록한다. 아래는 지원 전체의 Cartesian product가 아니며 공식 기능 전체
동등성·출시 수락으로 승격하지 않는다. Vue experimental·28 partial·fullParity
deferred는 유지한다. 이번 문서/fixture/spec 작성자는 검증을 실행하지 않았다.

## 근거와 matrix

E는 읽어 확인한 기존 assertion(과거 동결 근거), F-A/B/C는 focused 3 PASS 및 최종
전체 E2E에서 재확인한 신규 case다.
NS는 실제 금지/비활성 계약, NT는 공개 API 허용 또는 효과 불명이나 이 범위 미검증이다.
E의 검사끼리 조합해 관측하지 않은 교차 동작을 PASS로 합성하지 않는다.

| 모드/축 | Selection | DOM clipboard | Fill | Detail |
| --- | --- | --- | --- | --- |
| Sorted Flat | E1 + F-A typed selection | E2 + F-A parser source/visible indexes | E2 + F-A guard/source order | F-A pinned/filtered와 함께 numeric owner 유지 |
| Filtered Flat | E3 + F-A hidden 제외·typed ID | F-A visible order·denied copy·atomic parser failure | F-A pasteable skip·hidden 불변 | F-A parent expanded ID 유지 |
| Grouped | F-B header/빈 Group을 건너뛴 leaf 범위 | F-B disabled hole·header 텍스트 제외·atomic paste | F-B disabled skip·validateFill 원자 거부 | E4 실제 grouped owner Detail/collapse |
| Pinned column | E5 + F-A sticky 직접 단언; F-B/C는 pinned 설정 | E5 + F-A/B/C pinned 설정의 text/plain | E5 + F-A/B/C pinned 설정의 guard/원본 좌표 | F-A sticky column과 owner 동시 존재 |
| Sparse Viewport | F-C contiguous 및 gap endpoint 선택 | F-C contiguous copy·absolute-index paste·gap paste 거부 | E6 + F-C contiguous patch·gap 전체 거부 | NS: VueNoDetail + runtime guard |

기존 assertion 위치:

- E1 `test/playwright/specs/vue-basic-crud-theme-cell.spec.ts`, “Vue Basic ... stable
  sorting and selection”: sort 후 원본 index 3, 선택 aria-selected, 재정렬 index 1.
- E2 `vue-nested-field.spec.ts`, “Vue nested fields ...”: sort 7/filter 42, cell-only
  copy 7, paste 90 후 reorder, Fill 42와 commits=2·originalUnchanged. 각각 기존 순차
  검사이며 새 A의 filter 활성 상태에서 편집/Detail까지 검증한 근거는 아니다.
- E3 `test/vue-state.test.ts` projection/selection 회귀: filter 후 `[c,2]`,
  `setSelectedRow(0)`이 ID c. Browser `vue-summary-filter-detail.spec.ts`의 Filtering
  AND/clear/sort는 원본 index 1과 실제 필터 모델·집계 assertion을 제공한다.
- E4 `vue-groups-transfer-pagination.spec.ts`, “Vue Grouping ...”: group-b Detail의
  실제 west/product/Review 내용과 Collapse all Details 후 region 제거.
- E5 `vue-native-props-contract.spec.ts`: pinned Header sticky/left 0, disabled 선택
  억제·denied paste/copy·Fill `[30,10,30]`와 commits=1. 이는 단독 guards 근거다.
- E6 `test/vue-state.test.ts`, “rejects Fill across a gap ...”: indexes `[0,2]`의
  Fill=false, contiguous 오류, changed=[]·원본값 유지. Browser 증거는 새 C로 보완한다.

## 새 case 세 개의 focused 수락

근거는 `.local/vue3-evidence/v01-astra-medium-20261020/combination-recheck-20261020T163107/summary.json`이다.
3 PASS·fail/skipped/flaky 0·입력 불변이며 세 case의 후속 단언까지 도달했다.

- F-A: sorted+filtered Flat의 pinned nested score 열. IDs `0`/`'0'`/`''` 구분,
  hidden source 불변, parser의 dataIndex/index, numeric Detail owner와 expanded ID를
  확인한다. Denied copy는 빈 텍스트, pasteable=false 대상은 Fill에서 skip한다.
  두 번째 행 parser throw는 첫 행 임시 변경도 발행하지 않는다. 정상 paste+Fill은
  각각 한 commit이며 원본 nested 객체가 든 입력 배열은 불변이다. 실제 기본값 text
  node의 정확한 15와 disclosure 상태/region 연결을 분리해 확인했다.
- F-B: explicit typed Group 0/`'0'` 사이의 빈 Group과 disabled leaf를 포함한다.
  Paste parser failure와 Fill validateFill=false를 별개로 전체 원자 거부한 뒤
  validation 허용 시 한 commit으로 eligible leaf만 바꾼다. Disabled는 skip이며
  header는 데이터 row order에 들어가지 않는다. Fill은 raw pattern을 사용하므로
  clipboard parser 호출을 요구하지 않고 실제 비호출을 확인한다.
- F-C: 공개 `useCominsViewport`로 block 0/4는 로드하고 block 2 요청만 보류한다.
  contiguous copy/Fill과 absolute index 4의 typed empty ID paste를 확인한다.
  loaded gap을 넘는 paste/Fill은 callback/patch 없이 거부한다. Placeholder에는
  임의의 데이터나 편집 가능성을 부여하지 않는다. Parser loaded ordinal은 index 2,
  원본 dataIndex/patch는 4, 실제 aria-rowindex는 5로 구분해 확인했다.

세 case는 실제 Vite HTML bootstrap 후 전용 Vue host를 mount한다. Clipboard는
`ClipboardEvent`/`DataTransfer`의 `text/plain`만 사용하며 OS-native clipboard
검증이 아니다. 공식 Playground 경로의 기존 E와 전용 fixture F를 구분한다.

## 물리 스크롤·memory focused 범위

물리 2개는 headed Chromium·1280×900·CSS로 24px native gutter를 노출한 제어 환경의
thumb 동작이다. 10만 행 양끝 도달 후 wheel 갱신과 sparse 백만 번째 행/재측정 anchor를
확인했다. 최종 근거는 아래 endpoint-final의 `v01-raw-measurements.json`이다.
Body 양끝은 각각 native gesture 1회, sparse 끝행은 실제 extent 변화 뒤 추가 1회로
총 2회를 사용했다. 연속 4표본의 live scroll 끝 거리 ≤1px·실제 content clip과 교차·
작은 끝행 전체 세로 노출·row hit-test를 확인했다. Sparse 행은 최종 y=712.1875–
808.1875, clip y=448.1875–808.1875, scroll=max=1,499,641이었다. 최초 단일 gesture
이후 자동 bottom pinning이나 extent 감소 시나리오는 NT다. Default overlay scrollbar,
다른 엔진/OS·실제 모바일 동작으로 확대하지 않는다.

Memory는 공식 Vue SPA와 React docs shell을 함께 포함한 개발 빌드 전체 페이지다.
Warmup 1회 후 Vue late-devtools `REPLAY` buffer의 약 3초 자연 준비 전환을 기다리고
(buffer clear/hook 변경 없음), 같은 Basic/document의 bounded baseline 3개를 확인한 뒤
5 cycle을 기존 10% 회수 budget으로 검사했다. 근거는
최종 endpoint-final의 memory 측정: baseline heap 22,517,900 bytes,
최대 23,750,600 bytes(+5.4743%), nodes 3,420/listeners 988/docs 3/live elements 684는
모든 cycle에서 동일하다. 최초 inflated baseline PASS를 재사용하지 않는다. 이는
개발 도구 buffer의 준비 조건 정합이며 제품 누수 수정이나 장시간 leak-free 증명이
아니다. 측정 cycle의 heap slope 127,271.6 bytes/cycle은 진단값만 보존하며 수락
한도로 사용하지 않는다. 앞선 집중 근거는 `.local/vue3-evidence/v01-astra-medium-20261020/`,
최종 근거는 `.local/vue3-evidence/v01-integration-astra-medium-20261020/` 아래다.

## 제외·미검증 경계와 실행 인계

`src/vue/types.ts`의 finite branches와 `src/vue/model.ts` guards 기준으로 Filtered
leaf drag/transfer/append, Group pagination/append, Tree Detail/filter/transfer/
pagination, Viewport Group/Summary/Detail/filter/transfer/append는 NS다. Sparse
Viewport local sort는 타입 키 금지가 아닌 runtime-disabled NS다(state의 sort:false
투영·Table click/key 차단). Server query sorting까지 금지라고 해석하지 않는다.
Sparse gap copy 표현, grouped+filtered 편집, 다중 pinned 경계 span·가상 Detail을
동시에 섞는 편집 및 모든 mode/feature 순열은 NT다. 기존 개별 PASS로 대체하지 않는다.

추가 파일은 조합 spec·scroll-memory spec 2개(각 3 case), 전용 fixture 1개와 본 plan이다.
정의한 로컬 Chromium 범위의 조합 3·물리 2·bounded memory 1개를 최종 수락한다.
최종 주근거는 `endpoint-final-20261020T171209/final-summary.json`이다. 원본/snapshot
788개 입력 불변과 변경 perf spec 1개만의 delta로 `20261020T164709`의 fresh verify
(unit1,224/103파일·node137·build), E2E341, 동일 tarball matrix를 재사용했다.
Artifact SHA-256은 `2ac7678b40316b8ee8f772ca0e9b011278f51d4531eb78186952ea22815b0fe0`다.

첫 전체 perf58은 명령 PASS였지만 sparse 끝행 rendered≠clip 노출을 발견해 해당
수락을 철회했다. 보강 후 fresh lint PASS·full perf56 PASS/React heap1 FAIL/1 미실행,
같은 입력·threshold의 승인된 `serial-memory-recheck-20261020T171938`는 2 PASS다.
56개 근거+해당 serial 2개를 수락하며 새 전체58 fresh PASS로 합성하지 않는다.
React 최초 heap 실패 원인은 미확정이다. 제품/Core/React·공통 helper·설정·의존성은
수정하지 않았다. 이 최종 기록 후 별도 hash 재검증을 실행했다는 뜻은 아니다.
Firefox/WebKit·실제 모바일·OS clipboard·원격 CI·별도 AI 보안 스캔·외부 쓰기는
별도 미실행이다. 새 acceptance를 과거 source hash의 재사용만으로 선언하지 않는다.
