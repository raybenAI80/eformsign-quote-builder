import type { QuoteItem, QuoteMeta } from '../types';
import { ONPREM_CATEGORY } from '../constants';

type BrandingMode = QuoteMeta['brandingMode'];

/**
 * 견적서 종류를 바꿀 때 새 종류에 맞지 않는 품목.
 * 구축형 품목은 category '구축형'(ONPREM_CATEGORY)이고, 그 밖의 category 는 SaaS 품목이다(planType.detectPlanType 과 같은 기준).
 * SaaS 종류끼리(일반·공공·AI) 바꿀 때는 품목 구성이 같으므로 빈 배열이다.
 */
export const itemsNotFittingBranding = (items: readonly QuoteItem[], from: BrandingMode, to: BrandingMode): QuoteItem[] => {
  const fromOnprem = from === 'onprem';
  const toOnprem = to === 'onprem';
  if (fromOnprem === toOnprem) return [];
  return items.filter(item => (String(item.category ?? '').trim() === ONPREM_CATEGORY) !== toOnprem);
};
