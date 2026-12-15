import { useCallback, useLayoutEffect, useRef } from 'react';

/**
 * 여러 줄 입력칸을 내용 높이에 맞춰 늘리고 줄인다(스크롤·크기 조절 손잡이 없이).
 * 입력·불러오기·초기화처럼 value 가 바뀔 때와 창 폭이 바뀔 때(줄 수가 달라진다) 다시 잰다.
 * minRows 줄보다 작아지지 않는다.
 */
export function useAutoGrowTextarea(value: string, minRows = 2) {
  const ref = useRef<HTMLTextAreaElement | null>(null);

  const resize = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    const style = getComputedStyle(el);
    const lineHeight = parseFloat(style.lineHeight) || parseFloat(style.fontSize) * 1.5 || 20;
    const chrome =
      parseFloat(style.paddingTop) + parseFloat(style.paddingBottom) + parseFloat(style.borderTopWidth) + parseFloat(style.borderBottomWidth);
    const min = lineHeight * minRows + chrome;
    el.style.height = 'auto';
    // border-box 이면 scrollHeight(패딩 포함)에 테두리를 더해야 마지막 줄이 잘리지 않는다
    const borders = style.boxSizing === 'border-box' ? parseFloat(style.borderTopWidth) + parseFloat(style.borderBottomWidth) : -(parseFloat(style.paddingTop) + parseFloat(style.paddingBottom));
    el.style.height = `${Math.max(min, el.scrollHeight + borders)}px`;
  }, [minRows]);

  useLayoutEffect(() => {
    resize();
  }, [value, resize]);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    let lastWidth = el.clientWidth;
    const ro = new ResizeObserver(() => {
      const w = el.clientWidth;
      if (w !== lastWidth) {
        lastWidth = w;
        resize();
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [resize]);

  return ref;
}
