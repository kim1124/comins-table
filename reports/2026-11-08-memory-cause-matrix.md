# 0.2.4 메모리 FAIL 원인·수정 계획 진행표

현재 SDK 판단 갱신: 2026-11-08T14:54:03.750105+00:00. **검증한 테이블 수명 경로는 해제 확인·누수 미검출·추가 SDK 수정 불필요**이며 해당 범위는 SDK 누수 결함 목록에서 제외한다. [SDK 판정표](2026-11-08-sdk-retention-status.md)와 [소유 주체별 조치 계획](2026-11-08-memory-owner-action-plan.md)을 우선 참조한다. 아래 정식56개 수치 FAIL과 역사적 조사 기록은 별도 보존하며, 전체 수치 원인 분류의 완료를 뜻하지 않는다.

갱신: 2026-11-08T12:31:20.652422+00:00

현재 56개 실행 FAIL(개발29·배포27)과 과거28개 기록을 보존한다. 아래 표는 조사 진행표이며 최종 원인 확정·출시 합격 보고가 아니다. 원래 counter 실행과 별도 진단을 구분한다. JS Heap 원시 증가율은 반올림하지 않는다. DOM·리스너 및 모든 실패 체크포인트·조건·원시 SHA는 상세 CSV와 원본 inventory에 유지한다.

[전체 상세 CSV](../.local/memory-cause-20261108/progress.csv) · [전체 inventory](../.local/memory-cause-20261108/inventory.json)

## 실행별 수치 FAIL

| 실행 ID | 원인군 | JS Heap 기준(B) | 측정(B) | 증가율(%) | 실패 시점 |
| --- | --- | ---: | ---: | ---: | --- |
| current-development/row-expand-detail-lifecycle/None | C01 | 21061884 | 22004564 | 4.4757629469424485 | row-expand-detail-lifecycle:cycle-9 |
| current-development/feature-lifecycle/None | C02 | 19500100 | 20850680 | 6.926015764021723 | feature-lifecycle:after-basic |
| current-development/virtual-scroll/1 | C03 | 16750100 | 17507256 | 4.520307341448708 | unmounted |
| current-development/route-unmount/2 | C04 | 17354832 | 18149740 | 4.580326677895815 | cycle-300 |
| current-development/loading-pending-unmount/2 | C05 | 18440624 | 19395256 | 5.176787943835307 | mounted-300 |
| current-development/cross-table-drag-gesture-unmount/2 | C06 | 19916584 | 20688456 | 3.87552403564788 | mounted-300 |
| current-development/cross-table-drag-gesture-unmount/3 | C06 | 19925080 | 20713636 | 3.9576051890381367 | mounted-300 |
| current-development/loading-pending-unmount/3 | C05 | 18443332 | 19413944 | 5.262671625712751 | mounted-300 |
| current-development/plain-scroll/1 | C07 | 16705360 | 17237748 | 3.186929225110982 | unmounted |
| current-development/route-unmount/3 | C04 | 17352740 | 18133212 | 4.497687396918296 | cycle-300 |
| current-development/portal-menu-tooltip-teardown-case8/1 | C08 | 17116872 | 18251692 | 6.6298328339430235 | cycle-300 |
| current-development/cross-table-drag-gesture-unmount/1 | C06 | 19929592 | 20750212 | 4.117595583492125 | mounted-200 |
| current-development/loading-pending-unmount/1 | C05 | 18441396 | 19398636 | 5.190713327776271 | mounted-200 |
| current-development/virtual-scroll/2 | C03 | 16770452 | 17505244 | 4.381468072536149 | unmounted |
| current-development/plain-scroll/3 | C07 | 16709412 | 17256204 | 3.2723593146186114 | unmounted |
| current-development/portal-menu-tooltip-teardown-case8/3 | C08 | 17115160 | 18247084 | 6.613575333213362 | cycle-300 |
| current-development/route-unmount/1 | C04 | 18553968 | 19287076 | 3.951219491162214 | mounted-300 |
| current-development/plain-scroll/2 | C07 | 16710736 | 17263708 | 3.3090822570591745 | unmounted |
| current-development/virtual-scroll/3 | C03 | 16766796 | 17520608 | 4.49586194046853 | unmounted |
| current-development/portal-menu-tooltip-teardown-case8/2 | C08 | 17125116 | 18247668 | 6.5550037734050965 | cycle-300 |
| current-development/selection-clipboard-gesture-unmount/2 | C09 | 17860276 | 18881412 | 5.717358455154892 | cycle-300 |
| current-development/column-filtering-open-ui-unmount-case2/1 | C10 | 18314284 | 19343952 | 5.622212694746898 | cycle-300 |
| current-development/column-groups-open-ui-unmount/1 | C11 | 19475216 | 22679808 | 16.454718653698116 | mounted-100 |
| current-development/selection-clipboard-gesture-unmount/3 | C09 | 17859068 | 18938336 | 6.0432492893806105 | cycle-200 |
| current-development/column-groups-open-ui-unmount/3 | C11 | 19463748 | 23041004 | 18.37907067025323 | mounted-300 |
| current-development/column-filtering-open-ui-unmount-case2/3 | C10 | 18320064 | 19386008 | 5.818451289253138 | cycle-300 |
| current-development/selection-clipboard-gesture-unmount/1 | C09 | 18131220 | 18869704 | 4.0729967426350795 | cycle-300 |
| current-development/column-groups-open-ui-unmount/2 | C11 | 19480768 | 23043796 | 18.289977068665873 | mounted-300 |
| current-development/column-filtering-open-ui-unmount-case2/2 | C10 | 18304644 | 19364700 | 5.791186105558786 | cycle-300 |
| current-production/column-filtering-open-ui-unmount-case2/1 | C12 | 8855040 | 9887240 | 11.656638479329287 | mounted-300 |
| current-production/column-filtering-open-ui-unmount-case2/2 | C12 | 8215920 | 9133652 | 11.170167 | cycle-300 |
| current-production/column-filtering-open-ui-unmount-case2/3 | C12 | 8843356 | 9842120 | 11.293947682305225 | mounted-300 |
| current-production/column-groups-open-ui-unmount/1 | C13 | 7659484 | 8525840 | 11.310892483096772 | cycle-300 |
| current-production/column-groups-open-ui-unmount/2 | C13 | 7659552 | 8516892 | 11.193082833042975 | cycle-300 |
| current-production/column-groups-open-ui-unmount/3 | C13 | 7656856 | 8514964 | 11.207054174716099 | cycle-300 |
| current-production/cross-table-drag-gesture-unmount/1 | C14 | 8447440 | 9168152 | 8.53172085270804 | mounted-200 |
| current-production/cross-table-drag-gesture-unmount/2 | C14 | 8439464 | 9149644 | 8.414989387951652 | mounted-200 |
| current-production/cross-table-drag-gesture-unmount/3 | C14 | 8443876 | 9179788 | 8.715334048013021 | mounted-200 |
| current-production/loading-pending-unmount/1 | C15 | 7989676 | 8847752 | 10.739809724449403 | mounted-300 |
| current-production/loading-pending-unmount/2 | C15 | 7986796 | 8822100 | 10.458561856343895 | mounted-300 |
| current-production/loading-pending-unmount/3 | C15 | 7988608 | 8829964 | 10.53194749323036 | mounted-300 |
| current-production/plain-scroll/1 | C16 | 6822732 | 7211488 | 5.697952081365647 | unmounted |
| current-production/plain-scroll/2 | C16 | 6820672 | 7215852 | 5.793857262158332 | unmounted |
| current-production/plain-scroll/3 | C16 | 6823448 | 7210276 | 5.669098672694509 | unmounted |
| current-production/portal-menu-tooltip-teardown-case8/1 | C17 | 7371528 | 8031228 | 8.949297893191208 | cycle-300 |
| current-production/portal-menu-tooltip-teardown-case8/2 | C17 | 7376620 | 8039060 | 8.980264674064815 | cycle-300 |
| current-production/portal-menu-tooltip-teardown-case8/3 | C17 | 7366096 | 8027404 | 8.97772714338776 | cycle-300 |
| current-production/route-unmount/1 | C18 | 7675596 | 8316188 | 8.345827477110571 | mounted-300 |
| current-production/route-unmount/2 | C18 | 7671624 | 8314128 | 8.375071562422768 | mounted-300 |
| current-production/route-unmount/3 | C18 | 7677956 | 8321948 | 8.387544810103105 | mounted-300 |
| current-production/selection-clipboard-gesture-unmount/1 | C19 | 8715192 | 9819852 | 12.675108018274297 | mounted-300 |
| current-production/selection-clipboard-gesture-unmount/2 | C19 | 8718984 | 9758500 | 11.922444174688243 | mounted-200 |
| current-production/selection-clipboard-gesture-unmount/3 | C19 | 8715944 | 9814620 | 12.60535863929369 | mounted-300 |
| current-production/virtual-scroll/1 | C20 | 7088556 | 7444608 | 5.022912988202393 | unmounted |
| current-production/virtual-scroll/2 | C20 | 7085524 | 7443868 | 5.05741000947848 | unmounted |
| current-production/virtual-scroll/3 | C20 | 7089628 | 7443368 | 4.989542469647209 | unmounted |

## 원인군별 보유·소유·최소 변경 계획

SDK 함수가 실행 소스인 compiled code도 V8 저장 기전에 기여한다. V8 보유라는 이유로 SDK의 실제 메모리 기여를 0으로 취급하지 않는다. 별도 진단의 유한 객체 해제를 모든 SDK 객체·캐시 해제로 확대하지 않는다.

| 원인군 | 환경 / 시나리오 | 현재 확인 범위 | 수정 계획과 남은 검증 |
| --- | --- | --- | --- |
| C01 | current-development / row-expand-detail-lifecycle (1회) | H26 원동작 유지 private collector·identity guard. 검사한 모델/DOM/RO/callback 해제, 실제 Ref API handle+20methods 해제. H25 원legacy helper와 snapshot 조합의 ID 불연속 확정. | 공식 counter 유지. 별도 retainer만 persistent session·anchor guard. 전체 수치 증가·debug 잔여 소유는 조사 중. |
| C02 | current-development / feature-lifecycle (1회) | H26 원동작 유지 private collector·identity guard. 검사한 모델/DOM/RO/callback 해제, 실제 Ref API handle+20methods 해제. H25 원legacy helper와 snapshot 조합의 ID 불연속 확정. | 공식 counter 유지. 별도 retainer만 persistent session·anchor guard. 전체 수치 증가·debug 잔여 소유는 조사 중. |
| C03 | current-development / virtual-scroll (3회) | 개발 H2·배포 H5 tier 대조와 H4 최소 실제 SPA/SDK 없는 React 대조에서 한정 수명/코드 기전 관측. | 추가 SDK cleanup 근거 없음. 과거 PASS→FAIL 전환의 원 실행 객체/trace 부재는 별도 공백. 현재 기전으로 소급 확정하지 않음. |
| C04 | current-development / route-unmount (3회) | H19/21 배포 인과 대조·H22 개발 actual root/source. 관측 SDK 수명, 문서 cache·Sidebar 렌더 소유와 Code 증가 분리. | 기존 cleanup·문서/전역 store 보존. 전체 원 수치 증가의 잔여 기여와 장기 상한은 별도 확인. |
| C05 | current-development / loading-pending-unmount (3회) | H7 또는 H23 pending/late completion·Portal·native callback 종료 표본 해제. React root cache controller와 SDK 빈 WeakSet backing 구분. | 기존 abort/version/finally/Portal cleanup 보존. 관측 밖 callback/store와 전체 원 수치 원인 확정은 미완료. |
| C06 | current-development / cross-table-drag-gesture-unmount (3회) | H9/10/14/15 종료 표본 해제. H27 실제 소스에 연결한 Code·직접 metadata 증가 및 잔여 root 표본 확인. | 표본 추가 SDK cleanup 근거 없음. 잔여 class 전체 소유·상한을 기존 snapshot에서 집계한 뒤 미분리 경로만 대조. |
| C07 | current-development / plain-scroll (3회) | H19/21 배포 인과 대조·H22 개발 actual root/source. 관측 SDK 수명, 문서 cache·Sidebar 렌더 소유와 Code 증가 분리. | 기존 cleanup·문서/전역 store 보존. 전체 원 수치 증가의 잔여 기여와 장기 상한은 별도 확인. |
| C08 | current-development / portal-menu-tooltip-teardown-case8 (3회) | H9/10/14/15 종료 표본 해제. H27 실제 소스에 연결한 Code·직접 metadata 증가 및 잔여 root 표본 확인. | 표본 추가 SDK cleanup 근거 없음. 잔여 class 전체 소유·상한을 기존 snapshot에서 집계한 뒤 미분리 경로만 대조. |
| C09 | current-development / selection-clipboard-gesture-unmount (3회) | H9/10/14/15 종료 표본 해제. H27 실제 소스에 연결한 Code·직접 metadata 증가 및 잔여 root 표본 확인. | 표본 추가 SDK cleanup 근거 없음. 잔여 class 전체 소유·상한을 기존 snapshot에서 집계한 뒤 미분리 경로만 대조. |
| C10 | current-development / column-filtering-open-ui-unmount-case2 (3회) | H9/10/14/15 종료 표본 해제. H27 실제 소스에 연결한 Code·직접 metadata 증가 및 잔여 root 표본 확인. | 표본 추가 SDK cleanup 근거 없음. 잔여 class 전체 소유·상한을 기존 snapshot에서 집계한 뒤 미분리 경로만 대조. |
| C11 | current-development / column-groups-open-ui-unmount (3회) | H6/8/13 actual currentHook/React debug·최적화 Code 경로 및 제어/복원 관측. H13 mounted200 진단 peak17.080109%. | React private 필드·JIT flag를 제품에 적용하지 않음. 정상 상한·전체 원 수치 기여는 미완료. |
| C12 | current-production / column-filtering-open-ui-unmount-case2 (3회) | H9/10/14/15 종료 표본 해제. H27 실제 소스에 연결한 Code·직접 metadata 증가 및 잔여 root 표본 확인. | 표본 추가 SDK cleanup 근거 없음. 잔여 class 전체 소유·상한을 기존 snapshot에서 집계한 뒤 미분리 경로만 대조. |
| C13 | current-production / column-groups-open-ui-unmount (3회) | H7 또는 H23 pending/late completion·Portal·native callback 종료 표본 해제. React root cache controller와 SDK 빈 WeakSet backing 구분. | 기존 abort/version/finally/Portal cleanup 보존. 관측 밖 callback/store와 전체 원 수치 원인 확정은 미완료. |
| C14 | current-production / cross-table-drag-gesture-unmount (3회) | H9/10/14/15 종료 표본 해제. H27 실제 소스에 연결한 Code·직접 metadata 증가 및 잔여 root 표본 확인. | 표본 추가 SDK cleanup 근거 없음. 잔여 class 전체 소유·상한을 기존 snapshot에서 집계한 뒤 미분리 경로만 대조. |
| C15 | current-production / loading-pending-unmount (3회) | H7 또는 H23 pending/late completion·Portal·native callback 종료 표본 해제. React root cache controller와 SDK 빈 WeakSet backing 구분. | 기존 abort/version/finally/Portal cleanup 보존. 관측 밖 callback/store와 전체 원 수치 원인 확정은 미완료. |
| C16 | current-production / plain-scroll (3회) | H19/21 배포 인과 대조·H22 개발 actual root/source. 관측 SDK 수명, 문서 cache·Sidebar 렌더 소유와 Code 증가 분리. | 기존 cleanup·문서/전역 store 보존. 전체 원 수치 증가의 잔여 기여와 장기 상한은 별도 확인. |
| C17 | current-production / portal-menu-tooltip-teardown-case8 (3회) | H9/10/14/15 종료 표본 해제. H27 실제 소스에 연결한 Code·직접 metadata 증가 및 잔여 root 표본 확인. | 표본 추가 SDK cleanup 근거 없음. 잔여 class 전체 소유·상한을 기존 snapshot에서 집계한 뒤 미분리 경로만 대조. |
| C18 | current-production / route-unmount (3회) | H19/21 배포 인과 대조·H22 개발 actual root/source. 관측 SDK 수명, 문서 cache·Sidebar 렌더 소유와 Code 증가 분리. | 기존 cleanup·문서/전역 store 보존. 전체 원 수치 증가의 잔여 기여와 장기 상한은 별도 확인. |
| C19 | current-production / selection-clipboard-gesture-unmount (3회) | H9/10/14/15 종료 표본 해제. H27 실제 소스에 연결한 Code·직접 metadata 증가 및 잔여 root 표본 확인. | 표본 추가 SDK cleanup 근거 없음. 잔여 class 전체 소유·상한을 기존 snapshot에서 집계한 뒤 미분리 경로만 대조. |
| C20 | current-production / virtual-scroll (3회) | 개발 H2·배포 H5 tier 대조와 H4 최소 실제 SPA/SDK 없는 React 대조에서 한정 수명/코드 기전 관측. | 추가 SDK cleanup 근거 없음. 과거 PASS→FAIL 전환의 원 실행 객체/trace 부재는 별도 공백. 현재 기전으로 소급 확정하지 않음. |

## 확정한 계측 결함과 회귀 계획

H25에서 원legacy helper 전체 호출 뒤 계속 강하게 보유한 같은8개 대상의 snapshot ID가 두 번 변경됐고 persistent-session 대조에서는 유지됐다. 이는 별도 retainer 진단의 ID 연속성 결함이다. 공식 counter 수치 자체의 오류나 SDK 누수 원인이 입증된 것은 아니다.

최소 대응은 공식 counter를 유지하고 private retainer 경로에만 session 공유·태그/구조/ID 불변 guard를 적용하는 것이다. 회귀는 helper 호출 시 ID 변경을 탐지하는 수정 전 실패, persistent 경로의 동일 대상 ID 유지 및 held/drop 유효성, 실제 SPA 종료 후 유한 제품 대상 부재로 구성한다. H26은 이 한정 진단을 수행했고 Astra/high 독립 리뷰가17snapshot과 실제 Ref API 소스 경로를 확인했다. 공식 테스트 계약 반영은 이번 권한 밖이며 실행하지 않았다.

## 미완료와 다음 조사

H27은8개 조건·32단계·16비교를 신규 브라우저0회로 분석했다. snapshot self-size의 V8 union과 미분류 잔여를 분리했으며 이 합계를 원 JSHeap 증가량으로 사용하지 않는다. 남은 표본에는 V8 retained_maps/relocation, React debug stack, Performance 기록·Blink 캐시 경로가 있다. DevTools/UtilityScript 경유도 보존한다. 대표 경로를 전체 class 증가의 소유자나 정상 상한으로 확정하지 않는다.

다음은 잔여 class의 전체 구성원 소유 경로 집계와 source 연결이다. 새 인과 실험은 그 결과에서 특정된 경로에만 설계한다. 원시 자료가 없는 역사 전환은 필요한 자료와 판정 영향 범위를 유지한다. 전체 Goal은 active·미완료이며 SDK/Playground/공식 테스트·버전·태그·원격은 변경하지 않았다.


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
