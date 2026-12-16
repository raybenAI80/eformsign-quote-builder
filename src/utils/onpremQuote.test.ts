import { describe, it, expect } from 'vitest';
import type { QuoteItem } from '../types';
import { calculateQuote, quoteCalcOptions, createDefaultMeta } from '../hooks/useQuote';
import { renderReferenceNote } from './referenceNotes';
import {
  ONPREM_LEGACY_MAINTENANCE_NOTE,
  ONPREM_MAINTENANCE_NOTE,
  ONPREM_REFERENCE_NOTES,
  ONPREM_SAME_AS_PROD_NOTE,
  QUICK_ADD_CATALOG,
} from '../constants';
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
  applyOnpremLayout,
  isOnpremLayoutRow,
  onpremSubtotalLabel,
  hasOnpremRemark,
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
    expect(rendered).not.toContain('약 34,500,000원'); // 기본 문구에는 연간 금액이 없다(2026-12-15)
    expect(renderReferenceNote('{프로젝트명}/{프로젝트명}', '', vars)).toBe('가상 플랫폼 구축/가상 플랫폼 구축');
  });

  it('프로젝트명이 비면 「프로젝트명」, 라이선스 금액이 0이면 「금액 별도 협의」', () => {
    const vars = buildOnpremNoteVars({}, 0);
    expect(vars.projectName).toBe('프로젝트명');
    expect(vars.annualMaintenance).toBe('금액 별도 협의');
  });

  it('요율 15% — 유지보수 기본 문구는 「연 15% 적용 (… 기능 추가 희망 시 별도 협의)」', () => {
    const vars = buildOnpremNoteVars({ maintenanceRate: 15 }, 230000000);
    expect(renderReferenceNote(ONPREM_MAINTENANCE_NOTE, '가상고객', vars)).toBe(
      '유상 유지보수 요율: 라이선스 품목 공급가의 연 15% 적용 (업그레이드 및 정기 점검, 기능 추가 희망 시 별도 협의)'
    );
  });

  it('요율 20% — 기능 추가를 포함한 요율이라 「별도 협의」 없이 앞뒤가 맞는 문장으로 보인다', () => {
    const vars = buildOnpremNoteVars({ maintenanceRate: 20 }, 230000000);
    const out = renderReferenceNote(ONPREM_MAINTENANCE_NOTE, '가상고객', vars);
    expect(out).toBe('유상 유지보수 요율: 업데이트·기능 추가 희망 시 라이선스 품목 공급가의 연 20% 적용');
    expect(out).not.toContain('별도 협의');
    // 저장 문구(기본 세트)는 그대로다 — 렌더 때만 바뀐다
    expect(ONPREM_REFERENCE_NOTES).toContain(ONPREM_MAINTENANCE_NOTE);
  });

  it('요율 20% 라도 사용자가 고친 유지보수 문구는 줄 전체를 바꾸지 않고 자리표시자만 바꾼다', () => {
    const vars = buildOnpremNoteVars({ maintenanceRate: 20 }, 230000000);
    expect(renderReferenceNote('유지보수: 연 {유지보수요율}, 가상 조건', '', vars)).toBe('유지보수: 연 20%(업데이트 포함), 가상 조건');
  });

  it('옛 저장 문구의 {연간유지보수비} 는 계속 금액으로 바뀐다', () => {
    const vars = buildOnpremNoteVars({ maintenanceRate: 15 }, 230000000);
    const out = renderReferenceNote(ONPREM_LEGACY_MAINTENANCE_NOTE, '', vars);
    expect(out).toContain('연간 약 34,500,000원');
    expect(out).not.toMatch(/\{[^}]+\}/);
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
    expect(onpremSectionNote(undefined, 'Tenant')).toContain('매년 갱신');
    expect(onpremSectionNote(undefined, 'Tenant')).toContain('활성 구매사');
    expect(onpremSectionNote(undefined, 'ThirdParty')).toContain('NICE평가정보');
    expect(onpremSectionNote({ Tenant: '' }, 'Tenant')).toBe('');
    expect(onpremSectionNote({ License: '' }, 'License')).toBe('');
    expect(onpremSectionNote({ License: '가상 문구' }, 'License')).toBe('가상 문구');
  });
  it('항목 설명 HTML 의 「!」 줄만 강조 span 으로 감싼다', () => {
    expect(emphasizeHtmlLines('- 서버 A<br>! 이중화 구성<br>- 서버 B')).toBe('- 서버 A<br><span class="qd-em">이중화 구성</span><br>- 서버 B');
    expect(emphasizeHtmlLines('<p>! 첫 줄</p><p>둘째</p>')).toBe('<p><span class="qd-em">첫 줄</span></p><p>둘째</p>');
    expect(emphasizeHtmlLines('일반 글')).toBe('일반 글');
  });
});

describe('테넌트(연간) 분리 — calculateOnpremQuote', () => {
  const items = [
    row({ section: 'License', qty: 1, unitPrice: 200000000, discountPct: 50 }),
    row({ section: 'ThirdParty', qty: 1, unitPrice: 10000000 }),
    row({ section: 'Tenant', qty: 10, unitPrice: 150000 }),
  ];
  const q = calculateOnpremQuote({ calculation: calculateQuote(items, 10, quoteCalcOptions(meta)) });
  it('합계 글자의 순번에서 테넌트 구분을 뺀다', () => {
    expect(q.groups.map(g => g.no)).toEqual(['①', '②', '③']);
    expect(q.summedNos).toEqual(['①', '②']);
  });
  it('합계·총계에는 테넌트가 없고, 테넌트 소계와 연간 금액은 따로 남는다', () => {
    expect(q.supplyTotal).toBe(110000000);
    expect(q.grandTotal).toBe(121000000);
    expect(q.annualTotal).toBe(1500000);
    expect(q.hasAnnual).toBe(true);
    expect(q.groups[2].subtotal).toBe(1500000);
    expect(onpremSubtotalLabel(q.groups[2])).toBe('③ 소계 (VAT 별도, 연간)');
    expect(onpremSubtotalLabel(q.groups[0])).toBe('① 소계 (VAT 별도)');
  });
  it('유지보수 기준 금액(라이선스 공급가)은 테넌트와 무관하다', () => {
    expect(q.licenseSupply).toBe(100000000);
  });
  it('테넌트만 있으면 분리하지 않고 일반 구분처럼 합계·총계·머리 금액에 넣는다', () => {
    const calc = calculateQuote([row({ section: 'Tenant', qty: 1, unitPrice: 1000000 })], 10, quoteCalcOptions(meta));
    const q3 = calculateOnpremQuote({ calculation: calc });
    expect(q3.summedNos).toEqual(['①']);
    expect(q3.supplyTotal).toBe(1000000);
    expect(q3.grandTotal).toBe(1100000);
    expect(q3.annualTotal).toBe(0);
    expect(q3.hasAnnual).toBe(false);
    expect(q3.groups[0].annual).toBe(false);
    expect(onpremSubtotalLabel(q3.groups[0])).toBe('① 소계 (VAT 별도)');
    expect(formatOnpremQuoteAmount(q3.grandTotal)).toContain('일백일십만');
  });
  it('테넌트가 없으면 연간 줄도 없다', () => {
    const q2 = calculateOnpremQuote({ calculation: calculateQuote(items.slice(0, 2), 10, quoteCalcOptions(meta)) });
    expect(q2.hasAnnual).toBe(false);
    expect(q2.annualTotal).toBe(0);
  });
});

describe('라이선스 구성 프리셋 — applyOnpremLayout', () => {
  let n = 0;
  const makeId = () => `new-${++n}`;
  const summary = (list: QuoteItem[]) => list.filter(isOnpremLayoutRow).map(i => `${i.division}x${i.qty}`);
  it('빈 목록에 단일·이중화·이중화+재해복구 을 넣는다(단가 2억, 할인 0)', () => {
    expect(summary(applyOnpremLayout([], 'single', makeId))).toEqual(['운영계x1', '개발계x1']);
    expect(summary(applyOnpremLayout([], 'redundant', makeId))).toEqual(['운영계x2', '개발계x1']);
    const dr = applyOnpremLayout([], 'redundantDr', makeId);
    expect(summary(dr)).toEqual(['운영계x2', '개발계x1', '재해복구x1']);
    expect(dr.every(i => i.unitPrice === 200000000 && i.discountPct === 0 && i.section === 'License')).toBe(true);
  });
  it('기존 On-premise 행만 바꾸고 다른 품목과 순서는 그대로 둔다', () => {
    const acc = row({ id: 'acc', section: 'License', item: 'Account 추가 (영구)' });
    const old = row({ id: 'old', section: 'License', item: 'On-premise (4Core)', division: '운영계', qty: 3, discountPct: 40 });
    const labor = row({ id: 'lab', section: 'Labor', item: '가상 용역' });
    const out = applyOnpremLayout([acc, old, labor], 'single', makeId);
    expect(out.map(i => i.id === 'acc' || i.id === 'lab' ? i.id : i.division)).toEqual(['acc', '운영계', '개발계', 'lab']);
    expect(out.some(i => i.id === 'old')).toBe(false);
  });
  it('하위 구성 5줄은 운영계 행에만 넣고, 개발계·재해복구 행 비고는 한 줄이다', () => {
    const dr = applyOnpremLayout([], 'redundantDr', makeId);
    expect(dr[0].division).toBe('운영계');
    expect(dr[0].notes.split('\n')).toHaveLength(5);
    expect(dr[0].notes).toContain('HTML5 Viewer');
    expect(dr.slice(1).map(i => i.notes)).toEqual([ONPREM_SAME_AS_PROD_NOTE, ONPREM_SAME_AS_PROD_NOTE]);
  });
  it('빠른 추가의 개발계 버튼은 행 하나라 5줄을 그대로 둔다', () => {
    const dev = QUICK_ADD_CATALOG.onpremLicenseDev.factory();
    expect(dev.notes.split('\n')).toHaveLength(5);
  });
  it('On-premise 행이 없으면 다른 라이선스 품목 앞에 넣는다', () => {
    const acc = row({ id: 'acc', section: 'License', item: 'Account 추가 (영구)' });
    const lab = row({ id: 'lab', section: 'Labor', item: '가상 용역' });
    const out = applyOnpremLayout([lab, acc], 'single', makeId);
    expect(out.map(i => i.id.startsWith('new') ? 'new' : i.id)).toEqual(['lab', 'new', 'new', 'acc']);
  });
});

describe('비고 열 표시 — 강조 표시만 있는 비고', () => {
  it('「!」 한 글자뿐인 비고는 보일 글자가 없어 열을 켜지 않는다', () => {
    const g = [{ rows: [row({ remark: '!' }), row({ remark: '! ' })] }] as unknown as Parameters<typeof hasOnpremRemark>[0];
    expect(hasOnpremRemark(g)).toBe(false);
    const g2 = [{ rows: [row({ remark: '!\n! 중요' })] }] as unknown as Parameters<typeof hasOnpremRemark>[0];
    expect(hasOnpremRemark(g2)).toBe(true);
  });
});

describe('비고 열 표시 — hasOnpremRemark', () => {
  const groups = (rows: QuoteItem[]) => calculateOnpremQuote({ calculation: calculateQuote(rows, 0, quoteCalcOptions(meta)) }).groups;
  it('모든 행의 비고가 비거나 공백뿐이면 false', () => {
    expect(hasOnpremRemark(groups([row({ unitPrice: 100 }), row({ unitPrice: 100, remark: '  \n ' })]))).toBe(false);
  });
  it('비고가 하나라도 있으면 true', () => {
    expect(hasOnpremRemark(groups([row({ unitPrice: 100 }), row({ section: 'Labor', unitPrice: 100, remark: '가상 비고' })]))).toBe(true);
  });
});

describe('참고사항과 구분 참고의 나눔', () => {
  it('아래 참고사항에는 견적 참조 사항만 있고, 라이선스 성격·3rd Party 안내는 구분 참고에 있다', () => {
    const all = ONPREM_REFERENCE_NOTES.join('\n');
    for (const moved of ['End-User', '공동인증서', '한컴 컨버터', '직접 계약', '영구 라이선스']) expect(all).not.toContain(moved);
    expect(ONPREM_REFERENCE_NOTES).toHaveLength(5);
    const lic = onpremSectionNote(undefined, 'License');
    const third = onpremSectionNote(undefined, 'ThirdParty');
    expect(splitNoteLines(lic)[0].text).toContain('영구 라이선스이며, 사용권은 End-User에게');
    expect(splitNoteLines(lic)).toHaveLength(3);
    for (const want of ['직접 계약', 'NHN Cloud를 권장', '공동인증서 툴킷', '한컴 컨버터']) expect(third).toContain(want);
    const tenant = splitNoteLines(onpremSectionNote(undefined, 'Tenant')).map(l => l.text);
    expect(tenant).toEqual([
      '- 테넌트 라이선스는 매년 갱신하는 연간 라이선스이며, 활성 구매사 수를 기준으로 산정합니다.',
      '- 테넌트 사용료는 초기 도입 비용 및 서버 라이선스 유지보수 비용과 별도입니다.',
    ]);
  });
});
