/**
 * 받침에 따라 목적격 조사 「을/를」을 붙인다(알림 문구용).
 * 마지막 글자가 한글이면 받침으로 고르고, 숫자·영문이면 읽는 소리로 고른다.
 * 닫는 괄호·따옴표·공백은 건너뛰고 그 앞 글자를 본다(예: 「추가 문서 (100건)」 → 「건」).
 * 판단할 수 없으면 「을(를)」.
 */

// 숫자 끝소리: 0 영, 1 일, 2 이, 3 삼, 4 사, 5 오, 6 육, 7 칠, 8 팔, 9 구
const DIGIT_HAS_FINAL: Record<string, boolean> = {
  '0': true, '1': true, '2': false, '3': true, '4': false, '5': false, '6': true, '7': true, '8': true, '9': false,
};
// 영문 끝 글자 중 한국어로 읽을 때 받침이 생기는 것(L·M·N·R 은 「엘·엠·엔·알」)
const LATIN_HAS_FINAL = new Set(['l', 'm', 'n', 'r']);

const hasFinalConsonant = (word: string): boolean | null => {
  const chars = [...word.trim()];
  for (let i = chars.length - 1; i >= 0; i--) {
    const ch = chars[i];
    if (/[\s)\]」』"'”’.,]/u.test(ch)) continue;
    const code = ch.charCodeAt(0);
    if (code >= 0xac00 && code <= 0xd7a3) return (code - 0xac00) % 28 !== 0;
    if (ch in DIGIT_HAS_FINAL) return DIGIT_HAS_FINAL[ch];
    if (/[a-z]/i.test(ch)) return LATIN_HAS_FINAL.has(ch.toLowerCase());
    return null;
  }
  return null;
};

/** word 뒤에 「을」·「를」(모르면 「을(를)」)을 붙여 돌려준다 */
export const withObjectParticle = (word: string): string => {
  const f = hasFinalConsonant(word);
  return `${word}${f === null ? '을(를)' : f ? '을' : '를'}`;
};
