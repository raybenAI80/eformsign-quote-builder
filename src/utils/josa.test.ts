import { describe, it, expect } from 'vitest';
import { withObjectParticle } from './josa';

describe('withObjectParticle', () => {
  it('받침으로 을/를을 고른다', () => {
    expect(withObjectParticle('추가 문서')).toBe('추가 문서를');
    expect(withObjectParticle('계정 구성 지원')).toBe('계정 구성 지원을');
  });
  it('괄호·공백 뒤를 건너뛰고 숫자는 읽는 소리로', () => {
    expect(withObjectParticle('Enterprise 2,000건')).toBe('Enterprise 2,000건을');
    expect(withObjectParticle('서버 10')).toBe('서버 10을');
    expect(withObjectParticle('서버 (2)')).toBe('서버 (2)를');
  });
  it('영문 알파벳으로 끝나면 읽는 소리를 알 수 없으므로 을(를)', () => {
    expect(withObjectParticle('Google')).toBe('Google을(를)');
    expect(withObjectParticle('Business')).toBe('Business을(를)');
    expect(withObjectParticle('사용자 교육 (1H)')).toBe('사용자 교육 (1H)을(를)');
    expect(withObjectParticle('On-premise (4Core)')).toBe('On-premise (4Core)을(를)');
    expect(withObjectParticle('3rd Party')).toBe('3rd Party을(를)');
  });
  it('판단할 수 없으면 을(를)', () => {
    expect(withObjectParticle('---')).toBe('---을(를)');
  });
});
