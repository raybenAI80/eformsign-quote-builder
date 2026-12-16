import { QuoteItem } from './types';

export const UI_KEY = 'eformsign_quote_ui_v2_ascii';
export const DATA_KEY = 'eformsign_quote_simple_contacts_v2_ascii';

// 카테고리 섹션별 라벨 정의 (수정 가능)
// SaaS 견적 구분 4종과 구축형 견적 구분 4종. 구분 목록은 아래 두 배열이 단일 정본이다.
export const SAAS_SECTIONS = ['SaaS', 'Credit', 'Service', 'Option'] as const;
export const ONPREM_SECTIONS = ['License', 'ThirdParty', 'Labor', 'Tenant'] as const;
export type CategorySection = (typeof SAAS_SECTIONS)[number] | (typeof ONPREM_SECTIONS)[number];

export interface CategoryLabel {
  section: CategorySection;
  label: string;
  labelEn?: string; // 영문 라벨 (옵션)
}

export const DEFAULT_CATEGORY_LABELS: CategoryLabel[] = [
  { section: 'SaaS', label: '문서', labelEn: 'Document' },
  { section: 'Credit', label: '크레딧', labelEn: 'Credit' },
  { section: 'Service', label: '프리미엄 서비스', labelEn: 'Premium Service' },
  { section: 'Option', label: '추가 옵션', labelEn: 'Additional Options' },
  { section: 'License', label: '라이선스(영구)', labelEn: 'License (Permanent)' },
  { section: 'ThirdParty', label: '3rd Party', labelEn: '3rd Party License' },
  { section: 'Labor', label: '인건비', labelEn: 'Professional Services' },
  { section: 'Tenant', label: '테넌트(연간)', labelEn: 'Tenant License (Annual)' },
];

/**
 * 저장된 구분 이름을 기본 목록과 합친다. 옛 저장본에는 새 구분(구축형 4종)이 없으므로
 * 기본 목록 순서를 따르고, 저장된 이름이 있으면 그 이름을 쓴다. 모르는 구분은 버린다.
 */
export const mergeCategoryLabels = (saved: ReadonlyArray<CategoryLabel> | undefined): CategoryLabel[] =>
  DEFAULT_CATEGORY_LABELS.map(def => {
    const found = saved?.find(l => l?.section === def.section);
    return found && typeof found.label === 'string' && found.label ? { ...def, ...found } : { ...def };
  });

// 섹션에서 라벨을 가져오는 헬퍼 함수
export const getCategoryLabel = (section: CategorySection, labels: CategoryLabel[] = DEFAULT_CATEGORY_LABELS): string => {
  const found = labels.find(l => l.section === section);
  return found ? found.label : section;
};

// 한글 + 영문 라벨 조합
export const getCategoryLabelFull = (section: CategorySection, labels: CategoryLabel[] = DEFAULT_CATEGORY_LABELS): string => {
  const found = labels.find(l => l.section === section);
  if (!found) return section;
  return found.labelEn ? `${found.label} (${found.labelEn})` : found.label;
};

export const SUPPLIER_PROFILE = {
  companyName: '㈜포시에스',
  ceoName: '박미경',
  bizNo: '108-81-85184',
  address: '서울특별시 강남구 논현로 646',
  addressBuilding: '(포시에스빌딩)',
  salesManager: '영업 담당자',
  salesContact: '02-6188-8200',
  salesEmail: 'sales@forcs.com',
  mainPhoneLabel: '이폼사인 대표전화',
  mainPhone: '02-6188-8200',
  supportPhoneLabel: 'eformsign 고객센터',
  supportPhone: '02-6188-8400',
  fax: '02-6188-8337',
  // New fields for Modern Layout
  email: 'eformsign@forcs.com',
  tel: '02-6188-8400',
  bankName: '신한은행',
  accountNo: '100-024-398749',
  depositor: '주식회사 포시에스',
  paymentTerms: '대금지불조건: 세금계산서 발행 후 30일이내 현금 또는 카드결제',
  bizNoLink: 'https://drive.google.com/file/d/17KxcwiN-Fw5xjKmc6XP7TiSz5yQHUnWf/view?usp=sharing',
  bankAccountLink: 'https://drive.google.com/file/d/1vZFvtIdzMLy9HbLQ10VLwEWkkH0EcpBn/view?usp=sharing',
};

type QuickAddItemFactory = () => Omit<QuoteItem, 'id'>;

// ── 구축형(On-premise) ──────────────────────────────────────────────
/** 구축형 품목의 category. 요금제 유형 판정(planType.ts)이 이 값으로 구축형을 알아본다. 화면에서 바꿀 수 없다. */
export const ONPREM_CATEGORY = '구축형';
/** On-premise (4Core) 표준단가. 실제 구축형 견적 9건과 사내 정가표가 같은 값. */
export const ONPREM_LICENSE_UNIT_PRICE = 200000000;
/** 구축형 라이선스 품목 설명에 넣는 구성 서버 5종 */
export const ONPREM_LICENSE_SERVERS: readonly string[] = [
  'eformsign Application Server',
  'Converter Server',
  'Documents Server',
  'Web Form Designer',
  'HTML5 Viewer',
];
/** 품목 행 「구분」 칸에서 고를 수 있는 값. 목록에 없는 값은 직접 입력한다. */
export const ONPREM_DIVISIONS: readonly string[] = ['운영계', '개발계', '재해복구'];
/** 구축형 인건비 등급 선택지. 등급별 기본 단가는 넣지 않는다(견적마다 다르다). */
export const ONPREM_GRADES: readonly string[] = ['특급', '고급', '중급', '초급'];
/**
 * 구축형 구분별 참고 문구 기본값. 그 구분에 품목이 있을 때만 구분 표 아래에 보인다. 줄 앞 「!」는 강조 표시다.
 * 3rd Party·테넌트 문구는 실제 구축형 견적서의 권장 업체 안내·테넌트 안내를 한 줄로 줄였다(2026-12-15).
 * 라이선스 성격(영구·사용권)과 3rd Party 계약·구매 안내는 아래 참고사항이 아니라 이 구분 참고에 둔다 — 실제 견적처럼
 * 해당 품목이 있을 때만 보이고, 아래 참고사항에는 견적 전체에 걸리는 참조 사항만 남긴다(2026-12-15).
 */
export const ONPREM_DEFAULT_SECTION_NOTES: Readonly<Partial<Record<'License' | 'ThirdParty' | 'Labor' | 'Tenant', string>>> = {
  License: [
    '- eformsign On-premise 라이선스는 영구 라이선스이며, 사용권은 End-User에게 제공합니다.',
    '- 사용자 수와 관계없이 서버(4Core)와 도메인 단위로 공급하며, 서버(노드)를 늘리거나 도메인을 나누어 구축하면 라이선스를 추가로 구매해야 합니다.',
    '- 독립된 법인이나 조직을 새 Account로 추가하려면 Account 추가 라이선스가 필요합니다.',
  ].join('\n'),
  ThirdParty: [
    '- 휴대폰 본인인증, 타임스탬프, 카카오 알림톡/SMS 서비스는 End-User가 서비스 제공사와 직접 계약해야 합니다.',
    '- 휴대폰 본인인증은 NICE평가정보, 타임스탬프는 한국정보인증, 카카오 알림톡/SMS는 NHN Cloud를 권장합니다.',
    '- 사업자 공동인증서를 쓰려면 End-User가 공동인증서 툴킷을 구매해 제공해야 합니다.',
    '- HWP 파일을 웹 폼 디자이너에 바로 올리려면 한컴 컨버터 라이선스를 따로 구매해야 합니다.',
  ].join('\n'),
  Labor: '- 본 용역비는 요구사항 협의 전에 산정한 금액입니다. 기술 검토 중 요구사항이 늘어나면 용역비가 추가될 수 있습니다.',
  Tenant: [
    '- 테넌트 라이선스는 매년 갱신하는 연간 라이선스이며, 활성 구매사 수를 기준으로 산정합니다.',
    '- 테넌트 사용료는 초기 도입 비용 및 서버 라이선스 유지보수 비용과 별도입니다.',
  ].join('\n'),
};
/**
 * 견적 합계에 넣지 않는 연간 반복 비용 구분. 구축형 견적서에서는 이 구분의 금액을 합계·총계·머리 견적금액에서 빼고
 * 총계 아래 「연간 테넌트 사용료」 한 줄로 따로 보인다(quoteCalcOptions → calculateQuote 의 annualSections).
 */
export const ONPREM_ANNUAL_SECTIONS: readonly CategorySection[] = ['Tenant'];
/** 유상 유지보수 요율 선택지(%). 20% 는 업데이트 포함. */
export const ONPREM_MAINTENANCE_RATES: readonly number[] = [10, 12, 15, 20];
export const ONPREM_DEFAULT_MAINTENANCE_RATE = 15;
export const ONPREM_UPDATE_INCLUDED_RATE = 20;
export const ONPREM_DEFAULT_FREE_MAINTENANCE_MONTHS = 12;
export const ONPREM_DEFAULT_PAYMENT_TERMS = '직불, 원청 기준에 따름';
/** 대금지불조건 선택지. 실제 구축형 견적서에 쓰인 문구다. 고르면 입력칸에 채워지고, 목록에 없는 조건은 직접 입력한다. */
export const ONPREM_PAYMENT_TERMS_OPTIONS: readonly string[] = [
  ONPREM_DEFAULT_PAYMENT_TERMS,
  '현금 또는 원청 결제조건',
  '세금계산서 발행 후 30일 이내 현금 결제',
];

/** 구축형 라이선스 품목 이름. 구성 프리셋이 바꿀 행을 이 이름으로 찾는다. */
export const ONPREM_LICENSE_ITEM_NAME = 'On-premise (4Core)';

const onpremLicenseItem = (division: string): Omit<QuoteItem, 'id'> => ({
  section: 'License',
  category: ONPREM_CATEGORY,
  division,
  item: ONPREM_LICENSE_ITEM_NAME,
  unitLabel: '4Core',
  qty: 1,
  unitPrice: ONPREM_LICENSE_UNIT_PRICE,
  discountPct: 0,
  notes: ONPREM_LICENSE_SERVERS.map(s => `- ${s}`).join('\n'),
});

/** 단가 없이 이름·단위만 넣는 구축형 품목. 단가는 영업이 견적마다 입력한다. */
const onpremNamedItem = (section: CategorySection, item: string, unitLabel: string, notes: string): Omit<QuoteItem, 'id'> => ({
  section,
  category: ONPREM_CATEGORY,
  division: '',
  item,
  unitLabel,
  qty: 1,
  unitPrice: '',
  discountPct: 0,
  notes,
});


export type OnpremLayoutId = 'single' | 'redundant' | 'redundantDr';
/**
 * 구축형 라이선스 구성 프리셋. 품목 탭의 「단일 / 이중화 / 이중화+재해복구」 버튼이 On-premise (4Core) 행을 이 구성으로 바꾼다.
 * 운영계 수량만 다르고, 재해복구는 별도 행(구분 「재해복구」)이다. 할인율은 비워 둔다(0%) — 견적마다 영업이 넣는다.
 */
export const ONPREM_LAYOUTS: ReadonlyArray<{ id: OnpremLayoutId; label: string; rows: ReadonlyArray<{ division: string; qty: number }> }> = [
  { id: 'single', label: '단일', rows: [{ division: '운영계', qty: 1 }, { division: '개발계', qty: 1 }] },
  { id: 'redundant', label: '이중화', rows: [{ division: '운영계', qty: 2 }, { division: '개발계', qty: 1 }] },
  { id: 'redundantDr', label: '이중화+재해복구', rows: [{ division: '운영계', qty: 2 }, { division: '개발계', qty: 1 }, { division: '재해복구', qty: 1 }] },
];
/** 구성 프리셋에서 운영계가 아닌 행(개발계·재해복구)의 비고. 하위 구성 5줄은 운영계 행에만 한 번 적는다(표 높이 절약). */
export const ONPREM_SAME_AS_PROD_NOTE = '운영계와 같은 구성';
/**
 * 구성 프리셋의 행 하나. On-premise (4Core) 라이선스 품목에 구분·수량만 바꾼 것이다.
 * 운영계 행만 하위 구성 5줄을 갖고, 개발계·재해복구 행 비고는 ONPREM_SAME_AS_PROD_NOTE 한 줄이다.
 * (빠른 추가의 「운영계·개발계 On-premise」 버튼은 행 하나씩 넣으므로 각 행에 5줄을 그대로 둔다.)
 */
export const onpremLayoutItem = (division: string, qty: number): Omit<QuoteItem, 'id'> => ({
  ...onpremLicenseItem(division),
  qty,
  ...(division === '운영계' ? {} : { notes: ONPREM_SAME_AS_PROD_NOTE }),
});

// 구독형 Personal 요금제 수치 (단일 정본). 프리셋 비고와 참고사항 렌더 변환(구독형 문구의 Business 수치를 Personal 로 바꿈)이 함께 쓴다.
export const PERSONAL_DOC_QUOTA = 50;
export const PERSONAL_OVERAGE_WON = 1000;
export const PERSONAL_OVERAGE_WON_TEXT = PERSONAL_OVERAGE_WON.toLocaleString('en-US');

export const QUICK_ADD_CATALOG: Record<
  string,
  { label: string; section: CategorySection; factory: QuickAddItemFactory; style: string }
> = {
  // 1. Cloud Service (SaaS) - Public
  public1k: {
    label: '이폼사인 Public 1K',
    section: 'SaaS',
    factory: () => ({
      section: 'SaaS',
      category: '문서 생성',
      item: '이폼사인 Public 1K',
      unitLabel: '건',
      qty: 1000,
      unitPrice: 1200,
      discountPct: 0,
      notes: '템플릿 등록 갯수 무제한 제공\n멤버 계정 초대 무제한\n카카오톡 알림톡/SMS 알림포함\nOpen API 무료 제공',
    }),
    style: 'bg-blue-50 text-blue-600 border border-blue-200 hover:bg-blue-100',
  },
  // 1. Cloud Service (SaaS) - General
  enterprise2000: {
    label: 'Enterprise 2,000건',
    section: 'SaaS',
    factory: () => ({
      section: 'SaaS',
      category: '문서 생성',
      item: 'eformsign Enterprise',
      unitLabel: '건',
      qty: 2000,
      unitPrice: 800,
      discountPct: 0,
      notes: '기업용 무제한 서명, 카카오톡/문자(OTP) 인증, Open API 포함',
    }),
    style: 'bg-blue-50 text-blue-600 border border-blue-200 hover:bg-blue-100',
  },
  additionalDoc: {
    label: '추가 문서',
    section: 'SaaS',
    factory: () => ({
      section: 'SaaS',
      category: '문서 생성',
      item: '추가 문서',
      unitLabel: '건',
      qty: 100,
      unitPrice: 800,
      discountPct: 100,
      notes: '추가 제공 문서',
    }),
    style: 'bg-blue-50 text-blue-600 border border-blue-200 hover:bg-blue-100',
  },
  creditDoc: {
    label: '충전형 문서',
    section: 'SaaS',
    factory: () => ({
      section: 'SaaS',
      category: '문서 충전',
      item: '충전형 문서',
      unitLabel: '건',
      qty: 100,
      unitPrice: 800,
      discountPct: 0,
      notes: '10건 이하 1,000원/건, 11건 이상 800원/건 (최대 3,000건)',
    }),
    style: 'bg-emerald-50 text-emerald-600 border border-emerald-200 hover:bg-emerald-100',
  },
  subscriptionBiz: {
    label: '구독형 Business',
    section: 'SaaS',
    factory: () => ({
      section: 'SaaS',
      category: '구독형',
      item: '구독형 Business',
      unitLabel: '개월',
      qty: 12,
      unitPrice: 40000,
      discountPct: 0,
      // 초과 단가 문구는 출력 시 견적일 기준으로 바뀐다(2027-01-01부터 800원/건). preview/overageNotice.ts 참고. 저장되는 기본 문구는 600원 그대로 둔다.
      notes: '멤버 무제한, 문서 100건/월 포함 (초과 시 600원/건)\n카카오톡 알림톡/SMS 알림 무제한\n템플릿 무제한\n일괄작성·대량전송\nURL로 문서 작성\n그룹 및 권한 설정\nAPI/Webhook 제공\n프리미엄 서비스 제공',
    }),
    style: 'bg-violet-50 text-violet-600 border border-violet-200 hover:bg-violet-100',
  },
  subscriptionPersonal: {
    label: '구독형 Personal',
    section: 'SaaS',
    factory: () => ({
      section: 'SaaS',
      category: '구독형',
      item: '구독형 Personal',
      unitLabel: '개월',
      qty: 12,
      unitPrice: 10000,
      discountPct: 0,
      notes: '멤버 1명, 문서 ' + PERSONAL_DOC_QUOTA + '건/월 포함 (초과 시 ' + PERSONAL_OVERAGE_WON_TEXT + '원/건)\n카카오톡 알림톡/SMS 알림 무제한\n템플릿 무제한\n일괄작성·대량전송\nURL로 문서 작성',
    }),
    style: 'bg-violet-50 text-violet-600 border border-violet-200 hover:bg-violet-100',
  },
  credit100k: {
    label: '유료 옵션 활용 가능 (10만)',
    section: 'Credit',
    factory: () => ({
      section: 'Credit',
      category: '추가 옵션',
      item: '유료 옵션 활용 가능',
      unitLabel: '-',
      qty: 1,
      unitPrice: 100000,
      discountPct: 0,
      notes: '휴대폰 본인확인(PASS) / 법인 공동인증 등\n유료 옵션 활용을 위한 크레딧\n* 옵션 비용에 따라 차감',
    }),
    style: 'bg-purple-50 text-purple-600 border border-purple-200 hover:bg-purple-100',
  },

  // 2. Professional Services (Premium Service)
  setupGeneral: {
    label: '일반 서식 세팅',
    section: 'Service',
    factory: () => ({
      section: 'Service',
      category: 'Professional Services',
      item: '일반 서식 세팅',
      unitLabel: '식',
      qty: 1,
      unitPrice: 100000,
      discountPct: 0,
      notes: '로직이 없는 단순 서식',
    }),
    style: 'bg-teal-50 text-teal-600 border border-teal-200 hover:bg-teal-100',
  },
  formSetup3Free: {
    label: '문서 세팅 3건',
    section: 'Service',
    factory: () => ({
      section: 'Service',
      category: 'Professional Services',
      item: '기본 문서 세팅(브랜딩 포함)',
      unitLabel: '건',
      qty: 3,
      unitPrice: 100000,
      discountPct: 100,
      notes: '초기 도입 컨설팅 제공',
    }),
    style: 'bg-teal-50 text-teal-600 border border-teal-200 hover:bg-teal-100',
  },
  accountSetupFree: {
    label: '계정 구성 지원',
    section: 'Service',
    factory: () => ({
      section: 'Service',
      category: 'Professional Services',
      item: '계정 구조 설정 및 기본 교육',
      unitLabel: '회',
      qty: 1,
      unitPrice: 1000000,
      discountPct: 100,
      notes: '맞춤 구성 가이드 및 지원',
    }),
    style: 'bg-teal-50 text-teal-600 border border-teal-200 hover:bg-teal-100',
  },
  training1HFree: {
    label: '사용자 교육 1H',
    section: 'Service',
    factory: () => ({
      section: 'Service',
      category: 'Professional Services',
      item: '사용자 교육(1시간)',
      unitLabel: '회',
      qty: 1,
      unitPrice: 200000,
      discountPct: 100,
      notes: '영업 담당자 집중 교육',
    }),
    style: 'bg-teal-50 text-teal-600 border border-teal-200 hover:bg-teal-100',
  },
  setupAccount: {
    label: '계정설정지원',
    section: 'Service',
    factory: () => ({
      section: 'Service',
      category: 'Professional Services',
      item: '계정설정지원',
      unitLabel: '식',
      qty: 1,
      unitPrice: 1000000,
      discountPct: 0,
      notes: '멤버 초대 및 권한 설정 가이드&지원\n초기 세팅 무료 제공\n* 유효기간 : 계약 후 1년 이내',
    }),
    style: 'bg-teal-50 text-teal-600 border border-teal-200 hover:bg-teal-100',
  },
  training1h: {
    label: '사용자 교육 (1H)',
    section: 'Service',
    factory: () => ({
      section: 'Service',
      category: 'Professional Services',
      item: '사용자 교육 (1H)',
      unitLabel: '회',
      qty: 1,
      unitPrice: 500000,
      discountPct: 0,
      notes: '실무자 온라인 교육\n사용자 교육 장소 : 서울로 한정\n* 온라인 대체 가능',
    }),
    style: 'bg-teal-50 text-teal-600 border border-teal-200 hover:bg-teal-100',
  },
  brandingKakao: {
    label: '카카오톡 브랜딩',
    section: 'Service',
    factory: () => ({
      section: 'Service',
      category: 'Professional Services',
      item: '카카오톡 브랜딩',
      unitLabel: '식',
      qty: 1,
      unitPrice: 500000,
      discountPct: 0,
      notes: '기관 카카오톡 비즈니스채널 발송 연동',
    }),
    style: 'bg-teal-50 text-teal-600 border border-teal-200 hover:bg-teal-100',
  },
  brandingSms: {
    label: 'SMS 발신 번호 변경',
    section: 'Service',
    factory: () => ({
      section: 'Service',
      category: 'Professional Services',
      item: 'SMS 발신 번호 변경',
      unitLabel: '식',
      qty: 1,
      unitPrice: 500000,
      discountPct: 0,
      notes: '기관 발신번호 연동\n최초 1회 연동 비용 발생',
    }),
    style: 'bg-teal-50 text-teal-600 border border-teal-200 hover:bg-teal-100',
  },
  brandingEmail: {
    label: '이메일 발송 주소 변경',
    section: 'Service',
    factory: () => ({
      section: 'Service',
      category: 'Professional Services',
      item: '이메일 발송 주소 변경',
      unitLabel: '식',
      qty: 1,
      unitPrice: 1000000,
      discountPct: 0,
      notes: '고객사 지정 이메일 주소 발송',
    }),
    style: 'bg-teal-50 text-teal-600 border border-teal-200 hover:bg-teal-100',
  },

  // 3. Paid Options (Unit Prices)
  addOnSmsAlert: {
    label: 'SMS 알림 (국외)',
    section: 'Option',
    factory: () => ({
      section: 'Option',
      category: '추가 옵션',
      item: 'SMS 알림 (국외)',
      unitLabel: '건',
      qty: 1,
      unitPrice: 100,
      discountPct: 0,
      notes: '',
    }),
    style: 'bg-amber-50 text-amber-600 border border-amber-200 hover:bg-amber-100',
  },
  addOnSmsEmailAuth: {
    label: 'SMS 이메일 인증',
    section: 'Option',
    factory: () => ({
      section: 'Option',
      category: '추가 옵션',
      item: 'SMS 이메일 인증',
      unitLabel: '건',
      qty: 1,
      unitPrice: 20,
      discountPct: 0,
      notes: '시도 건 수로 과금',
    }),
    style: 'bg-amber-50 text-amber-600 border border-amber-200 hover:bg-amber-100',
  },
  addOnPersonalAuth: {
    label: '개인 인증 (통신사/PASS)',
    section: 'Option',
    factory: () => ({
      section: 'Option',
      category: '추가 옵션',
      item: '개인 인증 서비스 (통신사/PASS 본인확인)',
      unitLabel: '건',
      qty: 1,
      unitPrice: 50,
      discountPct: 0,
      notes: '시도 건 수로 과금\n수신자가 PASS 앱 미설치한 경우, 문자(SMS) 인증으로 진행',
    }),
    style: 'bg-amber-50 text-amber-600 border border-amber-200 hover:bg-amber-100',
  },
  addOnCorpAuth: {
    label: '법인 인증 서비스',
    section: 'Option',
    factory: () => ({
      section: 'Option',
      category: '추가 옵션',
      item: '법인 인증 서비스 (법인 공동인증서)',
      unitLabel: '건',
      qty: 1,
      unitPrice: 50,
      discountPct: 0,
      notes: '시도 건 수로 과금',
    }),
    style: 'bg-amber-50 text-amber-600 border border-amber-200 hover:bg-amber-100',
  },
  addOnTimestamp: {
    label: '타임스탬프',
    section: 'Option',
    factory: () => ({
      section: 'Option',
      category: '추가 옵션',
      item: '타임스탬프 (시점확인 서비스 TSA)',
      unitLabel: '건',
      qty: 1,
      unitPrice: 500,
      discountPct: 0,
      notes: '',
    }),
    style: 'bg-amber-50 text-amber-600 border border-amber-200 hover:bg-amber-100',
  },
  addOnEdocStorage: {
    label: '공인전자문서보관소',
    section: 'Option',
    factory: () => ({
      section: 'Option',
      category: '추가 옵션',
      item: '공인전자문서보관소 (공전소)',
      unitLabel: '건',
      qty: 1,
      unitPrice: 100,
      discountPct: 0,
      notes: '문서 1건 당 1MB, 5년 보관 기준',
    }),
    style: 'bg-amber-50 text-amber-600 border border-amber-200 hover:bg-amber-100',
  },
  addOnKakaoBrand: {
    label: '카카오톡 브랜딩 (발송)',
    section: 'Option',
    factory: () => ({
      section: 'Option',
      category: '추가 옵션',
      item: '카카오톡 브랜딩 (고객사 지정 카카오톡 채널로 발송)',
      unitLabel: '건',
      qty: 1,
      unitPrice: 500000,
      discountPct: 0,
      notes: '미 신청 시, eformsign 카카오톡 채널에서 발송',
    }),
    style: 'bg-amber-50 text-amber-600 border border-amber-200 hover:bg-amber-100',
  },
  addOnSmsCallerId: {
    label: 'SMS 발신번호 (발송)',
    section: 'Option',
    factory: () => ({
      section: 'Option',
      category: '추가 옵션',
      item: 'SMS 발신번호 (고객사 지정 대표번호로 발송)',
      unitLabel: '건',
      qty: 1,
      unitPrice: 500000,
      discountPct: 0,
      notes: '미 신청 시, 발신번호: 02-6188-8288',
    }),
    style: 'bg-amber-50 text-amber-600 border border-amber-200 hover:bg-amber-100',
  },
  addOnEmailFrom: {
    label: '이메일 발송주소 (발송)',
    section: 'Option',
    factory: () => ({
      section: 'Option',
      category: '추가 옵션',
      item: '이메일 발송주소 (고객사 지정 이메일주소로 발송)',
      unitLabel: '건',
      qty: 1,
      unitPrice: 1000000,
      discountPct: 0,
      notes: '미 신청 시, 발신 이메일 주소: no-reply@eformsign.com',
    }),
    style: 'bg-amber-50 text-amber-600 border border-amber-200 hover:bg-amber-100',
  },
  // 구축형(On-premise). category 는 모두 ONPREM_CATEGORY('구축형')라 요금제 유형이 구축형으로 판정된다.
  // 가격은 실제 구축형 견적 9건과 사내 정가표가 같은 값(On-premise 4Core 200,000,000원)만 넣고, 나머지는 이름·단위만 둔다.
  onpremLicenseProd: {
    label: '운영계 On-premise (4Core)',
    section: 'License',
    factory: () => onpremLicenseItem('운영계'),
    style: 'bg-blue-50 text-blue-600 border border-blue-200 hover:bg-blue-100',
  },
  onpremLicenseDev: {
    label: '개발계 On-premise (4Core)',
    section: 'License',
    factory: () => onpremLicenseItem('개발계'),
    style: 'bg-blue-50 text-blue-600 border border-blue-200 hover:bg-blue-100',
  },
  onpremAccount: {
    label: 'Account 추가',
    section: 'License',
    factory: () => onpremNamedItem('License', 'Account 추가 (영구)', '식', '독립된 법인·조직을 새 Account로 추가할 때 필요'),
    style: 'bg-blue-50 text-blue-600 border border-blue-200 hover:bg-blue-100',
  },
  onpremDialogueFlow: {
    label: 'Dialogue Flow',
    section: 'License',
    factory: () => onpremNamedItem('License', 'Dialogue Flow (영구)', '4Core', ''),
    style: 'bg-blue-50 text-blue-600 border border-blue-200 hover:bg-blue-100',
  },
  onpremSealManagement: {
    label: '인장관리',
    section: 'License',
    factory: () => onpremNamedItem('License', '인장관리 (영구)', '식', ''),
    style: 'bg-blue-50 text-blue-600 border border-blue-200 hover:bg-blue-100',
  },
  onpremThirdParty: {
    label: '3rd Party 품목',
    section: 'ThirdParty',
    factory: () => onpremNamedItem('ThirdParty', '법인 공동인증 툴킷 (PKI Tool Kit)', '식', ''),
    style: 'bg-purple-50 text-purple-600 border border-purple-200 hover:bg-purple-100',
  },
  onpremIntegration: {
    label: '이폼사인 연동 (인건비)',
    section: 'Labor',
    factory: () => ({
      ...onpremNamedItem('Labor', '이폼사인 연동 (분석·설계·시스템 연계·기술 지원)', 'M/M', '* 비상주 개발'),
      negotiable: true,
    }),
    style: 'bg-teal-50 text-teal-600 border border-teal-200 hover:bg-teal-100',
  },
  onpremTenant: {
    label: '테넌트 (연간)',
    section: 'Tenant',
    factory: () => onpremNamedItem('Tenant', '활성 구매사 기준 Tenant License (연간)', '테넌트', '매년 갱신하는 연간 라이선스'),
    style: 'bg-amber-50 text-amber-600 border border-amber-200 hover:bg-amber-100',
  },
};

// 참고사항 기본 문구 두 벌 (단일 정본). 충전형 = 영업 캡처 충전형 8문장, 구독형 = 9문장.
// 구독형 4번의 단가(600원)는 저장 문구이고, 견적일 기준 800원 전환은 렌더 때 applyReferenceNoteOverage 가 한다.
export const PREPAID_REFERENCE_NOTES: readonly string[] = [
  '본 견적은 『{고객사명}의 전자계약 서비스 eformsign 도입』에 한하여 적용되는 견적입니다.',
  '계약기간: 계약 시작일로부터 1년입니다.',
  '문서 사용기한: 계약 시작일로부터 최대 2년까지 사용할 수 있습니다.',
  '문서 소진 시, 본 견적에 포함된 사항 외에 별도로 사용된 유료 옵션은 실제 사용량에 따라 일괄 청구됩니다.',
  '클라우드 서비스 업데이트로 추가된 신규 기능은 무상으로 제공합니다. (일부 기능은 유상이며, 반영 전에 공지합니다.)',
  '본 계약은 상호 신뢰를 바탕으로 체결하며, 분쟁이 있을 경우 상관례에 따라 상호 협의하여 해결합니다.',
  'Trial 기간 동안 API 연동 기술지원을 요청하시면 유선 및 원격으로 지원합니다.',
  '기타 사항은 www.eformsign.com 이용약관에 따릅니다.',
];

export const SUBSCRIPTION_REFERENCE_NOTES: readonly string[] = [
  PREPAID_REFERENCE_NOTES[0],
  '청구일: 익월 1일에 청구하고, 7일에 등록된 카드로 결제합니다.',
  '구독형 Business 요금제는 매월 기본 문서 100건을 제공하며, 남은 문서는 이월되지 않습니다.',
  '초과 이용 문서에 대한 금액(1건당 600원)은 추후 인상될 수 있습니다.',
  '본 견적에 포함된 사항 외에 별도로 사용된 유료 옵션은 실제 사용량에 따라 일괄 청구됩니다.',
  PREPAID_REFERENCE_NOTES[4],
  PREPAID_REFERENCE_NOTES[5],
  PREPAID_REFERENCE_NOTES[6],
  PREPAID_REFERENCE_NOTES[7],
];

// 구축형(On-premise) 참고사항 기본 세트 (단일 정본). 실제 구축형 견적서 9건에 거의 같게 들어간 문구를 정리했다.
// 견적 전체에 걸리는 참조 사항만 둔다. 라이선스 성격·3rd Party 안내는 ONPREM_DEFAULT_SECTION_NOTES(구분 참고)로 옮겼다(2026-12-15).
// 새 견적·구축형 전환 때 기본값으로만 쓰인다. 이미 저장한 견적의 참고사항(사용자 편집 내용)은 바꾸지 않는다.
// {프로젝트명}·{무상유지보수기간}·{유지보수요율} 는 저장 문구에 그대로 두고 렌더 때 renderReferenceNote 가 바꾼다.

/** 구축형 유상 유지보수 기본 문구(실제 견적서 문구, 2026-12-15 사용자 승인). 저장 문구는 이 글자 그대로 둔다. */
export const ONPREM_MAINTENANCE_NOTE =
  '유상 유지보수 요율: 라이선스 품목 공급가의 연 {유지보수요율} 적용 (업그레이드 및 정기 점검, 기능 추가 희망 시 별도 협의)';
/**
 * 요율이 ONPREM_UPDATE_INCLUDED_RATE(20%)일 때 위 기본 문구 대신 보이는 문장. 20% 는 업데이트·기능 추가를 포함한 요율이라
 * 「기능 추가 희망 시 별도 협의」와 함께 쓰면 앞뒤가 맞지 않는다. 저장 문구는 바꾸지 않고 렌더 때만 바꾼다(buildOnpremNoteVars).
 */
export const ONPREM_MAINTENANCE_NOTE_UPDATE_INCLUDED = `유상 유지보수 요율: 업데이트·기능 추가 희망 시 라이선스 품목 공급가의 연 ${ONPREM_UPDATE_INCLUDED_RATE}% 적용`;
/**
 * PR #29(2026-12-15 배포)의 유지보수 기본 문구. 그때 저장한 견적에 들어 있을 수 있어, 불러올 때 이 글자와 정확히 같은 줄만
 * ONPREM_MAINTENANCE_NOTE 로 바꾼다(migrateLegacyOnpremNotes). {연간유지보수비} 자리표시자 치환은 이 옛 문구·사용자 문구를 위해 남긴다.
 */
export const ONPREM_LEGACY_MAINTENANCE_NOTE =
  '유상 유지보수 요율: 라이선스 품목 공급가의 연 {유지보수요율}입니다(연간 {연간유지보수비}). 업그레이드·기능 추가는 별도로 협의합니다.';

export const ONPREM_REFERENCE_NOTES: readonly string[] = [
  '본 견적은 『{프로젝트명}』 프로젝트에만 적용되며, 다른 사업의 비교·참조 자료로 쓸 수 없습니다.',
  '라이선스 비용에는 설치·구성·교육 등 기술 지원과 UI 공통 테마 변경(CI, Color, Font)이 포함됩니다.',
  '무상 유지보수 기간: {무상유지보수기간}',
  ONPREM_MAINTENANCE_NOTE,
  '본 견적에 적히지 않은 사항은 별도 협의에 따라 진행합니다.',
];

/**
 * 구축형 참고사항에 필요할 때만 덧붙이는 문구 모음. 기본 세트에는 없고, 기본 정보 탭의 버튼으로 한 번에 넣는다(새 스위치를 두지 않는다).
 */
export const ONPREM_OPTIONAL_NOTES: ReadonlyArray<{ id: 'estimate' | 'budget'; label: string; text: string }> = [
  {
    id: 'estimate',
    label: '가견적 문구',
    text: '본 견적은 지금까지 확인된 요구사항으로 산정한 가견적입니다. 세부 요구사항과 개발 범위가 정해지면 금액이 달라질 수 있습니다.',
  },
  {
    // 공공기관이 차년도 예산을 잡으려고 받는 견적. 기관명 자리표시자는 넣지 않는다(2026-12-15).
    id: 'budget',
    label: '예산 수립용 문구',
    text: '본 견적은 차년도 구축형 사업 예산을 세우고 검토하기 위한 참고용입니다. 사업 범위와 세부 요구사항이 정해지면 개발 범위와 투입 인력을 기준으로 다시 산정하며, 이에 따라 인건비와 총 견적 금액이 달라질 수 있습니다.',
  },
];

// 기본 참조 사항 (견적서 작성 시 기본값으로 사용). 충전형 세트의 별칭이다.
export const DEFAULT_REFERENCE_NOTES = PREPAID_REFERENCE_NOTES;
