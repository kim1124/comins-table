# Column-group 최종 free 메모리와 V8 티어 대조

SDK 수명 판단은 재개하지 않았다. 동일 현재 서버·원래 column-group 조작·React data descriptor·원 counter/GC·warmup10·300회에서 기본 설정과 max-opt=1을 각 한 번 실행했다.

| 실행 | free 기준값→최종값(B) | 증감(B) | 증가율 | 이번 판정 |
| --- | ---: | ---: | ---: | --- |
| DEFAULT | 17,399,648→18,436,384 | +1,036,736 | 5.958373410772448% | FAIL 10개 checkpoint |
| max-opt=1 | 16,967,556→16,961,692 | −5,864 | −0.03456007453283195% | 모든 checkpoint 기준 이내 |

최종 free 현상은 DEFAULT에서 재현됐고 제한군의 절대 증가량은 낮았다. 입력277개·실제 HTTP154개·원 판정 함수·각 원시 SHA·동일 React 초기 descriptor를 독립 검토가 확인했다. 두 실행 모두 종료 DOM828·리스너211이 각 최초 free 기준값과 같고 table root·행 DOM은0이다.

이것은 단일 고정순서 비교의 관측 결과다. 정확한 JIT 바이트·일반적 효과량 또는 정식3×300 검증을 의미하지 않는다. 제한군의 mounted-300 절대 메모리는 DEFAULT보다912,632B 높다. DEFAULT mounted baseline21,987,760B는 H38의19,446,640B와 달라 회차 간 baseline을 혼용하거나 과거 FAIL을 재판정하지 않는다. 플래그를 제품 해결책으로 채택하지 않는다.

H38의 React 생성 억제는 mounted peak를 낮췄으나 final free를 개선하지 않았다. H39는 React 원형을 유지하면서 group free 증가의 V8 티어 설정 반응을 확인했다. 이 두 비교는 SDK 누수 근거나 SDK 수정 필요성을 추가하지 않는다. 기존 H6/H8/H30/H31의 실제 런타임 객체·root·소스 근거와 연결하며 전체 힙 바이트를 정확히 분해했다고 주장하지 않는다.

브라우저2개가 정상 종료했고 양 arm의 CVDisplayLink stderr 경고 각2건은 영향 미확정으로 보존했다. ownerControl.finalValue는 warmup 전 설정 확인값이다. 최종 free 재현 판정은 전체 FAIL 여부 대신 unmounted-idle JS Heap 실패 존재를 조건으로 사용하도록 파생 판정만 보완했다. 원시 결과와 실행 driver는 변경하지 않았다.

검토: global_integrator 역할(Astra/high 설정), ACCEPT. backend telemetry는 확인 불가. 원시·검토·판정은 `.local/memory-cause-20261108/round-39/`에 보존한다. 공식 SDK·Playground·테스트 계약 수정은 없다. 기존56 FAIL과 과거28건을 보존하며 전체 목표를 완료 처리하지 않는다.

기록: 2026-11-08T15:11:05.294854+00:00
