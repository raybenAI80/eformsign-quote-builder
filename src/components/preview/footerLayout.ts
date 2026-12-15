import type { QuoteMeta } from '../../types';

/**
 * 견적서 하단(푸터) 간격 모양.
 * - 'classic' = 높이 201px 고정, 엠블럼 40px, 수치 22px. SaaS 견적서(일반·공공·AI)의 하단.
 * - 'compact' = 같은 내용을 촘촘하게(높이 자동, 엠블럼 32px, 수치 18px). 구축형 하단. 머리(headLayout.ts)와 같은 밀도로 맞춘다.
 *   2026-12-15 사용자 지적: 머리만 좁아지고 하단은 예전 간격이라 아래가 헐겁다. SaaS 하단은 바꾸지 않는다.
 */
export type FooterLayout = 'classic' | 'compact';

/** 개발 서버에서만 읽는 비교용 쿼리 이름(`?qdFooter=compact|classic`). 운영 빌드에서는 읽지 않는다. */
export const FOOTER_LAYOUT_DEV_QUERY = 'qdFooter';

const isFooterLayout = (v: string | null): v is FooterLayout => v === 'classic' || v === 'compact';

/** 견적서 종류로 하단 모양을 정한다. devSearch 는 개발 서버에서만 넘긴다. */
export const resolveFooterLayout = (brandingMode: QuoteMeta['brandingMode'], devSearch?: string): FooterLayout => {
  if (devSearch) {
    const forced = new URLSearchParams(devSearch).get(FOOTER_LAYOUT_DEV_QUERY);
    if (isFooterLayout(forced)) return forced;
  }
  return brandingMode === 'onprem' ? 'compact' : 'classic';
};

/** 브라우저에서 쓰는 형태 */
export const footerLayoutFor = (brandingMode: QuoteMeta['brandingMode']): FooterLayout =>
  resolveFooterLayout(
    brandingMode,
    import.meta.env.DEV && typeof window !== 'undefined' ? window.location.search : undefined
  );
