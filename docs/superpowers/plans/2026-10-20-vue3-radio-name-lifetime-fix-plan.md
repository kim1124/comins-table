# Vue 3 radio name 수명 수정 계획

작성일: 2026-10-20 KST. 설계 역할: `gpt-6-astra`, reasoning `high`.
이 문서는 수정 계획이며 제품 구현·실험·출시 수락 결과가 아니다.

## 1. 결정과 승인 범위

**권장 수정 범위는 A→B의 단계적 진행이다.** A는 테이블 인스턴스 안에서 논리적
radio identity를 유지하고, 동시에 존재하는 복제 control만 별도 occurrence로 구분한다.
B는 실제 해제된 테이블의 radio namespace를 재사용한다. A로 같은 행의 가상 스크롤
재방문을 개선하고, B까지 진행하여 기존 화면 진입당 +15의 고정 반복 workload를 검증한다.

기존 MEM01의 **화면 진입당 +15**는 테이블 전체가 새로 mount되는 경로이므로
A만 구현하면 이 증가가 남는다. A는 중간 완료 단계이며 이번 수정 목표의 최종 수락이
아니다. B의 수명 검증에서 현재 지원 경로를 안전하게 다루지 못하는 문제가 발견되면
원인과 필요한 변경을 반영하여 계획을 갱신한다. A 결과로 B의 완료를 대체하지 않는다.

현재 요청으로 수행하는 변경은 이 계획 파일 하나다. 계획 승인과 구현 승인을
구분한다. 아래 제품·테스트 파일 변경, 신규 측정, 전체 게이트는 향후 구현 범위이며
이번 작업에서 실행하지 않는다. 원격 쓰기·publish·배포는 포함하지 않는다.

## 2. 기준과 확인된 원인

- 실제 Git root: `data-table`.
- 브랜치: `codex-0.3.0-vue3`.
- HEAD: `f1053c9853cd01e6ce2a847a0a74a3d2539b92d8`와 기존 dirty/untracked 작업.
  동일 HEAD만으로 입력 동일성을 판정하지 않는다.
- 적용 정책: 공식 Governance main
  `68309e2d27d4727ee3727a651343963766ff067e`의 Contract v1.12.
  검증된 로컬 사본 `.local/governance-refresh-20261020/canonical/COMINS_CONTRACT.md`를
  읽었다. 기존 변경은 보존한다.
- 원인 자료: ignored `.local/vue3-evidence/vue-native-cause-sol-high-20261020/`의
  `analysis.md`, `verification.json`, `summary.json`. 아래 수치는 **기록된 증거 재사용**이며
  계획 작성 중 재측정하지 않았다.

가상화 화면 진입은 기본 테이블 외에 component-large 테이블을 mount한다.
초기 radio DOM 45개/논리 그룹 15개이며 기본 테이블만 스크롤하면 native group은
15개로 고정된다. Radio 테이블 자체의 down/up은 native group
15→40→55, Basic 복귀 후 DOM radio 0/native 55 전부 빈 backing이었다.

`src/vue/BuiltInControl.vue`는 control setup마다 `useId()`와 `nextRadioId++`로
새 이름을 만든다. 실제 실행 Chromium revision
`971a7443b0c9b0a9b2860529b33331b76077ec62`의 문서 소유 map은 성능 이유로
빈 RadioButtonGroup을 유지한다는 원인 자료가 있다. 제품 없는 순수 HTML 30회
대조도 unique name 0→30, 재사용 name 0→1이었다. 이는 재사용 방향의 근거이며
제품 구현의 선택 독립성·안전성 검증을 대신하지 않는다.

MediaQueryFeatureExpNode는 새 thead/tfoot 평가와 Chromium UA functional media
StyleEngine cache 경로에 해당한다. 관측된 scroll/resize 증분은 0이다.
이 현상을 이번 radio 수정에 합치거나 framework/Core 누수로 확정하지 않는다.
Native 개수·shallow 크기로 MEM01 raw JSHeapUsedSize +15.34%의 기여율을 계산하지 않는다.

## 3. 소스 경계와 호환성

| 확인한 파일 | 설계에 반영할 현재 계약 |
| --- | --- |
| `src/vue/CominsTable.vue` | `cellDefault`와 `headerDefault`에서 BuiltInComponents를 만든다. 행은 `row.key`, 열은 `column.id`로 렌더링한다. Detail은 `renderRowDetail`의 사용자 콘텐츠다. |
| `src/vue/transfer.ts` | 테이블 setup마다 모듈 단조 counter로 `instanceId`를 만들며 transfer 설정이 없어도 존재한다. 같은 인스턴스에서 안정적이고 Detail DOM ID에도 이미 사용된다. |
| `src/vue/built-in-components.ts` | component 원본 배열 index와 명시적 `id`가 있다. 현재 VNode key는 type과 id 또는 index다. 방향별 필터 후 index를 새 identity로 삼으면 안 된다. |
| `src/vue/render-content.ts`, `test/vue-render-contract.test.ts` | defaultContent와 DefaultContent를 복제하여 여러 곳에 동시에 배치할 수 있다. 같은 논리 cell 안에서도 실제 radio group 여러 개가 존재할 수 있다. |
| `src/vue/component-types.ts`, `component-validation.ts` | radio props는 global native props와 value/disabled만 허용한다. radio의 사용자 name/form/defaultValue는 현재 공개 입력이 아니며 runtime도 거부한다. 다른 input/select의 name/form 전달은 그대로 유지한다. |
| `src/core.ts`, `src/core/` | 정적 검색에서 radio/name 생성 코드가 없었다. Core의 행·열 identity는 입력으로 재사용하되 DOM 이름 정책을 Core로 이동하지 않는다. |
| `src/component-renderer.tsx` | React radio는 row/column 기반 이름을 사용한다. 여러 테이블·여러 component의 충돌 가능성을 별도 확인해야 하므로 안전한 정답이나 무누수 비교군으로 단정하지 않는다. |
| `docs/user/28-vue-preview.md` | 교체 기반 data/columns/getRowId, 숫자 1과 문자열 `"1"` 구분, client-only 계약이다. SSR/hydration 지원을 추가하지 않는다. |

`useVueTransfer().instanceId`를 A의 내부 table namespace로 재사용하면 기존 수명
패턴과 맞고 새 전역 registry를 만들지 않아도 된다. Transfer의 공개 tableId,
사용자 wrapper id, 행 object identity, 화면 경로, 표시 index는 namespace로 쓰지 않는다.
여러 Vue app이 **같은 설치 모듈**을 사용하는 경우에도 모듈 counter가 공유된다.
독립 번들로 중복 로드된 라이브러리 사이의 identity 보장은 현재 확인되지 않았으며,
이를 지원 보장으로 확대하는 작업은 B의 scope 결정 대상이다.

## 4. 대안 비교

| 대안 | 해결되는 범위 | 남는 문제와 판단 |
| --- | --- | --- |
| A. 인스턴스 namespace + 논리 identity + 활성 occurrence | 같은 테이블에서 같은 행/열/component 재방문 및 헤더 재표시의 불필요한 이름 변경 | 신규 행·열·component 방문과 새 테이블 mount마다 이름 공간이 늘어난다. 최소 중간 단계로 사용하며 단독 최종안으로 채택하지 않는다. |
| B. 해제 후 재사용하는 table namespace + A | 동일 document의 순차 화면 재mount에서도 같은 논리 집합 이름 재사용 | 해제 시점, 여러 app, 동시 mount/전환, KeepAlive/Teleport 경계를 추가 검증해야 한다. MEM01 +15 대응을 위해 A 다음에 진행할 권장 범위다. |
| C. 살아 있는 radio control에 유한 slot name 대여 | 서로 다른 행을 계속 방문해도 동시 live control 수에 가까운 상한을 목표로 할 수 있다 | 행 의미와 name이 분리된다. DOM 제거 전 재사용, 옵션 checked 반영 순서, focus/키보드/폼, 복제 콘텐츠가 위험하다. 가상 viewport index modulo 사용은 금지한다. 별도 설계 범위다. |
| D. 모든 테이블에 공통 row/column name | 단순 반복에서 이름 수가 줄어 보일 수 있음 | 동시 테이블·헤더·여러 radio가 하나의 native group으로 합쳐질 수 있어 채택하지 않는다. |

단조 counter를 control에서 table로 옮기는 것만으로 fresh table mount 누적은
해결되지 않는다. A와 B 모두 서로 다른 논리 행을 무한히 방문하는 문서에서 native
cache의 전역 상한을 보장하지 않는다. 그 요구에는 C 또는 다른 별도 수명 정책이 필요하다.

## 5. 권장안 A의 구현 설계

### 5.1 내부 identity 전달

내부 전용 `src/vue/radio-identity.ts`를 추가하여 tuple 직렬화와 활성 occurrence
관리를 담당한다. 공개 export·사용자 payload·component.props에는 내부 정보를 넣지 않는다.

`CominsTable.vue`가 인스턴스별 scope를 하나 만들고 `cellDefault`/`headerDefault`에서
BuiltInComponents에 내부 prop으로 전달한다. provide/inject에 의한 임의 상위 테이블
탐색보다 현재 명시적 `h(...)` 경로를 따른다. 최종 control에도 별도 내부 prop으로 전달한다.
내부 props는 실제 DOM attrs로 fallthrough하지 않도록 선언·차단한다.

이름의 논리 부분은 충돌 없는 직렬화로 다음 정보를 담는다.

```text
table instance namespace
area = cell | header
cell: 기존 row.key / header: 전용 sentinel
column.id
component = [explicit-id, id] | [original-index, index]
component type = radio
동시에 살아 있는 같은 논리 control의 occurrence 번호
```

구분자로 단순 문자열을 이어 붙이거나 hash 충돌을 무시하지 않는다. 예를 들어
문자열 tuple의 JSON 직렬화처럼 경계를 보존하는 방식으로 빈 문자열·구분자·Unicode를
다룬다. 기존 typed row.key를 사용하여 숫자 1과 문자열 `"1"`을 구분하고,
component 명시 ID `"0"`과 fallback index 0도 구분한다.

열 순서 이동, 행 정렬·필터·pagination·가상 재방문, 같은 ID의 row object 교체는
논리 이름을 바꾸지 않는다. 값과 callback은 **현재 payload**를 사용한다.
columns 교체 후 같은 column.id/component id면 유지하고, 실제 ID 변경은 새 논리 그룹이다.
명시 ID가 없는 component 배열 재배치는 기존 index 기반 identity 한계를 유지한다.
이름 안정성만을 위해 공개 component ID를 새로 요구하지 않는다.

### 5.2 중복 렌더링과 활성 occurrence

일반 cell에는 occurrence 0을 사용한다. 같은 defaultContent/DefaultContent의 동시
복제는 활성 occurrence 중 최소 미사용 번호를 대여하여 서로 다른 native group으로 만든다.
행 ID와 열 ID만 같은 두 테이블은 table namespace로 분리한다.

scope의 Map에는 **현재 살아 있거나 DOM 제거가 아직 끝나지 않은 예약**만 보관한다.
키는 문자열 tuple, 값은 활성 번호 Set이며 row/data/column/VNode/DOM/callback을 저장하지
않는다. 마지막 occurrence 반환 시 Map entry를 삭제한다. 방문한 행 전체의 이름 Map,
WeakMap 뒤의 강한 history, 누적 free-list는 만들지 않는다. 비가상 대량 테이블의 메모리는
실제 live control 수에 비례하며 가상 테이블에서는 window와 동시 복제 수에 비례한다.
마지막 control/table 해제 후 활성 Map과 예약은 0이어야 한다.

이름은 tuple에서 다시 계산하므로 Map entry를 제거해도 이후 재방문에서 occurrence 0을
재구성할 수 있다. 다른 행으로 바뀌는 control에 과거 row payload를 closure로 붙잡지 않는다.

예약은 radio가 실제 렌더링되는 경로에서만 만든다. render마다 새 예약을 생성하지 않고,
같은 논리 key에서는 유지한다. 내부 prop 변화와 직접 control의
radio→input→radio 변경도 처리한다. 논리 key가 바뀔 때 새 예약을 준비하되,
이전 input이 DOM에서 제거되거나 새 name으로 patch되기 **전**에 이전 예약을 풀지 않는다.
`onUpdated`/`onUnmounted` 등 DOM patch 이후 반환과 idempotent release를 사용하고,
짧은 시간의 여러 prop 변경·unmount에서도 예약이 남지 않도록 회귀한다.
표준 경로의 type 변경은 기존 type별 VNode key로 remount된다.

기존 unit test는 내부 BuiltInControl을 직접 mount한다. 공용 export가 아닌 이 경로의
테스트 helper에 내부 scope/identity를 명시적으로 제공하여 운영 경로와 같은 규칙을
사용한다. 누락 identity를 조용히 전역 고유 name으로 대체하는 숨은 fallback은 두지 않는다.
test helper 수정은 제품 API 확장이 아니다.

### 5.3 지원 경계

- Header와 Cell은 별도 area다. 같은 column과 component ID여도 서로 선택을 해제하면 안 된다.
- Detail 사용자 renderer의 native radio/name은 사용자 소유다. 이를 순회하거나 rewrite하지
  않는다. Detail 안에 중첩된 CominsTable은 자기 table scope를 갖는다.
- Native `input type=radio`를 custom renderer로 만든 경우의 name과 form도 변경하지 않는다.
  radio built-in에 custom name 지원을 추가하거나 기존 거부 계약을 완화하지 않는다.
- 같은 component 목록의 명시적 중복 ID는 현재 validator가 거부하므로 그 결과를 유지한다.
  같은 table의 중복 row/column ID는 기존 VNode key/selection 경로도 모호하며, 확인한
  일반 경로에 일관된 사전 거부가 없었다. 새 이름 정책이 이 입력을 지원한다고 선언하지 않는다.
  생존한 control은 occurrence로 분리하되 row 편집/선택 의미까지 정상화하는 것은 별도 API
  문제다. 중복 입력 회귀에서 새 crash나 group 결합이 생기면 원인을 분리하고 Core 검증을
  임의 추가하지 않는다.
- Form/ShadowRoot가 다른 환경에서도 테이블 namespace는 유지한다. 현재 built-in의
  form props 계약은 확대하지 않는다. 동시 native group 독립성은 같은 document/form을
  공유하는 더 엄격한 배치에서도 확인한다.
- module 평가 시 DOM 접근을 추가하지 않는다. client-only 경계를 유지하며 SSR ID
  재현성·hydrate 일치를 완료 조건으로 주장하지 않는다.

## 6. 후속안 B: 화면 전체 재mount의 이름 재사용

B는 A의 독립성과 회수 계약을 확인한 뒤 진행할 권장 두 번째 단계다.
현재 A와 B 모두 구현 승인은 없으며, 이 문서 작성이 구현 승인을 대신하지 않는다.
기존 transfer.instanceId를 재사용 가능하게 바꾸지 않는다.
Transfer와 Detail ID의 수명은 그대로 두고 **radio 전용 namespace allocator**를 둔다.

권장 후속 출발점은 같은 설치 모듈의 client lifetime에서 활성 table 번호를 대여하는
작은 allocator다. 최소 미사용 정수를 배정하고 table의 실제 DOM 해제 완료 후 반환한다.
모듈 상태에는 활성 번호만 보유하고 table/row/DOM 참조를 보유하지 않는다. 순차 mount에서
같은 번호를 재사용하며, 살아 있는 두 table/app에는 다른 번호를 준다. A의 tuple과
occurrence 처리는 그대로 사용한다. setup 도중 실패한 mount의 예약 회수도 테스트한다.

다음 조건을 만족하기 전 B를 구현 완료로 판정하지 않는다.

1. 반환은 DOM 제거 후다. leave transition·Teleport·KeepAlive로 radio가 여전히 살아
   있다면 반환하지 않는다. 단순 `onBeforeUnmount` 또는 화면 경로 변경은 근거가 아니다.
   lifecycle hook만으로 제거 완료를 보장하지 못하는 실제 지원 경로가 발견되면, 그 경로의
   대여 수명을 연장하는 구현을 먼저 설계한다. 충돌 가능성이 있는 조기 반환을 허용하지 않는다.
2. 이전 화면과 다음 화면이 동시에 존재하면 별도 번호를 사용한다. 순차 N회 실행에서
   신규 이름은 초기 사용 집합 이후 0, 고정된 전환 overlap은 warmup 후 유한 번호 집합으로
   안정되어야 한다. 동시 유지 table 수가 계속 늘면 상한이 늘 수 있음을 기록한다.
3. 여러 Vue app mount/unmount 순서, 한 app 유지 중 다른 app 반복, 중첩 Detail table,
   오류 종료에서 번호 중복·미반환이 없어야 한다. data/getRowId/columns reference를 global
   map key로 보관하여 재사용 대상을 찾지 않는다.
4. 중복 로드된 독립 패키지 번들까지 보장하려면 module별 namespace 충돌 방지 또는
   document 공유 allocator가 필요하다. 후자는 ownerDocument 취득 시점, lazy 초기화,
   WeakMap 수명, cross-document mount와 module 중복 registry 계약까지 별도 결정한다.
   여러 Vue app 보장과 여러 독립 번들 보장을 혼동하지 않는다.
5. 새 데이터 ID 집합, 새 column/component identity, 증가하는 동시 table 수는 여전히
   native 이름 집합을 늘릴 수 있다. B도 문서 수명 전체 무누수 판정이 아니다.

**확정 권고:** 동일 설치 모듈의 여러 Vue app을 포함한 A→B 단계 진행이다.
**미결정 material choice:** 독립 번들로 중복 로드된 패키지까지 보장을 확대할지다.
현재 계획에서 그 보장을 추가하지 않는다. B 구현 전 실제 지원 경로의 제거 수명 검토가
설계 가정과 다르면 해당 경로의 계획을 갱신한다. 구현 승인이 A로만 제한되더라도
결과는 중간 개선으로 보고하고 기존 +15/화면 미해결을 남긴다.

## 7. 구현 단계와 파일 소유 범위

| 단계 | 예정 파일 | 종료 기준 |
| --- | --- | --- |
| P0 입력 고정 | ignored 증거 디렉터리 | dirty source/tests/config/dependency/build hash와 사용 브라우저 revision을 기록한다. 기존 사용자 작업을 보존한다. |
| P1 실패 회귀 | 신규 `test/vue-radio-identity.test.ts`, 신규 `test/vue-radio-lifetime.test.ts`, 기존 native/render 계약 test helper | 동일 row 재mount 이름 변화, 동시 group 독립성, 복제 콘텐츠를 기존 구현에서 재현한다. 기대값을 승인한 범위에 고정한다. |
| P2 A 구현 | 신규 `src/vue/radio-identity.ts`, `CominsTable.vue`, `built-in-components.ts`, `BuiltInControl.vue` | 내부 identity 전달, 활성 예약 회수, 현재 props/callback 동작 보존. Core·React·public type/export 변경 없음. |
| P3 기능 회귀 | 신규 `test/fixtures/vue-radio-lifetime-browser.ts`, 신규 `test/playwright/specs/vue-radio-lifetime.spec.ts`; 관련 기존 spec은 필요한 범위만 | 실제 checked/change·키보드·독립성·scroll 재방문을 브라우저에서 검증한다. fixture는 종료 API로 모든 app을 unmount한다. |
| P4 메모리 검증 | 새 ignored source-frozen production/direct-CDP runner·결과 | 아래 수락 matrix를 충족하고 A의 fresh table 잔여 증가를 명시한다. 기존 진단 raw를 덮어쓰지 않는다. |
| P5 최종 게이트/기록 | 공개 행동 설명이 바뀌면 `docs/user/28-vue-preview.md`, `docs/ko/28-vue-preview.md`; 구현일 report | 관련 게이트 결과·한계 기록. experimental/partial28/fullParity deferred 유지. |
| P6 B, 권장 두 번째 구현 단계 | radio allocator와 수명 회귀를 별도 변경 단위로 추가 | 순차 screen mount 증가 억제와 동시 namespace 독립성 검증. A 결과를 B 결과로 재사용하여 통과 선언하지 않는다. |

`render-content.ts`의 복제/slot 계약 자체는 수정하지 않는다. 신규 helper가 필요하더라도
현재 범위에서 BuiltInComponents/control의 예약으로 해결한다. 실제 발견이 이 경계를
넘으면 원인과 필요한 범위를 제시하고 계획을 갱신한다.

## 8. 고정할 회귀 및 수락 기준

| 시나리오 | A 수락 기준 | B 추가 기준 |
| --- | --- | --- |
| component-large down/up | 처음 방문한 행의 새 이름과 기존 행 재방문을 분리한다. 초기 15→새 25개 방문 누계 40은 허용하지만 원복 55가 되어서는 안 된다. 같은 두 구간 반복 시 신규 이름/native group 증분 0. 실제 viewport 행 수가 달라지면 ID 집합으로 판정한다. | 동일 |
| 기본 테이블만 scroll | 별도 component-large의 15개 이름과 native group 증분 0 유지 | 동일 |
| 화면 전체 순차 mount 30회 | 새 table namespace에 따른 증가가 남음을 측정·보고한다. **MEM01 +15/회 미해결**, 이를 PASS로 지우지 않는다. | 고정 논리 집합·동시성 조건에서 warmup 이후 신규 이름/native group 증분 0 |
| 2개 이상의 table/여러 app | 같은 row/column/component ID라도 native 그룹이 독립적이다. 같은 name은 동일 group 옵션 내부에서만 공유한다. | 번호 재사용 전후에도 live table과 겹치지 않는다. |
| 여러 column/component/header/복제 콘텐츠 | 각 그룹 실제 click과 Arrow 키 입력 후 자기 그룹 checked 하나, 다른 그룹 선택 보존. change callback 횟수·현재 row/value·bubbling 계약 유지. 옵션 disabled와 controlled 외부 값 갱신 확인 | 동일 |
| row object/columns 교체, 정렬·필터·페이지·hide/show | 같은 논리 ID 이름 유지, callback은 최신 객체 사용. 새 ID는 새 그룹. Header/Cell·typed ID·특수 문자열·명시 ID/fallback index 충돌 없음 | 동일 |
| 동적 component 종류, 빠른 prop 교체, 오류/unmount | radio→다른 종류에서 예약 반환, radio 복귀 시 재사용. 지연 예약 반환으로 DOM 상의 일시적 이름 충돌 없음 | table 번호 오류 경로 회수 포함 |
| Detail 및 사용자 native/custom name | 사용자 name/form/renderer·기존 props 전달 불변. 중첩 table은 독립적이며 Detail 해제 후 참조 회수 | 실제 지원한 지연 제거 경로에서 조기 번호 반환 없음 |
| 회수/장기 상한 | 활성 예약, DOM radio, listener와 Vue instance/VNode/effect/closure의 workload 유래 잔존을 검사한다. 방문 row 전체를 JS map에 보관하지 않는다. | allocator 활성 table 슬롯과 종료 후 0도 검사 |

DOM radio 이름만 검사하면 native cache 개선을 증명하지 못한다. 반대로 native 개수만
줄어도 그룹 충돌로 선택 기능이 깨질 수 있다. 두 기준을 모두 충족해야 한다.
관측 target과 무관한 node/listener가 있는 화면에서는 고정 baseline과 회수 budget을
사용한다. 실패 후 허용치를 올려 통과시키지 않는다.

## 9. 검증 실행 계획과 명령

아래 명령은 현재 `package.json`과 Playwright 설정에서 확인한 실행 형식이다.
신규 파일명은 P1/P3에서 만들 예정이며 **아직 존재하거나 실행한 결과가 아니다**.
`npm run setup:hooks`는 clone 설정 이력을 확인하여 미설정일 때만 적용한다.

```sh
npm run test:run -- test/vue-radio-identity.test.ts test/vue-radio-lifetime.test.ts test/vue-component-native-contract.test.ts test/vue-render-contract.test.ts
npm run test:e2e -- test/playwright/specs/vue-radio-lifetime.spec.ts test/playwright/specs/vue-component-native-contract.spec.ts test/playwright/specs/vue-virtual-features.spec.ts --workers=1
npm run test:perf -- test/playwright/specs/vue-virtual-features.spec.ts test/playwright/specs/vue-v01-scroll-memory.spec.ts --workers=1
```

Focused performance를 전체 performance보다 먼저 실행한다. 마지막 의미 있는
제품/test-contract 변경 뒤 다음 전체 게이트를 각각 한 번 실행한다.

```sh
npm run verify
npm run test:e2e -- --workers=1
npm run test:perf -- --workers=1
```

공유 BuiltInControl interaction 경로 변경이므로 최종 전체 E2E가 필요하다.
`verify`에는 hygiene/docs/security/licenses/lint/unit/Core·Vue boundary/build/package
검사가 포함된다. 공개 한영 문서를 변경하면 다음도 실행한다.

```sh
npm run test:run -- test/user-docs.test.ts test/vue-documentation.test.ts
```

위 Playwright config는 Vite dev server를 실행한다. 그 결과를 production direct-CDP
메모리 증거로 표현하지 않는다. P4는 기존 진단 protocol/runner를 읽고 새로운 작업
디렉터리에 실행 진입점을 고정한 뒤 시작한다. 아직 만들지 않은 runner의 명령을
실행 가능하다고 꾸며 적지 않는다. 다음을 protocol에 명시해야 실행 단계가 준비된다.

- baseline/수정본 각각 source·test·lockfile·config freeze, production asset SHA,
  실제 Chromium/V8 revision, 새 profile, viewport, 동일 document/timeOrigin.
- 실제 radio table과 기본 table을 selector/소유 관계로 구분하고 geometry/hit-test
  확인 후 native 입력. 동일 행 구간 반복과 고유 행 신규 방문을 별도 workload로 구성.
- 순차 screen mount는 A의 잔여 증가/B의 개선 평가로 구분하고 반복 수 30회와 warmup,
  GC/paint 대기, 초기·최초 신호·최종 snapshot 수집 정책을 실행 전에 고정.
- Playwright/DevTools UI/framework hook 없는 production direct-CDP 메모리 실행과
  Playwright 기능 회귀를 별도 수집. Snapshot observer effect를 기록하고 수집 후 분석.
- name 집합·native RadioButtonGroup·빈 backing·DOM/listener/Vue 객체·raw JS heap을
  각각 보고한다. MediaQuery·code/timing 계열은 별도 분류한다. 기존 MEM01 100회와
  workload가 다르면 대체 결과로 취급하지 않는다.
- baseline과 수정본은 같은 workload/수집기를 사용한다. 수집 도중 source/tests가
  바뀌면 diagnosis로 표시하고 새 freeze 후 해당 acceptance를 실행한다.

`listen EPERM`은 환경 실패로 분리한다. 제품/테스트 계약 실패는 원인과 수정 내용을
확인한 뒤 관련 검증을 재실행하며, 근거 없이 전체 게이트를 반복하지 않는다.
다른 엔진·OS·장기 일수·전체 retained-size 분석은 이번 한정 결과로 통과 선언하지 않는다.

## 10. 완료 보고 규칙

계획 완료는 이 문서의 설계·범위·명령 정합 확인이다. 권장 수정 범위의 구현 완료는
A+B의 해당 회귀/게이트와 frozen production 측정 결과를 갖춰야 한다.
명시적으로 A만 구현하도록 범위가 제한되면 중간 단계 완료로 보고한다.

A 결과에는 반드시 “동일 테이블 재방문 개선, 새 화면 table mount의 기존 +15/회는
미해결”을 포함한다. B까지 통과하더라도 “고정 논리 집합·지정 동시성의 동일 문서
반복 mount”로 한정한다. 신규 ID 방문, 독립 번들, 다른 엔진, 장기 문서 상한을 숨기지 않는다.
Core/React 변경, UA CSS override, 공개 API 추가, 전체 무누수·full parity·출시 승격은
본 계획의 완료 조건에 포함하지 않는다.


## 11. 승인 후 구현 결과 — 2026-10-20 KST

이 문서 작성 이후 사용자가 A→B 구현을 승인했다. 두 단계와 DOM 제거 수명 회귀를
구현했으며 Sol high 구현·Sol medium 검증·Astra high 독립 검토를 수행했다.
최초 inventory 실패와 Shadow host 반환 지적은 수정 및 회귀 근거를 보존했다.
최종 unit 1,242, 전체 E2E 343, 전체 perf 58건이 통과했으며 경계·빌드·패키지 단계도 통과했다.
`verify` 최초 exit 1 이후 목록만 정정하여 실패/미실행 단계에서 재개한 이력은 유지한다.
Production 동일 수집기의 scroll 6회는 native 15→40→40,
screen mount 30회는 15→15→15였으며 A와 B의 한정 수락 기준을 충족했다.
전체 JS 힙·MediaQuery 증가는 남고 신규 ID 지속 방문/다른 엔진/장기 상한은 미검증이다.
상세 변경·검증·수집 한계는 [당일 보고](../../../reports/2026-10-20.md)와 ignored
`.local/vue3-evidence/vue-radio-fix-20261020/verification/final-summary.json`에 기록했다.
