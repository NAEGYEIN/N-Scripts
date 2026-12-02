# N-Scripts

개인용 Tampermonkey userscript 공개 저장소.

## 프로젝트

| 프로젝트 | 상태 | 설명 |
| --- | --- | --- |
| [adguard-helper](./adguard-helper/) | Trial v0.2.1 / 실기 원인 추적 중 | AdGuard 필터로 해결하기 어려운 웹 이용 방해 요소를 보완하는 독립 userscript. 첫 대상은 Bilibili 강제 일시 정지이며 1회 진단 기능을 내장. |
| [chatgpt-tweaks](./archive/chatgpt-tweaks/) | Archived / Superseded | Chrome/Brave 확장 \`NAEGYEIN/Personal-Extensions/chatgpt-tweaks\`로 이관 완료. userscript는 더 이상 실행 기준본이 아님. |
| [instagram-tweaks](./instagram-tweaks/) | Archived / FAIL | Instagram 웹 보조 스크립트. v1.1.2 정리본 · 기존 실사용 실패 후 개발 종료. 소스 보존용이며 사용 권장하지 않음. |
| [DCInside-tweaks](./DCInside-tweaks/) | Current | DCInside 레이아웃 보정·클릭 방해 제거·갤러리 즐겨찾기·이미지 댓글 숨김. 현재 v1.3.3. |
| [Youtube-tweaks](./Youtube-tweaks/) | Current | Shorts 일반 플레이어 전환·0.1배속 조절·R 영상 회전·AV1 차단. 현재 v1.0.0. |

## 저장소 원칙

- 이 저장소에는 공개 배포하는 **userscript만** 둔다.
- 현역 스크립트는 루트 바로 아래 독립 폴더로 관리하고, 보존 프로젝트는 \`archive/\`에서 관리한다.
- 브라우저 확장 프로그램과 web tool은 이 저장소에 넣지 않는다.
- 규모가 커져 독립 관리가 필요한 프로젝트만 별도 저장소로 분리한다.
- 자동·모의 테스트와 실제 브라우저 실사용 판정을 구분한다.

## 배포 구조

- 저장소: \`NAEGYEIN/N-Scripts\`
- AdGuard Helper: [\`adguard-helper/\`](./adguard-helper/) — v0.2.1 진단 시험본; [설치](https://raw.githubusercontent.com/NAEGYEIN/N-Scripts/main/adguard-helper/adguard-helper.user.js), 실기 진단 대기
- ChatGPT Tweaks: \`archive/chatgpt-tweaks/\` — legacy archive; 기존 설치본의 비활성화 업데이트용 파일 2개는 \`chatgpt-tweaks/\`에 유지
- Instagram Tweaks: \`instagram-tweaks/\` — 실사용 FAIL / 개발 종료; 현재 기존 배포 경로에 보존
- DCInside Tweaks: \`DCInside-tweaks/\` — current
- YouTube Tweaks: [\`Youtube-tweaks/\`](./Youtube-tweaks/) — v1.0.0; [설치](https://raw.githubusercontent.com/NAEGYEIN/N-Scripts/main/Youtube-tweaks/youtube-tweaks.user.js)
- ChatGPT Tweaks 확장 프로그램 개인정보 처리방침: [\`policies/chatgpt-tweaks-privacy.md\`](./policies/chatgpt-tweaks-privacy.md)

배포 단계에 들어간 각 프로젝트의 \`.user.js\`와 \`.meta.js\`는 해당 프로젝트 폴더 안에서 관리한다. 설계 단계의 프로젝트는 README에 상태와 검증 계획을 기록하며 설치본으로 안내하지 않는다.

현재 저장소 주소는 \`N-Scripts\`이며, 기존 배포본의 \`@updateURL\`과 \`@downloadURL\`에는 이전 저장소명 \`Personal-Scripts\`가 남아 있다. 기존 설치본의 자동 업데이트 호환성을 확인하기 전까지 배포 메타데이터는 변경하지 않는다.
