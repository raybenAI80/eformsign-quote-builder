import { describe, it, expect } from 'vitest';
import { resolveHeadLayout } from './headLayout';

describe('resolveHeadLayout', () => {
  it('구축형만 촘촘한 머리, SaaS 3종은 3칸 머리', () => {
    expect(resolveHeadLayout('onprem')).toBe('compact');
    expect(resolveHeadLayout('default')).toBe('classic');
    expect(resolveHeadLayout('public')).toBe('classic');
    expect(resolveHeadLayout('ai')).toBe('classic');
  });

  it('개발 서버 비교 쿼리로만 바꿀 수 있다', () => {
    expect(resolveHeadLayout('default', '?qdHeader=compact')).toBe('compact');
    expect(resolveHeadLayout('onprem', '?bypass-auth&qdHeader=classic')).toBe('classic');
    expect(resolveHeadLayout('onprem', '?qdHeader=b')).toBe('compact');
    expect(resolveHeadLayout('default', '')).toBe('classic');
  });
});
