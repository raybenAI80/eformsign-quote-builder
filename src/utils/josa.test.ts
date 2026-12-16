import { describe, it, expect } from 'vitest';
import { objectParticleOf, withObjectParticle } from './josa';

describe('objectParticleOf', () => {
  it('받침 있음 → 을, 받침 없음 → 를', () => {
    expect(objectParticleOf('계정 구성 지원')).toBe('을');
    expect(objectParticleOf('추가 문서')).toBe('를');
  });
  it('ㄹ 받침도 받침 있음 → 을', () => {
    expect(objectParticleOf('구독형 서버 설치 비용')).toBe('을');
    expect(objectParticleOf('매뉴얼')).toBe('을');
  });
  it('닫는 괄호·낫표·공백 뒤를 건너뛰고 그 앞 글자로 판단', () => {
    expect(objectParticleOf('Enterprise 2,000건')).toBe('을');
    expect(objectParticleOf('추가 문서 (100건)')).toBe('을');
    expect(objectParticleOf('품목 「추가 문서」')).toBe('를');
    expect(objectParticleOf('품목 「계정 구성」 ')).toBe('을');
  });
  it('마지막 글자가 한글이 아니면(영문·숫자·기호) null', () => {
    expect(objectParticleOf('구독형 Business')).toBeNull();
    expect(objectParticleOf('품목 「Business」')).toBeNull();
    expect(objectParticleOf('사용자 교육 (1H)')).toBeNull();
    expect(objectParticleOf('서버 10')).toBeNull();
    expect(objectParticleOf('서버 (2)')).toBeNull();
    expect(objectParticleOf('---')).toBeNull();
    expect(objectParticleOf('')).toBeNull();
  });
});

describe('withObjectParticle', () => {
  it('한글로 끝나면 받침에 맞는 조사를 붙인다', () => {
    expect(withObjectParticle('추가 문서')).toBe('추가 문서를');
    expect(withObjectParticle('계정 구성 지원')).toBe('계정 구성 지원을');
  });
  it('한글이 아니면 「항목을」을 덧붙여 「을(를)」을 쓰지 않는다', () => {
    expect(withObjectParticle('구독형 Business')).toBe('구독형 Business 항목을');
    expect(withObjectParticle('On-premise (4Core)')).toBe('On-premise (4Core) 항목을');
    expect(withObjectParticle('서버 10')).toBe('서버 10 항목을');
    expect(withObjectParticle('구독형 Business')).not.toContain('(를)');
  });
  it('덧붙이는 이름을 바꿀 수 있고, 그 이름의 받침으로 조사를 고른다', () => {
    expect(withObjectParticle('「Business」', '품목')).toBe('「Business」 품목을');
    expect(withObjectParticle('「Business」', '기능')).toBe('「Business」 기능을');
    expect(withObjectParticle('「Business」', '서비스')).toBe('「Business」 서비스를');
  });
});
