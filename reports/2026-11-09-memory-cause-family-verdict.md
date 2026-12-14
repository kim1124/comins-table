# 현재 수치 FAIL의 원인군 판정

최신 통합판정은20개 조건군·56개 실행의 원인군 연결완료다. H42/H43의 Legacy2개역할연결 및공통producer확인으로이전공백은해소됐다. 아래표는그이전의진행이력이며최신결과는 memory-investigation-result.md를참조한다. 모든 원시 수치 FAIL은 유지한다. 원인군 확정은 전체 바이트 배분·원래 모든 프로필의 직접 heap 관찰·정식 PASS를 뜻하지 않는다.

| 모드 | 시나리오 | 실행 수 | 원인군 상태 | 확정 원인군 또는 정확한 잔여 |
| --- | --- | ---: | --- | --- |
| current-development | row-expand-detail-lifecycle | 1 | PARTIAL_WITH_EXACT_OBSERVED_GAP | V8 Code 기전·현재모델 소유·퇴거자원 해제확인. H26 canonicalbaseline→final: Error+137/StackFrameInfo+1506/{run}+137의 직접debugfield root·React생성source 연결 |
| current-development | feature-lifecycle | 1 | PARTIAL_WITH_EXACT_OBSERVED_GAP | V8 Code 기전·현재모델 소유·퇴거자원 해제확인. H26 basicbaseline→basic-after: {columnNumber,fileName,lineNumber}+138/+3312B의 실제 부모·root·생성source 역할. Error/frames총량 동일이므로자동debugError귀속금지 |
| current-development | virtual-scroll | 3 | CONFIRMED_CAUSE_FAMILY | V8 Code/metadata의 실제 source/root와 tier 대조; 개발은H35 counter 연결 |
| current-development | route-unmount | 3 | CONFIRMED_CAUSE_FAMILY | V8 Code/metadata, 현재·alternate 렌더·문서cache와 빈weak backing 분리 |
| current-development | loading-pending-unmount | 3 | CONFIRMED_CAUSE_FAMILY | V8 Code/metadata, React 현재cache controller와 종료요청 자원 분리 |
| current-development | cross-table-drag-gesture-unmount | 3 | CONFIRMED_CAUSE_FAMILY | V8 Code/metadata, 종료gesture등록 해제와 빈registry backing 분리 |
| current-development | plain-scroll | 3 | CONFIRMED_CAUSE_FAMILY | V8 Code/metadata, 현재 화면 props·고정 문서data·안정된 SDK전역 상태 |
| current-development | portal-menu-tooltip-teardown-case8 | 3 | CONFIRMED_CAUSE_FAMILY | V8 Code/metadata와 실제 Navigation기록; 종료Portal/tooltip 자원 분리 |
| current-development | selection-clipboard-gesture-unmount | 3 | CONFIRMED_CAUSE_FAMILY | V8 Code/metadata와 실제 Performance/Navigation buffer; 개발H29 debug보유 경로 |
| current-development | column-filtering-open-ui-unmount-case2 | 3 | CONFIRMED_CAUSE_FAMILY | V8 Code/metadata, 소스소유 정적sampledata와 Performance/Navigation buffer |
| current-development | column-groups-open-ui-unmount | 3 | CONFIRMED_CAUSE_FAMILY | V8 Code/metadata·현재cache/종료자원 분리; 개발React debug mountedpeak/H38와V8 finalfree/H39 분리 |
| current-production | column-filtering-open-ui-unmount-case2 | 3 | CONFIRMED_CAUSE_FAMILY | V8 Code/metadata, 소스소유 정적sampledata와 Performance/Navigation buffer |
| current-production | column-groups-open-ui-unmount | 3 | CONFIRMED_CAUSE_FAMILY | V8 Code/metadata·현재cache/종료자원 분리; 개발React debug mountedpeak/H38와V8 finalfree/H39 분리 |
| current-production | cross-table-drag-gesture-unmount | 3 | CONFIRMED_CAUSE_FAMILY | V8 Code/metadata, 종료gesture등록 해제와 빈registry backing 분리 |
| current-production | loading-pending-unmount | 3 | CONFIRMED_CAUSE_FAMILY | V8 Code/metadata, React 현재cache controller와 종료요청 자원 분리 |
| current-production | plain-scroll | 3 | CONFIRMED_CAUSE_FAMILY | V8 Code/metadata, 현재 화면 props·고정 문서data·안정된 SDK전역 상태 |
| current-production | portal-menu-tooltip-teardown-case8 | 3 | CONFIRMED_CAUSE_FAMILY | V8 Code/metadata와 실제 Navigation기록; 종료Portal/tooltip 자원 분리 |
| current-production | route-unmount | 3 | CONFIRMED_CAUSE_FAMILY | V8 Code/metadata, 현재·alternate 렌더·문서cache와 빈weak backing 분리 |
| current-production | selection-clipboard-gesture-unmount | 3 | CONFIRMED_CAUSE_FAMILY | V8 Code/metadata와 실제 Performance/Navigation buffer; 개발H29 debug보유 경로 |
| current-production | virtual-scroll | 3 | CONFIRMED_CAUSE_FAMILY | V8 Code/metadata의 실제 source/root와 tier 대조; 개발은H35 counter 연결 |

검토: global_architect 역할(Astra/high 설정), 최신 H28/H29/H31/H35/H38/H39/H41와 기존 반증·source/root를 통합했다. backend telemetry는 확인 불가다. 상세512 체크포인트/원시SHA/수정계획은 `.local/memory-cause-20261108/attribution-deliverable.csv`와 `round-41/failure-state-map.json`에 연결한다.

과거 virtual PASS→현재 FAIL의 정확한 전환은 당시 객체·실행 상태 자료 부재로 식별 불가다. 현재 원인군 판단과 분리하며 해결된 것으로 표시하지 않는다. 이 자료 부재 때문에 SDK조사나 일반counter실행을 반복하지 않는다.

H40의 Playground RowExpand timer 정리 공백은 별도 유지보수 항목이며 기존56개 원인으로 합산하지 않는다. CSV는 관측된 일시 수명, XLSX는 소스 검토 범위다. SDK 추가 수정 불필요 판정은 검증한 수명 경로에 한정한다. 전체 조사 목표는 legacy2개 연결과 역사 요구의 증거 제약을 포함하므로 완료 처리하지 않는다.

갱신: 2026-11-08T15:41:27.963338+00:00
