# Project 9+1

달에 내린 우주비행사가 되어 우주 쓰레기를 줍고, 번 별사탕으로 망원경을 키워 지구와 행성을 하나씩 관측하는 힐링 멀티플레이 웹 게임입니다.
아홉 번의 관측을 모두 마치면, 마지막 +1이 기다리고 있습니다.

- 플레이: https://project-9-1.playmoon.workers.dev
- 예비 주소: https://dlswo0120.github.io/project-9-1/
- PC와 휴대폰 브라우저에서 설치 없이 무료로 즐길 수 있습니다. 엔딩까지 약 5시간이 걸립니다.

## 무엇을 하나요
- **줍고 팔기:** 달 표면의 우주 쓰레기를 주워 방앗간에 팔고, 가방과 도구(청소기, 낚싯대, 곡괭이)를 늘려 갑니다.
- **관측:** 망원경을 열면 먼저 하늘을 확대해 별자리와 행성을 둘러보고, 목록에서 행성을 골라 관측 미션을 풉니다. 행성 위치는 실제 시간에 맞춰 계산합니다.
- **네 마을:** 시작 마을, 광산과 카지노가 있는 마을, 숨은 것이 많은 마을, 마지막 실마리가 있는 마을이 있습니다.
- **함께 하기:** 같은 달에 있는 다른 사람과 수신호와 채팅으로 이야기할 수 있습니다.
- **숨은 것:** 동물 모습, 추락한 우주선, 공중 회전 점수 등 찾아볼 거리가 있습니다.

## 조작
| PC | 동작 |
|---|---|
| W A S D / Shift / Space | 걷기 / 달리기 / 점프 |
| E / Q | 줍기·이용 / 도구 바꾸기 |
| T / M / I | 망원경 / 지도 / 가방 |
| C / Z / V | 앉기 / 눕기 / 바라보기 |
| 1~5 / Enter | 수신호 / 채팅 |
| 드래그 / 휠 | 시점 / 거리 |

휴대폰은 화면의 조이스틱과 버튼으로 같은 동작을 합니다. 처음 접속하면 튜토리얼이 순서대로 안내하고, 메뉴의 설명서에서 기능별 설명을 볼 수 있습니다.

## 기술
- 화면: three.js
- 천문 계산: astronomy-engine
- 실시간 접속과 저장: Supabase (서울 리전, 익명 로그인)
- 배포: Cloudflare Workers, GitHub Pages
- 배경음악과 효과음은 브라우저에서 실시간으로 만듭니다 (Web Audio)

돈과 진행 상황(판매, 구매, 관측 보상, 엔딩 조건)은 서버 함수가 판정해서 브라우저에서 바꿀 수 없습니다.

## 직접 빌드하기
```
npm install
npx esbuild src/main.js --bundle --format=esm --minify --target=es2020 --outfile=app.js
```
- 버전은 `src/config.js`의 VERSION과 `index.html`의 `app.js?v=` 두 곳에 있습니다.
- 서버 함수와 가격표는 `supabase/` 폴더의 SQL 파일입니다. 단계 번호 순서로 적용합니다. 수수께끼 정답이 들어 있는 파일은 저장소에 올리지 않습니다.

## 기록
- 버전별 변경과 고친 문제: [CHANGELOG.md](CHANGELOG.md)
- 버그와 의견: [Issues](https://github.com/dlswo0120/project-9-1/issues)
- [이용약관](terms.html) · [개인정보 처리방침](privacy.html)

## 크레딧
- 만든 사람: 전인재 · [github.com/dlswo0120](https://github.com/dlswo0120) · 인스타그램 [@inzzai.dev](https://www.instagram.com/inzzai.dev)
- 지구·태양·행성·토성 고리·은하수 사진: [Solar System Scope](https://www.solarsystemscope.com/textures/) — CC BY 4.0 (NASA 자료 기반)
- 제목 글꼴 Orbitron: The Orbitron Project Authors — SIL Open Font License 1.1 (`assets/fonts/Orbitron-OFL.txt`)
- 라이브러리: three.js (MIT), astronomy-engine (MIT), supabase-js (MIT)
