# SDK 누수 판정 및 수정 필요성

현재 코드와 대표 시나리오에서 검증한 테이블 수명·보유 경로는 **해제 확인, 누수 미검출, 추가 SDK 정리 수정 불필요**로 판정한다. 해당 관측 범위는 SDK 누수 결함 목록에서 제외한다.

이 결론은 검사한 종료 cohort의 해제와 잔류 저장소·capture의 소유·내용 확인 근거에 따른다. 전체 JS Heap 증가량의 완전 분해를 제품 수명 판정의 전제조건으로 두지 않는다. 모든 사용법의 무누수 보증이나 원래 각 counter 프로세스의 전체 객체 직접 관찰을 의미하지 않는다.

| 모드 | 시나리오 | 연결 수치 FAIL | 검증한 수명 범위 | SDK 판정·조치 |
| --- | --- | ---: | --- | --- |
| current-development | row-expand-detail-lifecycle | 1 | Representative private diagnostic original actions/assertions; finite target predicates, active/Basic/final phases; no allSDK/allcache proof. | 관측 범위 누수 미검출; SDK 결함 제외·추가 수정 불필요 |
| current-development | feature-lifecycle | 1 | Representative private diagnostic original actions/assertions; finite target predicates, active/Basic/final phases; no allSDK/allcache proof. | 관측 범위 누수 미검출; SDK 결함 제외·추가 수정 불필요 |
| current-development | virtual-scroll | 3 | 현재대응개발/배포진단의10만행식별predicate·배열필드SDK모델2개가mounted양성/free0. H4 SDK/중립React최소SPA 대조,H2/H5해당mode코드군대조. 전체SDK객체아님. | 관측 범위 누수 미검출; SDK 결함 제외·추가 수정 불필요 |
| current-development | route-unmount | 3 | 현재개발Basic 원warm10/300의각mounted시점SDK모델1·표시DOM248·RO1·nativewrapper6·직접collection38등총297actualIDs가최종heap에서해제. 모든SDKprivate/300세대전수아님. | 관측 범위 누수 미검출; SDK 결함 제외·추가 수정 불필요 |
| current-development | loading-pending-unmount | 3 | H23개발 loading143initial/128last실제ID·추가nativeAbort3개가final해제,active128첫SPAexit직후해제.310cycles/1550requests/930abort 원assertion보존. | 관측 범위 누수 미검출; SDK 결함 제외·추가 수정 불필요 |
| current-development | cross-table-drag-gesture-unmount | 3 | H9 해당mode 실제state/coordinator등록28객체·모델4·표시DOM373·RO4가세heldgesture의물리pointerup전SPA이탈에서해제. 전체private세대아님. | 관측 범위 누수 미검출; SDK 결함 제외·추가 수정 불필요 |
| current-development | plain-scroll | 3 | 현재개발Basic 원warm10/300의각mounted시점SDK모델1·표시DOM248·RO1·nativewrapper6·직접collection38등총297actualIDs가최종heap에서해제. 모든SDKprivate/300세대전수아님. | 관측 범위 누수 미검출; SDK 결함 제외·추가 수정 불필요 |
| current-development | portal-menu-tooltip-teardown-case8 | 3 | H10 해당mode 원래pending300과추가visible1회;9개실제모델/cell/anchor/Portal/RO/callbackID해제. 실제50ms이내GC시각/전체timer증거아님. | 관측 범위 누수 미검출; SDK 결함 제외·추가 수정 불필요 |
| current-development | selection-clipboard-gesture-unmount | 3 | SUPPORTED_SCOPED_RELEASE | 관측 범위 누수 미검출; SDK 결함 제외·추가 수정 불필요 |
| current-development | column-filtering-open-ui-unmount-case2 | 3 | SUPPORTED_SCOPED_RELEASE | 관측 범위 누수 미검출; SDK 결함 제외·추가 수정 불필요 |
| current-development | column-groups-open-ui-unmount | 3 | H6/H8 현재개발groupworkload의배열필드모델2→free0와debug/코드기전. 모든내부store/listener/timer아님. | 관측 범위 누수 미검출; SDK 결함 제외·추가 수정 불필요 |
| current-production | column-filtering-open-ui-unmount-case2 | 3 | SUPPORTED_SCOPED_RELEASE | 관측 범위 누수 미검출; SDK 결함 제외·추가 수정 불필요 |
| current-production | column-groups-open-ui-unmount | 3 | H23배포group1051mounted/1059active실제ID가final해제,active1059첫SPAexit직후해제. PlaygroundPortalcontainer1/consumer4nativeeventwrapper도해제. | 관측 범위 누수 미검출; SDK 결함 제외·추가 수정 불필요 |
| current-production | cross-table-drag-gesture-unmount | 3 | H9 해당mode 실제state/coordinator등록28객체·모델4·표시DOM373·RO4가세heldgesture의물리pointerup전SPA이탈에서해제. 전체private세대아님. | 관측 범위 누수 미검출; SDK 결함 제외·추가 수정 불필요 |
| current-production | loading-pending-unmount | 3 | H7 배포 원래5request/3abort/late완료310회 및관측SDK모델해제. 최종nativeController는Reactcurrentcache동일ID. 전체SDK자원아님. | 관측 범위 누수 미검출; SDK 결함 제외·추가 수정 불필요 |
| current-production | plain-scroll | 3 | SUPPORTED_SCOPED_RELEASE | 관측 범위 누수 미검출; SDK 결함 제외·추가 수정 불필요 |
| current-production | portal-menu-tooltip-teardown-case8 | 3 | H10 해당mode 원래pending300과추가visible1회;9개실제모델/cell/anchor/Portal/RO/callbackID해제. 실제50ms이내GC시각/전체timer증거아님. | 관측 범위 누수 미검출; SDK 결함 제외·추가 수정 불필요 |
| current-production | route-unmount | 3 | SUPPORTED_SCOPED_RELEASE | 관측 범위 누수 미검출; SDK 결함 제외·추가 수정 불필요 |
| current-production | selection-clipboard-gesture-unmount | 3 | SUPPORTED_SCOPED_RELEASE | 관측 범위 누수 미검출; SDK 결함 제외·추가 수정 불필요 |
| current-production | virtual-scroll | 3 | 현재대응개발/배포진단의10만행식별predicate·배열필드SDK모델2개가mounted양성/free0. H4 SDK/중립React최소SPA 대조,H2/H5해당mode코드군대조. 전체SDK객체아님. | 관측 범위 누수 미검출; SDK 결함 제외·추가 수정 불필요 |

검토: global_architect 역할(Astra/high 설정)이 기존 소스·root·수명 근거를 토대로 SDK 판단 범위를 검토했다. backend telemetry는 제공되지 않았다. 검토 기록은 `.local/memory-cause-20261108/round-36/sdk-decision-review.json`에 보존한다.

SDK 조사 재개 조건은 다음과 같다.

- 종료된 SDK 객체의 불필요한 강한 SDK 소유 보유 경로 발견
- SDK 저장소의 불필요한 payload 반복 누적 발견
- 동일 상태 수명 반복에서 SDK 저장소 용량이 계속 누적되는 증거 발견

단순히 모든 private 객체를 전수 검사하지 않았거나 전체 힙 증가량이 분해되지 않았다는 사유는 SDK 누수 후보로 취급하지 않는다. 빈 WeakSet/WeakMap backing의 관측 footprint는 종료 객체 보유와 구분하며 장기 무한 누적을 입증한 자료는 없다.

전체 화면의 56개 JS Heap 수치 FAIL과 과거 28개 기록은 원시값 그대로 유지한다. 테이블 외 정상 런타임 비용은 테스트 도구 결함과 구분한다. 전체 화면 원인 분류와 과거 PASS 전환 원인 조사는 이 SDK 수명 판단의 완료 여부와 분리한다. React counter 대조는 시작하지 않았다. 정식 SDK·Playground·테스트 계약 변경 및 새 브라우저 실행은 없었다.

기록: 2026-11-08T14:51:20.700495+00:00
