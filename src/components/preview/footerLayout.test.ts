import { describe, it, expect } from 'vitest';
import { resolveFooterLayout } from './footerLayout';

describe('resolveFooterLayout', () => {
  it('구축형만 촘촘한 하단, SaaS 3종은 기존 하단', () => {
    expect(resolveFooterLayout('onprem')).toBe('compact');
    expect(resolveFooterLayout('default')).toBe('classic');
    expect(resolveFooterLayout('public')).toBe('classic');
    expect(resolveFooterLayout('ai')).toBe('classic');
  });

  it('개발 서버 비교 쿼리로만 바꿀 수 있다', () => {
    expect(resolveFooterLayout('default', '?qdFooter=compact')).toBe('compact');
    expect(resolveFooterLayout('onprem', '?bypass-auth&qdFooter=classic')).toBe('classic');
    expect(resolveFooterLayout('onprem', '?qdFooter=b')).toBe('compact');
    expect(resolveFooterLayout('default', '')).toBe('classic');
  });
});
