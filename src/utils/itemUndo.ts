import type { QuoteItem } from '../types';

/** 지운 품목과 원래 자리. 「되돌리기」가 같은 자리에 되돌려 놓는 데 쓴다 */
export interface RemovedItem {
  item: QuoteItem;
  index: number;
}

/** id 로 품목 하나를 지운다. 없으면 목록을 그대로 두고 removed 는 null */
export const removeItemById = (items: readonly QuoteItem[], id: string): { items: QuoteItem[]; removed: RemovedItem | null } => {
  const index = items.findIndex(i => i.id === id);
  if (index === -1) return { items: [...items], removed: null };
  return { items: items.filter((_, i) => i !== index), removed: { item: items[index], index } };
};

/**
 * 지운 품목을 원래 자리에 되돌린다. 그사이 목록이 짧아졌으면 끝에 붙인다.
 * 이미 같은 id 가 있으면(되돌리기를 두 번 누른 경우) 목록을 바꾸지 않는다.
 */
export const restoreRemovedItem = (items: readonly QuoteItem[], removed: RemovedItem): QuoteItem[] => {
  if (items.some(i => i.id === removed.item.id)) return [...items];
  const at = Math.min(Math.max(removed.index, 0), items.length);
  return [...items.slice(0, at), removed.item, ...items.slice(at)];
};
