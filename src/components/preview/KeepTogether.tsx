import React from 'react';
import { splitKeepTogether } from './keepTogetherSplit';

/** splitKeepTogether 결과를 그린다. 줄바꿈 금지 조각만 <span class="qd-nb"> 로 감싼다(미리보기·PDF 공용) */
export const KeepTogether: React.FC<{ text: string }> = ({ text }) => (
  <>
    {splitKeepTogether(text).map((p, i) =>
      p.nowrap ? (
        <span key={i} className="qd-nb">
          {p.text}
        </span>
      ) : (
        <React.Fragment key={i}>{p.text}</React.Fragment>
      )
    )}
  </>
);
