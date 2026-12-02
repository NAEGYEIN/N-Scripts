# YouTube Tweaks

현재 기준본: **v1.0.1**

YouTube용 Tampermonkey userscript.

## 주요 기능

- Shorts 주소와 내부 이동을 일반 Watch 플레이어로 전환
- `Shift + <` / `Shift + >`로 재생속도를 0.1배 단위로 조절
- 플레이어에 포커스가 있을 때 `R`로 영상을 시계방향 90° 회전 / 원복
- 회전 상태에서 일반·영화관·전체화면 크기에 맞춰 영상 크기 자동 보정
- AV1 재생 가능 여부를 차단해 다른 코덱 사용 유도

## 사용법

### 영상 회전

1. 평소 YouTube에서 방향키로 음량을 조절할 때처럼 **영상을 한 번 클릭**한다.
2. `R`을 누르면 영상이 **시계방향 90° 회전**한다.
3. `R`을 다시 누르면 **원래 방향**으로 돌아온다.

검색창·댓글 입력창 등으로 포커스를 옮기면 `R` 회전은 작동하지 않는다.
일반·영화관·전체화면 전환이나 브라우저 창 크기 변경 중에도 회전 상태는 유지된다.
다른 영상으로 이동하면 회전 상태는 자동으로 초기화된다.

### 재생속도

- `Shift + <`: 0.1배 느리게
- `Shift + >`: 0.1배 빠르게
- 범위: 0.25× ~ 2.0×

### Shorts / AV1

별도 조작 없이 자동 적용된다.

## 설치

[설치 (.user.js)](https://raw.githubusercontent.com/NAEGYEIN/N-Scripts/main/Youtube-tweaks/youtube-tweaks.user.js)

## 자동 업데이트

- `@updateURL https://raw.githubusercontent.com/NAEGYEIN/N-Scripts/main/Youtube-tweaks/youtube-tweaks.meta.js`
- `@downloadURL https://raw.githubusercontent.com/NAEGYEIN/N-Scripts/main/Youtube-tweaks/youtube-tweaks.user.js`

## 대상

- `https://www.youtube.com/*`

기존 userscript의 `@name`과 `@namespace`는 설치 정체성 유지를 위해 그대로 사용한다.
