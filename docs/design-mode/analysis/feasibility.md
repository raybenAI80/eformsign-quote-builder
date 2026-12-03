# 디자인 모드 구현 가능성 검토

작성일 2026-10-23. 검토 방식은 소스 정독, 볼트 팩 통독, 커밋 diff 확인, 시안 B·C·D 3종을 이 앱과 같은 html2canvas 1.4.1 로 실제 캡처한 실험이다. 코드는 수정하지 않았다. 앱 전체를 띄워 PDF 를 뽑아 보는 검증은 하지 않았다(아래 "검증하지 않은 것" 참조).

## 0. 요약

판정은 세 시안 모두 "구현 가능 또는 조건부 가능"이다. 래스터(이미지) 쪽은 막히는 곳이 없다. html2canvas 로 세 시안을 캡처했을 때 격자 테두리, 자간, 세로쓰기 라벨, CSS 변수가 모두 정상으로 그려졌다.

막히는 곳은 시안 자체가 아니라 앱 쪽 하드코딩 세 군데와 시안에 없는 요소다.

1. 출력 폭이 297mm 로 고정돼 있다. 시안은 794px(A4 세로)이다. 고정 위치가 3곳이다(`App.tsx:391`, `App.tsx:431`, `MainLayout.tsx:34`). 안 고치면 PDF 오른쪽에 흰 여백이 생긴다.
2. 시안에 없는 요소가 많다. 홍보 이미지, 인증 배지, 강점 배너, 사업자등록증·통장사본 링크, 고객사 이메일·연락처, 영업 담당자 휴대전화·직통 번호가 없다. 공공용 제목, 지원사업 요약, 할인 숨김, 단수 절사, 직인 3종 분기도 없다.
3. 시안 C 에는 앱에 없는 데이터가 있다. 업태·종목(시안 파일 첫 줄에 "임의값"이라고 적혀 있다)과 한글 금액("일금 오백구십사만원정")이다. 한글 금액 변환 함수가 저장소에 없다.

PDF 는 한 쪽짜리 이미지 위에 투명 텍스트를 얹는 구조이고, 페이지 분할이 없다. 품목이 많으면 쪽이 늘지 않고 전체가 축소된다. 이 구조는 테마와 무관하며, 디자인 모드가 새로 만드는 위험이 아니다.

## 1. PDF 파이프라인

### 1.1 경로 전체

| 경로 | 진입 | 캡처 대상 | 결과 |
|---|---|---|---|
| 단일 PDF | Header PDF 버튼 `Header.tsx:190` → `App.tsx:189-195` → `exportToPdf('pdf-preview-panel')` `exportPdf.ts:250` | 화면 밖(left:-9999px) 숨김 패널 `#pdf-preview-panel` `App.tsx:379-403`. 폭 297mm 고정 | A4 세로 1쪽 |
| 병합 PDF | 저장 견적 패널 → `App.tsx:225-243` → `exportMergedPdf` `exportPdf.ts:559` | 숨김 패널 `#pdf-merge-panel` `App.tsx:418-440`. 견적마다 데이터를 교체하고 rAF 2회+150ms 대기 `exportPdf.ts:601-603` | 견적 1건 = 1쪽 |
| 이미지(PNG) | `handleExportImage` `App.tsx:184-187` → `exportToImage('preview-panel')` `exportPdf.ts:225` | 화면에 보이는 미리보기(CSS scale 적용 상태) | PNG |
| react-pdf | `utils/downloadPdf.ts` + `components/QuotePDFDocument.tsx`(481줄) | 별도 렌더러 | 호출처가 없다. 죽은 코드 |

Header 에서 실제로 눌리는 내보내기 버튼은 PDF 하나뿐이다. `onExportCSV`, `onExportImage` 는 props 로 받기만 하고 JSX 에서 쓰지 않는다(`Header.tsx:6-8,19-21` 선언, `:190` 만 사용). `utils/exportUtils.ts`(CSV·JSON)도 import 하는 곳이 없다.

### 1.2 캡처 라이브러리와 옵션

- 라이브러리는 html2canvas 1.4.1(`node_modules/html2canvas/package.json` 확인)과 jsPDF 3.x 다.
- 옵션은 `scale:2, useCORS:true, backgroundColor:'#fff', windowWidth:element.scrollWidth, windowHeight:element.scrollHeight, x/y/scrollX/scrollY:0` 이다(`exportPdf.ts:350-361`, 병합은 `:507-518`).
- 캡처 전에 조상의 `transform: scale(...)` 을 `scale(1)` 로 풀고 `offsetWidth/Height` 를 읽는다(`:288-307`).
- 이미지는 JPEG 0.95 로 A4 위에 넣는다(`:380`, `:413`).
- 폰트 대기는 없다. `document.fonts.ready`, `FontFace.load` 호출이 `src/` 전체에 0건이다.

### 1.3 텍스트 레이어와 링크 오버레이의 좌표

- 텍스트는 `textExtractor.ts` 가 DOM 의 텍스트 노드마다 `Range.getClientRects()` 를 읽어 얻는다. 여러 줄이면 글자 단위로 줄을 나눈다(`textExtractor.ts:113-169,174-253`).
- 좌표는 `(rect - 컨테이너 rect) × pxToMm` 이고 `pxToMm = imgWidth / element.offsetWidth` 다(`exportPdf.ts:326`, `:491`).
- 글자 크기는 부모의 computed font-size 를 pt 로 환산한다(`textExtractor.ts:52-56`). 굵기는 computed weight ≥600 이면 bold 다(`:73-77`).
- baseline 은 폰트 지표 추정이 아니라 html2canvas 와 같은 방식의 탐침으로 잰다(`html2canvasMetrics.ts`, `textExtractor.ts:65-68`). 이 값은 line-height 와 무관하다(글리프 박스 상단 기준). 그래서 시안의 line-height 가 1.45~1.8 로 달라도 정렬은 깨지지 않는다.
- Tailwind preflight 의 `img{display:block}` 이 html2canvas baseline 탐침을 오염시키는 문제는 캡처 구간에만 스타일 하나를 넣어 막는다(`html2canvasMetrics.ts:65-66`). 선택자가 `body > div:not([id]):not([class]) > img[width="1"][height="1"]` 이므로 앱 테마와 무관하다.
- 텍스트 레이어는 흰색, 불투명도 0.01 이다(`exportPdf.ts:120-121`). 줄 단위 문자열을 `pdf.text(text, x, y)` 한 번으로 그린다(`:143`). 자간·단어 간격은 반영하지 않는다.
- 링크 오버레이는 `a.pdf-target-link` 선택자(`:183`)와 `getBoundingClientRect` 상대 비율로 만든다(`:176-203`). 이 클래스와 `href` 가 테마에 있어야 한다.

### 1.4 페이지 분할

없다. `computePageImageLayout`(`:51-77`)이 요소 전체를 A4 세로 한 쪽(여백 2mm)에 비율 유지로 맞춘다. 요소가 세로로 길면 높이 기준으로 축소하고 가운데로 둔다.

- 현재 디자인은 폭 297mm(1122px), 높이 최소 297mm 다(`PreviewPanel.tsx:80` 의 `min-h-[297mm]`, `index.css:46-48`). 높이가 약 1596px 을 넘기 전에는 축척이 0.1836 mm/px 로 일정하다. 14px 글자는 PDF 에서 약 7.3pt 다.
- 시안(폭 794px)은 높이 1129px 까지 폭 기준(0.259 mm/px)이다. 12px 글자가 약 8.8pt 라서 지금보다 크게 찍힌다. 높이가 1129px 를 넘으면 `293mm / 높이` 로 줄어든다.

### 1.5 디자인 모드가 이 경로에 미치는 영향

테마를 CSS 로 바꿔도 텍스트 레이어 정렬이 깨지는 요소는 확인되지 않았다. 아래는 영향이 있는 항목과 없는 항목이다.

| 요소 | 판정 | 근거 |
|---|---|---|
| line-height 변경 | 영향 없음 | baseline 이 글리프 박스 기준(`textExtractor.ts:23-34`) |
| 표 테두리(border-collapse, 2px 선) | 래스터만 영향. 정렬 무관 | 시안 B 캡처에서 정상 확인 |
| 표 셀 안 가운데·우측 정렬 | 영향 없음 | 텍스트 rect 의 실제 left 를 씀(`textExtractor.ts:150-162,241`) |
| `white-space:pre-line` 비고 | 영향 없음 | 글자 단위 줄 분할이 처리(`:113-169`) |
| 자간(`letter-spacing`) | 래스터는 정상. 텍스트 레이어 폭이 어긋남 | 아래 2.3 |
| `writing-mode:vertical-rl`(시안 C "공급자") | 래스터 정상. 텍스트 레이어가 가로로 퍼짐 | 아래 2.3 |
| 폭 794px 로 변경 | 정상(레이아웃 코드가 폭 일반형). 단 wrapper 폭 수정 필요 | 1.6 |
| Tailwind 반응형 접두사(`md:` 등) | 현재 PreviewPanel 에 0건. 테마에 쓰면 안 된다 | 볼트 claim `page-count-is-a-function-of-capture-width`. html2canvas 는 캡처 폭으로 재레이아웃하므로 미디어쿼리가 캡처 폭에서 평가된다 |
| 새 클래스·DOM 구조 의존 | `a.pdf-target-link` 와 id(`pdf-preview-panel`, `pdf-merge-panel`, `preview-panel`)만 의존 | `exportPdf.ts:183`, `App.tsx:380,391,431` |

볼트 팩이 경고하는 html2canvas 미지원 CSS 는 시안 3종에 쓰이지 않았다(outline, filter, mix-blend-mode 없음). 테마 CSS 에 넣지 않는 것을 규칙으로 삼으면 된다.

### 1.6 폭이 고정된 곳 3군데 (필수 수정)

| 위치 | 내용 | 영향 |
|---|---|---|
| `App.tsx:391` | `#pdf-preview-panel` 의 `width:'297mm'` | 캡처 대상이 wrapper 다. 794px 테마가 안에 들어가면 오른쪽 328px 이 흰 여백으로 캡처되고 `offsetWidth` 도 1122 로 읽혀 PDF 축척이 줄어든다 |
| `App.tsx:431` | `#pdf-merge-panel` 의 `width:'297mm'` | 같은 문제. 견적마다 테마가 다를 수 있으므로 `mergeRenderData.meta.designMode` 로 폭을 정해야 한다 |
| `MainLayout.tsx:34` | `targetWidth = 1122` | 미리보기 축척 계산. 안 고치면 794px 시안이 화면에서 0.55배 정도로 작게 보인다 |

`index.css:47` 의 `.paper{width:297mm}` 과 `PreviewPanel.tsx:80` 의 `min-h-[297mm]` 도 테마 루트에 맞춰 분리해야 한다.

## 2. 글꼴

### 2.1 앱의 나눔스퀘어 로드

- `index.css:1` 의 `@import url('https://cdn.jsdelivr.net/gh/moonspam/NanumSquare@1.0/nanumsquare.css')`. 가중치 300/400/700/800 을 정의한다(CDN CSS 직접 확인). 확장자 우선순위는 eot, woff, ttf 다.
- `index.css:31` 의 `--font-sans`, `index.css:39` 의 body, `tailwind.config.js:10` 의 `fontFamily.sans` 가 모두 `NanumSquare, 'Noto Sans KR'` 순서다. `index.html:8-10` 이 Noto Sans KR 을 Google Fonts 로 별도 로드한다.
- 시안 3종은 `docs/design-mode/fonts/` 의 로컬 woff2(R, B, EB)를 쓴다. 앱은 CDN woff/ttf 다. 같은 moonspam NanumSquare 계열로 보이지만 파일 동일성은 확인하지 못했다. 앱에 올린 뒤 줄바꿈 위치가 시안과 달라지는지 확인해야 한다.
- 시안 D 는 `font-weight:600` 을 쓴다. 정의된 가중치(400/700/800)에 600 이 없어서 700 으로 그려진다. 텍스트 레이어도 600 이상을 bold 로 보므로 일치한다. 결과물이 시안보다 약간 굵게 보일 수 있다.

### 2.2 캡처 전 폰트 대기와 PDF 폰트

- 캡처 전 대기가 없다(1.2). 지금까지는 미리보기와 숨김 패널이 가중치 400/700/800 을 이미 사용 중이라 클릭 시점에 로드가 끝나 있어서 문제가 드러나지 않았다. 테마가 새 가중치(300 등)나 새 글꼴을 쓰면 첫 내보내기에서 대체 글꼴로 찍힐 수 있다.
- PDF 텍스트 레이어 폰트는 `fontLoader.ts:9-12` 의 CDN TTF 두 개(R, B)를 내보낼 때 내려받아 jsPDF 에 등록한다(`:37-52`, `:59-86`). 실패하면 `throw new Error('폰트 로딩 실패')` 로 내보내기 전체가 중단된다(`:50-51` 근방). 가중치 800 도 bold 로 처리한다. 이 레이어는 투명이라 모양은 보이지 않는다.
- 내보내기 안정성을 높이려면 woff2 를 `public/fonts/` 로 자체 호스팅하고 캡처 전에 `await document.fonts.load('700 14px NanumSquare')` 등을 호출하면 된다. 필수는 아니고 권고다. 이 앱은 현재도 CDN 의존이다.

### 2.3 넓은 자간("견 적 서")의 텍스트 레이어

html2canvas 는 자간을 지원하므로 래스터는 정상이다(시안 C 캡처 확인). 텍스트 레이어는 자간을 반영하지 않는다. 시안 C 를 브라우저에서 측정한 값은 다음과 같다.

| 텍스트 | DOM 폭 | 자연 폭(자간 없음) | 비고 |
|---|---|---|---|
| "견 적 서"(32px, 자간 22.4px) | 222px | 102px | 레이어가 46% 폭만 덮는다 |
| "주 식 회 사  포 시 에 스"(14px) | 186px | 128px | 69% |
| "공급자"(vertical-rl, 11.5px) | 13×52px(rect 1개) | 31px | 가로로 그려져 옆 셀 위로 퍼진다 |

결과는 두 가지다. ① 드래그 선택 영역이 글자 폭보다 좁거나 옆 셀로 번진다. ② 시안 소스에 공백 글자가 들어 있어서("견 적 서") PDF 에서 "견적서" 를 검색하면 찾지 못한다.

고치는 방법은 세 가지다. ① 마크업을 공백 없는 "견적서" + `letter-spacing` 으로 쓴다. ② `drawInvisibleTextLayer` 에서 computed `letterSpacing` 을 읽어 jsPDF 의 `charSpace` 옵션에 넘긴다(단위는 구현 시 확인). ③ `writingMode !== 'horizontal-tb'` 이면 글자 단위로 분할한다. 세 가지 모두 `exportPdf.ts`, `textExtractor.ts` 안에서 끝난다(약 20~30줄). 레이어가 보이지 않으므로 사용자가 못 알아챌 수도 있지만, 검색·복사는 이 앱이 내세우는 기능이다(토스트 "검색 가능").

## 3. 페이지 넘김

1.4 에서 설명했듯이 쪽을 나누지 않는다. 품목이 늘면 요소 전체가 한 쪽에 축소돼 들어간다. 행이 쪽 경계에서 잘리는 일은 없고, 헤더 반복도 필요 없다. 시안 B·C 가 "하나의 큰 격자 표"여도 같은 방식으로 처리된다.

문제는 쪽 경계가 아니라 축소다. 시안 3종의 5개 품목 기준 여유 공간(브라우저 측정)은 다음과 같다.

| 시안 | 내용 끝 위치 / 쪽 높이 | 남는 높이 | 추가 가능한 품목 행(대략) |
|---|---|---|---|
| B 엑셀 | 859 / 1123px | 약 228px | 비고 있는 행 5개, 비고 없는 행 8개 |
| C 전통 | 982 / 1123px | 약 97px | 비고 있는 행 2개 |
| D 비즈니스 | 1032 / 1123px | 약 55px | 1개 |

실제 견적서는 8~12개 품목에 서식 있는 비고가 붙는다. 세 시안 모두 1쪽을 넘고 축소된다. 예를 들어 높이가 1500px 이면 축척이 약 0.75 배(0.195 mm/px)가 돼 12px 글자가 약 6.6pt 로 찍힌다(계산값이고 실데이터 측정은 아니다). 현재 디자인(7.3pt)과 비슷하거나 약간 작은 수준이다. 사용자에게 알려야 할 사항은 "품목이 많으면 글자가 작아진다"이고 이는 지금 앱과 같다. 권고는 축척 0.6 미만이면 경고 토스트를 띄우는 것이다(선택).

진짜 다쪽 출력을 원하면 html2canvas 캔버스를 쪽 높이로 잘라 `addPage` 하는 새 기능이 필요하다. 행 경계 계산, 헤더 반복, 텍스트 레이어 쪽 분배가 따라온다. 이번 범위를 벗어나므로 권하지 않는다.

## 4. 표시 모드 분기와 시안별 자리

PreviewPanel 의 분기(근거 줄 번호)와 시안별 배치다. "없음"은 시안에 자리가 없어 설계 결정이 필요한 곳이다.

| 요소 | 현재 분기 | 시안 B 엑셀 | 시안 C 전통 | 시안 D 비즈니스 |
|---|---|---|---|---|
| AI 모드 제목 | `brandingMode==='ai'` 제목에 `/ai-icon.png` 삽입(`:253-263`) | 없음. 제목이 "견 적 서" 고정 | 없음 | h1 이 `white-space:nowrap` 이라 인라인 삽입 가능 |
| 공공용 제목 | `brandingMode==='public'` → "공공용 이폼사인 견적서"(`:263`) | 제목 아래 부제 행 추가 필요 | 부제 추가 필요 | h1 텍스트 교체 |
| 지원사업(subsidy) | `isSubsidy`: 할인 열 숨김, 요약이 정가합계+부가세+지원금액(공급가액 없음)(`:51-56,394-422`) | 요약 행 구성이 달라 colspan 변형 필요 | 같음 | 요약 `.row` 구성 변경 |
| 할인 숨김 | `showDiscount===false`: 할인율 열, 정가합계·할인금액 행, 단가 아래 "→ 할인가" 숨김(`:289-293,425-444`) | 열이 6개 → 5개로 colgroup 변형, 요약 colspan 5 → 4 | 같음 | 열 5 → 4 |
| 행 2줄 표기 | 단가 아래 "→ 할인단가", 금액 위 "(정가 X)"(`:355,368`) | 한 줄 표기. 2줄이면 행 높이 변동 | 같음 | 같음 |
| 단수 절사 | `roundingCut>0` 행(`:462-470`) | 요약 행 추가 필요 | 같음 | 요약 행 추가 필요 |
| Enterprise 결제정보 | `hasEnterprise`(SaaS 행에 "Enterprise" 포함)일 때만 은행·계좌·예금주·지불조건 + 사업자등록증·통장사본 링크(`:75-77,208-236`) | 항상 표시(입금계좌 행). 조건부로 바꿔야 함. 링크 없음 | `.pay` 항상 표시. 링크 없음 | `.pay` 항상 표시. 링크 없음 |
| 사업자등록증·통장사본 링크 | `a.pdf-target-link`(PDF 링크 주석 원천)(`:217-232`) | 없음 | 없음 | 없음 |
| 직인 | `sealMode`: stamped(이미지+크기·오프셋, 이미지 없으면 빨간 원 "인"), omitted("(직인 생략)"), hidden(`:143-168`) | 빨간 원 하나만(= stamped 기본형). 3분기·이미지·오프셋 필요 | 같음 | 같음 |
| 홍보 이미지·슬로건 문구 | 사이드바 `/promo-full.png` + 문구(`:91-105`) | 없음 | 없음 | 없음 |
| eformsign 로고·인증 배지 | `EformsignLogo`, `/badges/logo.png`(`:87-89,112-116`) | 없음 | 없음 | 텍스트 "FORCS \| eformsign"만 |
| 강점 배너 | 하단 `/forcs-strengths.png` 전폭(`:513-522`). 이미지라 텍스트 레이어 없음 | 없음. 표 아래 별도 블록으로 넣을 수 있음 | 없음 | 푸터 줄(`FORCS`)이 있어 자리는 가장 가깝다 |
| 카테고리 | 섹션 순서대로 그룹, 라벨은 `categoryLabels` 편집값(`:299-336`) | "구분" 열(9%). "프리미엄 서비스"는 좁아서 줄바꿈. rowspan 병합 권장 | 같음 | 그룹 헤더 행(`.cat`)이 이미 있다 |
| 고객사 이메일·연락처 | `customerEmail`, `customerContact`(`:179-180`) | 칸 없음(고객사, 담당자만) | 수신 아래 한 줄 필요 | 한 줄 필요 |
| 영업 담당자 휴대전화·직통 | `contactMobile`, `contactDirect`, 없으면 `salesContact`(`:197-201`) | 이메일 칸만 있고 전화 칸 없음 | 담당 칸에 합칠 수 있음 | 한 줄 필요 |
| 비고 | 서식 있는 HTML(`dangerouslySetInnerHTML`, `normalizeRichText`)(`:344`) | 평문 가정. HTML 허용 필요 | 같음 | 같음 |
| 참고사항 | 번호 목록, `renderReferenceNote`(`:493-510`) | 있음 | 있음 | 있음 |
| 합계 | 하단 파란 띠 + 사이드바 총액(`:241,475-488`) | 합계 행 있음 | 합계 행 + 한글 금액 | 합계 줄 |

시안에 있고 앱에 없는 데이터는 다음과 같다. ① 시안 C 의 업태·종목. `SUPPLIER_PROFILE`(`constants.ts:35-58`)에 없다. 실제 값을 사용자에게 받아야 한다. ② 시안 C 의 "일금 ○○원정" 한글 금액. 저장소에 변환 함수가 없다(`grep` 0건). 신규 유틸 약 25줄과 테스트가 필요하다. ③ 시안 B 의 "결제조건" 칸은 `SUPPLIER_PROFILE.paymentTerms`(`:55`)로 채울 수 있다.

시안이 그린 마케팅 요소(홍보 이미지, 인증 배지, 강점 배너)를 어떻게 할지는 디자인 결정이다. 선택지는 ① 디자인 모드에서는 모두 생략한다. ② 로고·강점 배너만 하단 한 줄로 유지한다. 사용자 확인이 필요하다.

## 5. 전환 구조 설계안

### 공통

- `QuoteMeta` 에 `designMode?: 'classic' | 'grid' | 'form' | 'business'`(이름은 예시)를 추가한다(`types.ts:18-61`). 선택 필드로 두어 구 데이터를 깨지 않는다.
- 렌더 시점에 `meta.designMode ?? 'classic'` 으로 읽는다. 저장 견적을 불러오는 경로(`App.tsx:213`), 템플릿 적용 후, 병합 PDF(`q.meta` 그대로 전달 `App.tsx:232`), 이력 미리보기(`previewSnapshot.meta`)가 `ensureMetaDefaults` 를 거치지 않기 때문이다. `ensureMetaDefaults`(`useQuote.ts:229`)에도 기본값과 유효값 검사를 넣는다. 알 수 없는 값은 `classic` 으로 돌린다.
- 기본값 위치는 `createDefaultMeta`(`useQuote.ts:102`), `createEmptyMeta`(`:149`), `ensureMetaDefaults` 세 곳이다.
- 저장·불러오기는 추가 작업이 없다. 견적 저장(`useSavedQuotes.ts:45` 의 meta JSON 복사), localStorage(`DATA_KEY`), 템플릿, 이력이 모두 meta 를 통째로 다룬다. 병합 PDF 는 견적마다 다른 디자인으로 한 쪽씩 나온다. 이 앱의 `computePageImageLayout` 이 쪽마다 독립이라서 가능하다.
- 초기화 정책을 정해야 한다. 프로젝트 스킬 `skills/quote-builder-state-flow` 규칙 3 에 따르면 견적 단위 설정은 `RESET_PRESERVED_META_KEYS` 에 넣지 않는다. 그러면 "견적 초기화"를 누를 때 디자인이 `classic` 으로 돌아간다. 사용자가 선호 디자인을 유지하길 원하면 그 상수에 넣어야 하는데, `buildResetMeta` 루프(`:207-212`)의 `next[key] = prev[key] ?? ''` 가 문자열 유니온 필드에는 타입 오류라서 코드를 고쳐야 한다. 어느 쪽이든 `useQuote.test.ts` 케이스 추가가 필요하다.
- 편집기 UI 는 `OptionEditor.tsx` 의 "브랜딩 설정"(`:67`) 아래에 "견적서 디자인" 카드 선택(4개, 시안 썸네일)을 두는 것이 가장 자연스럽다. 같은 탭에 브랜딩, 표시 설정, 직인이 모여 있다. Header 토글은 권하지 않는다(Header 에는 이미 내보내기·저장·투어 버튼이 모여 있고, 디자인은 견적 단위 설정이라 옵션 탭이 맞다).
- 완료 전에 `quote-builder-state-flow` 스킬 3절의 브라우저 시나리오(새로고침, 초기화, 템플릿 불러오기)와 게이트 `R25` 영수증이 필요하다.

### 대안 1: 테마별 컴포넌트 분리 (권장)

`PreviewPanel` 은 디스패처가 된다. 현재 JSX 는 `ClassicQuote` 로 옮기고, 새 테마 컴포넌트 3개를 만든다. 파생값 계산(`isStamped`, `showRowDiscount`, `validityMonths`, `dueDateStr`, `hasEnterprise`, 카테고리 그룹, 담당자 이메일 보정, 날짜+요일 포맷)은 한 곳의 훅 또는 함수(`useQuoteView`)로 뺀다. 4개 렌더러가 같은 값을 쓰게 하기 위해서다.

| 항목 | 내용 |
|---|---|
| 신규 파일 | 약 5개: `ClassicQuote.tsx`(현 PreviewPanel 이동), `GridQuote.tsx`(B, C 가 표 구조를 공유하면 variant 로 통합 가능), `BusinessQuote.tsx`(D), `quoteView.ts`(공용 뷰모델), `koreanAmount.ts`(C 전용) |
| 수정 파일 | 약 8개: `types.ts`, `useQuote.ts`, `PreviewPanel.tsx`(디스패처), `App.tsx`(wrapper 폭 2곳), `MainLayout.tsx`(`targetWidth` 인자화), `OptionEditor.tsx`(선택 UI), `index.css`(`.paper` 폭 분리), `constants.ts`(업태·종목, 선택) |
| 테스트 | `useQuote.test.ts` 확장, 렌더 테스트(jsdom) 신규 1개 |
| 규모(추정) | 테마 컴포넌트 3개 합계 약 700~900줄, 공용·유틸 약 150줄, 기존 파일 수정 약 120줄 |
| 위험 | ① 분기 로직이 렌더러 4곳에 흩어져 새 필드를 추가할 때 한 곳을 빠뜨리는 드리프트. 완화책은 뷰모델 공유와 "meta 조합 × 테마" 렌더 테스트(모든 핵심 텍스트가 존재하는지)다. ② 테마마다 PDF 정렬을 실측해야 한다. ③ 시안에 없는 요소의 처리 결정이 지연되면 일정이 밀린다 |

### 대안 2: 한 컴포넌트 + 클래스 토큰 교체 (스킨만)

`PreviewPanel` 의 DOM 은 그대로 두고, 테마 맵(`THEMES[designMode]`)에서 색·글자 크기·테두리 클래스만 갈아 끼운다.

| 항목 | 내용 |
|---|---|
| 수정 파일 | 약 5개: `types.ts`, `useQuote.ts`, `PreviewPanel.tsx`, `OptionEditor.tsx`, 토큰 파일 1개 신규 |
| 규모(추정) | 150~250줄 |
| 위험 | 낮다. 분기 로직이 그대로라 누락이 없다. 폭도 297mm 그대로라 App.tsx, MainLayout 수정이 필요 없다 |
| 한계 | **시안 B·C·D 의 레이아웃을 재현하지 못한다.** 현재 구조는 왼쪽 22% 파란 사이드바에 공급자, 고객사, 담당자, 결제, 총액이 모여 있고 시안 3종은 모두 사이드바 없는 단일 컬럼이다. 토큰 교체로는 배치를 바꿀 수 없다. 색상만 다른 "스킨"이 목표일 때만 맞는 안이다 |

### 권고

대안 1 이다. 시안을 구현하려면 레이아웃이 달라야 하고, 대안 2 로는 도달하지 못한다. 순서는 D → B → C 를 권한다. D 는 현재 표 구조와 가장 가깝고(카테고리 헤더 행, tbody), B·C 는 rowspan 격자와 세로 라벨이 있어 위험이 크다. 시작 전에 아래를 먼저 한다.

선행 작업(순서대로):
1. 폭 3곳 일반화(`App.tsx:391,431`, `MainLayout.tsx:34`)와 `.paper` 분리. 약 20줄. 이것을 안 하면 어떤 테마도 PDF 가 틀어진다.
2. 시안에 없는 요소의 처리를 사용자와 정한다(4 절의 "없음" 항목과 마케팅 요소).
3. 텍스트 레이어 자간·세로쓰기 보정(2.3). 약 20~30줄. C 를 하려면 필수이고 B(제목 자간)에도 필요하다.
4. 시안 C 용 데이터 확인(업태·종목 실제 값)과 한글 금액 유틸.
5. 완료 검증용으로 "PDF 래스터 픽셀 대 텍스트 레이어 정렬" 오라클을 테마마다 돌린다. `b11dcc4`(= `ec32709`) 때 쓴 방식이다(요소별 ±0.3mm 이내 확인). 이 검증 스크립트는 저장소 `scripts/` 에서 찾지 못했다. 필요하면 새로 만들어 `scripts/` 에 커밋해야 한다.

## 6. CSV와 기타 출력

- CSV: `handleExportCSV`(`App.tsx:156-182`)는 `items` 만 쓰고 `PreviewPanel` 도 `meta.designMode` 도 읽지 않는다. 영향 없다. 게다가 Header 에 버튼이 없어 호출되지 않는다.
- JSON: `exportToJSON`(`exportUtils.ts:41`)은 `meta` 를 통째로 직렬화하므로 `designMode` 가 자동으로 들어간다. 이 파일은 import 하는 곳이 없다.
- 이미지(PNG): 화면의 `#preview-panel` 을 캡처하므로 테마가 자동 적용된다. 단 Header 에 버튼이 없다. 이 경로에서 별도로 확인한 사실이 두 가지 있다. ① `exportToImage` 는 `installFontMetricsFix` 를 호출하지 않는다(`exportPdf.ts:225-248`). 볼트 claim `baseline-probe-contamination` 에 따르면 PNG 의 글자가 미리보기보다 약 0.46em 아래에 찍힌다. PDF 쪽은 `b11dcc4` 에서 고쳤으나 이 경로는 빠졌다. ② CSS scale 을 풀지 않고 캡처한다(실제 출력 영향은 검증하지 않았다). 지금 버튼이 없으므로 당장 문제는 아니고, 버튼을 되살릴 때 고쳐야 한다.
- 인쇄(`@media print`, `index.css:57-` 이후): 코드에서 `window.print` 호출이 없다. 죽은 CSS 이고 A4 가로 설정이다. 디자인 모드와 무관하다.
- 주의: `PreviewPanel` 루트 id `preview-panel` 이 화면용과 숨김 PDF 패널 안에 두 번 존재한다(`App.tsx:357,392`). `getElementById` 는 첫 번째(화면용)를 반환하므로 지금은 동작한다. 테마 컴포넌트도 루트 id 를 유지해야 `exportToImage` 가 안 깨진다.

## 7. 시안별 판정

| 시안 | 판정 | 이유 | 선행 작업 | 예상 규모 |
|---|---|---|---|---|
| B 엑셀 격자형 | 조건부 가능 | 래스터는 캡처 확인으로 정상. 할인 열 숨김·지원사업·단수 절사마다 colgroup·colspan 변형이 필요하다. 제목 자간("견 적 서")이 텍스트 레이어에서 폭이 어긋난다 | 폭 3곳 일반화, 자간 보정, 마케팅 요소 결정 | 신규 1~2파일(C 와 공유 시), 약 250~300줄 |
| C 전통 기업 양식 | 조건부 가능(난도 가장 높음) | 세로쓰기 라벨과 자간이 텍스트 레이어를 깨뜨린다(보정 필요). 한글 금액 유틸과 업태·종목 데이터가 없다. 5개 품목에 이미 87% 를 쓰고 있어 1쪽을 가장 일찍 넘긴다 | 위 + 한글 금액 유틸 + 업태·종목 값 확인 | 신규 약 300줄 + 유틸 25줄 + 테스트 |
| D 차분한 비즈니스 | 구현 가능 | 현재 표 구조와 가장 가깝고 카테고리 헤더 행이 이미 있다. 래스터 캡처 정상. 특수 CSS 없음. 좁은 여유(5개 품목에 92%)와 가중치 600 이 700 으로 굵어지는 점만 알아 두면 된다 | 폭 3곳 일반화 | 신규 약 250줄 |

합산 규모는 대안 1 기준 신규 약 5파일, 수정 약 8파일, 약 900~1,200줄(테스트 포함)이다. 추정이고 실측이 아니다.

## 8. 검증하지 않은 것

- 앱 전체를 띄워 PDF 를 뽑고 래스터 대 텍스트 레이어 정렬을 측정하는 검증은 하지 않았다. 판정 근거는 코드 정독, 볼트 claim, 3개 시안의 html2canvas 캡처(래스터), 시안 C 의 텍스트 폭 측정이다.
- 시안이 목 데이터로 만들어져 있어서 실제 견적(8~12개 품목, 서식 있는 비고) 기준 페이지 축소율은 계산값이다.
- Vercel 배포본의 폰트 CDN 가용성, 인쇄 경로, 모바일 폭은 보지 않았다.
- 사용자가 지목한 커밋 `b11dcc4`, `36dc883` 은 저장소에 존재하지만 `git log` 상의 같은 내용 커밋은 `ec32709`, `a8e2eb5` 다(메시지와 변경 파일이 같다). 분석은 이 내용을 기준으로 했다.
