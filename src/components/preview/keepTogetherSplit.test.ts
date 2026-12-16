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
  it('법인 표기 바로 뒤 괄호 묶음은 갈라지지 않는다', () => {
    const groupsIntact = (t: string) => {
      // 조각 경계가 괄호 묶음 안에 오지 않아야 한다
      let pos = 0;
      const cuts = new Set<number>();
      for (const p of splitKeepTogether(t)) { pos += p.text.length; cuts.add(pos); }
      for (const m of t.matchAll(/\([^()\n]{1,12}\)/gu)) {
        const s0 = m.index ?? 0;
        for (let i = s0 + 1; i < s0 + m[0].length; i++) expect(cuts.has(i), `${t} @${i}`).toBe(false);
      }
    };
    for (const t of ['(주) (3년 약정)', '(주)(유)A', '(재)(사)한국', '(주) (3년 약정) 문서', '㈜ (가)나']) groupsIntact(t);
    expect(nowrapParts('(주) (3년 약정)')).toEqual(['(주) (3년 약정)']);
  });
  it('퍼즈: 조각을 이으면 언제나 원문', () => {
    const alphabet = ['(', ')', '주', '유', '재', '사', ' ', 'A', '한', '3', '년', '㈜', '\n'];
    let seed = 7;
    const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
    for (let n = 0; n < 2000; n++) {
      const len = Math.floor(rnd() * 16);
      let t = '';
      for (let i = 0; i < len; i++) t += alphabet[Math.floor(rnd() * alphabet.length)];
      expect(splitKeepTogether(t).map(p => p.text).join('')).toBe(t);
    }
  });
});
