# 56개 수치 FAIL의 상태별 증거 연결

20개 조건군·36개 mounted/free 상태쌍·56개 실행 ID·512개 실패 체크포인트를 대응 상태의 대표 snapshot 근거에 연결했다. 기존 H31의 유효18개 시점을 재사용하고 부족한18개를 기존 snapshot에서 추가 분석했다. 신규 브라우저는0개다.

추가18개 시점의 USES_DEOPT_DATA Code 관측9,418건과 현재 함수 연결21,523건에서 도달 가능한 현재 함수 연결이 없는 대상 Code는0건이다. 이는 여러 snapshot의 관측 합계이며 한 프로세스의 고유 Code 총량이나 SDK 전용 Code 개수가 아니다. SDK85개·Playground94개 기록 소스 해시와 원 snapshot/analysis/raw SHA를 확인했다.

Legacy feature의 실패 비교는 Ref API 활성 화면이 아니라 Basic 복귀이므로 basic-after로 맞췄다. Row Detail은 세부정보를 닫은 canonical final-row-expand로 연결했다. 이전 activeUI 입력·결과는 보존했다. 이 대표 시점은 원 cycle-1/4/6/7/9 각각의 직접 heap을 대신하지 않는다.

각 checkpoint에는 원래 수치·reference·실패 상태·대표 증거·directOriginalCheckpointHeap:false를 기록했다. global_integrator 역할(Astra/high 설정)의 기술 검토와 연결 coverage 검토가 승인했다. backend telemetry는 확인할 수 없다.

전체 바이트 분해, 모든 private 객체 전수검사, 원래 각 counter 프로필의 snapshot 소급 확보를 새 완료 조건으로 만들지 않는다. 동시에 현재 함수의 Code 연결만으로 모든 수치 FAIL 원인·정상 메모리 상한을 완료 판정하지 않는다. SDK 수명 판단은 별도 보고서의 검증 범위로 유지한다.

근거: `.local/memory-cause-20261108/round-41/failure-state-map.json`, `same-state-code-counts.json`, `independent-review.json`. 모든 실패 체크포인트를 포함하는 제출 표는 `.local/memory-cause-20261108/attribution-deliverable.csv`다.

기록: 2026-11-08T15:34:41.096140+00:00
