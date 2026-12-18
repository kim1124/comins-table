# Table 0.2.6 조사 기록

목표 버전은 미출시 상태이며 기준 소스는 `dca0725`이다. 기존 연구 작업과 별개인 작업 트리에서 공개 API의 실패를 먼저 확인한다.

## 기준선과 채택 후보

- [확인] `git diff v0.2.5..dca0725 -- src`는 비어 있다. 배포 0.2.5와 라이브러리 소스는 같다. 그 사이 ZIP 의존성은 2.23.0→2.25.1, Playwright는 1.65.2→1.66.0, jsdom은 30.1.1→31.2.0이며 문서·검증 변경도 있다. 이전 버전의 측정값을 현재 성능 증거로 사용하지 않는다.
- [확인] `src/core/editing/cells.ts`의 `setNestedFieldValue`는 중간 경로와 마지막 경로에 일반 속성 대입을 사용한다. 새 `__proto__.value`를 붙여넣으면 복제 행의 prototype을 변경하고, `nested.__proto__`에 문자열을 붙여넣으면 값이 저장되지 않는다. 전역 `Object.prototype` 오염은 확인하지 않았으며 그렇게 주장하지 않는다.
- [확인] 신규 `test/nested-field-paste.test.ts`를 수정 전 실행하여 6건 중 2 FAIL, 4 PASS를 확인했다. `constructor.value`, `toString.value`, 정상 중첩 경로와 기존 own `__proto__` 경로가 대조군이다.
- [채택] `__proto__` 쓰기만 own data property로 정의하여 기존 일반 키 비용과 API를 유지한다. 중간·말단 경로, 원본 불변성, 기존 형제 속성 및 단일 셀/텍스트/Fill 경로를 검사한다. React의 `src/row-value.ts`도 같은 setter를 사용한다.
- [확인] 없는 `__proto__` 및 `nested.__proto__` 복사는 빈 값 대신 `Object.prototype`을 반환했다. 읽기 회귀 2건이 수정 전 실패했으며 `src/core/state/access.ts`에서 해당 키만 own 여부를 확인한다. 일반 class getter는 유지한다.
- [보류] 배열 경로, 상속 속성 읽기, 기타 객체 타입의 의미를 확대하지 않는다. 별도 동작 계약·실패 근거 없이 중첩 필드 처리를 재설계하지 않는다.

## T01–T10 조사 범위와 한계

| ID | 대상·확인 경로 | 이번 판단 |
| --- | --- | --- |
| T01 | `test/playwright/specs/virtualization.spec.ts`, `memory-scroll-equivalence.spec.ts` | 기존 10만 행 검사 사용. 신규 최적화 미채택. 프레임·CPU 전후 비교 미측정. |
| T02 | `test/ssr.test.tsx`, `test/detail-hydration.test.tsx` | 기존 렌더링·hydration 회귀 사용. 마운트 시간 전후 비교 미측정. |
| T03 | `src/core/rows/filtering.ts`, `src/core/state/table.ts` | 필터·정렬 기존 구현 확인. 신규 실패 미확인, 최적화 미채택. |
| T04 | `src/row-value.ts`, `src/core/editing/cells.ts` | 공용 setter 결함 채택. 편집·IME·선택 기존 회귀 유지. |
| T05 | `test/row-height.test.tsx`, `test/react-viewport-height-cache-budget.test.tsx` | 자동 높이 기존 회귀 유지. 새 성능 측정 없음. |
| T06 | `src/core/editing/clipboard.ts`, `test/clipboard-edit-core.test.ts` | 공용 setter의 텍스트 붙여넣기·Fill 경로 확인. 대량 처리 속도 개선 주장은 하지 않음. |
| T07 | `test/xlsx-codec.test.ts`, `test/xlsx-resource.test.ts` | 현재 의존성으로 기존 오류·자원 검사. XLSX 최적화 미채택. |
| T08 | `test/column-pinning.test.ts`, `test/core-state-reconciliation.test.ts` | 열 고정·동적 열 기존 회귀 유지. 신규 결함 미확인. |
| T09 | `test/viewport-cache-release.test.ts`, `test/viewport-request-activation.test.tsx` | 캐시·취소 기존 회귀 유지. 별도 요청 수 전후 비교 없음. |
| T10 | `test/playwright/specs/virtual-list-navigation-lifecycle.spec.ts` | 실제 동일 문서 SPA 및 장시간 인수는 별도 실행 필요. 이번 단위 검사로 대체하지 않음. |

이 표의 파일 확인과 기존 회귀는 전체 신규 성능 조사를 완료했다는 뜻이 아니다. p50/p95/p99, CPU, 긴 작업, React commit, 최대 heap과 독립 3×300 메모리 인수는 아직 미측정이다. 전후 성능 근거가 없는 최적화는 포함하지 않는다. 40분 힙·60분 지연 및 누수 주입 대조가 없으면 출시 합격으로 보고하지 않는다. Vue 3, WebGPU, 다중 시트와 신규 진행률·취소 API는 범위 밖이다.

## 실행 기록

- 기준선 신규 회귀: `npm run test:run -- test/nested-field-paste.test.ts` → 2 FAIL / 4 PASS. 실패는 반환 행 prototype 변경 및 own property 누락이다.
- 최종 검사와 독립 리뷰 결과는 `reports/2026-12-15.md`에 기록한다.
