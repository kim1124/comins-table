# 증가량 0 메모리 검증 구현 계획

- 근거: AGENTS.md의 메모리 검증 및 완료 기준과 이번 실행 승인.
- 범위: 기존 기능별 메모리 테스트의 10% 허용 제거, 엄격한 판정기와 회귀 테스트, 반복 스크롤/실제 table-free SPA 경로 왕복, 별도 heap 진단. 제품 구현·허용 기준·기존 dirty 파일은 변경하지 않는다.
- 실행: 현재 checkout에서 직접 수행한다. 순서 의존 작업이므로 별도 작업자나 새 worktree를 만들지 않는다.

1. 절대 증가량 판정기를 검증하는 테스트를 먼저 작성한다. 1바이트 증가, 이전 체크포인트 대비 반등, 중간 실패 후 종료 복구, 누락/비정상 수치가 통과하지 못하는 RED를 확인한 뒤 구현한다.
2. 기존 `memory-leak-full-audit.spec.ts`의 시나리오와 observer 검증을 보존하고 모든 10% 판정을 판정기로 교체한다. 실패 후에도 다른 시나리오를 실행하도록 serial 중단을 제거한다.
3. 전용 sustained spec/helper에 실제 `/docs/getting-started`, `/performance/virtualization`, table-free `/api/props`의 링크 이동을 사용한다. 새 document 생성 없이 이동함을 token으로 확인한다. 동일 상태의 기준/직전 체크포인트(0/10/50/100/200/300회)를 비교하고 종료 증거를 먼저 저장한 다음 FAIL을 발생시킨다. 고정 워밍업 10회와 냉간 기준을 보존한다.
4. 시나리오마다 별도 Chromium 프로세스 3회, 회당 300회 수행한다. 별도 진단 실행에서 기준/중간/종료/언마운트 heap snapshot을 수집한다. native·제품 객체·retainer를 분석하며 카운터 결과와 진단 결과를 합쳐 PASS를 만들지 않는다.
5. focused 검증 후 마지막 의미 있는 테스트 계약 변경에 대해 전체 `npm run test:perf -- --workers=1`을 한 번 실행한다. 실행 환경 실패와 실제 증가 FAIL, 미실행을 구분하고 reports/2026-10-25.md에 기록한다.

검토 초점: 1바이트 허용 방지, 후반 감소로 중간 증가 은폐 방지, reload를 unmount로 오인 방지, 실패 시 artifact 유실 방지, native 미측정 상태의 PASS 방지. 모든 증가 실패는 그대로 보존하며 제품 결함 귀속은 별도 판정한다.
