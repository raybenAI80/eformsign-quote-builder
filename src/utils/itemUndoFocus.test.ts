// 되돌리기 알림: 키보드 초점이 알림 안에 있는 동안 사라지지 않고(duration Infinity), 초점이 나가면 10초로 다시 잡는다
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { toast } from 'sonner';
import { trackUndoToast, forgetUndoToast, invalidateItemUndo, UNDO_TOAST_DURATION_MS } from './itemUndo';

vi.mock('sonner', () => ({ toast: Object.assign(vi.fn(), { dismiss: vi.fn() }) }));

// sonner 가 그리는 알림 li 흉내: data-sonner-toast + data-testid(=id) + 안에 버튼
const mountToast = (id: string): { li: HTMLElement; button: HTMLButtonElement } => {
  const li = document.createElement('li');
  li.setAttribute('data-sonner-toast', '');
  li.setAttribute('data-testid', id);
  li.tabIndex = 0;
  const button = document.createElement('button');
  button.textContent = '되돌리기';
  li.appendChild(button);
  document.body.appendChild(li);
  return { li, button };
};

describe('되돌리기 알림 초점 감시', () => {
  const outside = document.createElement('button');
  beforeEach(() => {
    invalidateItemUndo();
    vi.mocked(toast).mockClear();
    document.body.appendChild(outside);
  });
  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('동작 버튼 알림은 10초', () => {
    expect(UNDO_TOAST_DURATION_MS).toBe(10_000);
  });

  it('버튼에 초점이 들어오면 멈추고, 알림 밖으로 나가면 10초로 다시 잡는다', () => {
    const { button } = mountToast('item-deleted-x-1');
    trackUndoToast('item-deleted-x-1', '「Business」 품목을 삭제했습니다.');
    button.focus();
    expect(toast).toHaveBeenLastCalledWith('「Business」 품목을 삭제했습니다.', { id: 'item-deleted-x-1', duration: Infinity });
    outside.focus();
    expect(toast).toHaveBeenLastCalledWith('「Business」 품목을 삭제했습니다.', { id: 'item-deleted-x-1', duration: UNDO_TOAST_DURATION_MS });
    expect(toast).toHaveBeenCalledTimes(2);
  });

  it('같은 알림 안에서 초점만 옮기면(알림 → 버튼) 다시 고치지 않는다', () => {
    const { li, button } = mountToast('item-deleted-y-2');
    trackUndoToast('item-deleted-y-2', '품목 「추가 문서」를 삭제했습니다.');
    li.focus();
    button.focus();
    expect(toast).toHaveBeenCalledTimes(1);
    expect(toast).toHaveBeenLastCalledWith('품목 「추가 문서」를 삭제했습니다.', { id: 'item-deleted-y-2', duration: Infinity });
  });

  it('되돌리기를 눌러 등록이 풀린 알림은 초점이 나가도 새 알림을 만들지 않는다', () => {
    const { button } = mountToast('item-deleted-z-3');
    trackUndoToast('item-deleted-z-3', '품목 「계정」을 삭제했습니다.');
    button.focus();
    forgetUndoToast('item-deleted-z-3');
    outside.focus();
    expect(toast).toHaveBeenCalledTimes(1);
  });

  it('등록하지 않은 알림(일반 알림)과 닫히는 중인 알림은 건드리지 않는다', () => {
    const plain = mountToast('other-toast');
    plain.button.focus();
    const closing = mountToast('item-deleted-w-4');
    closing.li.setAttribute('data-removed', 'true');
    trackUndoToast('item-deleted-w-4', '품목 「계정」을 삭제했습니다.');
    closing.button.focus();
    expect(toast).not.toHaveBeenCalled();
  });
});
