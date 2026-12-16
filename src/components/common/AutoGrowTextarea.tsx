import React, { useCallback, useLayoutEffect, useRef } from 'react';

type AutoGrowTextareaProps = Omit<React.TextareaHTMLAttributes<HTMLTextAreaElement>, 'rows'> & {
  /** 최소 줄 수(내용이 적어도 이 높이는 유지한다). 최대 높이는 두지 않는다. */
  minRows?: number;
};

/**
 * 내용 줄 수에 맞춰 높이가 늘어나는 여러 줄 입력칸. 입력한 내용이 스크롤 없이 모두 보인다.
 * 2026-12-15 사용자 보고: 「구분 표 아래 참고 문구」 입력칸이 3줄 높이로 고정이라 라이선스 문구가 잘리고 스크롤됐다.
 * 글자를 바꿀 때와 칸 너비가 바뀔 때(줄바꿈 위치가 달라진다) 높이를 다시 잰다. 모양(className)은 부르는 쪽 그대로다.
 */
export const AutoGrowTextarea: React.FC<AutoGrowTextareaProps> = ({ minRows = 2, style, value, ...rest }) => {
  const ref = useRef<HTMLTextAreaElement>(null);

  const fit = useCallback(() => {
    const el = ref.current;
    if (!el || el.offsetParent === null) return; // 숨겨진 칸은 잴 수 없다(보일 때 너비 변화로 다시 잰다)
    const cs = getComputedStyle(el);
    const borderY = parseFloat(cs.borderTopWidth) + parseFloat(cs.borderBottomWidth);
    el.style.height = 'auto'; // rows 기준 최소 높이로 돌린 뒤 내용 높이를 잰다
    el.style.height = `${el.scrollHeight + (cs.boxSizing === 'border-box' ? borderY : 0)}px`;
  }, []);

  useLayoutEffect(fit, [fit, value]);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    let lastWidth = el.clientWidth;
    const ro = new ResizeObserver(() => {
      if (el.clientWidth === lastWidth) return; // 높이 변화(우리가 바꾼 것)는 무시해 반복을 막는다
      lastWidth = el.clientWidth;
      fit();
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [fit]);

  // 글꼴(Pretendard)이 늦게 들어오면 줄바꿈 위치가 바뀌는데 칸 너비는 그대로라 위 감시가 다시 재지 않는다.
  // 2026-12-15 측정: 1440 폭에서 대체 글꼴로 잰 높이 219px 가 글꼴 적용 뒤 내용 179px 보다 두 줄 컸다. 글꼴을 다 받으면 다시 잰다.
  useLayoutEffect(() => {
    if (typeof document === 'undefined' || !('fonts' in document)) return;
    const fonts = document.fonts;
    fonts.addEventListener('loadingdone', fit);
    return () => fonts.removeEventListener('loadingdone', fit);
  }, [fit]);

  return <textarea ref={ref} rows={minRows} value={value} style={{ resize: 'none', overflow: 'hidden', ...style }} {...rest} />;
};
