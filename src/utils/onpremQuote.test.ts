import { describe, it, expect } from 'vitest';
import type { QuoteItem } from '../types';
import { calculateQuote, quoteCalcOptions, createDefaultMeta } from '../hooks/useQuote';
import { renderReferenceNote } from './referenceNotes';
import { ONPREM_REFERENCE_NOTES, QUICK_ADD_CATALOG } from '../constants';
import {
  annualMaintenanceAmount,
  emphasizeHtmlLines,
  onpremSectionNote,
  parseNoteLine,
  splitNoteLines,
  buildOnpremNoteVars,
  calculateOnpremQuote,
  circledNumber,
  formatOnpremQuoteAmount,
  maintenanceRateText,
  onpremSettings,
  toKoreanAmountWords,
} from './onpremQuote';

const row = (o: Partial<QuoteItem>): QuoteItem => ({
  id: Math.random().toString(36).slice(2),
  section: 'License',
  category: '구축형',
  item: '품목',
  unitLabel: '식',
  qty: 1,
  unitPrice: 0,
  discountPct: 0,
  notes: '',
  ...o,
});

const meta = { ...createDefaultMeta(), brandingMode: 'onprem' as const };

describe('toKoreanAmountWords', () => {
  it.each([
    [253000000, '이억오천삼백만'],
    [110000000, '일억일천만'],
    [220000000, '이억이천만'],
    [1000, '일천'],
    [10, '일십'],
    [100010001, '일억일만일'],
    [1234567890, '일십이억삼천사백오십육만칠천팔백구십'],
    [0, '영'],
  ])('%d → %s', (n, words) => {
    expect(toKoreanAmountWords(n)).toBe(words);
  });

  it('머리 견적금액 문구', () => {
    expect(formatOnpremQuoteAmount(253000000)).toBe('금 이억오천삼백만 원정 (253,000,000) / VAT 포함');
  });
});

describe('calculateOnpremQuote', () => {
  const items: QuoteItem[] = [
    row({ section: 'Labor', item: '이폼사인 연동', unitLabel: 'M/M', negotiable: true, unitPrice: '' }),
    row({ division: '운영계', item: 'On-premise (4Core)', qty: 2, unitPrice: 200000000, discountPct: 50 }),
    row({ division: '개발계', item: 'On-premise (4Core)', qty: 1, unitPrice: 200000000, discountPct: 85 }),
  ];
  const calc = calculateQuote(items, 10, quoteCalcOptions(meta));
  const q = calculateOnpremQuote({ calculation: calc });

  it('구분 순서대로 묶고 빈 구분은 숨기며, 보이는 순서로 ①② 번호를 붙인다', () => {
    expect(q.groups.map(g => [g.section, g.no, g.label])).toEqual([
      ['License', '①', '라이선스(영구)'],
      ['Labor', '②', '인건비'],
    ]);
  });

  it('소계·합계·총계가 맞고, 협의 필요만 있는 구분의 소계는 null', () => {
    expect(q.groups[0].subtotal).toBe(230000000);
    expect(q.groups[1].subtotal).toBeNull();
    expect(q.supplyTotal).toBe(230000000);
    expect(q.grandTotal).toBe(253000000);
    expect(q.grandTotal).toBe(calc.grand);
    expect(q.licenseSupply).toBe(230000000);
    expect(q.hasNegotiable).toBe(true);
  });

  it('구분 이름을 바꿨으면 그 이름을 쓴다', () => {
    const q2 = calculateOnpremQuote({ calculation: calc, categoryLabels: [{ section: 'License', label: '영구 라이선스' }] });
    expect(q2.groups[0].label).toBe('영구 라이선스');
  });

  it('번호는 열 개를 넘으면 괄호 숫자', () => {
    expect(circledNumber(0)).toBe('①');
    expect(circledNumber(10)).toBe('(11)');
  });
});

describe('유지보수와 참고사항 자리표시자', () => {
  it('연간 유지보수비 = 라이선스 공급가 × 요율', () => {
    expect(annualMaintenanceAmount(230000000, 15)).toBe(34500000);
    expect(maintenanceRateText(20)).toBe('20%(업데이트 포함)');
    expect(maintenanceRateText(15)).toBe('15%');
  });

  it('설정값이 없거나 잘못되면 기본값', () => {
    expect(onpremSettings({})).toEqual({ projectName: '', paymentTerms: '직불, 원청 기준에 따름', maintenanceRate: 15, freeMaintenanceMonths: 12 });
    expect(onpremSettings({ maintenanceRate: -1 }).maintenanceRate).toBe(15);
  });

  it('기본 세트의 자리표시자가 모두 바뀌고, 같은 자리표시자가 두 번 나와도 모두 바뀐다', () => {
    const vars = buildOnpremNoteVars({ projectName: '가상 플랫폼 구축', maintenanceRate: 15, freeMaintenanceMonths: 12 }, 230000000);
    const rendered = ONPREM_REFERENCE_NOTES.map(n => renderReferenceNote(n, '가상고객', vars)).join('\n');
    expect(rendered).not.toMatch(/\{[^}]+\}/);
    expect(rendered).toContain('『가상 플랫폼 구축』');
    expect(rendered).toContain('검수 후 12개월');
    expect(rendered).toContain('연 15%');
    expect(rendered).toContain('약 34,500,000원');
    expect(renderReferenceNote('{프로젝트명}/{프로젝트명}', '', vars)).toBe('가상 플랫폼 구축/가상 플랫폼 구축');
  });

  it('프로젝트명이 비면 「프로젝트명」, 라이선스 금액이 0이면 「금액 별도 협의」', () => {
    const vars = buildOnpremNoteVars({}, 0);
    expect(vars.projectName).toBe('프로젝트명');
    expect(vars.annualMaintenance).toBe('금액 별도 협의');
  });

  it('vars 없이 부르면 구축형 자리표시자는 그대로 둔다(SaaS 견적)', () => {
    expect(renderReferenceNote('{고객사명} {프로젝트명}', '가상고객')).toBe('가상고객 {프로젝트명}');
  });
});

describe('구축형 빠른 추가', () => {
  it('운영계·개발계 라이선스는 2억·4Core·할인 0, 설명에 서버 5종', () => {
    for (const key of ['onpremLicenseProd', 'onpremLicenseDev'] as const) {
      const it0 = QUICK_ADD_CATALOG[key].factory();
      expect(it0.unitPrice).toBe(200000000);
      expect(it0.unitLabel).toBe('4Core');
      expect(it0.discountPct).toBe(0);
      expect(it0.notes.split('\n')).toHaveLength(5);
    }
    expect(QUICK_ADD_CATALOG.onpremLicenseProd.factory().division).toBe('운영계');
    expect(QUICK_ADD_CATALOG.onpremLicenseDev.factory().division).toBe('개발계');
  });

  it('연동 인건비는 기본이 협의 필요, 나머지 품목은 단가 없음', () => {
    expect(QUICK_ADD_CATALOG.onpremIntegration.factory().negotiable).toBe(true);
    for (const key of ['onpremAccount', 'onpremThirdParty', 'onpremTenant'] as const) {
      expect(QUICK_ADD_CATALOG[key].factory().unitPrice).toBe('');
    }
  });
});

describe('구분별 참고 문구·비고 강조', () => {
  it('줄 앞 「!」는 강조로 읽고 표시는 뗀다', () => {
    expect(parseNoteLine('! 가상 강조 문구')).toEqual({ text: '가상 강조 문구', emphasis: true });
    expect(parseNoteLine('!가상')).toEqual({ text: '가상', emphasis: true });
    expect(parseNoteLine('* 이중화 서버 기준')).toEqual({ text: '* 이중화 서버 기준', emphasis: false });
    expect(parseNoteLine('정말 좋다!')).toEqual({ text: '정말 좋다!', emphasis: false });
  });
  it('여러 줄은 끝의 빈 줄만 버린다', () => {
    expect(splitNoteLines('a\r\n\r\n! b\n\n').map(l => l.text)).toEqual(['a', '', 'b']);
    expect(splitNoteLines(undefined)).toEqual([]);
  });
  it('구분 문구는 키가 없으면 기본값, 빈 문자열이면 없음', () => {
    expect(onpremSectionNote(undefined, 'License')).toContain('서버(4Core)와 도메인');
    expect(onpremSectionNote(undefined, 'Labor')).toContain('용역비');
    expect(onpremSectionNote(undefined, 'Tenant')).toBe('');
    expect(onpremSectionNote({ License: '' }, 'License')).toBe('');
    expect(onpremSectionNote({ License: '가상 문구' }, 'License')).toBe('가상 문구');
  });
  it('항목 설명 HTML 의 「!」 줄만 강조 span 으로 감싼다', () => {
    expect(emphasizeHtmlLines('- 서버 A<br>! 이중화 구성<br>- 서버 B')).toBe('- 서버 A<br><span class="qd-em">이중화 구성</span><br>- 서버 B');
    expect(emphasizeHtmlLines('<p>! 첫 줄</p><p>둘째</p>')).toBe('<p><span class="qd-em">첫 줄</span></p><p>둘째</p>');
    expect(emphasizeHtmlLines('일반 글')).toBe('일반 글');
  });
});
