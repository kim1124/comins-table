# 진단용 dependency Refresh 변환 차이와 교정

정식 실행에는 없는 ReactDOM Refresh 변환이 private 진단 서버에 추가되는 구성 문제를 확인하고, 새 격리 서버 helper를 교정했다. 공식 SDK·Playground·Vite 설정·테스트 계약은 변경하지 않았다.

원인은 private cacheDir가 `.local/.../vite-deps`여서 plugin-react의 기본 `/node_modules/` 제외 조건을 벗어난 것이다. 정식·private 디스크 dependency는 같지만 실제 HTTP private ReactDOM에는 RefreshSig15개가 추가됐다. 정식 raw SHA와 일치하는 보관 본문은0개다. 원문 source map SHA 일치는 실행 변환의 동등성을 뜻하지 않는다.

교정은 새 격리 cacheDir를 `base/node_modules/.vite`로 두는 한 줄 변경이다. 단일 Node HTTP 서버·브라우저0회로 확인했다. dependency JS15개 디스크SHA가 정식 캐시와 같고 dependency RefreshSig0, 앱 TSX Sig2/Reg3이 유지된다. import moduleSpecifier3개와 sourcemap 주석1줄만 정규화한 ReactDOM 전체본문911,942B가 정식 보관본문과 정확히 일치한다. prewarm 뒤 캐시도 변하지 않았다. 기본TS AST파생 실패는 HTTP저장 후 발생했고 서버는닫혔다. 보관한 HTTP로 기존rolldown ESTree 파생분석을 완료했으며 추가서버/브라우저재시도는 없다.

기존 private snapshot의 객체·root 관측은 해당 환경의 사실로 유지한다. 추가Refresh metadata와 그 크기·타이밍은 정식환경 비용으로 소급하지 않는다. 동일 배포 번들의 production 근거도 이 개발 변환 차이만으로 무효화하지 않는다. 정식56개 counter의 오염·SDK누수·수치PASS를 주장하지 않는다. queue생성/해제 핵심6함수의 정식/private 추출본문은 정확히같음을별도기록했다. 이후 새 보유 진단은 교정된 helper를 사용한다.

Legacy 잔여객체군도 기존heap에서 소유역할을 연결했다. RowDetail의 Error/task 각각+137, StackFrameInfo+1506은 실제debug필드 증가와일치한다. Feature의 위치정보모양174→312개는 전부AllocationSite의 literal boilerplate이고fileName은Hole이다. 신규138개는HMR경유이고나머지37개는별도경로다. HMR 등록Map/테이블/참조는동일하다. 이는 실제행데이터나퇴거SDK인스턴스보유를지지하지않는다. 이 소유역할확인과 정식수치에대한전체인과귀속은구분한다.

교정/소스동등성 및 두소유역할연결을 global_integrator 역할(Astra/high 설정)이독립승인했다. backend telemetry는확인불가다. 세부원시/검토는 `.local/memory-cause-20261108/round-42`, `round-43`, `round-44`에보존한다. 새교정helper는 `.local/memory-cause-20261108/corrected-frozen-server.mjs`이며이전실행helper는변경하지않았다.

기록: 2026-11-08T16:12:16.292308+00:00
