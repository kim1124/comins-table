# 0.2.4 P0 독립 SPA 힙 증가 원인 규명·수정

사용자 요청: 목표를 설정하고 원인분석·수정·검증까지 수행. Main만 사용하고 기존 변경/Vue3를 보존한다.

1. 원본 c13c2397 패키지의 독립3×300 FAIL, 고정warmup10/세지표2%/중간FAIL/원시값을 보존한다. 정식수치와 snapshot진단을 분리한다.
2. 같은패키지·동작 진단에서 강한보유양성→해제계측을 검증하고 baseline/final snapshot의 증가객체·GCroot·소유소스를 추적한다.
3. 가설별 변경한요소를 명시한다. 첫 가설은 JIT코드/메타데이터 증가이며 jitless진단과 SDK미포함React대조각1회로 반증한다. 이개입은 정식PASS가아니다. 불필요한제품보유/캐시누적이 입증될때만 실패회귀→최소수정한다. 런타임정상증가를 제품누수라고단정하지않는다.
4. 입증된결함수정후 같은조건·새패키지독립3×300과 필요한verify/E2E/perf1회를 수행한다. 기존FAIL을 평균/차감/재기준화/워밍업증가로해제하지않는다. 실제Astra/high읽기전용리뷰와미검증범위를기록한다.

원인확정·필요수정·필수검증완료전 전체목표완료금지. 원격쓰기/버전/태그/Release/publish/배포 없음. 진행중이던전체perf는 원인분석우선으로 exit130중단했으며 partialraw를보존한다. 새진단과병렬실행하지않는다.


## 확인된 검증 하네스 결함과 최소 수정

정식 runSustainedMemory가 진단 mode와 동일하게observer별WeakRef/Set/WeakMaprecords와timer/RAFwrapping을설치함을확인했다. 주지표전GC로일부정리하더라도정식수치에이력이들어가는계약위반이다. 이것을원래pristine독립SPA15.5%증가의원인이라고단정하지않는다.

mode를counter/diagnostic필수선택으로바꾸고counter는init/wrapping을생략한다. 미수집보조필드는생략하고protocol에명시한다. diagnostic설치/조회실패는명시적으로실패시킨다. GC3회와실행경계/warmup10/300/체크포인트/2%는유지한다. 수정전unit및nativeAPI브라우저회귀실패→최소수정→unit27PASS/focused3PASS/verify1046PASS를확인하고실제Astra/high리뷰를받았다.

이번수정으로최종계약의전체perf107건을한번실행한다. 앞서49완료후재개한실행은이결함발견시점에exit130중단해부분증거를보존했다. 이전실패/중단을새조건으로소급합격시키지않는다. SDK/제품bundle은그대로다.
