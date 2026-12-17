import { describe, it, expect } from 'vitest';
import { objectParticleOf, withObjectParticle } from './josa';
import { itemDeletedMessage } from './itemUndo';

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
    expect(objectParticleOf('Plan B')).toBeNull();
    expect(objectParticleOf('---')).toBeNull();
    expect(objectParticleOf('')).toBeNull();
  });
});

describe('objectParticleOf 숫자 끝', () => {
  it.each([['0', '을'], ['1', '을'], ['2', '를'], ['3', '을'], ['4', '를'], ['5', '를'], ['6', '을'], ['7', '을'], ['8', '을'], ['9', '를']])(
    '숫자 %s → %s',
    (digit, particle) => {
      expect(objectParticleOf(`모델 ${digit}`)).toBe(particle);
    },
  );
  it('10·100·1000 처럼 0 으로 끝나면 십·백·천 모두 받침이 있어 을', () => {
    expect(objectParticleOf('서버 10')).toBe('을');
    expect(objectParticleOf('서버 100')).toBe('을');
    expect(objectParticleOf('서버 1000')).toBe('을');
  });
  it('모델 2 → 를, 괄호·낫표로 감싼 숫자도 같다', () => {
    expect(objectParticleOf('모델 2')).toBe('를');
    expect(objectParticleOf('서버 (3)')).toBe('을');
    expect(objectParticleOf('서버 (2)')).toBe('를');
    expect(objectParticleOf('품목 「4」')).toBe('를');
    expect(objectParticleOf('서버 10.')).toBe('을');
  });
});

describe('itemDeletedMessage (품목 삭제 알림 문구)', () => {
  it('숫자로 끝나면 「품목 「이름」을/를」', () => {
    expect(itemDeletedMessage('서버 10')).toBe('품목 「서버 10」을 삭제했습니다.');
    expect(itemDeletedMessage('모델 2')).toBe('품목 「모델 2」를 삭제했습니다.');
  });
  it('한글로 끝나면 받침으로 고른다', () => {
    expect(itemDeletedMessage('계정 구성')).toBe('품목 「계정 구성」을 삭제했습니다.');
    expect(itemDeletedMessage('추가 문서')).toBe('품목 「추가 문서」를 삭제했습니다.');
  });
  it('영문 끝은 「「X」 품목을」, 이름이 없으면 이름 없는 문구', () => {
    expect(itemDeletedMessage('Plan B')).toBe('「Plan B」 품목을 삭제했습니다.');
    expect(itemDeletedMessage('Business')).toBe('「Business」 품목을 삭제했습니다.');
    expect(itemDeletedMessage('  ')).toBe('품목을 삭제했습니다.');
  });
});

describe('withObjectParticle', () => {
  it('한글로 끝나면 받침에 맞는 조사를 붙인다', () => {
    expect(withObjectParticle('추가 문서')).toBe('추가 문서를');
    expect(withObjectParticle('계정 구성 지원')).toBe('계정 구성 지원을');
  });
  it('영문·기호로 끝나면 「항목을」을 덧붙여 「을(를)」을 쓰지 않는다', () => {
    expect(withObjectParticle('구독형 Business')).toBe('구독형 Business 항목을');
    expect(withObjectParticle('On-premise (4Core)')).toBe('On-premise (4Core) 항목을');
    expect(withObjectParticle('서버 10')).toBe('서버 10을');
    expect(withObjectParticle('구독형 Business')).not.toContain('(를)');
  });
  it('덧붙이는 이름을 바꿀 수 있고, 그 이름의 받침으로 조사를 고른다', () => {
    expect(withObjectParticle('「Business」', '품목')).toBe('「Business」 품목을');
    expect(withObjectParticle('「Business」', '기능')).toBe('「Business」 기능을');
    expect(withObjectParticle('「Business」', '서비스')).toBe('「Business」 서비스를');
  });
});
