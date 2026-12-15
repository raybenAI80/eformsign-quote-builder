import { toast } from 'sonner';
import type { QuoteItem } from '../types';

/**
 * 지운 품목과 그때의 품목 순서. 「되돌리기」가 원래 자리에 되돌려 놓는 데 쓴다.
 * order 는 지운 순간의 id 순서에 「아직 되돌리기 알림이 떠 있는 앞서 지운 품목」까지 끼워 넣은 전체 순서다.
 * 삭제 당시 index 만 기억하면 여러 개를 지운 뒤 지운 순서대로 되돌릴 때 자리가 어긋났다
 * ([A,B,C,D] 에서 A·C 삭제 후 A→C 되돌리기 = ACBD, 2026-12-15 적대적 검토).
 */
export interface RemovedItem {
  item: QuoteItem;
  order: readonly string[];
  /** 지운 때의 견적 세대. 초기화·종류 변경·불러오기로 세대가 바뀌면 되돌리기는 아무것도 하지 않는다 */
  epoch: number;
}

// 견적 세대. 초기화·견적서 종류 변경·템플릿/저장 견적 불러오기·구축형 구성 바꾸기 때 올린다(invalidateItemUndo)
let undoEpoch = 0;
const listeners = new Set<() => void>();
// 떠 있는 「되돌리기」 알림 id. 항목 탭이 화면에 없어도(기록 탭에서 템플릿 적용 등) 무효 때 닫으려고 모듈에서 기억한다
const undoToastIds = new Set<string>();

/** 되돌리기 알림을 띄운 직후 id 를 등록한다(무효가 되면 컴포넌트 없이도 닫힌다) */
export const trackUndoToast = (id: string): void => {
  undoToastIds.add(id);
};

/** 알림이 닫혔거나 눌렸을 때 등록을 푼다 */
export const forgetUndoToast = (id: string): void => {
  undoToastIds.delete(id);
};

/** 떠 있는 품목 삭제 되돌리기를 모두 무효로 만든다(견적 내용이 통째로 바뀌는 동작에서 부른다) */
export const invalidateItemUndo = (): void => {
  undoEpoch += 1;
  undoToastIds.forEach(id => toast.dismiss(id));
  undoToastIds.clear();
  listeners.forEach(fn => fn());
};

/** invalidateItemUndo 가 불릴 때 알림을 받는다(되돌리기 알림 닫기용). 해제 함수를 돌려준다 */
export const onItemUndoInvalidated = (fn: () => void): (() => void) => {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
};

/** 앞서 기억한 전체 순서(prev)에 있는데 지금 목록(current)에 없는 id 를, prev 에서 바로 앞에 있던 id 뒤에 끼워 넣는다 */
const mergeOrder = (prev: readonly string[] | undefined, current: readonly string[]): string[] => {
  const out = [...current];
  if (!prev) return out;
  const present = new Set(out);
  prev.forEach((id, i) => {
    if (present.has(id)) return;
    let at = 0;
    for (let j = i - 1; j >= 0; j--) {
      const k = out.indexOf(prev[j]);
      if (k !== -1) {
        at = k + 1;
        break;
      }
    }
    out.splice(at, 0, id);
    present.add(id);
  });
  return out;
};

/**
 * id 로 품목 하나를 지운다. 없으면 목록을 그대로 두고 removed 는 null.
 * previousOrder 는 바로 앞에 지운 품목의 removed.order(되돌리기가 아직 유효할 때). 넘기면 그 품목의 자리도 order 에 남는다.
 */
export const removeItemById = (
  items: readonly QuoteItem[],
  id: string,
  previousOrder?: readonly string[]
): { items: QuoteItem[]; removed: RemovedItem | null } => {
  const index = items.findIndex(i => i.id === id);
  if (index === -1) return { items: [...items], removed: null };
  const order = mergeOrder(previousOrder, items.map(i => i.id));
  return { items: items.filter((_, i) => i !== index), removed: { item: items[index], order, epoch: undoEpoch } };
};

/** 이 되돌리기가 아직 유효한지(그사이 초기화·종류 변경·불러오기가 없었는지) */
export const isItemUndoValid = (removed: RemovedItem): boolean => removed.epoch === undoEpoch;

/**
 * 지운 품목을 원래 자리에 되돌린다. order 에서 바로 앞에 있던 품목 중 지금 목록에 있는 것 바로 뒤에 넣는다
 * (앞 품목이 하나도 없으면 맨 앞). 이미 같은 id 가 있거나(두 번 누름) 무효가 된 되돌리기면 목록을 바꾸지 않는다.
 */
export const restoreRemovedItem = (items: readonly QuoteItem[], removed: RemovedItem): QuoteItem[] => {
  if (!isItemUndoValid(removed)) return [...items];
  if (items.some(i => i.id === removed.item.id)) return [...items];
  const pos = removed.order.indexOf(removed.item.id);
  let at = 0;
  for (let j = pos - 1; j >= 0; j--) {
    const k = items.findIndex(i => i.id === removed.order[j]);
    if (k !== -1) {
      at = k + 1;
      break;
    }
  }
  return [...items.slice(0, at), removed.item, ...items.slice(at)];
};
