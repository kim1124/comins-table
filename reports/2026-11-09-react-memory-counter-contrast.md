# React 개발 정보와 전체 화면 수치 대조

SDK 수명 판정과 별개의 런타임 원인 조사다. 공식 SDK·Playground·테스트 계약을 변경하지 않았다.

| 실행 | mounted 최대 증가율 | peak 시점 | 최종 free 증가율 | 실패 체크포인트 |
| --- | ---: | --- | ---: | ---: |
| 원래 설정 | 17.159900116421138% | mounted-200 | 5.803538021589158% | 13 |
| owner-stack 생성 억제 | 5.436227578673739% | mounted-300 | 6.032843282672536% | 11 |

관측 mounted peak는 억제군에서 낮아졌으나 최종 메모리는 개선되지 않았다. 동일 기본 V8와 현재 column-group 원래 조작·warmup10·300회·모든 mounted/free 체크포인트를 유지했다. 입력277개, 실제 HTTP154개와 geometry가 일치한다. 각 실행에서 종료 DOM828·리스너211은 최초 free 기준값과 같다. table root·행 DOM은0이다.

단일 고정순서 대조이므로 정확한 debug 바이트나 일반적 인과 효과량을 주장하지 않는다. 두 arm 모두 수치 FAIL이며 정식56개 FAIL을 바꾸지 않는다. 기존 대표 SDK 수명 경로의 해제 판단도 유지한다. React private field 변경을 제품에 적용할 근거가 아니다.

브라우저2개는 정상 종료했다. 기본 sandbox의 listen EPERM은 브라우저 시작 전0회 실행 실패로 별도 보존했고, 허용된 동일 명령으로 실행했다. 양 arm의 CVDisplayLink stderr 경고 각2건의 영향은 미확정이며 page/console errors=[]와 구분한다. ownerControl.finalValue는 warmup 전 설정 확인값으로, 실행 종료값이 아니다. 복사된 virtual geometry 문구는 sidecar에서 정정했고 원시 결과는 변경하지 않았다.

원래 helper/workload·원 판정 함수·HTTP·입력 및 결과는 global_integrator 역할(Astra/high 설정)이 독립 검토하여 한정 결론을 승인했다. backend telemetry는 확인할 수 없다. 근거: `.local/memory-cause-20261108/round-38/{counter-verdict,bounded-conclusion,independent-review,metadata-errata,launch-evidence}.json`.

기록: 2026-11-08T15:03:11.275159+00:00
