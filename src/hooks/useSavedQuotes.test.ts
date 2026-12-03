// @vitest-environment jsdom
/**
 * Saved quotes (eq_saved_quotes): when the browser refuses the write
 * (QuotaExceededError) or the list is full, nothing may change — neither React
 * state nor storage — and the caller must get a failure result so it can tell
 * the user. Usage is logged only for a save that actually reached storage.
 */
import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ logUsage: vi.fn() }));
vi.mock('../utils/usageLog', () => ({ logUsage: mocks.logUsage }));

import type { QuoteItem, QuoteMeta, SavedQuote } from '../types';
import { SAVED_QUOTES_KEY, SAVED_QUOTES_LIMIT } from '../utils/savedQuotesStorage';
import { useSavedQuotes } from './useSavedQuotes';

const meta = { quoteNo: 'Q1', customerName: '고객' } as unknown as QuoteMeta;
const items = [{ section: 'A', item: 'x', qty: 1, unitPrice: 100 }] as unknown as QuoteItem[];

const stored = (): SavedQuote[] => JSON.parse(localStorage.getItem(SAVED_QUOTES_KEY) ?? '[]') as SavedQuote[];

function failWrites() {
  return vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
    throw new DOMException('The quota has been exceeded.', 'QuotaExceededError');
  });
}

beforeEach(() => {
  localStorage.clear();
  vi.clearAllMocks();
});
afterEach(() => vi.restoreAllMocks());

describe('useSavedQuotes', () => {
  it('저장에 실패하면 목록에 넣지 않고 실패를 알린다(D2)', () => {
    const { result } = renderHook(() => useSavedQuotes());
    failWrites();
    let r: ReturnType<typeof result.current.saveQuote> | undefined;
    act(() => {
      r = result.current.saveQuote('견적', meta, []);
    });
    expect(r).toEqual({ ok: false, reason: 'storage' });
    expect(result.current.savedQuotes).toHaveLength(0);
  });

  it('다른 탭의 변경(storage 이벤트)을 목록에 반영한다(D3)', () => {
    const { result } = renderHook(() => useSavedQuotes());
    act(() => {
      result.current.saveQuote('내 견적', meta, []);
    });
    const other = { id: 'other', name: '다른 탭 견적', meta: {}, items: [], savedAt: '2026-11-13T00:00:00.000Z' };
    const mine = JSON.parse(localStorage.getItem(SAVED_QUOTES_KEY) ?? '[]');
    localStorage.setItem(SAVED_QUOTES_KEY, JSON.stringify([other, ...mine]));
    act(() => {
      window.dispatchEvent(new StorageEvent('storage', { key: SAVED_QUOTES_KEY }));
    });
    expect(result.current.savedQuotes.map(q => q.id)).toContain('other');
    expect(result.current.savedQuotes).toHaveLength(2);
  });

  it('저장한 구분 이름이 항목에 들어간다(D4)', () => {
    const { result } = renderHook(() => useSavedQuotes());
    act(() => {
      result.current.saveQuote('견적', meta, [], undefined, [{ section: 'SaaS', label: '구독 문서' }]);
    });
    expect(result.current.savedQuotes[0].categoryLabels).toEqual([{ section: 'SaaS', label: '구독 문서' }]);
  });
});

describe('useSavedQuotes — 저장 공간이 가득 찼을 때', () => {
  it('saveQuote 가 실패를 돌려주고 목록·저장소가 그대로이며 사용 기록을 남기지 않는다', () => {
    const { result } = renderHook(() => useSavedQuotes());
    act(() => {
      result.current.saveQuote('기존', meta, items);
    });
    const before = stored();
    expect(before).toHaveLength(1);
    mocks.logUsage.mockClear();

    const spy = failWrites();
    let r: ReturnType<typeof result.current.saveQuote> | undefined;
    act(() => {
      r = result.current.saveQuote('새 견적', meta, items);
    });
    spy.mockRestore();

    expect(r).toEqual({ ok: false, reason: 'storage' });
    expect(result.current.savedQuotes).toHaveLength(1);
    expect(result.current.savedQuotes[0].name).toBe('기존');
    expect(stored()).toEqual(before);
    expect(mocks.logUsage).not.toHaveBeenCalled();
  });

  it('이름 변경·삭제가 실패하면 실패를 돌려주고 목록이 그대로다', () => {
    const { result } = renderHook(() => useSavedQuotes());
    let id = '';
    act(() => {
      const r = result.current.saveQuote('기존', meta, items);
      id = r.ok ? r.id : '';
    });

    const spy = failWrites();
    let renamed: ReturnType<typeof result.current.renameSavedQuote> | undefined;
    let removed: ReturnType<typeof result.current.removeSavedQuote> | undefined;
    act(() => {
      renamed = result.current.renameSavedQuote(id, '바꾼 이름');
      removed = result.current.removeSavedQuote(id);
    });
    spy.mockRestore();

    expect(renamed).toEqual({ ok: false, reason: 'storage' });
    expect(removed).toEqual({ ok: false, reason: 'storage' });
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

    let r: ReturnType<typeof result.current.saveQuote> | undefined;
    act(() => {
      r = result.current.saveQuote('성공', meta, items);
    });
    expect(r?.ok).toBe(true);
    expect(result.current.savedQuotes.map(q => q.name)).toEqual(['성공']);
    expect(stored().map(q => q.name)).toEqual(['성공']);
  });
});

describe('useSavedQuotes — 보통의 저장', () => {
  it('한도는 50건이고, 51번째 저장은 막으며 가장 오래된 것을 지우지 않는다', () => {
    expect(SAVED_QUOTES_LIMIT).toBe(50);
    const { result } = renderHook(() => useSavedQuotes());
    for (let i = 1; i <= SAVED_QUOTES_LIMIT; i++) {
      act(() => {
        expect(result.current.saveQuote(`견적 ${i}`, meta, items).ok).toBe(true);
      });
    }
    let r: ReturnType<typeof result.current.saveQuote> | undefined;
    act(() => {
      r = result.current.saveQuote('견적 51', meta, items);
    });
    expect(r).toEqual({ ok: false, reason: 'full' });
    expect(result.current.savedQuotes).toHaveLength(50);
    expect(result.current.savedQuotes[0].name).toBe('견적 50');
    expect(result.current.savedQuotes[49].name).toBe('견적 1');
    expect(stored()).toEqual(result.current.savedQuotes);
    expect(mocks.logUsage).toHaveBeenCalledTimes(50);
    expect(mocks.logUsage).toHaveBeenCalledWith('quote_save', { item_count: 1 });
  });

  it('같은 act 안에서 이름 변경 뒤 삭제가 순서대로 반영된다', () => {
    const { result } = renderHook(() => useSavedQuotes());
    let a = '';
    act(() => {
      const r = result.current.saveQuote('A', meta, items);
      a = r.ok ? r.id : '';
      result.current.saveQuote('B', meta, items);
    });
    act(() => {
      expect(result.current.renameSavedQuote(a, 'A2').ok).toBe(true);
      expect(result.current.removeSavedQuote(a).ok).toBe(true);
    });
    expect(result.current.savedQuotes.map(q => q.name)).toEqual(['B']);
    expect(stored().map(q => q.name)).toEqual(['B']);
  });
});
