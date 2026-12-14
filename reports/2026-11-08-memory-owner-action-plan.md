# 메모리 원인별 조치 계획 — 현재 판단

갱신: 2026-11-08T14:52:51.330450+00:00

테이블 SDK 판단은 [수명 판정표](2026-11-08-sdk-retention-status.md), 56개 실행의 원시 수치는 [원인 진행표](2026-11-08-memory-cause-matrix.md)와 `.local/memory-cause-20261108/inventory.json`을 기준으로 한다. 현재 검증한 SDK 수명 경로는 누수 미검출·추가 정리 수정 불필요다. 전체 화면 FAIL을 SDK 누수 실패로 집계하지 않는다. SDK 외 정상 동작과 실제 검사 결함도 구분한다.

| 원인·소유 주체 | 확인된 범위·위치 | 수정 필요성·최소 조치 | 수정 전 실패·수정 후 검증 | 남은 한계 |
| --- | --- | --- | --- | --- |
| SDK 종료 자원 | 대표 시나리오의 model/DOM/observer/gesture/callback/등록 객체 해제; H2~H26·H32~H34 | 추가 SDK cleanup 불필요. 현재 동작 유지 | 새 결함이 발견되면 종료 객체→SDK 강한 root 또는 저장소 반복 누적을 먼저 재현하고 해당 경로 회귀 검증 | 현재 검증 범위이며 모든 사용법 무누수 보증 아님 |
| 검사 도구의 객체 ID 연속성 | H25 SDK 없는 대조에서 legacy helper의 새 CDP 세션→enable/GC/counter/detach 조합이 snapshot ID 연속성 파괴; persistent 대조 보존 | 진단 전용 driver의 단일 persistent 세션·강한 anchor ID 가드 유지. H26에서 이미 검증. 공식 counter helper 수정 근거 없음 | held=1/drop=0 및 모든 anchor의 구조·ID 유지. 실패시 그 실행의 ID 비교 무효. 새 helper 변경시 양·음성 대조부터 실행 | 개별 CDP 하위 연산 원인·정식 수치 오염은 입증하지 않음 |
| 브라우저 Performance·Navigation buffer | H28 실제 entry 및 descendant와 고정 Chrome 소스의 상한 경로 연결 | 확인된 정상 buffer를 지우는 제품 패치 불필요 | SDK 결함 재개 대상 아님. 새 브라우저 버전이면 소스·버퍼 크기 계약 차이를 재확인 | 관측 buffer의 entry·하위객체 수와 소스상 상한 범위. buffer 자체 수명·종료 해제는 별도 미검증. 전체 JSHeap 차액과 동일시 금지 |
| V8 현재 함수의 Code | H30/H31 대표20 checkpoint의 Code9340개 모두 강한 현재 함수 binding 연결; H35 virtual 및 H39 group counter-only tier 대조 | SDK 코드 삭제·JIT 비활성화 패치 불필요. 정상 실행 코드와 종료 데이터 보유를 구분 | H35 DEFAULT +4.333700790114681%, 제한 +1.707875317139331%. H39 group free DEFAULT +1,036,736B, 제한 −5,864B; 제한군 mounted-300 절대값은912,632B 더 높음. 원시 FAIL 유지. 동일 가설 반복 불필요 | 단일 고정순서 pair; 정확한 JIT 바이트·일반적 효과량 확정 아님. 제한군 mounted 기준값은11,091,356B 더 큼 |
| React 개발 debug metadata | H8/H13 생성 억제·복원과 실제 소스, H29 debug field의 강한 root 관측 | SDK에서 React private field 삭제 또는 개발 기능 제거 불필요 | H38 별도 런타임 counter 대조에서 mounted peak 17.159900116421138%→5.436227578673739%, 최종 free는 개선 없음. 기존 생성·복원 근거 보존; SDK 수명 판정 재개 아님 | 전체 수치 기여·모든 debug 정보의 전역 상한 판정 아님 |
| SDK의 빈 weak collection backing | 종료 대상 해제 후 빈 backing footprint 관측; H9/H19/H23 | 현재 payload 누수 또는 무한 누적 증거 없음. 단순 footprint만으로 SDK 패치하지 않음 | 동일 상태 반복에서 불필요한 항목 또는 용량의 계속 누적이 발견될 때만 구별 검증 | 장기 용량 상한 전체를 입증한 것은 아님 |

실행 순서는 (1) SDK 결함 목록과 전체 화면 수치 목록을 분리해 보고하고, (2) 이미 교정·검증한 진단 ID 가드를 유지하며, (3) 구체적인 미분류 보유 경로가 발견된 경우에만 해당 소유 주체의 조사를 재개한다. 정상 런타임 비용의 완전한 바이트 분해를 SDK 해제 판정의 선행 조건으로 두지 않는다.

이번 작업은 조사·계획이다. 공식 SDK·Playground·테스트 계약을 변경하지 않았다. 이후 실제 코드 또는 테스트 계약을 수정할 경우 해당 수정 전 실패 회귀를 먼저 고정하고 관련 focused spec, 마지막 의미 있는 변경 후 전체 해당 게이트를 실행한다. 메모리 계약 변경이면 focused 성능 spec 이후 `npm run test:perf -- --workers=1`을 한 번 실행한다. 정식 수치 검증은 원래 warmup10·독립3×300·동일 상태2%·중간 FAIL 보존을 유지한다. 환경 원인 분리나 SDK 결함 제외는 과거 수치 FAIL을 PASS로 바꾸는 조치가 아니다.

미완료: 원래56개 전체 수치 증가의 원인별 최종 귀속과 과거 virtual PASS→FAIL 전환의 정확한 원인. 과거 counter-only 자료에 없던 당시 객체/실행 상태는 현재 진단으로 소급 복원할 수 없다. 그 자료 부족을 SDK 누수 의심으로 치환하지 않는다. 전체 조사 목표는 완료 처리하지 않는다. 출시·버전·태그·publish 승인도 이 계획에 포함하지 않는다.
