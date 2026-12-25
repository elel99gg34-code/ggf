# 맞수

브라우저에서 바로 하는 1인칭 총게임. 탈을 쓴 봇들과 붙어서 먼저 다섯 판을 따내면 이긴다.

- **도장깨기**: 라이벌 여덟 명을 한 명씩 1대1로 잡는다. 이기면 그 라이벌의 탈을 쓸 수 있다.
- **팀전**: 1대1부터 3대3까지. 장소와 봇 실력을 고른다.
- **연습장**: 허수아비 셋을 세워 놓고 무기를 바꿔 가며 쏜다.

장소는 인쇄골목(새벽 을지로), 수정탕(폐업한 목욕탕), 7부두(해 질 녘 컨테이너 부두) 세 곳. 무기는 주무기 5, 보조무기 3, 근접무기 3, 도구 5종이고 칸마다 하나씩 들고 나간다.

## 실행

빌드 과정이 없다. 정적 서버만 있으면 된다.

```bash
node tools/dev/serve.mjs 8080
```

브라우저에서 `http://localhost:8080` 을 연다. WebGL2가 필요하다.

## 조작

| 동작 | 키 |
| --- | --- |
| 이동 | W A S D |
| 사격 / 정조준 | 왼쪽 버튼 / 오른쪽 버튼 |
| 점프, 기어오르기 | Space |
| 숙이기, 슬라이딩 | Shift 또는 C (달리는 중이면 미끄러진다) |
| 장전 | R |
| 무기 바꾸기 | 1 2 3 4, 휠, Q(직전 무기), F(근접), G(도구) |
| 멈춤 | Esc 또는 P |

터치 화면과 게임패드도 된다.

## 구조

```
index.html, css/        화면 뼈대와 스타일
js/main.js              시작, 화면 전환, 프레임 루프, 자동 화질
js/core/                수학, 입력, 소리 합성, 저장
js/gfx/                 렌더러, 재질, 후처리, 간판
js/world/               맵 정의와 로더, 충돌
js/game/                이동, 무기, 봇, 길찾기, 이펙트, 라운드, 리플레이
js/ui/                  메뉴와 HUD
assets/                 모델, 텍스처, 라이트맵, 글꼴, 메뉴 그림
tools/                  위 에셋을 만든 스크립트와 개발용 페이지
```

맵을 고치면(`js/world/maps/*.js`) 라이트맵을 다시 구워야 한다. `sharp` 가 필요하다.

```bash
g++ -O3 -march=native -fopenmp tools/bake/bake.cpp -o bake
```

```bash
BAKE=./bake SHARP=./node_modules node tools/bake/bake.mjs golmok --spp 225 --dens 12
```

봇끼리 붙여서 균형을 보려면 (Playwright 필요):

```bash
node tools/dev/sim.mjs "b=seonbi&a=.5&n=4"
```

메뉴의 장소 그림은 라이트맵을 구운 다음 `tools/dev/cards.mjs` 로 다시 뽑는다.

한글 문구를 바꾸면 `tools/fonts/build_fonts.py` 로 글꼴 부분집합을 다시 만든다. 빠진 글자는 시스템 글꼴로 나온다.

`.glb`, `.bin` 파일을 안 받아 주는 곳에 올릴 때는 그 파일들을 JSON으로 바꾼 사본을 만들어 올린다.

```bash
node tools/pack.mjs dist
```

출처와 라이선스는 [CREDITS.md](CREDITS.md) 에 있다.
