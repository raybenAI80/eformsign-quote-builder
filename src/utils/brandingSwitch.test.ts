import { describe, it, expect } from 'vitest';
import type { QuoteItem } from '../types';
import { ONPREM_CATEGORY } from '../constants';
import { itemsNotFittingBranding } from './brandingSwitch';

const item = (id: string, category: string): QuoteItem => ({
  id, section: 'SaaS', category, item: id, unitLabel: '건', qty: 1, unitPrice: 1000, discountPct: 0, notes: '',
});

const saas = item('enterprise', '문서 생성');
const option = item('option', '추가 옵션');
const onprem = item('license', ONPREM_CATEGORY);

describe('itemsNotFittingBranding', () => {
  it('SaaS → 구축형: 구축형이 아닌 품목', () => {
    expect(itemsNotFittingBranding([saas, onprem, option], 'default', 'onprem').map(i => i.id)).toEqual(['enterprise', 'option']);
  });
  it('구축형 → SaaS: 구축형 품목', () => {
    expect(itemsNotFittingBranding([saas, onprem], 'onprem', 'public').map(i => i.id)).toEqual(['license']);
  });
  it('SaaS 종류끼리·같은 종류는 없음', () => {
    expect(itemsNotFittingBranding([saas, onprem], 'default', 'ai')).toEqual([]);
    expect(itemsNotFittingBranding([saas, onprem], 'onprem', 'onprem')).toEqual([]);
  });
  it('category 앞뒤 공백은 무시한다(detectPlanType 과 같은 기준)', () => {
    const spaced = item('spaced', ` ${ONPREM_CATEGORY} `);
    expect(itemsNotFittingBranding([saas, spaced], 'default', 'onprem').map(i => i.id)).toEqual(['enterprise']);
    expect(itemsNotFittingBranding([saas, spaced], 'onprem', 'default').map(i => i.id)).toEqual(['spaced']);
  });
});
