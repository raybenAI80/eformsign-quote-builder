import { useEffect, useRef, type RefObject } from 'react';

/**
 * 창(모달) 공통 키보드 동작. ConfirmModal·항목 라벨 편집·템플릿 불러오기 방식·멀티 견적 창이 같이 쓴다.
 * - 열리면 initialFocus(없으면 창 안 첫 초점 대상, 그것도 없으면 창 자체)로 초점을 옮긴다.
 * - Esc 는 맨 위 창 하나만 닫는다(창 위에 확인창이 겹쳐 뜨는 경우).
 * - Tab·Shift+Tab 은 창 안에서만 돈다.
 * - 닫히면 창을 열기 전에 초점이 있던 요소(여는 버튼)로 초점을 돌려준다.
 * 창 요소에는 role="dialog"·aria-modal·aria-labelledby 를 직접 붙인다(이 훅은 동작만 맡는다).
 */

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [contenteditable="true"], [tabindex]:not([tabindex="-1"])';

/** 열린 창 순서. 마지막 것이 맨 위다 */
const openStack: object[] = [];

export const focusableIn = (root: HTMLElement): HTMLElement[] =>
  Array.from(root.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(
    el => el.offsetWidth > 0 || el.offsetHeight > 0 || el === document.activeElement
  );

interface UseModalDialogOptions {
  isOpen: boolean;
  onClose: () => void;
  /** 열릴 때 먼저 초점을 둘 요소. 없으면 창 안 첫 초점 대상 */
  initialFocusRef?: RefObject<HTMLElement | null>;
}

export function useModalDialog<T extends HTMLElement>({ isOpen, onClose, initialFocusRef }: UseModalDialogOptions): RefObject<T | null> {
  const containerRef = useRef<T | null>(null);
  // onClose 가 렌더마다 새 함수여도 초점을 다시 옮기지 않도록 ref 로 들고 있는다
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!isOpen) return;
    const token = {};
    openStack.push(token);
    const returnTo = document.activeElement instanceof HTMLElement ? document.activeElement : null;

    const focusFirst = () => {
      const root = containerRef.current;
      if (!root) return;
      if (root.contains(document.activeElement)) return;
      const target = initialFocusRef?.current ?? focusableIn(root)[0] ?? root;
      if (target === root && !root.hasAttribute('tabindex')) root.setAttribute('tabindex', '-1');
      target.focus({ preventScroll: true });
    };
    // 바로 한 번 옮기고(효과는 DOM 반영 뒤에 돈다), 다음 프레임에 한 번 더 확인한다(애니메이션으로 늦게 그려지는 창).
    // 창이 이미 초점을 가졌으면(autoFocus 등) 건드리지 않는다
    focusFirst();
    const raf = requestAnimationFrame(focusFirst);

    // Esc 는 버블 단계에서 받는다. 창 안 입력칸이 Esc 를 먼저 쓰면(예: 멀티 견적 검색칸은 검색어만 지운다)
    // preventDefault·stopPropagation 으로 창 닫기를 막을 수 있게 한다. 캡처 단계에서 받으면 입력칸보다 먼저 돌아
    // 검색어를 지우려던 Esc 가 창 전체를 닫았다(2026-12-15 verify-saved-quotes [S] Esc 단계).
    const onEscape = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return;
      // 한글 입력 조합 중 Esc 는 조합 취소용이다. 창을 닫지 않는다(조합 중 keyCode 는 229)
      if (e.isComposing || e.keyCode === 229) return;
      if (openStack[openStack.length - 1] !== token) return;
      if (!containerRef.current) return;
      e.preventDefault();
      e.stopPropagation();
      onCloseRef.current();
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (openStack[openStack.length - 1] !== token) return;
      const root = containerRef.current;
      if (!root) return;
      if (e.key !== 'Tab') return;
      const items = focusableIn(root);
      if (items.length === 0) {
        e.preventDefault();
        root.focus();
        return;
      }
      const first = items[0];
      const last = items[items.length - 1];
      const active = document.activeElement;
      if (e.shiftKey && (active === first || !root.contains(active))) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && (active === last || !root.contains(active))) {
        e.preventDefault();
        first.focus();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    window.addEventListener('keydown', onEscape);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('keydown', onKeyDown, true);
      window.removeEventListener('keydown', onEscape);
      const idx = openStack.indexOf(token);
      if (idx !== -1) openStack.splice(idx, 1);
      if (returnTo && returnTo.isConnected) returnTo.focus({ preventScroll: true });
    };
    // initialFocusRef 는 ref 객체라 바뀌지 않는다
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  return containerRef;
}
