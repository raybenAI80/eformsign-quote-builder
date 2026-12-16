// @vitest-environment jsdom
import { describe, it, expect, beforeEach } from 'vitest';
import { renderHook } from '@testing-library/react';
import { useQuote, createDefaultMeta } from './useQuote';
import { DATA_KEY } from '../constants';
import type { QuoteItem } from '../types';

const row = (id: string, division?: string): QuoteItem =>
  ({ id, section: 'License', category: '라이선스', item: 'On-premise (4Core)', unitLabel: '4Core', qty: 1, unitPrice: 200000000, discountPct: 50, notes: '', division }) as QuoteItem;

describe('앱 로드 복원 — 기록 스냅샷의 구분 DR 이전(재해복구)', () => {
  beforeEach(() => localStorage.clear());

  it('저장된 기록 스냅샷의 구분 「DR」은 불러올 때 「재해복구」로 바뀐다(기록 탭 미리보기가 날 값을 쓰지 않도록)', () => {
    const meta = createDefaultMeta();
    const snap = { id: 's1', label: '옛 기록', createdAt: '2026-12-01T00:00:00.000Z', meta, items: [row('a', 'DR'), row('b', '운영계'), row('c')], summary: { msrpSum: 0, offerSum: 0, grand: 0 } };
    localStorage.setItem(DATA_KEY, JSON.stringify({ meta, items: [row('x')], history: [snap], presets: [] }));
    const { result } = renderHook(() => useQuote());
    const loaded = result.current.history[0].items;
    expect(loaded.map(i => i.division)).toEqual(['재해복구', '운영계', undefined]);
  });
});
