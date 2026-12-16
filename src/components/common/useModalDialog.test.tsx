// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, fireEvent, cleanup } from '@testing-library/react';
import React from 'react';
import { useModalDialog } from './useModalDialog';

afterEach(cleanup);

const Dialog: React.FC<{ onClose: () => void; inputEscClears?: boolean }> = ({ onClose, inputEscClears }) => {
  const ref = useModalDialog<HTMLDivElement>({ isOpen: true, onClose });
  return (
    <div ref={ref} role="dialog" aria-modal="true">
      <input
        aria-label="검색"
        onKeyDown={e => {
          if (inputEscClears && e.key === 'Escape') {
            e.preventDefault();
            e.stopPropagation();
          }
        }}
      />
      <button type="button">닫기</button>
    </div>
  );
};

describe('useModalDialog Esc', () => {
  it('Esc 를 누르면 창을 닫는다', () => {
    const onClose = vi.fn();
    const { getByLabelText } = render(<Dialog onClose={onClose} />);
    fireEvent.keyDown(getByLabelText('검색'), { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('한글 입력 조합 중 Esc(isComposing·keyCode 229)는 창을 닫지 않는다', () => {
    const onClose = vi.fn();
    const { getByLabelText } = render(<Dialog onClose={onClose} />);
    fireEvent.keyDown(getByLabelText('검색'), { key: 'Escape', isComposing: true });
    fireEvent.keyDown(getByLabelText('검색'), { key: 'Escape', keyCode: 229 });
    expect(onClose).not.toHaveBeenCalled();
    fireEvent.keyDown(getByLabelText('검색'), { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('창 안 입력칸이 Esc 를 먼저 쓰면(preventDefault·stopPropagation) 창을 닫지 않는다', () => {
    const onClose = vi.fn();
    const { getByLabelText } = render(<Dialog onClose={onClose} inputEscClears />);
    fireEvent.keyDown(getByLabelText('검색'), { key: 'Escape' });
    expect(onClose).not.toHaveBeenCalled();
  });

  it('창이 겹치면 Esc 는 맨 위 창만 닫는다', () => {
    const lower = vi.fn();
    const upper = vi.fn();
    render(
      <>
        <Dialog onClose={lower} />
        <Dialog onClose={upper} />
      </>
    );
    fireEvent.keyDown(document.body, { key: 'Escape' });
    expect(upper).toHaveBeenCalledTimes(1);
    expect(lower).not.toHaveBeenCalled();
  });
});
