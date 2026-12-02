# AdGuard Helper

상태: **Trial v0.2.1 / 실기 원인 추적 중** — 2026-12-02

AdGuard 필터만으로 해결하기 어려운 웹사이트 동작과 이용 방해 요소를 보완하는 독립 Tampermonkey userscript. AdGuard의 공식 제품이 아니며 AdGuard 설치나 API 연동을 요구하지 않는다.

## 현재 상태

- v0.1.0 실사용 검증에서 재생 중단이 재발했다.
- 실제 사용 페이지가 `/zh-Hans/video/...`였는데 v0.1.0은 `/video/...`만 실행 대상으로 잡아 스크립트가 동작하지 않는 조건이 확인됐다.
- v0.2.0부터 기본 영상 주소와 언어 접두사 영상 주소를 모두 지원하고, 별도 진단 스크립트 없이 헬퍼 자체에서 **1회 진단**을 실행할 수 있다.
- v0.2.0 실기 진단에서 정상 재생 중 `pause` 이벤트가 발생했지만 프로토타입 `pause()` 호출과 로그인 UI는 잡히지 않았다.
- v0.2.1은 Bilibili `player.pause`, 실제 영상 객체의 `pause`, 프로토타입 `pause`를 각각 추적하고 플레이어의 숫자형 재생시간 정보만 추가 기록한다. 재생 복구 동작은 아직 추가하지 않는다.

## 지원 범위

- Bilibili 일반 공개 영상 페이지의 비로그인 재생 중단 문제.
- 지원 경로: `/video/...`, `/<locale>/video/...`.
- 사용자 수동 정지, 탐색, 음량, 배속, 전체 화면, 영상 종료, 자발적 로그인은 보존한다.
- 유료·회원 전용·지역 제한 콘텐츠의 접근 권한, 인증 쿠키·토큰·API 응답은 변경하지 않는다.
- 다른 사이트는 현재 지원하지 않는다.

## 설치와 자동 업데이트

- 설치: [adguard-helper.user.js](https://raw.githubusercontent.com/NAEGYEIN/N-Scripts/main/adguard-helper/adguard-helper.user.js)
- 자동 업데이트: [adguard-helper.meta.js](https://raw.githubusercontent.com/NAEGYEIN/N-Scripts/main/adguard-helper/adguard-helper.meta.js)

기존 `@name`, `@namespace`, `@updateURL`, `@downloadURL`은 유지한다.

## v0.2.1 메타데이터

| 항목 | 값 |
| --- | --- |
| @version | 0.2.1 |
| @match | `https://www.bilibili.com/video/*` |
| @match | `https://www.bilibili.com/*/video/*` |
| @run-at | `document-start` |
| @sandbox | `raw` |
| @grant | `GM_registerMenuCommand` |
| @grant | `GM_setClipboard` |
| @noframes | 적용 |

## 1회 진단 모드

평상시에는 진단용 미디어 후킹·DOM 관찰을 설치하지 않는다.

1. Bilibili 영상 페이지에서 Tampermonkey 메뉴를 연다.
2. **AdGuard Helper: 1회 진단 시작**을 누른다.
3. 페이지가 한 번 새로고침되고 해당 탭에서만 진단이 시작된다.
4. 문제를 재현한다.
5. Tampermonkey 메뉴에서 **AdGuard Helper: 진단 결과 복사·종료**를 누른다.
6. 클립보드의 JSON 보고서를 개발 대화나 이슈에 붙여넣는다.

진단을 중단하려면 **AdGuard Helper: 진단 취소**를 누른다. 진단 플래그는 탭의 `sessionStorage`에만 두며 30분이 지나면 자동 폐기한다.

### 진단에서 기록하는 것

- Bilibili `player.pause()`, 실제 영상 객체 `pause()`, `HTMLMediaElement.prototype.pause()` 호출과 정리된 호출 스택
- `playing`, `pause`, `waiting`, `seeking`, `ended`, `error` 등 미디어 이벤트
- 최근 실제 사용자 입력 종류
- 로그인 UI의 생성·삭제·표시 변화
- 정지 시점의 재생시간, `readyState`, `networkState`, 종료·탐색·오류 상태
- 플레이어가 제공하는 `absolutePlayTime`, `relativePlayTime` 숫자값만 기록하며 `playUrl`은 버린다.

### 기록하지 않는 것

- 영상 주소, BV 번호, 쿼리 문자열
- 쿠키, 로그인 토큰, 인증 정보
- 영상 제목·본문·댓글 내용
- 전체 미디어 URL이나 서명 파라미터

보고서는 외부로 자동 전송하지 않는다.

## Bilibili 대응 원칙

1. 실제 브라우저에서 중단을 재현하고 원인을 먼저 확인한다.
2. 확인된 원인만 최소 범위로 수정한다.
3. 사이트 전체의 `pause()`, 타이머, 네트워크 요청, 인증 상태를 일괄 차단하지 않는다.
4. 수정 후 사용자 수동 정지·종료·탐색·오류·로그인 흐름을 회귀 검증한다.
5. 실제 브라우저에서 5분 이상 정상 재생을 확인하기 전 안정판으로 표시하지 않는다.

## 검증 기준

| 테스트 | 기대 결과 |
| --- | --- |
| 비로그인 일반 영상 + AdGuard | 수정 후 5분 이상 정상 재생 |
| `/video/...` 및 `/<locale>/video/...` | 둘 다 헬퍼 실행 |
| 사용자 수동 정지 | 자동 재개하지 않음 |
| 영상 종료 | 종료 상태 유지 |
| 탐색·배속·음량·전체 화면 | 기존 동작 유지 |
| 버퍼링·오류 | 무한 재시도 없음 |
| 자발적 로그인 | 정상 로그인 흐름 유지 |
| 진단 비활성 상태 | 진단용 `pause()` 후킹 없음 |
| 진단 종료/취소 | 원래 `pause()` 복원, 탭 진단 상태 제거 |
| 보고서 | URL·BV·토큰 미포함, 세 `pause` 호출 경로 구분 |

검증 명령: `node adguard-helper/test.cjs`. 자동·모의 테스트는 실제 브라우저 E2E를 대체하지 않는다.

## 외부 사례와 라이선스

외부 코드 자체는 복제하지 않았다.

- `realzza/bilibili-accelerator` — MIT. 필요할 때 복사 가능한 라이선스지만, 이번에는 **진단 보고서의 최소 수집·민감정보 제외 원칙만 참고**했다.
- `vruses/beefreely` — MIT. Bilibili `document-start` 초기 주입 사례만 참고했다.
- `Bilibili - 未登录自由看` — GPL-3.0. 동작 사례와 주소 대응만 참고하고 코드 재사용은 하지 않는다.
- `chr331/background-video-playback-fix` — 저장소에서 명시 라이선스를 확인하지 못해 코드 재사용 대상에서 제외했다.

Tampermonkey의 `@sandbox`, `GM_registerMenuCommand`, `GM_setClipboard`는 공식 문서 기준으로 사용한다.
