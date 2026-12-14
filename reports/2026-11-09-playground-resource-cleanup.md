# Playground·개발 모드의 누수 및 정리 코드 조사

현재 검증 범위에서 지속 누수 코드는 확정되지 않았다. 다만 **RowExpand 예제에서 Unmount 후에도 상태 변경 callback을 실행하는 정리 공백**을 실제 SPA에서 확인했다. 이는 테이블 SDK가 아닌 Playground 소유 코드이며, 기존56개 수치 FAIL 원인과 별도로 관리한다.

| 대상 | 실제 확인·소스 위치 | 판정 | 최소 조치 |
| --- | --- | --- | --- |
| RowExpand 지연 growth | `example/src/features/RowExpandFeature.tsx:228`. table root·행 DOM0 직후50ms timer1개가 남았고 callback이 종료 후 실행. 추가150ms 대기 후 timer0 | 종료 후 예약 callback 정리 공백. 지속 누수 입증 아님 | pending timer를 소유하고 Unmount에서 모두 취소. 중복 클릭도 빠뜨리지 않도록 Set으로 모두 관리하거나 중복 예약 방지 정책 적용 |
| CSV 다운로드 | `example/src/features/CsvFileSample.tsx:75-83`. 종료 직후 timer1개와16,815B Blob의 URL 등록1개. 추가1250ms 대기 후 모두0, CSV 다운로드 완료 | 의도된 지연 revoke와 부합. Blob 객체 자체 수거를 입증한 것은 아님 | 현 수명 유지. timer만 취소하는 변경 금지. 정책 변경시 URL과timer를 함께 소유하고 다운로드 성공 회귀 검증 |
| XLSX 다운로드 | `example/src/features/XlsxFileSample.tsx:52,106`. 소스에서 worker 종료·generation 차단·URL revoke 확인. 별도1초 callback은 취소 없음 | source-only 정리 보강 후보. 이번 실행에서 동적 검증하지 않음 | 이미 URL을 정리한 Unmount에서는 남은 timer도 취소하도록 소유권 보강 검토 |
| Multi-select 리스너 | `example/src/components/ui/multi-select.tsx:129-138`. 등록4개와 동일 capture조건의 제거4개 대응. 기존H23의Portal/이벤트 종료 관측 유지 | 해당 경로의 제거 누락 근거 없음 | 추가 수정 근거 없음 |
| Loading/LazyLoad/InfiniteScroll 요청 | 각각 active controller abort·요청 세대 차단·abort listener 제거 확인. H7/H23의 loading 종료 관측과 구분해 재사용 | 현재 확인한 요청 종료 경로에 무한 보유 근거 없음 | abort/version guards 유지 |
| 문서·하이라이트 캐시 | DocsShell memoized route목록, en/ko 순수 데이터 캐시, codeHighlight WeakMap. 기존H21/H22의 고정 자료 소유 근거 | 상주 자료와 종료된 테이블 데이터를 구분. 이 소스만으로 계속 누적되는 저장소는 발견하지 못함 | 정상 캐시 삭제로 수치 FAIL을 숨기지 않음 |
| React 개발 debug 정보 | H8/H13/H29 객체·root·소스, H38 원래counter 대조 | mounted peak 반응 확인. 종료 후 증가 해결·지속 누수 입증 아님 | React private fields를 제품에서 수정하지 않음 |
| V8 실행 코드 | H30/H31 현재 함수Code 연결, H35/H39 tier 대조 | 최적화 설정에 따른 전체 화면 수치 반응. 종료 데이터 누수와 구분 | JIT 제한을 제품 해결책으로 채택하지 않음 |
| 진단 snapshot ID | H25의 새CDP/enable/GC/counter/detach 조합에서ID연속성 파괴. H26 persistent session/anchor guard 교정 | 진단 도구 결함 확인. 정식 counter 수치 오염을 뜻하지 않음 | 교정된 진단 세션·가드 유지 |

이번 직접 실행은 개발 Playground의 브라우저1개다. timer register/clear 및 URL create/revoke 양성 대조가 각각1→0이고 별도 작업 단위 뒤0임을 확인했다. probe 저장소는 callback·Blob·DOM 자체를 저장하지 않는다. 275개 공식 입력과 driver의 전후 SHA, 실제HTTP154개를 확인했다. private server/helper 전체가 입력 SHA에 포함됐다고 주장하지 않는다. 페이지 오류 수집은 pageerror 범위이며 CVDisplayLink stderr 경고2건은 영향 미확정으로 보존했다.

50ms/1초는 예약 지연값이며 보장된 해제 상한이 아니다. 결과는 추가 대기 뒤 관측값이다. heap snapshot·JSHeap 증가량·GC-root graph를 측정한 실행이 아니므로 객체 전체 수거·수치 PASS를 주장하지 않는다. global_integrator 역할(Astra/high 설정)이 이 한정 결과를 독립 승인했으며 backend telemetry는 확인 불가다. 원시·검토 기록: `.local/memory-cause-20261108/round-40/`.

기존 FAIL과의 연결: 정식 row-detail spec은 최초 growth 완료 후 baseline을 잡고 본 반복에서 grow가 disabled인 상태를 유지한다. 따라서 이50ms timer가 매회 쌓이는 workload가 아니다. legacy feature 순회에도 CSV/XLSX 다운로드가 없으므로 다운로드 timer를 기존 FAIL 원인으로 지정하지 않는다.

수정 계획은 RowExpand 정리 보강을 우선한다. 수정 전 회귀는 실제 SPA로 이탈한 뒤 callback 실행1회가 관측되는 이번 조건이며, 수정 후에는 이탈시 pending timer0·이탈후callback0과 정상 growth 동작을 함께 확인한다. 빠른 중복 클릭도 포함한다. `test/playwright/specs/row-expand.spec.ts`와 관련 lifecycle 성능 검증을 먼저 실행하고, 메모리 동작을 의미 있게 수정했다면 마지막 변경 후 `npm run test:perf -- --workers=1`을 한 번 수행한다. XLSX 보강은 worker/URL 취소와 정상 다운로드를 `xlsx-file.spec.ts`에서 확인한다. 이번 권한은 조사·계획이므로 공식 코드는 변경하지 않았다.

기록: 2026-11-08T15:24:15.901796+00:00
