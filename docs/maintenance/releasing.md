# 버전 정책과 배포 절차

이 문서는 메인테이너용 배포 절차서다. 보안 통제는 `SECURITY.md`, 메모리 판정은 `AGENTS.md`의 "메모리 검증 및 완료 기준", 실제 실행은 `.github/workflows/publish.yml`이 기준이다. 이 문서와 그 파일들이 다르면 그 파일들을 따르고 이 문서를 고친다.

## 0.x 버전 정책

1.0 전에는 `0.MINOR.PATCH`의 MINOR를 깨지는 변경에, PATCH를 나머지에 쓴다. `^0.2.3`처럼 범위를 지정한 사용자는 같은 MINOR의 새 PATCH를 자동으로 받기 때문이다.

**MINOR를 올리는 변경(예: 0.2.x → 0.3.0)**

- 공개 export, prop, 타입, Ref 메서드를 제거하거나 이름·시그니처를 바꾼다.
- 사용자가 구현하거나 mock하는 공개 인터페이스에 필수 멤버를 추가한다. 예: 0.2.4의 `CominsTableRef.releaseFocus`.
- 문서에 있는 DOM 구조, CSS 클래스, CSS 변수를 제거하거나 의미를 바꾼다. 예: 0.2.4의 `comins-table__cell-value` 생략.
- 문서화된 기본 동작이나 콜백 인자·호출 시점을 바꿔, 기존 코드가 수정 없이는 이전과 같은 결과를 내지 못한다.
- 지원하는 React, 브라우저, Node 범위를 줄인다.

**PATCH로 내는 변경**

- 결함 수정. 수정 결과가 문서와 다르게 동작하던 것을 문서대로 맞추는 경우를 포함한다. 단, 사용자가 의존할 만한 동작을 바꾸면 CHANGELOG의 Changed에 적는다.
- 성능 개선, 선택형(optional) API·prop 추가, 문서와 Playground 변경.

**깨지는 변경을 낼 때**

- CHANGELOG 해당 버전에 `### Migration` 절을 두고 무엇을 어떻게 바꾸면 되는지 적는다.
- 코드 수정이 필요한 변경이 둘 이상이거나 설명이 길면 `docs/user/`와 `docs/ko/`에 이전(migration) 가이드를 추가한다. 예: `27-migration-0.2.2.md`.
- 가능하면 한 MINOR 동안 이전 이름을 deprecated로 남긴다.

0.2.4는 위 기준으로 MINOR에 해당하는 변경을 PATCH로 냈다. 이미 배포된 버전이므로 바꾸지 않고, 다음 버전부터 이 기준을 적용한다.

## 출시 준비

1. **출시 브랜치:** `main`에서 `release/X.Y.Z`를 만든다. 출시 후보(RC)는 항상 이 브랜치의 커밋 SHA로 지정한다. 커밋하지 않은 작업 폴더나 그 사본으로 검증하지 않는다.
2. **의존성 동결:** 출시 브랜치가 열려 있는 동안 Dependabot PR을 `main`에 병합하지 않는다. 보안 수정처럼 꼭 넣어야 하면 `main`에 병합한 뒤 출시 브랜치에 `main`을 한 번 병합하고, 그 커밋으로 아래 검증을 다시 실행한다.
3. **버전과 문서:** `package.json` 버전, `CHANGELOG.md`의 버전·날짜, README와 한·영 가이드, Playground API 참조를 갱신한다. 위 버전 정책으로 MINOR/PATCH를 다시 확인한다.
4. **검증:** `npm run verify`, 배포 빌드 Playground E2E, `AGENTS.md`의 메모리 기준을 RC SHA로 실행하고 결과에 SHA를 적는다. 장시간 시험은 `AGENTS.md`의 장시간 조건에 해당할 때 실행하고, 해당하지 않으면 그 사실과 마지막 장시간 시험 버전을 적는다. 직전 배포 버전의 같은 조건 비교 측정도 함께 적는다.
5. **출시 PR:** `release/X.Y.Z` → `main` PR을 열고 CI가 모두 통과한 뒤 메인테이너가 병합한다.

## npm 배포

배포에는 메인테이너 승인이 두 번 필요하다. 하나는 GitHub, 하나는 npm이다.

1. **워크플로 실행:** GitHub Actions에서 "Stage npm package"를 `main`에서 실행하고 `version`에 `package.json`과 같은 값(예: `0.2.5`)을 넣는다. `verify-and-pack` 작업이 전체 검증, 패키지 생성, 비밀정보 검사, React 18/19 소비자 테스트를 한다. 약 12분 걸린다.
2. **GitHub 승인:** `stage` 작업은 `npm` 환경 보호 규칙 때문에 대기한다. 실행 페이지의 "Review deployments"에서 `npm`을 선택해 승인한다. 승인하기 전까지는 npm에 아무것도 올라가지 않는다.
3. **npm 단계 등록:** 승인하면 OIDC 신뢰 배포로 `npm stage publish`가 실행된다. 이 상태의 패키지는 공개되지 않는다.
4. **npm 승인(2FA):** 메인테이너가 npm에서 단계 등록된 버전을 승인한다. CLI에서는 `npm stage list comins-table`로 ID를 확인하고 `npm stage approve <stage-id>`를 실행하면 2FA를 묻는다. 내용을 먼저 보려면 `npm stage download <stage-id>`를 쓴다. 잘못 올렸으면 `npm stage reject <stage-id>`로 버린다.
5. **공개 확인:** `npm view comins-table version`이 새 버전을 보여주는지 확인한다.

## 배포 후

1. **태그와 Release:** 배포한 커밋(`main`의 병합 커밋)에 `vX.Y.Z` 태그를 달고 GitHub Release를 만든다. 본문에는 CHANGELOG의 주요 변경과 이전 안내를 요약한다.
2. **웹사이트 문서:** 웹사이트 저장소에서 `docs:sync`를 실행해 공개 문서를 맞춘다.
3. **후속 정리:** 출시 브랜치와 이번 출시에 포함된 작업 PR을 정리하고, 해결된 이슈를 닫는다.

## 0.2.4에서 생긴 문제

- react-router 8.5.1이 출시 도중 `main`에 들어가 출시 브랜치에 병합 커밋이 필요했다. → 의존성 동결.
- GitHub 환경 승인과 npm 2FA 승인이 따로 있다는 것이 한곳에 적혀 있지 않아 대기 상태를 혼동했다. → 위 "npm 배포" 절.
- RC 검증을 커밋하지 않은 작업 폴더 사본에서 시작했다. → RC는 커밋 SHA로만 지정.
- 깨지는 변경이 PATCH로 나갔다. → 0.x 버전 정책.
