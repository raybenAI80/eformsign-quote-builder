import type { CategoryLabel, CategorySection } from './constants';

export interface QuoteItem {
  id: string;
  section: CategorySection;
  category: string;
  /** 구축형 품목의 「구분」 칸(운영계·개발계·재해복구 등). SaaS 견적에서는 쓰지 않는다. */
  division?: string;
  /** 금액을 「협의 필요」로 표시하는 행. 계산에서 정가·공급가를 0원으로 보고 합계에서 뺀다. */
  negotiable?: boolean;
  /** 구축형 인건비 행의 「등급」(특급·고급·중급·초급 또는 직접 입력). 수량은 M/M(소수 1자리)로 쓴다. */
  grade?: string;
  /** 구축형 표의 「비고」 칸(여러 줄, 일반 글자). 줄 앞 「!」는 빨간 글자로 강조한다. SaaS 견적서에는 나오지 않는다. */
  remark?: string;
  item: string;
  unitLabel: string;
  qty: number;
  unitPrice: number | string;
  discountPct: number;
  /** 할인단가 직접 입력 시 저장. 있으면 discountPct 역산 대신 이 값 × qty로 계산 */
  offerUnitPrice?: number;
  notes: string;
  /** @deprecated Use `notes` instead. Legacy compatibility field. */
  note?: string;
}

export interface QuoteMeta {
  quoteNo: string;
  quoteDate: string;
  validityDays: number;
  /** 견적 기한 (개월 단위). 기본 1개월. validityDays보다 우선 적용 */
  validityMonths?: number;
  customerName: string;
  customerManager: string;
  customerEmail: string;
  customerContact: string;
  supplier: string;
  contactInitials: string;
  issueSequence: string;
  contactName: string;
  contactTitle: string;
  contactDirect: string;
  contactMobile: string;
  contactEmail: string;
  salesManager: string;
  salesEmail: string;
  salesContact: string;
  vatRate: number;
  title: string;
  subtitle: string;
  sealMode: 'stamped' | 'omitted' | 'hidden';
  /** 직인 이미지 (base64 data URL). sealMode='stamped'일 때 사용 */
  sealImage?: string;
  /** 직인 크기 (px). 기본 48 */
  sealSize?: number;
  /** 직인 수평 오프셋 (px). 0=대표이사명 바로 옆 */
  sealOffsetX?: number;
  /** 직인 수직 오프셋 (px). 0=기본 위치 */
  sealOffsetY?: number;
  brandingMode: 'ai' | 'default' | 'public' | 'onprem';
  referenceNotes: string[];
  bizNoLink: string;
  bankAccountLink: string;
  showDiscount?: boolean;
  sector?: 'general' | 'public' | 'subsidy';
  /** 지원사업용(subsidy) 모드에서 정가합계에 적용하는 지원율 (%) */
  subsidyRate?: number;
  /** 끝전 절사 단위 (10000 | 100000 | 1000000). 0 또는 미설정 = 사용 안 함 */
  roundingUnit?: number;
  /** 구축형 견적서 머리의 「프로젝트」. 고객 값이라 초기화·앱 로드 복원 때 비운다. */
  projectName?: string;
  /** 구축형 견적서 머리의 「대금지불조건」(견적 단위 설정) */
  paymentTerms?: string;
  /** 구축형 유상 유지보수 요율(%, 견적 단위 설정). 연간 금액 = 라이선스 구분 공급가 × 요율 */
  maintenanceRate?: number;
  /** 구축형 무상 유지보수 기간(개월, 견적 단위 설정) */
  freeMaintenanceMonths?: number;
  /**
   * 구축형 구분별 참고 문구(구분 표 바로 아래에 보인다, 여러 줄). 견적 내용이라 초기화 때 기본값으로 돌아가고 복원 때 유지된다.
   * 키가 없으면 기본 문구, 빈 문자열이면 보이지 않는다. 줄 앞 「!」는 강조.
   */
  onpremSectionNotes?: Partial<Record<OnpremSectionKey, string>>;
  /**
   * 구축형 합계 칸 위에 「정가 합계」「할인 금액(전체 할인율)」 두 줄을 보일지(견적 단위 설정, 기본 꺼짐).
   * 초기화 때 꺼지고 복원·저장 견적 불러오기 때 유지된다. 이 필드가 없는 옛 저장본은 꺼진 것으로 본다.
   */
  showListPriceTotal?: boolean;
}

/** 구축형 구분 키(constants.ts ONPREM_SECTIONS 와 같은 값) */
export type OnpremSectionKey = 'License' | 'ThirdParty' | 'Labor' | 'Tenant';

export interface CalculatedRow extends QuoteItem {
  msrp: number;
  offer: number;
  // Compatibility fields added at runtime
  price: number;
  offerPrice: number;
  discountRate: number;
  note?: string;
}

export interface CalculationResult {
  rows: CalculatedRow[];
  msrpSum: number;
  offerSum: number;
  vat: number;
  vatRate: number;
  grand: number;
  supplyPriceSum: number;
  vatSum: number;
  totalDiscountPct: number;
  docsPaidQty: number;
  perDocPaid: number;
  /** 지원사업용일 때 정가합계 × 지원율로 계산된 금액 (그 외 0) */
  subsidyAmount: number;
  /** 지원율 (%) - subsidy 모드에서만 의미 */
  subsidyRate: number;
  /** 계산이 지원사업용 모드였는지 플래그 */
  isSubsidy: boolean;
  /** 행별 할인 금액 (정가합계 - 절사 전 공급가액). 끝전 절사와 중복 표기되지 않도록 절사 전 기준 */
  discountAmount: number;
  /** 끝전 절사로 깎인 금액 (미적용 시 0) */
  roundingCut: number;
  /** 적용된 절사 단위 (미적용 시 0) */
  roundingUnit: number;
  /** 합계에서 뺀 연간 반복 비용 구분(구축형 테넌트) 행의 공급가 합. 그런 구분이 없으면 0 */
  annualOfferSum: number;
}

export interface QuotePreset {
  id: string;
  name: string;
  createdAt: string;
  meta: QuoteMeta;
  items: QuoteItem[];
  summary?: {
    msrpSum: number;
    offerSum: number;
    grand: number;
  };
}

export interface QuoteSnapshot {
  id: string;
  label: string;
  createdAt: string;
  meta: QuoteMeta;
  items: QuoteItem[];
  summary: {
    msrpSum: number;
    offerSum: number;
    grand: number;
  };
}

export interface SavedQuote {
  id: string;
  name: string;
  meta: QuoteMeta;
  items: QuoteItem[];
  savedAt: string;
  summary?: {
    msrpSum: number;
    offerSum: number;
    grand: number;
  };
  /**
   * 저장 당시의 구분 이름(문서·크레딧 등). 불러오기와 병합 PDF 는 이 값을 쓴다.
   * 이 필드가 생기기 전에 저장한 견적서에는 없으므로, 없으면 현재 화면의 구분 이름으로 대신한다.
   */
  categoryLabels?: CategoryLabel[];
}
