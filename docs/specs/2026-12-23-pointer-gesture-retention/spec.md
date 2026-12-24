# B2 진행 중인 포인터 제스처의 데이터 보유

## 배경

끝나지 않은 드래그가 시작 렌더의 클로저를 window 리스너로 잡아 교체 전 데이터를 보유한다. 2026-12-23 유지관리자가 C1안과 세 동작 변화(원본 행 소실 시 즉시 취소, `row` 인자는 현재 행, 드래그 중 바뀐 콜백 호출), 그룹 드래그의 최신 그룹 기준 드롭, 셀 범위·열 드래그 보유 수정을 0.2.7에서 하기로 결정했다.

## 요구사항

1. 진행 중인 행 드래그, 그룹 드래그, 셀 범위 드래그, 열·열 그룹 이동, 열·열 그룹 크기 조절은 시작 렌더의 `data`, 행, 그룹, 열 정의, 렌더 클로저를 보유하지 않는다. 게시값으로 보유하는 것은 마지막 커밋 렌더 한 세대뿐이다.
2. 행 드래그(승인): 원본 행이 사라진 커밋에서 즉시 `onAfterDragRow({ result: "cancelled", reason: "stale-target" })`를 보낸다. payload `row`는 현재 행이다. 드래그 중 바뀐 lifecycle 콜백을 호출한다.
3. 그룹 드래그: 드롭은 놓는 시점의 최신 `rowGrouping.groups`·`getGroupId`로 계산하고, 대상 index는 최신 커밋의 groupIds로 해석한다. 원본 그룹이 사라지면 즉시 취소하고(알림 없음), 드래그 중 바뀐 `onChangeGroups`를 호출한다(2026-12-24 유지관리자 결정).
4. 셀 범위, 열 이동, 크기 조절의 공개 동작은 바뀌지 않는다. 셀 범위의 종료 계약(`docs/user/10-selection.md:53`)을 유지한다.
5. 공개 API, 타입, 옵션은 바꾸지 않는다(0.x PATCH). 오래 사는 리스너, rAF, timer, 감시 콜백은 `CominsLifetime`을 거친 모듈 팩토리에서 만든다.
6. unmount, Activity 숨김, StrictMode 재연결에서 기존 정리와 알림(행 드래그 unmount 시 `pointer-cancel`)을 유지한다.

## 완료 조건

- [ ] 놓기 전 회수: 각 제스처를 누른 채 같은 ID로 data를 교체하고, 안정 커밋과 강제 GC를 거친 뒤 놓기 전에 교체 전 배열·행·그룹의 생존이 0이다. built package와 강제 인라인 두 모드 모두다. 수정 전 코드에서 같은 spec이 실패한다(재현되지 않는 제스처는 소스를 바꾸지 않고 시험만 남겨 보고한다).
- [ ] 놓은 뒤 회수와 누른 채 unmount 회수 검사가 기존대로 통과한다.
- [ ] 단위 시험이 승인된 동작 변화와 그룹 드롭 계산을 고정하고, PR-1 범위는 main과 같은 결과다.
- [ ] `closure-lifetime-boundary`, `npm run verify`, `npm run test:memory:lifetime`, `npm run test:e2e -- --workers=1`, `npm run test:perf -- --workers=1`가 통과한다. PR-2는 `check:docs`, `user-docs` 시험도 통과한다.
- [ ] 문서(contract 169행, PR-2 공개 문서 영·한)와 CHANGELOG가 반영되어 있다.

## 엣지 케이스

- 같은 ID 새 객체 교체, ID가 바뀌는 교체, 행 0개
- 원본만 삭제, 대상만 삭제
- 그룹 순서만 변경, 그룹 소속만 변경
- 드래그 중 콜백 교체, `onChangeGroups` 제거
- 가상화 표에서 자동 스크롤 중 교체
- 표 간 대상이 사라짐(감시 무효화)
- B1 미조정 커밋 동안 놓음
- 드래그 중 unmount, Activity hide, StrictMode
- 터치 열 이동의 길게 누르기 timer 대기 중 교체
- Escape로 열 이동을 취소한 뒤 정렬 억제 대기 중 교체
- 교체로 원본 DOM이 분리된 뒤의 `lastPointerEvent`

## 하지 않을 것

- 새 기능, 공개 API·타입·이유 값 추가(그룹 드래그 lifecycle 콜백 포함)
- `commitState`·상태 동기화 구조 변경(B1 영역)
- fill handle·트리 드래그 변경
- 팝업·메뉴·툴팁 리스너 변경
- 모든 압축기와 설정에서의 무누수 주장
