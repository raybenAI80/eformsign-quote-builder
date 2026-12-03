import React from 'react';

/**
 * Notice that feature usage is counted (see utils/usageLog.ts).
 * Korean line-break rules: keep-all + break-word (never `anywhere`), strict line-break.
 */
export const UsageNotice: React.FC = () => (
  <p
    className="text-[11px] leading-relaxed text-gray-400 text-center px-4 pt-2 pb-4"
    style={{
      wordBreak: 'keep-all',
      overflowWrap: 'break-word',
      lineBreak: 'strict',
      textWrap: 'pretty',
    }}
  >
    기능 사용 횟수를 집계합니다. 견적 내용은 기록하지 않습니다.
  </p>
);
