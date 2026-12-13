# Comins Table 수명 재설계·개선 실행 계획

> Claude 검토 및 후속 구현용. 실행 담당자는 `superpowers:executing-plans`의 체크박스 단위로 진행한다. 독립 구현이 승인된 경우 `superpowers:subagent-driven-development`를 사용할 수 있다.

**목표**는 데이터 교체·드래그·가상 슬롯 재사용·표 이탈 후에도 실행되거나 보유되는 과거 작업을 그 소유 경계에서 종료하고, 현재 행의 입력과 소비자가 의도적으로 보관한 메서드의 동작을 보존하는 것이다.

**설계**는 외부로 나가는 콜백에는 발행 세대와 커밋된 소유자를, 조회 함수에는 필요한 데이터만, DOM 이벤트에는 현재 논리 대상의 주소를 부여한다. 각 변경은 구세대의 실제 강한 참조 경로와 현재 기능의 성공 단언을 한 쌍으로 검증한다.

**환경과 출발점**은 TypeScript, React DOM 18.3.1 및 19.2.8, Vitest, jsdom 30.1.2, Playwright와 Chrome CDP다. 기존 Node 24.19.0의 Viewport·행 교체 진단은 production React를 사용했다. 드래그·getter의 기존 evidence-async 재현은 React act를 사용하는 development 실행이다. 다음 production 검증은 실제 commit을 flushSync로 발생시킨 독립 fixture에서 수행한다. 대상은 `98474e934434774325ea795fe3dbdcbe039255b3` 위의 로컬 수정본이다. 설계 착수 전 Git 상태에 135개 항목이 있었다. 후속 실행 시 현재 브랜치·작업본·생산 번들 입력을 다시 식별하고 기존 수정 및 원본 결과를 보존한다. 동일 HEAD의 깨끗한 checkout만으로 이 출발점을 재구성할 수 없다.

기준본의 공개 동작 재현 명령은 아래와 같다. 저장된 증거 파일과 후속 실행 출력을 별도 경로에 둔다.

```sh
NODE_ENV=development node --expose-gc .local/table-lifetime-design-2026-12-12/evidence-async/reproduce.cjs
NODE_ENV=production node --expose-gc .local/table-lifetime-design-2026-12-12/evidence-viewport/row-replacement.mjs --react18 --paths
```

**기준 문서**는 [재현 증거와 원본 색인](2026-12-12-table-lifetime-evidence.md), [기존 원인 규명 계획](2026-12-10-memory-attribution.md), [메모리 실행·coverage 계약](../../maintenance/memory-validation-contract.md), [기존 후보와 반례 보고](../../../reports/2026-12-11.md)다. 아래 항목은 구현·검증 계획이며 이 문서 작성 시 수행한 제품 검증 결과는 없다.

## 수명 경계와 재현 기준선

| 소유자 | 유효한 대상과 종료 조건 | 기존 관측과 확인할 변화 |
|---|---|---|
| Viewport Provider가 발행한 함수 | 커밋된 queryKey·행 수·정규화 blockSize로 만든 세대에만 접근. 같은 세대에서는 커밋된 최신 옵션 사용. 세대 이탈·삭제 시 소비자가 함수만 보관해도 옵션 참조 종료 | 양 React 버전에서 A 요청·편집이 B의 getRows·onEdit에 도달했고 삭제 후에도 외부 호출이 관측됐다. 보관한 A 요청 함수를 해제하자 B 옵션 표식이 회수됐다. |
| 일반 행 드래그 세션 | 승인된 source 행 실체·소속 root·유효 정책 및 대상 endpoint. 원본 교체·퇴출·disabled 전환·입력 취소·종료 시 정리 | React 19에서 8세대 A를 잡고 동일 ID인 9세대로 교체한 뒤 drop하면 9세대 onChangeData는 [B9,A9], 8세대 종료 콜백은 A8·moved를 받았다. |
| 소비자가 복사한 레이아웃 조회 함수 | 핸들 발행 당시 레이아웃을 장착 중 조회. 인스턴스 종료 후 기본값. 행·선택·복사·Tree 컨텍스트의 수명과 독립 | 1·3세대 getter만 보관하자 0·1·3·7·8세대 행이 생존했고 놓자 0·7·8만 남았다. 이 대조가 getter에 귀속시키는 행은 1·3세대다. |
| Viewport 행 ID 어댑터 | 현재 getRowId와 로드된 절대 인덱스만 보유. 입력 교체 후 구 어댑터는 관련 없는 요청 콜백을 보유할 이유가 없다. | 요청 0건, 빈 블록 또는 1행, 콜백 10세대에서 React 19 원본의 0·8·9가 모듈 팩토리 대조에서 8·9가 됐다. React 18은 팩토리 적용 뒤에도 별도 헤더 포인터 경로로 0이 남았다. |
| React host와 가상 슬롯 | 연결된 host, 현재 행·열과 실제 편집 세션. 논리 행·DOM·구성이 바뀔 때 각각 필요한 참조만 교체 | 8 KiB 버퍼 한 개를 가진 행을 6세대 교체했다. flat/virtual × 같은/다른 ID에서 18은 모두 1·5·6, 19는 5·6 생존. 같은 React root의 table-free 커밋 후 두 버전 모두 6, 다음 커밋 후 0. 18 평면 tbody 저장 props → 자식 onClick → slot.row를 확인했다. 장착 중 최초 세대의 보유가 입증된 범위다. |
| 캐시·편집·툴팁·측정 | 보호 중인 블록과 해당 편집, 활성 앵커·논리 주소, 유효 행·측정 조건. 실제 퇴출·닫기·DOM 교체·unmount마다 해당 대상 종료 | 기존 캐시 축소와 툴팁의 동일 키/다른 노드 판별은 채택된 수정이다. 별도 10세대 블록 교체에서 18의 0·8·9, 19의 8·9가 관측됐고 일부 종료 표본에는 마지막 9가 남았다. 마지막 세대의 소유자는 미확정이다. |

### 실행 순서와 검토 초점

- [ ] 시작 시 위 증거 색인의 SHA와 실행 조건을 확인한다. 같은 조건의 기준본과 후보를 각각 고정한다. 힙 진단에서는 생성 및 의도적 강한 보유를 먼저 확인하고 소비자 참조를 놓은 음성 대조까지 기록한다. 테스트 자체는 WeakRef·세대 번호만 보관한다. 늦은 완료·DOM 이벤트·GC는 실제 턴 경계를 거친다.
- [ ] 1·2·3은 독립적인 RED 재현을 병행할 수 있다. 2·3·4가 함께 사용하는 `src/index.tsx` 변경은 각 함수 경계에서 순차 통합한다. 4는 1의 옵션 소유와 구별되는 Table 어댑터를 직접 검증한다. 5는 4 통합 뒤 남은 host 경로부터 추적한다. 6의 기존 회귀는 기준본에서도 먼저 고정하고 매 통합 뒤 영향받은 부분만 재검증한다.
- [ ] 다섯 경계를 별도 검토한다. 같은 A 키로 재진입한 과거 함수, 사용자 콜백 안의 동기 교체, getter의 과거 값·삭제 후 기본값, 물리 DOM과 논리 행 ID의 서로 다른 교체, 상세 기능 토글 중 미저장 편집·IME를 각각 1·2·3·4~5·5번에서 검증한다.
- [ ] 소비자 소유 data/onChangeData, 기존 공개 타입·exports·정렬·그룹·SSR HTML 및 hydration 계약을 유지한다. 행동 계약이 달라지는 드래그 취소는 2번에서 영어·한국어 사용 문서에 반영한다. 각 변경의 RED·GREEN·원본 결과와 잔여 경로를 후속 구현일의 프로젝트 리포트에 기록한다.

## 1. Viewport 공개 콜백의 세대 격리

**수정 경계**는 `src/use-viewport.ts`의 `useCominsViewport<T>`와 세대·옵션 insertion effect다. 기존 `src/browser/viewport-requests.ts`의 abort/settlement와 `src/react/viewport.ts`의 스케줄링을 소비한다. 검증 파일은 `test/viewport-provider-settlement.test.tsx`, `test/fixtures/viewport-provider-lifetime.mjs`, `test/viewport-settlement-unmount-boundary.test.tsx`, `test/browser-viewport-requests.test.ts`다.

- [ ] 실제 Provider에서 A의 `tableProps.onViewportRequest(request)`와 `onChangeData(next)`를 따로 보관한다. A→B, A→B→A, 같은 키의 rowCount·blockSize 변경, Provider 삭제 뒤 각 함수를 호출한다. 각 퇴역 함수가 일으킨 getRows·onEdit·상태 갱신은 모두 0회, 현재 세대 유효 요청·편집은 각각 1회여야 한다. 같은 세대에서 옵션만 교체한 경우 최신 함수에서 각각 1회를 확인한다. 잘못된 세대 호출과 escaped-B 생존을 양쪽 React의 RED 원본과 대조한다.
- [ ] 세대당 별도 작은 소유 객체를 만든다. 함수 발행 시 세대 토큰과 비활성화 가능한 그 세대의 슬롯만 캡처한다. insertion effect가 커밋한 옵션 중 getRows·onEdit만 게시하고 교체·삭제 cleanup에서 동기적으로 참조를 해제한다. state updater/dispatch도 퇴역 핸들을 통해 현재 Provider나 데이터로 역도달하지 않도록 같은 슬롯에서 분리한다. 아직 커밋되지 않은 render는 현재 슬롯을 수정하지 않는다.
- [ ] 공개 함수 입구, 외부 getRows·onEdit 호출 직전, 사용자 호출을 거쳐 patch·settlement를 적용하기 직전에 세대 유효성을 확인한다. onEdit가 동기 query 교체 또는 unmount를 일으켜도 남은 patch는 0건. abort 리스너에서 과거 요청·편집 재호출, 새 세대 시작, 늦은 resolve·reject를 각각 검증한다. 취소된 신호에서 getRows 재호출, 퇴역 세대 쓰기, 미처리 rejection은 0건이어야 한다.
- [ ] 세대 유효성과 layout effect의 연결 여부를 독립 관리한다. 기존 Suspense hide/reveal, 지원 런타임의 React Activity 숨김·재연결, StrictMode 재연결에서 이미 커밋한 세대의 pending request는 각 기존 success/error/cancel 계약대로 정산하고 재노출 후 정상 렌더한다. React 18의 Activity 전용 검사는 미지원으로 표시하고 Suspense 시나리오는 실행한다.
- [ ] stale 함수 하나를 계속 보관한 채 이전·최신 옵션 marker의 삭제 후 회수를 검증한다. 수동으로 stale 함수를 놓아야만 회수되는 RED가 사라져야 한다. 소비자가 실제 옵션을 보관한 양성 대조는 계속 생존한다. 동작 단언과 힙 회수 단언을 별도로 기록한다.

```sh
npm run test:run -- test/viewport-provider-settlement.test.tsx test/viewport-settlement-unmount-boundary.test.tsx test/browser-viewport-requests.test.ts test/viewport-request-activation.test.tsx
npm run test:perf -- test/playwright/specs/react-viewport-abort-owner.spec.ts --workers=1
```

## 2. Flat 행 드래그 세션의 원본 교체와 재진입

**수정 경계**는 `src/index.tsx`의 `beginRowHandlePointerDrag`, `registerActivePointerGesture`, 등록된 제스처 해제 경로다. `src/react/body-renderer.tsx`의 핸들에서 전달하는 `VisibleRowEntry<TData>`와 기존 공개 `CominsRowDragResult`·`CominsRowDragReason`을 사용한다. 회귀는 `test/row-drag-unmount-dispatch.test.tsx`와 기존 transfer 테스트에 둔다. 공개 취소 동작은 `docs/user/07-row.md`, `docs/ko/07-row.md`에 기록한다.

- [ ] 실제 pointerdown→교체 커밋→pointerup으로 A8/B8과 같은 ID의 A9/B9를 사용한다. 변경된 9세대에 onChangeData·transfer publish가 0회이고, 이미 시작된 세션의 원래 종료 콜백에 원래 A8과 `result="cancelled"`, `reason="pointer-cancel"`이 1회 도착하는 계약을 고정한다. 소비자가 올린 새 콜백에 과거 세션의 알림은 0회다. 이 취소 동작은 설계 결정이며 기존 관측은 moved였다.
- [ ] 시작 전 거부·onBeforeRowDrag 중 교체로 등록되지 않은 세션은 종료 알림 0회, 등록된 세션은 1회다. source root/handle, typed rowId, 커밋된 현재 행의 동일성(`Object.is`), 유효한 draggable·disabled·현재 grouping/transfer 자격을 검사한다. 대상이 다른 박스로 바뀌거나 ID가 사라졌거나 같은 DOM 슬롯이 다른 행으로 재사용되면 종료한다. 관련 없는 스타일/콜백 리렌더 및 배열만 복사해 source 행·정책·대상이 같은 경우 드래그는 지속된다. 객체를 제자리에서 수정한 경우 별도 데이터 revision 계약을 새로 가정하지 않는다.
- [ ] source 무효화 커밋에서 즉시 기존 등록 토큰을 회수해 RAF/autoscroll·preview·drop marker·대상 watch·전역 리스너를 제거한 뒤 종료를 알린다. move/up/drop 직전과 onBeforeRowDrag·onRowDrag·canTransfer/resolveConflict 등 외부 호출 복귀 시 활성 토큰과 최신 source/target을 다시 확인한다. accepted drop의 onChangeData가 동기 rerender하는 정상 경로는 move 완료를 1회 알린다. 종료 콜백에서 새 제스처를 시작하거나 표를 삭제했을 때 새 세션을 지우거나 옛 리스너를 다시 설치하는 일은 0회여야 한다.
- [ ] 정상 drop의 데이터 순서, 현재 포커스와 가상 스크롤 위치, 동일 대상 알림 중복 방지, Escape/blur/pointercancel, 제거된 source, target 재등록·stable ID 중복 충돌을 확인한다. 그룹 행 이동·그룹 자체 핸들·다른 표 간 이동·Tree 드래그의 기존 승인·거절 순서와 횟수를 보존한다. 세션 종료 뒤 외부가 보관한 테스트용 로그에서는 row 대신 ID/세대만 기록하고 옛 행의 강한 경로를 확인한다.

```sh
npm run test:run -- test/row-drag-unmount-dispatch.test.tsx test/transfer-drop-target-lifetime.test.tsx test/transfer-gesture-lifetime.test.tsx test/transfer-overwrite-lifetime.test.tsx test/transfer-rejection-lifetime.test.tsx test/tree-drag-retirement.test.tsx test/user-docs.test.ts
npm run test:e2e -- test/playwright/specs/row-drag-examples.spec.ts test/playwright/specs/row-grouping.spec.ts test/playwright/specs/cross-table-drag.spec.ts test/playwright/specs/tree-row-drag.spec.ts --workers=1
```

## 3. 복사한 getColumnLayout의 과거 레이아웃과 수명

**수정 경계**는 `src/index.tsx`의 `exposeCominsHandle`·`useImperativeHandle`·인스턴스 해제 경로다. `src/core/layout/columns.ts`의 `serializeColumnLayoutState`가 읽는 columnOrder·columnState·columnGroupState·그룹 ID를 활용한다. 검증은 `test/table-ref-lifetime.test.tsx`와 신규 production 진단 fixture `test/fixtures/column-layout-getter-lifetime.mjs`에 둔다.

- [ ] 각 세대에서 순서·너비·그룹을 교체한 뒤 1·3세대에서 구조 분해한 `getColumnLayout(): CominsColumnLayout`만 남긴다. 현재 메서드와 각 과거 메서드는 각자 발행 당시 순서·너비·그룹을 반환해야 한다. 장착 중 getter를 보관해도 1·3세대 행과 전용 버퍼는 회수되어야 한다. 재현 기준에서 다른 이유로 생존한 0·7·8의 회수는 이 항목의 통과 조건에서 분리한다.
- [ ] 현재 WeakMap 토큰 하나가 구현 전체에 닿는다. 레이아웃 조회 전용 세대 토큰과 인스턴스가 삭제 시 비울 수 있는 전용 저장소를 구성한다. 모듈 함수가 이 조회 통로만 캡처하도록 하고 보관된 키로 전체 implementation이나 Table render context에 닿는 경로를 끊는다. 그룹은 ID만 투영한다. 기존 직렬화 형태와 호출마다 제공하던 복사 수준을 유지하고, 매 행 렌더마다 전체 레이아웃을 복제하는 비용을 피한다. 활동 재연결·인스턴스 교체 시 옛 함수가 새 인스턴스에 접근하지 않는지 확인한다.
- [ ] 삭제 뒤 모든 보관 getter는 `{ columns: {}, order: [] }`를 반환한다. 기존 getSelection 기본값·copySelection의 null·명령 no-op도 검증한다. getSortModel/getSortState는 구현상 발행 때의 state를 읽으므로 현재 값·복사한 함수의 과거 값·삭제 뒤 []/null을 행동 테스트로 먼저 실측한다. 별도 강한 경로·반례가 확인된 메서드만 같은 분리 원칙을 적용한다. selection/쓰기 명령의 호출 시점 의미는 기존 테스트에 고정한다.
- [ ] getter 참조의 유무를 같은 조건에서 비교하고 진단 fixture를 기존 Vitest에서 호출한다. 장착 중 현재 레이아웃, 삭제·재장착 후 구 getter 기본값, 현재 핸들의 정렬·선택 동작이 함께 통과해야 한다.

```sh
npm run test:run -- test/table-ref-lifetime.test.tsx test/react-column-layout-reconciliation.test.tsx test/selection-ref.test.tsx
NODE_ENV=production node --expose-gc test/fixtures/column-layout-getter-lifetime.mjs
```

## 4. Viewport 행 ID 변환의 참조 범위

**수정 경계**는 `src/index.tsx`의 `CominsViewportTableInner`다. 기존 행 ID 도출 의미를 검증하는 `test/viewport-table.test.tsx`와 진단 fixture `test/fixtures/viewport-row-id-lifetime.mjs`를 사용한다. 1번은 Provider에서 함수가 이미 외부로 나간 경우를 검증한다. 여기서는 Provider 없이 Table에 직접 넘긴 props를 교체한다.

- [ ] 빈 snapshot과 고정 1행 snapshot 각각에서 getRowId·blocks는 고정하고 서로 다른 marker를 갖는 onViewportRequest만 10번 교체한다. 요청 횟수 0과 현재 marker 9 생존을 먼저 확인한다. React 19 원본의 marker 0 경로는 Fiber props → getRowId closure → props.onViewportRequest다. 동일 렌더 안에서 지역 변수로 이름만 바꾼 대조도 0이 남는다.
- [ ] 모듈 범위에 `createViewportRowId<T>(getRowId: (row: T, absoluteIndex: number) => CominsRowId, indices: readonly number[]): (row: T, loadedIndex: number) => CominsRowId`를 두고 현재 useMemo가 두 인자로 생성하게 한다. 반환 함수는 indices[loadedIndex]를 사용한다. detached 블록과 재정렬된 snapshot에서도 소비자가 받는 절대 인덱스·행 순서·중복 ID 오류와 placeholder 의미를 확인한다. Table API 노출은 기존과 같다.
- [ ] 동일 production probe를 양 버전에서 비교한다. React 19는 0이 회수되고 8·9 대조가 유지되어야 한다. React 18은 팩토리 적용 후에도 연결된 헤더 tr 저장 props → 자식 onPointerDown → registerActivePointerGesture → 이전 viewportContext.onRequest → 최초 marker가 남았다. 원래 props 캡처 경로의 소멸과 이 잔여 경로의 존재를 각각 기록하고 헤더 포인터 문제를 5번에 인계한다.
- [ ] React 19의 scoped L1 개선과 API 통과를 먼저 판정한다. React 18은 별도 host 수명 검증까지 열린 항목으로 유지한다. 이 단계의 수치 개선은 같은 입력의 정상 Chrome 측정으로만 판단할 수 있다.

```sh
npm run test:run -- test/viewport-table.test.tsx test/viewport-data.test.ts
NODE_ENV=production node --expose-gc .local/table-lifetime-design-2026-12-12/evidence-viewport/probe.mjs --paths
NODE_ENV=production node --expose-gc .local/table-lifetime-design-2026-12-12/evidence-viewport/probe.mjs --react18 --paths
```

원본 probe의 `module-factory` 변형은 기준 소스 문자열에 대한 인메모리 패치다. 신규 fixture는 기본 React 19와 `--react18` 옵션의 기존 React 18 설치본을 지원한다. 제품 변경 뒤 사용할 fixture는 해당 문자열 치환에 의존하지 않게 만들고, 기준본·후보 각각의 제품 소스에서 같은 외부 동작을 수행하고 실제 입력 해시를 기록한다.

```sh
NODE_ENV=production node --expose-gc test/fixtures/viewport-row-id-lifetime.mjs
NODE_ENV=production node --expose-gc test/fixtures/viewport-row-id-lifetime.mjs --react18
```

## 5. React 18 host와 가상 슬롯을 경로별로 개선

**조사·수정 경계**는 `src/index.tsx`의 body/header 조립과 제스처 소유자, `src/react/body-renderer.tsx`의 행·셀 이벤트, `src/react/header-renderer.tsx`의 포인터 핸들러다. 진단은 새 production fixture `test/fixtures/react-host-row-lifetime.mjs`, 기능 회귀는 `test/flat-row-header-witness.test.tsx`, `test/header-render-boundary.test.tsx`, `test/row-detail-toggle-commit.test.tsx`, `test/component-input-ime.test.tsx` 및 `test/playwright/specs/virtualization.spec.ts`에 둔다.

| 과거 시도 | 새 후보가 지켜야 하는 반례 |
|---|---|
| 379차 전체 host에 현재 JSX를 읽는 Map 도입 | React 18의 최초 세대 일부는 회수됐으나 React 19 기본 tbody 자식 배열 계약이 깨졌다. |
| 382차 React 18로 범위를 제한 | 269건과 SSR/hydration 표본이 통과했다. 고정 ID 두 행, 닫힌 상세, 첫 열 사용자 버튼에서 이전 JSX·행·최초 콜백 경로가 남았다. |
| 385차 선행 컨트롤과 값 영역으로 reader 확장 | 정적 8조건에서 최초 세대가 회수됐으나 별도 386차 Tree W10+50 정상 JS 힙은 기준 4.08387%, 후보 4.89911%로 둘 다 미달했다. |
| 387차 동적 기능 전환 반례 | drag를 유지한 채 닫힌 rowDetail.render 제공 여부만 끔→켬→끔으로 변경했다. 원본 입력 장착/정리 1/0, 후보 3/2. 후보는 두 방향 모두 초안과 포커스를 잃었다. 세 후보 모두 미채택이다. |

- [ ] 우선 평면 1행에 고유 8 KiB payload를 붙여 6세대, Viewport 동일 ID/새 ID/퇴출을 10세대 교체한다. 장착·동일 문서 table-free·후속 커밋을 분리한다. 실제 렌더 세대, WeakRef 양성 대조, 한 시점에서 살아 있는 행·배열·버퍼·콜백, 원시 strong path를 기록한다. React 18·19 모두 실행하고 숫자 ID 1과 문자열 "1"도 구별한다. jsdom Document query cache가 연결된 tbody에 도달했던 관측과 브라우저 GC root는 각 환경의 실제 경로로 보고한다.
- [ ] 먼저 tbody 저장 props → children → onClick → slot.row 한 경로의 최소 후보를 만든다. 행 이벤트 생성부를 모듈 함수로 좁혀 논리 행 주소와 인스턴스별 커밋된 handler 접근자만 캡처하게 한다. 호출 시 root·행 ID·현재 인덱스를 검증한 후 최신 event row와 콜백을 해석한다. 사용자 JSX 자체가 과거 행을 붙드는 경우를 독립 기록한다. 변경 전후 같은 host·세대 표본에서 목표 경로가 사라지고 click/keyboard/selection·포커스 동작이 유지되는지 확인한다.
- [ ] 4번의 헤더 포인터 경로는 같은 방법으로 onPointerDown이 캡처하는 입력을 좁히고 해당 커밋에 필요한 gesture만 실행하도록 검토한다. 먼저 실제 연결된 헤더 행/셀, 해당 대상의 동작·취소 및 최초 요청 marker까지의 경로를 재현한다. **과거 Chrome Tree의 6개 host**인 헤더 div/table/thead/tr, 본문 table/tbody는 별도 데이터다. 이 여섯 host의 옛 children·사용자 slot·이벤트 경로를 각각 추적해 앞선 수정 후에도 살아 있는 실제 경로만 후속 변경 대상으로 삼는다. React 내부 __reactProps나 Fiber는 진단에서만 읽는다.
- [ ] 각 후보에서 동일 행·열의 편집기 타입과 key, 물리 input·드래그 핸들, SSR HTML 및 hydration을 비교한다. 387차 시나리오에서 focus·입력 문자열·로컬 state·장착/정리 1/0이 유지되어야 한다. 가상 슬롯 [A,B]→[B,A]→[A,B], 같은 ID의 새 DOM, 같은 DOM의 다른 행, 다른 ID·동일 ID 새 객체를 독립 수행한다. 같은 논리 편집 세션의 IME 조합·focus를 보존하고, 행이 바뀐 DOM에서는 늦은 input/blur/compositionend가 다른 행에 쓰는 횟수 0을 확인한다. unmount/재사용 때 활성 tooltip·ARIA 연결·Observer도 확인한다.
- [ ] DOM 이벤트 경로와 JSX 자체 경로를 별도로 판정한다. 집중 진단을 통과한 후보마다 18/19, flat/virtual, Tree 기본·사용자 slot, 닫힌/열린 상세, SSR/hydration, 정렬·열/행 이동을 교차한다. 경로가 다른 host로 옮겨가거나 활성 편집·포커스가 깨지면 후보를 보류하고 실제 남은 소유자를 명시한다. 해당 표 전체 리마운트, React 버전별 DOM 내부 필드 수정, 전역 JSX 캐시를 기본 해법으로 채택할 근거는 없다.

```sh
NODE_ENV=production node --expose-gc test/fixtures/react-host-row-lifetime.mjs --react18
NODE_ENV=production node --expose-gc test/fixtures/react-host-row-lifetime.mjs
npm run test:run -- test/flat-row-header-witness.test.tsx test/header-render-boundary.test.tsx test/row-detail-toggle-commit.test.tsx test/component-input-ime.test.tsx test/tree-slots.test.tsx test/ssr.test.tsx
npm run test:perf -- test/playwright/specs/row-data-retirement.spec.ts test/playwright/specs/virtualization.spec.ts test/playwright/specs/tree-grid.spec.ts --workers=1
npm run test:e2e -- test/playwright/specs/virtualization.spec.ts test/playwright/specs/component-input-ime.spec.ts test/playwright/specs/tree-grid.spec.ts --workers=1
```

## 6. 기존 회귀 보존과 최종 검증

**검증 소스**는 `src/core/viewport/data.ts`, `src/react/viewport.ts`, `src/react/cell-tooltip.tsx`, `test/playwright/helpers/memory-verdict.ts` 및 메모리 계약의 승인 manifest다. 아래 회귀가 새 변경으로 깨진 경우에만 원인 경계를 수정한다.

- [ ] 편집한 두 블록의 cacheSize 2→1에서 퇴출 블록의 rows·changes·payload가 해제되고 보존 또는 보호 중인 블록의 편집·진행 요청은 유지되는지 확인한다. 화면 밖 이동, 실제 퇴출, 재방문 후 재요청·정확한 절대 인덱스를 구분한다. 같은 ID의 행 객체·높이 변경 시 재측정, Tree·상세 접기, 내부 복사 후 실제 붙여넣기, 소비자가 실제 행을 보관한 양성 대조도 포함한다.
- [ ] tooltip이 열린/닫힌 상태의 실제 anchor를 각각 확인한다. 같은 ID 새 DOM, 같은 DOM 다른 ID, 슬롯 복귀, focus/hover/Escape와 unmount 후 tooltip node·aria-describedby·리스너의 소유를 판정한다. 닫힌 키의 WeakRef 지원 환경과 미지원 fallback 한 건의 관측을 구분한다. 소비자 콜백이나 Worker·클립보드 대기가 의도적으로 보관하는 값은 생성 주체·해제 시점으로 기록한다.

```sh
npm run test:run -- test/viewport-cache-release.test.ts test/react-viewport-height-cache-budget.test.tsx test/virtual-auto-detail-observer.test.tsx test/cell-tooltip.test.tsx test/cell-tooltip-inactive-cost.test.tsx test/clipboard-edit-table.test.tsx
npm run test:perf -- test/playwright/specs/tooltip-ownership.spec.ts test/playwright/specs/row-data-retirement.spec.ts --workers=1
npm run test:e2e -- test/playwright/specs/viewport-datasource.spec.ts test/playwright/specs/cell-tooltip.spec.ts test/playwright/specs/selection-clipboard.spec.ts --workers=1
```

### 일정과 완료 판정

| 확인 시점 | 기록할 결과 |
|---|---|
| 1·2 통합 직후 | stale 외부 호출·새 데이터 쓰기 0, 유효 작업·등록된 세션 종료 1회, async·gesture 재진입과 숨김/복구 결과. 구세대 보유자가 남으면 경로 기록. |
| 3·4 통합 직후 | 복사한 레이아웃의 과거 값과 삭제 시 기본값, 추가 보유 1·3세대의 회수. 19 adapter 최초 marker 회수와 18 별도 header 경로. |
| 5·6 통합 직후 | 각 host의 전후 실제 경로, 사용자 입력·focus·IME, 슬롯 재사용·eviction·tooltip 회귀, 영향받은 집중 성능 spec 결과. 진단용 스냅샷은 카운터와 별도 프로필에 보존. |
| 최종 소스와 번들 고정 후 | L1·L2·L3별 대상·검증·원본과 미해결 결함, 수치 PASS/FAIL·SKIPPED/NOT RUN, 출시 상태. 과거 FAIL은 원본 조건대로 유지. |

- [ ] **L1 제품 수명**은 지정한 retired 행·옵션·함수·DOM·버퍼의 보유 경로를 측정한다. 진단 성공은 캘리브레이션, 교체 직후의 기능 성공, 회수되어야 하는 세대와 시점, 구현 전후 강한 경로 소멸까지 갖춘 범위로 한정한다. **L2 활성 기능**은 리스너/observer/RAF·툴팁·드래그·편집·요청의 실제 생성, 취소/무효화, 늦은 외부 이벤트의 무효성을 검증한다. 남은 마지막 세대나 다른 host처럼 귀속이 끝나지 않은 항목은 OPEN으로 기록한다.
- [ ] **정상 Chrome 조사 수치**는 기준본·후보 각각 별도 새 프로세스/프로필에서 W10+50, 후기 급증을 조사하는 경우 W10+90으로 고정한다. 한 실행의 워밍업 포함 상한은 100회다. 정상 카운터에 WeakRef·snapshot·계측용 VM 플래그를 섞지 않는다. 실제 브라우저 버전·source/bundle hash·데이터·입력·GC·안정화·viewport·행 범위·선택/포커스·free/mounted 상태를 사전에 기록한다. 0/1/5/10/20/30/40/50회 및 최종 안정화, 90회 조건은 60/75/90회를 추가한다. JS Heap·DOM Nodes·이벤트 리스너 각각 모든 검사점에서 `1000 × (값 − 최초 동일 상태 기준값) < 15 × 기준값`, 기준 0이면 측정 0이다. 정확히 1.5%인 경우와 중간 초과는 FAIL이다. 대조군 증가 차감이나 rebaseline은 사용하지 않는다.
- [ ] 기존 426차 정상 109조합 중 JS 힙 미달 102개, 449차 툴팁 관련 8개 중 미달 7개를 출발점으로 보존한다. 수정된 대표 workload부터 같은 길이와 조작으로 확인한다. 승인 inventory 전체에 대한 결론에는 원래 기능별 길이와 시나리오 전수의 근거가 필요하다. 특정 strong path 제거, L2 통과, 목표한 1.5% 조사 합격을 각각 별도 칸에 기록한다.
- [ ] **정식 L3**는 별도의 0.2.4 게이트다. 비가상 반복 스크롤, 100,000행 가상 표의 같은·새로운·재방문 구간, 실제 동일 문서 table-free SPA 왕복을 포함한 승인 inventory를 적용한다. 시나리오당 독립 3프로필 × 최소 300회, 고정 W10, 0/10/50/100/200/300 및 최종 unmount 안정화에서 최초 동일 상태의 mounted/free 기준과 각각 비교한다. 각 지표가 반올림 전 2% 이하여야 하며 기준 0이면 측정 0이다. 한 프로필의 중간 FAIL도 보존한다. table-free에서 표 root/행 DOM은 0이어야 한다. 이 검증은 계획 작성 시 미실행이며 100회 조사 상한을 적용하는 작업에서는 별도 이행으로 남는다.
- [ ] 구현 후 라이브러리·공통 상호작용 변경에는 `npm run verify` 및 `npm run test:e2e -- --workers=1`을 수행한다. 가상화·메모리 변경은 먼저 해당 집중 성능 spec을 실행한다. 정식 게이트를 수행하는 범위에서는 마지막 의미 있는 변경 후 `npm run test:perf -- --workers=1`을 한 번 실행한다. 선택한 `test:memory:lifetime`, `test:memory:integration`, `test:memory:counter`는 진단용이며 전체 manifest coverage와 정식 실행 여부를 보고한다. 환경 실패, 실행하지 않은 게이트, 수치 FAIL이 남으면 출시 보류 상태를 표시한다.
- [ ] 후속 최종 교차 검증에서는 같은 소스·패키지·생산 번들·브라우저·원시 결과를 실제 Astra/high와 Sol/high에 제공한다. 각자 독립적으로 L1 귀속·L2 동작·1.5% 조사·정식 2% 게이트·출시 상태를 산출한 뒤 불일치와 누락을 해당 항목에서 해소한다. Claude의 현재 설계 검토는 이 최종 실행과 별도로 기록한다.

### Claude 검토 시 먼저 확인할 결정

1. 세대 전환 cleanup과 외부 호출 사이에 동기 재진입해도 과거 함수가 최신 옵션을 읽지 않는가. 이미 커밋한 같은 세대의 숨겨진 요청은 정상 정산되는가.
2. 같은 ID의 새 source 객체는 원래 세션의 취소 1건으로 끝나고, 렌더만 바뀐 정상 드래그는 데이터 쓰기 및 완료 알림을 한 번씩 유지하는가.
3. 복사한 getter가 과거 레이아웃을 돌려주는 동안 행·옵션·전체 handle에 대한 강한 경로가 사라지는가. 좁힌 adapter 뒤 남은 React 18의 헤더 경로를 독립적으로 검증하는가.
4. host 변경을 채택할 때 각 후보가 제거한 경로와 387차 입력 보존 반례, 사용자 slot·가상 슬롯·SSR/hydration 대조를 같은 판정에 포함했는가.
