---
name: quote-builder-state-flow
description: 견적서 빌더의 견적 상태 흐름(새 견적·초기화·앱 로드 복원·템플릿 불러오기)을 바꾸거나 필드를 추가할 때 사용한다. 경로별로 어떤 필드를 유지하고 비우는지, 필드 분류 상수, 완료 전 브라우저 검증 시나리오, 함정을 다룬다. 트리거 - 요금제 유형, 충전형, 구독형, 참고사항 불일치, 초기화, 복원, 새 견적, 견적일자, 담당자 유지, 고객사 비움, localStorage, resetQuote, normalizeRestoredMeta, buildResetMeta, RESET_PRESERVED_META_KEYS, RESET_CUSTOMER_META_KEYS, getLocalToday, 참조사항, 자리표시자, 고객사명 연동, placeholder, referenceNotes, renderReferenceNote, restoreCustomerPlaceholder, PDF 저장, PNG 저장, 화질, 쪽 나눔, 여러 쪽, 한 장에 맞춤, 결제 정보, 직인 표시, PDF 메뉴, 운영 배포 확인, verify:export, 출력 파이프라인.
---

# 견적서 빌더 상태 흐름

> 작업 시작 전 반드시 [`docs/app-feature-map.md`](../../docs/app-feature-map.md) 를 먼저 읽는다. 앱 전체 기능, 저장 경로, 출력물 영향 매트릭스(17절)가 거기 있다.

정본 코드는 `src/hooks/useQuote.ts` 다. 테스트는 `src/hooks/useQuote.test.ts` 에 있다.
배경 커밋은 `8ba89e4`(초기화 시 담당자 유지·견적일자 오늘), `9ec3624`(앱 로드 복원 시 고객사 비움), `46050ca`(참조사항 자리표시자 보존)다. 참조사항 자리표시자 규칙은 5절, 요금제 유형별 참고사항은 5-1절에 있다.
게이트는 `C:/Users/FORCS/.agent-harness/gates/gates.json` 의 `R25-ui-state-flow-browser-verify` 이고, 완료 전에 리시트 `ui-state-flow-browser-scenario` 가 필요하다.

## 1. 경로별 상태 흐름

| 경로 | 진입점 | 견적일자 | 유지 | 비움 | items |
|---|---|---|---|---|---|
| 초기화 버튼 (「견적 초기화」 확인 모달) | `App.tsx handleReset` → `actions.resetQuote()` → `buildResetMeta(prev, notesForType)` | 오늘(로컬) | `RESET_PRESERVED_META_KEYS` 9개 + `RESET_SETTINGS_META_KEYS` 11개(견적서 종류·직인·할인율 열·구축형 유지보수·링크. 끝전 절사는 고객 구분에 따라 달라지는 값이라 넣지 않는다 — 2026-12-15). 참고사항은 남긴 견적서 종류의 기본 문구(사용자가 저장한 기본 문구가 있으면 그것) | 나머지 meta 전부(`createEmptyMeta()` 기준) — 고객사 4필드·프로젝트명·대금지불조건·고객 구분·지원율·끝전 절사 포함 | 비움. history 도 비우고 `DATA_KEY` 를 삭제 |
| 앱 로드 / 새로고침 (localStorage 복원) | `useQuote` 마운트 effect → `normalizeRestoredMeta(parsed.meta)` | 오늘(로컬) | 고객사 외 meta 전부(담당자·옵션·표시 설정 등) | `RESET_CUSTOMER_META_KEYS` 5개. 비운 칸에 값이 있었으면(`hadCustomerInfo`) 「새 견적으로 시작했습니다」 알림을 한 번 띄운다 | 복원. presets·history·categoryLabels 도 복원 |
| 템플릿 「이어서 작성하기」 | `applyPreset(id)` | 저장 당시 값 | 저장 당시 meta 전부 | 없음 | 템플릿 items |
| 템플릿 「새로 작성하기」 | `applyPresetAsNew(id)` | `createDefaultMeta()` 의 오늘 | 템플릿 meta(고객사 포함) | quoteNo·quoteDate·validityDays·issueSequence 를 기본값으로 | 템플릿 items |

- 저장 키는 `src/constants.ts` 의 `DATA_KEY = 'eformsign_quote_simple_contacts_v2_ascii'` 다. 구 키 `eformsign_quote_simple` 도 복원할 때 읽는다. 저장은 300ms 디바운스로 이루어진다.
- quoteNo 는 이니셜·날짜·순번 effect 가 다시 계산한다. 복원 경로에서 직접 만들지 않는다.
- 템플릿 경로 두 개는 `normalizeRestoredMeta` 를 거치지 않는다. 의도된 동작이므로 바꾸려면 요구를 먼저 확인한다.

## 2. 필드 분류 상수와 새 필드 규칙

`src/hooks/useQuote.ts` 의 세 상수가 단일 진실이다.

- `RESET_PRESERVED_META_KEYS`: 우리 회사(영업) 쪽 정보다. 초기화해도 유지한다. `contactInitials`·`contactName`·`contactTitle`·`contactDirect`·`contactMobile`·`contactEmail`·`salesManager`·`salesEmail`·`salesContact` 이 여기에 속한다.
- `RESET_CUSTOMER_META_KEYS`: 고객사 쪽 정보다. 초기화와 앱 로드 복원 두 경로 모두에서 비운다. `customerName`·`customerManager`·`customerEmail`·`customerContact`·`projectName` 이 여기에 속한다.
- `RESET_SETTINGS_META_KEYS`(2026-12-15 편집기 점검 1번): 사용자가 고른 옵션 설정이다. 초기화해도 유지한다. `brandingMode`·`sealMode`·`sealImage`·`sealSize`·`sealOffsetX`·`sealOffsetY`·`maintenanceRate`·`freeMaintenanceMonths`·`showDiscount`·`roundingUnit`·`bizNoLink`·`bankAccountLink` 이 여기에 속한다. 예전에는 초기화가 직인 이미지까지 지워 매번 다시 올려야 했다.

`QuoteMeta` 에 새 필드를 추가하면 아래 순서로 판단한다.

1. **고객사마다 달라지는 값**(고객 담당자·고객 주소·고객 사업자번호 등)이면 `RESET_CUSTOMER_META_KEYS` 에 넣는다. 그러면 두 경로 모두에서 비워진다.
2. **작성자·우리 회사 담당자 값**이면 `RESET_PRESERVED_META_KEYS` 에 넣는다. 넣지 않으면 초기화 때 사라진다.
3. **사용자가 한 번 고르면 견적마다 다시 고르지 않는 옵션**(견적서 종류·직인·표시 옵션 등)이면 `RESET_SETTINGS_META_KEYS` 에 넣는다. 고객 구분(sector)에 따라 뜻이 달라지는 값(끝전 절사 등)은 넣지 않는다 — sector 는 초기화에서 general 로 돌아가므로, 지원사업용에서 무시되던 절사가 초기화 뒤 갑자기 적용된다(2026-12-15 적대적 검토).
4. **이번 견적에만 해당하는 값**(고객 구분·지원율·대금지불조건 등)은 어느 상수에도 넣지 않는다. 그러면 초기화 때는 기본값으로 돌아가고 복원 때는 유지된다. 이 동작이 맞는지 요구와 대조한다.
5. 분류를 정했으면 `useQuote.test.ts` 의 `buildResetMeta`·`normalizeRestoredMeta` describe 에 케이스를 추가하고, 아래 3절 브라우저 시나리오를 다시 수행한다.

## 3. 브라우저 검증 시나리오 (완료 전 필수)

vitest 통과와 배포 번들 grep 은 완료 근거가 아니다. 아래를 실제 브라우저에서 수행한다.

- [ ] dev 서버를 띄운다: `preview_start name:"dev"`(`.claude/launch.json`, `vite --port 3001`).
- [ ] 로그인을 우회해 연다: `http://localhost:3001/?bypass-auth`. `ProtectedRoute.tsx` 가 DEV 에서만 허용한다.
- [ ] 온보딩 투어가 뜨면 「건너뛰기」를 누른다.
- [ ] 뷰포트를 **1440×1000** 으로 맞춘다. 폭이 1024 미만이면 편집기가 숨겨진다.
- [ ] 고객사명·담당자 이니셜·영업 담당자·**과거 견적일자**·항목 1개 이상을 입력한다.
- [ ] **새로고침**한다. 고객사 4필드만 빈칸이고 견적일자는 오늘이며, 이니셜·영업 담당자·항목은 그대로인지 확인한다.
- [ ] **초기화 버튼**을 누르고 확인한다. 항목까지 비워지고, 담당자 9필드와 옵션 설정(견적서 종류·직인 등)은 유지되며, 참고사항은 그 종류의 기본 문구이고, 견적일자는 오늘인지 확인한다.
- [ ] 변경한 경로가 더 있으면(템플릿 불러오기 등) 같은 방식으로 각 경로를 밟는다.
- [ ] 참조사항을 건드렸으면 **자리표시자 연동**을 확인한다. 고객사명 입력 → 참조사항 첫 문구를 한 글자 편집 → 고객사명 변경 → 미리보기 문구가 새 고객사명을 따라가는지 본다. 이어서 견적 저장 → 초기화 → 저장 견적 불러오기 → 편집칸에 `{고객사명}` 이 남아 있고 미리보기가 그 견적의 고객사명인지 확인한다.
- [ ] 구 데이터 구제도 확인한다. localStorage 또는 저장 견적의 첫 문구를 `본 견적은 『고객사의 전자계약 서비스 eformsign 도입』…` 처럼 자리표시자 없이 바꾼 뒤 새로고침·불러오기를 해서 `{고객사명}` 으로 복원되는지 본다. 다른 회사명이 박힌 문구는 그대로 남아야 한다.
- [ ] 리시트를 남긴다:
  `node C:/Users/FORCS/.agent-harness/gates/gate-receipt.mjs --artifact <변경한 src 파일> --gate ui-state-flow-browser-scenario --verdict pass --evidence "<날짜> 브라우저 시나리오: 새로고침=<관찰값> / 초기화=<관찰값> · 1440x1000 · localhost:3001/?bypass-auth"`
- [ ] `node C:/Users/FORCS/.agent-harness/gates/gate-verify.mjs --task "<요청 원문>" --artifact <같은 파일>` 이 exit 0 인지 확인한다. 리시트는 sha256 에 묶여 있으므로 파일을 다시 고치면 리시트를 다시 발급해야 한다.

## 4. 함정

- **「~할 때」 해석**: "견적서 만들 때 고객사 비움" 같은 시점 표현은 그 상태에 이르는 **모든 경로**를 뜻한다. 초기화 버튼, 앱 로드 복원, 새로고침, 템플릿 새로 작성이 모두 포함된다. 2026-10-02 에는 이 요구를 초기화 버튼으로만 해석해 복원 경로를 빠뜨렸고, 사용자가 "고객정보가 그대로 남아있는데?"라고 지적했다.
- **toISOString 하루 어긋남**: `new Date().toISOString().slice(0,10)` 은 UTC 기준이다. KST 자정부터 09시까지는 어제 날짜가 나온다. 견적일자는 반드시 `getLocalToday()` 를 쓴다. `PreviewPanel.tsx` 의 납기일 계산과 `App.tsx` 의 파일명도 `3915d43` 에서 로컬 날짜로 바꿨다(당시 함께 고친 `QuotePDFDocument.tsx` 는 호출처가 없어 2026-10-29 삭제).
- **견적 기한 만료일**: 견적일 당일을 포함해 센다. 만료일은 `addValidityEndLocal` 로 계산한다(2026-10-01 + 1개월 = 2026-10-31, 01-31 + 1개월 = 02-28). `addMonthsLocal` 을 만료일에 쓰면 하루가 넘친다(2026-10-29 사용자 지적, `fccc055`).
- **bypass-auth**: 쿼리 `?bypass-auth` 는 `import.meta.env.DEV` 에서만 동작한다. 배포본에서는 로그인이 필요하다.
- **1024px 편집기 숨김**: `MainLayout.tsx` 는 `innerWidth < 1024` 이면 편집기 패널을 숨긴다. mobile 프리셋에서는 입력란이 보이지 않는다.
- **온보딩 모달**: 첫 방문 시 투어가 화면을 가린다. 「건너뛰기」를 누르면 `localStorage` 에 완료 표시가 저장된다.
- **완료 보고 근거**: "단위 테스트 통과 + 배포 번들에서 함수명 grep" 으로 완료를 보고했다가 "테스트 안했어?"라는 지적을 받았다. 화면을 보지 않았다면 완료가 아니다.
- **표시용 치환 결과를 입력 value 로 쓰지 않는다**: 편집 가능한 입력(textarea·input)의 value 에 치환 결과를 넣으면, 한 글자만 고쳐도 치환된 리터럴이 저장되고 자리표시자가 사라진다. 그 뒤로는 고객사명과 영구히 연동되지 않는다. 편집칸은 원문을 다루고, 치환은 렌더할 때만 한다(2026-10-07, `46050ca`).
- **`.replace(문자열)` 은 첫 번째만 바꾼다**: 자리표시자가 두 번 이상 나올 수 있으면 `g` 플래그 정규식이나 `replaceAll` 을 쓴다. 치환을 여러 곳에 흩어 두지 말고 `renderReferenceNote` 하나로 모은다.
- **굳은 저장 데이터 구제는 보수적으로 한다**: 버그를 고칠 때는 이미 잘못 저장된 데이터를 되살릴 경로도 함께 설계한다. 다만 사용자가 의도해서 쓴 값은 건드리지 않는다. 그래서 구제는 기본 첫 문구 패턴에서 `'고객사'` 또는 그 견적의 고객사명일 때만 하고, 본문 전체 역치환은 하지 않는다. 일반 단어(예: "고객사")까지 자리표시자로 바뀌기 때문이다.

## 5. 참조사항 자리표시자

정본 코드는 `src/utils/referenceNotes.ts` 다. 테스트는 `src/utils/referenceNotes.test.ts` 에 있다.

- **표기 2종**: `{고객사명}`(정본, 편집칸 표시와 저장에 쓴다)과 `{customerName}`(구 표기, 읽기만 허용한다). 둘 다 `PLACEHOLDER_RE` 하나로 잡는다.
- **치환 함수**: `renderReferenceNote(note, customerName)` 이 모든 자리표시자를 바꾼다. 고객사명이 비었거나 공백뿐이면 `'고객사'`(`CUSTOMER_NAME_FALLBACK`)를 넣는다. 미리보기(`PreviewPanel.tsx`)와 편집기 힌트가 이 함수 하나만 쓴다.
- **편집기는 원문을 편집한다**: `BasicInfoEditor.tsx` 의 참조사항 textarea value 는 `toEditableReferenceNote(note)`(구 표기를 `{고객사명}` 으로 통일한 원문)다. 치환 결과는 textarea 아래 힌트로만 보여 준다.
- **구제 함수**: `restoreCustomerPlaceholder(note, customerName)` 은 구 편집기가 남긴 굳은 문구를 되살린다. 기본 첫 문구 패턴 `본 견적은 『(.+?)의 전자계약 (서비스|플랫폼) eformsign 도입』` 에서 캡처가 `'고객사'` 이거나 그 견적의 `customerName` 과 같을 때만 `{고객사명}` 으로 바꾼다. 이미 자리표시자가 있으면 손대지 않는다. 배열용은 `restoreCustomerPlaceholders` 다.
- **구제 적용 경로** (빠지면 그 경로로 들어온 데이터만 굳은 채 남는다):

| 경로 | 위치 |
|---|---|
| 저장 견적 불러오기 | `App.tsx` 의 `handleLoadSavedQuote` |
| 앱 로드 복원·템플릿·이력 | `useQuote.ts` 의 `ensureMetaDefaults` |
| 「기본값 불러오기」 버튼 | `BasicInfoEditor.tsx` |

- **순서 주의**: `ensureMetaDefaults` 의 구제는 그 meta 의 `customerName` 을 쓴다. 따라서 고객사명을 비우는 `normalizeRestoredMeta` 보다 **먼저** 실행되어야 한다.
- **새 자리표시자를 추가할 때**:
  1. 정본 표기(한글)와 허용할 구 표기를 정하고 `referenceNotes.ts` 에 정규식 한 개로 둔다.
  2. 치환은 `renderReferenceNote` 처럼 렌더 함수 한 곳에서 `g` 플래그로 한다. 컴포넌트 안에서 따로 `.replace` 하지 않는다.
  3. 편집 입력의 value 는 원문이다. 치환 결과는 힌트·미리보기에만 쓴다.
  4. 저장 데이터에 이미 굳은 값이 있을 수 있으면 구제 함수와 적용 경로 3곳을 함께 갱신한다. 구제는 확실히 기본 문구에서 온 값만 대상으로 한다.
  5. `referenceNotes.test.ts` 에 다중 치환·빈 값·구제·비구제(다른 회사명) 케이스를 추가하고, 3절의 참조사항 브라우저 시나리오를 수행한다.

## 5-1. 참고사항과 요금제 유형 (2026-10-30)

영업 요청: 충전형과 구독형은 참고사항 문구가 달라야 하는데 그대로 송부되는 일이 있어 제약 장치가 필요했다. 정본 코드는 `src/utils/planType.ts`, `src/utils/referenceNoteSets.ts`, `src/components/NotesMismatchModal.tsx`, `src/components/preview/overageNotice.ts` 이고, 테스트는 각 파일의 `*.test.ts` 에 있다.

- **기본 문구 두 벌**: `src/constants.ts` 의 `PREPAID_REFERENCE_NOTES`(충전형 8문장), `SUBSCRIPTION_REFERENCE_NOTES`(구독형 9문장)가 단일 정본이다. `DEFAULT_REFERENCE_NOTES` 는 충전형의 별칭이다.
- **요금제 유형 판별**: `detectPlanType(items)` 가 품목 `category` 만 본다. `'문서 충전'` 이면 충전형, `'구독형'` 이면 구독형, 둘 다 있으면 혼합, 어느 쪽도 없으면 없음이다. category 는 화면에서 바꿀 수 없어서 품목명을 고쳐도 판별이 깨지지 않는다. Business/Personal 등급만 품목명(`detectSubscriptionTiers`)으로 본다.
- **불일치 경고**: 편집기에 현재 유형 배지가 보이고, 다른 유형 전용 문장(충전형: 계약기간·문서 사용기한·문서 소진 시 / 구독형: 청구일·이월되지 않·초과 이용 문서)이 있으면 경고한다. 혼합·없음은 추측하지 않고 경고하지 않는다. 유형별 「불러오기」 버튼과 유형별 「기본값으로 저장」이 있다.
- **저장 키**: 사용자 기본값은 localStorage `eformsign_custom_reference_notes_prepaid` / `_subscription` 에 따로 둔다. 예전 키 `eformsign_custom_reference_notes` 는 충전형으로 읽고 지우지 않는다.
- **저장 직전 확인창**: PDF·PNG 저장 때만 `NotesMismatchModal` 이 불일치를 보여 주고 「그대로 저장」/「수정하러 가기」를 묻는다. 병합 PDF 는 대상이 아니다.
- **렌더 때 바꾸는 값**: `applyReferenceNoteOverage` 가 저장 문구는 두고 보이는 값만 바꾼다. Business 초과 단가는 견적일이 2027-01-01 이후면 600원이 800원이다. 구독형이 Personal 뿐이면 「Personal 요금제」·50건·1,000원으로, Business 와 Personal 이 함께 있으면 두 값을 나란히 보인다. 예전에 저장된 문구(「1건 당 600원」 등)도 같은 규칙으로 처리한다.
- **하지 않는 것**: 예전에 저장한 견적·템플릿의 참고사항은 자동으로 고치지 않는다. 경고만 한다. Personal·혼합 견적에서 편집칸은 저장된 문구를 보이고 미리보기·PDF 는 바뀐 숫자를 보인다.
- **세 축은 서로 다르다**: `brandingMode`(하단 종류 F1·F2), `sector`(가격 계산용), 요금제 유형(참고사항 문구용)을 하나로 합쳐 판정하지 않는다. 요금제 유형을 sector 나 brandingMode 로 추정하면 어긋난다.
- **검증**: `node --env-file=<메인 체크아웃의 환경변수 파일> tools/verify-reference-notes.mjs <출력 폴더>`. `PW_CHROME` 에 chrome-headless-shell 경로를 주고, 이미 떠 있는 서버를 쓰려면 `QB_BASE_URL` 을 준다. 첫 화면 문구, 구독형 경고, 견적일별 600/800원, 저장 확인창, 혼합 안내, 새로고침 뒤 문구 불변, 유형별 기본값 저장·불러오기를 확인하고 하나라도 어긋나면 exit 1 이다. `verify:export` 에는 포함하지 않았다.

### 5-1-1. 구축형 견적서 (`onprem`, 2026-12-15)

- **네 번째 요금제 유형**: `detectPlanType` 은 category `'구축형'`(`ONPREM_CATEGORY`) 이면 `onprem` 이다. 두 유형 이상이 섞이면 혼합이다. 기본 문구는 `ONPREM_REFERENCE_NOTES`(11문장), 사용자 기본값 키는 `eformsign_custom_reference_notes_onprem` 이다(`NOTE_SET_TYPES` 에 4번째로 들어 있다).
- **불일치 규칙**: 구축형 전용 문장(On-premise·End-User·유지보수·`{프로젝트명}`)이 SaaS 견적에 있거나, SaaS 전용 문장(클라우드 서비스 업데이트·www.eformsign.com 이용약관·전자계약 서비스 eformsign 도입·Trial 기간)이 구축형 견적에 있으면 경고한다. 문장마다 어느 유형 문구인지(`belongs`)를 들고 있고, 경고 문구는 `mismatchBelongsLabel` 이 만든다.
- **자리표시자**: `{프로젝트명}`·`{무상유지보수기간}`·`{유지보수요율}`·`{연간유지보수비}` 는 렌더 때만 바꾼다. 바꾸는 곳은 `renderReferenceNote(note, customerName, vars)` 한 곳이고 `buildOnpremNoteVars(meta, licenseSupply)` 가 값을 만든다. 구축형이 아닌 견적서에서는 `vars` 를 넘기지 않아 글자가 그대로 남는다. 요율 20% 에서는 `vars.wholeNote` 가 유지보수 기본 문구 줄 전체를 20% 문장으로 바꾼다(저장 문구는 그대로, 글자 그대로 같은 줄만).
- **머리 모양**: 구축형은 촘촘한 머리(`QuoteHeadCompact.tsx`), SaaS 3종은 3칸 머리. 판정은 `headLayout.ts` `resolveHeadLayout(brandingMode)` 하나다(개발 서버만 `?qdHeader=` 비교 쿼리). 직인은 업로드 이미지로만 그린다(가짜 도장 없음).
- **세 축 규칙은 그대로다**: 구축형 출력(표·합계·머리 정보·결제 정보 숨김)은 `brandingMode === 'onprem'` 하나로 판정한다. 품목 category 로 출력 종류를 추정하지 않는다. 계산 옵션은 `quoteCalcOptions(meta)` 를 거쳐야 한다(`calculateQuote` 호출 5곳이 모두 이 함수를 쓴다). 구축형은 고객 구분 `general`·지원율 0·끝전 절사 0 으로 고정한다.
- **종류 전환과 참고사항 세트(2026-12-15 사용자 보고)**: 예전에는 옵션 탭 종류 버튼이 `brandingMode` 만 바꿔, 품목 없는 구축형 견적 하단에 충전형 8문장이 그대로 나왔다. 품목이 없으면 요금제가 「없음」이라 경고도 없었다. 지금은 `withBrandingNotes(meta, items)`(`referenceNoteSets.ts`)가 맞춘다: 구축형인데 고치지 않은 충전형·구독형 문구(내장 또는 사용자 기본값) 그대로면 구축형 세트(사용자 구축형 기본값 우선), 구축형이 아닌데 고치지 않은 구축형 문구면 그 견적의 SaaS 세트. 고친 문구는 바꾸지 않고 경고만 한다. 충전형↔구독형은 예전처럼 자동으로 바꾸지 않는다. 적용 경로는 종류 버튼(`OptionEditor`), `ensureMetaDefaults`(앱 로드 복원·템플릿·기록 불러오기, 빈 참고사항도 구축형이면 구축형 세트), 저장 견적 불러오기(`App.handleLoadSavedQuote`), 병합 PDF, 기록 미리보기(`App` `shownMeta`)다. 경고·배지의 요금제는 `notePlanType(items, brandingMode)`: 구축형 견적서는 품목이 없어도 `onprem`, SaaS 견적서는 구축형 품목을 뺀 품목으로 정한다. 새 진입 경로를 만들면 `withBrandingNotes` 를 거치게 하고 `scenario-onprem-notes.mjs` 에 경로를 더한다.
- **여러 줄 입력칸**: 구분 참고 문구·비고·참고사항 입력칸은 `common/AutoGrowTextarea.tsx`(내용 줄 수만큼 늘어남, 최소 줄 수만 둔다)를 쓴다. 고정 `rows` 는 1100폭에서 라이선스 문구가 잘려 스크롤됐다.
- **검증**: `tools/verify-onprem.mjs`(verify:export 12단계), `tools/scenario-onprem-notes.mjs`(13단계, 경로별 참고사항·입력칸 높이). 기능 지도 4-3절에 화면·저장 규칙을 적었다.

## 6. PDF 저장 방식 (한 장 / 여러 쪽)

- **상태**: `pdfLayout`('fit' 기본 | 'paged')은 `App.tsx` 상태이고 사용자 기기 localStorage(`eformsign_quote_pdf_layout`, `src/utils/pdfLayoutPref.ts`)에만 기억한다. 견적 데이터(meta·items)·저장 견적에는 들어가지 않는다. 초기화 버튼은 이 설정을 건드리지 않는다.
- **적용 경로**: 헤더 PDF 본 버튼 = 기억된 방식, ▾ 메뉴 항목 = 그 방식으로 저장 + 기억, 멀티 견적 병합 PDF = 기억된 방식(견적마다 쪽 번호 따로), 화면 미리보기 = 기억된 방식('paged'면 쪽 카드). PNG 는 항상 한 장 이미지다.
- **구조**: 쪽 나눔 계산은 `src/components/preview/pagination.ts`(순수 `paginate` + DOM 측정 `measureFlowPaper`). `QuotePreviewD` 의 `pageMode="paged"` 가 측정용 숨김 용지로 행 높이를 읽고 쪽 용지(`.qd-page`)를 쪽마다 그린다. PDF 는 `.qd-page` 마다 `capturePageIntoPdf` 를 재사용한다.
- **함정**: ① 쪽 용지에는 id 를 주지 않는다(`#preview-panel` 중복 방지). 캡처 대상은 `#pdf-pages-panel .qd-page`. ② 숨김 `#pdf-pages-panel` 은 'paged' 일 때만 그려지므로, 메뉴에서 방식을 바꾼 직후에는 렌더·측정이 끝나도록 프레임 2번을 기다린 뒤 저장한다(`handleExportPdfAs`). ③ 연속 머리 높이(`THIN_HEAD_H`, `TABLE_MARGIN_TOP`)는 CSS(`.qd-thin`, 표 윗 여백)와 같은 값이어야 한다. ④ 쪽 카드의 그림자·바깥 선은 `.qd-pages-screen`(화면 전용) 아래에만 둔다 — PDF 캡처 대상에 그림자 금지.
- **검증**: `tools/verify-pagination.mjs`(메뉴·기억·한 장/여러 쪽·50건·공공·1줄 행·병합·PNG), PDF 는 `tools/inspect-pdf.py --png-all`, `tools/make-pdf-pages-sheet.py`, `tools/measure-pdf-alignment.py --page N`.

## 7. 출력물(PDF·PNG) 작업

PDF·PNG 저장, 화질 상수, 쪽 나눔, 결제 정보·직인·하단 표시, 출력 검증 도구, 운영 배포 확인, 회귀를 주장하기 전의 확인 절차는 [references/export-pipeline.md](references/export-pipeline.md) 에 있다. 출력물을 바꾸면 먼저 그 문서를 읽고, 끝나면 `npm run verify:export` 를 통과시킨다. 사실·측정값 근거는 볼트 `eformsign-quote-builder-pack`.

## 8. 숫자 입력칸 (천 단위 쉼표)

금액·수량 입력칸은 `src/components/common/ThousandsInput.tsx` 하나를 쓴다(순수 함수는 `src/utils/thousands.ts`). 입력 중에도 `2,000,000` 형식으로 보이고 저장값은 숫자다. 커서는 왼쪽 숫자 개수를 세어 두었다가 재포맷 뒤 같은 개수 뒤에 놓는다.

- **글자 단가**: 단가(정가)만 `allowText` 를 쓴다. 숫자·쉼표·공백·원·₩ 밖의 글자가 하나라도 있으면 문자열로 저장한다("별도 협의"). 숫자·쉼표·공백뿐이면 숫자다. 판정은 `isTextPrice`/`isNumericText`.
- **함정(2026-11-05)**: 예전 입력칸은 `toLocaleString()` 결과와 입력이 정확히 같을 때만 숫자로 저장하고, 아니면 문자열로 저장했다. 2,000 에서 0 을 더 치면 `"2,0000"` 이 문자열로 굳었다. `parseNum("2,0000")` 은 2 를 돌려줘 합계도 틀렸다. 지금은 `parseNum` 이 쉼표를 걷어내고, 복원·템플릿·이력·저장 견적 불러오기는 `normalizeItems`, 계산은 `normalizeUnitPrice` 로 깨진 값을 숫자로 정리한다.
- **칸 너비(2026-11-05)**: 품목 행 2열은 `flex flex-wrap` 이고 단가·할인단가는 최소 156px(15자리 `999,999,999,999,999` 까지 안 잘림), 수량은 최소 96px, 할인율은 좁으면 다음 줄로 내려간다. 고정 6열 그리드는 1100폭에서 칸이 57px 이라 13자리가 잘렸다. 검증: `node --env-file=<.env> --env-file=<.env.local> tools/verify-input-width.mjs <캡처 폴더>`(scrollWidth<=clientWidth, 1440·1100).
- **검증**: `node --env-file=<.env> --env-file=<.env.local> tools/verify-thousands-input.mjs <캡처 폴더>`(입력·커서·붙여넣기·복원·할인단가·수량·깨진 저장값·글자 단가). `verify:export` 에는 넣지 않았다.

## 9. 변경 종류별 필수 검사 (2026-11-05)

하루에 회귀 6건이 났다(단가 쉼표 깨짐·칸 잘림·죽은 코드·옛 CSS 404·인쇄 빈 쪽). 원인은 모두 "그 변경에 맞는 검사를 안 돌렸거나 검사가 없었다"였다. 변경 종류를 보고 아래 검사를 돌린다. 기본 3종(`npx tsc --noEmit`, `npx vitest run`, `npm run build`)은 항상 필수이고 CI(`.github/workflows/ci.yml`)도 같은 3종을 PR 마다 돈다.

| 변경 종류 | 필수 검사 | 막는 것 |
|---|---|---|
| 숫자 입력칸 추가·수정 | `ThousandsInput` 사용(날 `<input inputMode="numeric">` 금지, 퍼센트처럼 쉼표가 필요 없으면 윗줄에 `// numeric-input-ok: <이유>`). 정적 검사 `src/__guards__/guards.test.ts` + `tools/verify-thousands-input.mjs` + `tools/verify-input-width.mjs` | `2,00000` 같은 쉼표 깨짐, 칸 너비 잘림 |
| 숫자·날짜를 글자로 만드는 코드 | 인자 없는 `toLocaleString()`·`toLocaleDateString()` 금지. 숫자는 `nf`·`formatThousands`·`toKRW`, 날짜는 `'ko-KR'` 명시(같은 정적 검사) | 브라우저 언어에 따라 달라지는 표기 |
| PDF·PNG·인쇄·CSS 로드·`html2canvas`·`@media print` | `npm run verify:export` 13종 전부(styles·print·sumarea·savedquotes·onprem·onpremnotes 포함, 약 9분). PR 에서는 CI 의 `export` job 이 같은 13종을 돌린다(`export-pipeline.md` 5절 CI). 로컬에서 먼저 돌려 두면 CI 실패를 줄인다. 개발 서버는 CSS 를 `<style>` 로 넣으므로 빌드 번들이 필요한 인쇄는 `node tools/verify-print.mjs --targets dev,build` 도 | 옛 해시 CSS 404 로 서식 누락, 인쇄 빈 쪽 |
| 저장된 견적서(멀티 견적) 저장·불러오기·병합, `eq_saved_quotes` 형식, PDF 글자 층(`textExtractor`) | `src/utils/savedQuotesStorage.test.ts`·`src/hooks/useSavedQuotes.test.ts`·`src/utils/textExtractor.test.ts` + `node tools/verify-saved-quotes.mjs`(`verify:export` 의 `savedquotes`). 저장소 읽기는 반드시 `loadFromStorage`(검증 통과분만), 쓰기는 `commitSavedQuotes`(쓰기 직전 재읽기·실패 시 상태 불변) 로만 | 깨진 저장소로 흰 화면, 저장 실패를 성공으로 안내, 탭 간 덮어쓰기, 한도(현재 50개) 초과 시 말없이 삭제, PDF 글자 검색 공백 누락(함정 15) |
| 컴포넌트·기능·파일 추가·삭제 | `node tools/check-unused-modules.mjs`(테스트도 같은 검사를 한다). 그리고 **그 기능을 부르는 버튼·메뉴가 화면에 실제로 있는가**를 앱에서 눌러 확인. 파일이 import 되어도 그 import 가 죽은 코드 안이면 검사를 통과한다 | 화면에서 도달 불가한 죽은 코드를 기능으로 오인(CSV 내보내기·SummaryBar 사건) |
| 병합 후 | `node tools/check-prod-deploy.mjs --sha <병합 커밋> --expect "<문구>"`. 기대 문자열은 **이번 변경에만 있는 JS 문자열**(UI 문구)을 쓴다. CSS 만 바뀐 변경은 JS 번들에 새 문자열이 없으므로 `--expect` 가 의미 없다: 이 경우 새 CSS 클래스명이 들어 있는 CSS 번들을 직접 확인하거나 배포 상태(Vercel success)만 확인한다 | "배포됐을 것"이라는 추측 |

도구 전체 목록과 실행법은 [references/export-pipeline.md](references/export-pipeline.md) 5절이다.
