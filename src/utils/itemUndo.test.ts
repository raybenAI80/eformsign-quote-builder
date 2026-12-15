import { describe, it, expect } from 'vitest';
import type { QuoteItem } from '../types';
import { removeItemById, restoreRemovedItem } from './itemUndo';

const item = (id: string): QuoteItem => ({
  id, section: 'SaaS', category: '문서 생성', item: id, unitLabel: '건', qty: 1, unitPrice: 1000, discountPct: 10, notes: '',
});
const list = ['a', 'b', 'c', 'd'].map(item);

describe('removeItemById / restoreRemovedItem', () => {
  it('지운 품목을 같은 자리에 값 그대로 되돌린다', () => {
    const { items, removed } = removeItemById(list, 'b');
    expect(items.map(i => i.id)).toEqual(['a', 'c', 'd']);
    expect(removed?.index).toBe(1);
    const back = restoreRemovedItem(items, removed!);
    expect(back.map(i => i.id)).toEqual(['a', 'b', 'c', 'd']);
    expect(back[1]).toBe(list[1]);
  });
  it('없는 id 는 그대로', () => {
    const r = removeItemById(list, 'zz');
    expect(r.removed).toBeNull();
    expect(r.items.map(i => i.id)).toEqual(['a', 'b', 'c', 'd']);
  });
  it('그사이 목록이 짧아졌으면 끝에, 이미 되돌렸으면 다시 넣지 않는다', () => {
    const { removed } = removeItemById(list, 'd');
    expect(restoreRemovedItem([item('a')], removed!).map(i => i.id)).toEqual(['a', 'd']);
    expect(restoreRemovedItem(list, removed!).map(i => i.id)).toEqual(['a', 'b', 'c', 'd']);
  });
});
