# 교정 환경의 이전/현재 Docs 비교와 역사적 증거 한계

추가 dependency Refresh가 없는 교정된 서버에서 이전/현재 Docs3파일 묶음을 비교했다. 사전HTTP177개·실제browser script154개에서 차이는 지정한3모듈뿐이고 직접수반되는memo import를허용했다. 정상ReactDOM본문 대응·캐시·SDK/source·원계측함수를고정했고 브라우저2개를정상종료했다.

| 조건 | free 기준값→최종값(B) | 증감(B) | 증가율 | 결과 |
| --- | ---: | ---: | ---: | --- |
| old | 16,794,744→17,535,852 | +741,108 | 4.412737699365945% | FAIL 2개 |
| current | 16,767,828→17,505,980 | +738,152 | 4.402192102638457% | FAIL 2개 |

DOM831·리스너211은양쪽모두자기기준값과같다. 교정된이번조건에서도Docs3변경은freeFAIL발생의필요조건이아니다. H17은그때의추가Refresh가있는private조건으로별도보존한다. 이번비교도단일고정순서쌍이므로과거원래VM상태복원·변경효과정량·원래PASS의오판을증명하지않는다.

기존 collector-presence-study는정식dependency경로/ReactDOMSHA10d3…에서실행됐고 on+510,356B/2.9947320094037058%, off+490,608B/2.8776026453335737%로양쪽FAIL이었다. off는body수집·freeze대기·baseline전검증까지우회했다. 같은currentDocs에서이를다시실행할새근거는없다. off의실제HTTP바이트직접비교는없으며같은서버·source·runtime·bundle근거에기댄대조라는한계를유지한다. oldDocs×off의특수상호작용을모두배제했다고주장하지않는다.

과거PASS3개raw에는실제HTTPinventory와직접heap/trace가없다. 숫자·Chrome버전·디스크bundle기록만으로당시JIT/객체상태를복원할수없다. SDK/source핵심과원래GC/route/scroll/counter함수본문은기록된oldGit과현재가같다. 검사한코드·계측변경만으로과거전환을설명하지못했으며실행모드오류나환경변동을확정원인으로대신쓰지않는다.

역사항목은 HISTORICAL_NOT_IDENTIFIABLE로남긴다. 필요한새자료는원래PASS의실제제공HTTP·heap/retainer/allocation/trace등실행상태증거다. 자료가없으면동일수치반복이나미시험조합전수확대로대체하지않는다. 현재56개의원인군분류·SDK검증범위판단·H45Playground정리결함과수정계획은이항목과분리한다.

근거/독립검토는 `.local/memory-cause-20261108/round-46/`에보존한다. global_integrator/global_architect 역할(Astra/high 설정)이각실험·조사범위를검토했다. backend telemetry는미확인이다. 공식코드·정식FAIL·과거증거는변경하지않았다.

기록: 2026-11-08T17:16:08.246393+00:00
