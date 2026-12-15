// @vitest-environment jsdom
import { describe, it, expect, beforeEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useQuote } from './useQuote';
import { removeItemById, restoreRemovedItem } from '../utils/itemUndo';

const row = (item: string) => ({ section: 'SaaS', category: '문서 생성', item, unitLabel: '건', qty: 1, unitPrice: 1000, discountPct: 0, notes: '' });

describe('품목 삭제 되돌리기는 견적이 바뀌면 무효', () => {
  beforeEach(() => localStorage.clear());

  const setup = () => {
    const { result } = renderHook(() => useQuote());
    act(() => {
      result.current.actions.addRow(row('A'));
      result.current.actions.addRow(row('B'));
    });
    const target = result.current.items[0].id;
    const { items, removed } = removeItemById(result.current.items, target);
    act(() => result.current.actions.setItems(items));
    return { result, removed: removed! };
  };

  it('초기화 뒤 되돌리기를 눌러도 품목이 돌아오지 않는다', () => {
    const { result, removed } = setup();
    act(() => result.current.actions.resetQuote());
    act(() => result.current.actions.setItems(prev => restoreRemovedItem(prev, removed)));
    expect(result.current.items).toEqual([]);
  });

  it('저장 버전을 불러온 뒤에도 무효', () => {
    const { result, removed } = setup();
    act(() => result.current.actions.saveSnapshot('v1'));
    const snapId = result.current.history[0].id;
    act(() => result.current.actions.restoreSnapshot(snapId));
    act(() => result.current.actions.setItems(prev => restoreRemovedItem(prev, removed)));
    expect(result.current.items.map(i => i.item)).toEqual(['B']);
  });

  it('초기화 등이 없으면 되돌아온다', () => {
    const { result, removed } = setup();
    act(() => result.current.actions.setItems(prev => restoreRemovedItem(prev, removed)));
    expect(result.current.items.map(i => i.item)).toEqual(['A', 'B']);
  });
});
