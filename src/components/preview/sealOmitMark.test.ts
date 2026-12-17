import { describe, expect, it } from 'vitest';
import { getPreviewModel } from './previewModel';
import { createDefaultMeta } from '../../hooks/useQuote';
import type { CalculationResult, QuoteMeta } from '../../types';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { SealOmitMark } from './SealOmitMark';

// 대표이사명 뒤 점선 네모 「직인 생략」(「(인)」 없음, 2026-12-17) 표시 조건(2026-12-16 사용자 지시: 일반 견적서도 구축형처럼).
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

// 2026-12-17 사용자 결정: 직인 생략이면 「(인)」을 빼고 「직인 생략」만. 겹쳐 그리면 두 글자가 섞여 읽기 어려웠다.
// DOM 에 「(인)」이 없어야 PDF 글자 층에도 남지 않는다.
describe('SealOmitMark — 「(인)」 글자 없음', () => {
  it('점선 네모 「직인 생략」만 그리고 「(인)」은 그리지 않는다', () => {
    const html = renderToStaticMarkup(createElement(SealOmitMark));
    expect(html).toContain('qd-hd-omit');
    expect(html).toContain('직인');
    expect(html).toContain('생략');
    expect(html).not.toContain('(인)');
  });
});
