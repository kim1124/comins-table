# Comins Table 수명 설계 검토 증거

2026-12-12 KST. 검토 대상은 `98474e9`를 기반으로 한 로컬 작업본이다. 당시 449차 생산 manifest의 입력 193개를 현재 소스와 대조했다. 신규 소유 경로 재현은 Node 24.19.0과 jsdom 30.1.2에서 수행했다. Viewport·행 세대 재현은 production React 18.3.1과 19.2.8을 사용했다. Flat 드래그와 공개 Ref 재현은 개발 모드 React 19.2.8의 `act`를 사용했다. 과거 실제 Chrome 검증은 아래의 각 실행 조건을 따른다.

## 원본 위치

같은 작업 트리의 `.local/table-lifetime-design-2026-12-12/`에 기존 Astra 보고서, 재현 스크립트, 결과 JSON, 힙 및 CJS 증거를 바이트 단위로 복사했다. 원본 무결성은 해당 폴더에서 `shasum -a 256 -c SHA256SUMS`로 확인한다. 이 폴더는 Git에서 제외된다. 저장소만 전달받은 검토자도 아래의 관찰과 실행 계획의 기대값을 검토할 수 있다. 브라우저 원본의 기존 위치는 변경하지 않았다.

| 근거 | 검증 결과 | 작업 트리 내 상대 경로 |
|---|---|---|
| Provider의 이전 요청·편집 콜백 | A→B 후 B의 `getRows(A)` 및 `onEdit(A-edit)`가 실행됐다. 언마운트 후에도 두 외부 효과가 실행됐다. A 요청 함수를 보관하면 B 옵션 marker가 잔존했고 해제 후 회수됐다. React 18·19 공통이다. | `.local/table-lifetime-design-2026-12-12/evidence-viewport/{probe.mjs,result-react18.json,result.json}` |
| Viewport 행 ID 변환과 이전 콜백 | 요청 0건인 빈 표·1행 로드에서 옵션 콜백 10세대를 교체했다. 원본은 18·19 모두 0·8·9세대였다. 모듈 범위 함수를 사용한 대조는 19에서 8·9, 18에서 0·8·9였다. 18의 잔여 경로는 헤더 DOM → 과거 자식 props → `onPointerDown` → `registerActivePointerGesture` → 이전 `viewportContext.onRequest`였다. | 같은 폴더의 `evidence-viewport/paths-react18.json`, `paths-react19.json` |
| Flat 드래그·공개 Ref | 같은 ID의 A8에서 시작하고 A9로 교체한 뒤 드롭했다. 최신 변경 콜백은 `[B9,A9]`, 이전 종료 콜백은 `A8/moved`를 받았다. 레이아웃 조회 함수만 1·3세대에서 보관하자 해당 행이 살아 있었고, 함수 해제 후 그 두 행이 회수됐다. | 같은 폴더의 `evidence-async/{reproduce.cjs,result.json}` |
| 일반·가상 표의 행 교체 | 8KiB 버퍼를 넣은 행을 여섯 번 교체했다. 동일·상이한 ID 모두 React 18의 1·5·6세대, React 19의 5·6세대가 남았다. 같은 SPA root에서 표 없는 화면을 두 번 커밋한 뒤 행·버퍼는 모두 0개였다. React 18 첫 행의 실제 경로는 `tbody.__reactProps → children → onClick → slot.row`였다. | 같은 폴더의 `probe-nav.cjs`, `navigation-*.json`, `current-path.json` |
| Viewport 블록 퇴출 | 10번 교체한 별도 실험의 동일 ID, 상이한 ID, 블록 퇴출에서 React 18은 0·8·9세대, 19는 8·9세대였다. 과거 정상 Chrome 캐시 축소 수정에서는 제거한 편집 행 2개가 회수됐다. | 같은 폴더의 `evidence-viewport/rows-react{18,19}.json`, 기존 `.local/024-goal-367/chrome-after-v2/result.json` |
| 가상 슬롯 및 React 18 호스트 | 현재 툴팁의 가상 슬롯 복귀·ARIA는 실제 Chrome에서 확인했다. React 18의 헤더·본문 6개 독립 경로는 기존 415차 Chrome 힙에서 발견했다. 구조 개편 후보 387차에서는 입력 초안·포커스가 유실됐다. | `.local/024-goal-449/virtual/fixed/result.json`, `.local/024-goal-415/README.md`, `.local/024-goal-387/README.md` |
| 전체 화면 카운터 | 426차 109조합 중 102개가 JS 힙 1.5% 이상이었다. 449차의 툴팁 관련 8개 중 7개가 JS 힙에서 미달했다. 이번 설계 검토에서 새로 확인한 보유 경로의 수치 기여도는 미측정이다. | `.local/024-goal-430/README.md`, `.local/024-goal-450/{normal,mixed}.log` |

## 대표 재현 명령

저장소 루트에서 실행한다. React 18 재현은 기존 `.local/024-goal-243/react18` 설치본을 사용한다. 새 실행 출력은 기존 증거와 다른 파일에 저장한다.

```sh
NODE_ENV=production node --expose-gc .local/table-lifetime-design-2026-12-12/evidence-viewport/probe.mjs
NODE_ENV=production node --expose-gc .local/table-lifetime-design-2026-12-12/evidence-viewport/probe.mjs --react18
NODE_ENV=production node --expose-gc .local/table-lifetime-design-2026-12-12/evidence-viewport/row-replacement.mjs --react18
NODE_ENV=development node --expose-gc .local/table-lifetime-design-2026-12-12/evidence-async/reproduce.cjs
```
