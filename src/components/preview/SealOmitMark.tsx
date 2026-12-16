import React from 'react';

/**
 * 직인 생략 표시: 대표이사명 뒤 「(인)」 위에 회색 점선 네모와 두 줄 글자 「직인 생략」.
 * 네모는 절대 위치라 줄 높이를 늘리지 않는다. 가짜 도장 그림은 그리지 않는다(2026-12-15 사용자 지시).
 * 구축형 촘촘한 머리(QuoteHeadCompact)와 일반·공공·AI 견적서 3칸 머리(QuotePreviewD)가 같이 쓴다. 표시 조건은 previewModel 의 showSealOmitMark.
 */
export const SealOmitMark: React.FC = () => (
  <span className="qd-hd-in" data-testid="seal-omit-mark">
    {'(인)'}
    <span className="qd-hd-omit" aria-label="직인 생략">
      <span>직인</span>
      <span>생략</span>
    </span>
  </span>
);
