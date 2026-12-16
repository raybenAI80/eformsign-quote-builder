import { toast } from 'sonner';
import { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { invalidateItemUndo } from '../utils/itemUndo';
import { restoreCustomerPlaceholders } from '../utils/referenceNotes';
import { alignNotesWithBranding, builtInNotes, notesForType, type NoteSetType } from '../utils/referenceNoteSets';
import {
  QuoteItem,
  QuoteMeta,
  CalculationResult,
  CalculatedRow,
  QuotePreset,
  QuoteSnapshot,
} from '../types';
import { parseNum, clamp, safeParse } from '../utils/helpers';
import { normalizeUnitPrice } from '../utils/thousands';
import { removeLegacyStorageKeys } from '../utils/legacyStorageCleanup';
import {
  DATA_KEY,
  SUPPLIER_PROFILE,
  CategoryLabel,
  DEFAULT_CATEGORY_LABELS,
  DEFAULT_REFERENCE_NOTES,
  ONPREM_DEFAULT_FREE_MAINTENANCE_MONTHS,
  ONPREM_DEFAULT_MAINTENANCE_RATE,
  ONPREM_DEFAULT_PAYMENT_TERMS,
  ONPREM_ANNUAL_SECTIONS,
  type CategorySection,
  mergeCategoryLabels,
} from '../constants';
import { onpremSettings, effectiveAnnualSections } from '../utils/onpremQuote';

interface StoredQuoteData {
  meta: QuoteMeta;
  items: QuoteItem[];
  presets?: QuotePreset[];
  history?: QuoteSnapshot[];
  categoryLabels?: CategoryLabel[];
}

const HISTORY_LIMIT = 10;
const PRESET_LIMIT = 10;

export const generateId = (): string => {
  // crypto is available in modern browsers and Node.js 19+
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    const buffer = new Uint8Array(16);
    crypto.getRandomValues(buffer);
    buffer[6] = (buffer[6] & 0x0f) | 0x40;
    buffer[8] = (buffer[8] & 0x3f) | 0x80;
    const hex = Array.from(buffer, b => b.toString(16).padStart(2, '0'));
    return (
      hex.slice(0, 4).join('') +
      '-' +
      hex.slice(4, 6).join('') +
      '-' +
      hex.slice(6, 8).join('') +
      '-' +
      hex.slice(8, 10).join('') +
      '-' +
      hex.slice(10, 16).join('')
    );
  }
  return `id-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
};

export const formatSequence = (raw: string | null | undefined): string => {
  if (!raw) return '';
  const digits = raw.replace(/\D/g, '');
  // Keep only digits, do not auto-pad; cap length to avoid runaway input
  return digits.slice(0, 6);
};

export const buildQuoteNo = (initials: string | null | undefined, quoteDate: string | null | undefined, sequence: string | null | undefined): string => {
  const cleanedInitials = (initials || '').trim().toUpperCase() || 'AA';
  const datePart = quoteDate
    ? quoteDate.replace(/-/g, '')
    : getLocalToday().replace(/-/g, '');
  const seqPart = formatSequence(sequence);
  return `FORCS-EFS-${cleanedInitials}-${datePart}${seqPart}`;
};

// Local-date YYYY-MM-DD (toISOString is UTC, which is off by one day around KST midnight)
export const getLocalToday = (date: Date = new Date()): string => {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

// Parse 'YYYY-MM-DD' as LOCAL midnight (new Date('YYYY-MM-DD') is UTC midnight).
// Falls back to today when the string is empty or malformed.
export const parseLocalDate = (dateStr?: string): Date => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr ?? '');
  if (!m) {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), now.getDate());
  }
  return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
};

// dateStr + n days, computed in local time, returned as local YYYY-MM-DD
export const addDaysLocal = (dateStr: string | undefined, days: number): string => {
  const d = parseLocalDate(dateStr);
  d.setDate(d.getDate() + days);
  return getLocalToday(d);
};

// dateStr + n months in local time; clamps to month end (e.g. 01-31 + 1 → 02-28/29)
export const addMonthsLocal = (dateStr: string | undefined, months: number): string => {
  const d = parseLocalDate(dateStr);
  const day = d.getDate();
  d.setMonth(d.getMonth() + months);
  if (d.getDate() !== day) d.setDate(0);
  return getLocalToday(d);
};

// Last valid day of an N-month period that includes dateStr itself (Korean Civil Code art. 160):
// same day-of-month N months later minus 1 day; if that day does not exist, the month's last day
export const addValidityEndLocal = (dateStr: string | undefined, months: number): string => {
  const d = parseLocalDate(dateStr);
  const day = d.getDate();
  d.setMonth(d.getMonth() + months);
  if (d.getDate() !== day) d.setDate(0);
  else d.setDate(d.getDate() - 1);
  return getLocalToday(d);
};

export const createDefaultMeta = (): QuoteMeta => {
  const today = getLocalToday();
  return {
    quoteNo: '',
    quoteDate: today,
    validityDays: 30,
    validityMonths: 1,
    customerName: '',
    customerManager: '',
    customerEmail: '',
    customerContact: '',
    supplier: SUPPLIER_PROFILE.companyName,
    contactInitials: '',
    issueSequence: '',
    contactName: '',
    contactTitle: '',
    contactDirect: '',
    contactMobile: '',
    contactEmail: '',
    salesManager: '',
    salesEmail: '',
    salesContact: '',
    vatRate: 10,
    title: '이폼사인 견적서',
    subtitle: '',
    brandingMode: 'default',
    sealMode: 'hidden',
    referenceNotes: [...DEFAULT_REFERENCE_NOTES],
    bizNoLink: SUPPLIER_PROFILE.bizNoLink,
    bankAccountLink: SUPPLIER_PROFILE.bankAccountLink,
    showDiscount: true,
    sector: 'general',
    subsidyRate: 0,
    roundingUnit: 0,
    projectName: '',
    paymentTerms: ONPREM_DEFAULT_PAYMENT_TERMS,
    maintenanceRate: ONPREM_DEFAULT_MAINTENANCE_RATE,
    freeMaintenanceMonths: ONPREM_DEFAULT_FREE_MAINTENANCE_MONTHS,
  };
};

// 빈 상태로 새 견적을 시작할 때 사용할 메타 (오늘 날짜만 채우고 나머지는 비움)
export const createEmptyMeta = (): QuoteMeta => {
  const today = getLocalToday();
  return {
    quoteNo: '',
    quoteDate: today,
    validityDays: 0,
    customerName: '',
    customerManager: '',
    supplier: '',
    contactInitials: '',
    issueSequence: '',
    contactName: '',
    contactTitle: '',
    contactDirect: '',
    contactMobile: '',
    contactEmail: '',
    customerEmail: '',
    customerContact: '',
    salesManager: '',
    salesEmail: '',
    salesContact: '',
    vatRate: 10,
    title: '',
    subtitle: '',
    brandingMode: 'default',
    sealMode: 'hidden',
    referenceNotes: [...DEFAULT_REFERENCE_NOTES],
    bizNoLink: SUPPLIER_PROFILE.bizNoLink,
    bankAccountLink: SUPPLIER_PROFILE.bankAccountLink,
    showDiscount: true,
    sector: 'general',
    subsidyRate: 0,
    roundingUnit: 0,
    projectName: '',
    paymentTerms: ONPREM_DEFAULT_PAYMENT_TERMS,
    maintenanceRate: ONPREM_DEFAULT_MAINTENANCE_RATE,
    freeMaintenanceMonths: ONPREM_DEFAULT_FREE_MAINTENANCE_MONTHS,
  };
};

// Sales-side (our company) fields kept across "새 견적서" reset (settings: RESET_SETTINGS_META_KEYS); customer info and quote content are cleared
export const RESET_PRESERVED_META_KEYS = [
  'contactInitials',
  'contactName',
  'contactTitle',
  'contactDirect',
  'contactMobile',
  'contactEmail',
  'salesManager',
  'salesEmail',
  'salesContact',
] as const satisfies readonly (keyof QuoteMeta)[];

// Customer-side fields cleared whenever a new quote starts (reset button or app load restore)
export const RESET_CUSTOMER_META_KEYS = [
  'customerName',
  'customerManager',
  'customerEmail',
  'customerContact',
  'projectName',
] as const satisfies readonly (keyof QuoteMeta)[];

// Company/option settings kept across the reset button: seal (image·size·position·mode), quote type,
// on-prem maintenance settings, discount-column toggle, attachment links.
// The rounding unit is NOT kept: rounding depends on the customer sector (subsidy quotes ignore it), and the
// sector goes back to general on reset, so a kept unit silently started cutting the next quote (2026-12-15 review).
// They are not customer data, and a reset that silently dropped them sent out PDFs without the seal
// or with the wrong quote type (2026-12-15 UX audit #1). Restore on app load keeps them too.
export const RESET_SETTINGS_META_KEYS = [
  'brandingMode',
  'sealMode',
  'sealImage',
  'sealSize',
  'sealOffsetX',
  'sealOffsetY',
  'maintenanceRate',
  'freeMaintenanceMonths',
  'showDiscount',
  'bizNoLink',
  'bankAccountLink',
] as const satisfies readonly (keyof QuoteMeta)[];

/** Reference-note set that matches a quote type: on-prem quotes get the on-prem set, SaaS types the prepaid set. */
export const resetNoteSetType = (brandingMode: QuoteMeta['brandingMode']): NoteSetType =>
  brandingMode === 'onprem' ? 'onprem' : 'prepaid';

// Meta for a new quote: empty meta (quoteDate = local today) keeping sales-contact fields and
// company/option settings from prev. Reference notes go back to the default set of the kept quote type
// (notesFor lets the hook use the user's saved default; tests use the built-in sets).
export const buildResetMeta = (
  prev: QuoteMeta,
  notesFor: (type: NoteSetType) => string[] = builtInNotes
): QuoteMeta => {
  const next = createEmptyMeta();
  for (const key of RESET_PRESERVED_META_KEYS) {
    next[key] = prev[key] ?? '';
  }
  const keep = <K extends (typeof RESET_SETTINGS_META_KEYS)[number]>(key: K) => {
    if (prev[key] !== undefined) next[key] = prev[key];
  };
  RESET_SETTINGS_META_KEYS.forEach(keep);
  next.referenceNotes = notesFor(resetNoteSetType(next.brandingMode));
  return next;
};

// Meta restored from local storage on app load = a new quote: quoteDate becomes today (local),
// customer fields are cleared, sales-contact and other fields are kept.
// quoteNo is re-derived by the initials/date/sequence effect in useQuote. Presets/history are not routed here.
export const normalizeRestoredMeta = (meta: QuoteMeta & { aiBranding?: boolean }, items?: QuoteItem[]): QuoteMeta => {
  const next: QuoteMeta = { ...ensureMetaDefaults(meta, items), quoteDate: getLocalToday() };
  for (const key of RESET_CUSTOMER_META_KEYS) {
    next[key] = '';
  }
  return next;
};

/** 다시 열 때 비워질 고객사 칸(고객사명·담당자·이메일·연락처·프로젝트명)에 값이 하나라도 있었는지 */
export const hadCustomerInfo = (meta: Partial<QuoteMeta>): boolean =>
  RESET_CUSTOMER_META_KEYS.some(key => String(meta[key] ?? '').trim() !== '');

const cloneMeta = (meta: QuoteMeta): QuoteMeta => ({ ...meta });
/** 이전 버전이 구분 칸에 저장한 약어 「DR」은 「재해복구」로 바꾼다(2026-12-15 이름 변경). 직접 입력한 다른 값은 그대로 둔다. */
const migrateDivision = (division: string | undefined): string | undefined =>
  division !== undefined && division.trim() === 'DR' ? '재해복구' : division;

/** 이전 버전이 저장한 깨진 단가 문자열("2,00000")을 숫자로 정리하고, 구분 「DR」을 「재해복구」로 바꾼다. 글자 단가("별도 협의")는 그대로 둔다. */
export const normalizeItems = (items: QuoteItem[]): QuoteItem[] =>
  items.map(item => {
    const next: QuoteItem = { ...item, unitPrice: normalizeUnitPrice(item.unitPrice) };
    if (item.division !== undefined) next.division = migrateDivision(item.division);
    return next;
  });

const cloneItems = (items: QuoteItem[]): QuoteItem[] => normalizeItems(items);

/**
 * 저장된 meta(앱 로드 복원·템플릿·기록)를 지금 형식으로 맞춘다. items 를 주면 SaaS 참고사항 세트(충전형·구독형)를 고를 때 쓴다.
 * 견적서 종류와 어긋난, 고치지 않은 참고사항 세트는 그 종류의 세트로 바꾼다(withBrandingNotes, 2026-12-15).
 */
const ensureMetaDefaults = (meta: QuoteMeta & { aiBranding?: boolean }, items?: QuoteItem[]): QuoteMeta => {
  const legacyAi = typeof meta.aiBranding === 'boolean' ? meta.aiBranding : undefined;
  const brandingMode: QuoteMeta['brandingMode'] =
    typeof legacyAi === 'boolean' ? (legacyAi ? 'ai' : 'default') : meta.brandingMode ?? 'ai';
  // 비어 있으면 기본 문구. 구축형은 구축형 세트(예전에는 종류와 상관없이 충전형 문구를 넣었다)
  const defaultNotes = brandingMode === 'onprem' ? notesForType('onprem') : [...DEFAULT_REFERENCE_NOTES];
  // Notes saved by the old editor may have the customer name baked in; restore the placeholder
  // (uses this meta's own customerName, so it runs before normalizeRestoredMeta clears it).
  // PR #29 의 옛 유지보수 기본 문구(연간 금액 포함)는 아래 alignNotesWithBranding 이 지금 기본 문구로 바꾼다(2026-12-15).
  const referenceNotes = meta.referenceNotes?.length
    ? restoreCustomerPlaceholders(meta.referenceNotes, meta.customerName) ?? meta.referenceNotes
    : defaultNotes;
  return {
    ...meta,
    supplier: SUPPLIER_PROFILE.companyName,
    customerName: meta.customerName ?? '',
    customerManager: meta.customerManager ?? '',
    brandingMode,
    referenceNotes: alignNotesWithBranding({ brandingMode, referenceNotes, customerName: meta.customerName }, items) ?? referenceNotes,
    showDiscount: meta.showDiscount !== false,
    sector: meta.sector ?? 'general',
    subsidyRate: typeof meta.subsidyRate === 'number' ? meta.subsidyRate : 0,
    roundingUnit: typeof meta.roundingUnit === 'number' ? meta.roundingUnit : 0,
    validityMonths: typeof meta.validityMonths === 'number' && meta.validityMonths > 0 ? meta.validityMonths : 1,
    ...onpremMetaDefaults(meta),
  };
};

/**
 * 구축형 meta 필드(2026-12 추가)의 기본값. 그 전에 저장한 견적에는 이 필드가 없다.
 * ensureMetaDefaults 와, ensureMetaDefaults 를 거치지 않는 저장 견적 불러오기(App)가 같이 쓴다.
 */
export const onpremMetaDefaults = (
  meta: Pick<QuoteMeta, 'projectName' | 'paymentTerms' | 'maintenanceRate' | 'freeMaintenanceMonths'>
): Required<Pick<QuoteMeta, 'projectName' | 'paymentTerms' | 'maintenanceRate' | 'freeMaintenanceMonths'>> => onpremSettings(meta);

/**
 * 견적서 종류·고객 구분에서 계산 옵션을 만든다. calculateQuote 를 부르는 곳은 모두 이 함수를 쓴다.
 * 구축형(brandingMode 'onprem')은 지원사업 계산과 끝전 절사를 쓰지 않는다(실제 구축형 견적서에 절사 줄이 없다).
 */
export const quoteCalcOptions = (
  meta: Pick<QuoteMeta, 'brandingMode' | 'sector' | 'subsidyRate' | 'roundingUnit'>
): CalculateQuoteOptions =>
  meta.brandingMode === 'onprem'
    ? { sector: 'general', subsidyRate: 0, roundingUnit: 0, annualSections: ONPREM_ANNUAL_SECTIONS }
    : { sector: meta.sector, subsidyRate: meta.subsidyRate, roundingUnit: meta.roundingUnit };

export interface CalculateQuoteOptions {
  sector?: 'general' | 'public' | 'subsidy';
  subsidyRate?: number;
  /** 끝전 절사 단위 (10000 | 100000 | 1000000). 0/미설정 = 사용 안 함 */
  roundingUnit?: number;
  /**
   * 연간 반복 비용 구분(구축형 테넌트). 이 구분의 행은 금액을 계산하되 정가합계·공급가액·부가세·합계·할인율에서 뺀다.
   * 행의 금액 합은 annualOfferSum 으로 따로 돌려준다. 생략하면 모든 행이 합계에 들어간다(SaaS 견적서).
   */
  annualSections?: readonly CategorySection[];
}

export const calculateQuote = (
  items: QuoteItem[],
  vatRate: number,
  options: CalculateQuoteOptions = {}
): CalculationResult => {
  const rate = vatRate / 100;
  const isSubsidy = options.sector === 'subsidy';
  const subsidyRate = Math.max(0, Math.min(100, parseNum(options.subsidyRate ?? 0)));

  const rows: CalculatedRow[] = items.map(item => {
    // 「협의 필요」 행은 금액을 정하지 않은 행이라 정가·공급가를 0원으로 보고 합계에서 뺀다.
    const numericPrice = item.negotiable ? 0 : parseNum(item.unitPrice);
    const qty = parseNum(item.qty);
    const discountPct = parseNum(item.discountPct);

    const msrp = numericPrice * qty;
    // 지원사업용 모드: 행별 할인 무시 → offer = msrp
    // 할인단가 직접 입력(offerUnitPrice)이 있으면 % 역산 없이 직접 계산 (반올림 오차 방지)
    let offer: number;
    if (isSubsidy) {
      offer = msrp;
    } else if (typeof item.offerUnitPrice === 'number' && item.offerUnitPrice >= 0 && numericPrice > 0) {
      offer = item.offerUnitPrice * qty;
    } else {
      offer = Math.round(msrp * (1 - discountPct / 100));
    }

    return {
      ...item,
      qty,
      unitPrice: normalizeUnitPrice(item.unitPrice), // number 유지, 글자 단가(string)는 그대로, 깨진 쉼표 문자열은 숫자로
      discountPct,
      msrp,
      offer,
      // Compatibility fields
      price: msrp,
      offerPrice: offer,
      discountRate: discountPct,
    };
  });

  // 연간 반복 비용 구분(구축형 테넌트)은 이 견적의 1회 비용 합계에 넣지 않는다. 아래 합계·할인율은 모두 summedRows 기준이다.
  // 연간 구분 밖에 품목이 없으면 연간 구분을 분리하지 않는다(합계 0원 방지).
  const annualSections = effectiveAnnualSections(rows, options.annualSections ?? []);
  const isAnnualRow = (row: CalculatedRow): boolean => annualSections.includes(row.section);
  const summedRows = annualSections.length ? rows.filter(row => !isAnnualRow(row)) : rows;
  const annualOfferSum = rows.filter(isAnnualRow).reduce((sum, row) => sum + row.offer, 0);

  const msrpSum = summedRows.reduce((sum, row) => sum + row.msrp, 0);
  const offerSum = summedRows.reduce((sum, row) => sum + row.offer, 0);

  // 부가세 기준: 지원사업용일 때는 정가합계(MSRP), 그 외는 공급가액
  const vatBase = isSubsidy ? msrpSum : offerSum;
  const vat = Math.round(vatBase * rate);

  // 지원금: 지원사업용일 때만 정가합계 × 지원율(%)
  const subsidyAmount = isSubsidy
    ? Math.round(msrpSum * subsidyRate / 100)
    : 0;

  // 합계: 지원사업용은 정가합계 + 부가세 - 지원금, 그 외는 공급가액 + 부가세
  const grand = isSubsidy
    ? msrpSum + vat - subsidyAmount
    : offerSum + vat;

  // totalDiscountPct: 지원사업용일 때는 지원율, 그 외는 크레딧 행을 뺀 정가·제안가로 계산한다.
  // 크레딧(section 'Credit')은 할인 없이 붙는 선불 충전액이라, 분모에 넣으면 정가합계만 커져
  // 요약 할인율이 품목 줄 할인율보다 낮게 보인다(예: 정가 320만원·제안가 200만원(38%) + 크레딧 10만원 → 36%).
  // 0% 할인 일반 상품 행은 실제로 할인하지 않은 금액이므로 분모에 남긴다.
  // 금액(msrpSum·offerSum·discountAmount 등)은 크레딧을 포함한 그대로이고, 바뀌는 것은 이 비율 하나다.
  const nonCreditRows = summedRows.filter(row => row.section !== 'Credit');
  const nonCreditMsrpSum = nonCreditRows.reduce((sum, row) => sum + row.msrp, 0);
  const nonCreditOfferSum = nonCreditRows.reduce((sum, row) => sum + row.offer, 0);
  const totalDiscountPct = isSubsidy
    ? subsidyRate
    : (nonCreditMsrpSum > 0 ? (1 - nonCreditOfferSum / nonCreditMsrpSum) * 100 : 0);

  // Calculate docsPaidQty and perDocPaid for compatibility
  let docsPaidQty = 0;
  let docsPaidOffer = 0;
  rows.forEach(r => {
    const isDoc = r.section === 'SaaS' && (String(r.unitLabel ?? '').includes('건') || String(r.category ?? '').includes('문서'));
    if (isDoc && r.discountPct < 100) {
      docsPaidQty += r.qty;
      docsPaidOffer += r.offer;
    }
  });
  const perDocPaid = docsPaidQty > 0 ? docsPaidOffer / docsPaidQty : 0;

  // 끝전 절사: 공급가액·부가세는 절사 전 금액을 그대로 두고, 합계에서만 절사액을 차감한다.
  // 역산하지 않기 때문에 "정가합계 - 할인 = 공급가액", "부가세 = 공급가액 × 세율"이 그대로 성립하고,
  // 견적서 요약란이 위에서 아래로 세로 합산된다 (공급가액 + 부가세 - 단수 절사 = 합계).
  // 지원사업용(subsidy)은 합계 산식이 "정가합계 + 부가세 - 지원금"이라 별도 할인 구조이므로 미적용.
  // 합계가 단위보다 작으면 견적이 0원이 되므로 미적용.
  const requestedRoundingUnit = Math.max(0, Math.floor(parseNum(options.roundingUnit ?? 0)));
  const applyRounding = !isSubsidy && requestedRoundingUnit > 0 && grand >= requestedRoundingUnit;

  const roundedGrand = applyRounding
    ? Math.floor(grand / requestedRoundingUnit) * requestedRoundingUnit
    : grand;
  const roundingCut = applyRounding ? grand - roundedGrand : 0;

  return {
    rows,
    msrpSum,
    offerSum,
    vat,
    vatRate,
    grand: roundedGrand,
    supplyPriceSum: offerSum,
    vatSum: vat,
    totalDiscountPct,
    // 할인 금액 = 정가합계 - 공급가액 (절사와 무관하게 항상 성립)
    discountAmount: msrpSum - offerSum,
    docsPaidQty,
    perDocPaid,
    subsidyAmount,
    subsidyRate: isSubsidy ? subsidyRate : 0,
    isSubsidy,
    roundingCut,
    roundingUnit: applyRounding ? requestedRoundingUnit : 0,
    annualOfferSum,
  };
};

export const useQuote = () => {
  const [meta, setMeta] = useState<QuoteMeta>(() => createDefaultMeta());
  const [items, setItems] = useState<QuoteItem[]>([]);
  const [presets, setPresets] = useState<QuotePreset[]>([]);
  const [history, setHistory] = useState<QuoteSnapshot[]>([]);
  const [categoryLabels, setCategoryLabels] = useState<CategoryLabel[]>(() => [...DEFAULT_CATEGORY_LABELS]);

  const saveTimeoutRef = useRef<number | null>(null);
  // 앱 로드 때 저장본을 이미 품목 기준으로 맞춰 복원했는지. 그렇다면 아래 기본값 채우기를 건너뛴다
  // (품목 없이 다시 맞추면 구독형·구축형 참고사항 판정이 「품목 없음=충전형」으로 뒤집힌다)
  const restoredOnMountRef = useRef(false);

  useEffect(() => {
    // Free space held by keys old versions wrote and nothing reads (e.g. the removed 「임시저장」 copy).
    removeLegacyStorageKeys();

    const raw =
      localStorage.getItem(DATA_KEY) || localStorage.getItem('eformsign_quote_simple') || '';
    if (!raw) return;

    const parsed = safeParse<StoredQuoteData | null>(raw, null);
    if (parsed?.meta && parsed?.items) {
      restoredOnMountRef.current = true;
      setMeta(normalizeRestoredMeta(parsed.meta, parsed.items));
      // 고객사 칸을 실제로 비웠을 때만 한 번 알린다(첫 방문·빈 견적은 조용히). id 로 중복 표시를 막는다
      if (hadCustomerInfo(parsed.meta)) {
        toast('새 견적으로 시작했습니다. 고객사 정보를 입력하세요.', { id: 'fresh-quote-on-reopen', duration: 6000 });
      }
      setItems(normalizeItems(parsed.items));
      if (parsed.presets) setPresets(parsed.presets);
      // 기록 탭 미리보기(App 의 previewSnapshot)는 스냅샷 품목을 그대로 그리므로 불러올 때 한 번 정리한다(옛 구분 「DR」 등)
      if (parsed.history) setHistory(parsed.history.map(snap => ({ ...snap, items: normalizeItems(snap.items ?? []) })));
      if (parsed.categoryLabels) setCategoryLabels(mergeCategoryLabels(parsed.categoryLabels));
    }
  }, []);

  useEffect(() => {
    if (saveTimeoutRef.current !== null) {
      window.clearTimeout(saveTimeoutRef.current);
    }

    saveTimeoutRef.current = window.setTimeout(() => {
      const payload: StoredQuoteData = { meta, items, presets, history, categoryLabels };
      localStorage.setItem(DATA_KEY, JSON.stringify(payload));
      saveTimeoutRef.current = null;
    }, 300);

    return () => {
      if (saveTimeoutRef.current !== null) {
        window.clearTimeout(saveTimeoutRef.current);
      }
    };
  }, [meta, items, presets, history, categoryLabels]);

  useEffect(() => {
    setMeta(prev => {
      const normalizedSequence = formatSequence(prev.issueSequence);
      // 빈 이니셜/순번이면 자동 생성하지 않아 초기화 시 필드가 비워진 상태를 유지
      if (!prev.contactInitials && !normalizedSequence) return prev;
      const computed = buildQuoteNo(prev.contactInitials, prev.quoteDate, normalizedSequence);
      if (prev.quoteNo === computed && prev.issueSequence === normalizedSequence) return prev;
      return { ...prev, quoteNo: computed, issueSequence: normalizedSequence };
    });
  }, [meta.contactInitials, meta.quoteDate, meta.issueSequence]);

  useEffect(() => {
    if (restoredOnMountRef.current) return;
    setMeta(prev => ensureMetaDefaults(prev));
  }, []);

  const calculation = useMemo<CalculationResult>(() => {
    return calculateQuote(items, meta.vatRate, quoteCalcOptions(meta));
  }, [items, meta]);

  /** 템플릿 저장. replaceId 를 주면 그 템플릿을 같은 자리에서 덮어쓴다(같은 이름 저장 확인창의 「덮어쓰기」) */
  const savePreset = useCallback(
    (name: string, options?: { replaceId?: string }) => {
      const trimmed = name.trim();
      if (!trimmed) return;
      const replaceId = options?.replaceId;
      const preset: QuotePreset = {
        id: replaceId ?? generateId(),
        name: trimmed,
        createdAt: new Date().toISOString(),
        meta: cloneMeta(meta),
        items: cloneItems(items),
        summary: {
          msrpSum: calculation.msrpSum,
          offerSum: calculation.offerSum,
          grand: calculation.grand,
        },
      };
      setPresets(prev =>
        replaceId && prev.some(p => p.id === replaceId)
          ? prev.map(p => (p.id === replaceId ? preset : p))
          : [preset, ...prev].slice(0, PRESET_LIMIT)
      );
    },
    [meta, items, calculation]
  );

  const addRow = useCallback((row: Omit<QuoteItem, 'id'>) => {
    setItems(prev => [...prev, { id: generateId(), ...row }]);
  }, []);

  const addManyRows = useCallback((factory: () => Omit<QuoteItem, 'id'>, n: number) => {
    const newItems = Array.from({ length: clamp(n, 1, 999) }, () => ({
      id: generateId(),
      ...factory(),
    }));
    setItems(prev => [...prev, ...newItems]);
  }, []);

  const removeRow = useCallback((id: string) => {
    setItems(prev => prev.filter(r => r.id !== id));
  }, []);

  const updateRow = useCallback((id: string, patch: Partial<QuoteItem>) => {
    setItems(prev =>
      prev.some(r => r.id === id) ? prev.map(r => (r.id === id ? { ...r, ...patch } : r)) : prev
    );
  }, []);

  const duplicateRow = useCallback((id: string) => {
    setItems(prev => {
      const found = prev.find(r => r.id === id);
      return found ? [...prev, { ...found, id: generateId() }] : prev;
    });
  }, []);

  // 견적 내용이 통째로 바뀌는 동작(초기화·템플릿/버전 불러오기)은 떠 있는 품목 삭제 되돌리기를 무효로 만든다
  const resetQuote = useCallback(() => {
    invalidateItemUndo();
    setMeta(prev => buildResetMeta(prev, notesForType));
    setItems([]);
    setHistory([]);
    localStorage.removeItem(DATA_KEY);
  }, []);

  const applyPreset = useCallback(
    (id: string) => {
      const preset = presets.find(p => p.id === id);
      if (!preset) return;
      invalidateItemUndo();
      setMeta(ensureMetaDefaults(cloneMeta(preset.meta), preset.items));
      setItems(cloneItems(preset.items));
    },
    [presets]
  );

  const applyPresetAsNew = useCallback(
    (id: string) => {
      const preset = presets.find(p => p.id === id);
      if (!preset) return;
      invalidateItemUndo();

      // Load meta but reset key fields for a "new" quote
      const newMeta = ensureMetaDefaults(cloneMeta(preset.meta), preset.items);
      const defaults = createDefaultMeta();

      newMeta.quoteNo = defaults.quoteNo;
      newMeta.quoteDate = defaults.quoteDate;
      newMeta.validityDays = defaults.validityDays;
      newMeta.issueSequence = ''; // Reset sequence

      setMeta(newMeta);
      setItems(cloneItems(preset.items));
    },
    [presets]
  );

  const deletePreset = useCallback((id: string) => {
    setPresets(prev => prev.filter(p => p.id !== id));
  }, []);

  const saveSnapshot = useCallback(
    (label?: string) => {
      const entry: QuoteSnapshot = {
        id: generateId(),
        label: label?.trim() || `${meta.quoteNo} 스냅샷`,
        createdAt: new Date().toISOString(),
        meta: cloneMeta(meta),
        items: cloneItems(items),
        summary: {
          msrpSum: calculation.msrpSum,
          offerSum: calculation.offerSum,
          grand: calculation.grand,
        },
      };
      setHistory(prev => [entry, ...prev].slice(0, HISTORY_LIMIT));
    },
    [meta, items, calculation]
  );

  const deleteSnapshot = useCallback((id: string) => {
    setHistory(prev => prev.filter(h => h.id !== id));
  }, []);

  const restoreSnapshot = useCallback(
    (id: string) => {
      const snapshot = history.find(h => h.id === id);
      if (!snapshot) return;
      invalidateItemUndo();
      setMeta(ensureMetaDefaults(cloneMeta(snapshot.meta), snapshot.items));
      setItems(cloneItems(snapshot.items));
    },
    [history]
  );

  const actions = {
    setMeta,
    setItems,
    addRow,
    addManyRows,
    removeRow,
    updateRow,
    duplicateRow,
    resetQuote,
    savePreset,
    applyPreset,
    loadPreset: applyPreset,
    applyPresetAsNew,
    deletePreset,
    saveSnapshot,
    deleteSnapshot,
    restoreSnapshot,
    clearHistory: useCallback(() => {
      setHistory([]);
    }, []),
    reorderRow: useCallback((activeId: string, overId: string) => {
      setItems((prev) => {
        const oldIndex = prev.findIndex((item) => item.id === activeId);
        const newIndex = prev.findIndex((item) => item.id === overId);
        if (oldIndex < 0 || newIndex < 0 || oldIndex === newIndex) return prev;

        const newItems = [...prev];
        const [movedItem] = newItems.splice(oldIndex, 1);
        newItems.splice(newIndex, 0, movedItem);
        return newItems;
      });
    }, []),
    // Category label actions
    setCategoryLabels,
    updateCategoryLabel: useCallback((section: string, label: string, labelEn?: string) => {
      setCategoryLabels(prev =>
        prev.map(cat =>
          cat.section === section
            ? { ...cat, label, labelEn: labelEn ?? cat.labelEn }
            : cat
        )
      );
    }, []),
    resetCategoryLabels: useCallback(() => {
      setCategoryLabels([...DEFAULT_CATEGORY_LABELS]);
    }, []),
  };

  return { meta, items, calculation, presets, history, categoryLabels, actions };
};
