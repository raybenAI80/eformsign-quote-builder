import { describe, expect, it } from 'vitest';
import { getPreviewModel } from './previewModel';
import { createDefaultMeta } from '../../hooks/useQuote';
import type { CalculationResult, QuoteMeta } from '../../types';

// 대표이사명 뒤 「(인)」+점선 네모 「직인 생략」 표시 조건(2026-12-16 사용자 지시: 일반 견적서도 구축형처럼).
// 견적서 종류(브랜딩)와 상관없이 직인 표시(stamped)가 아니면 그린다. 직인 표시면 업로드한 이미지만 그린다.
const calc = { rows: [] } as unknown as CalculationResult;
const model = (brandingMode: QuoteMeta['brandingMode'], sealMode: QuoteMeta['sealMode']) =>
  getPreviewModel({ ...createDefaultMeta(), brandingMode, sealMode }, calc);

describe('getPreviewModel — 직인 생략 표시(showSealOmitMark)', () => {
  const brandings: QuoteMeta['brandingMode'][] = ['default', 'public', 'ai', 'onprem'];

  for (const b of brandings) {
    it(`${b}: 숨김·직인 생략이면 표시하고, 직인 표시면 표시하지 않는다`, () => {
      expect(model(b, 'hidden').showSealOmitMark).toBe(true);
      expect(model(b, 'omitted').showSealOmitMark).toBe(true);
      expect(model(b, 'stamped').showSealOmitMark).toBe(false);
    });
  }

  it('지원사업용(sector subsidy)도 같은 조건을 따른다', () => {
    const m = getPreviewModel({ ...createDefaultMeta(), brandingMode: 'default', sector: 'subsidy', sealMode: 'omitted' }, calc);
    expect(m.showSealOmitMark).toBe(true);
  });
});
