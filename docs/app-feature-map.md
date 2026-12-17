# 견적서 빌더 앱 기능 지도

작성일 2026-10-23. 소스 전수 조사(근거 `파일:줄`)와 실제 화면 확인(dev 서버 3001, `?bypass-auth`, 1440×1000)으로 만들었다.
스크린샷은 `docs/app-feature-map/*.png`. 이 문서는 모든 작업의 출발점이다. 출력물(미리보기·PDF)을 건드리는 작업은 17절 체크리스트를 먼저 본다.

> 2026-12-03 main 병합 메모: 이 문서는 2026-10-23 기준 조사이고, 그 뒤 main 에 들어온 변경(PR #1~#24 — 출력 디자인 교체, PDF 저장 방식 선택, 헤더 PNG 버튼, 참고사항 불일치 확인창, 천 단위 입력칸, 저장된 견적서 검증·검색, 죽은 코드 삭제 등)은 아래 표의 `파일:줄` 에 반영되지 않았다. 줄 번호는 참고만 하고 실제 소스를 먼저 확인한다. 이 병합에서 직접 바뀐 항목(저장 견적 50건 한도, CSV·react-pdf 코드 삭제, PNG 버튼)만 고쳐 두었다.

> 2026-12-15 구축형 견적서 메모: `PreviewPanel.tsx` 는 지금 9줄짜리 껍데기이고(`QuotePreviewD` 를 그대로 그린다), 아래 표의 `PreviewPanel.tsx:줄` 근거는 옛 구조의 줄 번호다. 미리보기 마크업은 `components/preview/QuotePreviewD.tsx`, 표시값 계산은 `components/preview/previewModel.ts`(`getPreviewModel`), 제목은 `quoteTitle.ts`, 하단 종류는 `quoteFooterKind.ts` 를 본다. 견적서 종류(`brandingMode`)는 4종이 되었고 구축형은 4-3절에 따로 적었다.

경로 약칭: `src/` 아래 파일은 `src/` 를 생략하고 쓴다. 예) `hooks/useQuote.ts:268` = `src/hooks/useQuote.ts` 268줄.

## 목차

1. 개요
2. 인증과 사용자
3. 편집 탭과 입력 항목 전체
4. 견적 유형과 표시 모드
5. 품목과 가격 계산
6. 견적번호와 날짜
7. 참조사항
8. 저장과 불러오기
9. 출력과 내보내기
10. AI 기능
11. 서버 API
12. 온보딩과 가이드, 기타 UI
13. 이미지와 브랜드 자산
14. 설정과 환경변수
15. 테스트
16. 알려진 함정
17. 출력물 영향 매트릭스
18. 소스와 실제 화면의 차이
19. 죽은 코드와 구버전 폴더

## 기능 수 요약

| 구분 | 수 |
|---|---|
| 편집 탭 | 4 (옵션 설정, 기본 정보, 항목, 기록) |
| 모달·패널·오버레이 | 6 (멀티 견적 패널, 확인 모달, 템플릿 불러오기 방식 모달, 항목 라벨 편집 모달, 사용 가이드 투어, 로그인 화면) |
| 출력 형태 | 화면 미리보기 1, PDF 1, 병합 PDF 1, PNG 1(헤더 버튼), 브라우저 인쇄 1. CSV 코드는 2026-11 main 에서 삭제됐다 |
| 편집 입력(`QuoteMeta`) | 입력칸 13 (견적일자, 견적 기한 버튼, 이니셜, 순번, 고객사 4, 영업 담당자 5 = 이름·직책·이메일·휴대전화·직통), 참조사항 N줄, 링크 2. 설정 토글·선택: 브랜딩 3, 섹터 3, 지원율 1, 할인열 1, 절사 4, 직인 모드 3 + 이미지·크기·가로·세로 4 |
| 품목 입력(`QuoteItem`) | 편집 가능 7 (구분, 항목명, 수량, 단가, 할인단가, 할인율, 비고) + 코드로만 정해지는 3 (category, unitLabel, id) |
| 견적 유형 축 | 3개 축: 섹터(general·public·subsidy) × 브랜딩(ai·default·public) × 할인열 표시(on·off) + 끝전 절사 4단계 |
| 빠른 추가 품목 | 카탈로그 25종 (SaaS 6, Credit 1, Service 9, Option 9). 섹터별 노출은 4절 |
| localStorage 키 | 앱 코드가 쓰는 키 5 + 미사용 상수 1 (8-1절) |

---

## 1. 개요

- 목적: 포시에스(FORCS) 영업 담당자가 이폼사인(eformsign) 견적서를 입력해 만들고 PDF로 내보내는 내부 도구. `package.json:2` 이름 `eformsign-견적서-빌더`, `index.html:7` 제목 `eformsign 견적서 빌더`.
- 사용자: `@forcs.com` 계정을 가진 사내 영업 담당자. Google 로그인만 허용(2절).
- 스택: Vite 6, React 19, TypeScript, Tailwind 3. 상태 라이브러리 없음(훅 `useQuote`), 인증·키 유지용으로만 Supabase. 배포는 Vercel(`vercel.json`, `DEPLOY.md`).
- 진입 구조: `index.tsx` → `App.tsx:454-462` `AuthProvider` > `ProtectedRoute` > `QuoteBuilder`.
- 화면 레이아웃(`components/layout/MainLayout.tsx`):
  - 상단 `Header`(PDF·저장 버튼), 그 아래 좌측 편집 영역(`StepBar` + 탭 본문), 우측 실시간 미리보기.
  - 편집:미리보기 폭은 기본 50:50, 구분선 드래그로 30~60%(`MainLayout.tsx:90-93`).
  - 미리보기는 297mm(1122px) 폭 용지를 `transform: scale()`로 줄여 보인다. 배율 0.3~1(`MainLayout.tsx:28-47`). 용지 `.paper`는 `width:297mm; min-height:210mm`(`index.css:46-55`).
  - 반응형 기준 1024px(`lg`). 1024px 미만이면 헤더 전체가 숨겨지고(`Header.tsx:58` `hidden lg:block`), 미리보기 켜짐 상태에서 편집 영역도 숨겨진다(`MainLayout.tsx:139-146`). 결과: 1024px 미만에서는 미리보기만 보이고 PDF·저장·초기화·미리보기 토글 버튼이 모두 없다. 800px에서 확인했다(`09-narrow-800px.png`, `header` display none, 편집 `main` display none). 2026-12-15부터 미리보기 위에 「편집과 PDF·PNG 저장은 폭 1024px 이상 화면에서 할 수 있습니다.」 안내 띠가 보인다(`MainLayout.tsx` `narrow-screen-notice`). 1024px 이상에서는 편집·미리보기 구분선을 키보드(좌우 화살표 2%, Shift 10%, Home·End)로도 30~60% 안에서 조절한다(`role="separator"`).
- 숨은 렌더 패널 2개(`App.tsx:379-403`, `419-440`): PDF 내보내기용 `#pdf-preview-panel`(항상 렌더, 화면 밖 `left:-9999px`, 297mm 폭), 병합 PDF용 `#pdf-merge-panel`(병합 중에만 렌더). 둘 다 같은 `PreviewPanel` 컴포넌트다. PDF는 이 컴포넌트를 `html2canvas`로 찍은 이미지다.
- 인쇄: `Ctrl+P`는 `index.css:57-120` `@media print` 규칙으로 `#preview-panel`만 A4 가로로 인쇄한다. 헤더 PDF 버튼 툴팁이 `PDF / 인쇄`(`Header.tsx:191`)지만 버튼은 PDF 파일 생성만 한다.

![옵션 설정 탭](app-feature-map/01-tab-options.png)

---

## 2. 인증과 사용자

| 항목 | 내용 | 근거 |
|---|---|---|
| 방식 | Supabase Auth, Google OAuth, `flowType: 'implicit'`(해시 토큰) | `lib/supabaseClient.ts:10-17`, `contexts/AuthContext.tsx:112-125` |
| 허용 도메인 | 이메일이 `@forcs.com`으로 끝나야 한다. 아니면 즉시 `signOut` + 토스트 `포시에스 계정(@forcs.com)으로만 로그인할 수 있습니다.` | `AuthContext.tsx:93-102` |
| 도메인 검사 위치 | 클라이언트만. Supabase 쪽 도메인 제한 유무는 코드로 알 수 없다 | 같은 위치 |
| 해시 토큰 | URL 해시의 `access_token`·`refresh_token`을 수동 `setSession` 후 해시 제거 | `AuthContext.tsx:25-62` |
| 로그인 화면 | `LoginPage`: Google 버튼 1개, 문구 `@forcs.com 도메인 전용` | `components/auth/LoginPage.tsx` |
| 보호 | `ProtectedRoute`: 로딩 중 스피너, 사용자 없으면 `LoginPage` | `components/auth/ProtectedRoute.tsx:6-27` |
| bypass-auth | `?bypass-auth` 쿼리가 있고 `import.meta.env.DEV`일 때만 로그인 우회. 배포본에서는 동작하지 않는다 | `ProtectedRoute.tsx:9-13` |
| 로그아웃 | 헤더 우측 사용자 칩의 `로그아웃`(md 이상 폭에서만) | `Header.tsx:91-114` |

로그인 사용자 정보가 견적서에 반영되는 부분(`App.tsx:61-79`):

- `user` 변경 시에만 실행. 영업 담당자 이름 `meta.contactName`이 비어 있으면 `user_metadata.full_name` 또는 `name`으로 채운다.
- `meta.contactEmail`이 비어 있으면 로그인 이메일에서 `@forcs.com`을 뗀 로컬 파트를 넣는다(도메인 없이 저장). 편집 화면은 `@forcs.com`을 접미사로 따로 보여 주고(`BasicInfoEditor.tsx:329-342`), 미리보기는 `@`가 없으면 `@forcs.com`을 붙인다(`PreviewPanel.tsx:192-196`).
- 이미 값이 있으면 덮어쓰지 않는다. 초기화 버튼은 영업 담당자 정보를 유지하므로(8절) 로그인 자동 입력이 다시 일어나는 경우는 최초와 값이 비었을 때뿐이다.
- 직책, 휴대전화, 직통, 이니셜은 로그인으로 채워지지 않는다.

---

## 3. 편집 탭과 입력 항목 전체

탭 정의: `components/layout/StepBar.tsx:79-84`, 렌더 분기 `App.tsx:272-318`. 기본 활성 탭은 `options`(`App.tsx:31`). 표시 순서는 번호 1~4.

| 번호 | TabId | 표시명 | 컴포넌트 |
|---|---|---|---|
| 1 | `options` | 옵션 설정 | `editors/OptionEditor.tsx` |
| 2 | `basic` | 기본 정보 | `editors/BasicInfoEditor.tsx` |
| 3 | `items` | 항목 (뱃지 `N건`) | `editors/ItemEditor.tsx` + `SortableItemRow.tsx` |
| 4 | `history` | 기록 (뱃지 `N개`) | `editors/HistoryEditor.tsx` |

단계 표시(`layout/StepBar.tsx`, 2026-12-15 팔레트 A): 현재 단계만 네이비로 채우고 완료 체크·점·펄스·오류색은 그리지 않는다. `stepStates` 는 props 로 받기만 하고 화면에 쓰지 않는다. 상태 계산은 그대로 `stepStates`(`App.tsx:142-147`): basic은 `metaErrors` 없을 때, items는 오류 없고 1건 이상일 때, options는 항상 ok(브랜딩 모드는 기본값이 있다), history는 이력 1건 이상일 때.

스크린샷: `01-tab-options.png`, `02-tab-basic.png`, `03-tab-items.png`, `04-tab-history.png`.

### 3-1. 옵션 설정 탭 (`OptionEditor.tsx`)

| 입력 | 필드 | 값 | 기본값 | 근거 |
|---|---|---|---|---|
| 견적서 종류 카드 4개 | `meta.brandingMode` | `default`(일반 견적서), `public`(공공 견적서), `ai`(AI 견적서), `onprem`(구축형 견적서, 부제 `이폼사인 On-premise`). 카드에 `data-branding` 속성 | `default` | `OptionEditor.tsx` |
| 유지보수 설정(구축형만) | `meta.maintenanceRate`, `meta.freeMaintenanceMonths` | 요율 15%(기본)·20%(업데이트 포함)·직접 입력(0~100), 무상 유지보수 개월(기본 12, 0~120) | 15, 12 | `OptionEditor.tsx` `OnpremMaintenanceSettings` |
| 할인율 컬럼 표시 토글 | `meta.showDiscount` | on/off. 끄면 할인율 열을 숨기고 계산은 그대로 | on | `:105-122` |
| 끝전 절사 4버튼 | `meta.roundingUnit` | 0(사용 안 함), 10000(만원), 100000(십만원), 1000000(백만원) | 0 | `:133-152` |
| 직인 표시 3버튼 | `meta.sealMode` | `hidden`(숨김), `omitted`(직인 생략), `stamped`(직인 표시) 순서. 숨김·직인 생략이면 견적서 종류와 상관없이 아래에 안내 「숨김이나 직인 생략을 고르면 대표이사명 뒤에 점선 네모의 「직인 생략」 표시가 나옵니다.」(`data-testid="seal-omit-guide"`, 2026-12-16 전에는 구축형만. 2026-12-17 부터 「(인)」 글자 없음) | `hidden`(`createEmptyMeta`·`createDefaultMeta`) | `:211-246` |
| 직인 이미지 업로드 | `meta.sealImage` | PNG·JPG·WebP(SVG 불가), 원본 10MB 이하. 브라우저 안에서 긴 변 512px 로 줄이고, 「흰 배경 지우기」(기본 켬, 채도 없는 흰·연회색만 투명, 인주색 유지)를 하고, 바깥 투명 여백을 잘라 PNG data URL 로 `meta`에 저장(`utils/sealImage.ts` `processSealFile`, 2026-12-15). `stamped`일 때만 노출, 이미지가 없으면 업로드 안내 문구 | 없음 | `:190-265` |
| 직인 크기·가로·세로 슬라이더 | `sealSize` 20~120(2단위) = 직인 상자 **높이**(가로는 이미지 비율대로, 최대 높이의 2.5배. 넘으면 비율 유지하며 높이를 줄임 — `fitSealBox`, `preview/SealImage.tsx` 가 너비·높이를 직접 계산해 PDF 에서도 찌그러지지 않음), `sealOffsetX` ±40, `sealOffsetY` ±40. 정사각 이미지는 예전 저장값과 똑같이 보인다 | 이미지가 있을 때만 | 48, 0, 0 | `:209-228` |
| 직인 삭제 버튼 | sealImage·크기·오프셋 비움 | | | `:200-206` |
| 견적 템플릿 목록 | `presets` | 카드 클릭 또는 `불러오기` → 모달(새로 작성하기·이어서 작성하기). `삭제`(확인 모달) | 빈 목록 | `:279-354` |
| 템플릿 없을 때 버튼 | `기본 정보 입력하러 가기 →` | basic 탭으로 이동 | | `:285-291` |

템플릿 불러오기 모달(`:357-407`): 새로 작성하기 / 이어서 작성하기 / 취소. 불러온 뒤 basic 탭으로 이동한다(`:60`). 두 방식이 무엇을 유지하는지는 8절.

### 3-2. 기본 정보 탭 (`BasicInfoEditor.tsx`)

필수 여부는 `src/utils/requiredFields.ts` `missingRequiredFields`가 결정한다(2026-12-15 편집기 점검 4번). 필수 칸은 라벨 옆 빨간 `*`(화면 낭독기는 「(필수)」)로 표시한다. 필수 입력이 하나라도 비면 PDF·PNG 내보내기를 막고, 빈 필수 칸 전부에 빨간 테두리와 「필수 입력 칸입니다.」를 붙이고, 기본 정보 탭으로 옮겨 첫 빈 칸에 초점을 둔다(`ensureValid`). 값을 넣으면 그 칸의 표시가 사라진다. 이메일은 `@` 앞, 휴대전화는 `010-` 뒤, 직통 번호는 `02-6188-` 뒤가 비면 빈 칸으로 본다. 기본 정보 칸은 모두 `label htmlFor`↔`id`(`basic-<필드>`)로 연결한다. 병합 PDF·저장·템플릿 저장은 검증하지 않는다.

견적 정보 카드

| 라벨 | 필드 | 입력 방식·규칙 | 필수 | 기본값 | 근거 |
|---|---|---|---|---|---|
| 견적 일자 | `quoteDate` | `type=date`. 변경 시 견적번호 재생성 | 예 | 오늘(로컬) | `:159-164`, `useQuote.ts:68-73` |
| 견적 기한 | `validityMonths` | 1·2·3·6개월 버튼. 선택 아래에 `만료: <날짜>` 안내 | 아니오 | 1 | `:171-192` |
| 담당자 이니셜 | `contactInitials` | 영문만, 대문자 변환, 최대 4자. 한글·숫자 입력 시 경고 토스트(`id: initials-warning`) | 예, 2자 이상 | 빈 값 | `:82-98`, `App.tsx:118` |
| 발행 순번 | `issueSequence` | 숫자만, 최대 6자리(blur 시 정리). 0 패딩 없음 | 예 | 빈 값 | `:100-115`, `useQuote.ts:51-56` |
| (배지) 현재 섹터 | `meta.sector` 표시 | 일반 기업용·정부·공공기관용·지원사업용(+지원율). 변경은 항목 탭에서 | 읽기 전용 | | `:117-151` |

고객사 카드

| 라벨 | 필드 | placeholder | 필수 |
|---|---|---|---|
| 고객사명 | `customerName` | `예: (주)포시에스` | 예 |
| 고객사 담당자 이름 | `customerManager` | `예: 홍길동 팀장` | 예 |
| 고객사 이메일 | `customerEmail` | `email@example.com` | 아니오 |
| 고객사 연락처 | `customerContact` | `010-0000-0000` | 아니오 |

영업 담당자 정보 카드

| 라벨 | 필드 | 규칙 | 필수 |
|---|---|---|---|
| 영업 담당자 이름 | `contactName` | 자유 입력. 로그인 시 자동 채움 | 예 |
| 직책 | `contactTitle` | `예: 프로, 파트리더, 팀장` | 아니오 |
| 이메일 | `contactEmail` | 로컬 파트만 입력, 저장은 `로컬@forcs.com` | 예 |
| 휴대전화 | `contactMobile` | `010-` 고정, 숫자 8자리까지, 4자리 뒤 하이픈 자동. 저장값 `010-0000-0000` | 예 |
| 직통 번호 | `contactDirect` | `02-6188-` 고정 접두, 나머지 자유 | 예 |

근거 `BasicInfoEditor.tsx:300-383`. `salesManager`·`salesEmail`·`salesContact`는 편집칸이 없다(기본 빈 값, 미리보기 폴백에만 쓰인다. 7·9절).

견적 참조 사항 카드(`:386-477`): 7절.

첨부 문서 링크 카드(`:479-507`, `LinkEditRow :615-696`)

| 라벨 | 필드 | 규칙 |
|---|---|---|
| 사업자등록증 | `bizNoLink` | `수정` → URL 입력(`type=url`) → 저장·취소. 기본 Google Drive 링크(`constants.ts:56`) |
| 통장사본 | `bankAccountLink` | 같음. 기본값 `constants.ts:57` |

이 두 링크는 PDF에서 클릭 가능한 링크 영역이 된다(9절). 미리보기의 결제 정보 블록은 Enterprise 품목이 있을 때만 나타난다(4절).

하단 안내문: `공급사 기본 정보(상호, 대표자, 사업자번호, 주소 등)는 eformsign 표준 값이 자동으로 적용됩니다.` 공급사 정보는 편집 불가이고 `constants.ts:35-58` `SUPPLIER_PROFILE` 고정값이다.

### 3-3. 항목 탭 (`ItemEditor.tsx`, `SortableItemRow.tsx`)

상단 헤더 `항목 관리` + 뱃지 `총 N개`.

| 요소 | 동작 | 근거 |
|---|---|---|
| 섹터 탭 3개 | 일반 기업용 / 정부·공공기관용 / 지원사업용 → `meta.sector` | `ItemEditor.tsx:152-180` |
| 지원율(%) 입력 | 지원사업용 선택 시만. 숫자·소수점만, 0~100으로 clamp. 도움말 `지원금 = 정가합계 × 지원율 · 부가세 = 정가합계 × 10% · 합계 = 정가합계 + 부가세 − 지원금` | `:184-206` |
| 연필 아이콘 `항목 라벨 편집` | 모달: 4개 섹션(문서·크레딧·프리미엄 서비스·추가 옵션) 라벨 수정, `기본값 복원`, `저장`(닫기+토스트) | `:139-148`, `:209-256` |
| 빠른 추가 버튼 | 카탈로그 품목 1건 추가. 섹터별 노출은 4절 | `:258-392` |
| `+ 모두 추가`(추가 옵션) | 옵션 9종 일괄 추가 | `:338-362` |
| 품목 행(드래그 정렬) | 아래 표 | `SortableItemRow.tsx` |
| 키보드 | 마지막 포커스 행 기준 `Ctrl+D` 복제, `Delete` 삭제(입력칸 밖에서만, 확인 모달) | `ItemEditor.tsx:80-100` |
| 하단 고정 합계 바 | 총 견적 금액, 정가(할인 있을 때), 공급가, 할인·지원 금액, 부가세, 단수 절사, `위로` 버튼 | `:439-474` |
| 빈 상태 | `견적 항목이 없습니다` | `:420-433` |

품목 행 입력 필드(`SortableItemRow.tsx`)

| 라벨 | 필드 | 규칙 | 근거 |
|---|---|---|---|
| (선택) 구분 | `section` | 4개 섹션 select. 라벨은 `categoryLabels` | `:113-121` |
| 항목명 | `item` | 필수 | `:128-133` |
| 수량 | `qty` | 숫자만. 0 이하면 검증 오류. `category === '문서 충전'`이면 3,000 상한, 10 이하 단가 1,000 / 11 이상 800으로 자동 변경 | `:150-176` |
| 단가 (정가) | `unitPrice` | 숫자 또는 문자열(`별도`·`무료` 등). 문자열이면 계산에서 0, 출력은 문자 그대로·금액 `-` | `:177-196` |
| 할인단가 | `offerUnitPrice` | 입력하면 `discountPct`를 역산(소수 4자리)하고 `offerUnitPrice`도 저장. 단가가 숫자·양수일 때만 활성. 지원사업용에서는 열 전체가 숨김 | `:43-62`, `:200-217` |
| 할인율 | `discountPct` | 0~100 정수. 칩 30·60·100%. 입력하면 `offerUnitPrice`를 지움 | `:219-256` |
| 비고 | `notes` | `RichTextEditor`: 굵게, 기울임, 서식 초기화, 색상 6색(검정·빨강·파랑·초록·주황·보라). HTML 문자열로 저장 | `components/RichTextEditor.tsx` |
| 삭제 | 휴지통 버튼과 Delete 키(행을 누른 뒤, 입력칸 밖에서) 모두 확인창 없이 바로 지우고 「품목 「이름」을 삭제했습니다」 알림에 10초 「되돌리기」를 단다(`UNDO_TOAST_DURATION_MS`). 마우스를 올린 동안(sonner 기본)과 키보드 초점이 알림 안에 있는 동안(`itemUndo.ts` 초점 감시, 알림 li 의 `data-testid` = 알림 id)은 사라지지 않는다. 이름이 한글·숫자로 끝나면 받침이나 숫자 읽기로 「품목 「서버 10」을 삭제했습니다」처럼 조사를 고르고, 영문·기호로 끝나면 「「Business」 품목을 삭제했습니다」처럼 조사를 고를 수 있는 말을 붙인다(`josa.ts`·`itemDeletedMessage`, 「을(를)」 표기 금지, 숫자 끝 복원 2026-12-17). 5초였을 때는 올라오는 시간 때문에 누를 틈이 짧았다. 되돌리면 같은 자리로 돌아온다(`src/utils/itemUndo.ts`). 초기화·견적서 종류 변경·불러오기·구축형 「구성으로 바꾸기/넣기」·기록 탭 템플릿 적용·저장 견적 불러오기가 실행되면 떠 있던 되돌리기는 무효가 되어 알림이 닫힌다(`invalidateItemUndo`가 알림 id 를 모듈에서 기억해 항목 탭이 화면에 없어도 닫는다). 여러 개를 지울 때 이어 받는 순서도 같은 모듈(`removeItemChained`)에 두므로, 다른 탭에 갔다 와서 ItemEditor 가 다시 생겨도 어떤 순서로 되돌려도 원래 순서가 된다. 알림 id 는 삭제마다 `nextUndoToastId`(품목 id + 증가 번호)로 새로 만든다. 품목 id 만 쓰면 지우기→되돌리기→바로 다시 지우기에서 sonner 가 닫히는 중인 옛 알림과 새 알림을 함께 지워 두 번째 「되돌리기」가 곧 사라졌다. 2026-12-15 전에는 휴지통은 말없이 지우고 Delete 키만 확인창을 띄웠다 | | `ItemEditor.tsx deleteRowWithUndo` |

코드로만 정해지는 필드: `category`(예 `문서 생성`, `문서 충전`, `구독형`, `Professional Services`, `추가 옵션`), `unitLabel`(건·개월·식·회·`-`), `id`(UUID). 항목 행에서 편집할 수 없다. 출력물에는 나오지 않는다. `category`는 `문서 충전` 규칙과 `docsPaidQty` 계산에, `unitLabel`은 `docsPaidQty` 계산에만 쓰인다.

### 3-4. 기록 탭 (`HistoryEditor.tsx`)

| 요소 | 동작 | 근거 |
|---|---|---|
| `현재 버전 저장` + 메모 입력(Enter 가능) | 스냅샷 저장. 메모 없으면 라벨 `<견적번호> 스냅샷`. 최대 10건, 초과 시 오래된 것부터 삭제 | `:81-110`, `useQuote.ts:533-550` |
| 버전 카드 | 견적번호, 메모, 시각, 항목 수, 합계, 고객사. 호버 시 버튼 노출 | `:119-231` |
| 눈 아이콘 미리보기 | 우측 미리보기를 그 스냅샷으로 교체(편집 내용은 유지). 같은 버튼으로 종료 | `:179-191`, `App.tsx:358-363` |
| `불러오기` | 확인 모달 후 현재 작업을 덮어씀 | `:194-214` |
| 삭제 | 확인 모달 | `:217-226` |
| `전체 삭제` | 확인 모달 후 이력 비움 | `:70-77` |
| `템플릿으로 저장` + 이름 | 이름 필수(빈 값이면 토스트). 최대 10건 | `:236-277`, `useQuote.ts:442-461` |
| 저장된 템플릿 목록 | `적용`(확인 모달, `이어서` 방식으로 `loadPreset`), 삭제 | `:279-354` |

---

## 4. 견적 유형과 표시 모드

견적서 모양을 바꾸는 입력은 서로 다른 필드 3개 + 부가 옵션이다. 이름이 비슷해서 헷갈리기 쉽다.

| 축 | 필드 | 값 | 어디서 바꾸나 | 출력에 미치는 영향 |
|---|---|---|---|---|
| 섹터 | `meta.sector` | `general`(일반 기업용), `public`(정부·공공기관용), `subsidy`(지원사업용) | 항목 탭 상단 3탭 | `subsidy`만 계산식과 출력 구조가 바뀐다. `public`은 빠른 추가 목록만 바꾼다 |
| 견적서 종류(브랜딩) | `meta.brandingMode` | `default`, `public`, `ai`, `onprem` | 옵션 설정 탭 카드 | 제목·PDF/PNG 파일 이름·PDF 정보(메타데이터)·하단 종류(`default`=F2, 나머지=F1)를 정한다. `onprem` 은 표 구성·합계·계산까지 바뀐다(4-3절). 출력 종류는 이 값 하나로 판정한다 |
| 할인열 표시 | `meta.showDiscount` | on/off | 옵션 설정 탭 토글 | 항목 표의 할인율 열, 정가 병기, 요약의 정가·할인 줄 |
| 끝전 절사 | `meta.roundingUnit` | 0/만/십만/백만 | 옵션 설정 탭 | 요약에 `단수 절사` 줄, 합계 |

주의: 사용자가 말하는 "공공용"은 두 곳에 있다. 섹터 `public`(항목 탭, 빠른 추가 목록)과 브랜딩 `public`(옵션 탭, 제목 `공공용 이폼사인 견적서`). 두 값은 서로 연동되지 않는다. 브랜딩을 public으로 해도 섹터는 general로 남는다.

### 4-1. 섹터별 빠른 추가 목록 (`ItemEditor.tsx:263-266`, `:289`, `:312-314`, `:340-375`)

| 섹션 | general·subsidy | public |
|---|---|---|
| 문서(SaaS) | Enterprise 2,000건, 충전형 문서, 구독형 Business, 구독형 Personal, 추가 문서 | 이폼사인 Public 1K 1종 |
| 크레딧 | 유료 옵션 활용 가능 (10만) | 같음 |
| 프리미엄 서비스 | 문서 세팅 3건(100% 할인), 계정 구성 지원(100%), 사용자 교육 1H(100%) | 일반 서식 세팅, 계정설정지원, 사용자 교육 (1H), 카카오톡 브랜딩, SMS 발신 번호 변경, 이메일 발송 주소 변경(전부 정가) |
| 추가 옵션 | 9종 동일 | 9종 동일 |

`public1k`·`setupGeneral` 등 카탈로그 정의는 `constants.ts:60-447`. 섹터를 바꿔도 이미 추가된 품목은 바뀌지 않는다.

### 4-2. 모드별 출력 차이

| 모드 | 조건 | 계산 | 항목 표 | 요약 블록 | 근거 |
|---|---|---|---|---|---|
| 일반 | `sector !== 'subsidy'`, `showDiscount !== false` | `offer = 정가 × (1 − 할인율)`(또는 `offerUnitPrice × qty`). 부가세 = 공급가액 × 세율 | 열: 항목·수량·단가·할인율·금액. 할인 행은 `→ 할인단가`와 `(정가 …)` 병기 | 정가 합계(회색), 할인 금액(빨강 하이라이트 + `%`), 공급가액, 부가세, [단수 절사], 합계 | `useQuote.ts:277-324`, `PreviewPanel.tsx:423-471` |
| 일반, 할인열 숨김 | `showDiscount === false` | 계산 동일 | 할인율 열과 `→`·`(정가)` 병기 없음. 금액은 `offerPrice` | 정가·할인 줄 없음. 공급가액부터 | `PreviewPanel.tsx:51-56`, `:425` |
| 공공(섹터) | `sector === 'public'` | 일반과 동일 | 일반과 동일 | 일반과 동일 | 빠른 추가 목록만 다름 |
| 지원사업 | `sector === 'subsidy'` | `offer = msrp`(행 할인 무시). 부가세 = 정가합계 × 세율. 지원금 = 정가합계 × 지원율. 합계 = 정가합계 + 부가세 − 지원금. 끝전 절사 미적용 | 할인율 열 없음(`showRowDiscount=false`), 정가 그대로. 100% 할인으로 넣은 무료 품목도 정가로 표시된다 | 정가 합계, 부가세, 지원 금액(녹색 하이라이트, 지원금 0이면 줄 없음), 합계 | `useQuote.ts:283-336`, `PreviewPanel.tsx:394-422` |
| 브랜딩 ai | `brandingMode === 'ai'` | | 제목이 `이폼사인 [AI 아이콘] 견적서` | | `PreviewPanel.tsx:253-262` |
| 브랜딩 default | | | `이폼사인 견적서` | | `:263` |
| 브랜딩 public | | | `공공용 이폼사인 견적서` | | `:263` |
| 구축형 | `brandingMode === 'onprem'` | 고객 구분·지원율·끝전 절사를 쓰지 않는다(`quoteCalcOptions`). 「협의 필요」 행은 0원으로 계산해 합계에서 뺀다 | 열: 구분·항목·단위·수량·표준단가·할인율·제안금액. 구분(섹션)별 「① 라이선스(영구)」 행과 소계 행 | 「①+② 합계 (VAT 별도)」, 「총계 (VAT 포함)」. 결제 정보 없음 | `QuotePreviewD.tsx`, `utils/onpremQuote.ts` |
| 결제 정보 | 품목 중 `section==='SaaS'`이고 항목명에 `Enterprise` 포함 | | 좌측 파란 패널에 은행·계좌·예금주·대금지불조건·사업자등록증·통장사본 링크 | | `:75-77`, `:207-236` |
| 직인 | `sealMode` | | `stamped`: 업로드한 이미지(`meta.sealImage`)만. 이미지가 없으면 아무것도 그리지 않고 대표이사명만(2026-12-15 사용자 지시: 가짜 도장 그림 삭제. 편집기는 업로드 칸과 안내 「직인 이미지를 올리면 견적서에 표시됩니다…」를 보인다), `omitted`·`hidden`: 대표이사명 뒤에 회색 점선 네모 「직인 생략」만(`preview/SealOmitMark.tsx`, 52×26px. `.qd-hd-in` 은 너비 52px·높이 0 의 자리 잡이, `.qd-hd-omit` 은 그 위에 절대 위치라 줄 높이 그대로이고 이름 끝에서 10px 떨어진다). 「(인)」 글자는 DOM 에 없다(2026-12-17 사용자 결정: 예전에는 「(인)」 위에 네모를 겹쳐 두 글자가 섞여 읽기 어려웠다. PDF 글자 층에도 「(인)」 0건). 조건은 `previewModel` `showSealOmitMark`(= `sealMode !== 'stamped'`)이고 견적서 종류(일반·공공·AI·구축형)와 상관없이 같다. 3칸 머리는 `.qd-ceo` 줄, 구축형 촘촘한 머리는 대표이사 줄에 그린다. 미리보기·PDF·PNG 가 같은 DOM 을 쓰므로 출력도 같다(PDF 글자 층에 「직인」「생략」이 남는다). 2026-12-16 사용자 지시 「기존 견적서도 날인생략은 온프레미스처럼」으로 일반 견적서의 예전 글자 `(직인 생략)`(`omitted`)·빈칸(`hidden`)을 바꿨다. 시험 `preview/sealOmitMark.test.ts`, 화면 `tools/shot-seal-omit-heads.mjs`, `verify:export` 의 seal 단계 | | `QuotePreviewD.tsx` `renderSeal` |

항목 탭 하단 합계 바도 같은 규칙으로 문구를 바꾼다(지원 금액 vs 할인 금액, `ItemEditor.tsx:446-460`).

![지원사업용 모드 미리보기 (지원율 70%)](app-feature-map/06-mode-subsidy.png)
![정부·공공기관용 섹터의 빠른 추가 목록](app-feature-map/07-mode-public-sector.png)
![브랜딩 공공 견적서](app-feature-map/08-mode-branding-public.png)

실화면 확인값: 항목 5건(정가합계 2,680,000), 지원율 70%에서 부가세 268,000, 지원 금액 -1,876,000, 합계 1,072,000. 계산식과 일치한다.

---

### 4-3. 구축형 견적서 (`brandingMode: 'onprem'`, 2026-12-15)

이폼사인 On-premise(설치형) 영업 견적이다. 정본 코드는 `utils/onpremQuote.ts`(구분별 묶음·소계·한글 금액·유지보수 문구), `hooks/useQuote.ts`(`quoteCalcOptions`, `onpremMetaDefaults`), `components/preview/QuotePreviewD.tsx`(구축형 표·머리 정보), 테스트는 `utils/onpremQuote.test.ts` 와 `hooks/useQuote.test.ts` 이다.

- **머리(촘촘한 머리, 2026-12-15 사용자 결정 A안)**: 구축형은 SaaS 의 3칸 머리 대신 `preview/QuoteHeadCompact.tsx` 를 그린다(선택은 `preview/headLayout.ts` `resolveHeadLayout`, 구축형만 `compact`). 윗줄 = 로고·제목·견적번호/견적일/견적 기한. 그 아래 「라벨: 값」 표 하나 — 첫 줄 프로젝트명(`meta.projectName`, 고객사명과 같은 크기·굵기, 비면 줄째 숨김), 왼쪽 받는 쪽(고객사·담당자) / 오른쪽 공급자(회사·사업자등록번호·대표이사+직인, 주소·연락처, 영업 담당자), 마지막 줄 견적금액(한글+숫자, VAT 포함, 머리에서 유일한 네이비 강조) | 대금지불조건(`meta.paymentTerms`, 기본 「직불, 원청 기준에 따름」). 이 머리면 총계 아래 견적금액 줄은 그리지 않는다(같은 값 두 번 금지). 머리 높이는 SaaS 3칸 머리보다 40% 이상 낮아야 한다(verify-onprem 검사). SaaS(일반·공공·AI) 머리는 바꾸지 않았다. 개발 서버에서만 `?qdHeader=compact|classic` 로 두 머리를 같은 데이터로 비교한다(`tools/measure-head-fit.mjs`).
- **비고·구분 참고 문구·인건비**: 구축형 표 끝 열은 비고(품목 `remark`, 여러 줄). 구분 표 아래에 참고 문구(`meta.onpremSectionNotes`, 키가 없으면 라이선스·인건비 기본 문구, 빈 문자열이면 숨김). 인건비 구분에는 열 이름 행(구분·항목·등급·M/M·공급단가·할인율·최종 공급가·비고)이 따로 붙고, 품목 `grade` 가 단위 자리에, M/M(소수 1자리)이 수량 자리에 보인다. 줄 앞 「!」는 빨간 글자(#C62828)로 강조한다(실제 구축형 견적서도 빨간 글자로 강조).
- **표**: 품목 `section` 이 `License`(라이선스(영구))·`ThirdParty`(3rd Party)·`Labor`(인건비)·`Tenant`(테넌트(연간)) 인 품목을 이 순서로 묶는다. 빈 구분은 숨기고 보이는 구분에만 ①②③ 번호를 붙인다. 구분마다 소계 행이 있고, 행이 모두 「협의 필요」인 구분의 소계는 「협의 필요」로 보인다.
- **품목 필드**: `division`(구분 칸: 운영계·개발계·재해복구 등, 직접 입력 가능), `unit`(단위: 4Core·M/M 등), `negotiable`(협의 필요 — 단가 칸은 「-」, 금액 칸은 「협의 필요」, 합계에서 뺀다).
- **빠른 추가**: 항목 탭에서 구축형이면 고객 구분 탭과 SaaS 목록을 숨기고 구축형 목록만 보인다. 「On-premise (4Core)」 운영계·개발계는 표준단가 200,000,000원, 설명에 서버 5종. 나머지(Account·3rd Party·이폼사인 연동 인건비·테넌트)는 이름과 단위만 넣는다. 연동 인건비는 처음부터 「협의 필요」다.
- **참고사항**: 구축형 기본 문구 5문장(`constants.ts` `ONPREM_REFERENCE_NOTES`)과 사용자 기본값 키 `eformsign_custom_reference_notes_onprem`. 요금제 유형 판별은 category `'구축형'` 으로 `onprem` 이 된다. 자리표시자 `{프로젝트명}`·`{무상유지보수기간}`·`{유지보수요율}`·`{연간유지보수비}` 는 저장 문구에 그대로 두고 미리보기·PDF 에서만 바꾼다(`renderReferenceNote`). 연간 유지보수비 = 라이선스 구분 공급가 × 요율이며 합계에는 넣지 않는다. 2026-12-15 부터 유지보수 기본 문구(`ONPREM_MAINTENANCE_NOTE`)에는 연간 금액이 없고, `{연간유지보수비}` 치환은 PR #29 때 저장한 옛 문구·사용자 문구를 위해 남긴다. 옛 기본 문구와 글자 그대로 같은 줄은 불러올 때 새 문구로 바꾼다(`migrateLegacyOnpremNotes`). 요율이 20% 면 기본 문구가 렌더 때만 `ONPREM_MAINTENANCE_NOTE_UPDATE_INCLUDED`(「업데이트·기능 추가 희망 시 … 연 20% 적용」)로 보인다(`buildOnpremNoteVars` 의 `wholeNote`, 고친 문구는 바뀌지 않음).
- **종류 전환·복원 때 참고사항 세트(2026-12-15)**: 종류 버튼·앱 로드 복원·템플릿·기록·저장 견적 불러오기·병합 PDF·기록 미리보기가 모두 `withBrandingNotes`(`referenceNoteSets.ts`)를 거친다. 고치지 않은 SaaS 문구는 구축형 세트로(구축형→다른 종류는 반대로) 바뀌고, 고친 문구는 그대로 두고 기본 정보 탭에서 「구축형 견적서인데 … 문장이 남아 있습니다」 경고가 뜬다(품목이 없어도, `notePlanType`). 구분 표 아래 참고 문구(`onpremSectionNotes`)는 값이 없으면 기본 문구를 쓰므로 경로와 상관없이 맞다. 여러 줄 입력칸은 내용만큼 늘어난다(`AutoGrowTextarea`). 검증 `tools/scenario-onprem-notes.mjs`.
- **저장·초기화**: `projectName` 은 고객 값이라 `RESET_CUSTOMER_META_KEYS` 에 있다(새로고침·초기화에서 비움). 새로고침은 `paymentTerms`·`maintenanceRate`·`freeMaintenanceMonths` 를 유지한다. 초기화는 `maintenanceRate`·`freeMaintenanceMonths` 를 유지하고(`RESET_SETTINGS_META_KEYS`) `paymentTerms` 는 기본값으로 돌린다. 구축형 편집 화면은 고객 구분 배지 대신 「구축형 견적서」를 보이고, 끝전 절사 버튼은 이유 문구와 함께 비활성이다. 항목 행의 두 칸은 「항목 설명 (항목명 아래)」·「비고 칸 (표 오른쪽 끝 열)」으로 찍히는 자리를 이름에 적고, 「!」 강조 도움말은 목록 위에 한 번만 보인다. 견적서 종류를 바꿀 때 새 종류에 맞지 않는 품목이 있으면 「지우고 바꾸기 / 그대로 두고 바꾸기 / 취소」를 묻는다(`src/utils/brandingSwitch.ts`). 예전에 저장한 견적을 불러오면 `onpremMetaDefaults` 가 빈 값을 기본값으로 채운다.
- **저장 검사**: 구축형인데 프로젝트명이 비면 PDF·PNG 저장 전에 「[견적 정보] 구축형 견적서의 프로젝트명을 입력해 주세요.」로 막는다.
- **검증**: `tools/verify-onprem.mjs`(`verify:export` 12번째 단계).

## 5. 품목과 가격 계산

### 5-1. 카테고리(섹션)

`QuoteItem.section`: `SaaS`, `Credit`, `Service`, `Option`(`types.ts:3`). 화면 라벨은 `categoryLabels`로 바꿀 수 있고 기본값은 `constants.ts:15-20`.

| section | 기본 라벨 | 영문 | 미리보기 헤더 색 |
|---|---|---|---|
| SaaS | 문서 | Document | 파랑 |
| Credit | 크레딧 | Credit | 보라 |
| Service | 프리미엄 서비스 | Premium Service | 청록 |
| Option | 추가 옵션 | Additional Options | 호박색 |

미리보기는 품목이 처음 나타난 순서로 섹션을 묶는다(섹션 순서는 고정이 아니라 입력 순서, `PreviewPanel.tsx:297-312`). 라벨 편집값은 `categoryLabels`로 저장되어 새로고침·템플릿에서 유지된다(템플릿·스냅샷에는 포함되지 않는다. `QuotePreset`·`QuoteSnapshot` 타입에 없음).

### 5-2. 기본 품목(빠른 추가 카탈로그) `constants.ts:62-447`

| 키 | 라벨 | 섹션 | 카테고리 | 수량 | 단가 | 할인% | 단위 |
|---|---|---|---|---|---|---|---|
| public1k | 이폼사인 Public 1K | SaaS | 문서 생성 | 1000 | 1,200 | 0 | 건 |
| enterprise2000 | Enterprise 2,000건 | SaaS | 문서 생성 | 2000 | 800 | 0 | 건 |
| additionalDoc | 추가 문서 | SaaS | 문서 생성 | 100 | 800 | 100 | 건 |
| creditDoc | 충전형 문서 | SaaS | 문서 충전 | 100 | 800 | 0 | 건 |
| subscriptionBiz | 구독형 Business | SaaS | 구독형 | 12 | 40,000 | 0 | 개월 |
| subscriptionPersonal | 구독형 Personal | SaaS | 구독형 | 12 | 10,000 | 0 | 개월 |
| credit100k | 유료 옵션 활용 가능 (10만) | Credit | 추가 옵션 | 1 | 100,000 | 0 | - |
| setupGeneral | 일반 서식 세팅 | Service | Professional Services | 1 | 100,000 | 0 | 식 |
| formSetup3Free | 문서 세팅 3건 | Service | 〃 | 3 | 100,000 | 100 | 건 |
| accountSetupFree | 계정 구성 지원 | Service | 〃 | 1 | 1,000,000 | 100 | 회 |
| training1HFree | 사용자 교육 1H | Service | 〃 | 1 | 200,000 | 100 | 회 |
| setupAccount | 계정설정지원 | Service | 〃 | 1 | 1,000,000 | 0 | 식 |
| training1h | 사용자 교육 (1H) | Service | 〃 | 1 | 500,000 | 0 | 회 |
| brandingKakao | 카카오톡 브랜딩 | Service | 〃 | 1 | 500,000 | 0 | 식 |
| brandingSms | SMS 발신 번호 변경 | Service | 〃 | 1 | 500,000 | 0 | 식 |
| brandingEmail | 이메일 발송 주소 변경 | Service | 〃 | 1 | 1,000,000 | 0 | 식 |
| addOnSmsAlert | SMS 알림 (국외) | Option | 추가 옵션 | 1 | 100 | 0 | 건 |
| addOnSmsEmailAuth | SMS 이메일 인증 | Option | 〃 | 1 | 20 | 0 | 건 |
| addOnPersonalAuth | 개인 인증 (통신사/PASS) | Option | 〃 | 1 | 50 | 0 | 건 |
| addOnCorpAuth | 법인 인증 서비스 | Option | 〃 | 1 | 50 | 0 | 건 |
| addOnTimestamp | 타임스탬프 | Option | 〃 | 1 | 500 | 0 | 건 |
| addOnEdocStorage | 공인전자문서보관소 | Option | 〃 | 1 | 100 | 0 | 건 |
| addOnKakaoBrand | 카카오톡 브랜딩 (발송) | Option | 〃 | 1 | 500,000 | 0 | 건 |
| addOnSmsCallerId | SMS 발신번호 (발송) | Option | 〃 | 1 | 500,000 | 0 | 건 |
| addOnEmailFrom | 이메일 발송주소 (발송) | Option | 〃 | 1 | 1,000,000 | 0 | 건 |

품목마다 비고 기본 문구(`notes`)가 들어 있다. 문구는 `constants.ts` 해당 항목에서 확인한다. WORKLOG(2025-11-21)에 타임스탬프 단가가 30으로 적혀 있으나 현재 코드는 500이다.

### 5-3. 단가·할인 규칙

- 정가 `msrp = parseNum(unitPrice) × parseNum(qty)`(`useQuote.ts:277-282`). 문자열 단가는 0으로 계산된다.
- 할인: 지원사업용이면 `offer = msrp`. 아니면 `offerUnitPrice`가 숫자이고 `unitPrice > 0`이면 `offer = offerUnitPrice × qty`(반올림 오차 방지). 그 외는 `offer = round(msrp × (1 − 할인율/100))`(`:285-292`).
- 할인단가 ↔ 할인율 연동은 `SortableItemRow`에서 양방향(3-3절).
- 충전형 문서(`category === '문서 충전'`): 수량 10 이하 1,000원, 11 이상 800원, 최대 3,000건(`SortableItemRow.tsx:165-171`). 이 자동 규칙은 수량 입력 시에만 작동하고, 품목을 처음 추가할 때 단가는 800이다(수량 100).
- 미리보기의 `→ 할인단가` 표시는 `offerUnitPrice`를 쓰지 않고 `round(unitPrice × (1 − 할인율/100))`로 다시 계산한다(`PreviewPanel.tsx:355`). 할인단가를 직접 입력해 소수 오차가 있는 경우 `금액`(`offerPrice`)과 `→` 표시 단가가 어긋날 수 있다.

### 5-4. 합계 계산 `calculateQuote` (`hooks/useQuote.ts:268-375`)

| 값 | 일반 | 지원사업 |
|---|---|---|
| `msrpSum` | 정가 합 | 같음 |
| `offerSum`(= `supplyPriceSum`) | 행 offer 합 | `msrpSum` |
| `vat` | `round(offerSum × vatRate/100)` | `round(msrpSum × vatRate/100)` |
| `subsidyAmount` | 0 | `round(msrpSum × subsidyRate/100)`, 지원율 0~100 clamp |
| `grand` | `offerSum + vat` | `msrpSum + vat − subsidyAmount` |
| `discountAmount` | `msrpSum − offerSum`(절사와 무관) | 같음(0) |
| `totalDiscountPct` | `(1 − offerSum/msrpSum) × 100` | 지원율 |
| `docsPaidQty`·`perDocPaid` | SaaS이고 단위에 `건` 또는 카테고리에 `문서` 포함, 할인 100% 미만인 행의 수량 합과 문서당 단가 | 같음. 현재 UI·출력에서 쓰이지 않는다 |

- 세율 `vatRate`: 기본 10, UI에서 바꿀 수 없다(`useQuote.ts:124`, 입력칸 없음).
- 끝전 절사(`:342-353`): 지원사업이 아니고 단위 > 0이고 `grand >= 단위`일 때 `floor(grand/단위) × 단위`. `roundingCut = 절사 전 − 절사 후`. 공급가액·부가세는 절사 전 값 유지, 합계에서만 차감. 요약 표시는 `공급가액 + 부가세 − 단수 절사 = 합계`.
- 호출 위치: `useQuote`의 `useMemo`(`:434-440`), 스냅샷 미리보기와 병합 패널은 `App.tsx`에서 각자 `calculateQuote`를 다시 호출한다(`:361`, `:396`, `:434`).
- 금액 표기: `utils/formatters.ts` `toKRW`(`1,234원`), `nf`(`Intl.NumberFormat('ko-KR')`).

---

## 6. 견적번호와 날짜

| 항목 | 규칙 | 근거 |
|---|---|---|
| 견적번호 형식 | `FORCS-EFS-{이니셜}-{YYYYMMDD}{순번}`. 이니셜은 대문자, 빈 값이면 `AA`. 순번은 숫자만 최대 6자리, 패딩 없음, 날짜 뒤에 바로 붙는다 | `useQuote.ts:51-65` |
| 자동 갱신 | `contactInitials`·`quoteDate`·`issueSequence` 변경 시 재생성(편집기 `applyMetaPatch`와 `useQuote` effect 2중). 이니셜과 순번이 둘 다 비면 생성하지 않는다(초기화 직후 빈 값 유지) | `BasicInfoEditor.tsx:61-80`, `useQuote.ts:419-428` |
| 미리보기 폴백 | 번호가 비면 `FORCS-EFS-XX-0000000` 표시 | `PreviewPanel.tsx:268` |
| 견적일자 | `meta.quoteDate`, `YYYY-MM-DD`. 오늘은 로컬 날짜(`getLocalToday`). UTC `toISOString`은 KST 자정~9시에 하루 어긋나서 쓰지 않는다 | `useQuote.ts:67-73` |
| 견적일 표시 | `2026-10-23 (금)` 요일 병기(요일은 작은 회색) | `PreviewPanel.tsx:64-73`, `:276` |
| 견적 기한 | `addMonthsLocal(quoteDate, validityMonths)`. 기본 1개월, 버튼 1·2·3·6. 월말 초과는 말일로 clamp(01-31 + 1개월 = 02-28/29). 미리보기 제목 옆에 `(견적일로부터 N개월)` | `useQuote.ts:93-100`, `PreviewPanel.tsx:60-61`, `:279-280` |
| 유효기간(일) `validityDays` | 기본 30(빈 meta는 0). 현재 미리보기·PDF 어디에도 쓰이지 않는다(죽은 `QuotePDFDocument`만 사용). `applyPresetAsNew`가 이 값을 기본값으로 되돌린다 | `useQuote.ts:107`, `:154`, `:520` |
| 파일명 날짜 | 병합 PDF·CSV는 `getLocalToday()`. 단일 PDF 파일명은 `meta.quoteDate` | `App.tsx:179`, `:193`, `:229` |

---

## 7. 참조사항

- 데이터: `meta.referenceNotes: string[]`. 미리보기 하단 `참고사항` 박스에 번호를 붙여 줄별로 표시(`PreviewPanel.tsx:493-510`). 빈 줄(공백뿐)은 출력에서 빠지고 번호는 원 배열 인덱스 기준으로 매겨진다(`:499-507`).
- 편집(`BasicInfoEditor.tsx:386-477`): 줄마다 textarea 2행, 드래그 정렬, 삭제, `새 항목 추가`, `기본값 불러오기`, `기본값으로 저장`.
  - `기본값으로 저장`: 현재 문구를 `localStorage['eformsign_custom_reference_notes']`에 저장하고 `alert`(토스트 아님).
  - `기본값 불러오기`: 위 키가 있으면 그 값, 없으면 `DEFAULT_REFERENCE_NOTES`(`constants.ts:450-459`)로 현재 문구를 통째로 교체. 파싱 실패 처리 없음.
- 자리표시자: `{고객사명}`(정본)과 `{customerName}`(구 표기). `utils/referenceNotes.ts`. 렌더 시 `renderReferenceNote`가 전부 고객사명으로 치환하고 고객사명이 비면 `고객사`로 대체(`:11-18`). 편집칸에는 치환 전 원문이 나오고 아래에 `{고객사명} → 고객사명으로 표시: …` 힌트가 붙는다(`BasicInfoEditor.tsx:545-550`, `:585-589`).
- 기본 문구 두 벌이 있다.
  - 앱 시작·템플릿용 `createDefaultMeta` / `ensureMetaDefaults`: 첫 문구 `본 견적은 『{customerName}의 전자계약 플랫폼 eformsign 도입』…`, 8개(`useQuote.ts:129-138`, `:231-240`).
  - 초기화·`기본값 불러오기` 용 `DEFAULT_REFERENCE_NOTES`: 첫 문구 `『{고객사명}의 전자계약 서비스 eformsign 도입』`, 8개, 문구 순서·일부 어휘가 다르다(`constants.ts:450-459`). `플랫폼` vs `서비스`, 5번·6번 순서, 개행 `\n` 포함 여부.
- 구제: 구 편집기가 고객사명을 굳혀 버린 첫 문구를 자리표시자로 되돌린다(`restoreCustomerPlaceholder`). 적용 경로: 저장 견적 불러오기(`App.tsx:213-217`), `ensureMetaDefaults`(앱 로드·템플릿·이력, `useQuote.ts:250-252`), `기본값 불러오기`. 자세한 규칙은 `skills/quote-builder-state-flow/SKILL.md` 5절.
- 출력 영향: 참조사항은 미리보기와 PDF 모두에 나온다. `white-space: pre-wrap`이므로 문구 안 `\n`이 줄바꿈이 된다.

---

## 8. 저장과 불러오기

### 8-1. localStorage 키

| 키 | 내용 | 읽는 곳 | 쓰는 곳 | 비고 |
|---|---|---|---|---|
| `eformsign_quote_simple_contacts_v2_ascii` (`DATA_KEY`) | `{meta, items, presets, history, categoryLabels}` 자동 저장본. 직인 이미지 base64 포함 | `useQuote.ts:386-399`(앱 로드) | `:401-417`(변경 300ms 후), 삭제 `:496` | 구 키 `eformsign_quote_simple`도 읽는다. 초기화가 키를 지워도 같은 틱 뒤 effect가 다시 쓴다 |
| `eq_saved_quotes` | 저장 견적(멀티 견적) 배열, 최대 50건(`SAVED_QUOTES_LIMIT`) | `utils/savedQuotesStorage.ts` `loadFromStorage`(형식 검증 통과분만) | `commitSavedQuotes`(쓰기 직전 저장소를 다시 읽고, 쓰기에 성공했을 때만 `ok`), 훅은 `hooks/useSavedQuotes.ts` | 저장소에 먼저 쓰고 성공했을 때만 화면 목록을 바꾼다. 50건이 차면 가장 오래된 것을 지우지 않고 `saveQuote`가 `{ ok: false, reason: 'full' }`을 돌려주며, 용량 초과(`QuotaExceededError`)면 `reason: 'storage'`다. 두 경우 모두 목록이 그대로이고 `quote_save` 사용 기록도 남기지 않는다. `App.tsx` `handleSaveCurrentQuote`가 `SAVE_FULL_MESSAGE`·`SAVE_STORAGE_FAIL_MESSAGE` 오류 토스트를 띄우고 `false`를 돌려주며, 패널은 입력한 이름을 지우지 않는다. 이름 변경·삭제도 쓰기 실패 시 `{ ok: false }`를 돌려주고 목록을 바꾸지 않는다. 다른 탭의 변경은 `storage` 이벤트로 따라간다. 직인 이미지(base64, 최대 약 667KB)가 저장 견적마다 복사되므로 공간을 많이 쓴다 |
| `eformsign_quote_onboarding_completed` | `'true'`면 투어 자동 시작 안 함 | `OnboardingTour.tsx:247-249` | `:181` | `사용가이드` 버튼이 지우고 다시 시작 |
| `eformsign_custom_reference_notes` | 사용자 지정 참조사항 기본값 배열 | `BasicInfoEditor.tsx:445` | `:463` | |
| `eformsign_quote_temp_save` | (삭제된 키) 옛 헤더 `임시저장` 버튼이 `{meta(직인 이미지 base64 포함), items, categoryLabels, savedAt}`를 쓰던 곳 | 없음 | 없음. 앱 로드 때 `utils/legacyStorageCleanup.ts` `removeLegacyStorageKeys`가 지운다(`useQuote.ts` 로드 effect) | 2026-12-15 버튼 삭제. 읽는 코드가 없어 다시 불러올 수 없었고, 같은 내용은 자동 저장(`DATA_KEY`)이 이미 보관한다. 남은 키는 저장 공간만 차지해 지운다(키가 없거나 저장소가 막혀도 오류 없음) |
| `eformsign_quote_ui_v2_ascii` (`UI_KEY`) | 정의만 있고 사용 없음 | | | 죽은 상수 |
| Supabase 세션 키 | `persistSession: true`로 Supabase가 관리 | | | |

화면 확인: 실행 중 `eformsign_quote_onboarding_completed`, `eformsign_quote_simple_contacts_v2_ascii` 두 키만 있었다.

### 8-2. 저장 계층 3종과 역할

| 계층 | 위치 | 용량 | 용도 | 이름 |
|---|---|---|---|---|
| 자동 저장 | `DATA_KEY` | 현재 작업 1건 | 새로고침 복원 | 없음 |
| 템플릿(`presets`) | `DATA_KEY` 안 | 10건 | 자주 쓰는 양식을 시작점으로 | 이름 필수 |
| 이력(`history`) | `DATA_KEY` 안(앱 로드 때 각 스냅샷 품목을 `normalizeItems` 로 정리: 옛 구분 「DR」→「재해복구」) | 10건 | 작업 중 버전 비교·복원 | 메모 선택 |
| 저장 견적(`SavedQuote`) | `eq_saved_quotes` | 50건 | 여러 견적을 모아 병합 PDF | 이름 필수 |

템플릿·이력은 `meta`와 `items`와 합계 요약만 저장한다. `categoryLabels`는 저장하지 않는다(`types.ts:96-120`).

### 8-3. 경로별 유지·비움 표

범례: 유지 = 이전 값이 그대로 남음. 비움 = 빈 값/기본값. 복원 = 저장본에서 가져옴.

| 경로 | 진입점 | meta 담당자(9필드)¹ | meta 고객사(4필드)² | 견적일자·견적번호 | meta 설정(섹터·브랜딩·할인·절사·직인·링크·참조사항) | items | presets | history | categoryLabels | savedQuotes |
|---|---|---|---|---|---|---|---|---|---|---|
| 앱 로드·새로고침 | `useQuote.ts:386-399` → `normalizeRestoredMeta`(저장본을 복원했으면 이어 도는 품목 없는 `ensureMetaDefaults` 는 건너뛴다. `restoredOnMountRef`. 건너뛰지 않으면 참고사항 세트 판정이 「품목 없음=충전형」으로 뒤집힌다) | 복원 | 비움 | 일자 = 오늘, 번호 = 이니셜·순번으로 재계산 | 복원(없는 필드는 `ensureMetaDefaults`) | 복원 | 복원 | 복원 | 복원 | 별도 키라 영향 없음 |
| 초기화 버튼(확인 모달) | `App.tsx:260-270` → `resetQuote` → `buildResetMeta` | 유지 | 비움 | 일자 = 오늘, 번호·순번 비움 | `RESET_SETTINGS_META_KEYS`(견적서 종류·직인 모드·이미지·크기·위치·할인율 열·구축형 유지보수·링크)는 유지, 참조사항은 그 종류의 기본 문구, 나머지(섹터·지원율·끝전 절사·대금지불조건·제목)는 `createEmptyMeta` 기본값 (2026-12-15 변경) | 비움 | 유지 | 비움 | 유지 | 유지 |
| 템플릿 이어서 작성(옵션 탭 모달·기록 탭 `적용`) | `applyPreset` | 템플릿 값 | 템플릿 값 | 템플릿 값 | 템플릿 값 | 템플릿 값 | 유지 | 유지 | 유지 | 유지 |
| 템플릿 새로 작성 | `applyPresetAsNew` | 템플릿 값 | 템플릿 값(비우지 않음) | 일자 = 오늘, 번호 = 비움, 순번 비움, `validityDays` = 30 | 템플릿 값(`validityMonths`는 템플릿 값 유지) | 템플릿 값 | 유지 | 유지 | 유지 | 유지 |
| 이력 불러오기 | `restoreSnapshot` | 스냅샷 값 | 스냅샷 값 | 스냅샷 값 | 스냅샷 값 | 스냅샷 값 | 유지 | 유지 | 유지 | 유지 |
| 이력 미리보기 | `setPreviewSnapshot` | 변경 없음 | | | | | | | | 미리보기와 PDF 숨은 패널만 스냅샷으로 교체. 편집 데이터는 그대로 |
| 저장 견적 불러오기 | `App.tsx:210-223` | 저장본 값 | 저장본 값 | 저장본 값 | 저장본 값(`ensureMetaDefaults` 미적용) | 저장본 값 | 유지 | 유지 | 유지 | 유지 |
| 템플릿 삭제·이력 삭제·전체 삭제 | 각 버튼 | 변경 없음 | | | | 변경 없음 | 해당 항목만 | 해당 항목만 | | |

¹ 담당자 9필드 `RESET_PRESERVED_META_KEYS`: `contactInitials`, `contactName`, `contactTitle`, `contactDirect`, `contactMobile`, `contactEmail`, `salesManager`, `salesEmail`, `salesContact`(`useQuote.ts:186-196`).
² 고객사 4필드 `RESET_CUSTOMER_META_KEYS`: `customerName`, `customerManager`, `customerEmail`, `customerContact`(`:199-204`).

표에서 비직관적인 점:

- 저장 견적 불러오기는 `ensureMetaDefaults`를 거치지 않는다. 옛 저장본에 `validityMonths`가 없으면 미리보기가 1개월로 폴백한다. 구 `aiBranding` 불리언 필드도 변환되지 않는다.
- 초기화는 2026-12-15부터 직인(이미지·크기·위치)·링크·견적서 종류·할인율 열·구축형 유지보수를 남긴다(`RESET_SETTINGS_META_KEYS`). 섹터·지원율·끝전 절사·대금지불조건·제목은 기본값으로 돌아간다(절사는 섹터에 따라 적용 여부가 달라서 섹터와 함께 비운다 — 지원사업용에서 무시되던 절사가 초기화 뒤 적용되던 문제, 같은 날 수정). 그 전에는 담당자 정보만 남았다. `localStorage.removeItem(DATA_KEY)`를 호출하지만 상태가 바뀌어 저장 effect가 곧 빈 상태를 다시 쓴다.
- 템플릿 새로 작성은 고객사 정보를 비우지 않는다. 앱 로드·초기화와 다르다. `SKILL.md`는 "의도된 동작이므로 요구를 먼저 확인"이라고 적었다.
- `meta.supplier`는 `ensureMetaDefaults`가 항상 `SUPPLIER_PROFILE.companyName`으로 덮는다(`useQuote.ts:243`).

---

## 9. 출력과 내보내기

### 9-1. 출력 경로 요약

| 출력 | UI 진입점 | 코드 | 상태 |
|---|---|---|---|
| 화면 미리보기 | 우측 패널, 헤더 `미리보기` 토글 | `PreviewPanel` | 사용 중 |
| PDF 단일 | 헤더 `PDF` 버튼 | `App.tsx:189-195` → `utils/exportPdf.ts:250-446` `exportToPdf` | 사용 중 |
| 병합 PDF | 헤더 `멀티 견적` → 패널 `N개 병합 PDF` | `App.tsx:225-243` → `exportPdf.ts:559-629` `exportMergedPdf` | 사용 중 |
| 브라우저 인쇄 | `Ctrl+P` | `index.css:57-120` | 버튼 없음, 단축키만 |
| 이미지(PNG) | 헤더 `PNG` 버튼(main PR #4) | `App.tsx` → `exportPdf.ts` `exportToImage` | 사용 중. 성공하면 `png_export` 사용 기록 |
| CSV | 없음 | — | UI 진입점이 없어 main PR #14 에서 삭제(`handleExportCSV`·`SummaryBar`·`exportUtils.ts`) |
| react-pdf PDF | 없음 | — | 참조되는 곳이 없어 main 에서 삭제(`downloadPdf.ts`·`QuotePDFDocument.tsx`·`@react-pdf/renderer`) |

### 9-2. 단일 PDF (`exportPdf.ts:250-446`)

- 대상: `#pdf-preview-panel` 안의 `PreviewPanel`(화면 밖에 항상 렌더, 297mm 폭). 미리보기 패널에 스냅샷을 켜 두면 그 스냅샷이 PDF로 나간다(`App.tsx:392-401`, 9-5절).
- 순서: 필수 입력 검증(`ensureValid`) → 파일명 생성 → 저장 위치 대화상자(`showSaveFilePicker`, 사용자 활성화 5초 안) → 폰트 로드 → CSS scale 리셋 → 텍스트·링크 좌표 추출 → `html2canvas` 캡처 → JPEG 변환 → jsPDF 조립 → 저장.
- 페이지: A4 세로 1장(`orientation:'p'`, `format:'a4'`). 297mm 폭 요소를 비율 유지로 206mm 폭(여백 2mm)에 줄여 상단 정렬로 넣는다(`:18-77`). 내용이 길어도 페이지를 나누지 않고 한 장에 줄여 넣는다.
- 이미지: `html2canvas` scale 2, 배경 흰색, JPEG 품질 0.95(`:350-361`, `:380`).
- 텍스트 레이어: DOM 텍스트를 줄 단위로 추출(`textExtractor.ts`)해 흰색·불투명도 0.01로 PDF에 얹는다. 검색·복사용이다. 글꼴은 `NanumSquare` 정규·볼드(`fontLoader.ts`가 jsdelivr에서 TTF를 받아 jsPDF에 등록, 굵기 600 이상이면 볼드). `window.__PDF_DEBUG_OCR__ = true`면 빨간 글씨로 보인다(`:34-38`).
- baseline 보정: `html2canvasMetrics.ts`가 Tailwind preflight의 `img{display:block}` 때문에 글자가 아래로 밀리는 문제를 캡처 동안만 막는다. 캡처와 텍스트 추출이 같은 CSS 상태여야 한다.
- 링크: 클래스 `pdf-target-link`가 붙은 `<a>`(사업자등록증, 통장사본)만 클릭 영역으로 PDF에 넣는다(`:176-223`). 다른 링크는 넣지 않는다.
- 저장: 파일 선택 API가 있으면 그 파일에 쓰고, 없거나 실패하면 `downloadjs`로 내려받는다.
- 폰트 로드 실패(`fontLoader.ts:46-58`): jsdelivr 접속이 안 되면 `폰트 로딩 실패` 오류로 PDF 전체가 실패한다(토스트 `PDF 저장 중 오류가 발생했습니다.`).
- 파일명(`App.tsx`): `이폼사인_{공공용|일반용|구축형} 견적서_{고객사}_{견적일}_{영업담당자}.pdf`. `공공용`은 `brandingMode === 'public'`, `구축형`은 `'onprem'` 일 때이고 `ai`와 `default`는 `일반용`이다. 각 값에서 `/ \ : * ? " < > |`를 `_`로 바꾸고, 최종 파일명에서는 괄호도 `_`로 바꾼다.
- 토스트: `PDF 생성 중... (폰트 로딩)` → `(이미지 캡처)` → `(PDF 변환)` → `(텍스트 레이어)` → `PDF가 저장되었습니다. (검색 가능)` 또는 `다운로드 폴더에 저장되었습니다.`

### 9-3. 병합 PDF

- 무엇을 병합하나: 멀티 견적 패널(`SavedQuotesPanel`)에서 체크한 저장 견적(`eq_saved_quotes`)을 체크한 순서대로, 견적 1건 = A4 세로 1장. 현재 편집 중인 견적은 포함되지 않는다(먼저 `저장`해야 한다).
- 첨부 파일은 없다. 사업자등록증·통장사본은 각 페이지 안의 링크일 뿐 PDF를 합치지 않는다.
- 방식: 숨은 `#pdf-merge-panel`의 데이터를 견적마다 교체하고 2프레임 + 150ms 기다린 뒤 단일 PDF와 같은 함수 `capturePageIntoPdf`로 이미지 + 텍스트 레이어 + 링크를 넣는다(`:454-549`, `:594-609`). 검증(`ensureValid`)은 하지 않는다.
- 카테고리 라벨은 각 견적이 아닌 현재 앱의 `categoryLabels`를 쓴다(`App.tsx:435`).
- 파일명: `이폼사인_병합견적서_{N}건_{YYYY-MM-DD}.pdf`(`App.tsx:230`). 성공하면 패널이 닫힌다.
- 패널 기능: 현재 견적 저장(이름 필수. 브라우저 저장 공간이 가득 차 실패하면 오류 토스트를 띄우고 목록에 넣지 않으며 이름 입력을 남긴다, 8-1절), 목록(이름·고객사·저장일·합계·항목 수), 선택 번호 배지, 페이지 순서 미리보기, 불러오기(인라인 확인), 삭제(인라인 확인), `닫기`.

![멀티 견적 패널](app-feature-map/05-modal-saved-quotes.png)

### 9-4. 이미지·CSV(2026-12-03 갱신: PNG 는 헤더 버튼이 생겼고 CSV 코드는 삭제됐다. 아래는 2026-10-23 당시 기록)

- 이미지: `#preview-panel`을 `html2canvas` scale 2로 찍어 PNG. 파일명 `견적서_{고객사|draft}.png`.
- CSV: BOM 포함 UTF-8, 열 `섹션, 항목명, 수량, 단가, 금액, 할인율, 제안가, 비고`. 파일명 `견적서_{고객사|draft}_{YYYY-MM-DD}.csv`. 비고에 HTML 태그가 그대로 들어간다. 지원사업용 모드의 지원금·절사는 반영하지 않는다.
- 둘 다 `ensureValid` 후 실행되지만 호출하는 버튼이 없다. 복구하려면 `Header.tsx`에 버튼을 렌더해야 한다.

### 9-5. 출력 관련 함정

- 기록 탭에서 스냅샷 미리보기를 켠 채 `PDF`를 누르면 스냅샷 내용이 PDF가 된다. 그러나 검증은 현재 편집 중인 `meta`·`items`로 하고 파일명도 현재 `meta`의 고객사·견적일·담당자를 쓴다(`App.tsx:116-140`, `:189-195`, `:392-401`). 파일명과 내용이 어긋날 수 있다.
- 글꼴: 화면·이미지는 CSS `NanumSquare`(jsdelivr `@import`, `index.css:1`) → `Noto Sans KR`(Google Fonts, `index.html`) 순이다. 텍스트 레이어는 jsPDF에 등록한 NanumSquare만 쓴다. 디자인 모드가 다른 글꼴을 쓰면 이미지와 텍스트 레이어의 글자 폭이 달라져 선택 영역이 어긋난다.
- 두 개의 `PreviewPanel` 인스턴스가 같은 `id`(`preview-panel`)를 가진다. 화면용과 숨은 PDF용이 모두 `PreviewPanel` 내부의 `id="preview-panel"`을 쓴다(`PreviewPanel.tsx:80`). `exportToImage`는 `getElementById('preview-panel')`이라 첫 번째(화면용, 배율이 적용된 것)를 잡는다. 인쇄 CSS도 같은 id에 의존한다.

![PDF 버튼이 있는 헤더와 미리보기](app-feature-map/03-tab-items.png)

---

## 10. AI 기능

- 앱에는 AI 모델을 호출하는 기능이 없다. `grep`으로 `gemini`, `openai`, `anthropic`을 찾아도 `vite.config.ts`의 `define`뿐이다.
- 화면의 "AI"는 브랜딩 모드 이름이다: 옵션 탭 `AI 견적서 / AI 초거대 지원과제`, 미리보기 제목 `이폼사인 [AI 아이콘] 견적서`, 에셋 `public/ai-icon.png`. 기본 브랜딩 모드이다.
- 잔재: `vite.config.ts:13-16`이 `process.env.API_KEY`와 `process.env.GEMINI_API_KEY`에 `.env`의 `GEMINI_API_KEY`를 번들에 주입하도록 정의돼 있다. 코드에서 사용하는 곳은 없다. AI Studio 템플릿에서 온 것으로 보이며, 키가 설정된 상태에서 코드가 이 값을 참조하면 클라이언트 번들에 노출된다. `index.html:11-18`의 importmap(`aistudiocdn.com`)과 `README.md`(`Run and deploy your AI Studio app`)도 같은 잔재다. `metadata.json`은 AI Studio 메타 파일이다.

---

## 11. 서버 API (`api/`)

| 엔드포인트 | 파일 | 용도 | 호출 |
|---|---|---|---|
| `/api/keep-alive` | `api/keep-alive.js` | Supabase 무료 플랜 자동 정지 방지. `_keepalive` 테이블을 select 하여 프로젝트를 깨운다(테이블 없어도 성공). 응답 `{ok, ts, note}` | `vercel.json` cron `0 0 */5 * *`(5일마다). 앱 코드에서는 호출하지 않는다 |

환경변수는 `SUPABASE_URL` 또는 `VITE_SUPABASE_URL`, `SUPABASE_ANON_KEY` 또는 `VITE_SUPABASE_ANON_KEY`. 없으면 500.
견적 계산·저장·PDF는 모두 브라우저에서 끝난다. 서버 API는 이것 하나다.

---

## 12. 온보딩과 가이드, 기타 UI

| 요소 | 내용 | 근거 |
|---|---|---|
| 투어 | `react-joyride` 8스텝: 환영 → 작업 단계(탭 4개 설명) → 기본 정보 → 항목(고객 구분·충전형 단가·할인단가/할인율·단가 글자·비고 서식·지원사업) → 실시간 미리보기 → 저장과 내보내기 → 멀티 견적(`data-tour="multi-quote"`, 헤더 멀티 견적 버튼) → 완료. 첫 방문 1초 뒤 자동 시작, 헤더 `사용가이드`로 재시작(완료 키를 지움). 2번째 스텝에서 다음을 누르면 basic, 3번째 스텝에서 다음을 누르면 items 탭으로 자동 이동(되돌리면 basic). 검사 `node tools/verify-onboarding-tour.mjs --base http://localhost:3001`(1366x768에서 단계 순서·대상·말풍선 화면 안·탭 전환·완료 키, 단계별 화면 저장. 로컬에 playwright-core 가 없으면 `PLAYWRIGHT_CORE` 로 위치를 준다) | `OnboardingTour.tsx`, `App.tsx:52-70`, `Header.tsx`(`data-tour`) |
| 투어 문구 | 2026-12-15 현재 기능에 맞춰 다시 씀. 저장과 내보내기 스텝은 PDF(▾ 저장 방식 기억)·PNG·필수 항목 확인·초기화·미리보기를 설명한다(`임시저장` 버튼은 2026-12-15 삭제). 멀티 견적 스텝은 50개 한도·가득 참/저장 공간 부족 안내·검색·페이지 순서·병합 PDF, 미리보기 스텝은 요약 할인율의 크레딧 제외와 결제 정보 Enterprise 조건, 완료 스텝은 사용 기록 안내(`UsageNotice` 와 같은 문구). 기능이 바뀌면 이 문구와 검사의 기대 제목(`EXPECTED`)도 함께 고친다 | `OnboardingTour.tsx` |
| 토스트 | `sonner`, 상단 중앙, `richColors`. 저장·삭제·추가·오류 알림 전부 | `App.tsx:322` |
| 확인 모달 | `ConfirmModal`(Esc로 닫기, 파괴적 동작은 빨강, 가운데 보조 버튼 선택). 사용처: 초기화, 견적서 종류 변경(맞지 않는 품목), 같은 이름 템플릿 저장(덮어쓰기/새로 저장), 참고사항 문구 불러오기, 템플릿·이력 삭제·불러오기. 모든 창(확인창·항목 라벨 편집·템플릿 불러오기·멀티 견적)은 `useModalDialog` 로 Esc 닫기·Tab 가두기·닫으면 초점 복귀·`role=dialog`/`aria-modal`/제목 연결을 공유한다. Esc 는 버블 단계에서 받아 창 안 요소가 먼저 쓴 Esc(preventDefault)는 건너뛴다(멀티 견적 검색칸: 첫 Esc 는 검색어만 지운다). 테스트 `useModalDialog.test.tsx` | `components/ConfirmModal.tsx`, `App.tsx:82-113` |
| 항목 라벨 편집 모달 | 3-3절 | |
| 템플릿 불러오기 모달 | 3-1절 | |
| 멀티 견적 패널 | 9-3절 | |
| 헤더 버튼 | 왼쪽 `사용가이드`, 오른쪽 사용자 칩(`로그아웃`) 다음 `미리보기` 스위치, `초기화`, `멀티 견적`, `PNG`, `PDF`(+▾ 저장 방식 메뉴). `임시저장` 버튼은 2026-12-15 삭제(읽는 화면이 없었다. 8-1절). 검사 `node tools/verify-header-buttons.mjs --base http://localhost:<port>`(버튼 순서·「임시저장」 글자 없음·옛 키 삭제·버튼이 헤더 안에 들어오는지, 헤더 화면 저장) | `Header.tsx` |
| 헤더 반응형 | 헤더 폭에 따라 버튼 라벨을 숨긴다(380·500·580·650·720px 기준) | `Header.tsx:47-53` |
| 단축키 | `Ctrl+D` 행 복제, `Delete` 행 삭제(항목 탭), `Esc` 모달 닫기 | `ItemEditor.tsx:80-100` |
| `alert` | `기본값으로 저장` 한 곳만 `window.alert` 사용 | `BasicInfoEditor.tsx:464` |
| 미리보기 토글 | 헤더 스위치. 꺼지면 편집 영역이 전체 폭 | `Header.tsx:121-134` |

---

## 13. 이미지와 브랜드 자산 (`public/`)

| 파일 | 용도 | 사용처 |
|---|---|---|
| `eformsign-logo.png` | 이폼사인 로고 | `EformsignLogo`(헤더·로그인·미리보기 좌측 상단) |
| `promo-full.png` | 좌측 패널 프로모션 이미지(아래 28%를 음수 마진으로 잘라 가림, 그 자리에 코드 텍스트) | `PreviewPanel.tsx:93` |
| `badges/logo.png` | 인증 배지 묶음 이미지 | `PreviewPanel.tsx:112-116` |
| `forcs-strengths.png` | 하단 FORCS 강점 배너(31년 업력 등) | `PreviewPanel.tsx:516` |
| `ai-icon.png` | AI 아이콘(옵션 카드·미리보기 제목) | `OptionEditor.tsx:81`, `PreviewPanel.tsx:257` |
| `Slogan_Original.png` | 죽은 `QuotePDFDocument`에서만 사용 | |
| 참조 없음 | `ai-slogan.png`, `eformsign-slogan.png`, `forcs-korean-logo.png`, `forcs-logo-only.png`, `market-share-1st.png`, `slogan-full.png`, `badges/` 아래 `aws-qualified.svg`, `csap.png`, `csap.svg`, `gs.svg`, `iso.svg`, `k-innovative.svg`, `logo2.png` | 소스 grep 결과 사용처 없음 |

`src/components/icons/AiIcon.tsx`, `src/components/Icon.tsx`는 아무 데서도 import하지 않는다.

---

## 14. 설정과 환경변수

이름만 적는다. 값은 문서에 쓰지 않는다.

| 이름 | 용도 | 위치 | 비고 |
|---|---|---|---|
| `VITE_SUPABASE_URL` | Supabase 프로젝트 URL | `.env`, Vercel | 없으면 앱 시작 시 오류(`lib/supabaseClient.ts:6-8`) |
| `VITE_SUPABASE_ANON_KEY` | Supabase anon 키 | 같음 | |
| `SUPABASE_URL`, `SUPABASE_ANON_KEY` | 서버리스 keep-alive 우선 변수(없으면 `VITE_` 폴백) | Vercel | 선택 |
| `GEMINI_API_KEY` | `.env`에 존재, 코드 미사용(10절) | `.env` | 잔재. 정리 후보 |
| `import.meta.env.DEV` | bypass-auth 허용 조건 | Vite | |

`.env`, `.env.local`은 로컬에 있고 `.gitignore:27-28`로 추적에서 제외된다. 키 이름은 위 셋.
기타 설정: `vite.config.ts`(포트 3000, `host 0.0.0.0`, vitest `jsdom`·`src/**/*.test.{ts,tsx}`), `.claude/launch.json`(`dev` = `vite --port 3001`, `preview` = 4173), `tailwind.config.js`(폰트 `NanumSquare`), `vercel.json`(cron만). 배포 절차 `DEPLOY.md`, Google 로그인 설정 `GOOGLE_AUTH_SETUP.md`.

---

## 15. 테스트

실행: `npx vitest`(`vite.config.ts`의 `test`, `package.json`에는 `test` 스크립트가 없다).

| 파일 | 검증 |
|---|---|
| `hooks/useQuote.test.ts`(516줄) | `formatSequence`, `buildQuoteNo`, `calculateQuote`(정상·할인·빈 항목·VAT 0%, 지원사업 6케이스, 끝전 절사 10케이스와 세로 합산 항등식), `createDefaultMeta`, `getLocalToday`, `buildResetMeta`, `normalizeRestoredMeta`, 로컬 날짜 헬퍼, 참조사항 자리표시자 구제 |
| `utils/helpers.test.ts` | `parseNum`, `clamp`, `safeParse` |
| `utils/referenceNotes.test.ts` | 치환, 편집용 변환, 구제(구제·비구제·배열 동일 참조) |

없는 검증: 컴포넌트 렌더(PreviewPanel 출력), PDF·이미지 생성, 템플릿·이력·저장 견적 경로, 인증. 출력물 변경은 브라우저로 확인해야 한다.
`src/components/.gates/`, `src/hooks/.gates/`에는 게이트 R25 브라우저 시나리오 리시트 JSON이 있다.

---

## 16. 알려진 함정

코드 주석, `WORKLOG.md`, `SKILL.md`에서 모았다.

1. 날짜는 `getLocalToday()`를 쓴다. `toISOString()`은 KST 자정~9시에 하루 어긋난다(`useQuote.ts:67`, SKILL 4절).
2. "~할 때" 요구는 그 상태에 이르는 모든 경로(초기화, 앱 로드 복원, 새로고침, 템플릿 새로 작성)를 뜻한다. 초기화 버튼만 고쳐 복원 경로를 빠뜨린 전례가 있다(WORKLOG 2026-10-02).
3. UI 상태 흐름을 바꾸면 vitest와 번들 grep만으로 완료하지 않는다. 1440×1000 브라우저 시나리오 + 리시트(게이트 R25)가 필요하다.
4. 표시용 치환 결과를 편집 입력의 value로 쓰지 않는다. 자리표시자가 사라진다(WORKLOG 2026-10-07).
5. `String.replace(문자열)`은 첫 번째만 바꾼다. 다중 치환은 `g` 정규식(`referenceNotes.ts`).
6. 굳은 저장 데이터를 구제할 때는 보수적으로: 기본 첫 문구에서 `고객사` 또는 그 견적의 고객사명일 때만.
7. `QuoteMeta`에 필드를 추가하면 `RESET_PRESERVED_META_KEYS`/`RESET_CUSTOMER_META_KEYS` 분류를 결정한다(SKILL 2절). 저장 견적 불러오기는 `ensureMetaDefaults`를 거치지 않으므로 새 필드는 `undefined`일 수 있다.
8. `bypass-auth`는 DEV에서만. 1024px 미만에서는 편집기와 헤더가 숨겨진다. 온보딩 투어가 첫 방문에 화면을 가린다.
9. html2canvas는 Tailwind preflight `img{display:block}` 때문에 baseline 탐침이 부풀어 글자가 아래로 밀린다. `installFontMetricsFix`를 걷어내거나 캡처·텍스트 추출 시점의 CSS 상태를 다르게 하면 PDF 텍스트 레이어가 어긋난다(`html2canvasMetrics.ts` 머리 주석).
10. PDF 텍스트·링크 좌표는 CSS `transform: scale`의 영향을 받는다. 캡처 구간에서만 scale을 1로 되돌린다(`exportPdf.ts:288-301`). 텍스트 추출을 scale 복원 뒤에 하면 어긋난다.
11. `showSaveFilePicker`는 사용자 활성화 5초 안에 호출해야 한다. 폰트 로딩 같은 무거운 작업보다 먼저 호출한다(`exportPdf.ts:258`).
12. 병합 PDF는 숨은 패널을 데이터 교체 후 2프레임 + 150ms 기다려 찍는다. 렌더가 더 느리면 앞 견적이 찍힐 수 있다.
13. `public/` 이미지는 PDF 캡처에서 `useCORS`로 로드되는 같은 출처 파일이다. 외부 이미지(직인은 data URL)를 쓰면 CORS 영향을 받는다.
14. 초기화 직후 번호: 이니셜과 순번이 모두 비면 견적번호를 자동 생성하지 않는다(`useQuote.ts:422-423`).
15. 구 편집 UI 문구가 코드에 남아 있다. 예: 워터마크는 WORKLOG에 기록됐지만 현재 `PreviewPanel`에 없다(2025-11-24 기록, 현행 코드 확인 결과 없음).
16. 전역 규칙: 이 저장소는 `rayben@forcs.com` 커밋 이메일을 `.githooks/pre-commit`이 강제한다(memory `feedback_vercel_deploy`).

---

## 17. 출력물 영향 매트릭스

디자인 모드 작업자가 빠뜨리면 안 되는 항목이다. "미리보기" = 화면 우측 `#preview-panel`, "PDF" = 숨은 `#pdf-preview-panel`과 `#pdf-merge-panel`의 캡처. 두 곳은 같은 `PreviewPanel` 컴포넌트라 항상 같이 변한다. 위치는 `components/PreviewPanel.tsx` 줄 번호.

### 17-1. 입력 필드

| 기능·필드 | 미리보기 | PDF | 위치와 조건 |
|---|---|---|---|
| `title`, `subtitle` | 없음 | 없음 | 편집칸·출력 모두 없음(타입에만 있음) |
| `brandingMode` | 예 | 예 | 제목 h1(253-263). ai = 아이콘 삽입, public = 앞에 `공공용`. PDF 파일명에도 영향 |
| `quoteNo` | 예 | 예 | 헤더 우측 `견적번호`(267-269), 비면 `FORCS-EFS-XX-0000000` |
| `quoteDate` | 예 | 예 | 날짜 행 왼쪽, 요일 병기(275-277) |
| `validityMonths` | 예 | 예 | `견적 기한` 날짜 + `(견적일로부터 N개월)`(278-281) |
| `validityDays` | 아니오 | 아니오 | 사용 안 함 |
| `customerName` | 예 | 예 | 좌측 `고객사`(177), 비면 `고객사명`. 참조사항 자리표시자 치환(500) |
| `customerManager` | 예(있을 때) | 예 | 좌측 `고객사` 블록(178) |
| `customerEmail`, `customerContact` | 예(있을 때) | 예 | 같은 블록(179-180) |
| `contactName`, `contactTitle` | 예 | 예 | 좌측 `영업 담당자`(188-191), 이름 폴백 `영업 담당자` |
| `contactEmail` | 예 | 예 | 192-196, `@` 없으면 `@forcs.com` 부가, 비면 `sales@forcs.com` |
| `contactMobile`, `contactDirect` | 예(있을 때) | 예 | 197-201, 둘 다 없으면 `02-6188-8200` |
| `contactInitials`, `issueSequence` | 견적번호를 통해 간접 | 간접 | 견적번호 재생성 |
| `salesManager`, `salesEmail`, `salesContact` | 폴백으로만 | 폴백 | 편집칸 없음, 기본 빈 값 |
| `supplier` | 아니오 | 아니오 | 출력은 `SUPPLIER_PROFILE` 고정값 사용 |
| 공급사 정보(상호·주소·사업자번호·이메일·전화·대표이사) | 예 | 예 | 좌측 `공급사`(131-170), `constants.ts` 고정값 |
| `sealMode`, `sealImage`, `sealSize`, `sealOffsetX/Y` | 예 | 예 | 대표이사 줄 옆(141-169) |
| `showDiscount` | 예 | 예 | 항목 표의 할인율 열·`→`·`(정가)`(51-56, 289-293, 354-373), 요약의 정가·할인 줄(425-444). 표 열 너비 변경(42%/50% 등) |
| `sector` = `subsidy` | 예 | 예 | 열 구조·요약 블록 전체 변경(52-56, 394-422) |
| `sector` = `public` | 아니오 | 아니오 | 입력 UI 목록만 바뀜 |
| `subsidyRate` | 예(subsidy) | 예 | `지원 금액 (N%)` 줄(413-421), 합계 |
| `roundingUnit` | 예 | 예 | 요약 `단수 절사` 줄(462-470), 합계 |
| `vatRate` | 예 | 예 | `부가세 (N%)`(410, 457), UI에서 변경 불가 |
| `referenceNotes` | 예 | 예 | 하단 `참고사항` 박스(493-510), 자리표시자 치환, 빈 줄 생략 |
| `bizNoLink`, `bankAccountLink` | 예(Enterprise만) | 예 + 클릭 영역 | 좌측 `결제 정보`의 링크(217-233). `pdf-target-link`가 PDF 링크 영역 |
| `categoryLabels` | 예 | 예 | 항목 표 섹션 헤더(333). 병합 PDF는 현재 앱의 값 |
| 결제 정보 블록(은행·계좌·예금주·대금지불조건) | 예(Enterprise만) | 예 | 207-236, 조건: SaaS 품목명에 `Enterprise` 포함 |
| 총 결제 금액(좌측 하단) | 예 | 예 | 238-242, `calculation.grand` |

### 17-2. 품목 필드

| 필드 | 미리보기·PDF | 위치와 조건 |
|---|---|---|
| `section` | 예 | 섹션 묶음·헤더 색(297-336), 입력 순서대로 |
| `item` | 예 | 341, 굵게 |
| `notes`(HTML) | 예 | 342-347, `dangerouslySetInnerHTML`, `<font color>`는 `normalizeRichText`로 span 변환 |
| `qty` | 예 | 349, 천 단위 쉼표 |
| `unitPrice` | 예 | 350-361, 문자열이면 원문 그대로 |
| `discountPct` | 예(`showDiscount`·비 subsidy) | 362, 354-357 `→ 할인단가` |
| `offerUnitPrice` | 금액에 반영 | 금액 열 369-372. `→` 표시단가는 이 값을 쓰지 않음 |
| 금액 열 | 예 | 363-374. 할인 있으면 `(정가 …)` + 파란 굵은 할인가, 문자열 단가면 `-` |
| `category`, `unitLabel` | 아니오 | |
| 품목 없음 | 예 | `항목이 없습니다.`(384-386) |

### 17-3. 고정·장식 요소

| 요소 | 위치 |
|---|---|
| 좌측 22% 사이드바 구조(회색 상단 + `#0070B0` 하단) | 83-245 |
| eformsign 로고, 프로모션 이미지(28% 크롭), 안내 문구 2줄 | 87-105 |
| 인증 배지 `badges/logo.png` | 112-116 |
| `합계` 그라데이션 바(`#0070B0` → `#0ea5e9`) | 475-488 |
| 하단 FORCS 강점 배너 | 513-522 |
| 용지 클래스 `.paper`(297mm), `min-h-[297mm]` | 80, `index.css:46` |
| 인쇄 CSS A4 가로 | `index.css:57-120` |

### 17-4. 디자인 모드 작업 시 점검 체크리스트

- [ ] 17-1~3 표의 "예" 항목을 새 디자인에서 모두 그리는가. 특히 조건부 항목: 직인 3모드, 할인열 숨김, 지원사업용 구조, 절사 줄, 결제 정보(Enterprise만), 고객사 선택 필드 4종, 영업 담당자 폴백.
- [ ] 같은 `PreviewPanel`을 미리보기·PDF·병합 PDF가 공유한다. 디자인 모드는 이 컴포넌트를 바꾸거나, 같은 입력을 받는 별도 컴포넌트를 3곳(`App.tsx:357`, `:392`, `:432`)에 모두 연결해야 한다.
- [ ] PDF는 297mm 폭 요소를 A4 세로 1장에 비율 유지로 축소한다. 세로 길이가 달라지면 축소율이 달라진다.
- [ ] 텍스트 레이어는 NanumSquare 기준으로 폭을 계산한다. 새 글꼴은 `fontLoader.ts`와 CSS에서 같이 등록해야 한다.
- [ ] 링크 영역은 클래스 `pdf-target-link`에만 의존한다. 새 디자인에서 링크를 옮길 때 이 클래스를 유지한다.
- [ ] `showDiscount`·`sector`·`brandingMode`·`sealMode`·`roundingUnit` 조합별로 그려 본다(스크린샷 5종 이상).
- [ ] 긴 비고(HTML, 줄바꿈, 색상 span), 긴 참조사항, 품목 20건 이상일 때 레이아웃.
- [ ] 한국어 줄바꿈 규칙(`korean-linebreak` 스킬)을 출력 요소에 적용했는가.
- [ ] 저장 데이터 호환: 디자인 모드를 `meta`에 저장하면 `RESET_*` 분류, `ensureMetaDefaults`, 저장 견적(미적용), 템플릿 새로 작성 경로를 모두 정한다(8-3절).
- [ ] 브라우저 시나리오 리시트(게이트 R25)를 남긴다.

---

## 18. 소스와 실제 화면의 차이

| 항목 | 소스로 읽은 것 | 실제 화면 | 판정 |
|---|---|---|---|
| 내보내기 메뉴 | `App.tsx`가 `Header`에 `onExportCSV`·`onExportImage`를 넘김 | 헤더 버튼은 사용가이드, 미리보기, 임시저장, 초기화, 멀티 견적, PDF 6개뿐. 버튼 목록을 DOM으로 확인했고 CSV·이미지·내보내기 텍스트가 없다(2026-10-23 기록. 지금은 PNG 버튼이 생겼고 임시저장은 2026-12-15 삭제, 12절 「헤더 버튼」) | 지시문의 "내보내기 메뉴"는 없다 |
| 저장 견적·템플릿·이력 모달 | 저장 견적은 모달, 템플릿·이력은 탭 안의 카드 목록 | 멀티 견적만 모달이다. 템플릿은 옵션 탭 목록 + 불러오기 방식 선택 모달, 이력은 기록 탭 | 소스와 일치 |
| 1024px 미만 | `Header` `hidden lg:block`, 미리보기 켜짐이면 편집 숨김 | 800px 에뮬레이션에서 `header`와 편집 `main` 모두 `display:none`, 미리보기만 보임 | 일치. 이 폭에서는 조작할 수 있는 버튼이 없다 |
| 지원사업용 미리보기 | 행 할인 무시, 정가 표시 | 100% 할인 품목(추가 문서, 문서 세팅, 사용자 교육)도 정가가 그대로 금액으로 표시됨. 지원율 70%: 부가세 268,000, 지원 금액 -1,876,000, 합계 1,072,000 | 일치 |
| 새로고침 후 고객사 | 복원 시 고객사 4필드 비움 | 확인 시점에도 고객사명이 비어 있고 미리보기에 `고객사명`, 참조사항 1번이 `고객사의 …` | 일치 |
| 투어 | 첫 방문 자동 시작 | 완료 키가 이미 있어 표시되지 않음. 투어 동작은 소스로만 확인 | 화면 미확인 |
| 템플릿 불러오기 모달, 항목 라벨 편집 모달, 확인 모달 | 소스 확인 | 저장된 템플릿이 없고 다른 작업자와 같은 localStorage 데이터를 쓰고 있어 데이터를 만들지 않고 열지 않았다 | 화면 미확인 |
| PDF·병합 PDF 실제 출력 | 소스 확인 | 파일 저장 대화상자와 외부 CDN 폰트 요청이 따르므로 실행하지 않았다 | 화면 미확인. 분석 담당 작업자가 별도 검증 중 |
| `Header`의 PDF 툴팁 | 툴팁 `PDF / 인쇄` | 버튼은 PDF 파일만 만든다. 인쇄는 Ctrl+P | 문구와 동작이 다르다 |

확인 시 주의: dev 서버(3001)는 이미 떠 있었고 다른 작업자가 같은 출처(`localhost:3001`)를 쓰고 있어 localStorage를 공유한다. 이 조사에서 섹터·지원율·브랜딩을 바꿨다가 모두 원래 값(general, 0, ai)으로 되돌렸고 항목 5건은 건드리지 않았다.

---

## 19. 죽은 코드와 구버전 폴더

2026-12-03 갱신: 아래 목록 중 `Sidebar.tsx`·`SummaryBar.tsx`·`Field.tsx`·`Icon.tsx`·`AiIcon.tsx`·`QuotePDFDocument.tsx`·`downloadPdf.ts`·`exportUtils.ts`·`pasteParser.ts`와 `@react-pdf/renderer`는 main 에서 삭제됐다. 아래는 2026-10-23 당시 기록이다.

참조 없음(소스 grep): `components/layout/Sidebar.tsx`(`MainLayout`은 `sidebar={null}`을 받는다), `components/SummaryBar.tsx`, `components/common/Field.tsx`, `components/Icon.tsx`, `components/icons/AiIcon.tsx`, `components/QuotePDFDocument.tsx`와 `utils/downloadPdf.ts`(react-pdf), `utils/exportUtils.ts`, `utils/pasteParser.ts`, `constants.ts`의 `UI_KEY`. 의존성 `@react-pdf/renderer`, `buffer`(`index.tsx`의 Buffer 폴리필)는 이 죽은 경로 때문에 남아 있다.

저장소 루트의 중복 폴더: 루트 `components/`, `hooks/`, `utils/`는 비어 있다(`src/`에 실제 코드). `src/`와 중복되지 않는다.

`backup_*` 폴더(조사 제외): `backup_20251212/`(App.tsx, PreviewPanel.tsx, exportPdf.ts, index.css 4개 구버전 사본), `backup_20251215_ocr_pdf/`(OCR PDF 텍스트 레이어 도입 시점 백업, 내부 CHANGELOG), `backup_20251215_pdf_links/`(PDF 링크 영역 도입 시점 백업). 모두 빌드에 쓰이지 않는다.

기타 루트 파일: `AI활용_주간보고*.pptx`(보고 자료), `tmp_home.html`·`sample.txt`·`test*.txt`·`vitest_output.txt`·`vitest_result.json`(임시·결과 산출물), `remove_bg.py`, `antigravity_settings.json`·`mcp_config_backup.json`·`gemini.md`(도구 설정), `agent-orchestrator.yaml`, `scripts/*.ps1`(하네스·워크스트림), `docs/harness/`, `docs/superpowers/`, `docs/glossary/`(하네스 문서), `skills/`(`api-endpoint-workflow`, `company-workstream-bootstrap`, `quote-builder-state-flow`). 앱 기능과 무관하다.
