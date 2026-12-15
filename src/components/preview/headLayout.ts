import type { QuoteMeta } from '../../types';

/**
 * 견적서 1쪽 머리 모양.
 * - 'classic' = 로고 줄 + 제목·견적번호 줄 + 공급사·고객사·영업 담당자 3칸(칸마다 네이비 제목 띠). SaaS 견적서(일반·공공·AI)의 머리.
 * - 'compact' = 로고·제목 한 줄 + 「라벨: 값」 2열 표(왼쪽 받는 쪽, 오른쪽 공급자, 아래 견적금액·대금지불조건). 구축형 머리.
 *   2026-12-15 사용자 결정(A안). SaaS 머리는 바꾸지 않는다(사용자가 따로 정한다).
 */
export type HeadLayout = 'classic' | 'compact';

/**
 * 개발 서버에서만 읽는 비교용 쿼리 이름(`?qdHeader=compact|classic`). tools/measure-head-fit.mjs 가 같은 데이터로 두 머리를
 * 재고 캡처할 때 쓴다. 운영 빌드에서는 import.meta.env.DEV 가 false 라 읽지 않는다.
 */
export const HEAD_LAYOUT_DEV_QUERY = 'qdHeader';

const isHeadLayout = (v: string | null): v is HeadLayout => v === 'classic' || v === 'compact';

/** 견적서 종류로 머리 모양을 정한다. devSearch 는 개발 서버에서만 넘긴다. */
export const resolveHeadLayout = (brandingMode: QuoteMeta['brandingMode'], devSearch?: string): HeadLayout => {
  if (devSearch) {
    const forced = new URLSearchParams(devSearch).get(HEAD_LAYOUT_DEV_QUERY);
    if (isHeadLayout(forced)) return forced;
  }
  return brandingMode === 'onprem' ? 'compact' : 'classic';
};

/** 브라우저에서 쓰는 형태 */
export const headLayoutFor = (brandingMode: QuoteMeta['brandingMode']): HeadLayout =>
  resolveHeadLayout(
    brandingMode,
    import.meta.env.DEV && typeof window !== 'undefined' ? window.location.search : undefined
  );
