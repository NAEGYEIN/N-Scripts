# DCInside Tweaks

현재 기준본: **v1.3.3**

DCInside용 Tampermonkey userscript.

## 주요 기능

- 레이아웃 및 반응형 폭 보정
- 게시물 클릭을 방해하는 요소 제거
- 갤러리 즐겨찾기 저장·이름순 정렬
- 이미지 댓글/디시콘 숨김

## 설치

[설치 (.user.js)](https://raw.githubusercontent.com/NAEGYEIN/N-Scripts/main/DCInside-tweaks/DCInside-tweaks.user.js)

## 자동 업데이트

아래는 v1.3.3 배포본에 실제로 기록된 주소다. 이전 저장소명으로 연결되며, 저장소 이름 변경 후 자동 업데이트 호환성은 미검증 상태다.

- `@updateURL https://raw.githubusercontent.com/NAEGYEIN/Personal-Scripts/main/DCInside-tweaks/DCInside-tweaks.meta.js`
- `@downloadURL https://raw.githubusercontent.com/NAEGYEIN/Personal-Scripts/main/DCInside-tweaks/DCInside-tweaks.user.js`

## 대상

- `https://gall.dcinside.com/*`

기존 저장 키 `dcinside.optimizer.favorites.v1`과 namespace `local.dcinside.optimizer`는 기존 데이터 호환을 위해 유지한다.
