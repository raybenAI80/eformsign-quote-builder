# 견적서 디자인 시안 v2 (B~E)

작성일 2026-10-23. 시안 B~E 는 실제 출력물과 같은 크기 기준(A4 세로, `.paper` 1123×1588px)과 같은 샘플 견적(한빛물산, `analysis/real-preview.png` 와 같은 데이터)으로 그렸다. 시안 A 는 시안이 아니라 실제 앱 캡처(`shot-a.png` = `analysis/real-preview.png`)다.

생성기: `tools/build-mockups-v2.mjs` (`node tools/build-mockups-v2.mjs` 로 B~E 4개 HTML 을 다시 만든다). 캡처 크롭: `tools/crop-paper.py`.

검증 범위: 브라우저 렌더링, 글꼴 로드, 줄바꿈 게이트, 상태 토글 확인까지 했다. 앱의 html2canvas·jsPDF 파이프라인으로 PDF 를 뽑아 텍스트 레이어 정렬을 측정하는 검증은 하지 않았다(구현 판정의 "조건부" 근거).

## 1. 시안별 정체성

| 시안 | 정체성 | 구조 | 색 |
|---|---|---|---|
| A | 현재 앱 (기준, 실제 캡처) | 좌측 22% 파란 사이드바 + 본문 | `#0070B0` 계열, 카테고리별 무지개색, 그라데이션 합계 바 |
| B 엑셀 격자형 | 스프레드시트 느낌의 격자 문서. 모든 정보가 테두리 셀 안에 있다 | 단일 컬럼, 전체가 격자 표(`구분` 열 rowspan) | 회색 헤더(`#CCCCCC`, `#F4F4F4`), 노란 합계(가이드 서브컬러 Yellow `#FED63F`) |
| C 전통 기업 양식 | 공문서·관공서 서식. 이중선 테두리, 검은 막대 헤더, `일금 ○○원정`, 직인 기본 표시 | 단일 컬럼, 수신·공급자 2단 | 흑백 + 회색만. 컬러 없음 |
| D 차분한 비즈니스형 | 여백 중심, 구분선 위주, 면 채움은 합계 한 곳 | 단일 컬럼, 공급사·고객사·담당자 3단 | 네이비 `#0B3C66`(메인 블루 `#0E73C3` 의 어두운 파생, 가이드 팔레트 밖 1색) + 회색 |
| E 가이드 적용 | 현재 구조(좌 사이드바 + 본문)를 유지하고 색·글꼴·장식만 가이드로 맞춤 | 좌 사이드바(Light Blue) + 본문 | `#0E73C3`, `#F2F9FF`, `#F4F4F4`, 흑백, 회색 `#555555`/`#CCCCCC` |

## 2. 글꼴 적용표

글꼴 파일은 `fonts/guide/` 의 woff2 를 `@font-face` 상대경로로 연결했다. 출처는 jsDelivr 이다. Paperlogy 는 `gh/projectnoonnu/2408-3@1.0`, Pretendard 는 `npm/pretendard@1.3.9`(OFL, `fonts/guide/Pretendard-LICENSE`). 나눔스퀘어는 4개 HTML 에서 모두 제거했다(`NanumSquare` 문자열 0건). Bold 700 은 쓰지 않는다. `font-synthesis:none` 으로 가짜 굵게도 막았다.

font-family 는 두 가지뿐이다.

- 제목류: `"Paperlogy", "Pretendard", "Malgun Gothic", sans-serif`
- 본문: `"Pretendard", "Malgun Gothic", sans-serif`

| 용도 | 글꼴·굵기 | 가이드 |
|---|---|---|
| 견적서 제목(h1) | Paperlogy 8 ExtraBold (800) | 준수 |
| 합계 금액 | Paperlogy 800 | 준수 |
| 섹션 제목 | Paperlogy 6 SemiBold (600) | 준수 |
| 본문, 숫자, 표 셀 | Pretendard Regular (400) | 준수 |
| 표 헤더·라벨 셀, 품목명 | Pretendard SemiBold (600) | **가이드 외 사용** |

시안별 위치.

| 시안 | Paperlogy 800 | Paperlogy 600 | Pretendard 600 (가이드 외 사용) |
|---|---|---|---|
| B | 제목, 상단 노란 `총 결제 금액` 값, 요약 `합계` 행 라벨·값, 결제 정보 `총 결제 금액` 행 | 공급사·고객사·영업 담당자·결제 정보·금액 요약·참고사항 제목 셀, `구분` 열 카테고리 | `th` 전체(견적번호·상호 등 라벨, 항목 표 헤더, 요약 라벨), 품목명 |
| C | 제목, `일금 ○○원정`, `합계` 행, 표 하단 `총 결제 금액` 값 | 검은 막대 제목 4개(수신·결제 정보·공급자·영업 담당자), 카테고리 행 | `th` 전체, `합계금액` 라벨 칸, 품목명 |
| D | 제목, `합계` 박스 | 공급사·고객사·영업 담당자·결제 정보·참고사항 제목, 카테고리 행 | 제목 줄 우측 라벨(견적번호·견적일·견적 기한), 항목 표 헤더, 품목명 |
| E | 제목, 사이드바 `총 결제 금액` 값, `합계` 박스 | 사이드바 블록 제목, 참고사항 제목, 카테고리 행 | 견적일·견적 기한 라벨, 항목 표 헤더, 품목명 |

`강조가 꼭 필요한 곳`은 표 헤더(데이터와 구분)와 품목명(비고와 구분) 두 군데로 한정했다. 이름·금액·번호 등 나머지는 크기와 색으로만 위계를 만든다.

글꼴 확인 결과(chrome-devtools, `document.fonts.load` 후 확인, 4개 모두 같은 값).

| 시안 | `check('16px Pretendard')` | `check('800 16px Paperlogy')` | `.paper` scrollHeight | 로드 안 된 img |
|---|---|---|---|---|
| B | true | true | 1588 | 0 / 5 |
| C | true | true | 1588 | 0 / 4 |
| D | true | true | 1588 | 0 / 5 |
| E | true | true | 1588 | 0 / 5 |

scrollHeight 1588 은 `.paper`(높이 1588 고정, `overflow:hidden`)의 clientHeight 와 같은 값이다. 내용이 넘치면 더 크게 나온다. 실제로 B 는 모든 상태를 한꺼번에 켠 조합에서 1593 이 나와(5px 초과) 참고사항 행 높이를 34px 에서 32px 로 줄여 1588 이 됐다.

## 3. 로고 파일표

모두 `assets/` 의 파일을 그대로 쓰고 비율을 유지한 크기 조정만 했다. 색·잘라내기·회전·그림자 없음.

| 시안 | eformsign 로고 | FORCS(포시에스) 로고 | 그 밖의 이미지 |
|---|---|---|---|
| B | `eformsign-logo-original.png` (표시 폭 150px) | `forcs-ci-en-original.png` (126px) | `ai-icon.png`, `badges-logo.png`(372px), `forcs-strengths.png` |
| C | `eformsign-logo-original.png` (132px) | `forcs-korean-logo.png` (108px) | `ai-icon.png`, `badges-logo.png`(280px) |
| D | `eformsign-logo-blue.png` (150px) | `forcs-ci-en-original.png` (110px) | `ai-icon.png`, `badges-logo.png`(270px), `forcs-strengths.png`(560px) |
| E | `eformsign-logo-blue.png` (150px, 사이드바 상단) | `forcs-ci-en-original.png` (사이드바 공급사 블록, 104px 이하) | `ai-icon.png`, `badges-logo.png`(사이드바 폭), `forcs-strengths.png`(본문 전폭) |

출처.

- `eformsign-logo-original.png`, `eformsign-logo-blue.png`, `forcs-ci-en-original.png`: 가이드 팩(`eformsign-design-guide-pack`) `assets/brand/` 의 공식 파일을 복사한 것이다.
- `forcs-korean-logo.png`, `badges-logo.png`, `forcs-strengths.png`, `ai-icon.png`: 앱 `public/` 에서 복사한 것이다. C 의 포시에스 한글 로고는 이 파일이 유일한 자산이다.
- 앱 `public/eformsign-logo.png`(`assets/eformsign-logo.png` 에 사본 있음)는 **청록 `#10B1A4`** 로, 가이드 공식 eformsign 로고(blue `#0E73C3` 계열)와 색이 다르다. 4개 시안 모두 이 파일을 쓰지 않았다. 앱에 시안을 구현할 때는 `public/` 의 eformsign 로고를 가이드 공식 파일로 교체해야 한다.
- `public/badges/csap.png` 는 0바이트라 쓰지 않았다(`badges-logo.png` 한 장에 인증 마크 5종이 들어 있다).

## 4. 마케팅 요소 판단

홍보 이미지·인증 배지·강점 배너는 디자인별 판단이다. 자리표시(빈 박스)는 넣지 않았다.

| 시안 | 홍보 이미지(`promo-full.png`) | 인증 배지 | FORCS 강점 배너 | 이유 |
|---|---|---|---|---|
| B | 뺌 | 넣음(하단 칸) | 넣음(하단 격자 칸 안에 축소) | 격자 표에는 큰 이미지 칸이 없다. 하단 한 행에 배지와 배너를 넣으면 표 틀이 깨지지 않는다. |
| C | 뺌 | 넣음(하단 한 줄) | 뺌 | 공문서 양식에 홍보 면이 섞이면 격식이 떨어진다. 하단은 상호·사업자번호 한 줄로 닫는다. |
| D | 뺌 | 넣음(푸터) | 넣음(푸터) | 푸터가 이미 있어 배지·배너를 한 줄에 둘 자리가 있다. |
| E | 뺌 | 넣음(사이드바) | 넣음(본문 하단 전폭) | 현재 구조를 유지하는 시안이라 배지·배너는 그대로 둔다. 홍보 이미지는 사이드바에서 가장 큰 면을 차지하고, 곡선 그라데이션과 9px 안내문이 인쇄에서 읽히지 않는다. 가이드에 금지 근거는 없으므로(모호) 마케팅 협의 후 `brandingMode === 'ai'` 일 때만 보이게 되돌릴 수 있다. |

## 5. 체크리스트 충족표

기준: `docs/app-feature-map.md` 17-1~17-3. "예" 는 시안에 그 요소가 있다는 뜻이다. 상태가 있는 항목은 시안 HTML 의 URL 쿼리로 켜서 확인했다.

토글: `?seal=stamped|omitted|hidden` `?rounding=1` `?branding=public` `?discount=0` `?sector=subsidy` `?ent=0` `?items=0` `?rich=1`. 조합할 수 있다.

| 항목 | B | C | D | E | 비고 |
|---|---|---|---|---|---|
| 제목 AI 아이콘(`brandingMode=ai`) | 예 | 예 | 예 | 예 | 기본 상태 |
| 제목 `공공용` 접두(`public`) | 예 | 예 | 예 | 예 | `?branding=public`, 아이콘은 빠진다 |
| 견적번호, 견적일(요일), 견적 기한 + `(견적일로부터 N개월)` | 예 | 예 | 예 | 예 | |
| 고객사명·담당자·이메일·연락처 4필드 | 예 | 예 | 예 | 예 | 값이 없을 때 줄을 생략하는 로직은 구현 시 처리 |
| 영업 담당자 이름·직책·이메일·휴대전화·직통 | 예 | 예 | 예 | 예 | 폴백 값(`sales@forcs.com`, `02-6188-8200`)은 구현 시 처리 |
| 공급사 상호·대표이사·사업자번호·주소·이메일·전화 | 예 | 예 | 예 | 예 | |
| 직인 3모드(stamped / omitted / hidden) | 예 | 예 | 예 | 예 | `?seal=`. 기본값: B·D·E omitted(앱 기본), C stamped(양식 성격) |
| 할인율 열·`→ 할인단가`·`(정가)` 숨김(`showDiscount=false`) | 예 | 예 | 예 | 예 | `?discount=0`. 열과 카테고리 행 colspan 이 함께 줄어든다 |
| 지원사업용 구조(`sector=subsidy`) | 예 | 예 | 예 | 예 | `?sector=subsidy`. 할인 열 숨김, 금액은 정가, 요약은 정가 합계·부가세 268,000·지원 금액 -1,876,000 |
| `지원 금액 (N%)` 줄 | 예 | 예 | 예 | 예 | 지원 상태에서만 보임 |
| 단수 절사 줄 | 예 | 예 | 예 | 예 | `?rounding=1` |
| 부가세(10%) 줄 | 예 | 예 | 예 | 예 | |
| 참고사항 번호 목록 | 예 | 예 | 예 | 예 | |
| 결제 정보(은행·계좌·예금주·대금지불조건), Enterprise 조건 | 예 | 예 | 예 | 예 | `?ent=0` 이면 결제 정보 블록이 빠지고 `총 결제 금액`은 남는다 |
| 사업자등록증·통장사본 링크(`a.pdf-target-link`) | 예 | 예 | 예 | 예 | 클래스 유지 |
| 총 결제 금액 | 예 | 예 | 예 | 예 | |
| 카테고리 묶음(`categoryLabels`) | 예 | 예 | 예 | 예 | B 는 `구분` 열(rowspan), C·D·E 는 그룹 행 |
| 품목 필드(품목명 굵게, 수량, 단가, 할인율, `→ 할인단가`, `(정가 …)` + 금액) | 예 | 예 | 예 | 예 | |
| 서식 있는 2줄 비고(HTML) | 예 | 예 | 예 | 예 | `?rich=1`(첫 품목 비고에 색 span + 줄바꿈). 행 높이가 늘어나도 1588 이내 |
| 품목 없음 문구(`항목이 없습니다.`) | 예 | 예 | 예 | 예 | `?items=0` |
| eformsign 로고 | 예 | 예 | 예 | 예 | 3절 |
| FORCS 로고 | 예 | 예 | 예 | 예 | 3절 |
| 인증 배지 | 예 | 예 | 예 | 예 | |
| FORCS 강점 배너 | 예 | 아니오 | 예 | 예 | 4절(판단) |
| 홍보 이미지 | 아니오 | 아니오 | 아니오 | 아니오 | 4절(판단) |

시안에서 확인한 조합: `?sector=subsidy&rounding=1&branding=public&ent=0&seal=...` 를 B·C·D·E 모두에서 켰고 요약 행과 합계(1,000,000원)·일금 표기(`일금 백만원정`)·제목·결제 블록 숨김을 DOM 으로 확인했다. `?items=0&discount=0` 는 B·E, `?rich=1` 은 D·E 에서 확인했다. 나머지 단독 조합은 같은 스크립트 경로라서 별도로 열지 않았다.

시안으로 해결하지 못하는 것(구현 단계 과제): 품목 20건 이상일 때의 축소율, 고객사명 비었을 때 `고객사명` 폴백 표시, 병합 PDF 에서 견적마다 다른 디자인.

PDF 제약 점검(4개 HTML 전수 grep): `letter-spacing` 0건, `writing-mode` 0건, `@media` 0건, 소스에 공백을 넣어 만든 자간(`견 적 서` 등) 0건. 이전 시안의 넓은 자간 제목과 세로쓰기 `공급자` 라벨은 제거했다. 제목 `letter-spacing:-.02em` 도 텍스트 레이어 폭 어긋남을 피하려고 뺐다.

## 6. 구현 판정

기준 폭이 1123px 로 현재 앱의 297mm(약 1122px)와 같아졌다. 이전 검토(`analysis/feasibility.md` 1.6)가 필수로 꼽았던 폭 3곳(`App.tsx:391`, `App.tsx:431`, `MainLayout.tsx:34`) 수정은 이 시안들에서는 필요 없다. 대신 시안은 높이를 1588px(A4 세로 비율)에 맞췄으므로 앱의 `.paper` `min-h-[297mm]` 와 PDF 축소율(약 0.69배)이 이 가정과 맞는지 구현 때 확인해야 한다.

| 시안 | 판정 | 이유 |
|---|---|---|
| B 엑셀 격자형 | 조건부 | 래스터는 막히는 곳이 없어 보인다(격자·rowspan 은 일반 HTML 표). 조건은 두 가지다. ① 할인 열을 숨기는 상태가 `<col>` 숨김에 의존한다. 이 앱의 html2canvas 1.4.1 에서 `col` 숨김과 rowspan 이 그려지는지 실캡처로 확인하지 않았다. ② 격자 표라 변형(지원·할인 숨김·절사)마다 colspan 관리가 따른다. 제목 자간은 없앴으므로 텍스트 레이어 문제는 해소됐다. |
| C 전통 기업 양식 | 조건부(난도 가장 높음) | ① 한글 금액(`일금 ○○원정`) 변환 함수가 저장소에 없다. 신규 유틸과 테스트가 필요하다. ② 직인 기본값이 앱(omitted)과 다르다. 앱 정책 결정이 필요하다. ③ 이중선 테두리(`border:double`)와 `rotate(-5deg)` 직인을 이 앱의 PDF 캡처에서 확인하지 않았다. 회전한 직인 안의 텍스트는 텍스트 레이어 좌표가 어긋날 수 있다. ④ 이전 시안에 있던 업태·종목은 앱에 필드가 없어 이번 시안에서 뺐다. |
| D 차분한 비즈니스형 | 구현 가능 | 현재 표 구조(카테고리 헤더 행, tbody)와 가장 가깝다. 특수 CSS 가 없다. 네이비 `#0B3C66` 이 가이드 팔레트 밖 1색이라 채택하려면 마케팅 협의가 필요하다. |
| E 가이드 적용 | 구현 가능 | 현재 구조를 유지해 `PreviewPanel` 의 분기 로직을 그대로 쓸 수 있다. 색·글꼴·장식 교체가 주 작업이다. 위험이 가장 낮다. 홍보 이미지는 마케팅 협의 대상이다. |

공통 선행 작업: 글꼴 전환(7절), 시안 구조를 디스패처로 분리하는 작업(`analysis/feasibility.md` 5절 대안 1), 마케팅 요소 최종 결정(4절). 위 판정은 렌더링·토글 확인에 근거하며 앱에서 PDF 를 뽑아 본 결과가 아니다.

## 7. 글꼴 전환 시 앱 변경 범위

현재 앱은 나눔스퀘어다. 가이드 글꼴(Paperlogy 제목, Pretendard 본문)로 바꾸려면 다음을 같이 바꿔야 한다.

| 위치 | 현재 | 변경 |
|---|---|---|
| `src/index.css:1` | `@import` 나눔스퀘어 CDN | 제거하고 `@font-face` 로 Paperlogy 600/800, Pretendard 400/600 등록. `public/fonts/` 자체 호스팅을 권한다(CDN 의존 감소) |
| `src/index.css:31`, `:39` | `--font-sans`, body 가 `NanumSquare, 'Noto Sans KR'` | Pretendard 기준으로 교체. 제목용 변수(Paperlogy)를 새로 둔다 |
| `tailwind.config.js:10` | `fontFamily.sans` 가 `NanumSquare, 'Noto Sans KR'` | Pretendard 로 교체, 제목용 `heading` 패밀리 추가 |
| `index.html:8-10` | Noto Sans KR Google Fonts 링크 | Pretendard 를 쓰면 불필요. 폴백으로 둘지 정한다 |
| `src/utils/fontLoader.ts:9-12` | PDF 텍스트 레이어용 나눔스퀘어 TTF 2개(R, B)를 내보낼 때 내려받아 jsPDF 에 등록 | 화면 글꼴과 같은 계열의 TTF 로 교체. jsPDF 는 woff2 를 못 읽으므로 Pretendard·Paperlogy TTF 파일이 따로 필요하다. 가중치 600 이상은 bold 로 처리된다 |

**화면 글꼴과 PDF 레이어 글꼴이 다르면 정렬이 어긋난다.** PDF 텍스트 레이어는 `textExtractor.ts` 가 DOM 에서 줄 단위로 읽은 좌표에 `pdf.text(text, x, y)` 를 한 번 호출해 그린다. 글자 폭을 보정하지 않으므로 레이어 글꼴의 폭이 화면 글꼴과 다르면 선택·검색 영역이 글자보다 짧거나 길게 잡힌다. 레이어는 투명이라 눈에 보이지 않지만, 앱이 내세우는 검색·복사 기능이 어긋난다. 래스터 이미지는 화면 글꼴 그대로 찍히므로 이 문제와 무관하다.

추가로 필요한 것.

- 캡처 전 `await document.fonts.load('600 14px Pretendard')`, `'800 14px Paperlogy'` 등으로 새 가중치를 미리 불러오는 대기. 지금은 대기가 없어서 새 가중치를 쓰면 첫 내보내기에서 대체 글꼴로 찍힐 수 있다(`analysis/feasibility.md` 2.2).
- 파일 크기. 이번 시안에 쓴 woff2 는 Pretendard Regular 약 766KB, SemiBold 약 786KB, Paperlogy 600·800 각 약 160KB 다. 자체 호스팅할 때는 서브셋을 검토한다.
- Paperlogy 라이선스는 가이드의 다운로드 링크(`freesentation.blog/paperlogyfont`)에서 확인한다. Pretendard 는 OFL 이다.
- 글꼴이 바뀌면 줄바꿈 위치가 바뀐다. 구현 후 `korean-linebreak` 게이트를 1123px 폭에서 다시 돌린다.

## 8. 게이트 결과

`node C:/Users/FORCS/.agent-harness/tools/korean-linebreak/cli.mjs --file <html> --widths 1123`

| 파일 | FAIL | WARN |
|---|---|---|
| `mock-b-excel.html` | 0 | 0 |
| `mock-c-traditional.html` | 0 | 0 |
| `mock-d-business.html` | 0 | 0 |
| `mock-e-guide.html` | 0 | 0 (처음 고아 어절 1건: 주소 줄의 `(포시에스빌딩)`. 도로명과 건물명을 `.nb` 로 묶어 해소) |

## 9. 파일

- 시안: `mock-b-excel.html`, `mock-c-traditional.html`, `mock-d-business.html`, `mock-e-guide.html`
- 캡처: `shot-a.png`(실제 앱), `shot-b.png`~`shot-e.png`(각 1123×1588)
- 공유 페이지: `share.html`
- 글꼴: `fonts/guide/`(사용: Paperlogy 6SemiBold·8ExtraBold, Pretendard Regular·SemiBold. 나머지 파일은 미사용)
- 이전 자료(구버전 크기·글꼴 기준이라 참고용): `mock-a-current.html`, `index.html`, `guide-compliance-e.md`, `analysis/feasibility.md`
