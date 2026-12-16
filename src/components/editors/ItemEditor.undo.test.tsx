import React, { useEffect } from 'react';
import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, act, cleanup } from '@testing-library/react';
import { Toaster } from 'sonner';
import { ItemEditor } from './ItemEditor';
import { useQuote } from '../../hooks/useQuote';
import type { QuoteItem } from '../../types';

// jsdom 에 없는 브라우저 API
(globalThis as { ResizeObserver?: unknown }).ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
};
window.matchMedia ??= ((q: string) => ({
  matches: false,
  media: q,
  addEventListener() {},
  removeEventListener() {},
  addListener() {},
  removeListener() {},
  onchange: null,
  dispatchEvent: () => false,
})) as unknown as typeof window.matchMedia;

let latestItems: QuoteItem[] = [];
const Harness = () => {
  const q = useQuote();
  latestItems = q.items;
  useEffect(() => {
    q.actions.setItems(
      ['A', 'B', 'C'].map(id => ({ id, item: id.repeat(3), qty: 1, unitPrice: 1000, section: 'license' }) as unknown as QuoteItem)
    );
    // 마운트 때 한 번만 품목을 넣는다
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <>
      <ItemEditor items={q.items} calculation={q.calculation} categoryLabels={q.categoryLabels} actions={q.actions} openConfirm={() => {}} isEditing={true} />
      <Toaster />
    </>
  );
};
const ids = () => latestItems.map(i => i.id).join('');
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));

afterEach(cleanup);

describe('품목 삭제 되돌리기 알림', () => {
  it('같은 품목을 지우고 되돌린 직후 다시 지워도 두 번째 「되돌리기」가 남아 있고 원래 자리로 되살린다', async () => {
    localStorage.clear();
    render(<Harness />);
    await waitFor(() => expect(ids()).toBe('ABC'));

    fireEvent.click(screen.getByLabelText(/항목 삭제: BBB/));
    const undo1 = await screen.findByRole('button', { name: '되돌리기' });
    await act(async () => {
      fireEvent.click(undo1);
    });
    await waitFor(() => expect(ids()).toBe('ABC'));

    // 쉬지 않고 같은 품목을 다시 지운다
    await act(async () => {
      fireEvent.click(screen.getByLabelText(/항목 삭제: BBB/));
    });
    expect(ids()).toBe('AC');

    // 옛 알림이 닫히는 동안에도 새 알림은 살아 있어야 한다
    await act(async () => {
      await sleep(1000);
    });
    const undoButtons = screen.queryAllByRole('button', { name: '되돌리기' });
    expect(undoButtons.length).toBe(1);

    await act(async () => {
      fireEvent.click(undoButtons[0]);
    });
    await waitFor(() => expect(ids()).toBe('ABC'));
  }, 20000);
});
