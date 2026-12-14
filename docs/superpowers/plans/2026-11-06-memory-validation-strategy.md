# 메모리 검증 체계 검토안 — 객체 해제와 전체 화면 증가율 분리

2026-11-06 사용자 요청에 따른 검토안이다. 실제 판정 기준·공개 API·package scripts·CI는 이번 작업에서 변경하지 않는다. 기존2% 및독립3×300·고정warmup10·중간FAIL보존을 유지한다.

## 이번 matched 비교의 결론

현재 candidate SHA `4bf7b89d8cff996381d5519b310a14eac7b5e7d73240d80f31f6fb87422740bd`의동일최소SPA번들에서Table군의유효실행을재사용하고React-only군만새profile로실행했다. React-only도동일패키지를import하고같은cohortpayload를생성하지만CominsTable을렌더하지않는다. 패키지·번들·런타임·HTTP자산이같고,각arm은실제SPA이동동안documenttoken과Reactroot를유지한다.

- 두군모두311cohort(10warmup+baseline1+측정300)의공통data/columns/onChangeData/getRowId/refholder/pageHost표본및행9330개의최종retiredAlive가0이었다.
- Table군에서만있는tableRoot/handle/getSelectedRows/setSelectedRow표본도해제됐다. React-only에해당표본이없는것을제품API검증PASS로계산하지않는다.
- 이최소기본구성의관측객체해제는확인했다. 숫자/문자열만남는내부캐시누적까지이번객체표본으로검증한것은아니며,모든기능·모든runtime의무누수나기존Playground전체힙증가원인을확정하지않는다.
- 두군은WeakRef/cohort이력을보관하고snapshot을수집하므로전체heap증가가누수량이아니다. 대조군증가분을차감해원래FAIL을없애지않는다.
- 각arm유효profile1회이며정식기본3×300이나활성6개수치검증을대체하지않는다. 현재출시메모리gate는미달이다.

## 권고1: 테스트 목적을 세 층으로 구분

| 층 | 목적 | 실행 환경 | 판정 |
|---|---|---|---|
| 제품 수명/보유 정확성 | 종료된제품객체를불필요하게강하게보유하는가 | 현재packedartifact+최소실제SPA,matchedReact-only | 양성대조통과후관측종료표본해제여부. 생존시GCroot/source/소유권을확인해제품결함판정 |
| 활성 기능 통합 수명 | 실제pending·gesture·popup등의정리책임 | 원래6개실제동작/소비자hook·callback계약 | 요청취소·늦은완료·리스너/타이머/observer/Portal등의실제경계와보유객체검증 |
| 전체 화면 수치 예산 | 장기반복후전체자원증가가허용범위인가 | 고정production조건과실제Playground·필수스크롤/SPA시나리오 | 기존JSHeap/DOMNodes/listeners각2%·독립3×300·중간체크포인트모두판정 |

객체수명검증이통과해도전체화면수치FAIL은그대로다. 전체화면수치FAIL만으로Table누수를확정하지않는다. 지원범위/공개계약에없는기능·플랫폼행렬을자동추가하지않는다.

## 권고2: 수치 실행과 귀속 진단의 계측을 분리

- 정식2%카운터실행에는per-instanceWeakRef/cohort이력·heap snapshot·allocation profiler를추가하지않는다. 브라우저안에반복횟수만큼늘어나는로그/샘플이력을남기지않는다. 노드측에는primitive측정값과artifact만저장한다.
- 보유진단은별도profile/실행으로명시하고WeakRef·snapshot을허용한다. 이실행의전체heap을정식수치PASS/FAIL이나제품누수량으로재사용하지않는다.
- console에실제객체를출력하거나ElementHandle/RemoteObject/이전props를검사도구가강하게잡지않는다. WeakRef읽기와GC를별도작업으로분리하고inspector group을정리한다.
- snapshot별대표강한경로와source소유권을검증한다. 관측된ID/type재사용문제때문에개별HeapID의단순차집합으로신규/해제를판정하지않는다. AllocationSite/Hole·정적모듈fixture를실제종료instance로오인하지않는다.
- observer/timer/RSS/native/cache등의보조범위는수집여부를표시한다. 미수집을0이나PASS로표현하지않는다. RSS와JS/native를합산하지않는다.

## 권고3: 계측 자체의 양성·음성 대조를 먼저 검증

- Mounted대상은살아있는것을확인하고,종료후에는해제되는지를확인한다.
- objectref는.current가실제handle을보관하는정상소비자패턴을사용한다. callbackref가값을보관하지않는경우handle생존1을기대하지않는다. render별갱신가능한handle은실제이탈직전최신대상을수집한다.
- 계측기단위검증에는고의강한보유→검출→보유해제→GC후해제의대조를둔다. 제품코드에고의누수를넣지않고주수치실행과섞지않는다.
- 전역state-shape검색의mounted양성과제한metadata경로탐색의양성은다른검증이다. 검출기가입증하는범위를명시한다.
- 이번초기무효profile처럼양성대조실패는제품FAIL/PASS가아닌실행무효다. raw와수정이유를보존하고재시도도실험상한에포함한다.

## 권고4: 최소 환경과 Playground의 차이를 한 단계씩 연결

1. 현재BareTable과동일한실제Playground기본설정(컬럼·pagination·theme·상태갱신callback)을같은패키지/동일bundle조건에맞춘다. 무조작30행만으로활성6개까지정상이라고확대하지않는다.
2. 이후필요하면문서/locale/예제래퍼/코드하이라이터등의층을한번에하나씩복원하는구체가설을정한다. 단순히더큰화면을반복하거나같은질문을metadata종류별로쪼개지않는다.
3. 수치초과여부와관계없이종료객체의불필요한보유나특정누적캐시등의증거가나타나면해당source의해제책임을추적한다. 코드/JIT/캐시증가만으로제품수정에착수하지않는다.
4. 실제useViewport소비자hook전체와직접onViewportRequestfixture는같은coverage가아니다. 검증공백은별도기록하고누수증거로포장하지않는다.

이단계들은향후실행제안이며이번비교후자동연속실험을승인한것은아니다.

## 권고5: 완료와 운영 규칙

- 원인조사한회차는30분·가설1·새실험최대2회다. 기존자료재분석/Astra시간포함. 다음회차는목표의명시재개조건을따른다.
- 수정은종료제품객체→불필요강한root→제품source→수정전실패회귀가확보된경우에만한다. 수정후focused회귀→해당시나리오→의미있는마지막변경후필수전체gate를실행한다.
- 원인귀속·수정안과의미있는수정후최종메모리판정은Astra/high읽기전용독립리뷰를자동실행하되같은소스/증거리뷰는재사용한다.
- 보고서에는테스트목적·package/bundle/browser/runtime·조건·표본·수치·root/source·PASS/FAIL/무효/미실행·coverage한계·사용시간/실험수를표시한다.
- 현재2%기준/고정baseline/warmup을완화하거나code/native/control증가분을차감하는변경은이검토에포함하지않는다. 필요하다면근거를갖춰별도로사용자가결정한다.
