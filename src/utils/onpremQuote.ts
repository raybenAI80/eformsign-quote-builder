// 구축형(On-premise) 견적서의 묶음·소계·한글 금액·유지보수 문구.
// 금액은 calculateQuote 가 정한다(협의 필요 행 0원, 구축형은 지원사업 계산·끝전 절사를 쓰지 않음 — quoteCalcOptions).
// 여기서는 그 결과를 구분별로 묶고 소계를 낸다. 머리 견적금액과 표의 총계는 같은 값(calculation.grand)을 쓴다.
import type { CalculatedRow, CalculationResult, OnpremSectionKey, QuoteItem, QuoteMeta } from '../types';
import {
  ONPREM_SECTIONS,
  ONPREM_ANNUAL_SECTIONS,
  ONPREM_LAYOUTS,
  ONPREM_LICENSE_ITEM_NAME,
  onpremLayoutItem,
  type OnpremLayoutId,
  ONPREM_DEFAULT_SECTION_NOTES,
  ONPREM_MAINTENANCE_NOTE,
  ONPREM_MAINTENANCE_NOTE_UPDATE_INCLUDED,
  SAAS_SECTIONS,
  ONPREM_DEFAULT_FREE_MAINTENANCE_MONTHS,
  ONPREM_DEFAULT_MAINTENANCE_RATE,
  ONPREM_DEFAULT_PAYMENT_TERMS,
  ONPREM_UPDATE_INCLUDED_RATE,
  getCategoryLabel,
  type CategorySection,
} from '../constants';
import type { ReferenceNoteVars } from './referenceNotes';
import { nf } from './formatters';

/** 구축형 표의 구분 순서. 구축형 4종 다음에, 구축형 견적에 넣은 SaaS 구분이 있으면 그 뒤에 둔다. */
export const ONPREM_GROUP_ORDER: readonly CategorySection[] = [...ONPREM_SECTIONS, ...SAAS_SECTIONS];

const CIRCLED = ['①', '②', '③', '④', '⑤', '⑥', '⑦', '⑧', '⑨', '⑩'];
/** 0 → '①'. 열 개를 넘으면 '(11)' 처럼 쓴다. */
export const circledNumber = (index: number): string => CIRCLED[index] ?? `(${index + 1})`;

export interface OnpremGroup {
  section: CategorySection;
  label: string;
  /** 보이는 구분의 순번(①②③). 빈 구분은 건너뛰므로 순번이 이어진다. */
  no: string;
  rows: CalculatedRow[];
  /** 구분 소계(공급가 합). 모든 행이 「협의 필요」면 null(소계 칸에 「협의 필요」). */
  subtotal: number | null;
  /** 연간 반복 비용 구분(테넌트)이면 true. 이 구분은 합계·총계에 들어가지 않고 소계도 연간 금액이다. */
  annual: boolean;
}

export interface OnpremQuote {
  groups: OnpremGroup[];
  /** 합계에 들어가는 구분의 순번(①②③). 연간 구분(테넌트)은 빠진다. 「① + ② 합계」 글자에 쓴다. */
  summedNos: string[];
  /** 연간 구분(테넌트) 공급가 합(VAT 별도). 총계 아래 「연간 테넌트 사용료」 줄에 쓴다. 연간 구분 품목이 없으면 0 */
  annualTotal: number;
  /** 연간 구분 품목이 하나라도 있으면 true(금액이 0이어도 줄을 보인다) */
  hasAnnual: boolean;
  /** 합계(VAT 별도) = 공급가액 */
  supplyTotal: number;
  vat: number;
  /** 총계(VAT 포함). 머리 견적금액과 같은 값 */
  grandTotal: number;
  /** 라이선스 구분(협의 필요 행 제외) 공급가 합. 연간 유지보수비의 기준 금액 */
  licenseSupply: number;
  hasNegotiable: boolean;
}

/**
 * 실제로 합계에서 분리할 연간 구분. 연간 구분(테넌트) 밖에 품목이 하나도 없으면 분리하지 않는다
 * (분리하면 총계 0원·머리 금액 「영 원정」·합계 줄 번호 없음이 된다). calculateQuote·calculateOnpremQuote 가 같이 쓴다.
 */
export const effectiveAnnualSections = (
  rows: ReadonlyArray<Pick<CalculatedRow, 'section'>>,
  annualSections: readonly CategorySection[],
): readonly CategorySection[] =>
  rows.some(r => !annualSections.includes(r.section)) ? annualSections : [];

export const calculateOnpremQuote = ({
  calculation,
  categoryLabels,
}: {
  calculation: Pick<CalculationResult, 'rows' | 'offerSum' | 'vat' | 'grand' | 'annualOfferSum'>;
  categoryLabels?: ReadonlyArray<{ section: string; label: string }>;
}): OnpremQuote => {
  const groups: OnpremGroup[] = [];
  const annualSections = effectiveAnnualSections(calculation.rows, ONPREM_ANNUAL_SECTIONS);
  for (const section of ONPREM_GROUP_ORDER) {
    const rows = calculation.rows.filter(r => r.section === section);
    if (rows.length === 0) continue;
    const priced = rows.filter(r => !r.negotiable);
    groups.push({
      section,
      label: categoryLabels?.find(c => c.section === section)?.label || getCategoryLabel(section),
      no: circledNumber(groups.length),
      rows,
      subtotal: priced.length === 0 ? null : priced.reduce((sum, r) => sum + r.offer, 0),
      annual: annualSections.includes(section),
    });
  }
  return {
    groups,
    summedNos: groups.filter(g => !g.annual).map(g => g.no),
    annualTotal: calculation.annualOfferSum,
    hasAnnual: groups.some(g => g.annual),
    supplyTotal: calculation.offerSum,
    vat: calculation.vat,
    grandTotal: calculation.grand,
    licenseSupply: calculation.rows
      .filter(r => r.section === 'License' && !r.negotiable)
      .reduce((sum, r) => sum + r.offer, 0),
    hasNegotiable: calculation.rows.some(r => r.negotiable === true),
  };
};

const DIGITS = ['', '일', '이', '삼', '사', '오', '육', '칠', '팔', '구'];
const SMALL_UNITS = ['', '십', '백', '천'];
const BIG_UNITS = ['', '만', '억', '조', '경'];

/**
 * 금액을 한글 숫자로 쓴다. 253000000 → '이억오천삼백만', 110000000 → '일억일천만', 0 → '영'.
 * 견적서 금액 표기 관례(위조 방지)대로 '일십'·'일천'의 '일'을 생략하지 않는다. 소수는 버린다.
 */
export const toKoreanAmountWords = (amount: number): string => {
  let n = Math.floor(Math.abs(Number.isFinite(amount) ? amount : 0));
  if (n === 0) return '영';
  const parts: string[] = [];
  for (let big = 0; n > 0 && big < BIG_UNITS.length; big++) {
    let group = n % 10000;
    if (group > 0) {
      let text = '';
      for (let i = 0; i < SMALL_UNITS.length && group > 0; i++) {
        const d = group % 10;
        if (d > 0) text = `${DIGITS[d]}${SMALL_UNITS[i]}${text}`;
        group = Math.floor(group / 10);
      }
      parts.unshift(`${text}${BIG_UNITS[big]}`);
    }
    n = Math.floor(n / 10000);
  }
  return parts.join('');
};

/** 구분 소계 행 글자. 연간 구분은 「④ 소계 (VAT 별도, 연간)」으로 1회 비용 소계와 구별한다. */
export const onpremSubtotalLabel = (group: Pick<OnpremGroup, 'no' | 'annual'>): string =>
  group.annual ? `${group.no} 소계 (VAT 별도, 연간)` : `${group.no} 소계 (VAT 별도)`;

/** 머리 견적금액 문구: 「금 이억오천삼백만 원정 (253,000,000) / VAT 포함」 */
export const formatOnpremQuoteAmount = (grandTotal: number): string =>
  `금 ${toKoreanAmountWords(grandTotal)} 원정 (${nf.format(Math.round(grandTotal))}) / VAT 포함`;

export interface OnpremSettings {
  projectName: string;
  paymentTerms: string;
  maintenanceRate: number;
  freeMaintenanceMonths: number;
}

/** meta 의 구축형 설정을 읽는다. 옛 저장본·병합 PDF 처럼 값이 없을 때는 기본값을 쓴다. */
export const onpremSettings = (
  meta: Pick<QuoteMeta, 'projectName' | 'paymentTerms' | 'maintenanceRate' | 'freeMaintenanceMonths'>
): OnpremSettings => ({
  projectName: meta.projectName ?? '',
  paymentTerms: meta.paymentTerms ?? ONPREM_DEFAULT_PAYMENT_TERMS,
  maintenanceRate:
    typeof meta.maintenanceRate === 'number' && Number.isFinite(meta.maintenanceRate) && meta.maintenanceRate >= 0 && meta.maintenanceRate <= 100
      ? meta.maintenanceRate
      : ONPREM_DEFAULT_MAINTENANCE_RATE,
  freeMaintenanceMonths:
    typeof meta.freeMaintenanceMonths === 'number' && Number.isFinite(meta.freeMaintenanceMonths) && meta.freeMaintenanceMonths >= 0
      ? meta.freeMaintenanceMonths
      : ONPREM_DEFAULT_FREE_MAINTENANCE_MONTHS,
});

/**
 * 연간 유지보수비 = 라이선스 구분 공급가 × 요율. 견적 합계에는 넣지 않는다.
 * 지금 기본 문구에는 금액이 없다(2026-12-15). 옛 문구·사용자 문구의 {연간유지보수비} 자리에만 쓰이므로 지우지 않는다.
 */
export const annualMaintenanceAmount = (licenseSupply: number, rate: number): number =>
  Math.round((licenseSupply * rate) / 100);

export const maintenanceRateText = (rate: number): string =>
  rate === ONPREM_UPDATE_INCLUDED_RATE ? `${rate}%(업데이트 포함)` : `${rate}%`;

export const annualMaintenanceText = (amount: number): string =>
  amount > 0 ? `약 ${nf.format(amount)}원` : '금액 별도 협의';

export const freeMaintenanceText = (months: number): string => `검수 후 ${months}개월`;

/** 프로젝트명이 비었을 때 참고사항 자리에 쓰는 글자 */
export const PROJECT_NAME_FALLBACK = '프로젝트명';

/** 구축형 참고사항 자리표시자에 넣을 값. renderReferenceNote 의 vars 로 넘긴다. */
export const buildOnpremNoteVars = (
  meta: Pick<QuoteMeta, 'projectName' | 'paymentTerms' | 'maintenanceRate' | 'freeMaintenanceMonths'>,
  licenseSupply: number
): ReferenceNoteVars => {
  const s = onpremSettings(meta);
  return {
    projectName: s.projectName.trim() || PROJECT_NAME_FALLBACK,
    freeMaintenance: freeMaintenanceText(s.freeMaintenanceMonths),
    maintenanceRate: maintenanceRateText(s.maintenanceRate),
    annualMaintenance: annualMaintenanceText(annualMaintenanceAmount(licenseSupply, s.maintenanceRate)),
    ...(s.maintenanceRate === ONPREM_UPDATE_INCLUDED_RATE
      ? { wholeNote: { from: ONPREM_MAINTENANCE_NOTE, to: ONPREM_MAINTENANCE_NOTE_UPDATE_INCLUDED } }
      : {}),
  };
};

// ---- 구분별 참고 문구·비고·강조 (2026-12-15 추가) ----------------------------------------

/** 강조 표시 글자. 줄 맨 앞(공백 뒤)에 두면 그 줄을 강조(직인 빨강)로 그린다. 「*」는 실제 견적서에서 평범한 머리표로 쓰여 고르지 않았다. */
export const EMPHASIS_MARK = '!';

export interface NoteLine {
  text: string;
  emphasis: boolean;
}

/** 한 줄을 강조 여부와 보일 글자로 나눈다. 「!」와 바로 뒤 공백 하나를 뗀다. */
export const parseNoteLine = (line: string): NoteLine => {
  const m = /^(\s*)!\s?(.*)$/.exec(line);
  return m ? { text: m[1] + m[2], emphasis: true } : { text: line, emphasis: false };
};

/** 여러 줄 글을 줄 목록으로 나눈다. 끝의 빈 줄은 버리고, 중간의 빈 줄은 그대로 둔다. */
export const splitNoteLines = (text: string | undefined): NoteLine[] => {
  const lines = (text ?? '').replace(/\r\n?/g, '\n').split('\n');
  while (lines.length && !lines[lines.length - 1].trim()) lines.pop();
  return lines.map(parseNoteLine);
};

/** 구축형 표에 비고가 하나라도 있으면 true. 하나도 없으면 비고 열을 숨기고 그 폭을 항목 열에 준다(쪽이 여럿이어도 모든 쪽이 같은 열을 쓰도록 전체 구분으로 판정). */
export const hasOnpremRemark = (groups: readonly OnpremGroup[]): boolean =>
  groups.some(g => g.rows.some(r => splitNoteLines(r.remark).some(line => line.text.trim() !== '')));

/** 구분별 참고 문구. 키가 없으면 기본 문구(라이선스·인건비), 빈 문자열이면 없음. */
export const onpremSectionNote = (
  sectionNotes: QuoteMeta['onpremSectionNotes'],
  section: OnpremSectionKey,
): string => sectionNotes?.[section] ?? ONPREM_DEFAULT_SECTION_NOTES[section] ?? '';

const LINE_BREAK_RE = /(<br\s*\/?>|<\/p>\s*<p[^>]*>|<\/div>\s*<div[^>]*>|<\/li>\s*<li[^>]*>)/i;

/**
 * 항목 설명(서식 있는 HTML)에서 「!」로 시작하는 줄을 강조 span 으로 감싼다. 구축형 견적서에서만 쓴다.
 * 줄 경계는 <br>·문단·div·li 경계다. 여는 태그 뒤 첫 글자가 「!」인 줄만 바꾸고 나머지는 그대로 둔다.
 */
export const emphasizeHtmlLines = (html: string): string =>
  html
    .split(LINE_BREAK_RE)
    .map((seg, i) => {
      if (i % 2 === 1) return seg; // 경계 태그
      const m = /^((?:\s|<[^/][^>]*>)*)!\s?([\s\S]*?)((?:\s|<\/[^>]+>)*)$/.exec(seg);
      return m ? `${m[1]}<span class="qd-em">${m[2]}</span>${m[3]}` : seg;
    })
    .join('');

const ONPREM_SECTION_SET: ReadonlySet<string> = new Set(ONPREM_SECTIONS);
/** 구축형 구분(라이선스·3rd Party·인건비·테넌트)이면 true */
export const isOnpremSection = (section: string): section is OnpremSectionKey => ONPREM_SECTION_SET.has(section);

// ---- 라이선스 구성 프리셋(단일·이중화·이중화+재해복구) (2026-12-15 추가) ------------------------

/** 구성 프리셋이 바꾸는 행: 라이선스 구분의 On-premise (4Core) 품목. Account 추가 같은 다른 라이선스 품목은 그대로 둔다. */
export const isOnpremLayoutRow = (item: Pick<QuoteItem, 'section' | 'item'>): boolean =>
  item.section === 'License' && item.item.trim() === ONPREM_LICENSE_ITEM_NAME;

/**
 * 품목 목록의 On-premise (4Core) 행을 고른 구성으로 바꾼다. 새 행은 바뀐 행 중 첫 행 자리에 넣고,
 * 그런 행이 없으면 다른 라이선스 품목 앞(라이선스 품목이 없으면 맨 끝)에 넣는다. 다른 품목의 순서는 그대로다.
 */
export const applyOnpremLayout = (items: readonly QuoteItem[], layout: OnpremLayoutId, makeId: () => string): QuoteItem[] => {
  const spec = ONPREM_LAYOUTS.find(l => l.id === layout);
  if (!spec) return [...items];
  const fresh: QuoteItem[] = spec.rows.map(r => ({ id: makeId(), ...onpremLayoutItem(r.division, r.qty) }));
  const firstReplaced = items.findIndex(isOnpremLayoutRow);
  const kept = items.filter(it => !isOnpremLayoutRow(it));
  let at: number;
  if (firstReplaced >= 0) {
    at = items.slice(0, firstReplaced).filter(it => !isOnpremLayoutRow(it)).length;
  } else {
    const firstLicense = kept.findIndex(it => it.section === 'License');
    at = firstLicense >= 0 ? firstLicense : kept.length;
  }
  return [...kept.slice(0, at), ...fresh, ...kept.slice(at)];
};
