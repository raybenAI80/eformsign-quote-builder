import { toast } from 'sonner';
import type { QuoteItem } from '../types';
import { objectParticleOf } from './josa';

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
// 떠 있는 「되돌리기」 알림 id. 항목 탭이 화면에 없어도(기록 탭에서 템플릿 적용 등) 무효 때 닫으려고 모듈에서 기억한다
const undoToastIds = new Set<string>();
// 바로 앞에 지운 품목의 전체 순서. 항목 탭이 다른 탭으로 바뀌어 ItemEditor 가 사라졌다 다시 생겨도 이어 받도록 컴포넌트 밖(모듈)에 둔다
let lastUndoOrder: readonly string[] | undefined;

// 알림 id 에 붙이는 증가 번호. 같은 품목을 지우고 되돌리고 바로 다시 지우면 sonner 가 닫히는 중인 옛 알림과
// 같은 id 의 새 알림을 함께 지워 두 번째 「되돌리기」가 곧바로 사라졌다. 삭제마다 id 를 새로 만들어 막는다.
let undoToastSeq = 0;

/**
 * 품목 삭제 알림 문구. 이름이 한글·숫자로 끝나면 「품목 「서버 10」을 삭제했습니다.」,
 * 영문·기호로 끝나면 「「Business」 품목을 삭제했습니다.」(「을(를)」을 쓰지 않는다). 이름이 길면 20자에서 줄인다.
 */
export const itemDeletedMessage = (itemName: string): string => {
  const name = itemName.trim();
  if (!name) return '품목을 삭제했습니다.';
  const shown = name.length > 20 ? `${name.slice(0, 20)}…` : name;
  const particle = objectParticleOf(shown);
  return particle ? `품목 「${shown}」${particle} 삭제했습니다.` : `「${shown}」 품목을 삭제했습니다.`;
};

/** 품목 삭제 알림용 id. 같은 품목이어도 삭제할 때마다 다른 값이다 */
export const nextUndoToastId = (itemId: string): string => {
  undoToastSeq += 1;
  return `item-deleted-${itemId}-${undoToastSeq}`;
};

/**
 * 「되돌리기」처럼 동작 버튼이 있는 알림이 보이는 시간. 일반 알림(sonner 기본 4초)보다 길게 둔다.
 * 5초였을 때 처음 1~2초는 알림이 올라오는 중이라 누를 시간이 짧았다(2026-12-16 운영 화면 확인).
 * 마우스를 올린 동안은 sonner 가 스스로 멈추고, 키보드 초점이 알림 안에 있는 동안은 아래 초점 감시가 멈춘다.
 */
export const UNDO_TOAST_DURATION_MS = 10_000;

// 떠 있는 되돌리기 알림의 문구. 초점이 들어오고 나갈 때 같은 id 로 알림을 고쳐 쓰려면 문구가 필요하다
const undoToastMessages = new Map<string, string>();
// 지금 초점 때문에 멈춰 둔 알림 id
const pausedByFocus = new Set<string>();
let focusWatchInstalled = false;

// 이벤트 대상이 떠 있는 되돌리기 알림 안이면 그 알림 id. sonner 는 testId 를 알림 li 의 data-testid 로 단다
const undoToastIdOf = (target: EventTarget | null): string | null => {
  if (!(target instanceof Element)) return null;
  const li = target.closest('[data-sonner-toast]');
  if (!li || li.getAttribute('data-removed') === 'true') return null;
  const id = li.getAttribute('data-testid');
  return id !== null && undoToastMessages.has(id) ? id : null;
};

// 같은 id 로 다시 부르면 sonner 는 새 알림을 만들지 않고 기존 알림의 값만 바꾼다(duration 이 바뀌면 남은 시간도 새로 잡는다).
// 이미 닫힌 id 로 부르면 새 알림이 생기므로 undoToastMessages 에 남아 있는 id 만 고친다.
const setUndoToastDuration = (id: string, duration: number): void => {
  const message = undoToastMessages.get(id);
  if (message === undefined) return;
  toast(message, { id, duration });
};

const installFocusWatch = (): void => {
  if (focusWatchInstalled || typeof document === 'undefined') return;
  focusWatchInstalled = true;
  document.addEventListener('focusin', e => {
    const id = undoToastIdOf(e.target);
    if (id === null || pausedByFocus.has(id)) return;
    pausedByFocus.add(id);
    setUndoToastDuration(id, Infinity);
  });
  document.addEventListener('focusout', e => {
    const id = undoToastIdOf(e.target);
    if (id === null || !pausedByFocus.has(id)) return;
    // 같은 알림 안에서 초점만 옮겨 간 경우(알림 → 되돌리기 버튼)는 계속 멈춘다
    if (undoToastIdOf(e.relatedTarget) === id) return;
    pausedByFocus.delete(id);
    setUndoToastDuration(id, UNDO_TOAST_DURATION_MS);
  });
};

/**
 * 되돌리기 알림을 띄운 직후 id 를 등록한다(무효가 되면 컴포넌트 없이도 닫힌다).
 * message 를 주면 키보드 초점이 그 알림 안에 있는 동안 사라지지 않게 한다(알림을 띄울 때 testId 를 id 와 같게 줘야 한다).
 */
export const trackUndoToast = (id: string, message?: string): void => {
  undoToastIds.add(id);
  if (message !== undefined) {
    undoToastMessages.set(id, message);
    installFocusWatch();
  }
};

/** 알림이 닫혔거나 눌렸을 때 등록을 푼다 */
export const forgetUndoToast = (id: string): void => {
  undoToastIds.delete(id);
  undoToastMessages.delete(id);
  pausedByFocus.delete(id);
};

/** 떠 있는 품목 삭제 되돌리기를 모두 무효로 만든다(견적 내용이 통째로 바뀌는 동작에서 부른다) */
export const invalidateItemUndo = (): void => {
  undoEpoch += 1;
  lastUndoOrder = undefined;
  undoToastIds.forEach(id => toast.dismiss(id));
  undoToastIds.clear();
  undoToastMessages.clear();
  pausedByFocus.clear();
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

/**
 * removeItemById 와 같되, 앞서 지운 품목의 순서(모듈에 기억한 값)를 자동으로 이어 받고 이번 순서를 기억한다.
 * invalidateItemUndo 가 오면 기억을 비운다.
 */
export const removeItemChained = (
  items: readonly QuoteItem[],
  id: string
): { items: QuoteItem[]; removed: RemovedItem | null } => {
  const result = removeItemById(items, id, lastUndoOrder);
  if (result.removed) lastUndoOrder = result.removed.order;
  return result;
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
