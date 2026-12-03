/**
 * Saved quotes (eq_saved_quotes): when the browser refuses the write
 * (QuotaExceededError), nothing may change — neither React state nor storage —
 * and the caller must get a failure result so it can tell the user.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';

const mocks = vi.hoisted(() => ({ logUsage: vi.fn() }));
vi.mock('../utils/usageLog', () => ({ logUsage: mocks.logUsage }));

import { useSavedQuotes } from './useSavedQuotes';
import type { QuoteItem, QuoteMeta, SavedQuote } from '../types';

const KEY = 'eq_saved_quotes';
const items = [{ section: 'A', item: 'x', qty: 1, unitPrice: 100 }] as unknown as QuoteItem[];
const meta = { quoteNo: 'Q1', customerName: '고객' } as unknown as QuoteMeta;

const stored = (): SavedQuote[] => JSON.parse(localStorage.getItem(KEY) ?? '[]') as SavedQuote[];

function failWrites() {
  return vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
    throw new DOMException('The quota has been exceeded.', 'QuotaExceededError');
  });
}

beforeEach(() => {
  localStorage.clear();
  vi.clearAllMocks();
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('useSavedQuotes — 저장 공간이 가득 찼을 때', () => {
  it('saveQuote 가 null 을 돌려주고 목록·저장소가 그대로이며 사용 기록을 남기지 않는다', () => {
    const { result } = renderHook(() => useSavedQuotes());
    act(() => {
      result.current.saveQuote('기존', meta, items);
    });
    const before = stored();
    expect(before).toHaveLength(1);
    mocks.logUsage.mockClear();

    const spy = failWrites();
    let id: string | null = 'unset';
    act(() => {
      id = result.current.saveQuote('새 견적', meta, items);
    });
    spy.mockRestore();

    expect(id).toBeNull();
    expect(result.current.savedQuotes).toHaveLength(1);
    expect(result.current.savedQuotes[0].name).toBe('기존');
    expect(stored()).toEqual(before);
    expect(mocks.logUsage).not.toHaveBeenCalled();
  });

  it('이름 변경·삭제가 실패하면 false 를 돌려주고 목록이 그대로다', () => {
    const { result } = renderHook(() => useSavedQuotes());
    let id = '';
    act(() => {
      id = result.current.saveQuote('기존', meta, items) ?? '';
    });

    const spy = failWrites();
    let renamed = true;
    let removed = true;
    act(() => {
      renamed = result.current.renameSavedQuote(id, '바꾼 이름');
      removed = result.current.removeSavedQuote(id);
    });
    spy.mockRestore();

    expect(renamed).toBe(false);
    expect(removed).toBe(false);
    expect(result.current.savedQuotes.map(q => q.name)).toEqual(['기존']);
    expect(stored().map(q => q.name)).toEqual(['기존']);
  });

  it('실패 뒤 공간이 생기면 다시 저장된다', () => {
    const { result } = renderHook(() => useSavedQuotes());
    const spy = failWrites();
    act(() => {
      result.current.saveQuote('실패', meta, items);
    });
    spy.mockRestore();
    expect(result.current.savedQuotes).toHaveLength(0);

    let id: string | null = null;
    act(() => {
      id = result.current.saveQuote('성공', meta, items);
    });
    expect(id).not.toBeNull();
    expect(result.current.savedQuotes.map(q => q.name)).toEqual(['성공']);
    expect(stored().map(q => q.name)).toEqual(['성공']);
  });
});

describe('useSavedQuotes — 보통의 저장', () => {
  it('51번째 저장 뒤에도 50건만 남고 가장 오래된 것이 빠진다', () => {
    const { result } = renderHook(() => useSavedQuotes());
    for (let i = 1; i <= 51; i++) {
      act(() => {
        result.current.saveQuote(`견적 ${i}`, meta, items);
      });
    }
    expect(result.current.savedQuotes).toHaveLength(50);
    expect(result.current.savedQuotes[0].name).toBe('견적 51');
    expect(result.current.savedQuotes[49].name).toBe('견적 2');
    expect(stored()).toEqual(result.current.savedQuotes);
    expect(mocks.logUsage).toHaveBeenCalledTimes(51);
  });

  it('같은 act 안에서 이름 변경 뒤 삭제가 순서대로 반영된다', () => {
    const { result } = renderHook(() => useSavedQuotes());
    let a = '';
    act(() => {
      a = result.current.saveQuote('A', meta, items) ?? '';
      result.current.saveQuote('B', meta, items);
    });
    act(() => {
      expect(result.current.renameSavedQuote(a, 'A2')).toBe(true);
      expect(result.current.removeSavedQuote(a)).toBe(true);
    });
    expect(result.current.savedQuotes.map(q => q.name)).toEqual(['B']);
    expect(stored().map(q => q.name)).toEqual(['B']);
  });
});
