import { describe, it, expect } from 'vitest';
import { splitKeepTogether } from './keepTogetherSplit';

const nowrapParts = (t: string) => splitKeepTogether(t).filter(p => p.nowrap).map(p => p.text);

describe('splitKeepTogether', () => {
  it('맨 앞 법인 표기와 다음 글자를 묶는다', () => {
    expect(nowrapParts('(주)가나다라마바사정보통신기술서비스솔루션그룹')).toEqual(['(주)가']);
    expect(nowrapParts('㈜포시에스')).toEqual(['㈜포']);
    expect(nowrapParts('(재) 한국가상재단')).toEqual(['(재) 한']);
  });
  it('짧은 괄호 묶음은 앞 글자와 함께 묶는다', () => {
    expect(nowrapParts('구독형 Business (3년 약정)')).toEqual(['(3년 약정)']);
    expect(nowrapParts('포시에스(주)')).toEqual(['스(주)']);
  });
  it('조각을 이으면 원문 그대로', () => {
    for (const t of ['(주)가나다 (3년 약정) 문서', '일반 문서', '', '((중첩))', '아주 긴 괄호 (가나다라마바사아자차카타파하)']) {
      expect(splitKeepTogether(t).map(p => p.text).join('')).toBe(t);
    }
  });
  it('12자를 넘는 괄호는 묶지 않는다', () => {
    expect(nowrapParts('설명 (가나다라마바사아자차카타파하)')).toEqual([]);
  });
});
