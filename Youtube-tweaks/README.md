# YouTube Tweaks

현재 기준본: **v1.2.5**

YouTube용 Tampermonkey userscript.

## 주요 기능

- Shorts 주소와 내부 이동을 일반 Watch 플레이어로 전환
- `Shift + <` / `Shift + >`로 재생속도를 0.1배 단위로 조절
- 플레이어에 포커스가 있을 때 `R`로 Rotate Mode ON/OFF
- 좋아요/싫어요 영역 왼쪽에 `R · ON/OFF` 표시 스위치 제공 (올리브색 ON / 회색 OFF)
- Rotate 스위치는 옆 YouTube 액션 버튼의 실제 크기를 읽어 같은 크기로 맞추고 ON 표시 대비를 강화
- 회전 상태에서는 원본 영상 비율을 세운 방향으로 계산해 현재 창의 가용 영역에 자동 맞춤
- Rotate Mode에서는 현재 브라우저의 실제 가용 영역을 플레이어 무대로 사용하고 회전 영상을 비율 유지로 contain
- 영상과 YouTube 컨트롤을 하단 기준으로 맞춰 재생바/인터페이스가 화면 아래쪽에 오도록 배치
- 적용 후 실제 플레이어 하단 오차가 남는 동안 최대 6프레임까지 재확인·보정
- AV1 재생 가능 여부를 차단해 다른 코덱 사용 유도

## 사용법

### 영상 회전

1. 평소 YouTube에서 방향키로 음량을 조절할 때처럼 **영상을 한 번 클릭**한다.
2. `R`을 누르면 **Rotate Mode ON**: 영상이 시계방향 90° 회전하고 현재 창에 맞춰진다.
3. `R`을 다시 누르면 **Rotate Mode OFF**: 원래 방향으로 돌아온다.
4. 좋아요/싫어요 영역 왼쪽의 `R · ON/OFF` 스위치를 클릭해도 같은 기능을 사용할 수 있다.

검색창·댓글 입력창 등으로 포커스를 옮기면 `R` 회전은 작동하지 않는다.
회전 상태에서는 일반·영화관 모드의 플레이어 영역도 세로 방향에 맞춰 창맞춤되며, 전체화면에서는 화면 안에서 가장 크게 맞춰진다.
16:9 영상은 결과적으로 9:16이 되지만, 다른 비율 영상도 원본 비율을 기준으로 같은 방식으로 맞춰진다.
일반·영화관·전체화면 전환이나 브라우저 창 크기 변경 중에도 회전 상태는 유지된다.
같은 탭에서 다른 영상으로 이동해도 Rotate Mode ON/OFF 상태는 유지되고 새 영상 비율로 다시 맞춰진다.
같은 탭에서는 새로고침·페이지 전체 이동 후에도 Rotate Mode 상태가 유지되며, 탭을 닫으면 초기화된다.

### 재생속도

- `Shift + <`: 0.1배 느리게
- `Shift + >`: 0.1배 빠르게
- 범위: 0.25× ~ 2.0×

### Shorts / AV1

별도 조작 없이 자동 적용된다.

## 설치

[설치 (.user.js)](https://github.com/NAEGYEIN/N-Scripts/raw/refs/heads/main/Youtube-tweaks/youtube-tweaks.user.js)

## 자동 업데이트

- `@updateURL https://github.com/NAEGYEIN/N-Scripts/raw/refs/heads/main/Youtube-tweaks/youtube-tweaks.meta.js`
- `@downloadURL https://github.com/NAEGYEIN/N-Scripts/raw/refs/heads/main/Youtube-tweaks/youtube-tweaks.user.js`

## 대상

- `https://www.youtube.com/*`

표시 이름은 `YouTube Tweaks`를 사용하며, 기존 설치 식별 연속성을 위해 `@namespace`는 유지한다.

## 알려진 실사용 버그

- v1.2.5에서 수정 반영, 실제 YouTube 확인 전(미확인): Rotate Mode ON 상태로 다른 채널·검색 화면 등을 거쳐 같은 탭에서 다른 영상을 열면 회전이 원복되는 문제.
- v1.2.5에서 수정 반영, 실제 YouTube 확인 전(미확인): 회전된 영상을 `R`로 다시 원복할 때 플레이어 레이아웃이 비정상적으로 크게 남거나 영상이 화면 하단 일부만 보이는 문제.
- v1.2.5에서 수정 반영, 실제 YouTube 확인 전(미확인): Rotate Mode ON 상태로 영상을 연속 재생하면 세로 방향 창맞춤이 점차 어긋나는 문제.

## 알려진 UI 문제

- v1.2.4의 Rotate 버튼은 기능과 ON 시인성은 정상이나, 인접 YouTube 액션 버튼과 구조·정렬이 맞지 않는다.
- 다음 버전에서 pill형 `R · ON/OFF`를 단순 원형 `R` 버튼으로 교체하고 관련 데드 코드를 정리할 예정이다.
