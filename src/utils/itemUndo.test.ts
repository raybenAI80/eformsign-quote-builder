import { describe, it, expect, vi, beforeEach } from 'vitest';
import { toast } from 'sonner';
import type { QuoteItem } from '../types';
import { removeItemById, removeItemChained, restoreRemovedItem, invalidateItemUndo, trackUndoToast, forgetUndoToast, type RemovedItem } from './itemUndo';

vi.mock('sonner', () => ({ toast: { dismiss: vi.fn() } }));

const item = (id: string): QuoteItem => ({
  id, section: 'SaaS', category: '문서 생성', item: id, unitLabel: '건', qty: 1, unitPrice: 1000, discountPct: 10, notes: '',
});
const list = ['a', 'b', 'c', 'd'].map(item);
const ids = (xs: readonly QuoteItem[]) => xs.map(i => i.id).join('');

const permutations = <T,>(xs: readonly T[]): T[][] =>
  xs.length <= 1 ? [[...xs]] : xs.flatMap((x, i) => permutations([...xs.slice(0, i), ...xs.slice(i + 1)]).map(p => [x, ...p]));

describe('removeItemById / restoreRemovedItem', () => {
  it('지운 품목을 같은 자리에 값 그대로 되돌린다', () => {
    const { items, removed } = removeItemById(list, 'b');
    expect(ids(items)).toBe('acd');
    const back = restoreRemovedItem(items, removed!);
    expect(ids(back)).toBe('abcd');
    expect(back[1]).toBe(list[1]);
  });
  it('없는 id 는 그대로', () => {
    const r = removeItemById(list, 'zz');
    expect(r.removed).toBeNull();
    expect(ids(r.items)).toBe('abcd');
  });
  it('이미 되돌렸으면 다시 넣지 않는다', () => {
    const { removed } = removeItemById(list, 'd');
    expect(ids(restoreRemovedItem([item('a')], removed!))).toBe('ad');
    expect(ids(restoreRemovedItem(list, removed!))).toBe('abcd');
  });
  it('여러 개 지운 뒤 지운 순서대로 되돌려도 원래 순서(검토 재현: A·C → ACBD, A·B → BAC 였다)', () => {
    const run = (start: QuoteItem[], del: string[], undo: string[]) => {
      let cur: QuoteItem[] = start;
      const rec = new Map<string, RemovedItem>();
      let prevOrder: readonly string[] | undefined;
      for (const id of del) {
        const r = removeItemById(cur, id, prevOrder);
        cur = r.items;
        rec.set(id, r.removed!);
        prevOrder = r.removed!.order;
      }
      for (const id of undo) cur = restoreRemovedItem(cur, rec.get(id)!);
      return ids(cur);
    };
    expect(run(list, ['a', 'c'], ['a', 'c'])).toBe('abcd');
    expect(run(['a', 'b', 'c'].map(item), ['a', 'b'], ['a', 'b'])).toBe('abc');
    expect(run(['a', 'b', 'c'].map(item), ['b', 'c'], ['b', 'c'])).toBe('abc');
  });
  it('순열: 5개 중 몇 개를 어떤 순서로 지우고 어떤 순서로 되돌려도 원래 순서', () => {
    const start = ['a', 'b', 'c', 'd', 'e'].map(item);
    const all = start.map(i => i.id);
    const subsets = (xs: string[]): string[][] => xs.reduce<string[][]>((acc, x) => acc.concat(acc.map(s => [...s, x])), [[]]);
    let cases = 0;
    for (const sub of subsets(all).filter(s => s.length >= 1)) {
      for (const del of permutations(sub)) {
        let cur: QuoteItem[] = start;
        const rec = new Map<string, RemovedItem>();
        let prevOrder: readonly string[] | undefined;
        for (const id of del) {
          const r = removeItemById(cur, id, prevOrder);
          cur = r.items;
          rec.set(id, r.removed!);
          prevOrder = r.removed!.order;
        }
        const afterDelete = cur;
        for (const undo of permutations(sub)) {
          let c2 = afterDelete;
          for (const id of undo) c2 = restoreRemovedItem(c2, rec.get(id)!);
          expect(ids(c2), `del ${del} undo ${undo}`).toBe('abcde');
          cases++;
        }
      }
    }
    expect(cases).toBeGreaterThan(1000);
  });
  it('초기화·종류 변경·불러오기 뒤에는 되돌리기가 아무것도 하지 않는다', () => {
    const { items, removed } = removeItemById(list, 'b');
    invalidateItemUndo();
    expect(ids(restoreRemovedItem(items, removed!))).toBe('acd');
    expect(ids(restoreRemovedItem([], removed!))).toBe('');
  });
});

describe('되돌리기 알림 닫기(컴포넌트 없이)', () => {
  beforeEach(() => vi.mocked(toast.dismiss).mockClear());

  it('invalidateItemUndo 는 구독자가 없어도 기억한 알림 id 로 dismiss 를 부른다', () => {
    trackUndoToast('item-deleted-a');
    trackUndoToast('item-deleted-b');
    invalidateItemUndo();
    expect(toast.dismiss).toHaveBeenCalledWith('item-deleted-a');
    expect(toast.dismiss).toHaveBeenCalledWith('item-deleted-b');
    invalidateItemUndo();
    expect(toast.dismiss).toHaveBeenCalledTimes(2);
  });

  it('이미 닫힌(forget) 알림은 dismiss 하지 않는다', () => {
    trackUndoToast('item-deleted-c');
    forgetUndoToast('item-deleted-c');
    invalidateItemUndo();
    expect(toast.dismiss).not.toHaveBeenCalled();
  });
});

describe('removeItemChained — 컴포넌트 상태 없이 이어지는 순서(항목 탭을 떠났다 돌아와도 유지)', () => {
  beforeEach(() => invalidateItemUndo());
  it('A 삭제 → (탭 이동으로 ItemEditor 가 사라졌다 다시 생김) → B 삭제 → A, B 순서로 되돌리면 ABC', () => {
    const abc = ['a', 'b', 'c'].map(item);
    const first = removeItemChained(abc, 'a');
    // 여기서 ItemEditor 가 unmount/mount 되어도 순서는 모듈에 남는다(컴포넌트 ref 를 쓰지 않는다)
    const second = removeItemChained(first.items, 'b');
    let cur = second.items;
    cur = restoreRemovedItem(cur, first.removed!);
    cur = restoreRemovedItem(cur, second.removed!);
    expect(ids(cur)).toBe('abc');
  });
  it('invalidateItemUndo 가 오면 이어 받던 순서를 비운다', () => {
    const abc = ['a', 'b', 'c'].map(item);
    removeItemChained(abc, 'a');
    invalidateItemUndo();
    const next = removeItemChained(['b', 'c'].map(item), 'b');
    expect(next.removed!.order).toEqual(['b', 'c']);
  });
});
